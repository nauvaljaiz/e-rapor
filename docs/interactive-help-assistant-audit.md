# Audit Menyeluruh Aplikasi e-Rapor SD & Fitur Tanya Asisten

Dokumen ini disusun sebagai **sumber kebenaran tunggal (single source of truth)** hasil audit kode sumber aktual aplikasi **e-Rapor SD Kurikulum Merdeka** sebelum merancang panduan interaktif, checklist, To-Do, dan alur troubleshooting pada **Interactive Help Assistant**.

---

## 1. Daftar Seluruh Fitur

1. **Autentikasi & Gerbang Keamanan Akun (`LoginPage`, `AppShell`, `authHelpers`, Firebase Auth)**
   - Masuk dengan akun Google (`Lanjutkan dengan Google`) dan masuk dengan Email & Kata Sandi (`Masuk`).
   - Pendaftaran akun guru baru (`Daftar Akun` -> kolom `Nama Lengkap & Gelar`, `Email`, `Kata sandi` min. 6 karakter) dengan pemformatan gelar otomatis (`formatTeacherNameWithTitles`).
   - Pengaturan ulang kata sandi (`Lupa kata sandi?` -> `Kirim Tautan Reset`).
   - Verifikasi email wajib sebelum masuk ke ruang kerja (`Saya Sudah Verifikasi`, `Kirim Ulang Email Verifikasi`, `Keluar dan ganti akun lain`).
   - Sinkronisasi cloud otomatis & manual (`Sinkronkan Cloud`), penyimpanan lokal fallback/draft di browser, serta penegakan peran Admin/Guru via Firestore.

2. **Input Nilai Siswa (`GradebookSheet`)**
   - Filter berdasarkan Tingkat Kelas (`Kelas 1` s.d. `Kelas 6`), Rombel (`1A`, `1B`, dst.), `Mata Pelajaran`, dan `Semester` (`Semester 1` / `Semester 2`).
   - Kartu ringkasan konteks langsung: `Wali Kelas`, `Guru Mata Pelajaran`, Persentase Kehadiran, Kelengkapan Penilaian, Rata-rata Nilai Akhir, dan Komposisi Bobot Nilai Akhir Rapor.
   - Pencarian murid cepat (`Cari nama murid atau NIS...`) dan navigasi sel seperti spreadsheet (`Arrow`, `Enter`).
   - Pengisian nilai per komponen: Absensi (`S`, `I`, `A` -> otomatis menghitung `Hadir` & skor Kehadiran), Partisipasi (`Keaktifan`, `Sikap`), Asesmen Formatif (`TP 1..N` dengan sub-kolom KKTP `K1..K8` bila KKTP > 1), Asesmen Sumatif (`SLM 1..N`), dan `SAS`.
   - Perhitungan otomatis `Rata-F`, `Rata-S`, `Akhir` (Nilai Akhir Rapor), dan `Pred` (`A`/`B`/`C`/`D`) beserta deskripsi capaian atau deskripsi kustom.
   - Simpan batch perubahan nilai (`Simpan Nilai` / `Simpan Nilai ({N})` -> modal konfirmasi `Ya, Simpan Nilai`), ekspor Excel per mapel/kelas (`Unduh XLSX`), cetak rekap PDF per mapel/kelas (`Cetak Rekap PDF`), dan pintasan ke pratinjau rapor siswa (`Rapor`).

3. **Analisis Nilai (`AnalyticsView`)**
   - Filter multi-dimensi: `Mata Pelajaran`, `Tingkat Kelas`, `Rombongan Belajar`, `Semester`, dan tombol `Reset Filter`.
   - 8 kartu KPI statistik: Rata-rata Nilai Akhir (vs KKM), Ketuntasan Belajar (%), Median & Kuartil (Q1, Q3, IQR), Rentang & Simpangan Baku (σ), Kelengkapan Penilaian, Rata-rata Kehadiran, Prioritas Remedial, dan Kategori Pengayaan.
   - Histogram Sebaran Nilai Akhir (SVG interaktif) dan Distribusi Predikat Rapor (`A`–`D`).
   - Analisis 6 Komponen Penilaian (rata-rata, rentang min-maks, terisi, komponen terkuat & terlemah) dan tabel `Capaian per TP, SLM & SAS` dengan filter (`Semua`, `TP`, `SLM & SAS`) dan pengurutan (`Urutan: Standar` / `Urutan: Terendah Dulu`).
   - Perbandingan per Mata Pelajaran dan Perbandingan per Rombel yang dapat diklik untuk memfilter.
   - Perbandingan Berdasarkan Gender (`L`/`P`), Korelasi Kehadiran terhadap Nilai Akhir (Pearson), dan Analisis Capaian Individu Siswa (`Peringkat`, `Remedial`, `Semua` + pencarian + tombol `Rapor`).
   - Ekspor laporan CSV (`Ekspor Laporan CSV`).

4. **Atur Mapel (`SubjectSetupPage`)**
   - Panel kiri: Daftar mata pelajaran (`Tambah Mapel`, `Mulai dari Kosong`, `Muat Template Mapel SD` 9 mapel standar Kurikulum Merdeka saat kosong, hapus mapel dengan ikon tempat sampah).
   - Panel kanan (Editor Mapel):
     - Bagian 1: Identitas Mata Pelajaran (`Nama Mata Pelajaran`, `Kode Singkat`, `Nama Guru Mata Pelajaran (Utama)` dengan pemformatan/saran gelar otomatis `Terapkan`).
     - Bagian 2: `Kelas / Rombel yang Diajar` (pilih per tingkat `Kelas 1`–`Kelas 6`, centang rombel satuan, `Pilih Semua` / `Kosongkan`).
     - Bagian 3: Pengaturan per Tingkat (`Kelas 1`–`6`): jumlah `TP (1–10)`, jumlah `SLM (0–8)`, `Guru Mapel Kelas (Opsional)`, deskripsi tiap TP, dan `Jumlah KKTP` per TP (`1–8`) + deskripsi tiap KKTP, serta tombol `Samakan ke Semua Tingkat`.
   - Penyimpanan perubahan: tombol `Simpan & Sinkronkan ke Input Nilai` dengan modal konfirmasi `Ya, Simpan Mapel`.

5. **Rapor PDF (`RaporPreviewView`)**
   - Panel kiri: pilih `Kelas / Rombel`, `Semester`, cari siswa (`Cari siswa di rombel ini...`), dan pilih siswa.
   - Panel kanan atas: `Cetak / Print`, `Rekap Excel`, `PDF Kelas {rombel}`, dan `Unduh Rapor PDF`.
   - Pratinjau lembar Rapor Kurikulum Merdeka A4 (identitas, tabel nilai & deskripsi capaian kompetensi per mapel, ketidakhadiran S/I/A, ekstrakurikuler, catatan wali kelas, tanda tangan Kepala Sekolah & Wali Kelas).
   - Form `Ekstrakurikuler & Catatan Wali Kelas`: tambah/hapus baris ekstrakurikuler (`Nama Kegiatan` + `Predikat` wajib diisi bersama), `Catatan Wali Kelas` (maks. 600 karakter), tombol `Simpan Catatan Rapor` -> modal konfirmasi `Ya, Simpan Catatan`.

6. **Siswa (`StudentsView`)**
   - Melihat daftar siswa per rombel dengan pencarian cepat (`Cari nama atau NIS di Kelas ...`) dan pilihan kelas.
   - **Ekspor Rekap Excel** (`Ekspor Rekapitulasi Nilai Seluruh Siswa (Excel .XLSX)` -> tombol `Ekspor Rekap Excel` untuk Guru & Admin).
   - Khusus Admin: tambah siswa manual (`Tambah Murid Baru`: Rombel, Nomor Induk, Nama Lengkap Murid, JK -> `Tambah`), edit siswa inline (`Edit Data Siswa` -> `Simpan Perubahan` -> modal `Ya, Simpan Perubahan`), hapus siswa (modal `Ya, Hapus Siswa`), impor massal Excel (`.xlsx` via `Template XLSX` -> `Pilih File XLSX` -> pratinjau + mode `Ganti seluruh data siswa` / `Gabung dengan data siswa saat ini` -> `Terapkan Impor` -> `Ya, Terapkan Impor`), dan impor daftar siswa & absensi CSV (`Pilih File CSV` / tempel teks -> `Impor ke Kelas ...`).

7. **Pengaturan (`SettingsView`)**
   - Kartu `Status Akun & Sinkronisasi Sekolah`: info akun, peran, mapel tanggung jawab guru, tombol `Sinkronkan` / `Sinkronkan Cloud`.
   - Khusus Admin (terlihat baca-saja untuk Guru):
     - `Rumus Absensi & Kehadiran`: Hari Efektif (1–365), Potongan Sakit, Ijin, Alfa (0–20 poin/hari).
     - `Bobot Nilai Akhir Rapor`: Persentase `Kehadiran`, `Keaktifan & Partisipasi`, `Sikap & Perilaku`, `Asesmen Formatif`, `Asesmen Sumatif (Lingkup Materi)`, `Sumatif Akhir Semester` (total wajib **100%**), dan `Kriteria Ketercapaian Minimal (KKM)` (0–100).
     - `Ringkasan Mata Pelajaran`: tautan `Kelola Mapel` / `Buat / Atur Mapel Saya`.
     - `Identitas Sekolah`: Nama Sekolah, NPSN, Tahun Ajaran (`YYYY/YYYY`), Alamat Sekolah.
     - `Tanda Tangan Rapor`: Nama Kepala Sekolah, NIP Kepala Sekolah, Tanggal Rapor, dan Wali Kelas per rombel (dropdown pilih rombel).
     - Simpan pengaturan: tombol `Simpan Pengaturan` -> modal `Ya, Simpan Pengaturan`.
   - Pemeliharaan data: `Kosongkan Data Lokal` (bersihkan cache/draft perangkat lokal) dan khusus Admin `Reset Semua Data Cloud` (konfirmasi ganda: ketik `HAPUS SEMUA DATA`, nama sekolah persis, dan centang pernyataan).

8. **Kelola Guru (`TeacherManagementView` — Khusus Admin)**
   - KPI filter akun guru (`Total Akun Guru`, `Sudah Memiliki Mapel`, `Menunggu Penugasan`, `Mapel Aktif Sekolah`).
   - Pencarian nama/email/UID guru dan filter tab (`Semua`, `Belum Ditugaskan`, `Sudah Ditugaskan`).
   - Penugasan per guru: tab `Mapel` (centang mapel, `Pilih Semua` / `Kosongkan`) dan tab `Batasi Kelas` (pilih rombel atau `Ikuti Mapel`).
   - Simpan penugasan (`Simpan Tanggung Jawab` -> modal `Ya, Simpan Tanggung Jawab`), `Batalkan`, `Muat Ulang Guru`, pintasan `Leger Nilai Admin`, dan `Hapus Akun Guru` (modal `Ya, Hapus Akun Guru`).

9. **Panel Admin (`AdminGradesPanel` — Khusus Admin)**
   - `Leger Semua Nilai Lintas Mata Pelajaran`: filter semester (`Semester 1` / `Semester 2`), chip filter rombel + pencarian siswa, KPI kelengkapan leger.
   - Klik sel nilai untuk membuka `AdminInlineGradeEditor` (edit absensi, keaktifan/sikap, TP/KKTP, SLM, SAS, atau klik `Buka di Input Nilai`).
   - `Kelola Akun Admin`: daftar admin aktif, cabut akses admin, dan formulir `Tambah Admin Tambahan (via UID Firebase)` (`UID Pengguna Firebase`, `Email Google`, `Nama Lengkap Admin` -> `Simpan Akses Admin`).

10. **Tanya Asisten (`TeacherAssistantChat` + `assistantKnowledge` + `assistantClient` + `/api/assistant/chat`)**
    - Tombol pemicu mengambang (`Tanya Asisten`), panel percakapan dengan toggle ukuran huruf (`Aa`), pengenalan suara (`SpeechRecognition` `id-ID`), pembaca suara TTS (`speechSynthesis` `id-ID` -> `Bacakan` / `Hentikan`), prompt cepat kontekstual per halaman, dan navigasi langsung ke tab yang diizinkan.

---

## 2. Daftar Seluruh Halaman & Navigasi

Aplikasi ini menggunakan Single-Page Application (SPA) berbasis state `authGateState` dan `activeTab` di `src/App.tsx` (tidak memakai URL route terpisah per tab; URL `/login` hanya digunakan via `history.replaceState` saat belum login).

| Status Gerbang / Tab ID | Label Menu di Layar | Akses Peran | Komponen Utama |
| :--- | :--- | :--- | :--- |
| `login` | Halaman Masuk / Daftar Akun / Reset Sandi | `guest` (belum login) | `LoginPage.tsx` |
| `verify-email` | Verifikasi Email Anda | Akun email belum terverifikasi | `LoginPage.tsx` (`modeGate="verify-email"`) |
| `gradebook` | **Input Nilai** | `teacher`, `admin` | `GradebookSheet.tsx` |
| `analytics` | **Analisis Nilai** | `teacher`, `admin` | `AnalyticsView.tsx` |
| `subjects` | **Atur Mapel** | `teacher`, `admin` | `SubjectSetupPage.tsx` |
| `rapor` | **Rapor PDF** | `teacher`, `admin` | `RaporPreviewView.tsx` |
| `students` | **Siswa** | `teacher`, `admin` | `StudentsView.tsx` |
| `settings` | **Pengaturan** | `teacher`, `admin` | `SettingsView.tsx` |
| `teachers` | **Kelola Guru** | `admin` saja | `TeacherManagementView.tsx` |
| `admin` | **Panel Admin** | `admin` saja | `AdminGradesPanel.tsx` |

*Catatan responsivitas navigasi*: Pada layar lebar (`lg+`), seluruh menu tampil berjajar horizontal di bilah atas (`Navigasi Utama`). Pada layar tablet/HP (`<lg`), menu diringkas ke dalam tombol garis tiga (`☰` / `hamburger-menu-button`).

---

## 3. Daftar Seluruh Role (Peran)

Hasil audit `src/App.tsx`, `src/utils/authHelpers.ts`, dan `src/services/raporStorage.ts`:

1. **`guest` (Belum Login / Belum Verifikasi Email)**
   - Hanya melihat `LoginPage` (`login` atau `verify-email`). Tidak memiliki akses ke tab ruang kerja maupun navigasi langsung `onNavigateTab`.
2. **`teacher` (Guru Mata Pelajaran / Pengajar)**
   - Akun Firebase terverifikasi email yang bukan Admin.
   - Melihat 6 tab: `Input Nilai`, `Analisis Nilai`, `Atur Mapel`, `Rapor PDF`, `Siswa`, `Pengaturan`.
   - Hanya dapat melihat & mengelola mata pelajaran yang ditugaskan Admin (`assignedSubjectIds`, dengan batasan `assignedRombels` jika diatur) **atau** mata pelajaran yang dibuatnya sendiri (`authorId === uid`).
   - Catatan penting tentang **Wali Kelas**: Aplikasi **tidak** memiliki role login terpisah bernama `wali_kelas`. Peran Wali Kelas diatur sebagai metadata nama guru per rombel di `Pengaturan -> Tanda Tangan Rapor -> Wali Kelas` (`school.homeroomTeachers[rombel]`), dan secara fungsional pengisian `Ekstrakurikuler & Catatan Wali Kelas` serta cetak `Rapor PDF` dilakukan oleh Guru / Admin yang login pada tab `Rapor PDF`.
3. **`admin` (Admin Sekolah)**
   - Akun terverifikasi yang masuk sebagai Admin utama atau terdaftar di koleksi Firestore `/admins/{uid}`.
   - Melihat seluruh 8 tab (+ `Kelola Guru` & `Panel Admin`), bilah `Mode Admin`, serta hak penuh pada data siswa, identitas sekolah, bobot nilai, penugasan guru, akses admin tambahan, leger lintas mapel, dan reset cloud.

---

## 4. Matriks Hak Akses

| Fitur / Aksi | `guest` | `teacher` (Guru Mapel / Wali Kelas) | `admin` (Admin Sekolah) |
| :--- | :---: | :---: | :---: |
| Masuk Google / Email / Daftar / Lupa Sandi / Verifikasi Email | ✅ | ✅ (keluar/ganti) | ✅ (keluar/ganti) |
| Akses tab `Input Nilai`, `Analisis Nilai`, `Atur Mapel`, `Rapor PDF`, `Siswa`, `Pengaturan` | ❌ | ✅ | ✅ |
| Akses tab `Kelola Guru` & `Panel Admin` | ❌ | ❌ | ✅ |
| Mengisi & menyimpan nilai (`Simpan Nilai`), unduh XLSX & cetak PDF mapel | ❌ | ✅ (hanya mapel & kelas miliknya/ditugaskan) | ✅ (semua mapel & kelas) |
| Membuat/mengubah/menghapus mapel buatan sendiri | ❌ | ✅ (hanya `authorId === uid`) | ✅ (semua mapel) |
| Mengubah/menghapus mapel buatan Admin atau guru lain | ❌ | ❌ | ✅ |
| Mengisi & menyimpan `Ekstrakurikuler & Catatan Wali Kelas`, cetak/unduh `Rapor PDF` | ❌ | ✅ | ✅ |
| Melihat daftar siswa & `Ekspor Rekap Excel` | ❌ | ✅ | ✅ |
| Tambah / Edit / Hapus siswa, Impor Excel (`.xlsx`) & CSV siswa | ❌ | ❌ (lihat saja) | ✅ |
| Ubah `Identitas Sekolah`, `Tanda Tangan Rapor`, `Rumus Absensi`, `Bobot Nilai & KKM` | ❌ | ❌ (lihat saja) | ✅ |
| `Kosongkan Data Lokal` & `Sinkronkan Cloud` | ❌ | ✅ | ✅ |
| `Reset Semua Data Cloud` | ❌ | ❌ | ✅ |
| Tugaskan mapel/rombel ke guru, hapus anggota guru, leger lintas mapel, tambah/cabut Admin | ❌ | ❌ | ✅ |

---

## 5. Daftar FAQ & Prompt yang Sudah Tersedia

Audit `src/utils/assistantKnowledge.ts` (`getContextualQuickPrompts` dan `buildAssistantSystemPrompt`):

- **Layar `login`** (4 prompt): `Cara masuk dengan akun Google`, `Cara daftar akun baru dengan email`, `Lupa kata sandi harus klik apa?`, `Alur kerja aplikasi e-Rapor dari awal`.
- **Layar `verify-email`** (3 prompt): `Cara menyelesaikan verifikasi email`, `Email verifikasi tidak masuk?`, `Cara ganti ke akun Google lain`.
- **Tab `gradebook`** (4 prompt): `Urutan mengisi & menyimpan nilai`, `Kenapa tabel nilai belum muncul / kosong?`, `Cara hitung Nilai Akhir & arti TP/SLM/SAS`, `Di mana tombol unduh Excel & cetak PDF?`.
- **Tab `subjects`** (4 prompt): `Cara menambah mapel & pilih kelas`, `Cara atur jumlah TP, KKTP, dan SLM`, `Di mana tombol simpan pengaturan mapel?`, `Penulisan nama & gelar guru otomatis`.
- **Tab `rapor`** (4 prompt): `Cara isi Catatan Wali Kelas & Ekskul`, `Cara unduh PDF 1 siswa atau 1 kelas`, `Cara ubah nama Kepala Sekolah & Wali Kelas`, `Cara unduh Rekap Nilai Excel semua kelas`.
- **Tab `students`** (4 prompt): `Cara impor data siswa dari Excel (.xlsx)`, `Cara tambah, edit, atau hapus satu siswa`, `Cara ekspor rekap Excel seluruh siswa`, `Kenapa tombol tambah/impor tidak muncul?`.
- **Tab `settings`** (4 prompt): `Di mana isi Kepala Sekolah & Wali Kelas?`, `Cara atur Bobot Nilai agar pas 100%`, `Tombol simpan & arti sinkronisasi cloud`, `Beda Kosongkan Data Lokal vs Reset Cloud`.
- **Tab `analytics`** (3 prompt): `Cara melihat siswa yang perlu remedial`, `Cara cek TP atau materi yang paling lemah`, `Cara unduh hasil analisis & buka rapor siswa`.
- **Tab `teachers`** (3 prompt): `Cara memberi tugas mapel & rombel ke guru`, `Nama guru belum muncul di daftar?`, `Cara simpan & muat ulang daftar guru`.
- **Tab `admin`** (3 prompt): `Cara melihat & edit cepat leger lintas mapel`, `Cara menambah Admin Sekolah baru`, `Cara buka langsung ke Input Nilai dari Admin`.
- **Default / Umum** (3 prompt): `Urutan lengkap pengisian rapor dari awal`, `Fungsi masing-masing menu di bagian atas`, `Cara memastikan nilai & data tersimpan aman`.

Selain itu, `TeacherAssistantChat.tsx` sudah mendukung toggle teks besar (`Aa`, key `erapor_assistant_large_text`), pembaca suara TTS (`Bacakan`/`Hentikan`), input suara (`Mic`), dan pengiriman pertanyaan ke endpoint `/api/assistant/chat`.

---

## 6. Daftar Prosedur Penggunaan Utama

1. **Setup Awal Sekolah (Admin)**: `Pengaturan` (Identitas, Tahun Ajaran, Kepala Sekolah, Wali Kelas per rombel, Hari Efektif & Bobot = 100% + KKM -> `Simpan Pengaturan` -> `Ya, Simpan Pengaturan`) -> `Siswa` (`Pilih File XLSX` / `Tambah` siswa) -> `Atur Mapel` (`Muat Template Mapel SD` atau `Tambah Mapel` -> pilih rombel & TP/KKTP/SLM -> `Simpan & Sinkronkan ke Input Nilai` -> `Ya, Simpan Mapel`) -> `Kelola Guru` (pilih guru -> centang mapel & batasan kelas -> `Simpan Tanggung Jawab` -> `Ya, Simpan Tanggung Jawab`).
2. **Alur Penilaian Guru Mapel**: Pastikan memiliki mapel (ditugaskan Admin atau buat mandiri di `Atur Mapel` -> `Buat / Atur Mapel Saya`) -> buka `Input Nilai` -> pilih Tingkat, Rombel, Mapel, dan Semester -> isi S/I/A, Keaktifan, Sikap, TP/KKTP, SLM, SAS -> klik `Simpan Nilai` -> klik `Ya, Simpan Nilai` -> cek `Analisis Nilai` -> unduh `Unduh XLSX` / `Cetak Rekap PDF` jika perlu.
3. **Penyelesaian Rapor & Ekspor (Wali Kelas / Guru / Admin)**: Pastikan `Nama Kepala Sekolah` & `Wali Kelas` sudah diisi Admin di `Pengaturan` -> buka `Rapor PDF` -> pilih `Kelas / Rombel` & `Semester` -> klik siswa -> isi `Ekstrakurikuler` (wajib Nama + Predikat) dan `Catatan Wali Kelas` (maks. 600 karakter) -> klik `Simpan Catatan Rapor` -> `Ya, Simpan Catatan` -> klik `Unduh Rapor PDF`, `PDF Kelas ...`, `Cetak / Print`, atau `Rekap Excel`.

---

## 7. Daftar Kemungkinan Kesalahan & Masalah Nyata di Kode

1. **Login & Verifikasi Email (`LoginPage.tsx`, `authHelpers.ts`)**:
   - Email kosong/tidak valid (`Alamat email belum valid`), kata sandi < 6 karakter saat daftar (`Kata sandi minimal 6 karakter`), nama < 2 karakter saat daftar, akun email belum klik tautan verifikasi sehingga tertahan di `verify-email`.
2. **Input Nilai Kosong / Tabel Tidak Muncul (`GradebookSheet.tsx`)**:
   - Guru belum memiliki mapel (belum ditugaskan Admin di `Kelola Guru` dan belum membuat mapel sendiri di `Atur Mapel`).
   - Kelas/rombel yang dipilih belum memiliki siswa di menu `Siswa`, atau mapel belum dicentang untuk rombel tersebut di `Atur Mapel`.
   - Batas nilai di luar rentang (harus bilangan bulat `0–100` untuk nilai, `0–365` untuk absensi S/I/A, deskripsi kustom maks. `500` karakter).
3. **Nilai Belum Tersimpan / Hilang Setelah Tutup Halaman (`GradebookSheet.tsx`)**:
   - Pengguna sudah mengetik angka di tabel, tetapi lupa menekan tombol hijau `Simpan Nilai ({N})` dan konfirmasi `Ya, Simpan Nilai` pada `ConfirmModal`.
   - Atau pengguna hanya mengklik `Sinkronkan Cloud` sebelum menyimpan draft nilai lokal, atau koneksi terputus saat sinkronisasi cloud.
4. **Pengaturan Mapel Tidak Tersimpan (`SubjectSetupPage.tsx`)**:
   - Nama mapel atau kode singkat kosong, belum ada rombel yang dipilih, jumlah TP di luar `1–10` / SLM di luar `0–8` / KKTP di luar `1–8`, atau lupa menekan `Simpan & Sinkronkan ke Input Nilai` + `Ya, Simpan Mapel`.
   - Guru mencoba mengedit mapel yang dibuat oleh Admin atau guru lain (hanya read-only untuk guru tersebut).
5. **Pengaturan Sekolah & Bobot Nilai (`SettingsView.tsx`)**:
   - `Total Bobot` dari 6 komponen (`Kehadiran + Keaktifan + Sikap + Formatif + Sumatif + SAS`) tidak tepat **100%** -> validasi menolak penyimpanan (`Total bobot harus tepat 100%`).
   - Hari Efektif `<= 0` atau `> 365`, atau potongan absensi negatif / `> 20`.
   - Guru biasa membuka `Pengaturan` dan mendapati input terkunci (`fieldset disabled` karena khusus Admin).
6. **Impor Siswa Gagal (`StudentsView.tsx`)**:
   - Format kolom Excel tidak sesuai (`no`, `NIK`, `Nama Siswa`, `JK`, `rombel kelas`), baris tidak memiliki kode rombel (`skippedCount > 0`), file `.xls/.xlsx` rusak atau kosong, atau pengguna lupa memilih mode `Ganti` vs `Gabung` dan menekan `Terapkan Impor` -> `Ya, Terapkan Impor`.
   - CSV tanpa rombel yang dipilih atau baris CSV tidak valid.
   - Guru biasa tidak menemukan form impor/tambah karena disembunyikan untuk non-Admin.
7. **Rapor PDF / Catatan Rapor Bermasalah (`RaporPreviewView.tsx`)**:
   - Nama kegiatan Ekstrakurikuler diisi tetapi `Predikat` dibiarkan kosong (atau sebaliknya) -> error validasi.
   - `Catatan Wali Kelas` melebihi 600 karakter.
   - Tanda tangan Kepala Sekolah atau Wali Kelas kosong di PDF karena belum diisi Admin di `Pengaturan -> Tanda Tangan Rapor` sesuai rombel yang aktif.
8. **Guru Tidak Muncul di `Kelola Guru` (`TeacherManagementView.tsx`)**:
   - Guru bersangkutan belum pernah menyelesaikan login + verifikasi email ke aplikasi sehingga dokumen anggotanya belum tercatat, atau Admin perlu klik `Muat Ulang Guru`.
9. **Nilai Akhir Tidak Sesuai Perkiraan**:
   - `Total Bobot` di `Pengaturan` berbeda dari perkiraan, adanya potongan `S/I/A` yang mengurangi nilai `Kehadiran`, komponen bernilai kosong (`null`), atau KKM di `Pengaturan` berbeda.

---

## 8. Hubungan Antarfitur

- **`Siswa` -> `Input Nilai`, `Analisis Nilai`, `Rapor PDF`, `Atur Mapel`, `Kelola Guru`, `Panel Admin`**: Daftar rombel aktif (`schoolRombels`) dihitung otomatis dari daftar siswa & pengaturan mapel. Jika siswa kosong atau rombel belum ada, tombol kelas di `Input Nilai` & `Rapor PDF` ikut terbatas.
- **`Atur Mapel` -> `Input Nilai`, `Analisis Nilai`, `Rapor PDF`, `Kelola Guru`**: Jumlah TP, jumlah KKTP per TP, jumlah SLM, guru mapel, dan rombel ajar menentukan struktur kolom yang tampil di `Input Nilai` serta baris mapel pada `Rapor PDF`.
- **`Pengaturan` -> `Input Nilai`, `Analisis Nilai`, `Rapor PDF`**: Bobot 6 komponen, Hari Efektif, Potongan S/I/A, dan KKM menjadi dasar kalkulasi di `computeGradeSummary`; Kepala Sekolah, NIP, Tanggal Rapor, dan `Wali Kelas` per rombel tampil di footer lembar `Rapor PDF` dan kartu info `Input Nilai`.
- **`Kelola Guru` -> `Input Nilai`, `Analisis Nilai`, `Rapor PDF`, `Siswa`**: Penugasan `assignedSubjectIds` + `assignedRombels` membatasi mapel & kelas yang bisa dibuka guru pada layar kerja.
- **`Input Nilai` -> `Analisis Nilai`, `Rapor PDF`, `Panel Admin`**: Perubahan nilai yang disimpan langsung memperbarui grafik statistik, daftar remedial, leger Admin, dan nilai rapor.

---

## 9. Lokasi Implementasi dalam Source Code

- Entry & Orkestrasi Utama, Auth Gate, Role, Navigasi Tab: `src/App.tsx`
- Halaman Masuk, Daftar, Reset Sandi & Verifikasi Email: `src/components/LoginPage.tsx`, `src/utils/authHelpers.ts`
- Input Nilai (Tabel Nilai, Simpan Batch, Ekspor XLSX/PDF): `src/components/GradebookSheet.tsx`, `src/utils/grading.ts`, `src/utils/exportXlsx.ts`
- Analisis Nilai (Statistik, Histogram, TP/SLM/SAS, CSV): `src/components/AnalyticsView.tsx`, `src/utils/analytics.ts`
- Atur Mapel (Identitas, Rombel, TP/KKTP/SLM): `src/components/SubjectSetupPage.tsx`
- Rapor PDF (Pratinjau A4, Ekskul, Catatan, Cetak/Unduh PDF & Excel): `src/components/RaporPreviewView.tsx`, `src/utils/pdfExport.ts`
- Siswa (Daftar, Tambah/Edit/Hapus, Impor Excel/CSV, Rekap Excel): `src/components/StudentsView.tsx`, `src/utils/xlsxImport.ts`, `src/utils/csv.ts`
- Pengaturan (Sekolah, Tanda Tangan, Absensi, Bobot, Reset): `src/components/SettingsView.tsx`
- Kelola Guru (Penugasan Mapel & Kelas): `src/components/TeacherManagementView.tsx`
- Panel Admin (Leger Lintas Mapel, Inline Editor, Kelola Admin): `src/components/AdminGradesPanel.tsx`
- Tanya Asisten (UI, Knowledge Base, Klien & Endpoint Server): `src/components/TeacherAssistantChat.tsx`, `src/utils/assistantKnowledge.ts`, `src/services/assistantClient.ts`, `server.ts`
- Persistensi Cloud & Lokal Data Rapor: `src/services/raporStorage.ts`, `src/services/firebase.ts`
- Modal Konfirmasi & Primitif Animasi: `src/components/ConfirmModal.tsx`, `src/components/MotionPrimitives.tsx`

---

## 10. Temuan Fitur Belum Lengkap / Tidak Terpakai / Ketidakcocokan Label

1. **Komponen Tidak Terpakai (`src/components/StudentsAndSettingsView.tsx`)**: File ini ada di repositori namun tidak pernah diimpor atau dipasang di `src/App.tsx` (fungsinya sudah dipecah menjadi `StudentsView.tsx` dan `SettingsView.tsx`). Panduan asisten **tidak boleh** merujuk ke komponen lama ini.
2. **Ketidakcocokan Label pada `src/utils/assistantKnowledge.ts` Saat Ini**:
   - System prompt lama menyebut tombol simpan di `Atur Mapel` sebagai `Simpan Pengaturan Mapel` atau `Simpan Perubahan`, sedangkan tombol aktual di `SubjectSetupPage.tsx:1913` berlabel **`Simpan & Sinkronkan ke Input Nilai`** (konfirmasi modal: **`Ya, Simpan Mapel`**).
   - System prompt lama menyebut `Unduh PDF Siswa` dan `Simpan Catatan` di `Rapor PDF`, sedangkan tombol aktual di `RaporPreviewView.tsx` berlabel **`Unduh Rapor PDF`** dan **`Simpan Catatan Rapor`** (konfirmasi: **`Ya, Simpan Catatan`**).
   - System prompt lama menyebut teks verifikasi `Saya Sudah Verifikasi, Lanjutkan`, sedangkan tombol aktual di `LoginPage.tsx:461` berlabel **`Saya Sudah Verifikasi`**.
   - Semua label tidak akurat ini wajib diselaraskan agar menjadi satu sumber kebenaran yang akurat.
3. **`AssistantContext` Belum Membawa `userId` & `unsavedGradesCount`**:
   - Tipe `AssistantContext` sudah mendefinisikan `unsavedGradesCount?: number`, namun `src/App.tsx` belum menyertakan `userId` (dibutuhkan untuk isolasi riwayat percakapan & To-Do di `localStorage` per akun) maupun `unsavedGradesCount`.
4. **Fitur Belum Tersedia di Aplikasi (Dilarang Dikarang dalam Panduan)**:
   - Belum ada cetak rapor dalam format Word (`.docx`), belum ada pengiriman rapor otomatis via WhatsApp/Email ke orang tua, belum ada integrasi langsung ke server Dapodik/e-Rapor Kemendikdasmen, dan belum ada role login terpisah khusus Wali Kelas atau Kepala Sekolah di luar mekanisme Admin & Guru.
