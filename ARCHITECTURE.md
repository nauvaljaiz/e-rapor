# ARCHITECTURE — e-Rapor SD

Dokumentasi ini menjelaskan arsitektur aktual aplikasi **e-Rapor SD** setelah restrukturisasi berbasis domain (*domain-oriented feature architecture*).

---

## 1. Gambaran Umum Stack

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4 (`src/index.css`), Motion (`motion/react`), Lucide Icons.
- **Backend & Persistence**: Firebase Auth, Cloud Firestore (`firestore.rules`), `localStorage` untuk cache lokal & antrean absensi offline.
- **Hosting / SPA Server**: Express SPA server (`server.ts`) dan Firebase Hosting (`firebase.json` dengan rewrite `** -> /index.html`).
- **Dokumen & Ekspor**: `jspdf` + `jspdf-autotable` (PDF Rapor & Rekap Mapel), `xlsx-js-style` (Excel Nilai, Siswa, Dapodik).

---

## 2. Struktur Direktori (`src/`)

```text
src/
├── main.tsx                           # Entry point React DOM
├── index.css                          # Design tokens, tipografi, animasi, aturan print A4
├── App.tsx                            # Composition root tipis (ErrorBoundary, MotionConfig, RouterProvider, WorkspaceProvider, AuthGate)
├── firebase.ts                        # Inisialisasi Firebase Auth & Firestore
│
├── app/                               # Lapisan shell, routing, navigasi, dan state provider aplikasi
│   ├── configuration/
│   │   └── appConfig.ts               # Konfigurasi global (nama aplikasi, path default, storage keys)
│   ├── providers/
│   │   └── WorkspaceContext.tsx       # State workspace terpusat, listener Firestore real-time, antrean offline, dan handler mutasi
│   ├── routing/
│   │   ├── routeRegistry.ts           # Daftar route kanonik, parameter dinamis, redirect URL lama, peta Dapodik & Asisten
│   │   ├── routeRegistry.test.ts      # Unit test routing, redirect, parameter, dan 404
│   │   ├── RouterContext.tsx          # History API router (pushState/replaceState/popstate)
│   │   └── AppRoutes.tsx              # Renderer lazy-loaded (React.lazy + Suspense), guard 403, dan 404
│   ├── navigation/
│   │   ├── navigationConfig.ts        # Pohon navigasi 7 modul berbasis peran & route active matching
│   │   ├── navigationConfig.test.ts   # Unit test filter menu peran & active state
│   │   └── SidebarNavigation.tsx      # Sidebar collapsible persisten + auto-expand parent + responsive drawer
│   └── layouts/
│       └── AppShellLayout.tsx         # Shell utama: Sidebar + Sticky Breadcrumb Top Bar + Main Canvas + Assistant Drawer
│
├── core/                              # Lapisan infrastruktur & kontrak lintas fitur
│   ├── auth/index.ts                  # Autentikasi Firebase & helper login/verifikasi
│   ├── authorization/
│   │   ├── roleAccess.ts              # Klasifikasi peran (Admin, Wali Kelas, Guru Mapel, Guest) & evaluasi izin route
│   │   └── roleAccess.test.ts         # Unit test otorisasi peran
│   ├── api/index.ts                   # Kontrak layanan penyimpanan cloud & sinkronisasi offline
│   ├── errors/index.ts                # ErrorBoundary & pemformat pesan galat Firestore
│   └── domain/boundaries.ts           # Kontrak kepemilikan sumber data per domain
│
├── shared/                            # Primitif UI bersama mengikuti design system bawaan
│   └── components/
│       ├── index.ts                   # Barrel ekspor seluruh primitif UI
│       ├── PageHeader.tsx             # Header halaman standar, StatusBadge, token tombol & kartu
│       ├── Modal.tsx                  # Dialog modal standar
│       ├── ConfirmModal.tsx           # Dialog konfirmasi aksi penting/destruktif
│       ├── DataTable.tsx              # Tabel data reusable (pencarian, sortir, paginasi, toggle kolom, ekspor CSV)
│       ├── FormField.tsx              # Field form & kelas input/select/textarea standar
│       ├── StateFeedback.tsx          # LoadingState, EmptyState, ErrorState, AccessDeniedState (403), NotFoundState (404)
│       ├── MotionPrimitives.tsx       # Primitif transisi motion/react
│       ├── NotificationViewport.tsx   # Toast notifikasi global
│       ├── ErrorBoundary.tsx          # Penangkap galat render React
│       └── TableTooltip.tsx           # Tooltip header tabel penilaian
│
├── features/                          # Modul fitur berbasis domain bisnis sekolah
│   ├── auth/                          # LoginPage (Masuk, Daftar, Reset Sandi, Verifikasi Email)
│   ├── dashboard/                     # DashboardPage (Ringkasan & akses cepat berbasis peran)
│   ├── school-data/                   # StudentsRosterPage, DapodikHub, & 22 sub-halaman dapodik/
│   ├── academics/                     # GradebookPage, SubjectSetupPage, SubjectScheduleEditorSection, AdminGradesPage
│   ├── attendance/                    # ClassesPage, ClassAttendancePanel, SubjectAttendancePanel, TeachingScheduleManager
│   ├── report-cards/                  # RaporPreviewPage
│   ├── reports/                       # AnalyticsPage
│   ├── settings/                      # SettingsPage, TeacherManagementPage
│   └── assistant/                     # TeacherAssistantChat & 5 panel di panels/
│
├── data/                              # Data referensi pendidikan, navigasi Dapodik, & seed
├── services/                          # Implementasi Firestore & LocalStorage (`raporStorage`, `dapodikStorage`, `attendanceSyncService`)
├── types/                             # Definisi tipe domain (`rapor.ts`, `dapodik.ts`)
└── utils/                             # Logika bisnis murni (penilaian, absensi, analitik, ekspor PDF/XLSX, validasi, interactiveHelp) & unit tests
```

---

## 3. Aliran Data & Code Splitting

1. **Unidirectional State**: `WorkspaceProvider` menyimpan state terautentikasi, menyinkronkan listener real-time Firestore (`students`, `subjects`, `member`), memproses antrean absensi offline saat koneksi pulih, dan mengekspos mutasi tervalidasi ke seluruh fitur.
2. **Route-Level Code Splitting**: Seluruh 11 halaman fitur dimuat melalui `React.lazy` di `src/app/routing/AppRoutes.tsx` dengan `Suspense` (`LoadingState`), menurunkan ukuran chunk awal dari **1.733 kB** menjadi **735 kB** (-58%).
3. **Zero Circular Dependencies**: Diverifikasi melalui analisis graf import statis (0 siklus).
4. **Otorisasi Berlapis**:
   - Lapisan UI menyembunyikan menu yang tidak relevan bagi peran pengguna.
   - Lapisan Router (`AppRoutes.tsx`) mengevaluasi `canAccessRoutePermission` dan merender `AccessDeniedState` (403) jika URL terbatas diakses langsung.
   - Lapisan Backend (`firestore.rules`) menegakkan RBAC + ABAC penuh pada seluruh koleksi Firestore.
