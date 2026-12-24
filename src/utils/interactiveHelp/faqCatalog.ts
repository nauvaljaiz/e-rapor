import type { AssistantContext } from '../assistantKnowledge';
import type { FaqEntry } from './types';

export const FAQ_CATALOG: FaqEntry[] = [
  {
    id: 'faq-login-google',
    title: 'Cara masuk dengan akun Google atau Email',
    category: 'akun_pengaturan',
    allowedRoles: ['guest', 'teacher', 'admin'],
    questionVariants: [
      'Bagaimana cara masuk ke aplikasi ini menggunakan akun Google?',
      'Saya guru baru dan belum punya akun. Bagaimana cara mendaftar dengan email?',
      'Cara masuk dan daftar akun guru baru',
    ],
    keywords: ['login', 'masuk google', 'daftar akun', 'register', 'akun baru'],
    shortAnswer:
      'Bapak/Ibu dapat masuk langsung memakai tombol putih **Lanjutkan dengan Google** pada halaman masuk, atau mendaftar lewat tautan **Daftar sekarang** menggunakan email aktif lalu melakukan verifikasi email.',
    steps: [
      'Untuk masuk cepat: klik **Lanjutkan dengan Google** di bagian bawah kartu login.',
      'Untuk daftar dengan email: klik **Daftar sekarang**, isi **Nama Lengkap & Gelar**, **Email**, dan **Kata sandi** (minimal 6 karakter), lalu klik **Daftar Akun**.',
      'Jika muncul layar **Verifikasi Email Anda**, klik tautan verifikasi pada kotak masuk/Spam email lalu klik **Saya Sudah Verifikasi**.',
    ],
    followUpQuestions: [
      'Email verifikasi tidak masuk ke kotak masuk saya',
      'Lupa kata sandi akun harus klik apa?',
    ],
    relatedGuideId: 'guide-guest-login-verifikasi',
    relatedTroubleshootingId: 'ts-gagal-verifikasi-login',
  },
  {
    id: 'faq-login-forgot',
    title: 'Lupa kata sandi akun',
    category: 'akun_pengaturan',
    allowedRoles: ['guest', 'teacher', 'admin'],
    questionVariants: [
      'Saya lupa kata sandi akun saya. Di mana tombol untuk mengatur ulang kata sandi?',
      'Lupa password login',
    ],
    keywords: ['lupa kata sandi', 'lupa password', 'reset sandi', 'reset password'],
    shortAnswer:
      'Pada kartu **Masuk dengan Email**, klik tulisan **Lupa kata sandi?** tepat di kanan atas tombol hitam **Masuk**, masukkan alamat email terdaftar, lalu klik **Kirim Tautan Reset**.',
    steps: [
      'Buka halaman **Masuk dengan Email**.',
      'Klik **Lupa kata sandi?** di atas kanan tombol **Masuk**.',
      'Ketik **Email** terdaftar lalu klik **Kirim Tautan Reset** dan cek kotak masuk/Spam.',
    ],
    relatedGuideId: 'guide-guest-login-verifikasi',
    relatedTroubleshootingId: 'ts-gagal-verifikasi-login',
  },
  {
    id: 'faq-verify-email',
    title: 'Menyelesaikan verifikasi email & email tidak masuk',
    category: 'akun_pengaturan',
    allowedRoles: ['guest', 'teacher', 'admin'],
    questionVariants: [
      'Saya sudah mendaftar tapi muncul halaman verifikasi email. Apa yang harus saya lakukan sekarang?',
      'Email verifikasi belum masuk ke kotak masuk saya. Bagaimana cara kirim ulang atau memeriksanya?',
      'Bagaimana kalau saya ingin keluar dulu dan masuk memakai akun Google saja?',
    ],
    keywords: ['verifikasi email', 'email verifikasi', 'kirim ulang', 'belum verifikasi'],
    shortAnswer:
      'Buka kotak masuk email atau folder **Spam**, klik tautan verifikasi dari sistem, lalu kembali ke aplikasi dan tekan **Saya Sudah Verifikasi**. Jika belum masuk, klik **Kirim Ulang Email Verifikasi** atau gunakan **Keluar dan ganti akun lain** untuk masuk memakai Google.',
    relatedGuideId: 'guide-guest-login-verifikasi',
    relatedTroubleshootingId: 'ts-gagal-verifikasi-login',
  },
  {
    id: 'faq-navigasi-menu',
    title: 'Fungsi dan letak menu navigasi utama',
    category: 'penggunaan',
    allowedRoles: ['guest', 'teacher', 'admin'],
    questionVariants: [
      'Apa saja fungsi setiap menu di aplikasi ini dan letaknya di mana saja?',
      'Di mana letak menu di layar HP atau tablet?',
      'Bagaimana cara memulai aplikasi e-Rapor dari awal?',
    ],
    keywords: ['menu atas', 'navigasi', 'fungsi menu', 'letak menu', 'garis tiga', 'mulai dari awal'],
    shortAnswer:
      'Pada layar lebar, menu terletak di bilah atas layar (**Input Nilai**, **Analisis Nilai**, **Atur Mapel**, **Rapor PDF**, dan khusus Admin ditambah **Siswa**, **Pengaturan**, **Kelola Guru**, dan **Panel Admin**). Pada HP/tablet, buka tombol garis tiga (**☰**) di pojok kanan atas.',
    steps: [
      '**Input Nilai**: mengisi absensi S/I/A, Keaktifan, Sikap, TP/KKTP, SLM, dan SAS per kelas.',
      '**Analisis Nilai**: memantau ketuntasan KKM, siswa remedial, dan TP terlemah.',
      '**Atur Mapel**: menambah mapel, memilih rombel, dan mengatur jumlah TP, KKTP, serta SLM.',
      '**Rapor PDF**: mengisi Ekstrakurikuler, Catatan Wali Kelas, Tanda Tangan Rapor (khusus Admin), unduh **Rekap Excel**, serta cetak **Rapor PDF**.',
      '**Siswa** (khusus Admin): mengelola daftar murid, tambah/edit/hapus siswa, dan impor Excel/CSV.',
      '**Pengaturan** (khusus Admin): identitas sekolah, rumus absensi, bobot nilai, dan pemeliharaan data.',
    ],
    suggestedActions: [
      { label: 'Buka Input Nilai', targetTab: 'gradebook' },
      { label: 'Buka Atur Mapel', targetTab: 'subjects' },
    ],
  },
  {
    id: 'faq-input-nilai',
    title: 'Cara mengisi dan menyimpan nilai di Input Nilai',
    category: 'penilaian',
    allowedRoles: ['teacher', 'admin', 'guest'],
    tabHint: 'gradebook',
    questionVariants: [
      'Bagaimana langkah mengisi nilai siswa di halaman Input Nilai ini sampai tersimpan aman?',
      'Bagaimana cara memastikan nilai yang sudah saya ketik benar-benar tersimpan dan tidak hilang?',
      'Bagaimana cara menginput nilai?',
    ],
    keywords: ['input nilai', 'isi nilai', 'menginput nilai', 'simpan nilai', 'menyimpan nilai'],
    shortAnswer:
      'Pilih tingkat kelas, rombel, mata pelajaran, dan semester di bagian atas **Input Nilai**, ketik skor pada kolom putih (0–100), lalu **wajib klik tombol hijau `Simpan Nilai`** di kanan atas tabel dan konfirmasi **Ya, Simpan Nilai**.',
    steps: [
      'Buka **Input Nilai** lalu pilih tingkat **Kelas**, **Rombel**, **Mata Pelajaran**, dan **Semester**.',
      'Isi kolom putih: **S/I/A** (0–365), **Keaktifan & Sikap**, **TP/KKTP**, **SLM**, dan **SAS** (0–100).',
      'Klik tombol hijau **Simpan Nilai** di kanan atas tabel dan pilih **Ya, Simpan Nilai**.',
    ],
    suggestedActions: [{ label: 'Buka Input Nilai', targetTab: 'gradebook' }],
    followUpQuestions: [
      'Kenapa tabel nilai saya kosong atau tombol kelas abu-abu?',
      'Apa arti TP, KKTP, SLM, SAS, dan rumus Nilai Akhir?',
    ],
    relatedGuideId: 'guide-guru-input-nilai',
    relatedTroubleshootingId: 'ts-nilai-tidak-tersimpan',
  },
  {
    id: 'faq-arti-komponen-rumus',
    title: 'Arti S/I/A, TP, KKTP, SLM, SAS, dan cara hitung Nilai Akhir',
    category: 'penilaian',
    allowedRoles: ['teacher', 'admin', 'guest'],
    tabHint: 'gradebook',
    questionVariants: [
      'Apa arti S, I, A, Keaktifan, Sikap, TP, KKTP, SLM, dan SAS, serta bagaimana Nilai Akhir dihitung?',
      'Bagaimana rumus nilai akhir rapor?',
    ],
    keywords: ['arti tp', 'kktp', 'slm', 'sas', 'rata-f', 'rata-s', 'rumus nilai', 'cara hitung'],
    shortAnswer:
      'Nilai Akhir Rapor (0–100) dihitung otomatis dari 6 komponen berbobot (**Kehadiran**, **Keaktifan**, **Sikap**, **Asesmen Formatif / TP**, **Asesmen Sumatif / SLM**, dan **SAS**) sesuai persentase bobot & KKM di menu **Pengaturan**.',
    steps: [
      '**S, I, A**: jumlah hari Sakit, Ijin, Alfa -> otomatis menghitung **Hadir** (`Hari Efektif - (S+I+A)`) dan nilai kehadiran (`100 - Total Potongan`).',
      '**Keaktifan & Sikap**: penilaian partisipasi dan perilaku harian siswa (0–100).',
      '**TP & KKTP (Asesmen Formatif)**: Tujuan Pembelajaran (`TP 1..10`), tiap TP bisa dipecah menjadi kriteria `K1..K8` (KKTP) dan dirata-rata ke **Rata-F**.',
      '**SLM & SAS (Asesmen Sumatif)**: Sumatif Lingkup Materi (`SLM 1..8`) dirata-rata ke **Rata-S**, ditambah **SAS** (Sumatif Akhir Semester).',
    ],
    suggestedActions: [{ label: 'Buka Input Nilai', targetTab: 'gradebook' }],
    relatedTroubleshootingId: 'ts-nilai-akhir-tidak-sesuai',
  },
  {
    id: 'faq-atur-mapel',
    title: 'Cara menambah, mengatur TP/KKTP/SLM & menyimpan mapel',
    category: 'pengelolaan_data',
    allowedRoles: ['teacher', 'admin', 'guest'],
    tabHint: 'subjects',
    questionVariants: [
      'Bagaimana cara menambah mata pelajaran baru dan memilih kelas/rombel yang saya ajar?',
      'Bagaimana cara mengatur jumlah TP, jumlah KKTP per TP, dan jumlah SLM di tiap tingkat kelas?',
      'Setelah selesai mengubah nama guru atau TP/SLM, tombol apa yang harus saya klik agar tersimpan?',
      'Bagaimana cara menulis nama guru dan gelar seperti S.Pd. atau M.Pd. agar rapi di rapor?',
    ],
    keywords: ['atur mapel', 'tambah mapel', 'tp', 'kktp', 'slm', 'gelar guru', 'simpan mapel', 'template mapel'],
    shortAnswer:
      'Di menu **Atur Mapel**, tambah atau pilih mapel di kolom kiri, lengkapi identitas, rombel, dan jumlah TP/KKTP/SLM per tingkat di kolom kanan, lalu klik tombol hijau **Simpan & Sinkronkan ke Input Nilai** dan konfirmasi **Ya, Simpan Mapel**.',
    steps: [
      'Klik **Tambah Mapel** (atau **Muat Template Mapel SD** bila Admin saat daftar kosong).',
      'Isi **Nama Mata Pelajaran**, **Kode Singkat**, **Nama Guru**, dan centang **Kelas / Rombel yang Diajar**.',
      'Pada tab **Kelas 1**–**Kelas 6**, atur jumlah **TP (1–10)**, **KKTP per TP (1–8)**, dan **SLM (0–8)**.',
      'Klik **Simpan & Sinkronkan ke Input Nilai** -> **Ya, Simpan Mapel**.',
    ],
    suggestedActions: [{ label: 'Buka Atur Mapel', targetTab: 'subjects' }],
    relatedGuideId: 'guide-guru-atur-mapel',
  },
  {
    id: 'faq-rapor-catatan-pdf',
    title: 'Cara isi Ekskul, Catatan Wali Kelas, Tanda Tangan & unduh Rapor PDF',
    category: 'rapor',
    allowedRoles: ['teacher', 'admin', 'guest'],
    tabHint: 'rapor',
    questionVariants: [
      'Di mana tempat mengisi Ekstrakurikuler dan Catatan Wali Kelas, lalu bagaimana cara menyimpannya?',
      'Bagaimana cara mencetak rapor atau mengunduh PDF untuk satu siswa maupun satu kelas sekaligus?',
      'Nama Kepala Sekolah, Wali Kelas, atau Tanggal Rapor di bagian bawah belum sesuai. Di mana cara mengubahnya?',
      'Di mana tombol untuk mengunduh rekap nilai seluruh siswa dalam bentuk file Excel?',
    ],
    keywords: ['rapor pdf', 'catatan wali kelas', 'ekstrakurikuler', 'ekskul', 'cetak rapor', 'unduh pdf', 'pdf kelas', 'tanda tangan rapor'],
    shortAnswer:
      'Buka menu **Rapor PDF**, pilih rombel & siswa di panel kiri, isi **Ekstrakurikuler** dan **Catatan Wali Kelas** lalu klik **Simpan Catatan Rapor**. Khusus Admin, lengkapi **Tanda Tangan Rapor** (Kepala Sekolah, NIP, Tanggal Rapor, & Wali Kelas) di kartu di bawahnya lalu klik **Simpan Tanda Tangan**. Gunakan **Unduh Rapor PDF**, **PDF Kelas ...**, **Cetak / Print**, atau **Rekap Excel** di kanan atas.',
    suggestedActions: [{ label: 'Buka Rapor PDF', targetTab: 'rapor' }],
    relatedGuideId: 'guide-wali-rapor',
    relatedTroubleshootingId: 'ts-rapor-catatan-pdf-kendala',
  },
  {
    id: 'faq-siswa-impor-ekspor',
    title: 'Mengelola data siswa, Impor Excel (.XLSX) / CSV & Ekspor Rekap (Khusus Admin)',
    category: 'pengelolaan_data',
    allowedRoles: ['admin', 'guest'],
    tabHint: 'students',
    questionVariants: [
      'Bagaimana langkah mengimpor daftar siswa sekaligus dari file Excel (.xlsx)?',
      'Bagaimana cara menambah satu murid baru, mengubah namanya, atau menghapus siswa yang pindah?',
      'Di mana tombol untuk mengunduh rekapitulasi nilai seluruh siswa dalam format Excel?',
      'Kenapa saya tidak melihat menu Siswa atau form impor siswa? Siapa yang bisa mengaksesnya?',
    ],
    keywords: ['siswa', 'impor siswa', 'excel siswa', 'template xlsx', 'ekspor rekap', 'tambah murid', 'hapus siswa'],
    shortAnswer:
      'Halaman **Siswa** (melihat daftar murid, tambah/edit/hapus siswa, serta impor Excel/CSV) hanya dapat diakses oleh akun **Admin Sekolah**. Jika Bapak/Ibu Guru ingin mengunduh rekapitulasi nilai semua siswa ke Excel, gunakan tombol **Rekap Excel** di menu **Rapor PDF**.',
    suggestedActions: [{ label: 'Buka Menu Siswa', targetTab: 'students' }],
    relatedGuideId: 'guide-admin-impor-siswa',
    relatedTroubleshootingId: 'ts-impor-siswa-gagal',
  },
  {
    id: 'faq-pengaturan-bobot-reset',
    title: 'Pengaturan Sekolah, Bobot 100%, Wali Kelas & Reset Data (Khusus Admin)',
    category: 'akun_pengaturan',
    allowedRoles: ['admin', 'guest'],
    tabHint: 'settings',
    questionVariants: [
      'Di bagian mana saya mengisi nama Kepala Sekolah, NIP, Tanggal Rapor, dan Wali Kelas tiap rombel?',
      'Bagaimana cara mengatur persentase Bobot Nilai Akhir Rapor dan KKM supaya perhitungannya tepat?',
      'Setelah mengubah profil sekolah atau bobot nilai, di mana tombol simpannya?',
      'Apa bedanya tombol Kosongkan Data Lokal dan Reset Semua Data Cloud? Mana yang aman diklik?',
      'Bagaimana cara mengubah tahun ajaran?',
    ],
    keywords: ['pengaturan', 'tahun ajaran', 'wali kelas', 'kepala sekolah', 'bobot nilai', '100%', 'kosongkan data lokal', 'reset cloud'],
    shortAnswer:
      'Menu **Pengaturan** hanya dapat diakses oleh **Admin Sekolah** untuk mengatur **Identitas Sekolah** (termasuk Tahun Ajaran), **Rumus Absensi**, **Bobot Nilai Akhir Rapor** (total 6 bobot harus tepat **100%**), serta pemeliharaan data (**Kosongkan Data Lokal** / **Reset Semua Data Cloud**). Untuk **Tanda Tangan Rapor**, buka menu **Rapor PDF**.',
    suggestedActions: [{ label: 'Buka Pengaturan', targetTab: 'settings' }],
    relatedGuideId: 'guide-admin-setup-awal',
    relatedTroubleshootingId: 'ts-pengaturan-gagal-simpan',
  },
  {
    id: 'faq-analisis-nilai',
    title: 'Melihat siswa remedial, TP terlemah & ekspor CSV di Analisis Nilai',
    category: 'penilaian',
    allowedRoles: ['teacher', 'admin', 'guest'],
    tabHint: 'analytics',
    questionVariants: [
      'Bagaimana cara melihat daftar siswa yang nilainya masih di bawah KKM / perlu remedial?',
      'Di mana saya bisa melihat Tujuan Pembelajaran (TP) atau SLM mana yang nilainya paling rendah?',
      'Bagaimana cara mengunduh hasil analisis ke Excel/CSV dan langsung membuka rapor siswa dari halaman ini?',
    ],
    keywords: ['analisis nilai', 'remedial', 'tp lemah', 'histogram', 'predikat', 'ekspor csv'],
    shortAnswer:
      'Di menu **Analisis Nilai**, gunakan kartu **Capaian per TP, SLM & SAS** dengan tombol **Urutan: Terendah Dulu** untuk melihat materi terlemah, klik tab **Remedial (...)** di **Analisis Capaian Individu Siswa** untuk melihat siswa di bawah KKM, klik **Rapor** untuk melompat ke rapor siswa, atau klik **Ekspor Laporan CSV** di kanan atas.',
    suggestedActions: [{ label: 'Buka Analisis Nilai', targetTab: 'analytics' }],
    relatedGuideId: 'guide-analisis-remedial',
  },
  {
    id: 'faq-kelola-guru',
    title: 'Menugaskan mapel & kelas ke guru di Kelola Guru (Khusus Admin)',
    category: 'akun_pengaturan',
    allowedRoles: ['admin'],
    tabHint: 'teachers',
    questionVariants: [
      'Bagaimana langkah menetapkan mata pelajaran dan kelas/rombel untuk akun guru di halaman Kelola Guru?',
      'Kenapa akun guru tertentu belum muncul di daftar Kelola Guru? Apa yang harus guru tersebut lakukan?',
      'Di mana tombol untuk menyimpan penugasan guru dan menyegarkan daftar guru terbaru?',
    ],
    keywords: ['kelola guru', 'tugaskan guru', 'muat ulang guru', 'simpan tanggung jawab', 'batasi kelas'],
    shortAnswer:
      'Di menu **Data Pokok Sekolah → GTK → Guru** (khusus Admin), klik **Muat Ulang Akun** bila ada guru baru mendaftar atau klik **Tambah Guru**, pilih nama guru di panel kiri, centang **Mapel**, **Batasi Kelas**, dan **Wali Kelas** di panel kanan, lalu tekan **Simpan Tanggung Jawab** -> **Ya, Simpan & Sinkronkan**.',
    suggestedActions: [{ label: 'Buka Data Guru (GTK)', targetTab: 'teachers' }],
    relatedGuideId: 'guide-admin-kelola-guru',
    relatedTroubleshootingId: 'ts-guru-belum-muncul',
  },
  {
    id: 'faq-panel-admin',
    title: 'Leger Lintas Mapel & Tambah Admin di Panel Admin (Khusus Admin)',
    category: 'penggunaan',
    allowedRoles: ['admin'],
    tabHint: 'admin',
    questionVariants: [
      'Bagaimana cara menggunakan tabel Leger Nilai di Panel Admin untuk memeriksa atau mengubah nilai?',
      'Bagaimana cara menambahkan akun Admin Sekolah baru dan di mana mendapatkan UID Firebase-nya?',
      'Bagaimana cara melompat dari Panel Admin langsung ke halaman Input Nilai untuk kelas dan mapel tertentu?',
    ],
    keywords: ['panel admin', 'leger nilai', 'edit cepat', 'tambah admin', 'uid firebase'],
    shortAnswer:
      'Di **Panel Admin** (khusus Admin), klik sel nilai pada tabel Leger untuk membuka editor cepat atau klik **Buka di Input Nilai**. Untuk menambah Admin baru, salin **UID** guru dari **Kelola Guru** lalu isi form **Kelola Akun Admin** di bagian bawah dan klik **Simpan Akses Admin**.',
    suggestedActions: [{ label: 'Buka Panel Admin', targetTab: 'admin' }],
    relatedGuideId: 'guide-admin-panel-leger',
  },
];

export function getFaqsForContext(context: Pick<AssistantContext, 'role'>): FaqEntry[] {
  return FAQ_CATALOG.filter((f) => f.allowedRoles.includes(context.role));
}
