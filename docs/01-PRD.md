# 01 - Product Requirements Document (PRD): TREMOR-GRIP

## 1. Ringkasan Produk
TREMOR-GRIP adalah aplikasi web klinis untuk memantau dan mengevaluasi latihan rehabilitasi genggaman tangan pasien tremor menggunakan perangkat IoT nirkabel (ESP32 LOLIN32 Lite + MPU6050 + FSR402).

## 2. Pengguna Utama
- **Terapis / Operator:** Mengoperasikan dashboard dari laptop/desktop, mengelola data pasien, memulai sesi, memantau sinyal real-time, dan mengevaluasi hasil Pre-Test vs Post-Test.

## 3. Fitur Wajib (MVP)
1. **Autentikasi Terapis:** Login/Logout via Firebase Authentication menggunakan Email & Password atau Google Sign-In. Kedua metode hanya tersedia bagi email yang terdaftar dalam allowlist klinik `allowedTherapists`; akun Google wajib memiliki email terverifikasi.
2. **Manajemen Pasien (CRUD + Soft Delete):**
   - Tambah, lihat, ubah data pasien (Kode Pasien, Nama/Inisial, Usia, Jenis Kelamin, Tangan Terapi, Catatan).
   - **Model B (Shared Clinic Patients):** Seluruh terapis resmi dalam tim berbagi daftar pasien dan riwayat terapi yang sama; `therapistId` mencatat pembuat/pelaksana sebagai audit trail, bukan pembatas akses.
   - **Soft Delete:** Menghapus pasien hanya mengubah status `isArchived = true` agar riwayat sesi tidak hilang/rusak. Tersedia tab/filter untuk melihat atau memulihkan pasien terarsip.
3. **Dashboard Sesi Real-Time (State-Driven UI):**
   - Indikator status perangkat (Online/Offline berbasis heartbeat), pilih pasien aktif, tombol Start/Abort sesi.
   - Alur 7 State berurutan:
     1. `SIAP` (Idle)
     2. `KALIBRASI` (5 detik — ambil baseline sudut 0°)
     3. `PRE_TEST` (30 detik — genggam bola ringan, target zona 10%–25% FSR)
     4. `LATIHAN` (Target 10 repetisi — genggam ≥ ambang tekan dan tahan 3 detik, lalu lepas)
     5. `ISTIRAHAT` (Otomatis — tunggu bola dilepas + countdown 5 detik)
     6. `POST_TEST` (30 detik — prosedur identik dengan Pre-Test)
     7. `SELESAI` (Evaluasi & simpan otomatis ke Firestore)
4. **Hasil & Perbandingan Pre-Test vs Post-Test:**
   - Angka, persentase perubahan (delta), dan grafik perbandingan untuk: Frekuensi Dominan (Hz), Kekuatan Osilasi (m/s²), Indeks Stabilitas (0–100), Rata-rata Deviasi Sudut (°), dan Rata-rata Tekanan Genggam (%).
5. **Riwayat Sesi & Tren Perkembangan:**
   - Daftar sesi per pasien (tanggal, durasi latihan, repetisi, ringkasan Pre vs Post).
   - Grafik progres antar-sesi dari waktu ke waktu.
6. **Virtual ESP32 Simulator (Mode Dev):**
   - Panel simulasi di web untuk menembakkan data tremor & genggaman realistis (5 Hz) melewati seluruh 7 state agar frontend & database dapat diuji penuh tanpa hardware fisik.

## 4. Di Luar Cakupan (Out of Scope MVP)
- Diagnosis medis otomatis (skor stabilitas wajib diberi label "Indeks Prototipe, bukan skor klinis").
- Multi-device paralel dalam satu layar sesi.
