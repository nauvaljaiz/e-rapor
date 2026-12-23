# REFACTORING HISTORY — e-Rapor SD

Catatan perubahan struktural yang benar-benar diimplementasikan selama refactoring arsitektur dan Information Architecture (IA).

---

## 1. Pemecahan God-Component & Lapisan Aplikasi

- **`src/App.tsx`**: Disederhanakan dari **2.780 baris** menjadi **117 baris** (composition root bersih).
- **`src/app/providers/WorkspaceContext.tsx`** *(baru)*: Mengekstrak seluruh state workspace, autentikasi Firebase, sinkronisasi real-time Firestore, antrean absensi offline, dan seluruh handler CRUD dari `App.tsx`.
- **`src/app/configuration/appConfig.ts`** *(baru)*: Konstanta aplikasi dan storage keys sidebar.
- **`src/core/`** *(baru)*: Menambahkan `core/authorization/roleAccess.ts`, `core/auth/index.ts`, `core/api/index.ts`, `core/errors/index.ts`, dan `core/domain/boundaries.ts`.

---

## 2. Sistem Routing Terpusat & Kompatibilitas URL Lama

- **`src/app/routing/routeRegistry.ts`** *(baru)*: Mendaftarkan seluruh route kanonik 7 modul, parameter nested `/kelas/:classId/:subView`, `/rapor/:rombel/:studentId`, 40+ slug `/data-pokok/*`, redirect URL lama (`LEGACY_REDIRECTS`), serta pemetaan `ASSISTANT_TAB_TO_PATH`.
- **`src/app/routing/RouterContext.tsx`** *(baru)*: Implementasi History API (`pushState`, `replaceState`, `popstate`) dengan auto-redirect URL lama.
- **`src/app/routing/AppRoutes.tsx`** *(baru)*: Code splitting berbasis `React.lazy` + `Suspense` untuk seluruh 11 halaman fitur, guard 403 (`AccessDeniedState`), dan 404 (`NotFoundState`).
- **Ukuran bundle awal (`vite build`)**: Turun dari **1.733,52 kB** (`420,31 kB` gzip) menjadi **735,23 kB** (`207,85 kB` gzip) — pengurangan **58%**.

---

## 3. Redesign Information Architecture & Navigasi Berbasis Peran

- **`src/features/dashboard/DashboardPage.tsx`** *(baru)*: Halaman beranda `/dashboard` dengan metrik, peringatan, jadwal hari ini, dan akses cepat yang terisolasi sesuai peran (`Admin Sekolah`, `Wali Kelas`, `Guru Mapel`).
- **`src/app/navigation/navigationConfig.ts` & `SidebarNavigation.tsx`** *(baru)*: Menggantikan 10 tab horizontal datar + `admin-mode-bar` duplikat dengan sidebar collapsible 7 modul + auto-expand parent aktif + persistensi `localStorage` + drawer mobile.
- **`src/app/layouts/AppShellLayout.tsx`** *(baru)*: Header atas bersih dengan breadcrumb kontekstual, tombol sinkronisasi cloud, akun, dan integrasi `TeacherAssistantChat`.
- **`src/features/school-data/DapodikHub.tsx`** *(diperbarui)*: Terintegrasi langsung dengan URL `/data-pokok/*`; menghilangkan double-sidebar pada mode `embeddedInAppShell` dan menambahkan bar sub-tab kontekstual + drawer pencarian **Semua Modul**.
- **`src/features/attendance/ClassesPage.tsx`** *(diperbarui)*: Terintegrasi langsung dengan URL `/kelas/:classId`, `/kelas/:classId/absensi`, `/kelas/:classId/absensi-mapel`, dan `/kelas/:classId/pengaturan`.

---

## 4. Pemindahan File ke Struktur Berbasis Domain & Pembersihan Dead Code

- **Dihapus (Orphan Duplicate)**: `src/components/StudentsAndSettingsView.tsx` (1.457 baris, tidak lagi diimpor di mana pun).
- **Dipromosikan ke `src/shared/components/`**:
  - `ConfirmModal.tsx`, `ErrorBoundary.tsx`, `MotionPrimitives.tsx`, `NotificationViewport.tsx`, `TableTooltip.tsx`
  - `DapodikPageHeader.tsx` → `PageHeader.tsx`
  - `DapodikModal.tsx` → `Modal.tsx`
  - `DapodikFormField.tsx` → `FormField.tsx`
  - `DapodikDataTable.tsx` → `DataTable.tsx`
  - Ditambahkan `StateFeedback.tsx` dan barrel `index.ts`.
- **Dipindahkan ke `src/features/`** (folder `src/components/` lama telah bersih dan dihapus):
  - `features/auth/LoginPage.tsx`
  - `features/dashboard/DashboardPage.tsx`
  - `features/school-data/StudentsRosterPage.tsx`, `DapodikHub.tsx`, `dapodik/*`
  - `features/academics/GradebookPage.tsx`, `SubjectSetupPage.tsx`, `SubjectScheduleEditorSection.tsx`, `AdminGradesPage.tsx`
  - `features/attendance/ClassesPage.tsx`, `ClassAttendancePanel.tsx`, `SubjectAttendancePanel.tsx`, `TeachingScheduleManager.tsx`
  - `features/report-cards/RaporPreviewPage.tsx`
  - `features/reports/AnalyticsPage.tsx`
  - `features/settings/SettingsPage.tsx`, `TeacherManagementPage.tsx`
  - `features/assistant/TeacherAssistantChat.tsx`, `panels/*`

---

## 5. Pengujian & Verifikasi

- Ditambahkan 3 suite unit test baru:
  - `src/app/routing/routeRegistry.test.ts`
  - `src/app/navigation/navigationConfig.test.ts`
  - `src/core/authorization/roleAccess.test.ts`
- Total seluruh unit test: **154/154 lulus** (`npx tsx --test`).
- TypeScript check (`npm run lint` / `tsc --noEmit`): **0 galat**.
- Production build (`npm run build`): **lulus** dengan 11+ lazy feature chunks.
- Circular dependency check: **0 siklus**.
