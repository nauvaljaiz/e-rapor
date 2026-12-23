# Riwayat Migrasi Skema

## 2026-12-23 — Ekspansi Data Pokok Sekolah (Dapodik v2027.b)
- **Kompatibilitas mundur**: Tidak ada koleksi Firestore lama (`students`, `subjects`, `grades`, `schedules`, `members`) yang diubah atau dihapus.
- **Ekspansi section Firestore `/schools/{schoolId}/dapodik/{section}`**: Bertambah dari 10 section menjadi **12 section** dengan menambahkan `akademik` (`kurikulum`, `pembelajaran`, `penugasan`, `ekskulMaster`, `referensi`) dan `audit` (`auditLogs`, `importExportJobs`).
- **Migrasi data lokal & cloud**: `loadDapodikState()` dan `mergeDapodikCloudDocsIntoState()` otomatis mengisi default array kosong / referensi v2027.b untuk field baru sehingga data lama tetap terbaca utuh tanpa migrasi destruktif.
- **Aturan keamanan**: `firestore.rules` dan `firebase-blueprint.json` diperbarui untuk memvalidasi tepat 12 section dan membatasi akses baca/tulis hanya untuk `isSchoolAdminOrCustomOwner(schoolId)`.
- **Pembersihan keamanan**: Menghapus nilai default `webServiceToken` / `proxyUrl` hardcoded dari seed.
