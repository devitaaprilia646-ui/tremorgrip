# Catatan Hardware Pending dan Handoff Sprint 5

## Status

Sisi software web telah menyelesaikan autentikasi, Model B Shared Clinic, CRUD pasien, simulator, auto-save sesi Firestore atomik, halaman `/history` dan `/sessions/[id]`, serta RTDB Live Bridge. Aplikasi siap untuk proses deploy Vercel setelah konfigurasi Firebase proyek tersedia.

Integrasi perangkat fisik belum dikerjakan atau diverifikasi. Prototipe ESP32 LOLIN32 Lite, MPU6050, dan FSR402 sedang berada di anggota tim lain, sehingga firmware belum dapat dikompilasi, diunggah, dicocokkan dengan pinout rangkaian, atau diuji end-to-end pada perangkat aktual. Semua hal tersebut tetap menjadi pekerjaan tahap akhir.

## Checklist yang menunggu perangkat

- [ ] **Kompilasi dan upload firmware:** buka `firmware/tremor_grip_esp32/tremor_grip_esp32.ino` di Arduino IDE, pilih board LOLIN32 Lite, lalu verifikasi kompilasi dan upload. `arduino-cli` belum tersedia saat Sprint 4. Gunakan ESP32 Arduino Core **3.3.11 atau lebih baru** (API CA bundle TLS), **MPU6050_light 1.2.1**, dan **ArduinoJson 7.2.1**.
- [ ] **Cocokkan pinout fisik:** verifikasi `PIN_I2C_SDA`, `PIN_I2C_SCL`, dan `PIN_FSR_ADC` di sketch terhadap wiring aktual LOLIN32 Lite. FSR wajib menggunakan pin **ADC1**; jangan gunakan ADC2 saat Wi-Fi aktif. Nilai sketch saat ini SDA 19, SCL 23, dan FSR ADC 34, tetapi belum diverifikasi terhadap prototipe.
- [ ] **Isi kredensial lokal:** salin `firmware/tremor_grip_esp32/secrets.example.h` menjadi `secrets.h` di folder firmware. Isi Wi-Fi **2.4 GHz**, `FIREBASE_API_KEY`, `FIREBASE_DATABASE_URL`, serta kredensial akun perangkat. UID akun harus terdaftar di `/deviceAuth/tg-01` dan `/deviceUids`. Jangan commit `secrets.h`.
- [ ] **Kalibrasi bola FSR402:** ukur `fsrRaw` aktual di Serial Monitor pada **115200 baud**, saat bola bebas dan saat digenggam. Sesuaikan `FSR_PRESS_ADC` dan `FSR_RELEASE_ADC` berdasarkan rentang hasil ukur. Nilai awal di sketch adalah tekan **500 ADC** dan lepas **400 ADC**; keduanya belum dikalibrasi pada bola fisik.
- [ ] **Uji hardware → RTDB → web:** pilih sumber **Firebase RTDB Live (`tg-01`)** dan pastikan status perangkat berubah menjadi **Online**. Uji respons perintah `START` dan `ABORT`, seluruh 7 state termasuk `ISTIRAHAT` (lepas bola lalu countdown 5 detik), serta penyimpanan evaluasi dengan label sumber **ESP32 100 Hz** pada `/sessions/[id]`.
- [ ] **Pembacaan baterai (opsional/future):** pembacaan baterai belum terhubung. Nilai `0` saat ini disembunyikan di UI sampai rangkaian pembagi tegangan baterai dipasang dan pembacaannya diverifikasi.

## Kriteria penutupan handoff

Checklist di atas hanya dapat ditandai selesai setelah diuji pada prototipe aktual dan hasilnya dicatat bersama konfigurasi pin, ambang FSR, serta bukti alur RTDB dan sesi web. Status kode firmware siap untuk pengujian; status perangkat keras tetap **belum terverifikasi**.
