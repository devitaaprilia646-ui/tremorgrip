import { DeviceSummarySchema, type DeviceSummary, type LiveTelemetry } from "@/lib/schemas/sensor";
import { type StageMetrics, type WaveformSample } from "@/lib/schemas/database";

type MetricSample = Pick<LiveTelemetry, "frequencyHz" | "oscillationMs2" | "stabilityScore" | "pitch" | "gripPct">;
export type Evaluation = {
  preTest: StageMetrics;
  training: { targetReps: 10; completedReps: number; durationMs: number };
  postTest: StageMetrics;
  deltas: { frequencyPct: number; oscillationPct: number; stabilityDiff: number };
  source: "esp32_100hz" | "client_5hz_fallback";
};

const average = (items: number[]) => items.length ? items.reduce((sum, item) => sum + item, 0) / items.length : 0;
const summarize = (items: MetricSample[]): StageMetrics => ({
  frequencyHz: average(items.map((item) => item.frequencyHz)),
  oscillationMs2: average(items.map((item) => item.oscillationMs2)),
  stabilityScore: average(items.map((item) => item.stabilityScore)),
  avgAbsPitchDeg: average(items.map((item) => Math.abs(item.pitch))),
  avgGripPct: average(items.map((item) => item.gripPct)),
});

export class StageAccumulator {
  private readonly preSamples: WaveformSample[] = [];
  private readonly postSamples: WaveformSample[] = [];
  private readonly preMetrics: MetricSample[] = [];
  private readonly postMetrics: MetricSample[] = [];
  private trainingDurationMs = 0;
  private completedReps = 0;

  recordTrainingCompletion(durationMs: number, completedReps: number): void {
    this.trainingDurationMs = Math.max(this.trainingDurationMs, durationMs);
    this.completedReps = Math.max(this.completedReps, completedReps);
  }

  add(telemetry: LiveTelemetry): void {
    if (telemetry.state === "PRE_TEST" || telemetry.state === "POST_TEST") {
      const post = telemetry.state === "POST_TEST";
      const samples = post ? this.postSamples : this.preSamples;
      const metrics = post ? this.postMetrics : this.preMetrics;
      if (samples.length < 150) {
        samples.push({ tMs: telemetry.elapsedMs, ax: telemetry.ax, ay: telemetry.ay, az: telemetry.az, pitch: telemetry.pitch, gripPct: telemetry.gripPct });
      }
      metrics.push(telemetry);
    }
    if (telemetry.state === "LATIHAN" || telemetry.state === "ISTIRAHAT") {
      this.completedReps = Math.max(this.completedReps, telemetry.reps);
      if (telemetry.state === "LATIHAN") this.trainingDurationMs = Math.max(this.trainingDurationMs, telemetry.elapsedMs);
    }
  }

  getWaveforms(): { pre_test: WaveformSample[]; post_test: WaveformSample[] } {
    return { pre_test: [...this.preSamples], post_test: [...this.postSamples] };
  }

  resolveEvaluation(authoritativeSummary?: DeviceSummary): Evaluation {
    const summary = authoritativeSummary ? DeviceSummarySchema.parse(authoritativeSummary) : undefined;
    const preTest = summary?.preTest ?? summarize(this.preMetrics);
    const postTest = summary?.postTest ?? summarize(this.postMetrics);
    return {
      preTest,
      training: summary?.training ?? { targetReps: 10, completedReps: this.completedReps, durationMs: this.trainingDurationMs },
      postTest,
      deltas: {
        frequencyPct: preTest.frequencyHz === 0 ? 0 : ((postTest.frequencyHz - preTest.frequencyHz) / preTest.frequencyHz) * 100,
        oscillationPct: preTest.oscillationMs2 === 0 ? 0 : ((postTest.oscillationMs2 - preTest.oscillationMs2) / preTest.oscillationMs2) * 100,
        stabilityDiff: postTest.stabilityScore - preTest.stabilityScore,
      },
      source: summary ? "esp32_100hz" : "client_5hz_fallback",
    };
  }
}
