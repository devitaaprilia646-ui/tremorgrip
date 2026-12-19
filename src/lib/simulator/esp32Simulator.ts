import { LiveTelemetrySchema, type LiveTelemetry, type SessionState } from "@/lib/schemas/sensor";

const states: SessionState[] = ["SIAP", "KALIBRASI", "PRE_TEST", "LATIHAN", "ISTIRAHAT", "POST_TEST", "SELESAI"];
const durationMs: Partial<Record<SessionState, number>> = { KALIBRASI: 5_000, PRE_TEST: 30_000, POST_TEST: 30_000 };
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export type SimulatorOptions = { speed: 1 | 5; disconnected: boolean };

export class Esp32Simulator {
  private state: SessionState = "SIAP";
  private elapsedMs = 0;
  private trainingElapsedMs = 0;
  private reps = 0;
  private holdMs = 0;
  private releaseMs = 0;
  private pressDetected = false;
  private restCountdownMs = 5_000;
  private tick = 0;
  private timer: ReturnType<typeof setInterval> | undefined;
  private sessionStart = 0;
  private lastSeen = Date.now();
  private options: SimulatorOptions = { speed: 1, disconnected: false };

  constructor(private readonly onTelemetry: (telemetry: LiveTelemetry, lastSeen: number) => void) {}

  startHeartbeat(): void {
    if (this.timer) return;
    this.timer = setInterval(() => this.advance(), 200);
    this.emit();
  }

  start(speed: 1 | 5 = 1): void {
    this.options = { ...this.options, speed };
    this.state = "KALIBRASI";
    this.elapsedMs = 0;
    this.trainingElapsedMs = 0;
    this.reps = 0;
    this.holdMs = 0;
    this.releaseMs = 0;
    this.pressDetected = false;
    this.restCountdownMs = 5_000;
    this.sessionStart = Date.now();
    this.emit();
  }

  setOptions(options: SimulatorOptions): void { this.options = options; }
  setDisconnected(disconnected: boolean): void {
    this.options = { ...this.options, disconnected };
    if (!disconnected) this.emit();
  }
  setSpeed(speed: 1 | 5): void { this.options = { ...this.options, speed }; }
  getTrainingDurationMs(): number { return this.trainingElapsedMs; }
  stop(): void { if (this.timer) clearInterval(this.timer); this.timer = undefined; }

  abort(): void {
    this.state = "SIAP";
    this.elapsedMs = 0;
    this.reps = 0;
    this.holdMs = 0;
    this.pressDetected = false;
    this.releaseMs = 0;
    this.emit();
  }

  reset(): void { this.abort(); this.trainingElapsedMs = 0; }

  skipStage(): void {
    const index = states.indexOf(this.state);
    if (this.state === "LATIHAN") this.reps = 10;
    this.moveTo(states[Math.min(index + 1, states.length - 1)]);
    this.emit();
  }

  private moveTo(state: SessionState): void { this.state = state; this.elapsedMs = 0; }

  private advance(): void {
    if (this.options.disconnected) return;
    const dt = 200 * this.options.speed;
    this.tick += 1;
    if (this.state === "SIAP" || this.state === "SELESAI") { this.emit(); return; }
    if (this.state === "KALIBRASI" || this.state === "PRE_TEST" || this.state === "POST_TEST") {
      this.elapsedMs += dt;
      if (this.elapsedMs >= (durationMs[this.state] ?? 0)) {
        this.moveTo(this.state === "KALIBRASI" ? "PRE_TEST" : this.state === "PRE_TEST" ? "LATIHAN" : "SELESAI");
      }
    } else if (this.state === "LATIHAN") {
      this.elapsedMs += dt;
      this.trainingElapsedMs += dt;
      const gripInput = this.releaseMs > 0 ? 8 : 15;
      if (!this.pressDetected && gripInput >= 12.2 && this.reps < 10) this.pressDetected = true;
      if (this.pressDetected && gripInput <= 9.8) {
        this.pressDetected = false;
        this.reps += 1;
        this.holdMs = 0;
      }
      if (this.pressDetected && gripInput >= 12.2) {
        this.holdMs += dt;
        if (this.holdMs >= 3_000) this.releaseMs = 600;
      } else if (this.releaseMs > 0) {
        this.releaseMs = Math.max(0, this.releaseMs - dt);
      }
      if (this.reps >= 10) this.moveTo("ISTIRAHAT");
    } else if (this.state === "ISTIRAHAT") {
      const releasedGripPct = 8 + Math.sin(this.tick * 0.2) * 0.7;
      if (releasedGripPct <= 9.8) this.restCountdownMs = Math.max(0, this.restCountdownMs - dt);
      if (this.restCountdownMs === 0) this.moveTo("POST_TEST");
    }
    this.emit();
  }

  private emit(): void {
    if (this.options.disconnected) return;
    const phase = this.tick * 0.2 * this.options.speed;
    const post = this.state === "POST_TEST" || this.state === "SELESAI";
    const calibration = this.state === "KALIBRASI";
    const trainingPress = this.state === "LATIHAN" && this.releaseMs === 0;
    const gripPct = this.state === "ISTIRAHAT" ? 8 + Math.sin(phase) * 0.7 : this.state === "LATIHAN" ? trainingPress ? 15 + Math.sin(phase * 2) * 0.6 : 8 + Math.sin(phase * 2) * 0.5 : 17.5 + Math.sin(phase * 1.7) * 5.3;
    const tremorScale = post ? 0.72 : 1;
    const pitch = calibration ? 4 * Math.exp(-this.elapsedMs / 1600) * Math.sin(phase) : Math.sin(phase * 0.6) * (post ? 1.1 : 1.8);
    const frequencyHz = post ? 4.3 + Math.sin(phase * 0.1) * 0.12 : 5.4 + Math.sin(phase * 0.09) * 0.35;
    const oscillationMs2 = (post ? 1.02 : 1.45) + Math.sin(phase * 0.14) * (post ? 0.08 : 0.12);
    const telemetry = LiveTelemetrySchema.parse({
      state: this.state,
      elapsedMs: this.elapsedMs,
      ax: Math.sin(phase * frequencyHz) * 0.12 * tremorScale,
      ay: Math.cos(phase * frequencyHz * 0.92) * 0.1 * tremorScale,
      az: 1 + Math.sin(phase * frequencyHz * 1.08) * 0.06 * tremorScale,
      pitch,
      roll: calibration ? -3 * Math.exp(-this.elapsedMs / 1800) * Math.cos(phase) : Math.cos(phase * 0.6) * (post ? 0.9 : 1.4),
      gripPct: clamp(gripPct, 0, 100),
      reps: this.reps,
      holdMs: this.holdMs,
      restCountdownMs: this.state === "ISTIRAHAT" ? this.restCountdownMs : 0,
      frequencyHz,
      oscillationMs2,
      stabilityScore: clamp(100 - oscillationMs2 * 10, 0, 100),
      timestamp: Date.now(),
    });
    this.lastSeen = Date.now();
    this.onTelemetry(telemetry, this.lastSeen);
  }
}
