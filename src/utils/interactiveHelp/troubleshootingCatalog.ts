import type { AssistantRole } from '../assistantKnowledge';
import type { TroubleshootingDefinition } from './types';

export const TROUBLESHOOTING_CATALOG: TroubleshootingDefinition[] = [
  {
    id: 'ts-nilai-tidak-tersimpan',
    version: 1,
    title: 'Nilai Sudah Diketik Tetapi Tidak Tersimpan / Hilang',
    category: 'troubleshooting',
    allowedRoles: ['teacher', 'admin', 'guest'],
    targetTab: 'gradebook',
    symptoms: [
      'Nilai yang sudah diketik hilang setelah pindah tab atau memuat ulang halaman.',
      'Di **Rapor PDF** atau **Analisis Nilai** nilai siswa masih kosong padahal sudah diketik di **Input Nilai**.',
      'Muncul peringatan angka merah atau kotak input menolak angka.',
    ],
    causes: [
      'Lupa menekan tombol hijau **Simpan Nilai ({N})** dan konfirmasi **Ya, Simpan Nilai** sebelum keluar halaman.',
      'Angka yang dimasukkan berada di luar batas (`0–100` untuk nilai, `0–365` untuk absensi S/I/A, atau bukan bilangan bulat).',
      'Koneksi internet terputus saat sinkronisasi ke cloud atau perubahan dilakukan di **Panel Admin** tapi belum klik **Simpan**.',
    ],
    diagnosticQuestions: [
      {
        id: 'q-save-1',
        prompt: 'Saat mengetik nilai di halaman **Input Nilai**, kondisi mana yang paling sesuai dengan yang Bapak/Ibu alami?',
        options: [
          {
            id: 'opt-forgot-btn',
            label: 'Tombol "Simpan Nilai (...)" masih muncul angka atau saya langsung pindah tab setelah mengetik',
            causeSummary: 'Perubahan masih berada di draf halaman karena tombol Simpan Nilai belum dikonfirmasi.',
            fixStepIds: ['fix-save-click', 'fix-save-sync'],
          },
          {
            id: 'opt-red-error',
            label: 'Muncul pesan kesalahan / angka tidak mau diterima kotak input',
            causeSummary: 'Validasi formulir menolak angka di luar rentang 0–100 (atau absensi > 365 / desimal).',
            fixStepIds: ['fix-save-validation', 'fix-save-click'],
          },
          {
            id: 'opt-already-saved',
            label: 'Saya sudah klik Simpan Nilai & Ya, Simpan Nilai, tetapi di tempat lain belum berubah',
            causeSummary: 'Perlu pengecekan sinkronisasi cloud atau semester/rombel yang dipilih berbeda.',
            fixStepIds: ['fix-save-sync', 'fix-save-semester'],
          },
        ],
      },
    ],
    fixSteps: [
      {
        id: 'fix-save-validation',
        title: 'Pastikan Angka Sesuai Batas Validasi',
        instruction:
          'Periksa kembali kolom nilai: masukkan bilangan bulat `0–100` untuk **Keaktifan**, **Sikap**, **TP/KKTP**, **SLM**, dan **SAS**, serta `0–365` untuk kolom **S, I, A**. Jika mengisi deskripsi kustom, pastikan tidak melebihi 500 karakter.',
        uiLocation: 'Tabel Input Nilai -> Sel Nilai Putih',
        targetTab: 'gradebook',
        actionLabel: 'Buka Input Nilai',
      },
      {
        id: 'fix-save-click',
        title: 'Klik Tombol Hijau "Simpan Nilai" & Konfirmasi',
        instruction:
          'Di sebelah kanan atas tabel **Input Nilai**, klik tombol hijau **Simpan Nilai** (atau **Simpan Nilai (N)**). Ketika kotak konfirmasi muncul, klik **Ya, Simpan Nilai** dan tunggu sampai tombol kembali ke status tersimpan tanpa angka tertunda.',
        uiLocation: 'Kanan atas tabel Input Nilai -> Simpan Nilai -> Ya, Simpan Nilai',
        targetTab: 'gradebook',
        actionLabel: 'Buka Input Nilai',
      },
      {
        id: 'fix-save-semester',
        title: 'Cocokkan Semester & Rombel Tujuan',
        instruction:
          'Pastikan **Semester (1 atau 2)** dan **Kelas / Rombel** yang dibuka di **Analisis Nilai** atau **Rapor PDF** sama persis dengan yang dipilih saat mengisi di **Input Nilai**.',
        uiLocation: 'Filter Semester & Rombel di bagian atas halaman',
      },
      {
        id: 'fix-save-sync',
        title: 'Jalankan Sinkronkan Cloud',
        instruction:
          'Jika jaringan sempat tidak stabil, klik tombol **Sinkronkan Cloud** di kanan atas layar (di bawah menu utama) setelah memastikan penyimpanan selesai.',
        uiLocation: 'Kanan atas layar -> Sinkronkan Cloud',
      },
    ],
    verificationPrompt: 'Apakah setelah langkah di atas nilai Bapak/Ibu sekarang sudah tersimpan dengan aman dan muncul kembali saat dicek?',
    escalationChecklist: [
      'Catat mata pelajaran, rombel, dan semester yang bermasalah.',
      'Pastikan indikator notice sinkronisasi di bagian atas tidak bertuliskan gagal/tertunda.',
      'Unduh cadangan sementara via tombol Unduh XLSX di Input Nilai bila sudah muncul di tabel.',
    ],
    keywords: ['tidak tersimpan', 'nilai hilang', 'belum tersimpan', 'gagal simpan', 'lupa simpan', 'tidak masuk rapor'],
  },
  {
    id: 'ts-tabel-nilai-kosong',
    version: 1,
    title: 'Tabel Input Nilai Kosong / Siswa atau Mapel Tidak Muncul',
    category: 'troubleshooting',
    allowedRoles: ['teacher', 'admin', 'guest'],
    targetTab: 'gradebook',
    symptoms: [
      'Pesan "Belum ada mata pelajaran tanggung jawab untuk akun Anda" tampil di **Input Nilai**.',
      'Tombol kelas/rombel berwarna abu-abu dan tidak bisa diklik.',
      'Siswa kosong pada kelas yang dipilih.',
    ],
    causes: [
      'Akun guru belum memiliki mata pelajaran yang ditugaskan Admin melalui **Kelola Guru** dan belum membuat mapel sendiri di **Atur Mapel**.',
      'Belum ada data siswa pada kelas tersebut di menu **Siswa**.',
      'Mata pelajaran yang dipilih belum mencentang rombel tersebut pada bagian **Kelas / Rombel yang Diajar** di **Atur Mapel**.',
    ],
    diagnosticQuestions: [
      {
        id: 'q-empty-1',
        prompt: 'Pesan atau kondisi apa yang terlihat di halaman **Input Nilai** saat ini?',
        options: [
          {
            id: 'opt-no-subject',
            label: 'Muncul pesan akun saya belum memiliki mata pelajaran tanggung jawab',
            causeSummary: 'Admin belum menugaskan mapel ke akun Anda, atau Anda belum membuat mapel sendiri.',
            fixStepIds: ['fix-emp-assign-or-create', 'fix-emp-sync'],
          },
          {
            id: 'opt-no-student',
            label: 'Mapel ada, tetapi daftar siswa di kelas/rombel ini kosong atau tombol kelas abu-abu',
            causeSummary: 'Siswa di kelas tersebut belum diinput/diimpor Admin atau mapel belum dicentang ke rombel ini.',
            fixStepIds: ['fix-emp-check-rombel', 'fix-emp-check-students'],
          },
        ],
      },
    ],
    fixSteps: [
      {
        id: 'fix-emp-assign-or-create',
        title: 'Buat Mapel Mandiri atau Minta Penugasan Admin',
        instruction:
          'Jika Bapak/Ibu guru ingin mengajar mapel sendiri: klik **Buat / Atur Mapel Saya** (atau buka **Atur Mapel** -> **Tambah Mapel**), centang rombel kelasnya, lalu klik **Simpan & Sinkronkan ke Input Nilai**. Atau minta **Admin Sekolah** mencentang mapel Anda di **Kelola Guru**.',
        uiLocation: 'Menu Atur Mapel / Tombol Buat / Atur Mapel Saya',
        targetTab: 'subjects',
        actionLabel: 'Buka Atur Mapel',
      },
      {
        id: 'fix-emp-check-rombel',
        title: 'Periksa Kelas / Rombel yang Diajar pada Mapel',
        instruction:
          'Buka **Atur Mapel**, pilih mapel tersebut di kolom kiri, lalu periksa Bagian 2 (**Kelas / Rombel yang Diajar**). Pastikan rombel tujuan sudah tercentang, lalu klik **Simpan & Sinkronkan ke Input Nilai** -> **Ya, Simpan Mapel**.',
        uiLocation: 'Menu Atur Mapel -> Bagian 2 Kelas / Rombel yang Diajar',
        targetTab: 'subjects',
        actionLabel: 'Buka Atur Mapel',
      },
      {
        id: 'fix-emp-check-students',
        title: 'Pastikan Data Siswa Sudah Dimasukkan oleh Admin',
        instruction:
          'Halaman **Siswa** hanya dapat diakses oleh **Admin Sekolah**. Jika login sebagai **Admin**, buka menu **Siswa** untuk memeriksa atau mengimpor daftar siswa. Jika login sebagai **Guru**, hubungi **Admin Sekolah** agar data siswa kelas tersebut ditambahkan/diimpor terlebih dahulu, lalu tekan **Sinkronkan Cloud**.',
        uiLocation: 'Menu Siswa (Khusus Admin) / Tombol Sinkronkan Cloud',
        targetTab: 'students',
        actionLabel: 'Buka Menu Siswa',
      },
      {
        id: 'fix-emp-sync',
        title: 'Klik Sinkronkan Cloud',
        instruction:
          'Setelah Admin menugaskan mapel atau mengimpor siswa, klik tombol **Sinkronkan Cloud** di pojok kanan atas layar.',
        uiLocation: 'Kanan atas layar -> Sinkronkan Cloud',
      },
    ],
    verificationPrompt: 'Apakah daftar kelas, mata pelajaran, dan nama siswa di Input Nilai sudah tampil sekarang?',
    escalationChecklist: [
      'Pastikan Admin sudah menekan tombol Simpan Tanggung Jawab di Kelola Guru.',
      'Pastikan rombel siswa (misal 4A) sama dengan rombel yang dicentang pada mapel.',
    ],
    keywords: ['tabel kosong', 'nilai kosong', 'siswa tidak muncul', 'mapel tidak muncul', 'belum ada mapel', 'tombol abu-abu', 'tidak bisa diklik'],
  },
  {
    id: 'ts-nilai-akhir-tidak-sesuai',
    version: 1,
    title: 'Nilai Akhir Rapor atau Predikat Tidak Sesuai Perkiraan',
    category: 'troubleshooting',
    allowedRoles: ['teacher', 'admin', 'guest'],
    targetTab: 'gradebook',
    symptoms: [
      'Angka pada kolom **Akhir** berbeda dari rata-rata biasa yang dihitung manual.',
      'Predikat A/B/C/D atau keterangan tuntas/remedial tidak sesuai ekspektasi.',
    ],
    causes: [
      'Nilai Akhir Rapor menggunakan **6 Bobot Penilaian** (Kehadiran, Keaktifan, Sikap, Formatif/TP, Sumatif/SLM, dan SAS) yang diatur di **Pengaturan**, bukan rata-rata polos.',
      'Adanya jumlah **S, I, atau A** yang memotong poin Kehadiran sesuai **Rumus Absensi** (`100 - Total Potongan`).',
      'Sebagian komponen penilaian masih kosong sehingga kontribusi bobotnya belum lengkap.',
      'Batas **KKM** di **Pengaturan** berbeda dari angka perkiraan.',
    ],
    diagnosticQuestions: [
      {
        id: 'q-calc-1',
        prompt: 'Bagian mana dari perhitungan nilai yang terasa tidak sesuai?',
        options: [
          {
            id: 'opt-calc-bobot',
            label: 'Skor Nilai Akhir berbeda dari rata-rata tugas/ulangan biasa',
            causeSummary: 'Perhitungan memakai komposisi 6 bobot + rumus kehadiran yang aktif di sekolah.',
            fixStepIds: ['fix-calc-cek-bobot', 'fix-calc-cek-komponen'],
          },
          {
            id: 'opt-calc-pred',
            label: 'Status Tuntas / Predikat (A/B/C/D) tidak sesuai batas sekolah',
            causeSummary: 'Predikat dan ketuntasan mengikuti nilai KKM serta rentang Kurikulum Merdeka di Pengaturan.',
            fixStepIds: ['fix-calc-cek-bobot'],
          },
        ],
      },
    ],
    fixSteps: [
      {
        id: 'fix-calc-cek-komponen',
        title: 'Periksa Kelengkapan 6 Komponen & Absensi di Input Nilai',
        instruction:
          'Di halaman **Input Nilai**, lihat baris kartu ringkasan **Komposisi Bobot Nilai Akhir Rapor** di atas tabel, lalu cek kolom **S/I/A** (jika ada Alfa/Ijin/Sakit, nilai Kehadiran turun sesuai poin potongan), **Keaktifan**, **Sikap**, **Rata-F**, **Rata-S**, dan **SAS**.',
        uiLocation: 'Menu Input Nilai -> Kartu Komposisi Bobot & Tabel Kolom Komponen',
        targetTab: 'gradebook',
        actionLabel: 'Buka Input Nilai',
      },
      {
        id: 'fix-calc-cek-bobot',
        title: 'Periksa Pengaturan Bobot & KKM (Khusus Admin)',
        instruction:
          'Menu **Pengaturan** hanya dapat diakses oleh **Admin Sekolah**. Jika Bapak/Ibu login sebagai **Admin**, buka **Pengaturan** -> cek **Rumus Absensi & Kehadiran** dan **Bobot Nilai Akhir Rapor** (Total Bobot **100%** dan **KKM**) lalu **Simpan Pengaturan**. Jika sebagai **Guru**, konfirmasikan batas KKM dan bobot sekolah kepada Admin Sekolah.',
        uiLocation: 'Menu Pengaturan -> Kolom Kiri (Khusus Admin)',
        targetTab: 'settings',
        actionLabel: 'Buka Pengaturan',
      },
    ],
    verificationPrompt: 'Apakah setelah memeriksa bobot, KKM, dan komponen absensi/nilai, perhitungannya sudah sesuai dan dapat dipahami?',
    escalationChecklist: [
      'Catat nilai S/I/A, Keaktifan, Sikap, TP, SLM, SAS siswa contoh serta persentase bobot di Pengaturan.',
    ],
    keywords: ['nilai akhir tidak sesuai', 'salah hitung', 'rumus nilai', 'bobot', 'kkm', 'predikat salah'],
  },
  {
    id: 'ts-impor-siswa-gagal',
    version: 1,
    title: 'Impor Data Siswa (Excel .XLSX / CSV) Gagal atau Menu Siswa Tidak Muncul',
    category: 'troubleshooting',
    allowedRoles: ['admin', 'guest'],
    targetTab: 'students',
    symptoms: [
      'Menu **Siswa** atau form impor Excel/CSV tidak muncul di layar.',
      'Muncul pesan error saat mengunggah file Excel, atau banyak baris dilewati.',
      'File CSV ditolak atau tombol impor nonaktif.',
    ],
    causes: [
      'Pengguna masuk menggunakan akun **Guru** (bukan **Admin Sekolah**), sehingga halaman **Siswa** dikunci khusus untuk Admin.',
      'Format kolom header file Excel tidak memiliki kolom wajib (`Nama Siswa` dan `rombel kelas`).',
      'Mengunggah file non-Excel, file rusak, atau pada CSV belum memilih rombel kelas di tabel.',
    ],
    diagnosticQuestions: [
      {
        id: 'q-imp-1',
        prompt: 'Kendala mana yang Bapak/Ibu lihat terkait data siswa?',
        options: [
          {
            id: 'opt-imp-hidden',
            label: 'Menu Siswa dan tombol impor tidak ada di layar saya',
            causeSummary: 'Anda login sebagai Guru; halaman Siswa hanya dapat diakses oleh akun Admin Sekolah.',
            fixStepIds: ['fix-imp-role'],
          },
          {
            id: 'opt-imp-format',
            label: 'Menu Siswa terbuka, tetapi file ditolak atau banyak baris dilewati tanpa rombel',
            causeSummary: 'Struktur kolom file Excel atau CSV tidak sesuai template aplikasi.',
            fixStepIds: ['fix-imp-template', 'fix-imp-apply'],
          },
        ],
      },
    ],
    fixSteps: [
      {
        id: 'fix-imp-role',
        title: 'Pastikan Masuk Menggunakan Akun Admin Sekolah',
        instruction:
          'Halaman **Siswa** (tambah, edit, hapus, dan impor siswa) hanya dapat diakses oleh akun **Admin Sekolah**. Jika Bapak/Ibu adalah Guru dan membutuhkan perbaikan daftar siswa, silakan hubungi **Admin Sekolah**. Untuk mengunduh rekap nilai semua siswa ke Excel, Guru dapat menggunakan tombol **Rekap Excel** di menu **Rapor PDF**.',
        uiLocation: 'Akses Khusus Admin Sekolah / Menu Rapor PDF -> Rekap Excel',
        targetTab: 'students',
        actionLabel: 'Buka Menu Siswa',
      },
      {
        id: 'fix-imp-template',
        title: 'Gunakan Template XLSX Resmi & Isi Kolom Rombel Kelas',
        instruction:
          'Klik tombol **Template XLSX** di kartu **Impor Seluruh Data Siswa (Excel .XLSX)**, salin data siswa ke template tersebut dengan menjaga header kolom (`no`, `NIK`, `Nama Siswa`, `JK`, `rombel kelas`), dan pastikan setiap baris memiliki kode rombel (misal `1A`, `2A`, `3B`).',
        uiLocation: 'Menu Siswa -> Kolom Kanan -> Template XLSX',
        targetTab: 'students',
        actionLabel: 'Buka Menu Siswa',
      },
      {
        id: 'fix-imp-apply',
        title: 'Pilih Mode Impor & Tekan "Terapkan Impor"',
        instruction:
          'Unggah ulang lewat **Pilih File XLSX**, cek **Pratinjau**, pilih **Gabung** atau **Ganti seluruh data siswa**, lalu wajib menekan **Terapkan Impor (... Siswa)** -> **Ya, Terapkan Impor**.',
        uiLocation: 'Menu Siswa -> Kotak Pratinjau Impor XLSX',
        targetTab: 'students',
      },
    ],
    verificationPrompt: 'Apakah data siswa sekarang sudah berhasil diimpor dan tampil di tabel Daftar Murid per Rombel?',
    escalationChecklist: [
      'Pastikan ekstensi file adalah .xlsx atau .xls (bukan .pdf atau .docx).',
      'Cek apakah kolom rombel kelas terisi pada seluruh baris siswa.',
    ],
    keywords: ['impor gagal', 'import gagal', 'excel gagal', 'xlsx gagal', 'csv gagal', 'tidak bisa impor siswa', 'tombol impor tidak muncul'],
  },
  {
    id: 'ts-pengaturan-gagal-simpan',
    version: 1,
    title: 'Menu Pengaturan Tidak Muncul atau Gagal Disimpan (Khusus Admin)',
    category: 'troubleshooting',
    allowedRoles: ['admin', 'guest'],
    targetTab: 'settings',
    symptoms: [
      'Menu **Pengaturan** tidak tersedia di bilah navigasi akun saya.',
      'Muncul pesan error merah saat menekan **Simpan Pengaturan**.',
    ],
    causes: [
      'Login sebagai **Guru** (halaman **Pengaturan** hanya dapat diakses dan diubah oleh akun **Admin Sekolah**).',
      '**Total Bobot** dari 6 komponen penilaian belum berjumlah tepat **100%**.',
      'Jumlah **Hari Efektif** di luar `1–365` atau nilai potongan absensi / KKM di luar batas wajar.',
    ],
    diagnosticQuestions: [
      {
        id: 'q-set-1',
        prompt: 'Kendala apa yang Bapak/Ibu alami terkait **Pengaturan**?',
        options: [
          {
            id: 'opt-set-locked',
            label: 'Menu Pengaturan tidak ada / tidak bisa dibuka di akun saya',
            causeSummary: 'Halaman Pengaturan hanya tersedia untuk akun Admin Sekolah.',
            fixStepIds: ['fix-set-role'],
          },
          {
            id: 'opt-set-100',
            label: 'Saya Admin, tapi muncul error bobot atau tidak mau disimpan',
            causeSummary: 'Total 6 bobot nilai tidak tepat 100% atau ada angka di luar rentang.',
            fixStepIds: ['fix-set-bobot', 'fix-set-save'],
          },
        ],
      },
    ],
    fixSteps: [
      {
        id: 'fix-set-role',
        title: 'Konfirmasi Akses Admin Sekolah',
        instruction:
          'Halaman **Pengaturan** hanya dapat diakses oleh akun **Admin Sekolah**. Silakan hubungi Admin Sekolah jika diperlukan perubahan Tahun Ajaran, Kepala Sekolah, Wali Kelas, Bobot Nilai, atau KKM.',
        uiLocation: 'Hak Akses Khusus Admin Sekolah',
        targetTab: 'settings',
        actionLabel: 'Buka Pengaturan',
      },
      {
        id: 'fix-set-bobot',
        title: 'Pastikan Indikator Total Bobot Tepat 100%',
        instruction:
          'Jumlahkan 6 angka di tabel **Bobot Nilai Akhir Rapor** (`Kehadiran + Keaktifan + Sikap + Asesmen Formatif + Asesmen Sumatif + Sumatif Akhir Semester`) hingga indikator di kanan atas tabel berubah hijau bertuliskan **Total Bobot: 100%**. Pastikan juga **Hari Efektif** berada pada angka `1–365`.',
        uiLocation: 'Menu Pengaturan -> Kolom Kiri -> Bobot Nilai Akhir Rapor',
        targetTab: 'settings',
        actionLabel: 'Buka Pengaturan',
      },
      {
        id: 'fix-set-save',
        title: 'Simpan & Konfirmasi Pengaturan',
        instruction:
          'Klik tombol hijau **Simpan Pengaturan** di baris bawah halaman, lalu klik **Ya, Simpan Pengaturan**.',
        uiLocation: 'Menu Pengaturan -> Bagian Bawah -> Simpan Pengaturan',
        targetTab: 'settings',
      },
    ],
    verificationPrompt: 'Apakah pengaturan sekolah sudah berhasil tersimpan sekarang?',
    escalationChecklist: [
      'Pastikan indikator Total Bobot = 100% sebelum menekan Simpan Pengaturan.',
    ],
    keywords: ['pengaturan terkunci', 'gagal simpan pengaturan', 'bobot tidak 100', 'tidak bisa ubah tahun ajaran'],
  },
  {
    id: 'ts-rapor-catatan-pdf-kendala',
    version: 1,
    title: 'Kendala Catatan Wali Kelas, Ekskul, atau Tanda Tangan Rapor PDF',
    category: 'troubleshooting',
    allowedRoles: ['teacher', 'admin', 'guest'],
    targetTab: 'rapor',
    symptoms: [
      'Muncul peringatan error saat menekan **Simpan Catatan Rapor**.',
      'Nama **Kepala Sekolah** atau **Wali Kelas** masih kosong / titik-titik di hasil Rapor PDF.',
    ],
    causes: [
      'Pada bagian **Ekstrakurikuler**, nama kegiatan diisi tanpa memilih **Predikat** (atau predikat dipilih tanpa nama kegiatan).',
      'Panjang teks **Catatan Wali Kelas** melebihi batas 600 karakter.',
      'Admin belum mengisi **Nama Kepala Sekolah** atau memilih rombel pada dropdown **Wali Kelas** di **Rapor PDF -> Tanda Tangan Rapor**.',
    ],
    diagnosticQuestions: [
      {
        id: 'q-rap-1',
        prompt: 'Kendala mana yang terjadi di menu **Rapor PDF**?',
        options: [
          {
            id: 'opt-rap-save',
            label: 'Simpan Catatan Rapor gagal / muncul pesan merah',
            causeSummary: 'Baris ekstrakurikuler tidak berpasangan lengkap atau catatan melewati 600 karakter.',
            fixStepIds: ['fix-rap-ekskul', 'fix-rap-save'],
          },
          {
            id: 'opt-rap-sign',
            label: 'Nama Kepala Sekolah, NIP, atau Wali Kelas di lembar rapor kosong',
            causeSummary: 'Metadata tanda tangan untuk rombel tersebut belum diisi di Rapor PDF.',
            fixStepIds: ['fix-rap-ttd'],
          },
        ],
      },
    ],
    fixSteps: [
      {
        id: 'fix-rap-ekskul',
        title: 'Lengkapi Pasangan Nama Kegiatan & Predikat Ekskul',
        instruction:
          'Periksa setiap baris di bagian **Ekstrakurikuler**: jika ada nama kegiatan, pastikan **Predikat** sudah dipilih (atau hapus baris yang tidak terpakai). Pastikan pula panjang **Catatan Wali Kelas** maksimal 600 karakter.',
        uiLocation: 'Menu Rapor PDF -> Kartu Ekstrakurikuler & Catatan Wali Kelas',
        targetTab: 'rapor',
        actionLabel: 'Buka Rapor PDF',
      },
      {
        id: 'fix-rap-save',
        title: 'Simpan Catatan Rapor dengan Konfirmasi',
        instruction:
          'Klik tombol **Simpan Catatan Rapor**, lalu pilih **Ya, Simpan Catatan** pada dialog konfirmasi.',
        uiLocation: 'Kartu Ekstrakurikuler & Catatan Wali Kelas -> Simpan Catatan Rapor',
        targetTab: 'rapor',
      },
      {
        id: 'fix-rap-ttd',
        title: 'Lengkapi Nama Kepala Sekolah & Wali Kelas di Rapor PDF (Admin)',
        instruction:
          'Perubahan **Tanda Tangan Rapor** hanya dapat dilakukan oleh **Admin Sekolah**. Minta **Admin Sekolah** membuka menu **Rapor PDF** -> kartu **Tanda Tangan Rapor** untuk mengisi **Nama Kepala Sekolah**, **NIP Kepala Sekolah**, **Tanggal Rapor**, dan nama **Wali Kelas** per rombel -> lalu klik **Simpan Tanda Tangan**.',
        uiLocation: 'Menu Rapor PDF -> Tanda Tangan Rapor (Khusus Admin)',
        targetTab: 'rapor',
        actionLabel: 'Buka Rapor PDF',
      },
    ],
    verificationPrompt: 'Apakah catatan rapor dan tanda tangan di pratinjau/PDF rapor sekarang sudah lengkap dan benar?',
    escalationChecklist: [
      'Pastikan memilih rombel yang tepat pada dropdown Wali Kelas di menu Rapor PDF.',
    ],
    keywords: ['catatan wali kelas gagal', 'ekskul error', 'tanda tangan kosong', 'nama wali kelas kosong', 'kepala sekolah kosong', 'pdf gagal'],
  },
  {
    id: 'ts-guru-belum-muncul',
    version: 1,
    title: 'Akun Guru Belum Muncul di Kelola Guru atau Mapel Belum Masuk ke Guru',
    category: 'troubleshooting',
    allowedRoles: ['admin', 'teacher'],
    targetTab: 'teachers',
    symptoms: [
      'Admin mencari nama guru di **Kelola Guru** tetapi belum tampil.',
      'Admin sudah menyimpan penugasan, namun di layar guru mapelnya belum muncul.',
    ],
    causes: [
      'Guru tersebut belum login dan menyelesaikan **Verifikasi Email** di aplikasi sehingga belum terdaftar otomatis sebagai anggota sekolah.',
      'Daftar guru di layar Admin belum dimuat ulang.',
      'Guru belum menekan **Sinkronkan Cloud** atau mapel belum memiliki kelas yang sesuai.',
    ],
    diagnosticQuestions: [
      {
        id: 'q-tch-1',
        prompt: 'Kondisi mana yang sedang Bapak/Ibu hadapi?',
        options: [
          {
            id: 'opt-tch-missing',
            label: 'Nama guru sama sekali belum ada di daftar Kelola Guru',
            causeSummary: 'Guru belum pernah masuk + verifikasi email atau daftar perlu dimuat ulang.',
            fixStepIds: ['fix-tch-login', 'fix-tch-refresh'],
          },
          {
            id: 'opt-tch-nosync',
            label: 'Sudah ditugaskan di Kelola Guru, tetapi mapel belum terlihat di akun guru',
            causeSummary: 'Admin lupa klik Simpan Tanggung Jawab atau guru belum menekan Sinkronkan Cloud.',
            fixStepIds: ['fix-tch-save', 'fix-tch-sync'],
          },
        ],
      },
    ],
    fixSteps: [
      {
        id: 'fix-tch-login',
        title: 'Pastikan Guru Sudah Masuk & Memverifikasi Email',
        instruction:
          'Minta guru bersangkutan membuka aplikasi, masuk menggunakan **Lanjutkan dengan Google** atau **Email** yang sudah diverifikasi (**Saya Sudah Verifikasi**) hingga masuk ke ruang kerja minimal satu kali.',
        uiLocation: 'Halaman Login / Verifikasi Email pada perangkat guru',
      },
      {
        id: 'fix-tch-refresh',
        title: 'Klik "Muat Ulang Guru" di Kelola Guru',
        instruction:
          'Pada akun Admin, buka **Kelola Guru** lalu klik tombol **Muat Ulang Guru** di kanan atas header.',
        uiLocation: 'Menu Kelola Guru -> Muat Ulang Guru',
        targetTab: 'teachers',
        actionLabel: 'Buka Kelola Guru',
      },
      {
        id: 'fix-tch-save',
        title: 'Pastikan Klik "Simpan Tanggung Jawab"',
        instruction:
          'Setelah mencentang mapel guru, klik **Simpan Tanggung Jawab** -> **Ya, Simpan Tanggung Jawab** di panel kanan.',
        uiLocation: 'Menu Kelola Guru -> Simpan Tanggung Jawab',
        targetTab: 'teachers',
      },
      {
        id: 'fix-tch-sync',
        title: 'Minta Guru Menekan "Sinkronkan Cloud"',
        instruction:
          'Pada perangkat guru, klik tombol **Sinkronkan Cloud** di kanan atas layar agar penugasan terbaru langsung ditarik.',
        uiLocation: 'Kanan atas layar -> Sinkronkan Cloud',
      },
    ],
    verificationPrompt: 'Apakah akun guru sudah muncul di Kelola Guru dan mapel tanggung jawabnya sudah aktif?',
    escalationChecklist: [
      'Cocokkan email akun yang dipakai guru saat login dengan akun sekolah yang aktif.',
    ],
    keywords: ['guru belum muncul', 'akun guru tidak ada', 'penugasan guru tidak masuk', 'kelola guru kosong'],
  },
  {
    id: 'ts-gagal-verifikasi-login',
    version: 1,
    title: 'Email Verifikasi Tidak Masuk atau Kendala Masuk / Lupa Sandi',
    category: 'troubleshooting',
    allowedRoles: ['guest', 'teacher', 'admin'],
    symptoms: [
      'Tertahan di layar **Verifikasi Email Anda** karena tautan belum diterima.',
      'Gagal masuk karena lupa kata sandi atau muncul pesan email/sandi salah.',
    ],
    causes: [
      'Email verifikasi masuk ke folder **Spam** atau **Promosi**.',
      'Salah ketik alamat email saat mendaftar atau belum menekan **Kirim Ulang Email Verifikasi**.',
      'Kata sandi lupa sehingga perlu **Lupa kata sandi?** atau masuk memakai Google.',
    ],
    diagnosticQuestions: [
      {
        id: 'q-auth-1',
        prompt: 'Masalah login apa yang sedang dialami?',
        options: [
          {
            id: 'opt-auth-verif',
            label: 'Email verifikasi belum masuk ke kotak masuk',
            causeSummary: 'Tautan mungkin di folder Spam atau perlu dikirim ulang.',
            fixStepIds: ['fix-auth-spam', 'fix-auth-google'],
          },
          {
            id: 'opt-auth-forgot',
            label: 'Lupa kata sandi atau gagal login dengan email',
            causeSummary: 'Perlu reset kata sandi via tombol Lupa kata sandi? atau beralih ke Google.',
            fixStepIds: ['fix-auth-reset', 'fix-auth-google'],
          },
        ],
      },
    ],
    fixSteps: [
      {
        id: 'fix-auth-spam',
        title: 'Cek Folder Spam & Kirim Ulang Verifikasi',
        instruction:
          'Periksa folder **Spam**, **Junk**, atau **Promosi** di email Bapak/Ibu. Jika masih belum ada, klik **Kirim Ulang Email Verifikasi** di layar verifikasi, buka tautannya, lalu klik **Saya Sudah Verifikasi**.',
        uiLocation: 'Halaman Verifikasi Email -> Kirim Ulang Email Verifikasi / Saya Sudah Verifikasi',
      },
      {
        id: 'fix-auth-reset',
        title: 'Gunakan Fitur "Lupa kata sandi?"',
        instruction:
          'Pada kartu **Masuk dengan Email**, klik tulisan **Lupa kata sandi?** tepat di kanan atas tombol Masuk, isi alamat email terdaftar, lalu klik **Kirim Tautan Reset**.',
        uiLocation: 'Halaman Login -> Lupa kata sandi?',
      },
      {
        id: 'fix-auth-google',
        title: 'Alternatif Cepat: Masuk dengan Akun Google',
        instruction:
          'Jika email verifikasi sulit diterima oleh penyedia email tertentu, klik **Keluar dan ganti akun lain** (bila sedang di halaman verifikasi) lalu masuk menggunakan tombol **Lanjutkan dengan Google** karena akun Google sudah otomatis terverifikasi.',
        uiLocation: 'Halaman Login -> Lanjutkan dengan Google',
      },
    ],
    verificationPrompt: 'Apakah Bapak/Ibu sekarang sudah berhasil melewati login/verifikasi dan masuk ke ruang kerja?',
    escalationChecklist: [
      'Pastikan penulisan alamat email sudah benar tanpa spasi.',
      'Coba login memakai akun Google bila email sekolah memblokir email otomatis.',
    ],
    keywords: ['verifikasi email tidak masuk', 'lupa kata sandi', 'gagal login', 'tidak bisa masuk', 'reset password'],
  },
];

export function getTroubleshootingById(id: string): TroubleshootingDefinition | undefined {
  return TROUBLESHOOTING_CATALOG.find((t) => t.id === id);
}

export function getTroubleshootingForRole(role: AssistantRole): TroubleshootingDefinition[] {
  return TROUBLESHOOTING_CATALOG.filter((t) => t.allowedRoles.includes(role));
}
