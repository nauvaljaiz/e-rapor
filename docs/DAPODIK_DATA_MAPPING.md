# Pemetaan Data Dapodik (Data Pokok Sekolah)

Sumber referensi utama: **Portal Resmi Dapodik Kemendikdasmen** (`https://dapo.kemendikdasmen.go.id/`), acuan patch **v2027.b**, **Semester Ganjil TA 2026/2027** (tanggal verifikasi: 2026-12-23).

## Prinsip Utama
1. Aplikasi **e-Rapor SD Kurikulum Merdeka** tetap menjadi sumber otoritatif untuk data siswa inti (`Student`), profil sekolah dasar (`SchoolProfile`), mata pelajaran (`SubjectInfo`), nilai rapor (`StudentSubjectGrade`), dan jadwal mengajar (`TeachingSchedule`).
2. Modul **Data Pokok Sekolah** melengkapi entitas yang belum ada tanpa menduplikasi atau mengganti koleksi Firestore yang sudah berjalan.
3. Klasifikasi setiap atribut: `Wajib`, `Opsional`, `Wajib Kondisional`, `Tidak Berlaku (SD)`, `Dikelola Sekolah`, `Verifikasi Dinas/Pusat`, `Referensi Pusat`.

## Matriks Pemetaan Entitas

| Entitas Lokal | Target Dapodik | Klasifikasi | Status | Catatan |
|---|---|---|---|---|
| `SchoolProfile.npsn` | `sekolah.npsn` | Wajib / Verifikasi Pusat | Mapped | 8 digit angka, disinkronkan dua arah |
| `SchoolProfile.schoolName` | `sekolah.nama` | Wajib | Mapped | Sinkron dengan kop rapor |
| `DapodikSekolahData` | `sekolah` (rinci, periodik, listrik, internet, sanitasi) | Dikelola Sekolah | Mapped | Dilengkapi RT/RW, fax, SK izin operasional, provider internet, bandwidth, sanitasi |
| `Student` + `DapodikPdExtended` | `peserta_didik` (10 tab profil) | Wajib / Kondisional | Mapped | NIK/KK disamarkan secara default |
| `DapodikPdExtended.ayah/ibu/wali` | `orang_tua_wali` | Wajib Kondisional | Mapped | Status hidup ayah/ibu wajib sesuai pembaruan v2027 |
| `DapodikPdExtended.periodikHistory[]` | `peserta_didik_longitudinal` | Dikelola Sekolah | Mapped | Disimpan per tahun ajaran + semester (tidak menimpa riwayat lama) |
| `DapodikPtkItem` | `ptk` | Wajib / Kondisional | Mapped | Identitas terpisah dari `penugasanHistory[]` |
| `DapodikTanahItem` → `Bangunan` → `Ruang` → `Sarana` | `tanah`, `bangunan`, `ruang`, `alat/buku` | Dikelola Sekolah | Mapped | Hierarki wajib dengan deteksi relasi yatim (*orphan*) |
| `DapodikRombelItem` | `rombongan_belajar` | Dikelola Sekolah | Mapped | Mendukung kelas 1–6 dan Kelas Rangkap SD |
| `DapodikKurikulumItem` | `kurikulum` | Referensi Pusat | Mapped | Dilengkapi kode mapel, kelompok, dan alokasi JP |
| `DapodikPembelajaranItem` | `pembelajaran` | Dikelola Sekolah | Mapped | Terintegrasi dengan `workspace.subjects` |
| `DapodikPenugasanItem` | `ptk_terdaftar` / tugas tambahan | Dikelola Sekolah | Mapped | Terpisah dari akun login |
| `TeachingSchedule` + `DapodikJadwalItem` | `jadwal` | Dikelola Sekolah | Partially mapped | Deteksi bentrok guru/rombel/ruang otomatis |
| `DapodikEkskulMasterItem` | `ekstrakurikuler` | Dikelola Sekolah | Mapped | Terpisah dari intrakurikuler |
| Rombel SKS/Keaksaraan/PJJ/Kebekerjaan LN | Khusus non-SD | Tidak Berlaku (SD) | Not applicable | Ditandai eksplisit pada validasi & antarmuka |
| Sinkronisasi server pusat Dapodik | Web service pusat | Verifikasi Dinas/Pusat | Needs verification | Tidak ada endpoint tulis resmi; gunakan ekspor paket kesiapan JSON |
