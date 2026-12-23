# ROUTE REGISTRY — e-Rapor SD

Sumber kebenaran tunggal definisi route berada pada `src/app/routing/routeRegistry.ts` dan dirender secara lazy-loaded oleh `src/app/routing/AppRoutes.tsx`.

---

## 1. Route Kanonik Utama

| Path | Nama Halaman | Modul Induk | Izin Akses (`RoutePermission`) | View Component |
|---|---|---|---|---|
| `/login` | Masuk Akun & Verifikasi Email | `auth` | `public` | `features/auth/LoginPage` |
| `/dashboard` | Dashboard | `dashboard` | `authenticated` | `features/dashboard/DashboardPage` |
| `/data-pokok` | Dashboard Data Pokok | `school_data` | `admin_only` | `features/school-data/DapodikHub` |
| `/data-pokok/siswa` | Daftar & Impor Siswa | `school_data` | `admin_only` | `features/school-data/StudentsRosterPage` |
| `/data-pokok/:slug` | Sub-halaman Data Pokok Sekolah (lihat §2) | `school_data` | `admin_only` | `features/school-data/DapodikHub` |
| `/akademik/penilaian` | Input Nilai | `academics` | `authenticated` | `features/academics/GradebookPage` |
| `/akademik/mata-pelajaran` | Katalog Mapel & Penugasan (Admin) / Mata Pelajaran Saya (Guru) | `academics` | `authenticated` (dipisah peran di `AppRoutes`) | `features/academics/SubjectSetupPage` (Admin) / `features/academics/MySubjectsPage` (Guru) |
| `/akademik/mata-pelajaran/:assignmentId` | Pengelolaan Pembelajaran Penugasan (TP, KKTP, Materi, Jadwal & Riwayat) | `academics` | `authenticated` (+ guard kepemilikan `assignmentId` & backend Firestore rules) | `features/academics/MySubjectsPage` |
| `/akademik/jadwal` | Penjadwalan Guru (Admin) / Jadwal Mengajar Saya (Guru) | `academics` | `authenticated` (dipisah peran di `SchedulingPage` & backend `timetables`) | `features/scheduling/SchedulingPage` |
| `/akademik/rekap-admin` | Leger & Panel Admin Nilai | `academics` | `admin_only` | `features/academics/AdminGradesPage` |
| `/kelas` | Kelas & Kehadiran | `classes` | `classes_access` | `features/attendance/ClassesPage` |
| `/kelas/:classId` | Detail Kelas | `classes` | `classes_access` | `features/attendance/ClassesPage` |
| `/kelas/:classId/absensi` | Absensi Kelas (Wali Kelas) | `classes` | `classes_access` (+ guard Wali Kelas/Admin) | `features/attendance/ClassesPage` |
| `/kelas/:classId/absensi-mapel` | Absensi Mata Pelajaran | `classes` | `classes_access` | `features/attendance/ClassesPage` |
| `/kelas/:classId/pengaturan` | Pengaturan Kelas | `classes` | `classes_access` (+ guard Wali Kelas/Admin) | `features/attendance/ClassesPage` |
| `/rapor` | Preview & Cetak Rapor | `report_cards` | `authenticated` | `features/report-cards/RaporPreviewPage` |
| `/rapor/:rombel` | Rapor per Rombel | `report_cards` | `authenticated` | `features/report-cards/RaporPreviewPage` |
| `/rapor/:rombel/:studentId` | Rapor Detail Siswa | `report_cards` | `authenticated` | `features/report-cards/RaporPreviewPage` |
| `/laporan/analisis` | Analisis Nilai & Capaian | `reports` | `authenticated` | `features/reports/AnalyticsPage` |
| `/pengaturan/umum` | Pengaturan Sekolah & Penilaian | `settings` | `admin_only` | `features/settings/SettingsPage` |
| `/pengaturan/guru` | Manajemen Guru & Penugasan | `settings` | `admin_only` | `features/settings/TeacherManagementPage` |
| `/*` (tidak dikenali) | 404 Halaman Tidak Ditemukan | `system` | `authenticated` | `shared/components/StateFeedback#NotFoundState` |

---

## 2. Sub-Route Data Pokok Sekolah (`/data-pokok/*`)

Seluruh 40+ rute internal `DapodikRouteId` dipetakan secara bidireksional oleh `DAPODIK_SLUG_TO_ROUTE` dan `DAPODIK_ROUTE_TO_PATH`:

- **Profil & Peserta Didik**: `/data-pokok/profil-sekolah`, `/data-pokok/peserta-didik`, `/data-pokok/peserta-didik/keluar`, `/data-pokok/orang-tua`
- **GTK**: `/data-pokok/gtk/guru`, `/data-pokok/gtk/tendik`, `/data-pokok/gtk/non-aktif`
- **Sarpras**: `/data-pokok/sarpras/tanah-bangunan`, `/data-pokok/sarpras/ruang`, `/data-pokok/sarpras/alat`
- **Rombongan Belajar**: `/data-pokok/rombongan-belajar` (`reguler`, `kelas-rangkap`, `ekskul`, `wali`, `pilihan`, `sks`, `teori`, `praktik`, `daring`, `kursus`, `keaksaraan`, `pjj`, `kebekerjaan-ln`)
- **Akademik Dapodik**: `/data-pokok/kurikulum`, `/data-pokok/pembelajaran`, `/data-pokok/penugasan-guru`, `/data-pokok/jadwal`, `/data-pokok/ekstrakurikuler`
- **Periodik & Riwayat**: `/data-pokok/periodik`, `/data-pokok/riwayat-pendidikan`
- **Validasi & Administrasi**: `/data-pokok/validasi`, `/data-pokok/validasi-pusat`, `/data-pokok/import`, `/data-pokok/export`, `/data-pokok/referensi`, `/data-pokok/riwayat-perubahan`, `/data-pokok/sinkronisasi`, `/data-pokok/tarik-data`
- **Utilitas & Arsip**: `/data-pokok/pesan`, `/data-pokok/nilai/rapor`, `/data-pokok/nilai/usbn`, `/data-pokok/nilai/ukk`, `/data-pokok/nilai/upk`, `/data-pokok/unduhan`, `/data-pokok/profil`, `/data-pokok/pengaturan`, `/data-pokok/tentang`

---

## 3. Redirect URL Lama (Kompatibilitas Migrasi)

| URL Lama | Redirect Tujuan |
|---|---|
| `/`, `/home`, `/beranda` | `/dashboard` |
| `/gradebook`, `/input-nilai`, `/akademik` | `/akademik/penilaian` |
| `/subjects`, `/mapel`, `/atur-mapel`, `/mata-pelajaran-saya`, `/penugasan-mapel` | `/akademik/mata-pelajaran` |
| `/jadwal`, `/jadwal-guru`, `/penjadwalan` | `/akademik/jadwal` |
| `/admin`, `/panel-admin` | `/akademik/rekap-admin` |
| `/analytics`, `/analisis`, `/laporan` | `/laporan/analisis` |
| `/classes`, `/absensi` | `/kelas` |
| `/rapor-pdf` | `/rapor` |
| `/students`, `/siswa` | `/data-pokok/siswa` |
| `/dapodik`, `/dapodik/*` | `/data-pokok`, `/data-pokok/*` |
| `/settings`, `/pengaturan` | `/pengaturan/umum` |
| `/teachers`, `/kelola-guru`, `/guru` | `/pengaturan/guru` |

---

## 4. Penanganan Guard, Refresh, & Error

- **Auth Gate**: Pengguna yang belum login atau belum memverifikasi email selalu diarahkan ke `/login` (`resolveAuthRedirectPath`).
- **403 Akses Terbatas**: Pengguna non-admin atau guru tanpa jadwal/wali kelas yang mengetik URL terbatas secara manual akan menerima layar `AccessDeniedState` tanpa memuat komponen admin. Otorisasi data tetap ditegakkan di Firestore Rules.
- **Refresh pada Nested Route**: Express (`server.ts`) dan Firebase Hosting (`firebase.json`) melayani `index.html` untuk semua path sehingga reload browser di route nested apa pun tetap bekerja.
