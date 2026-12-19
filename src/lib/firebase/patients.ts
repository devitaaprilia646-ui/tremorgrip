import { collection, getDocs, query, serverTimestamp, updateDoc, where, doc, addDoc } from "firebase/firestore";
import { z } from "zod";
import { getFirebaseDb } from "@/lib/firebase/client";

export const patientSchema = z.object({
  patientCode: z.string().trim().min(1, "Kode pasien wajib diisi.").transform((value) => value.toUpperCase()),
  name: z.string().trim().min(2, "Nama minimal 2 karakter."),
  age: z.coerce.number().int("Usia harus berupa bilangan bulat.").min(1, "Usia minimal 1 tahun.").max(120, "Usia maksimal 120 tahun."),
  gender: z.enum(["L", "P"], { message: "Pilih jenis kelamin." }),
  targetHand: z.enum(["KANAN", "KIRI"], { message: "Pilih tangan terapi." }),
  notes: z.string().trim().max(500, "Catatan maksimal 500 karakter.").optional().default(""),
});
export type PatientInput = z.infer<typeof patientSchema>;
export type Patient = PatientInput & { id: string; therapistId: string; isArchived: boolean; archivedAt: unknown; createdAt: unknown; updatedAt: unknown };

function dbOrThrow() {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firebase belum dikonfigurasi.");
  return db;
}

export async function listPatients(isArchived: boolean): Promise<Patient[]> {
  const db = dbOrThrow();
  const snapshot = await getDocs(query(collection(db, "patients"), where("isArchived", "==", isArchived)));
  return snapshot.docs.map((entry) => ({ id: entry.id, ...entry.data() } as Patient)).sort((a, b) => timestampValue(b.createdAt) - timestampValue(a.createdAt));
}

function timestampValue(value: unknown) {
  if (value && typeof value === "object" && "toMillis" in value && typeof value.toMillis === "function") return value.toMillis();
  if (value instanceof Date) return value.getTime();
  return 0;
}

export async function createPatient(therapistId: string, input: PatientInput) {
  const db = dbOrThrow();
  const parsed = patientSchema.parse(input);
  const existing = await getDocs(collection(db, "patients"));
  if (existing.docs.some((entry) => entry.data().patientCode?.trim().toUpperCase() === parsed.patientCode)) throw new Error("Kode pasien sudah digunakan.");
  return addDoc(collection(db, "patients"), { ...parsed, therapistId, isArchived: false, archivedAt: null, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
}

export async function updatePatient(patientId: string, input: PatientInput) {
  const db = dbOrThrow();
  const { patientCode, name, age, gender, targetHand, notes } = patientSchema.parse(input);
  const existing = await getDocs(collection(db, "patients"));
  if (existing.docs.some((entry) => entry.id !== patientId && entry.data().patientCode?.trim().toUpperCase() === patientCode)) throw new Error("Kode pasien sudah digunakan.");
  return updateDoc(doc(db, "patients", patientId), { patientCode, name, age, gender, targetHand, notes, updatedAt: serverTimestamp() });
}

export async function archivePatient(patientId: string) {
  return updateDoc(doc(dbOrThrow(), "patients", patientId), { isArchived: true, archivedAt: serverTimestamp(), updatedAt: serverTimestamp() });
}

export async function restorePatient(patientId: string) {
  return updateDoc(doc(dbOrThrow(), "patients", patientId), { isArchived: false, archivedAt: null, updatedAt: serverTimestamp() });
}
