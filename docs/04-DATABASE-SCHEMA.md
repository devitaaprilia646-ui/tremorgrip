# 04 - Skema Database Firestore

## 1. Collection: `patients/{patientId}`
```json
{
  "patientCode": "PSN-001",
  "name": "Budi S.",
  "age": 64,
  "gender": "L",
  "targetHand": "KANAN",
  "notes": "Tremor ringan pada jari telunjuk",
  "therapistId": "uid_terapis",
  "isArchived": false,
  "archivedAt": null,
  "createdAt": "Timestamp",
  "updatedAt": "Timestamp"
}
```
*Aturan Soft Delete:* Tombol hapus di UI hanya meng-update `isArchived: true` dan `archivedAt: serverTimestamp()`. Query default daftar pasien memfilter `where("isArchived", "==", false)`.

## 2. Collection: `sessions/{sessionId}`
```json
{
  "sessionId": "sess_20261219_001",
  "patientId": "doc_id_pasien",
  "patientCode": "PSN-001",
  "therapistId": "uid_terapis",
  "deviceId": "tg-01",
  "status": "COMPLETED",
  "startedAt": "Timestamp",
  "completedAt": "Timestamp",
  "preTest": {
    "frequencyHz": 5.4,
    "oscillationMs2": 1.42,
    "stabilityScore": 85.8,
    "avgAbsPitchDeg": 2.1,
    "avgGripPct": 17.4
  },
  "training": {
    "targetReps": 10,
    "completedReps": 10,
    "durationMs": 54200
  },
  "postTest": {
    "frequencyHz": 4.8,
    "oscillationMs2": 1.15,
    "stabilityScore": 88.5,
    "avgAbsPitchDeg": 1.6,
    "avgGripPct": 18.1
  },
  "deltas": {
    "frequencyPct": -11.1,
    "oscillationPct": -19.0,
    "stabilityDiff": 2.7
  }
}
```

## 3. Sub-collection: `sessions/{sessionId}/waveforms/{stage}`
- `stage`: `pre_test` atau `post_test`.
- Menyimpan array `samples` maksimal 150 titik (5 Hz × 30 detik), masing-masing berisi `{ tMs, ax, ay, az, pitch, gripPct }` untuk merender ulang grafik perbandingan di halaman Riwayat Sesi tanpa membebani query daftar sesi.
