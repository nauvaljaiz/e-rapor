# INFORMATION ARCHITECTURE — e-Rapor SD

Struktur informasi disusun berdasarkan **aktivitas dan tanggung jawab pengguna sekolah** (*task-oriented*), bukan berdasarkan nama tabel database.

---

## 1. Hierarki 7 Modul Utama

```text
e-Rapor SD
├── 1. Dashboard (/dashboard)
│   └── Ringkasan metrik sesuai peran, peringatan operasional, jadwal hari ini, & akses cepat modul
│
├── 2. Data Pokok Sekolah (/data-pokok/*) [Admin Sekolah]
│   ├── Ringkasan Data Pokok (/data-pokok)
│   ├── Profil Sekolah (/data-pokok/profil-sekolah)
│   ├── Daftar & Impor Siswa e-Rapor (/data-pokok/siswa)
│   ├── Peserta Didik Dapodik (/data-pokok/peserta-didik, /keluar)
│   ├── Orang Tua & Wali (/data-pokok/orang-tua)
│   ├── Guru & Tendik / GTK (/data-pokok/gtk/guru, /tendik, /non-aktif)
│   ├── Sarana & Prasarana (/data-pokok/sarpras/tanah-bangunan, /ruang, /alat)
│   ├── Rombongan Belajar (/data-pokok/rombongan-belajar/*)
│   ├── Kurikulum & Pembelajaran (/data-pokok/kurikulum, /pembelajaran, /penugasan-guru)
│   ├── Jadwal & Ekstrakurikuler (/data-pokok/jadwal, /ekstrakurikuler)
│   ├── Data Periodik & Promosi (/data-pokok/periodik, /riwayat-pendidikan)
│   ├── Validasi & Sinkronisasi (/data-pokok/validasi, /validasi-pusat, /sinkronisasi)
│   └── Import, Export, Referensi & Lainnya (/data-pokok/import, /export, /referensi, /riwayat-perubahan, /pesan, /nilai/*, /unduhan, /profil, /pengaturan, /tentang)
│
├── 3. Akademik (/akademik/*)
│   ├── Input Nilai (/akademik/penilaian)
│   ├── Katalog Mapel & Jadwal (/akademik/mata-pelajaran)
│   └── Leger & Panel Admin Nilai (/akademik/rekap-admin) [Admin Sekolah]
│
├── 4. Kelas & Kehadiran (/kelas/*) [Admin, Wali Kelas, Guru Mapel Terjadwal]
│   ├── Daftar & Detail Kelas (/kelas, /kelas/:classId)
│   ├── Absensi Kelas — Wali Kelas (/kelas/:classId/absensi)
│   ├── Absensi Mata Pelajaran — Guru Mapel (/kelas/:classId/absensi-mapel)
│   └── Pengaturan Kelas (/kelas/:classId/pengaturan)
│
├── 5. Rapor (/rapor/*)
│   └── Preview, Catatan Wali Kelas, Ekskul, & Cetak/Unduh PDF (/rapor, /rapor/:rombel, /rapor/:rombel/:studentId)
│
├── 6. Laporan & Analitik (/laporan/*)
│   └── Analisis Nilai, Predikat, Remedial, & Korelasi Kehadiran (/laporan/analisis)
│
└── 7. Pengaturan (/pengaturan/*) [Admin Sekolah]
    ├── Sekolah & Penilaian (/pengaturan/umum)
    └── Manajemen Guru & Penugasan (/pengaturan/guru)
```

---

## 2. Prinsip Pemisahan Domain Kritis

1. **Pemisahan Sistem Absensi**:
   - **Absensi Kelas** (`/kelas/:classId/absensi`) dikelola oleh Wali Kelas (dan Admin) dalam konteks administrasi harian kelas dan tersimpan di koleksi `attendance`.
   - **Absensi Mata Pelajaran** (`/kelas/:classId/absensi-mapel`) dikelola oleh Guru Mata Pelajaran berdasarkan jadwal aktif (`schedules`) dan hari kalender, tersimpan di koleksi `subjectAttendanceSessions`.
   - Keduanya tetap terpisah secara rute, UI, logika akses, dan koleksi Firestore.
2. **Sumber Tunggal Penilaian & Rapor**:
   - `Input Nilai`, `Leger & Panel Admin Nilai`, `Analisis Nilai`, dan `Rapor` semuanya membaca dari `workspace.grades` yang sama tanpa duplikasi penyimpanan nilai kedua.
3. **Eliminasi Duplikasi Navigasi**:
   - Seluruh 10 tab horizontal lama dan `admin-mode-bar` duplikat telah disatukan ke sidebar 7 modul + breadcrumb kontekstual + sub-tab kontekstual di dalam Data Pokok Sekolah (tanpa double-sidebar).
