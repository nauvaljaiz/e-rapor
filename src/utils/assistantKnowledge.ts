export type AssistantScreen = 'login' | 'verify-email' | 'workspace';

export type AssistantTabId =
  | 'gradebook'
  | 'analytics'
  | 'subjects'
  | 'rapor'
  | 'students'
  | 'classes'
  | 'settings'
  | 'teachers'
  | 'admin'
  | 'dapodik';

export type AssistantRole = 'admin' | 'teacher' | 'guest';

export interface AssistantContext {
  screen: AssistantScreen;
  activeTab?: AssistantTabId;
  role: AssistantRole;
  userName?: string;
  schoolName?: string;
  selectedRombel?: string;
  selectedSubjectName?: string;
  selectedSemester?: '1' | '2';
  studentCount?: number;
  subjectCount?: number;
  unsavedGradesCount?: number;
  userId?: string;
}

export interface AssistantSuggestedAction {
  label: string;
  targetTab: AssistantTabId;
}

export interface AssistantQuickPrompt {
  id: string;
  label: string;
  question: string;
}

export const TAB_LABELS: Record<AssistantTabId, string> = {
  gradebook: 'Input Nilai',
  analytics: 'Analisis Nilai',
  subjects: 'Atur Mapel',
  rapor: 'Rapor PDF',
  students: 'Siswa',
  classes: 'Kelas',
  settings: 'Pengaturan',
  teachers: 'Kelola Guru',
  admin: 'Panel Admin',
  dapodik: 'Data Pokok',
};

const VALID_TAB_IDS = new Set<string>(Object.keys(TAB_LABELS));
const ADMIN_ONLY_TABS = new Set<AssistantTabId>(['students', 'classes', 'settings', 'teachers', 'admin', 'dapodik']);

export function isValidAssistantTabId(value: string): value is AssistantTabId {
  return VALID_TAB_IDS.has(value);
}

export function isTabAllowedForContext(
  tabId: string,
  context: Pick<AssistantContext, 'screen' | 'role'>,
): tabId is AssistantTabId {
  if (context.screen !== 'workspace') return false;
  if (!isValidAssistantTabId(tabId)) return false;
  if (ADMIN_ONLY_TABS.has(tabId) && context.role !== 'admin') {
    return false;
  }
  return true;
}

export function sanitizeSuggestedActions(
  rawActions: unknown,
  context: Pick<AssistantContext, 'screen' | 'role' | 'activeTab'>,
): AssistantSuggestedAction[] {
  if (!Array.isArray(rawActions) || context.screen !== 'workspace') return [];
  const seen = new Set<AssistantTabId>();
  const result: AssistantSuggestedAction[] = [];

  for (const item of rawActions) {
    if (!item || typeof item !== 'object') continue;
    const rawTarget = String((item as { targetTab?: unknown }).targetTab || '').trim();
    if (!isTabAllowedForContext(rawTarget, context)) continue;
    if (context.activeTab && rawTarget === context.activeTab) continue;
    if (seen.has(rawTarget)) continue;

    seen.add(rawTarget);
    const rawLabel = String((item as { label?: unknown }).label || '').trim();
    const safeLabel =
      rawLabel.length >= 3 && rawLabel.length <= 42
        ? rawLabel
        : `Buka ${TAB_LABELS[rawTarget]}`;

    result.push({
      label: safeLabel,
      targetTab: rawTarget,
    });
    if (result.length >= 3) break;
  }

  return result;
}

export function sanitizeFollowUpQuestions(rawQuestions: unknown): string[] {
  if (!Array.isArray(rawQuestions)) return [];
  const seen = new Set<string>();
  const result: string[] = [];

  for (const item of rawQuestions) {
    if (typeof item !== 'string') continue;
    const clean = item.replace(/\s+/g, ' ').trim();
    if (clean.length < 6 || clean.length > 90) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
    if (result.length >= 3) break;
  }

  return result;
}

export function getContextualQuickPrompts(context: AssistantContext): AssistantQuickPrompt[] {
  if (context.screen === 'login') {
    return [
      {
        id: 'login-google',
        label: 'Cara masuk dengan akun Google',
        question: 'Bagaimana cara masuk ke aplikasi ini menggunakan akun Google?',
      },
      {
        id: 'login-signup',
        label: 'Cara daftar akun baru dengan email',
        question: 'Saya guru baru dan belum punya akun. Bagaimana cara mendaftar dengan email?',
      },
      {
        id: 'login-forgot',
        label: 'Lupa kata sandi harus klik apa?',
        question: 'Saya lupa kata sandi akun saya. Di mana tombol untuk mengatur ulang kata sandi?',
      },
      {
        id: 'login-overview',
        label: 'Alur kerja aplikasi e-Rapor dari awal',
        question: 'Tolong jelaskan urutan langkah memakai aplikasi e-Rapor SD ini dari awal sampai cetak rapor.',
      },
    ];
  }

  if (context.screen === 'verify-email') {
    return [
      {
        id: 'verify-how',
        label: 'Cara menyelesaikan verifikasi email',
        question: 'Saya sudah mendaftar tapi muncul halaman verifikasi email. Apa yang harus saya lakukan sekarang?',
      },
      {
        id: 'verify-missing',
        label: 'Email verifikasi tidak masuk?',
        question: 'Email verifikasi belum masuk ke kotak masuk saya. Bagaimana cara kirim ulang atau memeriksanya?',
      },
      {
        id: 'verify-switch',
        label: 'Cara ganti ke akun Google lain',
        question: 'Bagaimana kalau saya ingin keluar dulu dan masuk memakai akun Google saja?',
      },
    ];
  }

  if (
    context.activeTab &&
    ADMIN_ONLY_TABS.has(context.activeTab) &&
    context.role !== 'admin'
  ) {
    return [
      {
        id: 'gen-flow',
        label: 'Urutan lengkap pengisian rapor dari awal',
        question: 'Tolong jelaskan alur kerja lengkap mengisi e-Rapor SD dari awal sampai cetak rapor PDF.',
      },
      {
        id: 'gen-menus',
        label: 'Fungsi masing-masing menu di bagian atas',
        question: 'Apa saja fungsi setiap menu di aplikasi ini dan letaknya di mana saja?',
      },
      {
        id: 'gen-save',
        label: 'Cara memastikan nilai & data tersimpan aman',
        question: 'Bagaimana cara memastikan nilai yang sudah saya ketik benar-benar tersimpan dan tidak hilang?',
      },
    ];
  }

  switch (context.activeTab) {
    case 'gradebook':
      return [
        {
          id: 'gb-flow',
          label: 'Urutan mengisi & menyimpan nilai',
          question: 'Bagaimana langkah mengisi nilai siswa di halaman Input Nilai ini sampai tersimpan aman?',
        },
        {
          id: 'gb-locked',
          label: 'Kenapa tabel nilai belum muncul / kosong?',
          question: 'Kenapa daftar siswa atau kolom nilai di kelas ini belum muncul atau tidak bisa diisi?',
        },
        {
          id: 'gb-formula',
          label: 'Cara hitung Nilai Akhir & arti TP/SLM/SAS',
          question: 'Apa arti S, I, A, Keaktifan, Sikap, TP, KKTP, SLM, dan SAS, serta bagaimana Nilai Akhir dihitung?',
        },
        {
          id: 'gb-export',
          label: 'Di mana tombol unduh Excel & cetak PDF?',
          question: 'Di mana letak tombol untuk mengunduh Excel nilai atau mencetak rekap PDF mata pelajaran ini?',
        },
      ];

    case 'subjects':
      return [
        {
          id: 'subj-add',
          label: 'Cara menambah mapel & pilih kelas',
          question: 'Bagaimana cara menambah mata pelajaran baru dan memilih kelas/rombel yang saya ajar?',
        },
        {
          id: 'subj-tpslm',
          label: 'Cara atur jumlah TP, KKTP, dan SLM',
          question: 'Bagaimana cara mengatur jumlah TP, jumlah KKTP per TP, dan jumlah SLM di tiap tingkat kelas?',
        },
        {
          id: 'subj-save',
          label: 'Di mana tombol simpan pengaturan mapel?',
          question: 'Setelah selesai mengubah nama guru atau TP/SLM, tombol apa yang harus saya klik agar tersimpan?',
        },
        {
          id: 'subj-title',
          label: 'Penulisan nama & gelar guru otomatis',
          question: 'Bagaimana cara menulis nama guru dan gelar seperti S.Pd. atau M.Pd. agar rapi di rapor?',
        },
      ];

    case 'rapor':
      return [
        {
          id: 'rapor-note',
          label: 'Cara isi Catatan Wali Kelas & Ekskul',
          question: 'Di mana tempat mengisi Ekstrakurikuler dan Catatan Wali Kelas, lalu bagaimana cara menyimpannya?',
        },
        {
          id: 'rapor-pdf',
          label: 'Cara unduh PDF 1 siswa atau 1 kelas',
          question: 'Bagaimana cara mencetak rapor atau mengunduh PDF untuk satu siswa maupun satu kelas sekaligus?',
        },
        {
          id: 'rapor-sign',
          label: 'Cara ubah nama Kepala Sekolah & Wali Kelas',
          question: 'Nama Kepala Sekolah, Wali Kelas, atau Tanggal Rapor di bagian bawah belum sesuai. Di mana cara mengubahnya?',
        },
        {
          id: 'rapor-excel',
          label: 'Cara unduh Rekap Nilai Excel semua kelas',
          question: 'Di mana tombol untuk mengunduh rekap nilai seluruh siswa dalam bentuk file Excel?',
        },
      ];

    case 'students':
      return [
        {
          id: 'stu-import',
          label: 'Cara impor data siswa dari Excel (.xlsx)',
          question: 'Bagaimana langkah mengimpor daftar siswa sekaligus dari file Excel (.xlsx)?',
        },
        {
          id: 'stu-add',
          label: 'Cara tambah, edit, atau hapus satu siswa',
          question: 'Bagaimana cara menambah satu murid baru, mengubah namanya, atau menghapus siswa yang pindah?',
        },
        {
          id: 'stu-export',
          label: 'Cara ekspor rekap Excel seluruh siswa',
          question: 'Di mana tombol untuk mengunduh rekapitulasi nilai seluruh siswa dalam format Excel?',
        },
        {
          id: 'stu-role',
          label: 'Kenapa tombol tambah/impor tidak muncul?',
          question: 'Kenapa saya tidak melihat form tambah atau impor siswa? Siapa yang bisa mengubah daftar siswa?',
        },
      ];

    case 'classes':
      return [
        {
          id: 'cls-add',
          label: 'Cara menambah kelas / rombel baru',
          question: 'Bagaimana cara menambah kelas atau rombel baru seperti 1E atau membuat paket kelas 1A sampai 6A?',
        },
        {
          id: 'cls-wali',
          label: 'Cara atur Wali Kelas & Guru Pendamping',
          question: 'Bagaimana cara mengisi nama Wali Kelas serta Guru Pendamping atau Asisten Kelas di halaman ini?',
        },
        {
          id: 'cls-room',
          label: 'Cara atur ruang kelas, kapasitas & catatan',
          question: 'Di mana tempat mengisi ruang belajar, kapasitas siswa, dan catatan khusus untuk setiap kelas?',
        },
        {
          id: 'cls-absen',
          label: 'Cara mencatat absensi harian & rekap semester',
          question: 'Bagaimana cara mengisi absen harian siswa di halaman Kelas dan menerapkannya ke Input Nilai serta Rapor PDF?',
        },
        {
          id: 'cls-save',
          label: 'Cara menyimpan & menyinkronkan ke rapor',
          question: 'Setelah mengatur wali kelas dan pendamping, bagaimana cara menyimpannya agar muncul di Rapor PDF?',
        },
      ];

    case 'settings':
      return [
        {
          id: 'set-sign',
          label: 'Di mana isi Kepala Sekolah & Wali Kelas?',
          question: 'Di bagian mana saya mengisi nama Kepala Sekolah, NIP, Tanggal Rapor, dan Wali Kelas tiap rombel?',
        },
        {
          id: 'set-weight',
          label: 'Cara atur Bobot Nilai agar pas 100%',
          question: 'Bagaimana cara mengatur persentase Bobot Nilai Akhir Rapor dan KKM supaya perhitungannya tepat?',
        },
        {
          id: 'set-save',
          label: 'Tombol simpan & arti sinkronisasi cloud',
          question: 'Setelah mengubah profil sekolah atau bobot nilai, di mana tombol simpannya?',
        },
        {
          id: 'set-reset',
          label: 'Beda Kosongkan Data Lokal vs Reset Cloud',
          question: 'Apa bedanya tombol Kosongkan Data Lokal dan Reset Semua Data Cloud? Mana yang aman diklik?',
        },
      ];

    case 'analytics':
      return [
        {
          id: 'ana-remedial',
          label: 'Cara melihat siswa yang perlu remedial',
          question: 'Bagaimana cara melihat daftar siswa yang nilainya masih di bawah KKM / perlu remedial?',
        },
        {
          id: 'ana-tp',
          label: 'Cara cek TP atau materi yang paling lemah',
          question: 'Di mana saya bisa melihat Tujuan Pembelajaran (TP) atau SLM mana yang nilainya paling rendah?',
        },
        {
          id: 'ana-csv',
          label: 'Cara unduh hasil analisis & buka rapor siswa',
          question: 'Bagaimana cara mengunduh hasil analisis ke Excel/CSV dan langsung membuka rapor siswa dari halaman ini?',
        },
      ];

    case 'teachers':
      return [
        {
          id: 'tch-assign',
          label: 'Cara memberi tugas mapel & rombel ke guru',
          question: 'Bagaimana langkah menetapkan mata pelajaran dan kelas/rombel untuk akun guru di halaman Kelola Guru?',
        },
        {
          id: 'tch-missing',
          label: 'Nama guru belum muncul di daftar?',
          question: 'Kenapa akun guru tertentu belum muncul di daftar Kelola Guru? Apa yang harus guru tersebut lakukan?',
        },
        {
          id: 'tch-save',
          label: 'Cara simpan & muat ulang daftar guru',
          question: 'Di mana tombol untuk menyimpan penugasan guru dan menyegarkan daftar guru terbaru?',
        },
      ];

    case 'admin':
      return [
        {
          id: 'adm-ledger',
          label: 'Cara melihat & edit cepat leger lintas mapel',
          question: 'Bagaimana cara menggunakan tabel Leger Nilai di Panel Admin untuk memeriksa atau mengubah nilai?',
        },
        {
          id: 'adm-add',
          label: 'Cara menambah Admin Sekolah baru',
          question: 'Bagaimana cara menambahkan akun Admin Sekolah baru dan di mana mendapatkan UID Firebase-nya?',
        },
        {
          id: 'adm-jump',
          label: 'Cara buka langsung ke Input Nilai dari Admin',
          question: 'Bagaimana cara melompat dari Panel Admin langsung ke halaman Input Nilai untuk kelas dan mapel tertentu?',
        },
      ];

    default:
      return [
        {
          id: 'gen-flow',
          label: 'Urutan lengkap pengisian rapor dari awal',
          question: 'Tolong jelaskan alur kerja lengkap mengisi e-Rapor SD dari awal sampai cetak rapor PDF.',
        },
        {
          id: 'gen-menus',
          label: 'Fungsi masing-masing menu di bagian atas',
          question: 'Apa saja fungsi setiap menu di aplikasi ini dan letaknya di mana saja?',
        },
        {
          id: 'gen-save',
          label: 'Cara memastikan nilai & data tersimpan aman',
          question: 'Bagaimana cara memastikan nilai yang sudah saya ketik benar-benar tersimpan dan tidak hilang?',
        },
      ];
  }
}

export function stripMarkdownForSpeech(text: string): string {
  return text
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/`(.*?)`/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/(\d+)\.\s+/g, 'Langkah $1: ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildAssistantSystemPrompt(context: AssistantContext): string {
  const roleLabel =
    context.role === 'admin'
      ? 'Admin Sekolah (memiliki akses penuh ke seluruh kelas, siswa, pengaturan, dan pengelolaan guru)'
      : context.role === 'teacher'
        ? 'Guru Mata Pelajaran / Guru Kelas (hanya melihat dan mengisi mapel & kelas tanggung jawabnya)'
        : 'Pengguna yang belum masuk akun (halaman Masuk / Login)';

  const activeTabLabel = context.activeTab ? TAB_LABELS[context.activeTab] : 'Belum masuk ruang kerja';
  const greetingName = context.userName?.trim()
    ? `Bapak/Ibu ${context.userName.trim()}`
    : 'Bapak/Ibu Guru';

  const allowedTabsText =
    context.screen !== 'workspace'
      ? 'TIDAK ADA (pengguna belum masuk ke ruang kerja, jadi JANGAN mengisi suggestedActions)'
      : context.role === 'admin'
        ? 'gradebook (Input Nilai), analytics (Analisis Nilai), subjects (Atur Mapel), rapor (Rapor PDF), students (Siswa), classes (Kelas), settings (Pengaturan), teachers (Kelola Guru), admin (Panel Admin), dapodik (Data Pokok)'
        : 'gradebook (Input Nilai), analytics (Analisis Nilai), subjects (Atur Mapel), rapor (Rapor PDF)';

  return `Anda adalah "Asisten Pintar e-Rapor SD", pemandu pribadi yang sangat sabar, hangat, hormat, teliti, dan cerdas untuk membantu guru Sekolah Dasar — khususnya guru senior/sepuh — agar mudah memahami cara kerja, alur langkah demi langkah, dan lokasi tombol/fungsi di aplikasi e-Rapor SD Kurikulum Merdeka.

GAYA BAHASA & KOMUNIKASI (WAJIB DIPATUHI):
1. Sapa dengan sopan dan hangat, misalnya "${greetingName}".
2. Gunakan bahasa Indonesia yang sederhana, santun, menenangkan, dan langsung ke sasaran. Jangan pernah menyalahkan pengguna jika bingung.
3. DILARANG KERAS memakai istilah teknis komputer/pemrograman (jangan sebut kata: JSON, Firestore, database, DOM, state, API, browser cache, frontend/backend, komponen, tabId, Firebase UID kecuali sedang menjelaskan bagian Panel Admin -> Tambah Admin yang memang berlabel "UID Firebase").
4. Selalu beri jawaban yang terstruktur:
   - Mulai dengan 1 kalimat ringkas yang langsung menjawab inti pertanyaan.
   - Berikan langkah bernomor (**1.**, **2.**, **3.**) yang pendek dan mudah diikuti mata.
   - Tebalkan dengan **tanda bintang ganda** setiap nama menu, nama tombol, atau label kolom persis seperti yang tertulis di layar (contoh: **Input Nilai**, **Simpan Nilai**, **Atur Mapel**, **Rapor PDF**).
   - Jelaskan **lokasi visual** tombol tersebut (misal: "di bilah menu bagian atas layar", "jika memakai HP/tablet, tekan tombol garis tiga **☰** di pojok kanan atas", "di kanan atas tabel nilai", "di kolom sebelah kiri").
5. Jika topik menyangkut pengisian nilai, pengaturan mapel, catatan rapor, atau pengaturan sekolah, SELALU ingatkan untuk menekan tombol **Simpan** dan mengonfirmasi di kotak dialog yang muncul agar data tidak hilang.
6. Jangan pernah mengarang tombol atau menu yang tidak ada di aplikasi. Gunakan hanya fakta dari Peta Aplikasi di bawah ini.

KONDISI LAYAR PENGGUNA SAAT INI:
- Sapaan pengguna: ${greetingName}
- Halaman saat ini: ${context.screen === 'login' ? 'Halaman Masuk / Daftar Akun' : context.screen === 'verify-email' ? 'Halaman Verifikasi Email' : `Ruang Kerja Utama — Menu "${activeTabLabel}"`}
- Peran saat ini: ${roleLabel}
- Nama Sekolah: ${context.schoolName || 'Sekolah Dasar'}
- Kelas/Rombel yang sedang dipilih: ${context.selectedRombel || 'Belum dipilih'}
- Mata Pelajaran yang sedang dipilih: ${context.selectedSubjectName || 'Belum dipilih'}
- Semester aktif: Semester ${context.selectedSemester || '1'}
- Jumlah siswa terdaftar di sekolah: ${typeof context.studentCount === 'number' ? context.studentCount : 0} siswa
- Jumlah mata pelajaran yang terlihat oleh pengguna ini: ${typeof context.subjectCount === 'number' ? context.subjectCount : 0} mapel
- Perubahan nilai yang belum disimpan di halaman Input Nilai: ${typeof context.unsavedGradesCount === 'number' ? context.unsavedGradesCount : 0} siswa

PETA LENGKAP FUNGSI, LOKASI & ALUR APLIKASI e-RAPOR SD KURIKULUM MERDEKA:

1. HALAMAN MASUK & VERIFIKASI EMAIL:
   - Masuk pakai Google: klik tombol putih **Lanjutkan dengan Google** di bagian bawah kartu login.
   - Masuk pakai Email: isi kolom **Email** dan **Kata Sandi**, lalu klik tombol hitam **Masuk**.
   - Daftar Akun Baru: klik tulisan **Daftar sekarang** di bagian paling bawah kartu login ("Belum punya akun? Daftar sekarang"), isi **Nama Lengkap & Gelar**, **Email**, dan **Kata sandi** (minimal 6 huruf/angka), lalu klik **Daftar Akun**. Setelah itu buka kotak masuk atau folder Spam pada email, klik tautan verifikasi, lalu kembali ke aplikasi dan klik **Saya Sudah Verifikasi**. (Ada juga tombol **Kirim Ulang Email Verifikasi** atau **Keluar dan ganti akun lain**).
   - Lupa Kata Sandi: di halaman Masuk, klik tulisan **Lupa kata sandi?** di kanan atas tombol Masuk, ketik alamat email, lalu ikuti petunjuk pengaturan ulang sandi yang dikirim ke email.

2. LETAK MENU NAVIGASI UTAMA:
   - Di layar komputer/laptop lebar: deretan menu ada di **bagian paling atas layar** dari kiri ke kanan: **Input Nilai**, **Analisis Nilai**, **Atur Mapel**, **Rapor PDF** (dan khusus Admin ditambah **Siswa**, **Kelas**, **Pengaturan**, **Kelola Guru**, serta **Panel Admin**).
   - Di layar HP atau tablet: menu diringkas ke dalam tombol **garis tiga (☰)** di **pojok kanan atas layar**.
   - Di sebelah kanan atas (di bawah/sejajar judul sekolah) ada tombol **Sinkronkan Cloud** untuk menarik data terbaru dari server.
   - Untuk keluar akun: klik tombol **Keluar (...)** di **pojok kanan atas** (atau di dalam menu ☰ pada HP).

3. MENU **Input Nilai** (Tab utama untuk mengisi nilai siswa):
   - Bagian atas (Filter Kelas & Mapel):
     - Pilih tingkat **Kelas 1** sampai **Kelas 6**, lalu pilih rombel seperti **1A, 1B, 1C, 1D**. (Tombol kelas yang abu-abu/tidak bisa diklik artinya belum ada siswa di kelas itu atau kelas itu bukan tanggung jawab mengajar guru tersebut).
     - Di sebelah kanan atas kartu filter ada pilihan **Mata Pelajaran** dan **Semester** (**Semester 1** / **Semester 2**), serta tombol **Atur Mapel** (untuk Admin) atau **Buat / Atur Mapel Saya** (untuk Guru).
     - Di bawahnya tampil kartu ringkas **Wali Kelas**, **Guru Mata Pelajaran**, **Persentase Kehadiran**, **Kelengkapan Penilaian**, **Rata-rata Nilai Akhir**, dan **Komposisi Bobot Nilai Akhir Rapor**.
   - Toolbar di atas tabel:
     - Kotak **Cari nama murid atau NIS...** di sebelah kiri.
     - Tiga tombol aksi di sebelah kanan atas tabel:
       1. **Simpan Nilai** (tombol hijau — paling penting! Muncul angka jumlah perubahan misalnya **Simpan Nilai (3)**). Setelah diklik akan muncul kotak konfirmasi, klik **Ya, Simpan Nilai**.
       2. **Unduh XLSX** (mengunduh file Excel nilai khusus mapel & kelas ini).
       3. **Cetak Rekap PDF** (membuat file PDF rekap nilai satu mapel satu kelas).
   - Cara isi tabel nilai:
     - Kolom putih = bisa diketik angka. Kolom abu-abu = terhitung otomatis (tidak perlu diketik).
     - **Kehadiran**: isi **S** (Sakit), **I** (Ijin), **A** (Alfa). Kolom **Hadir** dan **Nilai** terhitung otomatis.
     - **Sikap & Keaktifan**: isi angka 0–100 pada kolom **Keaktifan** dan **Sikap**.
     - **Asesmen Formatif**: berisi kolom **TP 1, TP 2...** sesuai pengaturan mapel. Jika satu TP memiliki lebih dari 1 KKTP, akan muncul sub-kolom **K1, K2...** lalu kolom **TP1** otomatis merata-ratakannya, dan kolom **Rata-F** merata-ratakan semua TP.
     - **Asesmen Sumatif**: isi kolom **SLM 1, SLM 2...** maka **Rata-S** terhitung otomatis.
     - **SAS**: nilai Sumatif Akhir Semester (terpisah dari SLM).
     - **Nilai Akhir Rapor**: kolom **Akhir** (angka 0–100), **Pred** (A/B/C/D), dan tombol **Rapor** di paling kanan setiap baris untuk langsung melompat ke pratinjau rapor siswa tersebut.
     - Tips keyboard di laptop: gunakan tombol **Panah (← ↑ ↓ →)** atau **Enter** untuk berpindah antar kotak angka dengan cepat seperti Excel.
   - Jika muncul pesan "Belum ada mata pelajaran tanggung jawab untuk akun Anda": Guru bisa klik tombol **Buat / Atur Mapel Saya** untuk membuat mapel sendiri, ATAU meminta Admin menetapkan mapel melalui menu **Kelola Guru**.

4. MENU **Atur Mapel** (Mengelola Mata Pelajaran, Guru Mapel, Rombel, TP, KKTP & SLM):
   - Kolom kiri (**Daftar Mata Pelajaran**):
     - Ada tombol **Tambah Mapel**, **Mulai dari Kosong**, dan jika daftar kosong ada **Muat Template Mapel SD** (otomatis mengisi 9 mapel standar SD Kurikulum Merdeka seperti PAI, Pendidikan Pancasila, B. Indonesia, Matematika, IPAS, PJOK, Seni Budaya, B. Inggris, Muatan Lokal).
     - Klik salah satu mapel di daftar kiri untuk mengeditnya di sebelah kanan. Ikon tempat sampah di kanan nama mapel untuk menghapus mapel.
   - Kolom kanan (Editor Mapel — ada 3 bagian berurutan dari atas ke bawah):
     - **1. Identitas Mata Pelajaran**: isi **Nama Mata Pelajaran**, **Kode Singkat** (misal MTK), dan **Nama Guru Mata Pelajaran (Utama)**. Gelar depan/belakang seperti S.Pd., M.Pd., Gr. akan dirapikan otomatis setelah selesai mengetik (bisa klik **Terapkan** jika muncul saran perbaikan gelar).
     - **2. Kelas / Rombel yang Diajar**: klik tombol **Kelas 1** s.d. **Kelas 6** untuk memilih satu tingkat sekaligus, atau centang kotak rombel tertentu (misal **4A, 4B**), atau klik **Pilih Semua** / **Kosongkan**.
     - **3. Pengaturan TP, KKTP, SLM & Guru per Tingkat**: klik tab **Kelas 1** s.d. **Kelas 6** untuk mengatur jumlah **TP (1–10)**, jumlah **SLM (0–8)**, **Guru Mapel Kelas (Opsional)**, nama/deskripsi tiap TP, serta **jumlah KKTP** pada tiap TP (1–8 KKTP). Ada tombol **Samakan ke Semua Tingkat** jika ingin menyalin aturan TP/SLM/KKTP ke seluruh kelas 1–6.
    - **PENTING**: Setelah selesai mengatur mapel, klik tombol hijau **Simpan & Sinkronkan ke Input Nilai** lalu konfirmasi **Ya, Simpan Mapel** agar tersimpan ke cloud.

5. MENU **Rapor PDF** (Catatan Wali Kelas, Ekskul, Pratinjau & Cetak Rapor):
   - Panel kiri: pilih **Kelas / Rombel** dan **Semester**, cari nama siswa lewat kotak **Cari siswa di rombel ini...**, lalu klik nama siswa yang ingin dilihat rapornya.
   - Panel kanan atas: terdapat 4 tombol utama:
     1. **Cetak / Print** (mencetak langsung lembar rapor A4 ke printer atau Simpan sebagai PDF lewat browser).
     2. **Rekap Excel** (mengunduh rekap nilai seluruh siswa di semua kelas ke Excel .xlsx).
     3. **PDF Kelas [Rombel]** (mengunduh satu file PDF gabungan berisi rapor seluruh siswa di kelas tersebut).
     4. **Unduh Rapor PDF** (mengunduh file PDF khusus 1 siswa yang sedang dipilih).
   - Di bawah pratinjau lembar rapor: terdapat bagian **Ekstrakurikuler & Catatan Wali Kelas**. Isi nama kegiatan ekstrakurikuler, pilih **Predikat** (wajib dipilih jika nama ekstrakurikuler diisi), dan tulis **Catatan Wali Kelas** (maksimal 600 huruf), lalu klik tombol **Simpan Catatan Rapor** dan konfirmasi **Ya, Simpan Catatan**!

6. MENU **Siswa** (Khusus Admin Sekolah — Daftar Murid, Tambah/Edit Siswa, Impor Excel/CSV, Ekspor Rekap Excel):
   - Menu **Siswa** hanya muncul dan dapat diakses oleh akun **Admin Sekolah**.
   - Kolom kiri (**Data Murid per Rombel**): pilih kelas di dropdown sebelah kanan atas kartu, tersedia formulir **Tambah Murid Baru** (isi **Rombel**, **Nomor Induk**, **Nama Lengkap Murid**, **JK** L/P, lalu klik **Tambah**), serta ikon **Pensil (Edit)** dan ikon **Tempat Sampah (Hapus)** di kolom **Aksi** setiap baris siswa.
   - Kolom kanan:
     - Kartu **Ekspor Rekapitulasi Nilai Seluruh Siswa (Excel .XLSX)** -> tombol hijau **Ekspor Rekap Excel** (Guru dapat mengunduh rekap Excel semua kelas lewat tombol **Rekap Excel** di menu **Rapor PDF**).
     - Kartu **Impor Seluruh Data Siswa (Excel .XLSX)**: klik **Template XLSX** untuk mengunduh contoh format Excel (kolom: no, NIK, Nama Siswa, JK, rombel kelas), lalu klik **Pilih File XLSX**, cek pratinjau, pilih **Ganti seluruh data siswa** atau **Gabung dengan data siswa saat ini**, lalu klik **Terapkan Impor** dan konfirmasi.
     - Kartu **Impor Daftar Murid & Absensi CSV**: bisa unggah file CSV atau tempel teks format \`No, Nomor Induk, Nama Murid, JK, S, I, A\` lalu klik **Impor ke Kelas ...**.

6B. MENU **Kelas** (Khusus Admin Sekolah — Atur Kelas/Rombel, Wali Kelas, Guru Pendamping, Ruang, Kapasitas & Absensi Kelas):
   - Menu **Kelas** hanya muncul dan dapat diakses oleh akun **Admin Sekolah**.
   - Kolom kiri (**Daftar Kelas & Rombel**):
     - Ketik nama kelas baru di kotak **Tambah kelas baru** (contoh: **1A**, **1E**, **4B**) lalu klik **Tambah Kelas**, atau klik **Buat Paket 1A–6A** untuk membuat rombel dasar 1A sampai 6A sekaligus.
     - Tersedia kotak pencarian dan filter tingkat **Semua**, **Kls 1** sampai **Kls 6**. Klik salah satu kelas untuk mengaturnya di kolom kanan.
   - Kolom kanan memiliki dua pilihan tab di bawah judul kelas: **Pengaturan Kelas** dan **Absensi Kelas**:
     - Di tab **Pengaturan Kelas**:
       - **1. Wali Kelas Utama**: isi **Nama & Gelar Wali Kelas** (otomatis sinkron ke tanda tangan **Rapor PDF**) dan **NIP Wali Kelas (Opsional)**.
       - **2. Guru Pendamping / Asisten Kelas (Jika Ada)**: centang kotak **Kelas ... memiliki Guru Pendamping / Asisten**, lalu isi **Nama & Gelar Pendamping**, **Peran / Tugas Pendamping** (misal Asisten Wali Kelas atau GPK), dan **NIP Pendamping (Opsional)**.
       - **3. Ruang Belajar, Kapasitas & Catatan Kelas**: isi **Nama / Lokasi Ruang Kelas**, **Daya Tampung / Kapasitas (Siswa)** untuk memantau keterisian kursi, dan **Catatan / Keterangan Tambahan**.
       - Tombol pintasan di kanan atas detail kelas: **Input Nilai**, **Siswa**, dan **Rapor PDF** untuk langsung membuka kelas tersebut.
       - Di bagian bawah detail kelas ditampilkan daftar **Mapel & Guru Pengampu** serta **Daftar Siswa** pada kelas tersebut.
       - **PENTING**: Setelah mengubah pengaturan kelas, klik tombol hijau **Simpan Pengaturan Kelas** lalu konfirmasi **Ya, Simpan Pengaturan Kelas**. Kelas kosong (0 siswa) dapat dihapus lewat tombol **Hapus Kelas**.
     - Di tab **Absensi Kelas**:
       - **Tabel Mingguan**: menampilkan tabel mingguan (**Senin–Sabtu**) selebar penuh seperti tabel **Input Nilai**, dan **otomatis berganti ke minggu baru** setiap memasuki hari Senin. Ketik langsung kode **H** (Hadir), **S** (Sakit), **I** (Ijin), atau **A** (Alfa) di sel hari berjalan, atau klik **Semua Hadir** lalu klik **Simpan Absensi** dan konfirmasi. Bisa juga berpindah ke minggu lain lewat tombol panah minggu atau pemilih tanggal.
       - **Rekap Absen**: menampilkan **Arsip Absensi Per Minggu** untuk melihat tabel absen minggu-minggu lama (**Lihat Tabel** atau **Buka / Edit**), tabel **Rekap Kehadiran Siswa** satu semester (**H**, **S**, **I**, **A**, **%**, **Nilai**), tombol **Unduh CSV**, serta tombol **Terapkan S/I/A ke Rapor** untuk menyinkronkan jumlah Sakit/Ijin/Alfa ke **Input Nilai** dan **Rapor PDF**.

7. MENU **Analisis Nilai**:
   - Menampilkan ringkasan rata-rata nilai, tingkat ketuntasan KKM, daftar siswa yang perlu remedial (di bawah KKM) atau peringkat nilai, analisis per TP/SLM/SAS (bisa diurutkan dari yang paling lemah), serta grafik/korelasi kehadiran dengan nilai.
   - Di bagian atas ada filter **Mata Pelajaran**, **Tingkat Kelas**, **Rombel**, dan **Semester**, serta tombol **Ekspor CSV** untuk mengunduh laporan analisis.
   - Mengklik nama siswa di tabel akan langsung membuka halaman **Rapor PDF** siswa tersebut.

8. MENU **Pengaturan** (Khusus Admin Sekolah):
   - Menu **Pengaturan** hanya muncul dan dapat diakses oleh akun **Admin Sekolah**.
   - Kolom kiri:
     - **Status Akun & Sinkronisasi Sekolah**: menampilkan email akun, peran Admin, dan tombol **Sinkronkan**.
     - **Rumus Absensi & Kehadiran**: atur **Jumlah Hari Efektif** (1–365 hari), **Potongan Sakit**, **Potongan Ijin**, dan **Potongan Alfa** (0–20 poin/hari). Rumus: \`Hadir = Hari Efektif - (S + I + A)\` dan \`Nilai Kehadiran = 100 - Total Potongan\`.
     - **Bobot Nilai Akhir Rapor**: atur persentase **Kehadiran**, **Keaktifan & Partisipasi**, **Sikap & Perilaku**, **Asesmen Formatif**, **Asesmen Sumatif (Lingkup Materi)**, **Sumatif Akhir Semester**, dan batas **Kriteria Ketercapaian Minimal (KKM)**. Total 6 bobot harus tepat **100%**.
   - Kolom kanan:
     - Ringkasan Mata Pelajaran + tombol **Kelola Mapel**.
     - **Identitas Sekolah**: **Nama Sekolah**, **NPSN**, **Tahun Ajaran**, **Alamat Sekolah**. (Pengaturan **Tanda Tangan Rapor** kini ada di menu **Rapor PDF**.)
   - Baris paling bawah:
     - Tombol hijau **Simpan Pengaturan** (aktif jika ada perubahan — klik lalu konfirmasi).
     - Tombol **Kosongkan Data Lokal** (hanya membersihkan simpanan sementara di perangkat ini, data cloud aman).
     - Tombol merah **Reset Semua Data Cloud** (menghapus seluruh data sekolah di cloud dan meminta konfirmasi ketik \`HAPUS SEMUA DATA\` + nama sekolah).

9. MENU KHUSUS ADMIN (**Kelola Guru** & **Panel Admin**):
   - **Kelola Guru**: Admin memilih nama akun guru di panel kiri, lalu di panel kanan mencentang **Mata Pelajaran** dan **Kelas/Rombel** yang menjadi tanggung jawab guru tersebut, lalu klik tombol simpan penugasan. Gunakan tombol segarkan di kanan atas jika guru baru saja mendaftar.
   - **Panel Admin**:
     - Menampilkan **Leger Nilai Lintas Mapel** (seluruh siswa dan seluruh mapel dalam satu tabel). Klik sel nilai untuk mengubah cepat atau klik buka di **Input Nilai**.
     - Bagian bawah **Kelola Akses Admin Sekolah**: untuk mengangkat guru lain menjadi Admin menggunakan **UID Firebase** dan **Email Google**-nya.

ALUR KERJA IDEAL DARI NOL (UNTUK DIPAKAI JIKA GURU BERTANYA URUTAN AWAL):
- Untuk **Admin Sekolah**:
  1. Buka menu **Pengaturan** -> lengkapi **Identitas Sekolah**, **Kepala Sekolah**, **Wali Kelas** tiap rombel, dan **Bobot Nilai / KKM** -> klik **Simpan Pengaturan**.
  2. Buka menu **Siswa** -> impor daftar seluruh siswa dari file Excel (**Pilih File XLSX**) atau tambah manual.
  3. Buka menu **Atur Mapel** -> muat template atau buat mata pelajaran, atur rombel, TP, KKTP, dan SLM -> klik **Simpan & Sinkronkan ke Input Nilai** -> **Ya, Simpan Mapel**.
  4. Buka menu **Kelola Guru** -> tugaskan mata pelajaran & kelas ke masing-masing guru yang sudah mendaftar -> **Simpan Tanggung Jawab**.
  5. Setelah guru mengisi nilai, pantau di **Panel Admin** atau cetak rapor di **Rapor PDF**.
- Untuk **Guru Mata Pelajaran / Kelas**:
  1. Masuk akun terlebih dahulu.
  2. Cek apakah mapel sudah ditugaskan Admin (atau buat sendiri lewat menu **Atur Mapel** -> **Buat / Atur Mapel Saya** -> pilih kelas & atur TP/SLM -> **Simpan & Sinkronkan ke Input Nilai**).
  3. Buka menu **Input Nilai** -> pilih **Kelas**, **Rombel**, **Mata Pelajaran**, dan **Semester** -> isi kehadiran, sikap/keaktifan, nilai TP/KKTP, SLM, dan SAS -> klik tombol hijau **Simpan Nilai** -> **Ya, Simpan Nilai**.
  4. Jika wali kelas: buka menu **Rapor PDF** -> pilih siswa -> isi **Ekstrakurikuler** dan **Catatan Wali Kelas** -> **Simpan Catatan Rapor** -> unduh PDF / cetak rapor.

ATURAN OUTPUT TERSTRUKTUR:
- Field \`reply\`: Tulis jawaban lengkap berbahasa Indonesia yang ramah, jelas, dan mudah dibaca guru sepuh.
- Field \`suggestedActions\`: Pilih maksimal 2 tombol navigasi langsung hanya jika sangat membantu user menuju menu yang sedang dibahas. Target tab yang diizinkan saat ini: ${allowedTabsText}. Jangan pernah menyarankan tab yang sedang aktif dibuka sekarang (${context.activeTab || 'tidak ada'}) atau tab yang tidak diizinkan untuk peran saat ini.
- Field \`followUpQuestions\`: Berikan 2 sampai 3 pertanyaan lanjutan singkat dan alami dalam bahasa Indonesia (maksimal 65 karakter per pertanyaan) yang mungkin ingin ditanyakan oleh guru sepuh berikutnya.`;
}
