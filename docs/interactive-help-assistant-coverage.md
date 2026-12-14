# Laporan Cakupan Interactive Help Assistant — e-Rapor SD

Dokumen ini merangkum cakupan fitur aplikasi terhadap panduan interaktif, checklist, To-Do, FAQ terintegrasi, alur troubleshooting, serta daftar fitur yang memang tidak tersedia agar asisten tetap jujur dan akurat.

## 1. Cakupan Fitur Aplikasi dalam Panduan & Troubleshooting

| Fitur Aplikasi (Hasil Audit) | Panduan Interaktif (`guidesCatalog.ts`) | FAQ Terintegrasi (`faqCatalog.ts`) | Troubleshooting (`troubleshootingCatalog.ts`) | Hak Akses Terjaga |
| :--- | :--- | :--- | :--- | :--- |
| Login, Daftar Akun, Reset Sandi, Verifikasi Email | `guide-guest-login-verifikasi` | `faq-login-google`, `faq-login-forgot`, `faq-verify-email` | `ts-gagal-verifikasi-login` | `guest`, `teacher`, `admin` |
| Input Nilai (S/I/A, Sikap, Keaktifan, TP/KKTP, SLM, SAS, Simpan, XLSX/PDF) | `guide-guru-input-nilai`, `guide-ekspor-rekap` | `faq-input-nilai`, `faq-arti-komponen-rumus`, `faq-navigasi-menu` | `ts-nilai-tidak-tersimpan`, `ts-tabel-nilai-kosong`, `ts-nilai-akhir-tidak-sesuai` | `teacher`, `admin` |
| Atur Mapel (Identitas, Gelar, Rombel, TP, KKTP, SLM, Simpan & Sinkronkan) | `guide-guru-atur-mapel` | `faq-atur-mapel` | `ts-tabel-nilai-kosong` | `teacher` (mapel sendiri), `admin` (semua) |
| Rapor PDF (Pratinjau, Ekstrakurikuler, Catatan Wali Kelas, Unduh PDF & Excel) | `guide-wali-rapor`, `guide-ekspor-rekap` | `faq-rapor-catatan-pdf` | `ts-rapor-catatan-pdf-kendala` | `teacher`, `admin` |
| Analisis Nilai (KPI, Remedial, TP Terlemah, CSV) | `guide-analisis-remedial` | `faq-analisis-nilai` | `ts-nilai-akhir-tidak-sesuai` | `teacher`, `admin` |
| Siswa (Daftar, Ekspor Rekap Excel, Tambah/Edit/Hapus, Impor Excel/CSV) | `guide-admin-impor-siswa`, `guide-admin-kelola-siswa-manual`, `guide-ekspor-rekap` | `faq-siswa-impor-ekspor` | `ts-impor-siswa-gagal` | Baca/Ekspor (`teacher`, `admin`); Kelola/Impor (`admin` saja) |
| Pengaturan (Identitas Sekolah, Kepala Sekolah, Wali Kelas, Absensi, Bobot 100%, KKM, Reset) | `guide-admin-setup-awal`, `guide-reset-pemeliharaan` | `faq-pengaturan-bobot-reset` | `ts-pengaturan-gagal-simpan`, `ts-rapor-catatan-pdf-kendala` | Ubah (`admin` saja); Baca/Cache lokal (`teacher`, `admin`) |
| Kelola Guru (Penugasan Mapel & Batasan Kelas) | `guide-admin-kelola-guru` | `faq-kelola-guru` | `ts-guru-belum-muncul` | `admin` saja |
| Panel Admin (Leger Lintas Mapel, Edit Cepat, Tambah/Cabut Admin via UID) | `guide-admin-panel-leger` | `faq-panel-admin` | — | `admin` saja |

## 2. Daftar Fitur yang Memang Tidak Tersedia (Dijawab Jujur)

Sesuai prinsip anti-halusinasi, asisten **tidak** mengarang panduan dan akan menyatakan belum tersedia apabila pengguna menanyakan:
- Pengiriman rapor otomatis via WhatsApp / Email ke orang tua siswa.
- Ekspor rapor dalam format Microsoft Word (`.docx`) (hanya tersedia **PDF** dan **Excel `.xlsx` / `.csv`**).
- Sinkronisasi langsung dua arah ke server Dapodik / e-Rapor pusat Kemendikdasmen.
- Role login terpisah khusus Wali Kelas / Kepala Sekolah (Wali Kelas dikonfigurasi per rombel di `Pengaturan -> Tanda Tangan Rapor` oleh Admin).

## 3. Verifikasi Integrasi Sistem Lama

- Seluruh 11 kelompok prompt kontekstual `getContextualQuickPrompts` (`login`, `verify-email`, `gradebook`, `subjects`, `rapor`, `students`, `settings`, `analytics`, `teachers`, `admin`, `default`) tetap dipertahankan di `RightContextDrawer` dan selaras dengan `faqCatalog.ts`.
- Fitur aksesibilitas `Aa` (`erapor_assistant_large_text`), pembaca suara TTS (`Bacakan`/`Hentikan`), input suara (`Mic`), dan endpoint opsional `/api/assistant/chat` tetap berjalan penuh tanpa terganggu oleh mesin rule-based lokal.
