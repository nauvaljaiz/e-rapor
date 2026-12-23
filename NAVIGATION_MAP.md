# NAVIGATION MAP — e-Rapor SD

Definisi navigasi dikelola terpusat di `src/app/navigation/navigationConfig.ts` dan dirender oleh `src/app/navigation/SidebarNavigation.tsx` serta breadcrumb di `src/app/layouts/AppShellLayout.tsx`.

---

## 1. Matriks Menu Berdasarkan Peran

| Modul / Submenu | Path | Admin Sekolah | Wali Kelas | Guru Mapel (dengan jadwal) | Guru Mapel (tanpa jadwal) |
|---|---|:---:|:---:|:---:|:---:|
| **Dashboard** | `/dashboard` | ✅ | ✅ | ✅ | ✅ |
| **Data Pokok Sekolah** (13 submenu terkelompok) | `/data-pokok/*` | ✅ | ❌ | ❌ | ❌ |
| **Akademik → Input Nilai** | `/akademik/penilaian` | ✅ | ✅ | ✅ | ✅ |
| **Akademik → Katalog Mapel & Penugasan** (Admin) / **Mata Pelajaran Saya** (Guru) | `/akademik/mata-pelajaran` & `/akademik/mata-pelajaran/:assignmentId` | ✅ (Master Mapel + Penugasan Guru & Riwayat) | ✅ (Hanya mapel ditugaskan + TP/KKTP/Materi) | ✅ (Hanya mapel ditugaskan + TP/KKTP/Materi) | ✅ (Hanya mapel ditugaskan + TP/KKTP/Materi) |
| **Akademik → Penjadwalan Guru** (Admin) / **Jadwal Mengajar** (Guru) | `/akademik/jadwal` | ✅ (Matriks Jadwal 6 Hari × 14 Jam, Pembagian Jam, Kurikulum, Cetak & Ekspor Excel) | ✅ (Jadwal Mengajar Saya + Jadwal Kelas Binaan read-only) | ✅ (Jadwal Mengajar Saya read-only & cetak) | ✅ (Jadwal Mengajar Saya read-only) |
| **Akademik → Leger & Panel Admin Nilai** | `/akademik/rekap-admin` | ✅ | ❌ | ❌ | ❌ |
| **Kelas & Kehadiran** | `/kelas` | ✅ (Semua kelas & 4 tab) | ✅ (Kelas binaan: Info, Absensi Kelas, Absensi Mapel, Pengaturan) | ✅ (Kelas terjadwal: Info & Absensi Mapel saja) | ❌ |
| **Rapor** | `/rapor` | ✅ | ✅ | ✅ | ✅ |
| **Laporan & Analitik** | `/laporan/analisis` | ✅ (Semua mapel/kelas) | ✅ (Terbatas mapel/kelas diampu) | ✅ (Terbatas mapel diampu) | ✅ (Terbatas mapel diampu) |
| **Pengaturan → Sekolah & Penilaian** | `/pengaturan/umum` | ✅ | ❌ | ❌ | ❌ |
| **Pengaturan → Manajemen Guru & Penugasan** | `/pengaturan/guru` | ✅ | ❌ | ❌ | ❌ |

---

## 2. Perilaku Sidebar & Breadcrumb

- **Expand & Collapse Grup**: Grup beranak (`Data Pokok Sekolah`, `Akademik`, `Pengaturan`) dapat dibuka/tutup secara independen dan statusnya tersimpan di `localStorage` (`erapor_sidebar_groups_v1`).
- **Auto-Expand Parent Aktif**: Saat pengguna membuka nested route (misalnya `/data-pokok/gtk/tendik` atau `/pengaturan/guru`), parent modul otomatis terbuka dan ditandai aktif bersamaan dengan child yang tepat.
- **Mode Ringkas Desktop (Icon Rail)**: Sidebar dapat diciutkan (`252px` ↔ `68px`) dengan tooltip label dan persistensi di `localStorage` (`erapor_sidebar_collapsed_v1`).
- **Responsive Mobile & Tablet (`< lg`)**: Sidebar berubah menjadi slide-over drawer melalui tombol hamburger dengan dukungan tombol `Escape` dan backdrop klik.
- **Sub-Navigasi Kontekstual Data Pokok**: Di dalam `DapodikHub` (`embeddedInAppShell`), sidebar kedua dihilangkan dan diganti dengan bar sub-tab kontekstual + tombol **Semua Modul** untuk akses cepat seluruh 40+ sub-halaman Dapodik.
- **Breadcrumb**: Header atas selalu menampilkan jalur navigasi klik-able berdasarkan hasil `matchAppRoute(pathname)`.
