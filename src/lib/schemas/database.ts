import { z } from "zod";

const timestampValue = z.union([
  z.date(),
  z.string().datetime(),
  z.number().int().nonnegative(),
  z.object({ seconds: z.number().int(), nanoseconds: z.number().int().min(0).max(999_999_999) }).passthrough(),
]);

export const PatientSchema = z.object({
  patientCode: z.string().min(1).max(32),
  name: z.string().min(1).max(100),
  age: z.number().int().min(1).max(120),
  gender: z.enum(["L", "P"]),
  targetHand: z.enum(["KANAN", "KIRI"]),
  notes: z.string().max(2000),
  therapistId: z.string().min(1),
  isArchived: z.boolean(),
  archivedAt: timestampValue.nullable(),
  createdAt: timestampValue,
  updatedAt: timestampValue,
}).strict();

export const StageMetricsSchema = z.object({
  frequencyHz: z.number().nonnegative(),
  oscillationMs2: z.number().nonnegative(),
  stabilityScore: z.number().min(0).max(100),
  avgAbsPitchDeg: z.number().nonnegative(),
  avgGripPct: z.number().min(0).max(100),
}).strict();

export const TrainingSummarySchema = z.object({
  targetReps: z.literal(10),
  completedReps: z.number().int().min(0).max(10),
  durationMs: z.number().int().nonnegative(),
}).strict();

export const SessionDeltasSchema = z.object({
  frequencyPct: z.number().finite(),
  oscillationPct: z.number().finite(),
  stabilityDiff: z.number().finite(),
}).strict();

export const SessionSchema = z.object({
  sessionId: z.string().min(1),
  patientId: z.string().min(1),
  patientCode: z.string().min(1),
  therapistId: z.string().min(1),
  deviceId: z.string().min(1),
  status: z.enum(["IN_PROGRESS", "COMPLETED", "ABORTED"]),
  startedAt: timestampValue,
  completedAt: timestampValue.nullable(),
  preTest: StageMetricsSchema,
  training: TrainingSummarySchema,
  postTest: StageMetricsSchema,
  deltas: SessionDeltasSchema,
  source: z.enum(["esp32_100hz", "client_5hz_fallback"]),
}).strict();

export const WaveformSampleSchema = z.object({
  tMs: z.number().int().nonnegative(),
  ax: z.number().finite(),
  ay: z.number().finite(),
  az: z.number().finite(),
  pitch: z.number().finite(),
  gripPct: z.number().min(0).max(100),
}).strict();

export const WaveformStageDocSchema = z.object({
  samples: z.array(WaveformSampleSchema).max(150),
}).strict();

export type StageMetrics = z.infer<typeof StageMetricsSchema>;
export type WaveformSample = z.infer<typeof WaveformSampleSchema>;
