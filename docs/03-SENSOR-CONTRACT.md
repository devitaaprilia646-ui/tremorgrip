# 03 - Kontrak Data Sensor & Rumus Metrik

## 1. Enum State Resmi (Harus Identik di ESP32 & Web)
`SIAP` | `KALIBRASI` | `PRE_TEST` | `LATIHAN` | `ISTIRAHAT` | `POST_TEST` | `SELESAI`

## 2. Skema JSON Firebase RTDB (`/devices/{deviceId}`)
```json
{
  "status": {
    "online": true,
    "lastSeen": 1766125920000,
    "batteryPct": 85
  },
  "command": {
    "action": "START",
    "sessionId": "sess_20261219_001",
    "issuedAt": 1766125900000
  },
  "live": {
    "state": "PRE_TEST",
    "elapsedMs": 12400,
    "ax": 0.04,
    "ay": -0.02,
    "az": 1.01,
    "pitch": 1.8,
    "roll": -0.6,
    "gripPct": 18.5,
    "reps": 0,
    "holdMs": 0,
    "restCountdownMs": 0,
    "frequencyHz": 5.2,
    "oscillationMs2": 1.35,
    "stabilityScore": 86.5,
    "timestamp": 1766125920200
  }
}
```
*Nilai `command.action` yang valid:* `IDLE` | `START` | `ABORT`.

## 3. Rumus Metrik Baku (Dihitung di ESP32)
- **Sampling Rate:** 100 Hz (`SAMPLE_INTERVAL = 10000` µs).
- **Kalibrasi (5s / 500 sampel):** `baselinePitch = mean(pitch)`, `baselineRoll = mean(roll)`. Sudut relatif: `relativePitch = pitch - baselinePitch`.
- **Frekuensi Dominan (`frequencyHz`):** Zero-crossing rate dari sumbu gyro dominan (threshold noise `|g| > 2.0`).
  - *Live:* Rolling window 2 detik (200 sampel terakhir).
  - *Final Pre/Post:* Akumulasi penuh 30 detik (3.000 sampel).
- **Kekuatan Osilasi (`oscillationMs2`):** RMS akselerasi dinamis `sqrt(mean(((sqrt(ax²+ay²+az²) - 1.0) * 9.80665)²))`.
- **Indeks Stabilitas (`stabilityScore`, 0–100):** `constrain(100.0 - (oscillationMs2 * 10.0), 0, 100)`.
- **Tekanan Genggaman (`gripPct`):** `(nilaiFSR / 4095.0) * 100.0`.
  - *Target Zona Pre/Post-Test:* 10% – 25% (indikator visual di web agar genggaman tetap ringan & konsisten).
  - *Logika Repetisi Latihan:* Hysteresis tekan `≥ 500` ADC, lepas `≤ 400` ADC, tahan `HOLD_TIME = 3000` ms per repetisi, target 10 repetisi.

## 4. Catatan Perbaikan Wajib untuk Firmware ESP32 Saat Integrasi
1. Hapus `mpu.calcOffsets(true, true)` dari pemicu `START` (cukup sekali saat boot di permukaan diam).
2. Reset `previousSample = micros()` saat mulai kalibrasi agar loop tidak mengejar ketertinggalan waktu.
3. Tambahkan state `ISTIRAHAT`: setelah repetisi ke-10, tunggu `nilaiFSR <= 400` lalu countdown 5.000 ms sebelum masuk `POST_TEST`.
4. Catat `trainingDurationMs` sejak `LATIHAN` dimulai hingga repetisi ke-10 selesai.
5. Pisahkan pembacaan sensor 100 Hz (Core 1) dan pengiriman Firebase RTDB 5 Hz (Core 0) via FreeRTOS.


## 5. Ringkasan Sesi Final (Node Opsional)
ESP32 dapat menulis ringkasan final otoritatif dari sampling 100 Hz ke `/devices/{deviceId}/summary` dengan `sessionId`, `preTest`, `training`, `postTest`, dan `computedAt`. Skema `status`, `command`, dan `live` di atas tidak berubah. `stageAccumulator.ts` di web menjadi fallback deterministik saat offline/simulator atau ketika `/summary` belum tersedia.
