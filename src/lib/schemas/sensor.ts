import { z } from "zod";

export const SessionStateSchema = z.enum([
  "SIAP",
  "KALIBRASI",
  "PRE_TEST",
  "LATIHAN",
  "ISTIRAHAT",
  "POST_TEST",
  "SELESAI",
]);
export const CommandActionSchema = z.enum(["IDLE", "START", "ABORT"]);

const finiteNumber = z.number().finite();
export const DeviceStatusSchema = z.object({
  online: z.boolean(),
  lastSeen: z.number().int().nonnegative(),
  batteryPct: z.number().min(0).max(100),
}).strict();

export const DeviceCommandSchema = z.object({
  action: CommandActionSchema,
  sessionId: z.string().min(1).max(128),
  issuedAt: z.number().int().nonnegative(),
}).strict();

export const LiveTelemetrySchema = z.object({
  state: SessionStateSchema,
  elapsedMs: z.number().int().nonnegative(),
  ax: finiteNumber,
  ay: finiteNumber,
  az: finiteNumber,
  pitch: finiteNumber,
  roll: finiteNumber,
  gripPct: z.number().min(0).max(100),
  reps: z.number().int().min(0).max(10),
  holdMs: z.number().int().nonnegative(),
  restCountdownMs: z.number().int().nonnegative(),
  frequencyHz: z.number().min(0).max(50),
  oscillationMs2: z.number().min(0).max(100),
  stabilityScore: z.number().min(0).max(100),
  timestamp: z.number().int().nonnegative(),
}).strict();

export const DeviceSummarySchema = z.object({
  sessionId: z.string().min(1),
  computedAt: z.number().int().nonnegative(),
  preTest: z.object({
    frequencyHz: z.number().nonnegative(),
    oscillationMs2: z.number().nonnegative(),
    stabilityScore: z.number().min(0).max(100),
    avgAbsPitchDeg: z.number().nonnegative(),
    avgGripPct: z.number().min(0).max(100),
  }).strict(),
  training: z.object({
    targetReps: z.literal(10),
    completedReps: z.number().int().min(0).max(10),
    durationMs: z.number().int().nonnegative(),
  }).strict(),
  postTest: z.object({
    frequencyHz: z.number().nonnegative(),
    oscillationMs2: z.number().nonnegative(),
    stabilityScore: z.number().min(0).max(100),
    avgAbsPitchDeg: z.number().nonnegative(),
    avgGripPct: z.number().min(0).max(100),
  }).strict(),
}).strict();

export const RtdbDeviceSchema = z.object({
  status: DeviceStatusSchema,
  command: DeviceCommandSchema,
  live: LiveTelemetrySchema,
}).strict();

export type SessionState = z.infer<typeof SessionStateSchema>;
export type CommandAction = z.infer<typeof CommandActionSchema>;
export type DeviceStatus = z.infer<typeof DeviceStatusSchema>;
export type DeviceCommand = z.infer<typeof DeviceCommandSchema>;
export type LiveTelemetry = z.infer<typeof LiveTelemetrySchema>;
export type DeviceSummary = z.infer<typeof DeviceSummarySchema>;
