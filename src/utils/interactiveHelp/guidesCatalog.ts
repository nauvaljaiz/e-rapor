import type { AssistantRole } from '../assistantKnowledge';
import type { GuideDefinition } from './types';

export const GUIDES_CATALOG: GuideDefinition[] = [
  {
    id: 'guide-guru-input-nilai',
    version: 1,
    title: 'Mengisi & Menyimpan Nilai Siswa',
    category: 'penilaian',
    summary:
      'Panduan lengkap langkah demi langkah mengisi absensi, keaktifan, sikap, TP/KKTP, SLM, SAS hingga menyimpannya dengan aman di menu Input Nilai.',
    allowedRoles: ['teacher', 'admin', 'guest'],
    roleFocusHints: ['guru_mapel', 'admin'],
    targetTab: 'gradebook',
    estimatedMinutes: 6,
    prerequisites: [
      'Akun sudah masuk dan terverifikasi.',
      'Data siswa sekolah sudah disiapkan oleh Admin dan mata pelajaran sudah aktif untuk kelas yang dipilih.',
    ],
    steps: [
      {
        id: 'gn-1-buka-pilih',
        title: 'Pilih Kelas, Rombel, Mapel, dan Semester',
        instruction:
          'Buka menu **Input Nilai** di bilah navigasi atas (atau tombol **☰** di HP). Pada kartu filter bagian atas, pilih tingkat **Kelas 1**–**Kelas 6**, klik tombol rombel (misal **4A**), pilih **Mata Pelajaran**, dan pastikan **Semester 1** atau **Semester 2** sudah sesuai.',
        uiLocation: 'Menu Input Nilai -> Kartu Filter Kelas & Mata Pelajaran (bagian atas)',
        targetTab: 'gradebook',
        actionLabel: 'Buka Input Nilai',
        required: true,
        checklist: [
          {
            id: 'gn-chk-rombel',
            label: 'Rombel kelas sudah dipilih dan daftar siswa tampil di tabel',
            required: true,
          },
          {
            id: 'gn-chk-mapel-sem',
            label: 'Mata Pelajaran dan Semester (1 atau 2) sudah tepat',
            required: true,
          },
        ],
        tip: 'Jika tombol rombel berwarna abu-abu atau muncul pesan belum ada mapel, Bapak/Ibu dapat menekan **Buat / Atur Mapel Saya** atau meminta Admin menugaskan mapel melalui **Kelola Guru**.',
      },
      {
        id: 'gn-2-absensi-sikap',
        title: 'Isi Kehadiran (S/I/A), Keaktifan, dan Sikap',
        instruction:
          'Pada kolom putih di tabel nilai, ketik jumlah hari **S** (Sakit), **I** (Ijin), dan **A** (Alfa) antara 0–365 hari (kolom **Hadir** dan skor Kehadiran di kolom abu-abu akan otomatis terhitung). Lanjutkan mengisi nilai **Keaktifan** dan **Sikap** dengan angka 0–100.',
        uiLocation: 'Tabel Input Nilai -> Kolom Kehadiran (S, I, A) dan Partisipasi (Keaktifan, Sikap)',
        targetTab: 'gradebook',
        required: false,
        checklist: [
          {
            id: 'gn-chk-sia',
            label: 'Data ketidakhadiran S, I, A sudah dicek (isi 0 bila selalu hadir)',
            required: false,
          },
          {
            id: 'gn-chk-sikap',
            label: 'Nilai Keaktifan dan Sikap (0–100) sudah diisi',
            required: false,
          },
        ],
        tip: 'Di laptop, gunakan tombol panah **← ↑ ↓ →** atau **Enter** untuk berpindah antar kotak angka lebih cepat.',
      },
      {
        id: 'gn-3-tp-slm-sas',
        title: 'Isi Asesmen Formatif (TP/KKTP), Sumatif (SLM), dan SAS',
        instruction:
          'Isi nilai angka bulat 0–100 pada kolom putih **TP 1, TP 2...** (jika TP memiliki sub-kolom **K1, K2...**, isi sub-kolom KKTP agar rata-rata **TP** terhitung otomatis). Kemudian isi kolom **SLM 1, SLM 2...** dan nilai **SAS**. Perhatikan kolom **Akhir** dan **Pred** (A/B/C/D) langsung memperbarui Nilai Akhir Rapor.',
        uiLocation: 'Tabel Input Nilai -> Kolom Formatif (TP/KKTP), Sumatif (SLM), dan SAS',
        targetTab: 'gradebook',
        required: true,
        checklist: [
          {
            id: 'gn-chk-formatif',
            label: 'Nilai TP / sub-kolom KKTP (0–100) sudah terisi sesuai capaian siswa',
            required: true,
          },
          {
            id: 'gn-chk-sumatif',
            label: 'Nilai SLM dan SAS sudah terisi dan kolom Akhir tampil otomatis',
            required: false,
          },
        ],
      },
      {
        id: 'gn-4-simpan-konfirmasi',
        title: 'Simpan Nilai & Konfirmasi di Kotak Dialog',
        instruction:
          'Langkah terpenting: lihat kanan atas tabel nilai. Klik tombol hijau **Simpan Nilai** (atau **Simpan Nilai (N)** yang menunjukkan jumlah siswa yang diubah). Saat kotak dialog konfirmasi muncul, klik **Ya, Simpan Nilai** lalu tunggu pemberitahuan berhasil.',
        uiLocation: 'Kanan atas tabel Input Nilai -> Tombol hijau Simpan Nilai',
        targetTab: 'gradebook',
        actionLabel: 'Buka Input Nilai',
        required: true,
        checklist: [
          {
            id: 'gn-chk-klik-simpan',
            label: 'Sudah klik tombol Simpan Nilai dan mengonfirmasi Ya, Simpan Nilai',
            required: true,
          },
        ],
        tip: 'Jangan menutup atau berpindah halaman sebelum menekan **Simpan Nilai** dan **Ya, Simpan Nilai**.',
      },
    ],
    verificationChecklist: [
      {
        id: 'gn-verif-1',
        label: 'Tombol Simpan Nilai kembali normal (tidak lagi menampilkan angka perubahan tertunda)',
        required: true,
      },
      {
        id: 'gn-verif-2',
        label: 'Nilai Akhir dan Predikat sudah tampil sesuai di tabel atau Unduh XLSX bila perlu arsip',
        required: false,
      },
    ],
    completionMessage:
      'Luar biasa, Bapak/Ibu! Seluruh langkah pengisian dan penyimpanan nilai di **Input Nilai** telah selesai. Data nilai kini aman dan siap dilihat di **Analisis Nilai** maupun **Rapor PDF**.',
    relatedTroubleshootingIds: ['ts-nilai-tidak-tersimpan', 'ts-tabel-nilai-kosong', 'ts-nilai-akhir-tidak-sesuai'],
  },
  {
    id: 'guide-guru-atur-mapel',
    version: 1,
    title: 'Menambah & Mengatur Mapel, TP, KKTP, dan SLM',
    category: 'pengelolaan_data',
    summary:
      'Panduan membuat mata pelajaran baru (atau memuat 9 mapel standar SD), memilih rombel yang diajar, dan menyusun TP, KKTP, serta SLM.',
    allowedRoles: ['teacher', 'admin', 'guest'],
    roleFocusHints: ['guru_mapel', 'admin'],
    targetTab: 'subjects',
    estimatedMinutes: 5,
    prerequisites: [
      'Catatan hak akses: Guru biasa hanya dapat mengedit atau menghapus mata pelajaran yang dibuat sendiri. Mata pelajaran buatan Admin hanya bisa diubah oleh Admin.',
    ],
    steps: [
      {
        id: 'am-1-daftar',
        title: 'Tambah Mapel Baru atau Pilih Mapel yang Ingin Diatur',
        instruction:
          'Buka menu **Atur Mapel**. Di kolom kiri (**Daftar Mata Pelajaran**), klik **Tambah Mapel** untuk membuat mapel baru. Jika daftar masih kosong dan Bapak/Ibu adalah Admin, tersedia tombol **Muat Template Mapel SD** untuk memuat 9 mapel standar Kurikulum Merdeka.',
        uiLocation: 'Menu Atur Mapel -> Kolom Kiri (Daftar Mata Pelajaran)',
        targetTab: 'subjects',
        actionLabel: 'Buka Atur Mapel',
        required: true,
        checklist: [
          {
            id: 'am-chk-pilih-mapel',
            label: 'Sudah memilih mapel yang ingin diedit atau menekan Tambah Mapel',
            required: true,
          },
        ],
      },
      {
        id: 'am-2-identitas-rombel',
        title: 'Lengkapi Identitas Mapel & Pilih Kelas/Rombel yang Diajar',
        instruction:
          'Pada kolom kanan Bagian 1, isi **Nama Mata Pelajaran**, **Kode Singkat** (misal `MTK`), dan **Nama Guru Mata Pelajaran (Utama)** (jika muncul saran gelar seperti `S.Pd.`, klik **Terapkan**). Pada Bagian 2 (**Kelas / Rombel yang Diajar**), centang kelas yang diampu atau klik tombol tingkat **Kelas 1**–**Kelas 6**.',
        uiLocation: 'Editor Mapel (Kolom Kanan) -> Bagian 1 Identitas & Bagian 2 Kelas/Rombel',
        targetTab: 'subjects',
        required: true,
        checklist: [
          {
            id: 'am-chk-identitas',
            label: 'Nama mapel, kode singkat, dan nama guru sudah terisi benar',
            required: true,
          },
          {
            id: 'am-chk-rombel',
            label: 'Minimal 1 kelas/rombel yang diajar sudah dicentang',
            required: true,
          },
        ],
      },
      {
        id: 'am-3-tp-kktp-slm',
        title: 'Atur Jumlah TP, KKTP per TP, dan SLM per Tingkat',
        instruction:
          'Pada Bagian 3, pilih tab tingkat kelas (**Kelas 1**–**Kelas 6**). Atur **Jumlah TP (1–10)**, **Jumlah SLM (0–8)**, isi **Deskripsi TP** yang tampil di rapor, dan atur **Jumlah KKTP (1–8)** beserta deskripsinya bila memakai beberapa kriteria per TP. Klik **Samakan ke Semua Tingkat** jika formatnya sama untuk kelas 1–6.',
        uiLocation: 'Editor Mapel (Kolom Kanan) -> Bagian 3 Pengaturan TP, KKTP, SLM & Guru per Tingkat',
        targetTab: 'subjects',
        required: true,
        checklist: [
          {
            id: 'am-chk-tpslm',
            label: 'Jumlah TP, KKTP, dan SLM sudah sesuai rencana penilaian',
            required: true,
          },
        ],
      },
      {
        id: 'am-4-simpan-sinkron',
        title: 'Simpan & Sinkronkan ke Input Nilai',
        instruction:
          'Klik tombol hijau **Simpan & Sinkronkan ke Input Nilai** di bagian bawah editor mapel, lalu klik **Ya, Simpan Mapel** pada kotak dialog konfirmasi agar kolom TP/SLM langsung aktif di tabel **Input Nilai**.',
        uiLocation: 'Bagian bawah Editor Atur Mapel -> Simpan & Sinkronkan ke Input Nilai',
        targetTab: 'subjects',
        required: true,
        checklist: [
          {
            id: 'am-chk-simpan',
            label: 'Sudah menekan Simpan & Sinkronkan ke Input Nilai dan Ya, Simpan Mapel',
            required: true,
          },
        ],
      },
    ],
    verificationChecklist: [
      {
        id: 'am-verif-1',
        label: 'Mapel dan jumlah kolom TP/SLM yang baru diatur sudah muncul di menu Input Nilai',
        required: true,
      },
    ],
    completionMessage:
      'Pengaturan mata pelajaran telah tersimpan dan tersinkron ke **Input Nilai**. Bapak/Ibu kini dapat langsung mengisi nilai siswa pada kelas tersebut.',
  },
  {
    id: 'guide-wali-rapor',
    version: 1,
    title: 'Mengisi Ekskul, Catatan Wali Kelas & Mencetak Rapor PDF',
    category: 'rapor',
    summary:
      'Panduan untuk Wali Kelas / Guru memeriksa pratinjau rapor A4, mengisi Ekstrakurikuler & Catatan Wali Kelas, lalu mengunduh atau mencetak Rapor PDF.',
    allowedRoles: ['teacher', 'admin', 'guest'],
    roleFocusHints: ['wali_kelas', 'guru_mapel', 'admin'],
    targetTab: 'rapor',
    estimatedMinutes: 5,
    prerequisites: [
      'Nilai mata pelajaran untuk siswa di rombel tersebut sudah diisi dan disimpan di Input Nilai.',
      'Nama Kepala Sekolah, NIP, Tanggal Rapor, dan Wali Kelas untuk rombel tersebut sudah diisi Admin di Rapor PDF -> Tanda Tangan Rapor.',
    ],
    steps: [
      {
        id: 'wr-1-pilih-siswa',
        title: 'Pilih Rombel, Semester, dan Nama Siswa',
        instruction:
          'Buka menu **Rapor PDF**. Pada panel sebelah kiri, pilih **Kelas / Rombel** dan **Semester** (**1** atau **2**), lalu klik nama siswa yang ingin diperiksa atau gunakan kotak **Cari siswa di rombel ini...**.',
        uiLocation: 'Menu Rapor PDF -> Panel Daftar Siswa (kiri)',
        targetTab: 'rapor',
        actionLabel: 'Buka Rapor PDF',
        required: true,
        checklist: [
          {
            id: 'wr-chk-siswa',
            label: 'Rombel, Semester, dan Siswa target sudah dipilih di panel kiri',
            required: true,
          },
        ],
      },
      {
        id: 'wr-2-cek-pratinjau',
        title: 'Periksa Lembar Pratinjau Rapor & Tanda Tangan',
        instruction:
          'Periksa lembar pratinjau rapor di sebelah kanan: pastikan tabel nilai per mapel, ketidakhadiran (S/I/A), serta nama **Wali Kelas** dan **Kepala Sekolah** di bagian bawah sudah terisi rapi.',
        uiLocation: 'Menu Rapor PDF -> Pratinjau Lembar Rapor A4 (kanan)',
        targetTab: 'rapor',
        required: false,
        checklist: [
          {
            id: 'wr-chk-ttd',
            label: 'Nama Kepala Sekolah, Wali Kelas, dan Tanggal Rapor di bagian bawah sudah benar',
            required: false,
          },
        ],
        tip: 'Jika nama Wali Kelas atau Kepala Sekolah masih kosong, minta **Admin Sekolah** mengisinya di menu **Rapor PDF -> Tanda Tangan Rapor**.',
      },
      {
        id: 'wr-3-ekskul-catatan',
        title: 'Isi Ekstrakurikuler, Catatan Wali Kelas & Simpan Catatan Rapor',
        instruction:
          'Gulir ke kartu **Ekstrakurikuler & Catatan Wali Kelas** di bawah pratinjau. Tambahkan baris ekstrakurikuler bila ada (isi **Nama Kegiatan** dan pilih **Predikat** keduanya wajib diisi jika baris dipakai), tulis **Catatan Wali Kelas** (maksimal 600 karakter), lalu klik **Simpan Catatan Rapor** -> konfirmasi **Ya, Simpan Catatan**.',
        uiLocation: 'Menu Rapor PDF -> Kartu Ekstrakurikuler & Catatan Wali Kelas (bawah pratinjau)',
        targetTab: 'rapor',
        required: true,
        checklist: [
          {
            id: 'wr-chk-valid',
            label: 'Setiap baris Ekskul memiliki Nama Kegiatan + Predikat lengkap, dan Catatan <= 600 karakter',
            required: true,
          },
          {
            id: 'wr-chk-simpan-note',
            label: 'Sudah klik Simpan Catatan Rapor dan Ya, Simpan Catatan',
            required: true,
          },
        ],
      },
      {
        id: 'wr-4-unduh-cetak',
        title: 'Unduh PDF Rapor Siswa, PDF Satu Kelas, atau Cetak Langsung',
        instruction:
          'Pada bilah tombol di kanan atas pratinjau rapor, pilih tindakan yang diinginkan: **Unduh Rapor PDF** (khusus 1 siswa aktif), **PDF Kelas {Rombel}** (gabungan semua siswa di kelas ini), **Cetak / Print** (cetak langsung A4), atau **Rekap Excel**.',
        uiLocation: 'Menu Rapor PDF -> Bilah Tombol Kanan Atas',
        targetTab: 'rapor',
        required: true,
        checklist: [
          {
            id: 'wr-chk-export',
            label: 'File PDF rapor atau cetakan berhasil diunduh/dicetak dengan rapi',
            required: true,
          },
        ],
      },
    ],
    verificationChecklist: [
      {
        id: 'wr-verif-1',
        label: 'Catatan Wali Kelas dan Ekstrakurikuler yang disimpan sudah muncul di lembar pratinjau & PDF',
        required: true,
      },
    ],
    completionMessage:
      'Selesai! Rapor PDF dan catatan wali kelas untuk siswa tersebut sudah tersimpan dan siap dibagikan.',
    relatedTroubleshootingIds: ['ts-rapor-catatan-pdf-kendala'],
  },
  {
    id: 'guide-analisis-remedial',
    version: 1,
    title: 'Memeriksa Siswa Remedial & TP Lemah di Analisis Nilai',
    category: 'penilaian',
    summary:
      'Panduan memantau capaian ketuntasan kelas, mendeteksi TP/SLM yang paling rendah, meninjau siswa remedial, dan mengekspor laporan CSV.',
    allowedRoles: ['teacher', 'admin', 'guest'],
    roleFocusHints: ['guru_mapel', 'wali_kelas', 'admin'],
    targetTab: 'analytics',
    estimatedMinutes: 4,
    prerequisites: ['Minimal sebagian nilai siswa pada semester aktif sudah diisi di Input Nilai.'],
    steps: [
      {
        id: 'ar-1-filter',
        title: 'Atur Filter Mata Pelajaran, Tingkat, Rombel & Semester',
        instruction:
          'Buka menu **Analisis Nilai**. Di bagian atas, atur dropdown **Mata Pelajaran**, **Tingkat Kelas**, **Rombongan Belajar**, dan **Semester** sesuai kelas yang ingin Bapak/Ibu evaluasi.',
        uiLocation: 'Menu Analisis Nilai -> Kartu Filter Atas',
        targetTab: 'analytics',
        actionLabel: 'Buka Analisis Nilai',
        required: true,
        checklist: [
          {
            id: 'ar-chk-filter',
            label: 'Filter Mata Pelajaran, Kelas, dan Semester sudah sesuai',
            required: true,
          },
        ],
      },
      {
        id: 'ar-2-tp-lemah',
        title: 'Deteksi TP / SLM Terlemah & Lihat Daftar Remedial',
        instruction:
          'Gulir ke kartu **Capaian per TP, SLM & SAS** lalu klik tombol **Urutan: Standar** agar berubah menjadi **Urutan: Terendah Dulu**. Selanjutnya di kartu **Analisis Capaian Individu Siswa**, klik tab **Remedial (...) ** untuk melihat siswa di bawah KKM.',
        uiLocation: 'Menu Analisis Nilai -> Capaian per TP/SLM & Analisis Capaian Individu Siswa',
        targetTab: 'analytics',
        required: true,
        checklist: [
          {
            id: 'ar-chk-tp',
            label: 'Sudah mengecek TP/SLM dengan status Perlu Penguatan dan daftar siswa Remedial',
            required: true,
          },
        ],
      },
      {
        id: 'ar-3-tindak-lanjut',
        title: 'Buka Rapor Siswa atau Ekspor Laporan CSV',
        instruction:
          'Klik tombol **Rapor** di kolom kanan baris siswa untuk langsung memeriksa rapornya, atau klik **Ekspor Laporan CSV** di kanan atas halaman jika membutuhkan berkas laporan spreadsheet.',
        uiLocation: 'Menu Analisis Nilai -> Tombol Ekspor Laporan CSV & Aksi Rapor',
        targetTab: 'analytics',
        required: false,
        checklist: [
          {
            id: 'ar-chk-csv',
            label: 'Laporan CSV diunduh atau siswa remedial sudah ditandai untuk ditindaklanjuti',
            required: false,
          },
        ],
      },
    ],
    verificationChecklist: [
      {
        id: 'ar-verif-1',
        label: 'Daftar siswa remedial dan materi/TP yang perlu penguatan telah teridentifikasi',
        required: true,
      },
    ],
    completionMessage:
      'Pemeriksaan analisis capaian belajar selesai. Bapak/Ibu dapat menindaklanjuti siswa remedial di kelas maupun memperbarui nilainya di **Input Nilai**.',
  },
  {
    id: 'guide-admin-setup-awal',
    version: 1,
    title: 'Pengaturan Awal Sekolah, Bobot Nilai (100%) & Tanda Tangan Rapor',
    category: 'akun_pengaturan',
    summary:
      'Panduan khusus Admin Sekolah untuk melengkapi Identitas Sekolah, Tahun Ajaran, Rumus Absensi, Bobot 6 Komponen Nilai (wajib 100%), KKM, Kepala Sekolah, dan Wali Kelas tiap rombel.',
    allowedRoles: ['admin', 'guest'],
    roleFocusHints: ['admin'],
    targetTab: 'settings',
    estimatedMinutes: 7,
    prerequisites: ['Wajib login sebagai Admin Sekolah (hanya akun Admin yang dapat mengakses menu Pengaturan).'],
    riskNotice:
      'Mengubah Tahun Ajaran, Rumus Absensi, Bobot Nilai, atau KKM akan memengaruhi seluruh perhitungan Nilai Akhir Rapor dan predikat seluruh kelas.',
    steps: [
      {
        id: 'as-1-identitas',
        title: 'Lengkapi Identitas Sekolah & Tahun Ajaran',
        instruction:
          'Buka menu **Pengaturan**. Pada kolom kanan kartu **Identitas Sekolah**, isi **Nama Sekolah**, **NPSN**, **Tahun Ajaran** (format `2025/2026`), dan **Alamat Sekolah**.',
        uiLocation: 'Menu Pengaturan -> Kolom Kanan (Identitas Sekolah)',
        targetTab: 'settings',
        actionLabel: 'Buka Pengaturan',
        required: true,
        checklist: [
          {
            id: 'as-chk-identitas',
            label: 'Nama Sekolah, NPSN, Tahun Ajaran, dan Alamat sudah diisi lengkap',
            required: true,
          },
        ],
      },
      {
        id: 'as-2-ttd',
        title: 'Isi Kepala Sekolah, NIP, Tanggal Rapor & Wali Kelas per Rombel',
        instruction:
          'Buka menu **Rapor PDF**, lalu pada kartu **Tanda Tangan Rapor** isi **Nama Kepala Sekolah**, **NIP Kepala Sekolah**, dan **Tanggal Rapor**. Kemudian di baris **Wali Kelas**, pilih setiap rombel pada dropdown kelas (misal `1A`, `1B`, dst.), isi nama Wali Kelas masing-masing, lalu klik **Simpan Tanda Tangan**.',
        uiLocation: 'Menu Rapor PDF -> Kartu Tanda Tangan Rapor',
        targetTab: 'rapor',
        required: true,
        checklist: [
          {
            id: 'as-chk-kepsek',
            label: 'Nama Kepala Sekolah, NIP, dan Tanggal Rapor sudah diisi',
            required: true,
          },
          {
            id: 'as-chk-walikelas',
            label: 'Nama Wali Kelas sudah diisi untuk setiap rombel aktif melalui dropdown kelas',
            required: false,
          },
        ],
      },
      {
        id: 'as-3-absensi-bobot',
        title: 'Atur Rumus Absensi, Bobot 6 Komponen (Tepat 100%) & KKM',
        instruction:
          'Di kolom kiri: pada **Rumus Absensi & Kehadiran** atur **Jumlah Hari Efektif** (1–365) dan **Potongan Sakit/Ijin/Alfa** (0–20 poin/hari). Lalu pada **Bobot Nilai Akhir Rapor**, isi persentase Kehadiran, Keaktifan, Sikap, Formatif, Sumatif, dan SAS hingga indikator **Total Bobot** tepat **100%** (berwarna hijau), serta atur batas **KKM**.',
        uiLocation: 'Menu Pengaturan -> Kolom Kiri (Rumus Absensi & Bobot Nilai Akhir Rapor)',
        targetTab: 'settings',
        required: true,
        isDestructiveOrBulk: true,
        riskWarning:
          'Perubahan Bobot Nilai Akhir, Rumus Absensi, atau KKM akan langsung mengubah perhitungan nilai akhir seluruh siswa di sekolah. Pastikan Bapak/Ibu sudah yakin sebelum menyimpan.',
        checklist: [
          {
            id: 'as-chk-total-100',
            label: 'Indikator Total Bobot menunjukkan tepat 100% dan KKM sudah sesuai',
            required: true,
          },
        ],
      },
      {
        id: 'as-4-simpan',
        title: 'Klik Simpan Pengaturan & Konfirmasi',
        instruction:
          'Gulir ke baris tindakan di bagian bawah halaman **Pengaturan**, klik tombol hijau **Simpan Pengaturan**, lalu tekan **Ya, Simpan Pengaturan** pada kotak konfirmasi.',
        uiLocation: 'Bagian Bawah Pengaturan -> Simpan Pengaturan',
        targetTab: 'settings',
        required: true,
        checklist: [
          {
            id: 'as-chk-simpan',
            label: 'Sudah menekan Simpan Pengaturan dan Ya, Simpan Pengaturan',
            required: true,
          },
        ],
      },
    ],
    verificationChecklist: [
      {
        id: 'as-verif-1',
        label: 'Nama sekolah di judul atas layar dan Total Bobot 100% sudah tersimpan stabil',
        required: true,
      },
    ],
    completionMessage:
      'Pengaturan sekolah, bobot penilaian, dan penanda tangan rapor sudah tersimpan dengan aman dan langsung aktif di seluruh menu aplikasi.',
    relatedTroubleshootingIds: ['ts-pengaturan-gagal-simpan', 'ts-rapor-catatan-pdf-kendala'],
  },
  {
    id: 'guide-admin-impor-siswa',
    version: 1,
    title: 'Mengimpor Data Siswa Massal dari Excel (.XLSX)',
    category: 'pengelolaan_data',
    summary:
      'Panduan khusus Admin untuk mengunduh Template XLSX, memeriksa kolom wajib, meninjau pratinjau kelas, memilih mode Ganti vs Gabung, dan menerapkan impor siswa.',
    allowedRoles: ['admin', 'guest'],
    roleFocusHints: ['admin'],
    targetTab: 'students',
    estimatedMinutes: 5,
    prerequisites: ['Wajib login sebagai Admin Sekolah (halaman Siswa hanya dapat diakses oleh Admin Sekolah).'],
    riskNotice:
      'Memilih mode "Ganti seluruh data siswa & sesuaikan rombel" akan mengganti seluruh daftar siswa aktif saat ini dengan isi file Excel yang diunggah.',
    steps: [
      {
        id: 'is-1-template',
        title: 'Unduh Template XLSX & Siapkan Kolom yang Sesuai',
        instruction:
          'Buka menu **Siswa**. Pada kartu sebelah kanan **Impor Seluruh Data Siswa (Excel .XLSX)**, klik tombol **Template XLSX** untuk mengunduh contoh format. Pastikan baris header file memiliki kolom: `no`, `NIK`, `Nama Siswa`, `JK` (`L`/`P`), dan `rombel kelas` (misal `1A`, `2B`).',
        uiLocation: 'Menu Siswa -> Kartu Kanan (Impor Seluruh Data Siswa Excel .XLSX)',
        targetTab: 'students',
        actionLabel: 'Buka Menu Siswa',
        required: true,
        checklist: [
          {
            id: 'is-chk-kolom',
            label: 'File Excel (.xlsx/.xls) sudah memiliki kolom no, NIK, Nama Siswa, JK, dan rombel kelas',
            required: true,
          },
        ],
      },
      {
        id: 'is-2-unggah-pratinjau',
        title: 'Pilih File XLSX & Periksa Pratinjau Rombel',
        instruction:
          'Klik tombol **Pilih File XLSX** dan pilih berkas Excel Bapak/Ibu. Tunggu kotak **Pratinjau** muncul: periksa jumlah siswa per kelas serta pastikan tidak ada peringatan baris terlewati karena kolom `rombel kelas` kosong.',
        uiLocation: 'Menu Siswa -> Kartu Impor XLSX -> Kotak Pratinjau',
        targetTab: 'students',
        required: true,
        checklist: [
          {
            id: 'is-chk-pratinjau',
            label: 'Pratinjau menampilkan jumlah siswa dan daftar kelas yang benar',
            required: true,
          },
        ],
      },
      {
        id: 'is-3-mode-terapkan',
        title: 'Pilih Mode Impor (Gabung / Ganti) & Terapkan Impor',
        instruction:
          'Pilih salah satu radio button di bawah pratinjau: **Gabung dengan data siswa saat ini** (aman untuk menambah siswa baru) atau **Ganti seluruh data siswa & sesuaikan rombel** (mengganti semua daftar). Klik **Terapkan Impor (... Siswa)** lalu klik **Ya, Terapkan Impor** di dialog konfirmasi.',
        uiLocation: 'Kotak Pratinjau Impor XLSX -> Pilihan Mode & Tombol Terapkan Impor',
        targetTab: 'students',
        required: true,
        isDestructiveOrBulk: true,
        riskWarning:
          'Mode "Ganti seluruh data siswa" akan mengganti seluruh data siswa aktif sekolah saat ini. Jika Bapak/Ibu hanya ingin menambah siswa baru tanpa menghapus siswa lama, pastikan memilih "Gabung dengan data siswa saat ini".',
        checklist: [
          {
            id: 'is-chk-terapkan',
            label: 'Mode impor sudah dipastikan tepat dan tombol Ya, Terapkan Impor sudah diklik',
            required: true,
          },
        ],
      },
    ],
    verificationChecklist: [
      {
        id: 'is-verif-1',
        label: 'Pemberitahuan hijau berhasil impor muncul dan daftar siswa tampil di tabel sebelah kiri',
        required: true,
      },
    ],
    completionMessage:
      'Impor data siswa selesai! Daftar kelas/rombel sekolah kini otomatis menyesuaikan dengan data siswa yang baru diterapkan.',
    relatedTroubleshootingIds: ['ts-impor-siswa-gagal'],
  },
  {
    id: 'guide-admin-kelola-siswa-manual',
    version: 1,
    title: 'Menambah, Mengedit, dan Menghapus Data Siswa',
    category: 'pengelolaan_data',
    summary:
      'Panduan khusus Admin mengelola satu per satu murid di menu Siswa: tambah manual, ubah NIK/NIS/nama/rombel, dan hapus siswa.',
    allowedRoles: ['admin', 'guest'],
    roleFocusHints: ['admin'],
    targetTab: 'students',
    estimatedMinutes: 3,
    prerequisites: ['Wajib login sebagai Admin Sekolah.'],
    riskNotice: 'Menghapus data siswa bersifat permanen dan tidak dapat dikembalikan.',
    steps: [
      {
        id: 'ks-1-tambah',
        title: 'Menambah Satu Murid Baru',
        instruction:
          'Di menu **Siswa** kolom kiri, isi formulir **Tambah Murid Baru**: ketik **Rombel** (misal `1A`), **Nomor Induk**, **Nama Lengkap Murid**, pilih **JK** (`L`/`P`), lalu klik tombol **Tambah**.',
        uiLocation: 'Menu Siswa -> Kolom Kiri -> Form Tambah Murid Baru',
        targetTab: 'students',
        actionLabel: 'Buka Menu Siswa',
        required: false,
        checklist: [
          {
            id: 'ks-chk-add',
            label: 'Rombel, Nomor Induk, Nama Murid, dan JK terisi jika menambah siswa baru',
            required: false,
          },
        ],
      },
      {
        id: 'ks-2-edit-hapus',
        title: 'Mengedit atau Menghapus Siswa di Tabel',
        instruction:
          'Pilih rombel di dropdown kanan atas tabel atau cari siswa di kotak pencarian. Klik ikon **Pensil** di kolom **Aksi** untuk mengubah NIK, NIS, Nama, JK, atau Kelas lalu klik **Simpan Perubahan** -> **Ya, Simpan Perubahan**. Untuk menghapus siswa pindah, klik ikon **Tempat Sampah** dan konfirmasi **Ya, Hapus Siswa**.',
        uiLocation: 'Menu Siswa -> Tabel Daftar Murid -> Kolom Aksi (Ikon Pensil / Tempat Sampah)',
        targetTab: 'students',
        required: true,
        isDestructiveOrBulk: true,
        riskWarning:
          'Jika menghapus siswa dengan ikon Tempat Sampah, pastikan siswa tersebut memang benar-benar dihapus karena aksi penghapusan tidak dapat dibatalkan.',
        checklist: [
          {
            id: 'ks-chk-action',
            label: 'Perubahan data siswa sudah disimpan dan dikonfirmasi pada kotak dialog',
            required: true,
          },
        ],
      },
    ],
    verificationChecklist: [
      {
        id: 'ks-verif-1',
        label: 'Data murid di tabel rombel sudah menampilkan perubahan terbaru',
        required: true,
      },
    ],
    completionMessage:
      'Data murid berhasil diperbarui dan otomatis tersinkron ke daftar siswa di seluruh tab aplikasi.',
  },
  {
    id: 'guide-admin-kelola-guru',
    version: 1,
    title: 'Menugaskan Mata Pelajaran & Kelas ke Akun Guru',
    category: 'akun_pengaturan',
    summary:
      'Panduan khusus Admin menugaskan mata pelajaran, batasan rombel, dan wali kelas kepada guru melalui Data Pokok Sekolah → GTK → Guru.',
    allowedRoles: ['admin', 'guest'],
    roleFocusHints: ['admin'],
    targetTab: 'teachers',
    estimatedMinutes: 4,
    prerequisites: [
      'Wajib login sebagai Admin Sekolah.',
      'Guru sudah terdaftar di Data Pokok GTK atau sudah login dengan email terverifikasi.',
    ],
    steps: [
      {
        id: 'kg-1-muat-pilih',
        title: 'Muat Ulang Daftar & Pilih Guru',
        instruction:
          'Buka menu **Data Pokok Sekolah → GTK → Guru**. Jika guru baru saja mendaftar, klik tombol **Muat Ulang Akun** (atau **Tambah Guru** untuk menambah profil GTK baru). Gunakan filter **Belum Ditugaskan** atau kotak pencarian, lalu klik kartu nama guru di panel kiri.',
        uiLocation: 'Data Pokok Sekolah → GTK → Guru -> Kolom Kiri (Daftar Guru)',
        targetTab: 'teachers',
        actionLabel: 'Buka Data Guru (GTK)',
        required: true,
        checklist: [
          {
            id: 'kg-chk-pilih',
            label: 'Nama guru sudah ditemukan dan dipilih di panel kiri',
            required: true,
          },
        ],
      },
      {
        id: 'kg-2-mapel-rombel',
        title: 'Centang Mapel, Batasi Kelas & Wali Kelas',
        instruction:
          'Pada panel kanan tab **Mapel**, klik mata pelajaran yang menjadi tanggung jawab guru tersebut (atau pakai **Pilih Semua** / **Kosongkan**). Atur batasan rombel pada tab **Batasi Kelas** dan penetapan wali kelas pada tab **Wali Kelas**.',
        uiLocation: 'Data Pokok Sekolah → GTK → Guru -> Kolom Kanan -> Tab Mapel, Batasi Kelas & Wali Kelas',
        targetTab: 'teachers',
        required: true,
        checklist: [
          {
            id: 'kg-chk-mapel',
            label: 'Mata pelajaran tanggung jawab guru sudah dicentang',
            required: true,
          },
          {
            id: 'kg-chk-rombels',
            label: 'Batasan kelas sudah diatur (atau dibiarkan Ikuti Mapel)',
            required: false,
          },
        ],
      },
      {
        id: 'kg-3-simpan',
        title: 'Simpan Tanggung Jawab Guru',
        instruction:
          'Klik tombol **Simpan Tanggung Jawab** di bagian bawah panel kanan, lalu tekan **Ya, Simpan & Sinkronkan** pada dialog konfirmasi.',
        uiLocation: 'Data Pokok Sekolah → GTK → Guru -> Bagian Bawah Panel Kanan -> Simpan Tanggung Jawab',
        targetTab: 'teachers',
        required: true,
        checklist: [
          {
            id: 'kg-chk-save',
            label: 'Sudah klik Simpan Tanggung Jawab dan Ya, Simpan Tanggung Jawab',
            required: true,
          },
        ],
      },
    ],
    verificationChecklist: [
      {
        id: 'kg-verif-1',
        label: 'Label status di panel guru berubah menjadi "Tersinkron dengan cloud."',
        required: true,
      },
    ],
    completionMessage:
      'Penugasan guru berhasil disimpan! Saat guru tersebut menekan **Sinkronkan Cloud** atau memuat ulang halaman, mapel dan kelasnya akan langsung muncul.',
    relatedTroubleshootingIds: ['ts-guru-belum-muncul'],
  },
  {
    id: 'guide-admin-panel-leger',
    version: 1,
    title: 'Memantau Leger Lintas Mapel & Mengelola Akses Admin',
    category: 'penggunaan',
    summary:
      'Panduan khusus Admin memeriksa leger nilai semua mata pelajaran, mengedit cepat sel nilai, atau menambahkan akun Admin baru melalui Panel Admin.',
    allowedRoles: ['admin', 'guest'],
    roleFocusHints: ['admin'],
    targetTab: 'admin',
    estimatedMinutes: 4,
    prerequisites: ['Wajib login sebagai Admin Sekolah.'],
    steps: [
      {
        id: 'pa-1-leger',
        title: 'Filter Rombel & Periksa Kelengkapan Leger Nilai',
        instruction:
          'Buka menu **Panel Admin**. Pilih **Semester 1** atau **Semester 2**, lalu pilih chip kelas (`Semua` atau rombel seperti `4A`) dan periksa persentase **Kelengkapan Nilai**.',
        uiLocation: 'Menu Panel Admin -> Leger Semua Nilai Lintas Mata Pelajaran',
        targetTab: 'admin',
        actionLabel: 'Buka Panel Admin',
        required: true,
        checklist: [
          {
            id: 'pa-chk-filter',
            label: 'Semester dan kelas di tabel Leger Lintas Mapel sudah dicek',
            required: true,
          },
        ],
      },
      {
        id: 'pa-2-edit-cepat',
        title: 'Edit Cepat Nilai atau Buka Langsung di Input Nilai',
        instruction:
          'Klik sel nilai pada perpotongan siswa dan mapel untuk membuka editor cepat di bagian atas tabel (atau klik **Buka di Input Nilai** untuk mengisi satu kelas penuh). Jika ada akun yang perlu dijadikan Admin tambahan, gulir ke bagian bawah **Kelola Akun Admin** lalu isi **UID Pengguna Firebase**, **Email Google**, dan **Nama Lengkap Admin** -> **Simpan Akses Admin**.',
        uiLocation: 'Menu Panel Admin -> Sel Leger & Bagian Kelola Akun Admin (bawah)',
        targetTab: 'admin',
        required: true,
        checklist: [
          {
            id: 'pa-chk-done',
            label: 'Pemeriksaan / pembaruan leger atau akses admin telah selesai dilakukan',
            required: true,
          },
        ],
        tip: 'UID pengguna guru dapat disalin langsung dari halaman **Kelola Guru** di bawah nama guru yang dipilih.',
      },
    ],
    verificationChecklist: [
      {
        id: 'pa-verif-1',
        label: 'Setiap perubahan nilai atau admin tambahan sudah menampilkan notifikasi berhasil',
        required: true,
      },
    ],
    completionMessage:
      'Pengelolaan di **Panel Admin** selesai. Bapak/Ibu dapat langsung melanjutkan ke **Rapor PDF** apabila seluruh nilai sudah lengkap.',
  },
  {
    id: 'guide-guest-login-verifikasi',
    version: 1,
    title: 'Masuk Akun, Daftar Guru Baru & Verifikasi Email',
    category: 'akun_pengaturan',
    summary:
      'Panduan lengkap masuk dengan Google atau Email, mendaftar akun baru, mereset kata sandi, dan menyelesaikan verifikasi email.',
    allowedRoles: ['guest', 'teacher', 'admin'],
    roleFocusHints: ['guest', 'guru_mapel', 'wali_kelas', 'admin'],
    estimatedMinutes: 3,
    prerequisites: ['Memiliki akun Google aktif atau alamat email aktif yang dapat menerima pesan masuk.'],
    steps: [
      {
        id: 'lg-1-pilih-cara',
        title: 'Pilih Cara Masuk atau Daftar Akun Baru',
        instruction:
          'Di halaman **Masuk dengan Email**: untuk cara tercepat tanpa sandi terpisah, klik tombol putih **Lanjutkan dengan Google**. Jika memakai email baru, klik **Daftar sekarang** di bawah kartu, isi **Nama Lengkap & Gelar**, **Email**, dan **Kata sandi** (minimal 6 karakter), lalu klik **Daftar Akun**.',
        uiLocation: 'Halaman Login -> Tombol Lanjutkan dengan Google / Daftar sekarang',
        required: true,
        checklist: [
          {
            id: 'lg-chk-submit',
            label: 'Berhasil memilih masuk dengan Google atau mengirim formulir Daftar Akun',
            required: true,
          },
        ],
      },
      {
        id: 'lg-2-verifikasi',
        title: 'Klik Tautan di Email & Tekan "Saya Sudah Verifikasi"',
        instruction:
          'Jika muncul layar **Verifikasi Email Anda**, buka kotak masuk email Bapak/Ibu (periksa juga folder **Spam** / **Promosi**), klik tautan verifikasi yang dikirim, lalu kembali ke aplikasi dan klik tombol **Saya Sudah Verifikasi**. Gunakan **Kirim Ulang Email Verifikasi** bila email belum masuk.',
        uiLocation: 'Halaman Verifikasi Email -> Tombol Saya Sudah Verifikasi',
        required: true,
        checklist: [
          {
            id: 'lg-chk-verify',
            label: 'Tautan verifikasi email sudah diklik dan tombol Saya Sudah Verifikasi berhasil membuka ruang kerja',
            required: true,
          },
        ],
      },
    ],
    verificationChecklist: [
      {
        id: 'lg-verif-1',
        label: 'Menu navigasi utama aplikasi (Input Nilai, Analisis Nilai, dll.) sudah tampil di layar',
        required: true,
      },
    ],
    completionMessage:
      'Selamat, Bapak/Ibu sudah berhasil masuk ke ruang kerja **e-Rapor SD**! Jika Bapak/Ibu adalah guru baru dan belum melihat mapel, silakan hubungi Admin Sekolah atau buat mapel mandiri di **Atur Mapel**.',
    relatedTroubleshootingIds: ['ts-gagal-verifikasi-login'],
  },
  {
    id: 'guide-ekspor-rekap',
    version: 1,
    title: 'Mengekspor Rekap Nilai Excel & PDF Kelas',
    category: 'rapor',
    summary:
      'Panduan menemukan dan mengunduh file Excel (.xlsx) per mapel, Rekap Excel seluruh siswa semua kelas, maupun PDF gabungan satu kelas.',
    allowedRoles: ['teacher', 'admin', 'guest'],
    roleFocusHints: ['guru_mapel', 'wali_kelas', 'admin'],
    targetTab: 'rapor',
    estimatedMinutes: 3,
    prerequisites: ['Data siswa dan nilai untuk kelas terkait sudah tersimpan.'],
    steps: [
      {
        id: 'ex-1-pilih-jenis',
        title: 'Pilih Jenis Berkas Rekap yang Dibutuhkan',
        instruction:
          'Aplikasi menyediakan 3 lokasi ekspor utama sesuai kebutuhan:\n' +
          '1. **Per Mata Pelajaran & Kelas**: buka **Input Nilai**, pilih kelas & mapel, lalu klik **Unduh XLSX** atau **Cetak Rekap PDF** di kanan atas tabel.\n' +
          '2. **Rekap Semua Siswa Semua Kelas (Excel)**: buka **Rapor PDF** -> klik **Rekap Excel** di kanan atas (khusus Admin juga tersedia tombol **Ekspor Rekap Excel** di menu **Siswa**).\n' +
          '3. **PDF Rapor Gabungan 1 Kelas**: buka **Rapor PDF** -> pilih kelas di panel kiri -> klik **PDF Kelas {Rombel}** di kanan atas.',
        uiLocation: 'Menu Input Nilai atau Rapor PDF (tombol ekspor masing-masing)',
        targetTab: 'rapor',
        actionLabel: 'Buka Rapor PDF',
        required: true,
        checklist: [
          {
            id: 'ex-chk-unduh',
            label: 'File Excel (.xlsx) atau PDF yang dibutuhkan sudah diunduh dan dicek hasilnya',
            required: true,
          },
        ],
      },
    ],
    verificationChecklist: [
      {
        id: 'ex-verif-1',
        label: 'File hasil unduhan terbuka normal tanpa pesan error dan datanya sesuai semester aktif',
        required: true,
      },
    ],
    completionMessage: 'Berkas rekap berhasil diekspor dan siap diarsipkan atau dicetak.',
  },
  {
    id: 'guide-reset-pemeliharaan',
    version: 1,
    title: 'Membersihkan Cache Lokal vs Reset Data Cloud',
    category: 'akun_pengaturan',
    summary:
      'Panduan khusus Admin memahami perbedaan aman antara tombol Kosongkan Data Lokal dan tombol berbahaya Reset Semua Data Cloud di menu Pengaturan.',
    allowedRoles: ['admin'],
    roleFocusHints: ['admin'],
    targetTab: 'settings',
    estimatedMinutes: 3,
    prerequisites: ['Wajib login sebagai Admin Sekolah untuk membuka menu Pengaturan.'],
    riskNotice:
      'PERINGATAN PENTING: "Reset Semua Data Cloud" (khusus Admin) menghapus permanen seluruh data siswa, nilai, mapel, dan catatan rapor sekolah di cloud!',
    steps: [
      {
        id: 'rp-1-bedakan',
        title: 'Pahami Perbedaan Kosongkan Data Lokal vs Reset Semua Data Cloud',
        instruction:
          'Pada bagian paling bawah menu **Pengaturan**:\n' +
          '- **Kosongkan Data Lokal** (aman untuk penyegaran perangkat): hanya membersihkan simpanan sementara di peramban/perangkat ini dan memicu penarikan data ulang; data sekolah di cloud tetap utuh.\n' +
          '- **Reset Semua Data Cloud** (khusus Admin, sangat berisiko): menghapus SELURUH data sekolah di server cloud dan meminta verifikasi ketik `HAPUS SEMUA DATA` serta nama sekolah persis.',
        uiLocation: 'Menu Pengaturan -> Baris Pemeliharaan Data (bagian paling bawah)',
        targetTab: 'settings',
        actionLabel: 'Buka Pengaturan',
        required: true,
        isDestructiveOrBulk: true,
        riskWarning:
          'Jangan pernah menekan "Reset Semua Data Cloud" kecuali Bapak/Ibu benar-benar ingin menghapus bersih seluruh data sekolah untuk memulai dari nol. Jika hanya ingin menyegarkan tampilan perangkat, gunakan "Sinkronkan Cloud" atau "Kosongkan Data Lokal".',
        checklist: [
          {
            id: 'rp-chk-pahami',
            label: 'Sudah membedakan fungsi Sinkronkan Cloud, Kosongkan Data Lokal, dan Reset Semua Data Cloud',
            required: true,
          },
        ],
      },
    ],
    verificationChecklist: [
      {
        id: 'rp-verif-1',
        label: 'Data penting dipastikan sudah dicadangkan ke Excel (Ekspor Rekap Excel) sebelum pembersihan apa pun',
        required: true,
      },
    ],
    completionMessage:
      'Tindakan pemeliharaan dipastikan aman. Selalu lakukan **Ekspor Rekap Excel** sebelum melakukan pembersihan data apa pun.',
  },
];

export function getGuideById(id: string): GuideDefinition | undefined {
  return GUIDES_CATALOG.find((g) => g.id === id);
}

export function getGuidesForRole(role: AssistantRole): GuideDefinition[] {
  return GUIDES_CATALOG.filter((g) => g.allowedRoles.includes(role));
}
