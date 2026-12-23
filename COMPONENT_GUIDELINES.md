# COMPONENT GUIDELINES — e-Rapor SD

Seluruh komponen reusable ditempatkan di `src/shared/components/` (barrel export: `src/shared/components/index.ts`) dan wajib mempertahankan identitas visual bawaan aplikasi (`src/index.css`).

---

## 1. Token Design System Bawaan (Tidak Boleh Diubah Global)

- **Latar**: `bg-slate-50` untuk kanvas halaman, `bg-white` untuk kartu/panel/sidebar.
- **Border**: `border-slate-200/80`, hover `hover:border-slate-300`.
- **Aksen Utama**: `sky-800` / `sky-900`, tint aktif `bg-sky-50 text-sky-900 border-sky-200/80`.
- **Tipografi**: Display `Plus Jakarta Sans` (`font-display`), Body `Public Sans` (`font-sans`), Angka/Kode `JetBrains Mono` (`font-mono`) + `tabular-nums`.
- **Radius**: `rounded-lg` untuk tombol/input/kartu ringkas, `rounded-xl` untuk panel utama dan modal.

---

## 2. Daftar Primitif UI Reusable (`src/shared/components/`)

| Komponen / Export | Kegunaan Standar | Catatan Pemakaian |
|---|---|---|
| `PageContainer`, `SectionCard`, `StatStrip`, `ToolbarBar` | Pembungkus halaman standar (`space-y-6`), kartu seksi dengan judul/aksi/footer, strip KPI hairline 2–4 kolom, dan toolbar pencarian/filter | Gunakan untuk menjaga proporsi, simetri, dan ritme vertikal seragam di seluruh halaman. |
| `PageHeader` (`DapodikPageHeader`) | Judul halaman (`h1`), deskripsi, meta badge, tombol aksi primer/sekunder, dan footer opsional | Gunakan pada setiap halaman modul baru agar hierarki judul & aksi konsisten. |
| `StatusBadge` (`DapodikStatusBadge`) | Lencana status ringkas (`neutral`, `sky`, `emerald`, `amber`, `rose`) | Gunakan untuk role, status validasi, mode offline, dan progres. |
| `BTN_PRIMARY`, `BTN_SECONDARY`, `BTN_SUBTLE`, `BTN_TERTIARY`, `BTN_DANGER`, `BTN_ICON`, `CARD_CLS` | Kelas tombol & kartu standar (`rounded-lg` kontrol, `rounded-xl` permukaan) | Hindari menulis ulang kombinasi kelas tombol baru yang menyimpang. |
| `Modal` (`DapodikModal`) | Dialog form/detail dengan backdrop, `Escape` close, dan ukuran `md`/`lg`/`xl` | Gunakan untuk dialog form dan pratinjau. |
| `ConfirmModal` | Konfirmasi aksi kritis/destruktif (`primary`, `success`, `danger`) | Wajib untuk hapus data, reset data, dan simpan massal berisiko. |
| `DataTable` (`DapodikDataTable`) | Tabel data lengkap: pencarian, sorting, paginasi, toggle kolom, seleksi massal, ekspor CSV | Gunakan untuk tabel entitas administratif (jangan dipaksakan untuk spreadsheet nilai kompleks seperti `GradebookPage`). |
| `FormField`, `INPUT_CLS`, `SELECT_CLS`, `TEXTAREA_CLS` | Label field, tanda wajib (`*`), hint, error inline, dan kelas kontrol form | Pertahankan konsistensi tinggi (`h-9 sm:h-10`) dan fokus ring `sky-700`. |
| `LoadingState`, `EmptyState`, `ErrorState`, `AccessDeniedState`, `NotFoundState` | Status standar memuat, kosong, galat, 403, dan 404 | Dipakai oleh `AppRoutes` (`Suspense`, 403, 404) dan halaman fitur. |
| `MotionPrimitives` | `AnimatedSection`, `AnimatedCard`, `AnimatedBanner`, `AnimatedTabPanel`, `SlidingTabIndicator`, `pageVariants`, `EASE_SMOOTH` | Hormati `prefers-reduced-motion` melalui `MotionConfig`. |
| `TableTooltipProvider`, `TooltipTh` | Tooltip kolom tabel nilai | Digunakan pada header padat di `GradebookPage`. |
| `ErrorBoundary`, `NotificationViewport` | Penanganan error React & toast notifikasi global | Terpasang satu kali di `src/App.tsx`. |

---

## 3. Prinsip Modularisasi

**Reuse common behavior, preserve feature-specific behavior.**
Komponen kompleks dengan perilaku domain spesifik — seperti spreadsheet grid pada `GradebookPage`, pratinjau cetak A4 pada `RaporPreviewPage`, atau matriks absensi harian pada `ClassAttendancePanel` — tetap dipertahankan di dalam folder fiturnya masing-masing tanpa dipaksa menjadi satu abstraksi generik.
