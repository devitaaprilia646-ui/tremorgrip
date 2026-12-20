# TREMOR-GRIP

Workspace terapi genggaman berbasis Next.js dan Firebase. Arsitektur target memakai Firebase Spark Plan ($0) untuk Authentication, Firestore, dan Realtime Database, serta Vercel untuk hosting web. Biaya dan kuota mengikuti batas paket masing-masing layanan; konfigurasi proyek dan batas aktual perlu dipantau oleh pemilik deployment.

## Status Sprint 5

| Modul | Status |
| --- | --- |
| Web App (Auth, Shared Clinic, CRUD pasien, simulator, auto-save sesi, riwayat, detail sesi, RTDB Live Bridge) | **Siap Produksi** |
| Firmware ESP32 | **Kode Siap, Menunggu Uji Hardware**. Lihat [catatan hardware pending](docs/06-HARDWARE-PENDING.md). |

## Menjalankan lokal

1. Jalankan `npm install`.
2. Salin `.env.example` menjadi `.env.local`, lalu isi seluruh `NEXT_PUBLIC_FIREBASE_*` dari konfigurasi aplikasi Firebase.
3. Jalankan `npm run dev` dan buka alamat lokal yang ditampilkan Next.js.

Jika variabel Firebase belum lengkap, halaman login menampilkan nama variabel yang perlu diisi. Autentikasi dan data Firebase tidak tersedia sebelum konfigurasi dilengkapi.

## Deploy ke Vercel

1. Impor repository ke Vercel dan tambahkan seluruh variabel `NEXT_PUBLIC_FIREBASE_*` dari `.env.example` pada Environment Variables untuk environment deployment yang dipakai.
2. Deploy aplikasi.
3. Daftarkan domain Vercel yang digunakan di **Firebase Console → Authentication → Settings → Authorized domains** agar login dari domain tersebut diizinkan.
4. Pastikan Firebase Authentication, Firestore, Realtime Database, dan rules proyek sudah disiapkan sebelum penggunaan.

Pengujian perangkat ESP32 fisik belum selesai. Lihat [dokumen handoff hardware](docs/06-HARDWARE-PENDING.md) sebelum mengaktifkan alur perangkat langsung.
