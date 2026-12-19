// Ubah sesuai wiring tim; LOLIN32 Lite tidak mengekspos GPIO 21.
#define PIN_I2C_SDA 19
#define PIN_I2C_SCL 23
// FSR wajib ADC1. Jangan pindahkan ke ADC2 karena Wi-Fi memakai ADC2.
#define PIN_FSR_ADC 34
#define FSR_PRESS_ADC 500
#define FSR_RELEASE_ADC 400
#define FSR_MAX_ADC 4095
#define HOLD_TIME_MS 3000
#define TARGET_REPS 10
#define REST_DURATION_MS 5000
#define CALIBRATION_MS 5000
#define EVAL_STAGE_MS 30000

#include <Arduino.h>
#include <Wire.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <MPU6050_light.h>
#include <sys/time.h>
#include "secrets.h"

static constexpr uint32_t SAMPLE_US = 10000;
static constexpr size_t WINDOW_SIZE = 200;
static constexpr float GRAVITY = 9.80665f;
enum State : uint8_t { SIAP, KALIBRASI, PRE_TEST, LATIHAN, ISTIRAHAT, POST_TEST, SELESAI };
const char *stateName(State s) {
  static const char *names[] = {"SIAP", "KALIBRASI", "PRE_TEST", "LATIHAN", "ISTIRAHAT", "POST_TEST", "SELESAI"};
  return names[s];
}

struct Metrics { float frequencyHz, oscillationMs2, stabilityScore, avgAbsPitchDeg, avgGripPct; };
struct Telemetry {
  State state;
  uint32_t elapsedMs, reps, holdMs, restCountdownMs;
  float ax, ay, az, pitch, roll, gripPct, frequencyHz, oscillationMs2, stabilityScore;
  int64_t timestamp;
};
struct Summary { char sessionId[129]; Metrics pre, post; uint32_t trainingMs; uint8_t reps; int64_t computedAt; bool ready; };
struct Command { char action[8], sessionId[129]; uint32_t generation; };

MPU6050 mpu(Wire);
SemaphoreHandle_t mutex;
Telemetry liveSnapshot = {};
Summary summarySnapshot = {};
Command commandMailbox = {};
State state = SIAP;
char sessionId[129] = "";
uint32_t stateStart = 0, previousSampleUs = 0, lastLog = 0, lastGeneration = 0;
uint32_t trainingStart = 0, holdStart = 0, restStart = 0;
bool holding = false, requireRelease = false, waitReleaseForRest = false;
float baselinePitch = 0, baselineRoll = 0, calPitch = 0, calRoll = 0;
uint16_t calSamples = 0;
float gyroXWindow[WINDOW_SIZE] = {}, gyroYWindow[WINDOW_SIZE] = {}, dynWindow[WINDOW_SIZE] = {};
size_t windowCount = 0, windowIndex = 0;
float dynWindowSum = 0, stagePitchSum = 0, stageGripSum = 0, stageDynSqSum = 0;
uint32_t stageSamples = 0, stageCrossingsX = 0, stageCrossingsY = 0;
int8_t lastGyroSignX = 0, lastGyroSignY = 0;
float dominantFreqHz = 0, oscillationMs2 = 0;
volatile int lastHttpError = 0;
volatile bool authReady = false;

int64_t epochMillis() {
  struct timeval tv; gettimeofday(&tv, nullptr);
  return (int64_t)tv.tv_sec * 1000LL + tv.tv_usec / 1000LL;
}

void enterState(State next) {
  state = next;
  stateStart = millis();
  if (next == KALIBRASI) {
    calPitch = calRoll = 0; calSamples = 0;
    previousSampleUs = micros(); // Hindari catch-up burst saat kalibrasi dimulai.
  }
  if (next == PRE_TEST || next == POST_TEST) {
    stagePitchSum = stageGripSum = stageDynSqSum = 0;
    stageSamples = stageCrossingsX = stageCrossingsY = 0; lastGyroSignX = lastGyroSignY = 0;
  }
  if (next == SIAP || next == PRE_TEST || next == POST_TEST || next == SELESAI) {
    windowCount = windowIndex = 0; dynWindowSum = 0;
  }
}

uint32_t getReps() {
  uint32_t reps = 0;
  if (xSemaphoreTake(mutex, pdMS_TO_TICKS(5)) == pdTRUE) { reps = liveSnapshot.reps; xSemaphoreGive(mutex); }
  return reps;
}

void clearSession() {
  sessionId[0] = '\0'; holding = requireRelease = waitReleaseForRest = false;
  trainingStart = holdStart = restStart = 0;
  if (xSemaphoreTake(mutex, pdMS_TO_TICKS(10)) == pdTRUE) { memset(&summarySnapshot, 0, sizeof(summarySnapshot)); liveSnapshot.reps = 0; xSemaphoreGive(mutex); }
  enterState(SIAP);
}

void handleCommand() {
  Command cmd;
  if (xSemaphoreTake(mutex, pdMS_TO_TICKS(10)) != pdTRUE) return;
  cmd = commandMailbox;
  xSemaphoreGive(mutex);
  if (!cmd.generation || cmd.generation == lastGeneration) return;
  lastGeneration = cmd.generation;
  if (!strcmp(cmd.action, "START")) {
    strlcpy(sessionId, cmd.sessionId, sizeof(sessionId));
    holding = requireRelease = waitReleaseForRest = false;
    if (xSemaphoreTake(mutex, pdMS_TO_TICKS(10)) == pdTRUE) {
      memset(&summarySnapshot, 0, sizeof(summarySnapshot)); liveSnapshot.reps = 0; xSemaphoreGive(mutex);
    }
    enterState(KALIBRASI);
  } else if (!strcmp(cmd.action, "ABORT") || !strcmp(cmd.action, "IDLE")) clearSession();
}

float rollingFrequency(const float *gyroWindow) {
  uint32_t crossings = 0;
  int8_t previous = 0;
  for (size_t i = 0; i < windowCount; ++i) {
    float sample = gyroWindow[(windowIndex + WINDOW_SIZE - windowCount + i) % WINDOW_SIZE];
    int8_t sign = sample > 2.0f ? 1 : sample < -2.0f ? -1 : 0;
    if (sign && previous && sign != previous) ++crossings;
    if (sign) previous = sign;
  }
  return constrain((crossings * 100.0f) / (2.0f * max((size_t)1, windowCount)), 0.0f, 50.0f);
}

Metrics finishStage() {
  Metrics m = {};
  if (!stageSamples) return m;
  m.frequencyHz = constrain((max(stageCrossingsX, stageCrossingsY) * 100.0f) / (2.0f * stageSamples), 0.0f, 50.0f);
  m.oscillationMs2 = sqrtf(stageDynSqSum / stageSamples);
  m.stabilityScore = constrain(100.0f - m.oscillationMs2 * 10.0f, 0.0f, 100.0f);
  m.avgAbsPitchDeg = fabsf(stagePitchSum / stageSamples);
  m.avgGripPct = constrain(stageGripSum / stageSamples, 0.0f, 100.0f);
  return m;
}

void sensorTask(void *) {
  for (;;) {
    handleCommand();
    uint32_t nowUs = micros();
    uint32_t sampleAgeUs = nowUs - previousSampleUs;
    if (sampleAgeUs < SAMPLE_US) {
      uint32_t remainingUs = SAMPLE_US - sampleAgeUs;
      if (remainingUs > 1500) vTaskDelay(pdMS_TO_TICKS((remainingUs - 500) / 1000));
      else delayMicroseconds(remainingUs);
      continue;
    }
    previousSampleUs = nowUs;
    mpu.update();
    float ax = mpu.getAccX() * GRAVITY, ay = mpu.getAccY() * GRAVITY, az = mpu.getAccZ() * GRAVITY;
    if (!isfinite(ax)) ax = 0; if (!isfinite(ay)) ay = 0; if (!isfinite(az)) az = 0;
    float pitch = mpu.getAngleY() - baselinePitch, roll = mpu.getAngleX() - baselineRoll;
    if (!isfinite(pitch)) pitch = 0; if (!isfinite(roll)) roll = 0;
    pitch = constrain(pitch, -180.0f, 180.0f); roll = constrain(roll, -180.0f, 180.0f);
    float gx = mpu.getGyroX(), gy = mpu.getGyroY();
    if (!isfinite(gx)) gx = 0; if (!isfinite(gy)) gy = 0;
    int fsrRaw = analogRead(PIN_FSR_ADC);
    float gripPct = constrain(fsrRaw * 100.0f / FSR_MAX_ADC, 0.0f, 100.0f);
    float dynamic = (sqrtf(ax * ax + ay * ay + az * az) / GRAVITY - 1.0f) * GRAVITY;
    float dynSq = dynamic * dynamic;

    if (windowCount == WINDOW_SIZE) dynWindowSum -= dynWindow[windowIndex]; else ++windowCount;
    gyroXWindow[windowIndex] = gx; gyroYWindow[windowIndex] = gy;
    dynWindow[windowIndex] = dynSq; dynWindowSum += dynSq;
    windowIndex = (windowIndex + 1) % WINDOW_SIZE;
    dominantFreqHz = max(rollingFrequency(gyroXWindow), rollingFrequency(gyroYWindow));
    oscillationMs2 = sqrtf(dynWindowSum / max((size_t)1, windowCount));
    uint32_t elapsed = millis() - stateStart;

    if (state == KALIBRASI) {
      calPitch += mpu.getAngleY(); calRoll += mpu.getAngleX(); ++calSamples;
      if (elapsed >= CALIBRATION_MS && calSamples) {
        baselinePitch = calPitch / calSamples; baselineRoll = calRoll / calSamples; enterState(PRE_TEST);
      }
    } else if (state == PRE_TEST || state == POST_TEST) {
      ++stageSamples; stagePitchSum += fabsf(pitch); stageGripSum += gripPct; stageDynSqSum += dynSq;
      int8_t signX = gx > 2.0f ? 1 : gx < -2.0f ? -1 : 0;
      int8_t signY = gy > 2.0f ? 1 : gy < -2.0f ? -1 : 0;
      if (signX && lastGyroSignX && signX != lastGyroSignX) ++stageCrossingsX;
      if (signY && lastGyroSignY && signY != lastGyroSignY) ++stageCrossingsY;
      if (signX) lastGyroSignX = signX;
      if (signY) lastGyroSignY = signY;
      if (elapsed >= EVAL_STAGE_MS) {
        if (state == PRE_TEST) {
          Metrics result = finishStage();
          result.frequencyHz = constrain((max(stageCrossingsX, stageCrossingsY) * 100.0f) / (2.0f * stageSamples), 0.0f, 50.0f);
          if (xSemaphoreTake(mutex, pdMS_TO_TICKS(10)) == pdTRUE) { summarySnapshot.pre = result; xSemaphoreGive(mutex); }
          enterState(LATIHAN); trainingStart = millis();
        } else {
          Metrics result = finishStage();
          result.frequencyHz = constrain((max(stageCrossingsX, stageCrossingsY) * 100.0f) / (2.0f * stageSamples), 0.0f, 50.0f);
          uint8_t reps = (uint8_t)getReps();
          xSemaphoreTake(mutex, portMAX_DELAY);
          summarySnapshot.post = result; summarySnapshot.reps = reps;
          summarySnapshot.computedAt = epochMillis();
          strlcpy(summarySnapshot.sessionId, sessionId, sizeof(summarySnapshot.sessionId));
          summarySnapshot.ready = true; xSemaphoreGive(mutex);
          enterState(SELESAI);
        }
      }
    } else if (state == LATIHAN) {
      if (requireRelease) {
        if (fsrRaw <= FSR_RELEASE_ADC) requireRelease = false;
      } else if (holding) {
        if (fsrRaw <= FSR_RELEASE_ADC) { holding = false; holdStart = 0; }
        else if (millis() - holdStart >= HOLD_TIME_MS) {
          uint32_t reps = getReps() + 1;
          if (xSemaphoreTake(mutex, pdMS_TO_TICKS(10)) == pdTRUE) { liveSnapshot.reps = reps; xSemaphoreGive(mutex); }
          holding = false; holdStart = 0; requireRelease = true;
          if (reps >= TARGET_REPS) {
            uint32_t duration = millis() - trainingStart;
            if (xSemaphoreTake(mutex, pdMS_TO_TICKS(10)) == pdTRUE) { summarySnapshot.trainingMs = duration; summarySnapshot.reps = TARGET_REPS; xSemaphoreGive(mutex); }
            waitReleaseForRest = true; enterState(ISTIRAHAT);
          }
        }
      } else if (fsrRaw >= FSR_PRESS_ADC) { holding = true; holdStart = millis(); }
    } else if (state == ISTIRAHAT) {
      if (waitReleaseForRest && fsrRaw <= FSR_RELEASE_ADC) { waitReleaseForRest = false; restStart = millis(); }
      if (!waitReleaseForRest && millis() - restStart >= REST_DURATION_MS) enterState(POST_TEST);
    }

    Telemetry t = {};
    t.state = state; t.elapsedMs = millis() - stateStart; t.reps = getReps();
    t.holdMs = holding ? min((uint32_t)HOLD_TIME_MS, millis() - holdStart) : 0;
    t.restCountdownMs = state == ISTIRAHAT && !waitReleaseForRest ? max(0, (int32_t)REST_DURATION_MS - (int32_t)(millis() - restStart)) : 0;
    t.ax = constrain(ax, -100.0f, 100.0f); t.ay = constrain(ay, -100.0f, 100.0f); t.az = constrain(az, -100.0f, 100.0f);
    t.pitch = pitch; t.roll = roll; t.gripPct = gripPct;
    t.frequencyHz = constrain(dominantFreqHz, 0.0f, 50.0f);
    t.oscillationMs2 = constrain(oscillationMs2, 0.0f, 100.0f);
    t.stabilityScore = constrain(100.0f - t.oscillationMs2 * 10.0f, 0.0f, 100.0f);
    struct timeval tv; gettimeofday(&tv, nullptr);
    t.timestamp = (int64_t)tv.tv_sec * 1000LL + tv.tv_usec / 1000LL;
    if (xSemaphoreTake(mutex, pdMS_TO_TICKS(5)) == pdTRUE) { liveSnapshot = t; xSemaphoreGive(mutex); }
    if (millis() - lastLog >= 1000) {
      lastLog = millis();
      Serial.printf("state=%s fsrRaw=%d fsrPercent=%.2f pitch=%.2f dominantFreqHz=%.2f oscillationMs2=%.2f wifi=%s ntp=%s auth=%s httpError=%d\n",
        stateName(state), fsrRaw, gripPct, pitch, t.frequencyHz,
        t.oscillationMs2, WiFi.status() == WL_CONNECTED ? "connected" : "disconnected",
        tv.tv_sec > 1700000000 ? "valid" : "waiting", authReady ? "valid" : "waiting", lastHttpError);
    }
    taskYIELD();
  }
}

WiFiClientSecure tls;
String idToken, refreshToken, lastCommandKey, lastSummarySession;
uint32_t tokenAt = 0, lastLiveAt = 0, lastStatusAt = 0, lastCommandAt = 0, lastWifiAt = 0, lastSummaryAt = 0;
bool wifiStarted = false;

bool postJson(const String &url, JsonDocument &body, JsonDocument &response, int &code) {
  HTTPClient http; http.setTimeout(1500); http.begin(tls, url); http.addHeader("Content-Type", "application/json");
  String payload; serializeJson(body, payload); code = http.POST(payload);
  String raw = code > 0 ? http.getString() : String(); if (raw.length()) deserializeJson(response, raw);
  http.end(); lastHttpError = code >= 200 && code < 300 ? 0 : code;
  return code >= 200 && code < 300;
}
bool getJson(const String &url, JsonDocument &response, int &code) {
  HTTPClient http; http.setTimeout(1500); http.begin(tls, url); code = http.GET();
  String raw = code > 0 ? http.getString() : String(); if (raw.length()) deserializeJson(response, raw);
  http.end(); lastHttpError = code >= 200 && code < 300 ? 0 : code;
  return code >= 200 && code < 300;
}
bool putJson(const String &url, JsonDocument &body, int &code) {
  HTTPClient http; http.setTimeout(1500); http.begin(tls, url); http.addHeader("Content-Type", "application/json");
  String payload; serializeJson(body, payload); code = http.PUT(payload); http.end();
  lastHttpError = code >= 200 && code < 300 ? 0 : code; return code >= 200 && code < 300;
}

bool authenticate() {
  JsonDocument body, result; body["email"] = DEVICE_EMAIL; body["password"] = DEVICE_PASSWORD; body["returnSecureToken"] = true;
  int code; String url = String("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=") + FIREBASE_API_KEY;
  if (!postJson(url, body, result, code)) return false;
  idToken = result["idToken"].as<String>(); refreshToken = result["refreshToken"].as<String>();
  tokenAt = millis(); authReady = !idToken.isEmpty(); return authReady;
}
bool refreshAuth() {
  if (refreshToken.isEmpty()) return authenticate();
  HTTPClient http; http.setTimeout(1500); http.begin(tls, String("https://securetoken.googleapis.com/v1/token?key=") + FIREBASE_API_KEY);
  http.addHeader("Content-Type", "application/x-www-form-urlencoded");
  int code = http.POST(String("grant_type=refresh_token&refresh_token=") + refreshToken);
  String raw = code > 0 ? http.getString() : String(); JsonDocument result; if (raw.length()) deserializeJson(result, raw); http.end();
  lastHttpError = code >= 200 && code < 300 ? 0 : code;
  if (code < 200 || code >= 300) { authReady = false; return false; }
  idToken = result["id_token"].as<String>(); refreshToken = result["refresh_token"].as<String>();
  tokenAt = millis(); authReady = !idToken.isEmpty(); return authReady;
}
bool ensureAuth() {
  if (!authReady) return authenticate();
  return (uint32_t)(millis() - tokenAt) < 50UL * 60UL * 1000UL || refreshAuth();
}
String childUrl(const char *child) { return String(FIREBASE_DATABASE_URL) + "/devices/" + DEVICE_ID + "/" + child + ".json?auth=" + idToken; }
bool retry401(int code) { return code == 401 && refreshAuth(); }

void writeLive(const Telemetry &t) {
  JsonDocument body;
  body["state"] = stateName(t.state); body["elapsedMs"] = t.elapsedMs;
  body["ax"] = t.ax; body["ay"] = t.ay; body["az"] = t.az; body["pitch"] = t.pitch; body["roll"] = t.roll;
  body["gripPct"] = t.gripPct; body["reps"] = t.reps; body["holdMs"] = t.holdMs; body["restCountdownMs"] = t.restCountdownMs;
  body["frequencyHz"] = t.frequencyHz; body["oscillationMs2"] = t.oscillationMs2;
  body["stabilityScore"] = t.stabilityScore; body["timestamp"] = t.timestamp;
  int code;
  if (!putJson(childUrl("live"), body, code) && retry401(code)) putJson(childUrl("live"), body, code);
}
void writeStatus() {
  JsonDocument body; body["online"] = true; body["lastSeen"] = epochMillis();
  body["batteryPct"] = 0; // LOLIN32 Lite tidak memberi pembacaan baterai yang dikalibrasi pada wiring ini.
  int code; if (!putJson(childUrl("status"), body, code) && retry401(code)) putJson(childUrl("status"), body, code);
}
void pollCommand() {
  JsonDocument result; int code;
  if (!getJson(childUrl("command"), result, code)) { if (!retry401(code) || !getJson(childUrl("command"), result, code)) return; }
  const char *action = result["action"] | "", *sid = result["sessionId"] | "";
  int64_t issuedAt = result["issuedAt"] | (int64_t)0;
  if ((strcmp(action, "START") && strcmp(action, "ABORT") && strcmp(action, "IDLE")) ||
      !sid[0] || strlen(sid) > 128 || issuedAt <= 0) return;
  static int64_t bootEpochMs = 0;
  if (!bootEpochMs) bootEpochMs = epochMillis();
  char issuedAtText[24]; snprintf(issuedAtText, sizeof(issuedAtText), "%lld", (long long)issuedAt);
  String key = String(issuedAtText) + ":" + action + ":" + sid;
  if (key == lastCommandKey) return;
  lastCommandKey = key;
  if (issuedAt < bootEpochMs) return; // Ignore command left over from before this boot.
  if (xSemaphoreTake(mutex, pdMS_TO_TICKS(10)) == pdTRUE) {
    strlcpy(commandMailbox.action, action, sizeof(commandMailbox.action));
    strlcpy(commandMailbox.sessionId, sid, sizeof(commandMailbox.sessionId));
    ++commandMailbox.generation; xSemaphoreGive(mutex);
  }
}
void writeSummary() {
  Summary summary;
  if (xSemaphoreTake(mutex, pdMS_TO_TICKS(10)) != pdTRUE) return;
  summary = summarySnapshot; xSemaphoreGive(mutex);
  if (!summary.ready || !summary.sessionId[0] || lastSummarySession == summary.sessionId) return;
  JsonDocument body; body["sessionId"] = summary.sessionId; body["computedAt"] = summary.computedAt;
  JsonObject pre = body["preTest"].to<JsonObject>();
  pre["frequencyHz"] = summary.pre.frequencyHz; pre["oscillationMs2"] = summary.pre.oscillationMs2;
  pre["stabilityScore"] = summary.pre.stabilityScore; pre["avgAbsPitchDeg"] = summary.pre.avgAbsPitchDeg; pre["avgGripPct"] = summary.pre.avgGripPct;
  JsonObject training = body["training"].to<JsonObject>(); training["targetReps"] = TARGET_REPS;
  training["completedReps"] = summary.reps; training["durationMs"] = summary.trainingMs;
  JsonObject post = body["postTest"].to<JsonObject>();
  post["frequencyHz"] = summary.post.frequencyHz; post["oscillationMs2"] = summary.post.oscillationMs2;
  post["stabilityScore"] = summary.post.stabilityScore; post["avgAbsPitchDeg"] = summary.post.avgAbsPitchDeg; post["avgGripPct"] = summary.post.avgGripPct;
  int code;
  if (putJson(childUrl("summary"), body, code)) lastSummarySession = summary.sessionId;
  else if (retry401(code) && putJson(childUrl("summary"), body, code)) lastSummarySession = summary.sessionId;
}

void networkTask(void *) {
  configTime(0, 0, "pool.ntp.org", "time.google.com");
  for (;;) {
    uint32_t now = millis();
    if (WiFi.status() != WL_CONNECTED) {
      authReady = false;
      if (!wifiStarted || now - lastWifiAt >= 5000) {
        wifiStarted = true; lastWifiAt = now; WiFi.mode(WIFI_STA); WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
      }
      vTaskDelay(pdMS_TO_TICKS(200)); continue;
    }
    struct timeval tv; gettimeofday(&tv, nullptr);
    if (tv.tv_sec > 1700000000 && ensureAuth()) {
      if (now - lastCommandAt >= 500) { lastCommandAt = now; pollCommand(); }
      Telemetry t = {};
      if (xSemaphoreTake(mutex, pdMS_TO_TICKS(10)) == pdTRUE) { t = liveSnapshot; xSemaphoreGive(mutex); }
      if (now - lastLiveAt >= 200) { lastLiveAt = now; writeLive(t); }
      if (now - lastStatusAt >= 1000) { lastStatusAt = now; writeStatus(); }
      if (now - lastSummaryAt >= 500) { lastSummaryAt = now; writeSummary(); }
    }
    vTaskDelay(pdMS_TO_TICKS(20));
  }
}

void setup() {
  Serial.begin(115200);
  analogReadResolution(12);
  Wire.begin(PIN_I2C_SDA, PIN_I2C_SCL);
  byte mpuStatus = mpu.begin(); if (mpuStatus) Serial.printf("MPU6050 init error=%u\n", mpuStatus);
  delay(1000);
  Serial.println("Kalibrasi offset MPU6050 satu kali; perangkat harus diam.");
  mpu.calcOffsets(true, true);
  mutex = xSemaphoreCreateMutex();
  if (!mutex) { Serial.println("mutex allocation failed"); while (true) delay(1000); }
  previousSampleUs = micros();
  tls.useBuiltinCACertBundle();
  xTaskCreatePinnedToCore(sensorTask, "sensor-100hz", 8192, nullptr, 3, nullptr, 1);
  xTaskCreatePinnedToCore(networkTask, "firebase-5hz", 12288, nullptr, 1, nullptr, 0);
}
void loop() { vTaskDelay(pdMS_TO_TICKS(1000)); }
