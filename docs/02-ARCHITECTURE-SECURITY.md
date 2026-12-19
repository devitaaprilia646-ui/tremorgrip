# 02 - Arsitektur Sistem & Keamanan (Cybersecurity)

## 1. Topologi Data
- **Edge (ESP32 LOLIN32 Lite):** Sampling MPU6050 + FSR402 di 100 Hz (Core 1). Hitung metrik live (rolling window 2 detik) & kirim ke Firebase RTDB tiap 200 ms / 5 Hz via HTTPS/TLS (Core 0).
- **Live Bridge (Firebase RTDB):** Menampung telemetry live (ditimpa terus), status heartbeat perangkat, dan perintah `START`/`ABORT` dari web.
- **Persistent Archive (Firebase Firestore):** Menyimpan data terapis, pasien, ringkasan sesi (Pre/Latihan/Post), dan downsampled waveform (150 titik per tahap 30 detik @ 5 Hz).
- **Frontend (Next.js App Router di Vercel):** Subscribe ke RTDB untuk live dashboard, baca/tulis Firestore untuk CRUD & riwayat.

## 2. Deteksi Online/Offline & Edge Cases
- Status perangkat dianggap **Offline** jika `Date.now() - status.lastSeen > 3000` ms, terlepas dari nilai boolean `status.online`.
- Jika koneksi putus di tengah sesi, UI menampilkan banner peringatan "Koneksi Perangkat Terputus — Mencoba Menyambung..." tanpa menghapus state sesi yang sedang berjalan.

## 3. Standar Cybersecurity Wajib
1. **Dilarang Test Mode:** RTDB dan Firestore Security Rules WAJIB menolak akses tanpa autentikasi (`auth != null`).
2. **Isolasi Akses (Model B — Shared Clinic Patients):**
   - Model B (`allowedTherapists`): daftar pasien, sesi, dan sub-koleksi `waveforms` dibagikan kepada seluruh terapis resmi klinik. `therapistId` wajib disimpan sebagai audit trail pembuat/pelaksana dan tidak berubah setelah dibuat. Hard delete pasien, sesi, dan waveform dilarang mutlak; gunakan soft delete pasien. Terapis dapat masuk dengan Email/Password atau Google Sign-In; akun Google harus memiliki email terverifikasi.
   - `therapistId` tetap disimpan sebagai audit trail pembuat awal dokumen, bukan pembatas akses antar-terapis.
   - Arsitektur RTDB wajib tetap $0 Spark Plan tanpa Custom Claims: perangkat ESP32 diisolasi melalui `/deviceAuth/$deviceId` dan `/deviceUids`; akses terapis ditentukan `/allowedTherapists` dengan key email huruf kecil dan titik `.` diganti koma `,`.
3. **Validasi Input Ketat:** Semua form CRUD pasien dan payload sensor dari RTDB wajib divalidasi dengan skema **Zod** sebelum diproses/disimpan.
4. **Manajemen Secret:** Kredensial Firebase Web disimpan di `.env.local` (prefix `NEXT_PUBLIC_`), tidak pernah di-commit ke Git. Kredensial Wi-Fi & akun perangkat ESP32 disimpan di file header lokal yang di-`.gitignore`.
5. **Privasi Data Pasien:** Terapkan minimisasi data—tidak menyimpan NIK, alamat lengkap, atau rekam medis sensitif di luar parameter terapi.
