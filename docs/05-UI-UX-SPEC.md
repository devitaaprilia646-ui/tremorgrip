# 05 - Spesifikasi UI/UX (TREMOR-GRIP Design System & State-Driven)

## 1. Identitas Visual & Palet Warna (Dipertahankan dari Desain Tim)
Gaya visual menggunakan tema **Pastel Clinical Glassmorphism** dengan gradasi **Sky Blue → Lavender/Purple → Soft Pink**, kontras teks tinggi, angka monospaced (`font-variant-numeric: tabular-nums`), dan sudut membulat (`radius-lg: 20px`, `radius-md: 15px`, `pill: 999px`). Mendukung **Light Mode (default)** dan **Dark Mode**.

### A. Token Warna — Light Mode (Default)
| Elemen | Nilai Warna / CSS |
| :--- | :--- |
| **Page Background** | `linear-gradient(135deg, #dff2ff 0%, #f1edff 48%, #fde5f2 100%)` (fallback: `#eaf3ff`) |
| **Card Surface (Glass)** | `rgba(255, 255, 255, 0.88)` + `backdrop-filter: blur(10px)` |
| **Card Gradient A** | `linear-gradient(135deg, #d8f0ff 0%, #e9e7ff 58%, #fde2f0 100%)` |
| **Card Gradient B** | `linear-gradient(135deg, #e5f3ff 0%, #f4e6ff 50%, #ffddec 100%)` |
| **Card Gradient C** | `linear-gradient(135deg, #fde2f1 0%, #ece7ff 52%, #d8f0ff 100%)` |
| **Brand Logo Gradient** | `linear-gradient(135deg, #7dd3fc 0%, #c084fc 50%, #f472b6 100%)` |
| **Brand Title Gradient** | `linear-gradient(90deg, #0284c7 0%, #7e22ce 52%, #db2777 100%)` |
| **Primary Button / Accent** | `linear-gradient(90deg, #38bdf8 0%, #a855f7 52%, #ec4899 100%)` |
| **Progress Bar Fill** | `linear-gradient(90deg, #7dd3fc 0%, #c084fc 52%, #f472b6 100%)` |
| **Text Primary** | `#1c2444` |
| **Text Muted** | `#5f6587` |
| **Icon Ink / Alt** | `#274487` / `#a21caf` |
| **Card Border** | `rgba(215, 204, 245, 0.72)` |
| **Chart Grid Line** | `rgba(181, 198, 235, 0.55)` |

### B. Token Warna — Dark Mode (`data-theme="dark"`)
| Elemen | Nilai Warna / CSS |
| :--- | :--- |
| **Page Background** | `linear-gradient(135deg, #0b162d 0%, #19183a 52%, #2d142c 100%)` (fallback: `#101933`) |
| **Card Surface (Glass)** | `rgba(21, 31, 58, 0.84)` + `backdrop-filter: blur(10px)` |
| **Brand Title Gradient** | `linear-gradient(90deg, #7dd3fc 0%, #d8b4fe 52%, #f9a8d4 100%)` |
| **Text Primary / Muted** | `#f3f6ff` / `#b0b9d9` |
| **Card Border** | `rgba(196, 181, 253, 0.24)` |

### C. Warna Sumbu Grafik Live (Akselerasi X / Y / Z)
- **Sumbu X (Biru):** `#2596f3` (Dark: `#7dd3fc`)
- **Sumbu Y (Pink):** `#ec4899` (Dark: `#f472b6`)
- **Sumbu Z (Ungu):** `#8b5cf6` (Dark: `#c4b5fd`)

### D. Warna Status Semantik
- **Positive / Online / Good / Done:** Text `#0f766e` (Dark: `#86efac`), Border `#a7f3d0`, BG `linear-gradient(135deg, #e8fbf3 0%, #eefdf7 100%)`.
- **Warning / Demo / Caution:** Text `#b45309` (Dark: `#fde68a`), Border `#fcd38f`, BG `linear-gradient(135deg, #fff8eb 0%, #fff1f5 100%)`.
- **Critical / Offline / Bad:** Text `#be123c` (Dark: `#fda4af`), Border `#fda4af`, BG `linear-gradient(135deg, #fff1f4 0%, #fee2e6 100%)`.
- **Neutral / Active Info:** Text `#4c1d95` (Dark: `#e9d5ff`), Border `#d8b4fe`, BG `linear-gradient(135deg, #e0f2fe 0%, #fce7f3 100%)`.

## 2. Prinsip Performa Grafik Live
- Render grafik akselerasi X/Y/Z (5 Hz, rolling window 10–30 detik) menggunakan HTML5 Canvas atau library ringan yang terisolasi di client component tersendiri agar tidak memicu re-render seluruh halaman.
- Sediakan tombol toggle legend per sumbu (`X`, `Y`, `Z`).

## 3. Struktur Navigasi
- `/login` — Login terapis.
- `/dashboard` — Workspace Sesi Live (State-Driven).
- `/patients` — CRUD Daftar Pasien (Tab Aktif & Terarsip, Modal Tambah/Edit, Konfirmasi Soft Delete/Arsip).
- `/history` — Riwayat Sesi & Grafik Tren Perkembangan antar-sesi per pasien.
- `/sessions/[id]` — Detail Hasil & Perbandingan Pre-Test vs Post-Test (tabel delta + grafik overlay).

## 4. Layout Dashboard Adaptif per State
- **Header Tetap (Selalu Tampil):** Logo & judul TREMOR-GRIP (gradasi teks), Status Pill ESP32 (Online/Offline + Baterai), Pill Sesi & Durasi, Pasien Aktif, Stepper Progres 4 Tahap Utama, dan tombol Abort/Reset.
- **Isi Utama Berubah Sesuai State:**
  - `SIAP`: Pilih pasien aktif + tombol besar gradasi "Mulai Sesi" + toggle "Mode Simulator" (dev).
  - `KALIBRASI`: Instruksi posisi netral + progress bar 5 detik + readout Pitch/Roll menuju 0°.
  - `PRE_TEST` & `POST_TEST`: Countdown 30 detik + **Target Grip Zone Bar (10%–25% hijau)** + Grafik Live Akselerasi X/Y/Z + 3 Kartu KPI Gradasi (Frekuensi Hz, Osilasi m/s², Stabilitas 0–100) + Sudut Relatif.
  - `LATIHAN`: Counter Repetisi besar (`X / 10`) + **Hold Progress Bar (0–3 detik)** + Gauge Tekanan FSR real-time + indikator kestabilan gerakan.
  - `ISTIRAHAT`: Instruksi "Lepaskan bola — bersiap untuk Post-Test" + countdown besar 5 detik.
  - `SELESAI`: Kartu Interpretasi + Tabel Evaluasi Sebelum vs Sesudah Latihan (dengan *delta pill* hijau/merah) + tombol "Lihat Detail Lengkap" atau "Sesi Baru".
- **Footer Disclaimer Wajib:** *"TREMOR-GRIP membantu pemantauan latihan genggaman; bukan alat diagnosis medis atau penentu tingkat keparahan tremor."*