"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Activity, BatteryMedium, Check, ChevronRight, CircleAlert, Clock3, Hand, Play, RotateCcw, SkipForward, Wifi, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import AppNav from "@/components/layout/AppNav";
import { useAuth } from "@/components/auth/AuthProvider";
import { listPatients, type Patient } from "@/lib/firebase/patients";
import LiveChart from "@/components/dashboard/LiveChart";
import { Esp32Simulator } from "@/lib/simulator/esp32Simulator";
import { StageAccumulator, type Evaluation } from "@/lib/simulator/stageAccumulator";
import { type LiveTelemetry, type SessionState } from "@/lib/schemas/sensor";

const steps = ["Kalibrasi", "Pre-Test", "Latihan", "Post-Test"];
const stepFor: Record<SessionState, number> = { SIAP: -1, KALIBRASI: 0, PRE_TEST: 1, LATIHAN: 2, ISTIRAHAT: 2, POST_TEST: 3, SELESAI: 4 };
const zeroTelemetry: LiveTelemetry = { state: "SIAP", elapsedMs: 0, ax: 0, ay: 0, az: 1, pitch: 0, roll: 0, gripPct: 0, reps: 0, holdMs: 0, restCountdownMs: 0, frequencyHz: 0, oscillationMs2: 0, stabilityScore: 0, timestamp: Date.now() };
const fmt = (value: number, digits = 1) => value.toFixed(digits);
const durationText = (milliseconds: number) => {
  const total = Math.floor(milliseconds / 1000);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
};

function StageStepper({ state }: { state: SessionState }) {
  const active = stepFor[state];
  return <ol className="stepper" aria-label="Progres sesi">
    {steps.map((step, index) => <li key={step} className={`step-item ${index < active ? "is-done" : ""} ${index === active ? "is-current" : ""}`} aria-current={index === active ? "step" : undefined}>
      <span className="step-marker">{index < active ? <Check size={14} /> : `0${index + 1}`}</span><span>{step}</span>{index < steps.length - 1 && <ChevronRight size={14} className="step-chevron" aria-hidden="true" />}
    </li>)}
  </ol>;
}

function StatusPill({ online }: { online: boolean }) {
  return <div className={`status-pill ${online ? "status-good" : "status-bad"}`} aria-live="polite">
    {online ? <Wifi size={15} /> : <WifiOff size={15} />}
    <span>ESP32 Virtual · {online ? "Online" : "Offline"}</span>
    <span className="status-divider" aria-hidden="true" />
    <BatteryMedium size={15} /><span className="numeric">86%</span>
  </div>;
}

function TargetGrip({ value }: { value: number }) {
  const marker = Math.min(100, Math.max(0, value));
  return <div className="grip-zone" role="meter" aria-label="Tekanan genggam" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value)} aria-valuetext={`${fmt(value)} persen; target 10 sampai 25 persen`}>
    <div className="grip-scale"><span>0%</span><span>10–25% · target</span><span>100%</span></div>
    <div className="grip-track"><span className="target-range" /><span className="grip-marker" style={{ left: `${marker}%` }} /></div>
    <div className="grip-reading"><Hand size={15} aria-hidden="true" /><strong className="numeric">{fmt(value)}%</strong><span>tekanan genggam</span></div>
  </div>;
}

function MetricCards({ live }: { live: LiveTelemetry }) {
  return <div className="metrics-grid">
    <article className="metric-card metric-frequency"><span className="metric-label">Frekuensi dominan</span><strong className="metric-number">{fmt(live.frequencyHz)}<small>Hz</small></strong><span className="metric-foot">Estimasi live</span></article>
    <article className="metric-card metric-oscillation"><span className="metric-label">Kekuatan osilasi</span><strong className="metric-number">{fmt(live.oscillationMs2, 2)}<small>m/s²</small></strong><span className="metric-foot">RMS akselerasi</span></article>
    <article className="metric-card metric-stability"><span className="metric-label">Indeks stabilitas</span><strong className="metric-number">{fmt(live.stabilityScore)}<small>/ 100</small></strong><span className="metric-foot">Indeks Prototipe, bukan skor klinis</span></article>
  </div>;
}

function TestStage({ live, points }: { live: LiveTelemetry; points: LiveTelemetry[] }) {
  const remaining = Math.max(0, 30_000 - live.elapsedMs);
  const post = live.state === "POST_TEST";
  return <>
    <div className="stage-title-row"><div><span className="eyebrow">{post ? "TAHAP 04 / 04" : "TAHAP 02 / 04"}</span><h2>{post ? "Post-Test" : "Pre-Test"}</h2><p>{post ? "Ulangi genggaman ringan untuk melihat perubahan sinyal." : "Genggam bola dengan ringan dan jaga tekanan di dalam zona."}</p></div><div className="countdown"><Clock3 size={17} /><strong className="numeric">{durationText(remaining)}</strong><span>tersisa</span></div></div>
    <TargetGrip value={live.gripPct} />
    <LiveChart points={points} />
    <MetricCards live={live} />
    <div className="angle-readout"><span>Sudut relatif</span><div><span>Pitch <strong className="numeric">{fmt(live.pitch)}°</strong></span><span>Roll <strong className="numeric">{fmt(live.roll)}°</strong></span></div></div>
  </>;
}

function EvaluationView({ evaluation, onNewSession }: { evaluation: Evaluation; onNewSession: () => void }) {
  const rows = [
    { label: "Frekuensi dominan", before: `${fmt(evaluation.preTest.frequencyHz)} Hz`, after: `${fmt(evaluation.postTest.frequencyHz)} Hz`, delta: `${evaluation.deltas.frequencyPct > 0 ? "+" : ""}${fmt(evaluation.deltas.frequencyPct)}%`, tone: "neutral" },
    { label: "Kekuatan osilasi", before: `${fmt(evaluation.preTest.oscillationMs2, 2)} m/s²`, after: `${fmt(evaluation.postTest.oscillationMs2, 2)} m/s²`, delta: `${evaluation.deltas.oscillationPct > 0 ? "+" : ""}${fmt(evaluation.deltas.oscillationPct)}%`, tone: evaluation.deltas.oscillationPct <= 0 ? "good" : "caution" },
    { label: "Indeks stabilitas", before: fmt(evaluation.preTest.stabilityScore), after: fmt(evaluation.postTest.stabilityScore), delta: `${evaluation.deltas.stabilityDiff > 0 ? "+" : ""}${fmt(evaluation.deltas.stabilityDiff)} pt`, tone: evaluation.deltas.stabilityDiff >= 0 ? "good" : "caution" },
    { label: "Deviasi sudut rata-rata", before: `${fmt(evaluation.preTest.avgAbsPitchDeg)}°`, after: `${fmt(evaluation.postTest.avgAbsPitchDeg)}°`, delta: "—", tone: "neutral" },
    { label: "Tekanan genggam rata-rata", before: `${fmt(evaluation.preTest.avgGripPct)}%`, after: `${fmt(evaluation.postTest.avgGripPct)}%`, delta: "—", tone: "neutral" },
  ];
  return <>
    <div className="stage-title-row"><div><span className="eyebrow">SESI TERKUNCI</span><h2>Ringkasan evaluasi</h2><p>Perbandingan nilai dari pengukuran sebelum dan sesudah latihan.</p></div><span className="complete-mark"><Check size={17} />Selesai</span></div>
    <div className="interpretation"><Activity size={20} /><div><strong>Hasil sesi tercatat</strong><p>Osilasi dan stabilitas ditampilkan sebagai metrik prototipe untuk pemantauan latihan, bukan kesimpulan klinis.</p></div></div>
    <div className="evaluation-table-wrap"><table className="evaluation-table"><thead><tr><th scope="col">Metrik</th><th scope="col">Pre-Test</th><th scope="col">Post-Test</th><th scope="col">Perubahan</th></tr></thead><tbody>{rows.map((row) => <tr key={row.label}><th scope="row">{row.label}</th><td className="numeric">{row.before}</td><td className="numeric">{row.after}</td><td><span className={`delta-pill delta-${row.tone}`}>{row.delta}</span></td></tr>)}</tbody></table></div>
    <div className="evaluation-meta"><span>Latihan selesai <strong className="numeric">{evaluation.training.completedReps} / 10 repetisi</strong></span><span>Durasi latihan <strong className="numeric">{durationText(evaluation.training.durationMs)}</strong></span><span>Sumber <strong>{evaluation.source === "esp32_100hz" ? "Ringkasan ESP32 · 100 Hz" : "Agregasi lokal · 5 Hz"}</strong></span></div>
    <Button variant="primary" className="new-session-button" onClick={onNewSession}><RotateCcw size={18} />Sesi Baru</Button>
  </>;
}

export default function Dashboard() {
  const { user } = useAuth();
  const [patients, setPatients] = useState<Patient[]>([]);
  const [patientsLoading, setPatientsLoading] = useState(true);
  const [selectedPatientId, setSelectedPatientId] = useState("");
  const [patientsError, setPatientsError] = useState(false);
  const [live, setLive] = useState<LiveTelemetry>(zeroTelemetry);
  const [lastSeen, setLastSeen] = useState(Date.now());
  const [now, setNow] = useState(Date.now());
  const [speed, setSpeed] = useState<1 | 5>(1);
  const [disconnected, setDisconnected] = useState(false);
  const [points, setPoints] = useState<LiveTelemetry[]>([]);
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const simulator = useRef<Esp32Simulator | null>(null);
  const accumulator = useRef(new StageAccumulator());
  const evaluated = useRef(false);
  const sessionStart = useRef<number | null>(null);
  const sessionHasStarted = useRef(false);
  const elapsedRef = useRef(0);
  const chartStage = useRef<SessionState>("SIAP");
  const online = now - lastSeen <= 3000;
  const active = !["SIAP", "SELESAI"].includes(live.state);
  const selectedPatient = patients.find((patient) => patient.id === selectedPatientId) ?? null;

  const loadPatients = useCallback(async () => {
    if (!user) return;
    setPatientsLoading(true);
    try {
      const list = await listPatients(user.uid, false);
      setPatients(list);
      setSelectedPatientId((current) => list.some((patient) => patient.id === current) ? current : list[0]?.id ?? "");
      setPatientsError(false);
    } catch { setPatientsError(true); }
    finally { setPatientsLoading(false); }
  }, [user]);
  useEffect(() => { void loadPatients(); }, [loadPatients]);

  useEffect(() => {
    const instance = new Esp32Simulator((telemetry, heartbeat) => {
      setLive(telemetry);
      setLastSeen(heartbeat);
      accumulator.current.add(telemetry);
      if (telemetry.state === "ISTIRAHAT" && telemetry.reps >= 10) {
        accumulator.current.recordTrainingCompletion(simulator.current?.getTrainingDurationMs() ?? 0, telemetry.reps);
      }
      if (telemetry.state === "PRE_TEST" || telemetry.state === "POST_TEST") {
        const enteringPostTest = telemetry.state === "POST_TEST" && chartStage.current !== "POST_TEST";
        setPoints((current) => enteringPostTest ? [telemetry] : [...current.slice(-149), telemetry]);
      }
      chartStage.current = telemetry.state;
      if (telemetry.state === "SELESAI" && !evaluated.current) {
        if (sessionStart.current !== null) {
          elapsedRef.current = Date.now() - sessionStart.current;
          setElapsed(elapsedRef.current);
          sessionStart.current = null;
        }
        evaluated.current = true;
        setEvaluation(accumulator.current.resolveEvaluation());
      }
    });
    simulator.current = instance;
    instance.startHeartbeat();
    const clock = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (sessionStart.current !== null) {
        const elapsedNow = current - sessionStart.current;
        elapsedRef.current = elapsedNow;
        setElapsed(elapsedNow);
      }
    }, 250);
    return () => { window.clearInterval(clock); instance.stop(); };
  }, []);

  const startSession = () => {
    if (!selectedPatient || !online) return;
    accumulator.current = new StageAccumulator();
    evaluated.current = false;
    sessionHasStarted.current = true;
    sessionStart.current = disconnected ? null : Date.now();
    elapsedRef.current = 0;
    setElapsed(0);
    setEvaluation(null);
    setPoints([]);
    chartStage.current = "SIAP";
    simulator.current?.setSpeed(speed);
    simulator.current?.start(speed);
  };
  const resetSession = () => {
    simulator.current?.abort();
    sessionHasStarted.current = false;
    sessionStart.current = null;
    elapsedRef.current = 0;
    setElapsed(0);
    setEvaluation(null);
    setPoints([]);
    chartStage.current = "SIAP";
    accumulator.current = new StageAccumulator();
    evaluated.current = false;
  };
  const toggleDisconnect = () => {
    const next = !disconnected;
    if (next && sessionStart.current !== null) {
      elapsedRef.current = Date.now() - sessionStart.current;
      setElapsed(elapsedRef.current);
      sessionStart.current = null;
    } else if (!next && sessionHasStarted.current) {
      sessionStart.current = Date.now() - elapsedRef.current;
    }
    setDisconnected(next);
    simulator.current?.setDisconnected(next);
  };
  const skipStage = () => simulator.current?.skipStage();
  const duration = useMemo(() => durationText(elapsed), [elapsed]);

  return <div className="dashboard-shell">
    <a className="skip-link" href="#main-content">Lewati ke konten sesi</a>
    <header className="app-header">
      <div className="brand-row">
        <div className="brand-lockup"><div className="brand-mark" aria-hidden="true"><Activity size={22} /></div><div><h1>TREMOR-GRIP</h1><span>Workspace sesi terapi</span></div></div>
        <div className="header-tools"><StatusPill online={online} /><span className="session-pill"><span className="session-state-dot" />Sesi <strong>{live.state.replace("_", " ")}</strong><span className="session-divider">·</span><strong className="numeric">{duration}</strong></span><span className="patient-pill"><span>Pasien aktif</span><strong>{selectedPatient ? `${selectedPatient.patientCode} · ${selectedPatient.name}` : "Belum dipilih"}</strong></span></div>
      </div>
      <AppNav />
      <div className="header-lower"><StageStepper state={live.state} /><div className="header-actions"><Button variant="danger" className="abort-button" onClick={resetSession} disabled={!active && live.state !== "SELESAI"}><RotateCcw size={15} />Abort / Reset</Button><Button variant="quiet" className="skip-button" onClick={skipStage} disabled={live.state === "SIAP" || live.state === "SELESAI"}><SkipForward size={15} />Loncat Tahap <span className="dev-label">Dev</span></Button>{active && <Button variant={disconnected ? "danger" : "quiet"} className="offline-header-button" onClick={toggleDisconnect}><WifiOff size={15} />{disconnected ? "Sambungkan" : "Uji Offline"}</Button>}</div></div>
    </header>

    <main id="main-content" className="main-content">
      {!online && active && <div className="disconnect-banner" role="alert"><CircleAlert size={19} /><div><strong>Koneksi Perangkat Terputus</strong><span>Mencoba Menyambung… Progres sesi tetap tersimpan di layar.</span></div></div>}
      <section className="session-surface">
        {live.state === "SIAP" && <div className="ready-layout">
          <div className="ready-copy"><span className="eyebrow">WORKSPACE SESI LIVE</span><h2>Siapkan pengukuran latihan genggaman.</h2><p>Pasang perangkat pada tangan terapi, pastikan pasien berada di posisi nyaman, lalu mulai sesi simulasi untuk melihat alur pengukuran.</p>{patientsLoading ? <p role="status">Memuat daftar pasien…</p> : patientsError ? <div className="patient-prompt" role="alert">Daftar pasien tidak dapat dimuat. <button type="button" onClick={() => void loadPatients()}>Coba lagi</button></div> : patients.length === 0 ? <div className="patient-prompt">Belum ada pasien aktif.<br /><Link className="button button-secondary patient-action" href="/patients">Tambah pasien</Link></div> : <><label className="patient-select-label" htmlFor="active-patient">Pasien aktif</label><select id="active-patient" className="active-patient-select" value={selectedPatientId} disabled={active} onChange={(event) => setSelectedPatientId(event.target.value)}>{patients.map((patient) => <option key={patient.id} value={patient.id}>{patient.patientCode} · {patient.name}</option>)}</select><div className="ready-patient"><span className="patient-avatar" aria-hidden="true"><Hand size={20} /></span><div><span>Tangan terapi</span><strong>{selectedPatient?.targetHand === "KANAN" ? "Kanan" : "Kiri"} · {selectedPatient?.name}</strong></div></div></>}<Button variant="primary" className="start-button" onClick={startSession} disabled={!online || !selectedPatient}><Play size={19} fill="currentColor" />Mulai Sesi</Button>{!online && <p role="status">Perangkat harus Online untuk memulai sesi.</p>}</div>
          <aside className="simulator-panel"><div className="simulator-head"><div><span className="eyebrow">PANEL PENGEMBANG</span><h3>Mode Simulator</h3></div><span className="dev-label">DEV</span></div><p>Jalankan alur sensor virtual 5 Hz tanpa perangkat fisik.</p><div className="setting-label">Kecepatan simulasi</div><div className="speed-switch" role="group" aria-label="Kecepatan simulasi"><Button variant={speed === 1 ? "primary" : "quiet"} aria-pressed={speed === 1} onClick={() => setSpeed(1)}>1× <small>Real-time</small></Button><Button variant={speed === 5 ? "primary" : "quiet"} aria-pressed={speed === 5} onClick={() => setSpeed(5)}>5× <small>Fast-Test</small></Button></div><button className={`offline-switch ${disconnected ? "is-on" : ""}`} type="button" role="switch" aria-checked={disconnected} onClick={toggleDisconnect}><span className="switch-track"><span /></span><span><strong>Simulasi Koneksi Terputus</strong><small>{disconnected ? "Watchdog offline aktif" : "Uji banner watchdog 3 detik"}</small></span><WifiOff size={17} /></button></aside>
        </div>}

        {live.state === "KALIBRASI" && <div className="calibration-stage"><div className="stage-title-row"><div><span className="eyebrow">TAHAP 01 / 04</span><h2>Kalibrasi posisi netral</h2><p>Letakkan tangan dengan nyaman dan tahan perangkat tetap diam.</p></div><div className="calibration-count"><strong className="numeric">{Math.max(0, Math.ceil((5000 - live.elapsedMs) / 1000))}</strong><span>detik</span></div></div><div className="progress-track" role="progressbar" aria-label="Progres kalibrasi" aria-valuenow={Math.min(100, (live.elapsedMs / 5000) * 100)} aria-valuemin={0} aria-valuemax={100}><span style={{ transform: `scaleX(${Math.min(1, live.elapsedMs / 5000)})` }} /></div><div className="neutral-instruction"><Hand size={23} /><strong>Jaga posisi tetap netral</strong><span>Sudut pitch dan roll sedang menuju 0°.</span></div><div className="angle-cards"><div><span>Pitch</span><strong className="numeric">{fmt(live.pitch)}°</strong></div><div><span>Roll</span><strong className="numeric">{fmt(live.roll)}°</strong></div></div></div>}

        {(live.state === "PRE_TEST" || live.state === "POST_TEST") && <TestStage live={live} points={points} />}

        {live.state === "LATIHAN" && <div className="training-stage"><div className="stage-title-row"><div><span className="eyebrow">TAHAP 03 / 04</span><h2>Latihan genggaman</h2><p>Tekan bola hingga zona aktif, tahan 3 detik, lalu lepaskan.</p></div><div className="repetition-count"><strong className="numeric">{live.reps}<span> / 10</span></strong><span>repetisi selesai</span></div></div><div className="hold-progress"><div className="hold-copy"><span>Waktu tahan</span><strong className="numeric">{(live.holdMs / 1000).toFixed(1)} <small>/ 3.0 detik</small></strong></div><div className="progress-track" role="progressbar" aria-label="Progres waktu tahan" aria-valuenow={Math.min(100, (live.holdMs / 3000) * 100)} aria-valuemin={0} aria-valuemax={100}><span style={{ transform: `scaleX(${Math.min(1, live.holdMs / 3000)})` }} /></div></div><div className="training-readouts"><div className="pressure-gauge"><div className="gauge-head"><span>Tekanan FSR</span><strong className="numeric">{fmt(live.gripPct)}%</strong></div><div className="gauge-track"><span style={{ transform: `scaleX(${Math.min(1, live.gripPct / 35)})` }} /></div><div className="gauge-limits"><span>Lepas ≤ 9.8%</span><span>Tekan ≥ 12.2%</span></div></div><div className="steadiness"><span className="steadiness-icon"><Activity size={20} /></span><div><span>Kestabilan gerakan</span><strong>{live.stabilityScore >= 84 ? "Stabil" : "Jaga posisi"}</strong></div></div></div><p className="training-note">Tekanan memakai logika hysteresis agar hitungan repetisi tidak berubah karena gerakan kecil.</p></div>}

        {live.state === "ISTIRAHAT" && <div className="rest-stage"><span className="rest-icon"><Hand size={24} /></span><span className="eyebrow">SEBELUM POST-TEST</span><h2>Lepaskan bola</h2><p>Bersiap untuk Post-Test. Tunggu hitung mundur selesai.</p><div className="rest-countdown numeric">{Math.ceil(live.restCountdownMs / 1000)}<small>detik</small></div><div className="rest-hint">Tekanan saat ini <strong className="numeric">{fmt(live.gripPct)}%</strong></div></div>}

        {live.state === "SELESAI" && evaluation && <EvaluationView evaluation={evaluation} onNewSession={resetSession} />}
        {live.state === "SELESAI" && !evaluation && <div className="empty-evaluation"><Activity size={22} /><strong>Menyiapkan ringkasan sesi…</strong><span>Data pengukuran sedang dirapikan.</span></div>}
      </section>

      <div className="session-footnote"><span>Device ID <strong>tg-virtual-01</strong></span><span>Interval pengiriman <strong>200 ms · 5 Hz</strong></span><span>Sumber evaluasi <strong>ESP32 100 Hz / fallback lokal 5 Hz</strong></span></div>
    </main>
    <footer className="app-footer"><span>TREMOR-GRIP membantu pemantauan latihan genggaman; bukan alat diagnosis medis atau penentu tingkat keparahan tremor.</span><span className="footer-mark">TREMOR-GRIP <span>·</span> SPRINT 1</span></footer>
  </div>;
}
