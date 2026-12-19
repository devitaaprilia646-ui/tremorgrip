import { collection, doc, getDoc, getDocs, limit, orderBy, query, where, writeBatch, type DocumentData } from "firebase/firestore";
import { getFirebaseAuth, getFirebaseDb } from "@/lib/firebase/client";
import { SessionSchema, WaveformStageDocSchema } from "@/lib/schemas/database";
import type { z } from "zod";

const dbOrThrow = () => { const db = getFirebaseDb(); if (!db) throw new Error("Firebase belum dikonfigurasi."); return db; };
export type SessionPayload = Omit<z.infer<typeof SessionSchema>, "therapistId" | "status"> & { waveforms: { pre_test: unknown[]; post_test: unknown[] } };
export async function saveCompletedSession(payload: SessionPayload) {
  const user = getFirebaseAuth()?.currentUser;
  if (!user) throw new Error("Sesi terapis tidak tersedia.");
  const { waveforms, ...fields } = payload;
  const data = SessionSchema.parse({ ...fields, therapistId: user.uid, status: "COMPLETED" });
  const pre = WaveformStageDocSchema.parse({ samples: waveforms.pre_test });
  const post = WaveformStageDocSchema.parse({ samples: waveforms.post_test });
  const db = dbOrThrow(), batch = writeBatch(db), session = doc(db, "sessions", data.sessionId);
  batch.set(session, data);
  batch.set(doc(session, "waveforms", "pre_test"), pre);
  batch.set(doc(session, "waveforms", "post_test"), post);
  await batch.commit();
}
export async function listSessions({ patientId, limitCount = 50 }: { patientId?: string; limitCount?: number } = {}): Promise<DocumentData[]> {
  const db = dbOrThrow();
  const constraints = [...(patientId ? [where("patientId", "==", patientId)] : []), orderBy("startedAt", "desc"), limit(limitCount)];
  const result = await getDocs(query(collection(db, "sessions"), ...constraints));
  return result.docs.map((item) => ({ id: item.id, ...item.data() }));
}
export async function getSessionDetail(sessionId: string) {
  const db = dbOrThrow(), sessionRef = doc(db, "sessions", sessionId);
  const [session, pre, post] = await Promise.all([getDoc(sessionRef), getDoc(doc(sessionRef, "waveforms", "pre_test")), getDoc(doc(sessionRef, "waveforms", "post_test"))]);
  return session.exists() ? { id: session.id, ...session.data(), waveforms: { pre_test: pre.data()?.samples ?? [], post_test: post.data()?.samples ?? [] } } : null;
}
