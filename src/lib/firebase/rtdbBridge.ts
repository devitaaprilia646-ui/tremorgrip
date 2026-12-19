import { onValue, ref, set } from "firebase/database";
import { getFirebaseRtdb } from "@/lib/firebase/client";
import { DeviceSummarySchema, DeviceStatusSchema, LiveTelemetrySchema, type DeviceSummary, type DeviceStatus, type LiveTelemetry, type CommandAction } from "@/lib/schemas/sensor";

export type DeviceSnapshot = { live: LiveTelemetry | null; status: DeviceStatus | null; summary: DeviceSummary | null; online: boolean };
export function subscribeDevice(deviceId = "tg-01", listener: (snapshot: DeviceSnapshot) => void) {
  const db = getFirebaseRtdb();
  if (!db) { listener({ live: null, status: null, summary: null, online: false }); return () => {}; }
  let live: LiveTelemetry | null = null, status: DeviceStatus | null = null, summary: DeviceSummary | null = null;
  let changed = () => listener({ live, status, summary, online: !!status && Date.now() - status.lastSeen <= 3000 });
  const root = `/devices/${deviceId}`;
  const unsubscribers = [
    onValue(ref(db, `${root}/live`), (s) => { const parsed = LiveTelemetrySchema.safeParse(s.val()); live = parsed.success ? parsed.data : null; changed(); }),
    onValue(ref(db, `${root}/status`), (s) => { const parsed = DeviceStatusSchema.safeParse(s.val()); status = parsed.success ? parsed.data : null; changed(); }),
    onValue(ref(db, `${root}/summary`), (s) => { const parsed = DeviceSummarySchema.safeParse(s.val()); summary = parsed.success ? parsed.data : null; changed(); }),
  ];
  const watchdog = window.setInterval(changed, 500);
  return () => { unsubscribers.forEach((unsubscribe) => unsubscribe()); window.clearInterval(watchdog); };
}
export async function sendDeviceCommand(deviceId: string, action: CommandAction, sessionId: string) {
  const db = getFirebaseRtdb();
  if (!db) throw new Error("Firebase RTDB belum dikonfigurasi.");
  await set(ref(db, `/devices/${deviceId}/command`), { action, sessionId, issuedAt: Date.now() });
}
