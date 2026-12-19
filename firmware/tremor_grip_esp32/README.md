# TREMOR-GRIP ESP32 (`tg-01`)

Firmware Arduino IDE untuk LOLIN32 Lite, MPU6050, FSR402, dan Firebase RTDB.

## Pin

| Sinyal | GPIO | Sambungan |
| --- | ---: | --- |
| I2C SDA | 19 | SDA MPU6050 |
| I2C SCL | 23 | SCL MPU6050 |
| FSR402 | 34 (ADC1) | Titik tengah pembagi tegangan FSR dan resistor |
| GND / 3V3 | GND / 3V3 | MPU6050 dan rangkaian FSR |

Wiring I2C dapat disesuaikan dengan pin yang benar-benar dipakai tim; samakan `PIN_I2C_SDA` dan `PIN_I2C_SCL`. LOLIN32 Lite tidak mengekspos GPIO 21. GPIO FSR wajib ADC1 (misalnya 34); jangan gunakan ADC2 karena Wi-Fi aktif. Gunakan pembagi tegangan FSR402 dan jangan hubungkan sinyal analog di atas 3.3 V.

## Persiapan Arduino IDE

Pilih board **LOLIN32 Lite** (paket **esp32 by Espressif Systems**, versi 3.3.11 atau lebih baru) dan pasang library berikut melalui Library Manager:

- **MPU6050_light** 1.2.1 (rfetick)
- **ArduinoJson** 7.2.1 (Benoit Blanchon)

`WiFi`, `WiFiClientSecure`, `HTTPClient`, `Wire`, dan FreeRTOS disediakan core ESP32. Core ESP32 3.3.11 menyediakan bundle CA bawaan yang digunakan untuk verifikasi HTTPS. Buka `tremor_grip_esp32.ino` di Arduino IDE. Salin `secrets.example.h` menjadi `secrets.h` di folder yang sama, lalu isi kredensial Firebase dan Wi-Fi. File `secrets.h` dikecualikan dari Git. Akun perangkat harus sudah memiliki UID yang terdaftar di `/deviceAuth/tg-01` dan `/deviceUids` sesuai aturan proyek.

Saat boot, letakkan MPU6050 diam sebelum kalibrasi offset satu kali. Firmware menggunakan Firebase Auth Email/Password REST API dan refresh token. NTP harus valid sebelum heartbeat RTDB ditulis. `batteryPct` bernilai 0 (belum tersedia) karena papan dan wiring ini tidak punya pembacaan baterai terkalibrasi. Semua tulis RTDB dilakukan per child (`live`, `status`, `summary`) sesuai rules.

## Ambang FSR402

Ambang awal `FSR_PRESS_ADC=500` dan `FSR_RELEASE_ADC=400` mencerminkan kontrak web (sekitar 12.2% untuk mulai tekan dan 9.8% untuk lepas). Nilai bergantung pada bola, resistor, pemasangan, dan ADC board. Buka Serial Monitor 115200 baud, catat rentang `fsrRaw` saat bola bebas dan saat diremas, lalu atur kedua konstanta di `.ino`: ambang tekan harus di atas ambang lepas. Jalankan kalibrasi dengan bola tidak ditekan; pastikan pembacaan tidak menyentuh rail 0/4095. Lakukan beberapa genggaman sebelum menetapkan ambang, dan ulangi bila posisi FSR atau resistor berubah.

## Serial Monitor

Satu baris status per detik, tidak mengikuti laju sampling 100 Hz:

```text
state=PRE_TEST fsrRaw=390 fsrPercent=9.52 pitch=1.80 dominantFreqHz=5.20 oscillationMs2=1.35 wifi=connected ntp=valid auth=valid httpError=0
```

`httpError=0` berarti tidak ada error HTTP terakhir; selain itu nilainya kode HTTP atau kode transport negatif. Waktu RTDB memakai epoch Unix milidetik 64-bit.
