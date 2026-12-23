# ARCHITECTURE AUDIT — e-Rapor SD

> Audit menyeluruh sebelum restrukturisasi arsitektur kode, routing, dan information architecture (IA).

---

## 1. Ringkasan Teknologi & Arsitektur Aktual

| Aspek | Kondisi Saat Ini |
|---|---|
| Framework UI | React 19 (`react`, `react-dom`) + TypeScript 7 (`strict`-compatible, `noEmit`) |
| Bundler & Dev Server | Vite 8 (`@vitejs/plugin-react`, `@tailwindcss/vite`) + Express SPA server (`server.ts`) |
| Styling & Design System | Tailwind CSS v4 (`src/index.css`), font `Plus Jakarta Sans` (display), `Public Sans` (body), `JetBrains Mono` (mono), palet institutional light `slate-50`/`white`/`sky-800`/`sky-900`, animasi `motion/react` (`MotionPrimitives.tsx`) |
| Backend & Database | Firebase Auth (Google + Email/Password + Email Verification) & Cloud Firestore (`firestore.rules` dengan RBAC + ABAC ketat) + Firebase Hosting (`** -> /index.html`) |
| Offline & Persistence | `localStorage` untuk workspace cache, `DapodikState`, antrean absensi offline (`attendanceSync.ts`), dan riwayat asisten bantuan |
| Export / Import | `jspdf` + `jspdf-autotable` (PDF Rapor & Rekap Mapel), `xlsx-js-style` (Excel Nilai, Siswa, Dapodik) |
| Pengujian Eksisting | 19 berkas unit test (`*.test.ts`), **140/140 lulus** via `npx tsx --test`; `tsc --noEmit` lulus (0 galat); `vite build` lulus |
| Ukuran Bundle Awal | Main chunk `index-*.js` sebesar **1.733,52 kB** (belum ada lazy loading / code splitting per halaman) |

---

## 2. Struktur Proyek Saat Ini & Temuan Masalah

### 2.1 Struktur Direktori Eksisting
```text
src/
├── App.tsx                       # 2.780 baris — god component (auth, state, sync, CRUD, layout, nav, routing)
├── firebase.ts                   # Konfigurasi Firebase Auth & Firestore
├── index.css                     # Design tokens, print styles, utility classes
├── main.tsx                      # Entry point
├── components/                   # 23 file datar campur aduk + 2 subfolder (assistant/, dapodik/)
│   ├── AdminGradesPanel.tsx      # 1.216 baris
│   ├── AnalyticsView.tsx         # 1.554 baris
│   ├── ClassAttendancePanel.tsx  # 1.853 baris
│   ├── ClassesView.tsx           # 2.285 baris
│   ├── ConfirmModal.tsx          # 153 baris
│   ├── DapodikHub.tsx            # 1.885 baris (berisi router & sidebar kedua yang terisolasi)
│   ├── ErrorBoundary.tsx
│   ├── GradebookSheet.tsx        # 2.526 baris
│   ├── LoginPage.tsx             # 651 baris
│   ├── MotionPrimitives.tsx
│   ├── NotificationViewport.tsx
│   ├── RaporPreviewView.tsx      # 1.033 baris
│   ├── SettingsView.tsx          # 967 baris
│   ├── StudentsAndSettingsView.tsx # 1.457 baris — ORPHAN / DEAD DUPLICATE!
│   ├── StudentsView.tsx          # 1.068 baris
│   ├── SubjectAttendancePanel.tsx# 1.461 baris
│   ├── SubjectScheduleEditorSection.tsx
│   ├── SubjectSetupPage.tsx      # 2.060 baris
│   ├── TableTooltip.tsx
│   ├── TeacherAssistantChat.tsx  # 1.277 baris
│   ├── TeacherManagementView.tsx # 1.129 baris
│   ├── TeachingScheduleManager.tsx
│   ├── assistant/                # 5 komponen panel asisten
│   └── dapodik/                  # 26 komponen halaman & primitif UI Dapodik
├── data/                         # dapodikNavigation.ts, dapodikReferences.ts, dapodikSeed.ts
├── services/                     # raporStorage.ts (3.311 baris), dapodikStorage.ts, attendanceSyncService.ts
├── types/                        # rapor.ts, dapodik.ts
└── utils/                        # 21 modul utilitas + 19 unit test + interactiveHelp/ (14 file)
```

### 2.2 Masalah Utama yang Ditemukan

1. **Monolit `src/App.tsx` (2.780 baris)**:
   - Menggabungkan autentikasi, state workspace, listener real-time Firestore, antrean sinkronisasi offline, seluruh 25+ mutation handler, navigasi desktop/mobile, header, dan rendering 10 view dalam satu berkas.
2. **Tidak Ada Sistem Routing URL yang Sebenarnya**:
   - Aplikasi hanya menyinkronkan `/login` dan `/` via `window.history.replaceState`.
   - Seluruh 10 halaman utama (`activeTab`), 40+ sub-halaman Data Pokok (`DapodikHub.activeRoute`), serta detail kelas (`ClassesView.activeRombel` + `detailMode`) hanya disimpan di state React lokal.
   - Refresh browser selalu mengembalikan pengguna ke tab `gradebook`; tombol Back/Forward browser tidak berfungsi; tidak ada deep link; tidak ada halaman 404 maupun halaman 403 terstruktur.
3. **Navigasi Terlalu Padat, Datar, dan Duplikatif**:
   - Header desktop menampilkan hingga **10 tab horizontal datar** sekaligus untuk Admin (`Input Nilai`, `Analisis Nilai`, `Atur Mapel`, `Rapor PDF`, `Kelas`, `Siswa`, `Data Pokok`, `Pengaturan`, `Kelola Guru`, `Panel Admin`).
   - Di bawah header terdapat `admin-mode-bar` yang **menduplikasi 3 tombol** (`Data Pokok`, `Kelola Guru`, `Panel Admin`), dan drawer mobile mengulang 3 tombol yang sama lagi.
   - Tidak ada halaman **Dashboard** beranda berbasis peran — pengguna langsung dihadapkan pada spreadsheet nilai.
   - Tidak ada breadcrumb terpadu di shell utama aplikasi.
   - `DapodikHub` menumpuk sidebar kedua di dalam `<main>` dengan submenu yang tumpang tindih secara semantik (`Pengaturan`, `Nilai & Rapor`) dengan menu aplikasi utama.
4. **Berkas Duplikat / Orphan**:
   - `src/components/StudentsAndSettingsView.tsx` (1.457 baris) tidak diimpor oleh berkas mana pun di aplikasi (sisa sebelum pemisahan `StudentsView.tsx` dan `SettingsView.tsx`).
5. **Komponen UI Reusable Terkurung di Folder Fitur**:
   - Primitif desain seperti `PageHeader`, `Modal`, `DataTable`, `FormField`, `StatusBadge`, dan token tombol hanya ada di `src/components/dapodik/Dapodik*.tsx` sementara halaman lain mengulang pola header, empty state, loading state, dan tombol secara terpisah.
6. **Tidak Ada Pengelompokan Domain (`features/`, `app/`, `core/`, `shared/`)**:
   - Semua komponen halaman, layout, dan primitif UI menumpuk rata di `src/components/`.
7. **Tidak Ada Code Splitting / Lazy Loading**:
   - Seluruh 10 modul besar dimuat secara sinkron pada bundle awal (`1,73 MB` un-gzipped).

---

## 3. Inventaris Lengkap Halaman & Sub-Halaman Eksisting

### 3.1 Halaman Utama (Sebelumnya State `activeTab`)

| # | Nama Lama | State / URL Lama | Fungsi Utama | Role Akses | Entitas Firestore / Lokal | Komponen |
|---|---|---|---|---|---|---|
| 1 | Login & Verifikasi Email | `/login` | Masuk Google/Email, Daftar, Reset Sandi, Verifikasi Email | Guest / Unverified | Firebase Auth | `LoginPage.tsx` |
| 2 | Input Nilai | `activeTab='gradebook'` (`/`) | Spreadsheet nilai TP/KKTP/SLM/SAS, kehadiran, sikap, ekspor Excel & Rekap PDF | Admin, Guru (scoped) | `students`, `subjects`, `grades` | `GradebookSheet.tsx` |
| 3 | Analisis Nilai | `activeTab='analytics'` | Analitik capaian nilai, distribusi predikat, remedial, korelasi kehadiran, ekspor CSV | Admin, Guru (scoped) | `students`, `subjects`, `grades` | `AnalyticsView.tsx` |
| 4 | Atur Mapel | `activeTab='subjects'` | Katalog mapel, konfigurasi TP/KKTP/SLM/KKM per tingkat, penugasan guru & jadwal mapel | Admin, Guru (mapel sendiri/diampu) | `subjects`, `schedules` | `SubjectSetupPage.tsx`, `SubjectScheduleEditorSection.tsx` |
| 5 | Rapor PDF | `activeTab='rapor'` | Pratinjau rapor siswa, catatan wali kelas, ekskul, tanda tangan, cetak/unduh PDF 1 siswa / 1 kelas, ekspor Excel | Admin, Guru (scoped) | `students`, `subjects`, `grades`, `notes`, `school` | `RaporPreviewView.tsx` |
| 6 | Kelas | `activeTab='classes'` | Direktori kelas, info kelas, **Absensi Kelas (Wali Kelas)**, **Absensi Mata Pelajaran (Guru Mapel terjadwal)**, Pengaturan Kelas, Jadwal Mengajar, Audit Log, Antrean Offline | Admin, Wali Kelas, Guru Mapel terjadwal | `school`, `classSettings`, `attendance`, `schedules`, `subjectAttendanceSessions`, `attendanceAuditLogs` | `ClassesView.tsx`, `ClassAttendancePanel.tsx`, `SubjectAttendancePanel.tsx`, `TeachingScheduleManager.tsx` |
| 7 | Siswa | `activeTab='students'` | Daftar siswa per rombel, tambah/edit/hapus siswa, impor CSV & Excel (.xlsx), ekspor rekap Excel | Admin | `students`, `grades` | `StudentsView.tsx` |
| 8 | Data Pokok | `activeTab='dapodik'` | Hub Data Pokok Sekolah (acuan Dapodik v2027) berisi 40+ sub-halaman internal | Admin | `schools/{id}/dapodik/*`, `students`, `school`, `subjects`, `schedules` | `DapodikHub.tsx` + 21 halaman di `components/dapodik/` |
| 9 | Pengaturan | `activeTab='settings'` | Identitas sekolah, TA/Semester, bobot penilaian & KKM, sinkronisasi cloud, reset lokal/cloud | Admin | `school`, `config` | `SettingsView.tsx` |
| 10 | Kelola Guru | `activeTab='teachers'` | Daftar akun guru, penetapan mapel diampu, rombel, dan penunjukan wali kelas (`homeroomRombels`) | Admin | `members`, `admins`, `school` | `TeacherManagementView.tsx` |
| 11 | Panel Admin | `activeTab='admin'` | Leger nilai lintas rombel & mapel, edit cepat nilai admin, manajemen akun Admin Sekolah | Admin | `grades`, `admins`, `students`, `subjects` | `AdminGradesPanel.tsx` |
| 12 | *(Orphan)* StudentsAndSettings | *(tidak dapat diakses)* | Duplikat usang gabungan `StudentsView` + `SettingsView` | — | — | `StudentsAndSettingsView.tsx` (**hapus**) |

### 3.2 Sub-Halaman Internal `DapodikHub` (Sebelumnya Hanya State `activeRoute`)

1. **Data Pokok Sekolah**: `dashboard`, `Sekolah`, `PesertaDidik`, `PesertaDidikKeluar`, `OrangTuaWali`, `Guru`, `Tendik`, `PtkNonAktif`, `TanahBangunan`, `Ruang`, `AlatAngkutanBuku`, `RombonganBelajar` (+ 12 jenis rombel Dapodik: `KelasRangkap`, `Ekstrakurikuler`, `Wali`, `Pilihan`, `Sks`, `Teori`, `Praktek`, `Daring`, `Kursus`, `Keaksaraan`, `PJJ`, `KebekerjaanLuarNegeri`), `Kurikulum`, `Pembelajaran`, `PenugasanGuru`, `Jadwal`, `EkskulMaster`, `DataPeriodik`, `RiwayatPendidikan`.
2. **Administrasi Data**: `Validasi`, `ValidasiPusat`, `ImportData`, `ExportData`, `Referensi`, `RiwayatPerubahan`, `Sinkronisasi` (`TarikData`).
3. **Utilitas & Lainnya**: `pesan`, `Rapor`/`Usbn`/`Ujikom`/`Upk` (arsip nilai Dapodik), `Unduhan`, `ProfilPengguna`, `Pengaturan`, `Tentang`.

### 3.3 Fitur Cross-Cutting (Selalu Tersedia)
- **Asisten Bantuan Interaktif (`TeacherAssistantChat`)**: Drawer panduan langkah-demi-langkah, FAQ, troubleshooting, checklist/to-do, riwayat percakapan, laporan kendala tersanitasi.
- **Sistem Notifikasi (`NotificationViewport` + `notifications.ts`)**: Toast deduplikasi global.
- **Error Boundary (`ErrorBoundary.tsx`)**: Penanganan crash React.

---

## 4. Audit Dependency & Batas Domain

- **Circular Dependencies**: `0` (bersih — harus tetap `0` setelah refactoring).
- **Orphan Files**: `1` (`src/components/StudentsAndSettingsView.tsx`).
- **Hub Import Tertinggi**: `src/types/rapor.ts` (47), `src/utils/grading.ts` (31), `src/types/dapodik.ts` (29), `src/components/MotionPrimitives.tsx` (27), `src/components/dapodik/DapodikPageHeader.tsx` (22).
- **Domain Source of Truth**:
  - Identitas Siswa → `workspace.students` (`schools/{id}/students`), diperkaya oleh `DapodikState.pdExtended` tanpa menduplikasi identitas inti.
  - Identitas Guru & Akun → `schoolMembers` + `adminUsers` untuk autentikasi/otorisasi; `DapodikState.ptk` untuk data kepegawaian GTK.
  - Rombel & Kelas → `workspace.school.classProfiles` + `workspace.students`, tersinkron dengan `DapodikState.rombel`.
  - Kurikulum & Mapel → `workspace.subjects` (katalog akademik e-Rapor) + `DapodikState.kurikulum`/`pembelajaran`.
  - Absensi → **Terpisah tegas**: `attendanceLogs` (Absensi Kelas oleh Wali Kelas/Admin) vs `subjectAttendanceSessions` + `schedules` (Absensi Mapel oleh Guru Mapel terjadwal/Admin).
  - Penilaian & Rapor → `workspace.grades` & `workspace.notes` menjadi sumber tunggal untuk `GradebookSheet`, `AnalyticsView`, `AdminGradesPanel`, dan `RaporPreviewView`.

---

## 5. Risiko Refactoring & Mitigasi

| Risiko | Mitigasi |
|---|---|
| Putusnya import pada 140 unit test atau file utilitas | Pertahankan kompatibilitas kontrak `utils/`, `types/`, `services/` melalui modul domain & barrel/re-export yang bersih, serta jalankan `tsc --noEmit` + seluruh unit test setiap fase. |
| Perubahan perilaku hak akses / kebocoran menu atau route | Terapkan guard otorisasi pada route registry (UI 403) **dan** jangan mengubah `firestore.rules` yang sudah terverifikasi. |
| Putusnya navigasi Asisten Bantuan (`TeacherAssistantChat`) | Map `AssistantTabId` secara deterministik ke route baru pada router terpusat. |
| Putusnya refresh browser pada nested route | Pastikan Express (`server.ts`) & Firebase Hosting (`firebase.json`) melayani SPA fallback untuk semua route, dan router menggunakan History API (`pushState`/`popstate`). |
| Perubahan visual / regresi design system | Pertahankan 100% token warna, font, border, spacing, dan `MotionPrimitives` eksisting dari `src/index.css`. |

---

## 6. Rekomendasi Arsitektur Target

1. **Information Architecture 7 Modul Berbasis Tugas**:
   - `Dashboard` (`/dashboard`)
   - `Data Pokok Sekolah` (`/data-pokok/*` — termasuk Daftar & Impor Siswa `/data-pokok/siswa`)
   - `Akademik` (`/akademik/penilaian`, `/akademik/mata-pelajaran`, `/akademik/rekap-admin`)
   - `Kelas & Kehadiran` (`/kelas`, `/kelas/:classId`, `/kelas/:classId/absensi`, `/kelas/:classId/absensi-mapel`, `/kelas/:classId/pengaturan`)
   - `Rapor` (`/rapor`, `/rapor/:rombel`, `/rapor/:rombel/:studentId`)
   - `Laporan & Analitik` (`/laporan/analisis`)
   - `Pengaturan` (`/pengaturan/umum`, `/pengaturan/guru`)
2. **Sistem Routing Terpusat (`src/app/routing/`)**:
   - Route Registry terdeklarasi, parameter matching, legacy redirects, 404 & 403 views, History API navigation, lazy-loaded route views (`React.lazy` + `Suspense`).
3. **Navigasi Terpadu Berbasis Peran (`src/app/navigation/` & `src/app/layouts/`)**:
   - Sidebar modular collapsible (desktop) + responsive drawer (mobile/tablet) + header bar bersih dengan breadcrumb kontekstual, role badge, tombol sinkronisasi cloud, dan akun — **menghilangkan duplikasi tab horizontal + admin-mode-bar**.
   - Menu difilter secara dinamis untuk **Admin Sekolah**, **Wali Kelas**, dan **Guru Mata Pelajaran**.
4. **Struktur Direktori Modular (`src/app/`, `src/core/`, `src/shared/`, `src/features/`)**:
   - Memecah god-component `App.tsx` ke `AppProviders` (`WorkspaceProvider`, `RouterProvider`), `AppLayout`, `AppRoutes`, dan folder fitur (`dashboard`, `school-data`, `academics`, `attendance`, `report-cards`, `reports`, `settings`, `auth`, `assistant`).
5. **Komponen Reusable Terstandar (`src/shared/components/`)**:
   - Mempromosikan `PageHeader`, `Modal`, `ConfirmModal`, `DataTable`, `FormField`, `StatusBadge`, `StateFeedback` (`LoadingState`, `EmptyState`, `ErrorState`, `AccessDeniedState`, `NotFoundState`), `MotionPrimitives`, `NotificationViewport`, `ErrorBoundary`, `TableTooltip` sebagai primitif bersama.
