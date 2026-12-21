"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { m } from "motion/react";
import { Button } from "@/components/ui/button";
import { archivePatient, createPatient, listPatients, patientSchema, restorePatient, updatePatient, type Patient, type PatientInput } from "@/lib/firebase/patients";

const blank: PatientInput = { patientCode: "", name: "", age: 1, gender: "L", targetHand: "KANAN", notes: "" };

export default function PatientsPage() {
  return <PatientsContent />;
}

function PatientsContent() {
  const { user } = useAuth();
  const [archived, setArchived] = useState(false);
  const [activePatients, setActivePatients] = useState<Patient[]>([]);
  const [archivedPatients, setArchivedPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Patient | null | "new">(null);
  const [archiveTarget, setArchiveTarget] = useState<Patient | null>(null);
  const [archiving, setArchiving] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const dialogRef = useRef<HTMLDialogElement>(null);
  const archiveDialogRef = useRef<HTMLDialogElement>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true); setError("");
    try {
      const [activeList, archivedList] = await Promise.all([listPatients(false), listPatients(true)]);
      setActivePatients(activeList); setArchivedPatients(archivedList);
    } catch {
      setError("Daftar pasien tidak dapat dimuat. Periksa koneksi dan izin Firebase, lalu coba lagi.");
    } finally { setLoading(false); }
  }, [user]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (editing && !dialogRef.current?.open) dialogRef.current?.showModal();
    if (!editing && dialogRef.current?.open) dialogRef.current.close();
  }, [editing]);
  useEffect(() => {
    if (archiveTarget && !archiveDialogRef.current?.open) archiveDialogRef.current?.showModal();
    if (!archiveTarget && archiveDialogRef.current?.open) archiveDialogRef.current.close();
  }, [archiveTarget]);
  const patients = archived ? archivedPatients : activePatients;
  const visible = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("id");
    return term ? patients.filter((patient) => patient.name.toLocaleLowerCase("id").includes(term) || patient.patientCode.toLocaleLowerCase("id").includes(term)) : patients;
  }, [patients, search]);

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setFormError("");
    const form = new FormData(event.currentTarget);
    const raw = { patientCode: form.get("patientCode"), name: form.get("name"), age: form.get("age"), gender: form.get("gender"), targetHand: form.get("targetHand"), notes: form.get("notes") };
    const result = patientSchema.safeParse(raw);
    if (!result.success) {
      setFieldErrors(Object.fromEntries(Object.entries(result.error.flatten().fieldErrors).map(([key, errors]) => [key, errors?.[0] ?? ""])));
      document.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(`[name="${Object.keys(result.error.flatten().fieldErrors)[0]}"]`)?.focus();
      return;
    }
    if (!user) return;
    setSaving(true); setFieldErrors({});
    try {
      if (editing === "new") await createPatient(user.uid, result.data);
      else if (editing) await updatePatient(editing.id, result.data);
      setEditing(null); await load();
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : "Data pasien tidak dapat disimpan.");
    } finally { setSaving(false); }
  };

  const openEditor = (patient: Patient | "new") => {
    setEditing(patient); setFieldErrors({}); setFormError("");
  };
  const handleArchive = (patient: Patient) => setArchiveTarget(patient);
  const confirmArchive = async () => {
    if (!archiveTarget) return;
    setArchiving(true);
    try { await archivePatient(archiveTarget.id); setArchiveTarget(null); await load(); }
    catch { setError("Pasien tidak dapat diarsipkan. Periksa koneksi lalu coba lagi."); }
    finally { setArchiving(false); }
  };
  const handleRestore = async (patient: Patient) => {
    try { await restorePatient(patient.id); await load(); }
    catch { setError("Pasien tidak dapat dipulihkan. Periksa koneksi lalu coba lagi."); }
  };

  return <div className="dashboard-shell patients-shell">
    <a className="skip-link" href="#patients-main">Lewati ke daftar pasien</a>
    <main id="patients-main" className="patients-main">
      <div className="patients-heading"><div><span className="eyebrow">DATA TERAPI</span><h2>Pasien klinik</h2><p>Daftar bersama tim terapis; kelola profil dan status arsip pasien.</p></div><Button variant="primary" className="patient-action" onClick={() => openEditor("new")}>Tambah Pasien</Button></div>
      <section className="patients-surface" aria-label="Daftar pasien">
        <div className="patient-toolbar"><div className="patient-tabs" role="group" aria-label="Status pasien">
          <button type="button" aria-pressed={!archived} className={!archived ? "is-selected" : ""} onClick={() => setArchived(false)}>{!archived && <m.span layoutId="patients-tab-pill" className="patients-tab-pill" transition={{ type: "spring", stiffness: 420, damping: 32 }} />}<span className="segment-label">Aktif <span className="numeric">{activePatients.length}</span></span></button>
          <button type="button" aria-pressed={archived} className={archived ? "is-selected" : ""} onClick={() => setArchived(true)}>{archived && <m.span layoutId="patients-tab-pill" className="patients-tab-pill" transition={{ type: "spring", stiffness: 420, damping: 32 }} />}<span className="segment-label">Terarsip <span className="numeric">{archivedPatients.length}</span></span></button>
        </div><label className="patient-search"><span className="sr-only">Cari nama atau kode pasien</span><input type="search" name="patient-search" autoComplete="off" placeholder="Cari nama atau kode…" value={search} onChange={(event) => setSearch(event.target.value)} /></label></div>
        {error && <div className="patient-error" role="alert"><span>{error}</span><Button variant="secondary" onClick={() => void load()}>Coba lagi</Button></div>}
        {loading ? <div className="patient-skeleton" role="status" aria-live="polite"><span className="sr-only">Memuat daftar pasien…</span><span /><span /><span /></div> : !error && visible.length === 0 ? <div className="patient-empty"><strong>{search ? "Pasien tidak ditemukan" : archived ? "Belum ada pasien terarsip" : "Belum ada pasien aktif"}</strong><p>{search ? "Coba nama atau kode pasien lain." : archived ? "Pasien yang Anda arsipkan akan tampil di sini." : "Tambahkan pasien agar dapat dipilih untuk memulai sesi."}</p>{!search && !archived && <Button variant="primary" className="patient-action" onClick={() => openEditor("new")}>Tambah Pasien</Button>}</div> : !error && <>
          <div className="patient-table-wrap"><table className="patient-table"><thead><tr><th>Kode</th><th>Nama</th><th>Usia</th><th>Jenis kelamin</th><th>Tangan terapi</th><th>Aksi</th></tr></thead><tbody>{visible.map((patient) => <tr key={patient.id}><td className="numeric">{patient.patientCode}</td><td>{patient.name}</td><td className="numeric">{patient.age}</td><td>{patient.gender === "L" ? "Laki-laki" : "Perempuan"}</td><td>{patient.targetHand}</td><td><div className="patient-row-actions">{archived ? <Button variant="secondary" className="patient-action" onClick={() => void handleRestore(patient)}>Pulihkan</Button> : <><Button variant="quiet" className="patient-action" onClick={() => openEditor(patient)}>Edit</Button><Button variant="danger" className="patient-action" onClick={() => void handleArchive(patient)}>Arsipkan</Button></>}</div></td></tr>)}</tbody></table></div>
          <ul className="patient-cards">{visible.map((patient) => <li key={patient.id}><div className="patient-card-head"><strong>{patient.name}</strong><span className="numeric">{patient.patientCode}</span></div><dl><div><dt>Usia</dt><dd>{patient.age} tahun</dd></div><div><dt>Jenis kelamin</dt><dd>{patient.gender === "L" ? "Laki-laki" : "Perempuan"}</dd></div><div><dt>Tangan terapi</dt><dd>{patient.targetHand}</dd></div></dl>{patient.notes && <p className="patient-card-notes">{patient.notes}</p>}<div className="patient-row-actions">{archived ? <Button variant="secondary" className="patient-action" onClick={() => void handleRestore(patient)}>Pulihkan</Button> : <><Button variant="quiet" className="patient-action" onClick={() => openEditor(patient)}>Edit</Button><Button variant="danger" className="patient-action" onClick={() => void handleArchive(patient)}>Arsipkan</Button></>}</div></li>)}</ul>
        </>}
      </section>
    </main>
    <footer className="login-footer patients-footer">TREMOR-GRIP membantu pemantauan latihan genggaman; bukan alat diagnosis medis atau penentu tingkat keparahan tremor.</footer>
    {editing && <dialog ref={dialogRef} className="patient-dialog m-auto" aria-labelledby="patient-dialog-title" onCancel={(event) => { event.preventDefault(); setEditing(null); }}><div className="dialog-heading"><div><span className="eyebrow">PROFIL PASIEN</span><h2 id="patient-dialog-title">{editing === "new" ? "Tambah pasien" : "Edit pasien"}</h2></div><button type="button" className="dialog-close" aria-label="Tutup dialog" onClick={() => setEditing(null)}>×</button></div>
      <form onSubmit={save} noValidate><div className="patient-form-grid">
        <FormField label="Kode pasien" name="patientCode" error={fieldErrors.patientCode} defaultValue={editing === "new" ? blank.patientCode : editing.patientCode} placeholder="PSN-001…" />
        <FormField label="Nama / inisial" name="name" error={fieldErrors.name} defaultValue={editing === "new" ? blank.name : editing.name} placeholder="Nama atau inisial pasien…" />
        <FormField label="Usia" name="age" error={fieldErrors.age} defaultValue={editing === "new" ? "" : String(editing.age)} type="number" min="1" max="120" />
        <label className="form-field"><span>Jenis kelamin</span><select name="gender" autoComplete="off" defaultValue={editing === "new" ? blank.gender : editing.gender}><option value="L">Laki-laki</option><option value="P">Perempuan</option></select>{fieldErrors.gender && <small className="field-error">{fieldErrors.gender}</small>}</label>
        <label className="form-field"><span>Tangan terapi</span><select name="targetHand" autoComplete="off" defaultValue={editing === "new" ? blank.targetHand : editing.targetHand}><option value="KANAN">Kanan</option><option value="KIRI">Kiri</option></select>{fieldErrors.targetHand && <small className="field-error">{fieldErrors.targetHand}</small>}</label>
        <label className="form-field form-notes"><span>Catatan <small>(opsional)</small></span><textarea name="notes" autoComplete="off" maxLength={500} defaultValue={editing === "new" ? "" : editing.notes} /><small>Maksimal 500 karakter.</small>{fieldErrors.notes && <small className="field-error">{fieldErrors.notes}</small>}</label>
      </div>{formError && <p className="login-error" role="alert">{formError}</p>}<div className="dialog-actions"><Button variant="secondary" type="button" className="patient-action" onClick={() => setEditing(null)}>Batal</Button><Button variant="primary" type="submit" className="patient-action" disabled={saving}>{saving ? "Menyimpan…" : "Simpan pasien"}</Button></div></form>
    </dialog>}
    {archiveTarget && <dialog ref={archiveDialogRef} className="patient-dialog m-auto archive-dialog" aria-labelledby="archive-dialog-title" onCancel={(event) => { event.preventDefault(); setArchiveTarget(null); }}><div className="dialog-heading"><span className="eyebrow">ARSIP PASIEN</span><h2 id="archive-dialog-title">Arsipkan {archiveTarget.patientCode}?</h2></div><p>{archiveTarget.name} akan disembunyikan dari daftar aktif. Riwayat sesi tetap tersedia dan pasien dapat dipulihkan.</p><div className="dialog-actions"><Button variant="secondary" className="patient-action" disabled={archiving} onClick={() => setArchiveTarget(null)}>Batal</Button><Button variant="danger" className="patient-action" disabled={archiving} onClick={() => void confirmArchive()}>{archiving ? "Mengarsipkan…" : "Arsipkan pasien"}</Button></div></dialog>}
  </div>;
}

function FormField({ label, name, error, defaultValue, ...props }: { label: string; name: string; error?: string; defaultValue: string; type?: string; min?: string; max?: string; placeholder?: string }) {
  return <label className="form-field"><span>{label}</span><input name={name} autoComplete="off" spellCheck={false} defaultValue={defaultValue} aria-invalid={!!error} {...props} />{error && <small className="field-error">{error}</small>}</label>;
}
