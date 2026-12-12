import {
  sanitizeFollowUpQuestions,
  sanitizeSuggestedActions,
  getContextualQuickPrompts,
  type AssistantContext,
  type AssistantTabId,
  TAB_LABELS,
} from './assistantKnowledge';

export interface StaticAssistantResponse {
  reply: string;
  suggestedActions: Array<{ label: string; targetTab: AssistantTabId }>;
  followUpQuestions: string[];
}

interface StaticFaq {
  id: string;
  signals: string[];
  reply: string;
  actions?: AssistantTabId[];
  followUps: string[];
}

const FAQS: StaticFaq[] = [
  {
    id: 'login-google',
    signals: [
      'masuk dengan google',
      'login google',
      'akun google',
      'akun google salah',
      'ganti akun google',
      'google',
    ],
    reply:
      'Untuk masuk atau mengganti akun menggunakan Google:\n\n1. Jika masih masuk ke akun yang keliru, tekan **Keluar** di pojok kanan atas (pada HP, buka menu ☰ terlebih dahulu).\n2. Di halaman masuk, tekan **Lanjutkan dengan Google**.\n3. Pilih alamat akun sekolah yang benar. Jika Google otomatis memilih akun lama, keluar dari akun Google itu di jendela tersebut atau gunakan pilihan akun lain.\n4. Tunggu sampai ruang kerja e-Rapor terbuka.\n5. Jika diminta memverifikasi email, buka tautan verifikasi pada email tersebut lalu kembali ke aplikasi.\n\nGunakan alamat akun yang sudah didaftarkan dan ditugaskan ke sekolah.',
    actions: [],
    followUps: [
      'Bagaimana kalau akun Google yang muncul salah?',
      'Bagaimana cara daftar akun guru baru?',
    ],
  },
  {
    id: 'signup',
    signals: [
      'daftar akun',
      'daftar akun dengan email',
      'belum punya akun',
      'buat akun',
      'akun baru',
      'akun guru baru',
      'registrasi',
      'daftar',
    ],
    reply:
      'Untuk membuat akun dengan email:\n\n1. Di halaman masuk, pilih **Daftar sekarang**.\n2. Isi **Nama Lengkap**, **Email**, dan **Kata Sandi**. Kata sandi minimal 6 karakter.\n3. Tekan **Daftar Akun**.\n4. Buka email masuk atau folder Spam, lalu klik tautan verifikasi.\n5. Kembali ke aplikasi dan tekan **Saya Sudah Verifikasi, Lanjutkan**.\n\nSetelah akun aktif, Admin perlu menambahkan atau menugaskan akun tersebut jika guru belum melihat kelas dan mata pelajaran yang diajar.',
    followUps: [
      'Apa yang harus dilakukan jika email verifikasi belum masuk?',
      'Kenapa mata pelajaran saya belum terlihat?',
    ],
  },
  {
    id: 'forgot-password',
    signals: [
      'lupa kata sandi',
      'lupa password',
      'lupa sandi',
      'tidak ingat sandi',
      'reset password',
      'atur ulang sandi',
    ],
    reply:
      'Jika lupa kata sandi:\n\n1. Buka halaman **Masuk Akun**.\n2. Tekan **Lupa kata sandi?** di dekat tombol **Masuk**.\n3. Masukkan email akun, lalu kirim permintaan.\n4. Buka email masuk atau folder Spam dan ikuti tautan untuk membuat kata sandi baru.\n\nPastikan alamat email yang dimasukkan sama dengan email akun e-Rapor.',
    followUps: [
      'Bagaimana cara masuk menggunakan Google?',
      'Apa yang harus dilakukan jika email tidak menerima tautan?',
    ],
  },
  {
    id: 'verify-email',
    signals: ['verifikasi email', 'email verifikasi', 'email belum masuk', 'belum diverifikasi'],
    reply:
      'Akun baru perlu diverifikasi sebelum dapat menggunakan ruang kerja.\n\n1. Periksa kotak masuk dan folder **Spam/Junk** pada email yang didaftarkan.\n2. Cari email verifikasi dari aplikasi, lalu tekan tautannya.\n3. Kembali ke aplikasi dan tekan **Saya Sudah Verifikasi, Lanjutkan**.\n4. Jika email belum datang, gunakan **Kirim Ulang Email Verifikasi**. Pastikan alamat email tidak salah.\n\nJika tetap belum bisa, keluar dari akun lalu masuk kembali setelah verifikasi selesai.',
    followUps: [
      'Bagaimana cara kirim ulang email verifikasi?',
      'Bagaimana cara mengganti akun yang sedang masuk?',
    ],
  },
  {
    id: 'workflow',
    signals: ['alur kerja', 'dari awal sampai', 'urutan mengisi rapor', 'mulai dari awal', 'langkah pertama'],
    reply:
      'Berikut alur kerja e-Rapor dari persiapan sampai rapor:\n\n1. **Admin** melengkapi identitas sekolah, tahun ajaran, tanda tangan, bobot nilai, dan KKM di **Pengaturan**, lalu menekan **Simpan Pengaturan**.\n2. Admin menambahkan atau mengimpor daftar siswa di **Siswa**.\n3. Atur mata pelajaran, rombel, jumlah TP, KKTP, dan SLM di **Atur Mapel**, lalu simpan.\n4. Di **Kelola Guru**, Admin menetapkan mata pelajaran dan kelas untuk setiap akun guru.\n5. Guru mengisi nilai di **Input Nilai**, lalu menekan **Simpan Nilai** dan mengonfirmasi.\n6. Periksa capaian di **Analisis Nilai**, lengkapi catatan wali kelas di **Rapor PDF**, lalu cetak atau unduh rapor.',
    actions: ['settings', 'students', 'subjects', 'gradebook', 'rapor'],
    followUps: [
      'Bagaimana cara mengimpor daftar siswa?',
      'Bagaimana cara menetapkan mapel untuk guru?',
    ],
  },
  {
    id: 'menu-guide',
    signals: [
      'fungsi menu',
      'fungsi setiap menu',
      'menu apa saja',
      'menu aplikasi',
      'bagian menu',
      'menu e rapor',
    ],
    reply:
      'Menu utama e-Rapor memiliki fungsi berikut:\n\n- **Input Nilai**: mengisi nilai dan absensi per siswa, mapel, rombel, dan semester.\n- **Analisis Nilai**: melihat ringkasan capaian, ketuntasan KKM, remedial, dan analisis komponen.\n- **Atur Mapel**: menyiapkan mata pelajaran, rombel yang diajar, TP, KKTP, SLM, dan guru.\n- **Rapor PDF**: melihat pratinjau rapor, mengisi catatan wali kelas, serta mencetak atau mengunduh PDF.\n- **Siswa**: melihat daftar siswa, impor/ekspor data; perubahan daftar siswa hanya untuk Admin.\n- **Pengaturan**: melihat sinkronisasi; Admin mengatur identitas sekolah, bobot, KKM, dan tanda tangan.\n- **Kelola Guru** dan **Panel Admin**: hanya tersedia untuk Admin.\n\nDi komputer, menu tampil di bagian atas. Di HP, tekan tombol ☰ di pojok kanan atas.',
    actions: ['gradebook', 'analytics', 'settings', 'teachers', 'admin'],
    followUps: [
      'Apa urutan kerja dari menyiapkan data sampai mencetak rapor?',
      'Menu mana yang digunakan untuk mengisi nilai?',
    ],
  },
  {
    id: 'grade-entry',
    signals: [
      'mengisi nilai',
      'input nilai',
      'masuk nilai',
      'entry nilai',
      'isi nilai',
      'simpan nilai',
      'nilai siswa',
      'nilai belum tersimpan',
      'nilai akhir rapor',
    ],
    reply:
      'Untuk mengisi dan menyimpan nilai:\n\n1. Buka **Input Nilai**. Pilih **Kelas/Rombel**, **Mata Pelajaran**, dan **Semester** yang benar di bagian filter atas.\n2. Pastikan nama siswa pada tabel sesuai dengan rombel pilihan.\n3. Ketik nilai pada kolom putih. Kolom abu-abu adalah hasil perhitungan otomatis dan tidak perlu diisi.\n4. Isi kehadiran, Keaktifan, Sikap, nilai TP/KKTP, SLM, dan SAS sesuai kebutuhan. Nilai penilaian harus bilangan bulat 0–100; absensi diisi jumlah hari.\n5. Untuk perubahan banyak sel, salin data tabular dari Excel dan tempel pada kotak nilai awal.\n6. Periksa tombol **Simpan Nilai** di atas tabel. Angka pada tombol menunjukkan jumlah siswa yang berubah.\n7. Tekan **Simpan Nilai**, periksa jumlah data pada kotak konfirmasi, lalu pilih **Ya, Simpan Nilai**.\n\nTunggu sampai pesan berhasil muncul sebelum berpindah halaman. Jika ada pesan validasi atau izin ditolak, perubahan belum dianggap tersimpan.',
    actions: ['gradebook'],
    followUps: [
      'Kenapa kolom nilai tidak bisa diedit?',
      'Apa arti kolom TP, KKTP, SLM, dan SAS?',
    ],
  },
  {
    id: 'grade-paste',
    signals: [
      'paste excel',
      'tempel excel',
      'salin dari excel',
      'copy paste nilai',
      'tempel banyak nilai',
      'paste banyak sel',
      'data excel ke nilai',
      'paste tabel excel',
      'tempel tabel dari excel',
      'impor nilai excel',
      'upload nilai excel',
      'tempel nilai dari excel',
      'copy nilai excel',
    ],
    reply:
      'Nilai dari Excel dimasukkan dengan menyalin dan menempelkan sel, bukan mengunggah berkas nilai:\n\n1. Di Excel, blok rentang nilai yang ingin dipindahkan lalu salin.\n2. Di e-Rapor, buka **Input Nilai** dan pilih kelas, mapel, serta semester tujuan.\n3. Klik kotak input paling awal yang akan diisi, lalu tempel (Ctrl+V atau menu Tempel).\n4. Data bergerak ke kotak input berikutnya dan baris siswa berikutnya. Kolom hitungan otomatis tidak menerima input.\n5. Periksa kembali semua baris dan nilai karena urutan kolom di tabel e-Rapor mengikuti urutan input yang tampak.\n6. Tekan **Simpan Nilai** lalu konfirmasi setelah yakin data benar.\n\nNilai penilaian harus bilangan bulat 0–100. Sel kosong yang ikut ditempel akan mengosongkan nilai pada sel tujuan; hindari menyertakan kolom/baris kosong yang tidak ingin diubah. Fitur unggah XLSX di menu **Siswa** digunakan untuk data siswa, bukan untuk mengimpor nilai.',
    actions: ['gradebook'],
    followUps: [
      'Bagaimana cara mengisi nilai satu per satu?',
      'Apa yang harus dilakukan jika nilai paste tidak sesuai kolom?',
    ],
  },
  {
    id: 'grade-validation',
    signals: [
      'nilai di luar batas',
      'nilai harus bilangan bulat',
      'validasi nilai',
      'nilai desimal',
      'angka nilai tidak valid',
      'jumlah absensi',
      'nilai maksimal 100',
    ],
    reply:
      'Periksa batas nilai berikut jika muncul pesan validasi:\n\n- **Keaktifan, Sikap, TP/KKTP, SLM, dan SAS**: bilangan bulat 0–100. Nilai kosong boleh dikosongkan untuk komponen yang belum dinilai.\n- **Sakit, Ijin, dan Alfa**: jumlah hari berupa bilangan bulat 0–365. Kosong pada absensi dianggap 0.\n- Kolom seperti **Hadir**, **Nilai Kehadiran**, **Rata-F**, **Rata-S**, dan **Akhir** dihitung otomatis; jangan tempel atau ketik nilai untuk kolom tersebut.\n\nKoreksi sel yang ditandai, pastikan tidak memakai koma desimal atau tulisan, lalu simpan kembali.',
    actions: ['gradebook'],
    followUps: [
      'Bagaimana cara menghitung Nilai Kehadiran?',
      'Mengapa Nilai Akhir belum muncul?',
    ],
  },
  {
    id: 'grade-semester',
    signals: [
      'ganti semester',
      'semester 1',
      'semester 2',
      'nilai semester berbeda',
      'nilai tidak muncul setelah ganti semester',
    ],
    reply:
      'Nilai Semester 1 dan Semester 2 disimpan terpisah.\n\n1. Pada **Input Nilai**, gunakan pilihan **Semester** di bagian filter atas tabel.\n2. Pilih semester yang akan diisi atau diperiksa.\n3. Jika tabel tampak kosong setelah mengganti semester, pastikan Anda memang memilih semester yang sebelumnya digunakan untuk menyimpan nilai.\n4. Isi dan simpan nilai pada semester yang benar. Mengubah semester tidak memindahkan nilai dari semester sebelumnya.\n\nPeriksa juga rombel dan mata pelajaran karena ketiganya menentukan data nilai yang ditampilkan.',
    actions: ['gradebook'],
    followUps: [
      'Bagaimana cara mengisi nilai dan menyimpannya?',
      'Bagaimana cara mencetak rapor semester tertentu?',
    ],
  },
  {
    id: 'grade-access',
    signals: [
      'tidak bisa mengisi nilai',
      'tidak bisa edit nilai',
      'nilai tidak bisa disimpan',
      'gak bisa update data nilai',
      'update data nilai',
      'gagal menyimpan nilai',
      'gagal simpan nilai',
      'permission denied',
      'izin ditolak',
      'kolom terkunci',
      'tidak bisa update nilai',
      'akses nilai',
    ],
    reply:
      'Jika kolom terkunci atau muncul **permission-denied/izin ditolak**, periksa akses dan simpanan cloud secara berurutan:\n\n1. Pastikan akun yang masuk benar dan email sudah diverifikasi.\n2. Pastikan pilihan **Kelas/Rombel**, **Mata Pelajaran**, dan **Semester** memang yang ingin diubah.\n3. Minta Admin membuka **Kelola Guru**, memilih akun Anda, lalu memastikan mata pelajaran dan rombel tersebut dicentang dan disimpan.\n4. Jika penugasan baru saja diubah, tekan **Sinkronkan Cloud** atau keluar lalu masuk kembali.\n5. Coba simpan satu kali lagi. Jika gagal, catat pesan kesalahan lengkap dan kapan masalah terjadi.\n\nGuru hanya dapat mengubah nilai mapel dan kelas yang sudah ditugaskan menjadi tanggung jawabnya. Jangan terus menekan simpan ketika muncul izin ditolak. Admin dapat memeriksa kembali akun, penugasan, dan sinkronisasi sekolah.',
    actions: ['teachers', 'gradebook'],
    followUps: [
      'Bagaimana Admin menugaskan mapel ke guru?',
      'Apa yang harus dicek jika masih muncul izin ditolak?',
    ],
  },
  {
    id: 'grade-locked',
    signals: ['tabel kosong', 'daftar siswa tidak muncul', 'siswa tidak muncul', 'kolom tidak muncul', 'kelas tidak tersedia', 'mapel tidak terlihat', 'tidak ada mata pelajaran'],
    reply:
      'Jika tabel siswa atau kolom nilai belum muncul, periksa pilihan kelas, mapel, dan penugasan akun:\n\n1. Pilih rombel yang memang memiliki siswa.\n2. Periksa apakah mapel tersedia untuk rombel tersebut.\n3. Guru: pastikan Admin sudah menetapkan mapel dan rombel di **Kelola Guru**. Jika guru membuat mapel sendiri, buka **Atur Mapel** dan pastikan kelasnya dipilih lalu simpan.\n4. Admin: periksa daftar siswa dan rombel di **Siswa**, lalu periksa cakupan kelas di **Atur Mapel**.\n5. Tekan **Sinkronkan Cloud** untuk memuat perubahan terbaru.\n\nKelas yang tidak bisa dipilih biasanya belum memiliki siswa atau bukan kelas tanggung jawab akun guru.',
    actions: ['gradebook', 'subjects'],
    followUps: [
      'Bagaimana cara menugaskan kelas ke guru?',
      'Bagaimana cara menambahkan siswa ke rombel?',
    ],
  },
  {
    id: 'grade-attendance',
    signals: [
      'rumus kehadiran',
      'nilai kehadiran dihitung',
      'hitung nilai hadir',
      'potongan sakit',
      'potongan ijin',
      'potongan alfa',
      'rumus absensi',
    ],
    reply:
      'Perhitungan kehadiran menggunakan jumlah hari efektif dan pengaturan potongan:\n\n- **Hadir** = hari efektif dikurangi jumlah hari Sakit + Ijin + Alfa. Hasil paling rendah 0.\n- **Potongan** = (Sakit × potongan Sakit) + (Ijin × potongan Ijin) + (Alfa × potongan Alfa).\n- **Nilai Kehadiran** = 100 dikurangi total potongan, dibatasi antara 0 dan 100.\n\nContoh: hari efektif 100, Sakit 1, Ijin 1, Alfa 1, dan tiap potongan 2 poin. Hadir menjadi 97 hari dan Nilai Kehadiran menjadi 94. Admin dapat memeriksa hari efektif dan nilai potongan di **Pengaturan**.',
    actions: ['gradebook', 'settings'],
    followUps: [
      'Bagaimana bobot kehadiran masuk ke Nilai Akhir?',
      'Bagaimana cara memperbaiki jumlah absensi?',
    ],
  },
  {
    id: 'grade-predikat',
    signals: [
      'arti predikat',
      'predikat A',
      'predikat B',
      'predikat C',
      'predikat D',
      'nilai 90 A',
      'predikat nilai akhir',
    ],
    reply:
      'Predikat dihitung otomatis dari **Nilai Akhir**:\n\n- **A – Sangat Baik**: nilai 90–100.\n- **B – Baik**: nilai 80–89.\n- **C – Cukup**: nilai 70–79.\n- **D – Perlu Bimbingan**: nilai di bawah 70.\n\nBatas KKM adalah pengaturan terpisah dari predikat. Karena itu siswa dapat memiliki predikat tertentu tetapi tetap perlu dibandingkan dengan KKM sekolah.',
    actions: ['gradebook', 'settings'],
    followUps: [
      'Bagaimana cara melihat siswa di bawah KKM?',
      'Bagaimana Nilai Akhir dihitung dari bobot?',
    ],
  },
  {
    id: 'grade-components',
    signals: [
      'arti tp',
      'arti kktp',
      'arti slm',
      'arti sas',
      'tujuan pembelajaran',
      'rata formatif',
      'nilai akhir dihitung',
      'rumus nilai',
      'bobot nilai',
      'komponen nilai',
      'tp',
      'kktp',
      'slm',
      'sas',
      'alfa',
      'sakit',
      'ijin',
      'izin',
    ],
    reply:
      'Berikut arti kolom dan cara membacanya:\n\n- **S, I, A**: jumlah hari Sakit, Ijin, dan Alfa. **Hadir** dihitung dari hari efektif dikurangi S + I + A (minimum 0). **Nilai Kehadiran** memakai potongan yang disetel Admin.\n- **Keaktifan** dan **Sikap**: nilai angka 0–100.\n- **TP**: Tujuan Pembelajaran. Jika TP memiliki satu KKTP, isi nilai langsung pada TP. Jika memiliki beberapa KKTP, isi **K1, K2, ...**; nilai TP dihitung dari rata-rata KKTP yang terisi.\n- **Rata-F**: rata-rata TP formatif yang sudah memiliki nilai.\n- **SLM**: Sumatif Lingkup Materi. **Rata-S** merangkum SLM yang diatur untuk mapel/tingkat tersebut.\n- **SAS**: Sumatif Akhir Semester, terpisah dari SLM.\n- **Akhir**: nilai berbobot dari Kehadiran, Keaktifan, Sikap, Formatif, Sumatif, dan SAS. Aplikasi menjumlahkan nilai komponen yang tersedia setelah dikalikan bobotnya, lalu membaginya dengan jumlah bobot komponen yang tersedia; hasil dibulatkan dan dibatasi 0–100. Komponen kosong tidak dianggap nilai nol.\n- **Pred**: predikat capaian A, B, C, atau D. Tombol **Rapor** membuka pratinjau rapor siswa.\n\nBobot diatur Admin pada **Pengaturan** dan total enam bobot harus 100%. Nilai kehadiran ikut dihitung setelah setidaknya satu komponen asesmen (Keaktifan, Sikap, Formatif, Sumatif, atau SAS) memiliki nilai.',
    actions: ['gradebook', 'settings'],
    followUps: [
      'Bagaimana cara mengubah jumlah TP dan KKTP?',
      'Bagaimana cara mengatur bobot nilai agar totalnya 100%?',
    ],
  },
  {
    id: 'grade-final-empty',
    signals: [
      'nilai akhir kosong',
      'nilai akhir tidak muncul',
      'akhir belum muncul',
      'predikat kosong',
      'nilai rapor tidak keluar',
      'mengapa nilai akhir kosong',
    ],
    reply:
      'Jika kolom **Akhir** atau **Pred** belum menampilkan hasil, periksa data dan pilihan yang menentukan perhitungan:\n\n1. Pastikan **Kelas/Rombel**, **Mata Pelajaran**, dan **Semester** yang dipilih benar.\n2. Isi setidaknya satu komponen penilaian: **Keaktifan**, **Sikap**, nilai TP/KKTP, SLM, atau SAS. Komponen yang masih kosong tidak dihitung sebagai nilai nol.\n3. Periksa apakah nilai masih berupa perubahan lokal. Tekan **Simpan Nilai**, konfirmasi, dan tunggu pemberitahuan berhasil.\n4. Minta Admin memeriksa bobot di **Pengaturan**. Total enam bobot harus 100%.\n5. Jika hanya absensi yang diisi, Nilai Akhir dapat tetap kosong sampai salah satu komponen penilaian tersebut memiliki nilai.\n\nJika angka sudah tersimpan tetapi hasil tetap tidak sesuai, catat mapel, rombel, semester, dan pesan yang terlihat agar Admin dapat memeriksanya.',
    actions: ['gradebook', 'settings'],
    followUps: [
      'Bagaimana rumus Nilai Akhir dan bobotnya?',
      'Bagaimana cara memastikan nilai tersimpan?',
    ],
  },
  {
    id: 'grade-final-zero',
    signals: [
      'nilai akhir nol',
      'nilai akhir jadi nol',
      'nilai akhir 0',
      'akhir menjadi 0',
      'hasil nilai akhir 0',
    ],
    reply:
      'Nilai Akhir 0 dapat berasal dari komponen asesmen yang memang bernilai 0 atau dari nilai yang tersimpan pada komponen yang digunakan. Periksa dulu sebelum mengubah data:\n\n1. Pastikan kelas, mapel, dan semester benar.\n2. Periksa nilai **TP/KKTP**, **SLM**, dan **SAS** pada baris siswa tersebut; angka 0 adalah nilai yang valid, berbeda dari sel kosong.\n3. Periksa nilai **Keaktifan** dan **Sikap**, serta bobot yang diatur Admin.\n4. Pastikan tidak ada perubahan yang belum disimpan dan data yang dilihat sudah tersinkron.\n\nJika angka 0 tidak sesuai dengan nilai yang dimasukkan, koreksi sel sumbernya, simpan nilai, lalu periksa kembali hasil perhitungan.',
    actions: ['gradebook', 'settings'],
    followUps: [
      'Mengapa Nilai Akhir belum muncul?',
      'Bagaimana rumus Nilai Akhir dihitung?',
    ],
  },
  {
    id: 'subject-template',
    signals: [
      'template mapel',
      'template mata pelajaran',
      'muat template mapel',
      'sembilan mapel',
      'mapel standar',
      'daftar mata pelajaran sd',
    ],
    reply:
      'Jika daftar mata pelajaran masih kosong, Admin dapat memulai dari template:\n\n1. Buka **Atur Mapel**.\n2. Jika tersedia, tekan **Muat Template Mapel SD**. Template menyediakan mata pelajaran umum seperti PAI, Pendidikan Pancasila, Bahasa Indonesia, Matematika, IPAS, PJOK, Seni Budaya, Bahasa Inggris, dan Muatan Lokal.\n3. Periksa nama, kode, guru, dan rombel tiap mapel. Sesuaikan template dengan kebutuhan sekolah.\n4. Atur TP, KKTP, dan SLM untuk tingkat kelas yang sesuai.\n5. Tekan **Simpan Pengaturan Mapel** dan konfirmasi.\n\nTemplate hanya membantu menyiapkan daftar awal. Pastikan penugasan guru dan rombel sudah benar sebelum guru mengisi nilai.',
    actions: ['subjects'],
    followUps: [
      'Bagaimana cara mengatur TP, KKTP, dan SLM?',
      'Bagaimana cara menetapkan mapel kepada guru?',
    ],
  },
  {
    id: 'subject-per-grade',
    signals: [
      'tp tiap kelas',
      'tp per kelas',
      'pengaturan mapel tiap tingkat',
      'jumlah tp berbeda',
      'kktp berbeda',
      'samakan ke semua tingkat',
    ],
    reply:
      'Pengaturan TP/KKTP/SLM dapat berbeda untuk tiap tingkat kelas:\n\n1. Buka **Atur Mapel**, lalu pilih mapel yang akan diatur.\n2. Di bagian pengaturan tingkat, pilih tab **Kelas 1** sampai **Kelas 6**.\n3. Atur jumlah TP (1–10), SLM (0–8), dan KKTP (1–8 untuk setiap TP) pada tingkat yang dipilih.\n4. Isi label/deskripsi TP jika diperlukan. Jika ingin memakai pengaturan yang sama di semua kelas, gunakan **Samakan ke Semua Tingkat**.\n5. Periksa kembali tiap tingkat, lalu tekan **Simpan Pengaturan Mapel** dan konfirmasi.\n\nPerubahan konfigurasi menentukan kolom penilaian yang tampil untuk mapel dan kelas tersebut.',
    actions: ['subjects'],
    followUps: [
      'Bagaimana cara menambah mata pelajaran baru?',
      'Apa arti TP, KKTP, dan SLM?',
    ],
  },
  {
    id: 'subject-setup',
    signals: [
      'tambah mapel',
      'menambah mata pelajaran',
      'mata pelajaran baru',
      'buat mapel',
      'atur mapel',
      'jumlah tp',
      'jumlah kktp',
      'jumlah slm',
      'rombel mapel',
      'simpan pengaturan mapel',
    ],
    reply:
      'Untuk membuat atau mengatur mata pelajaran:\n\n1. Buka **Atur Mapel**. Guru dapat memilih **Buat / Atur Mapel Saya** jika tombol tersebut tersedia.\n2. Pilih mapel dari daftar atau tekan **Tambah Mapel**.\n3. Lengkapi **Nama Mata Pelajaran**, **Kode Singkat**, dan nama guru.\n4. Pilih kelas/rombel yang diajar.\n5. Atur jumlah TP (1–10), KKTP untuk setiap TP (1–8), dan SLM (0–8) pada pengaturan tingkat kelas.\n6. Tekan **Simpan Pengaturan Mapel** atau **Simpan Perubahan**, lalu konfirmasi.\n\nJika mapel harus digunakan oleh guru lain, Admin juga perlu menetapkan mapel dan kelas itu di **Kelola Guru**.',
    actions: ['subjects', 'teachers'],
    followUps: [
      'Bagaimana cara memilih semua rombel?',
      'Kenapa mapel yang dibuat belum muncul di Input Nilai?',
    ],
  },
  {
    id: 'student-import',
    signals: [
      'impor siswa',
      'mengimpor siswa',
      'mengimpor daftar siswa',
      'import siswa',
      'impor excel',
      'unggah excel siswa',
      'template siswa',
      'daftar siswa excel',
    ],
    reply:
      'Untuk mengimpor daftar siswa dari Excel:\n\n1. Masuk sebagai Admin, lalu buka **Siswa**.\n2. Pada bagian impor XLSX, tekan **Template XLSX** untuk melihat format kolom yang disediakan.\n3. Tekan **Pilih File XLSX**, pilih berkas, lalu periksa pratinjau.\n4. Pilih **Ganti seluruh data siswa** jika mengganti daftar lama, atau **Gabung dengan data siswa saat ini** jika menambahkan/memperbarui data.\n5. Tekan **Terapkan Impor** dan konfirmasi.\n\nPastikan data rombel dan nomor induk terisi benar sebelum menerapkan impor.',
    actions: ['students'],
    followUps: [
      'Bagaimana cara menambahkan satu siswa secara manual?',
      'Apa bedanya Ganti dan Gabung saat impor?',
    ],
  },
  {
    id: 'student-import-help',
    signals: [
      'impor siswa gagal',
      'impor gagal',
      'excel siswa gagal impor',
      'file excel siswa gagal impor',
      'format impor siswa',
      'excel siswa ditolak',
      'baris impor tidak masuk',
    ],
    reply:
      'Jika data Excel tidak dapat diterapkan atau sebagian baris tidak masuk, hentikan dulu dan periksa pratinjau sebelum mengulangi impor:\n\n1. Unduh **Template XLSX** dari menu **Siswa** agar nama dan susunan kolom sesuai.\n2. Pastikan setiap baris memiliki data penting seperti nomor induk, nama, jenis kelamin, dan rombel; rapikan baris kosong di antara data.\n3. Periksa pilihan **Ganti seluruh data siswa** atau **Gabung dengan data siswa saat ini**. Pilihan Ganti akan menggantikan daftar yang ada, sedangkan Gabung mempertahankan daftar lama dan memasukkan data baru/perubahan.\n4. Baca pratinjau dan pemberitahuan validasi. Jangan tekan **Terapkan Impor** jika kelas atau isi data belum benar.\n5. Setelah diperbaiki, pilih berkas kembali, periksa pratinjau, lalu terapkan dan konfirmasi.\n\nSimpan salinan berkas asli sebelum impor. Jika aplikasi menampilkan pesan khusus, gunakan pesan itu untuk menentukan baris/kolom yang perlu diperbaiki.',
    actions: ['students'],
    followUps: [
      'Apa bedanya Ganti dan Gabung saat impor?',
      'Bagaimana cara mengimpor daftar siswa dari CSV?',
    ],
  },
  {
    id: 'student-manage',
    signals: [
      'tambah siswa',
      'edit siswa',
      'hapus siswa',
      'ubah nama siswa',
      'siswa pindah',
      'tombol tambah siswa',
    ],
    reply:
      'Pengelolaan daftar siswa dilakukan oleh Admin:\n\n1. Buka menu **Siswa**.\n2. Pilih rombel yang benar.\n3. Untuk siswa baru, isi rombel, nomor induk, nama, dan jenis kelamin pada formulir **Tambah Murid Baru**, lalu tekan **Tambah**.\n4. Untuk mengubah data, gunakan ikon pensil di baris siswa.\n5. Untuk menghapus siswa yang sudah tidak digunakan, gunakan ikon tempat sampah dan periksa konfirmasi sebelum melanjutkan.\n\nGuru biasa dapat melihat daftar siswa, tetapi tidak dapat menambah, mengubah, atau menghapusnya.',
    actions: ['students'],
    followUps: [
      'Bagaimana cara impor siswa dari Excel?',
      'Bagaimana cara mengunduh rekap nilai siswa?',
    ],
  },
  {
    id: 'student-csv',
    signals: [
      'impor csv',
      'file csv',
      'absensi csv',
      'tempel csv',
      'format csv',
      'siswa csv',
      'murid csv',
    ],
    reply:
      'Admin dapat mengimpor daftar murid beserta absensi melalui CSV dari menu **Siswa**:\n\n1. Siapkan kolom dengan urutan **No, Nomor Induk, Nama Murid, JK, S, I, A**.\n2. Pilih file lewat **Pilih File CSV**, atau tempel isi CSV ke kotak teks. Contoh satu baris: `1,262701001,NAMA SISWA,L,0,0,0`.\n3. Pilih rombel tujuan yang benar.\n4. Tekan **Impor ke Kelas [Rombel]** dan periksa pemberitahuan hasilnya.\n\nFitur impor CSV ini khusus Admin. Periksa kembali nomor induk, jenis kelamin, rombel, dan angka absensi sebelum mengimpor.',
    actions: ['students'],
    followUps: [
      'Bagaimana cara mengimpor siswa dari Excel?',
      'Bagaimana cara menambahkan satu siswa secara manual?',
    ],
  },
  {
    id: 'report',
    signals: [
      'cetak rapor',
      'unduh rapor',
      'unduh pdf',
      'rapor pdf',
      'pdf kelas',
      'rapor satu siswa',
      'rapor seluruh kelas',
      'cetak satu kelas',
    ],
    reply:
      'Untuk melihat atau mencetak rapor:\n\n1. Buka **Rapor PDF**.\n2. Pilih **Kelas/Rombel** dan **Semester**.\n3. Cari lalu pilih nama siswa pada daftar di sebelah kiri.\n4. Gunakan **Cetak / Print** untuk mencetak atau memilih simpan sebagai PDF.\n5. Untuk berkas khusus, pilih **Unduh PDF Siswa**. Untuk satu kelas, gunakan **PDF Kelas [Rombel]**.\n\nSebelum mencetak satu kelas, pastikan rombel dan semester sudah benar.',
    actions: ['rapor'],
    followUps: [
      'Bagaimana cara mengisi catatan wali kelas?',
      'Bagaimana cara mengunduh rekap nilai Excel?',
    ],
  },
  {
    id: 'report-note',
    signals: ['catatan wali', 'ekstrakurikuler', 'ekskul', 'predikat ekskul', 'simpan catatan'],
    reply:
      'Catatan wali kelas dan ekstrakurikuler diisi dari menu **Rapor PDF**:\n\n1. Pilih kelas, semester, lalu pilih siswa.\n2. Gulir ke bagian **Ekstrakurikuler & Catatan Wali Kelas** di bawah pratinjau rapor.\n3. Isi kegiatan ekstrakurikuler. Jika nama kegiatan diisi, pilih juga **Predikat**.\n4. Tulis **Catatan Wali Kelas** (maksimal 600 karakter).\n5. Tekan **Simpan Catatan** dan konfirmasi.\n\nSetelah tersimpan, periksa kembali pratinjau rapor siswa tersebut.',
    actions: ['rapor'],
    followUps: [
      'Bagaimana cara mencetak rapor setelah menyimpan catatan?',
      'Di mana mengubah nama wali kelas?',
    ],
  },
  {
    id: 'report-signature',
    signals: [
      'nama kepala sekolah di rapor',
      'nama wali kelas di rapor',
      'nip kepala sekolah',
      'tanggal rapor',
      'tanggal rapor di bagian bawah',
      'tanda tangan rapor',
      'wali kelas rombel lain',
    ],
    reply:
      'Nama Kepala Sekolah, NIP, tanggal rapor, dan Wali Kelas diatur melalui **Pengaturan** oleh Admin:\n\n1. Buka **Pengaturan** dan gulir ke bagian identitas/tanda tangan rapor.\n2. Isi nama Kepala Sekolah, NIP, dan tanggal rapor.\n3. Untuk mengganti Wali Kelas, pilih rombel pada pilihan kecil di samping label **Wali Kelas**, lalu isi namanya.\n4. Ulangi untuk rombel lain yang perlu diperbarui.\n5. Tekan **Simpan Pengaturan** di bagian bawah halaman dan konfirmasi.\n\nSetelah tersimpan, buka **Rapor PDF** dan periksa bagian bawah pratinjau. Jika belum berubah, sinkronkan ulang dan pastikan semester serta siswa yang dipilih benar.',
    actions: ['settings', 'rapor'],
    followUps: [
      'Bagaimana cara mengubah wali kelas untuk rombel lain?',
      'Bagaimana cara mencetak rapor satu kelas?',
    ],
  },
  {
    id: 'analytics',
    signals: [
      'analisis nilai',
      'remedial',
      'di bawah kkm',
      'nilai terendah',
      'tp paling lemah',
      'tp paling rendah',
      'slm paling rendah',
      'tujuan pembelajaran paling rendah',
      'materi paling rendah',
      'ekspor csv',
      'mengunduh hasil analisis',
      'hasil analisis',
      'buka rapor dari analisis',
      'grafik nilai',
    ],
    reply:
      'Menu **Analisis Nilai** membantu memeriksa capaian siswa:\n\n1. Pilih mapel, tingkat kelas, rombel, dan semester pada filter di bagian atas.\n2. Periksa ringkasan rata-rata, ketuntasan KKM, peringkat, dan daftar siswa yang perlu perhatian/remedial.\n3. Gunakan analisis TP, SLM, dan SAS untuk melihat bagian yang nilainya relatif rendah.\n4. Tekan **Ekspor CSV** untuk mengunduh hasil analisis.\n5. Klik nama siswa pada tabel jika ingin langsung membuka rapornya.\n\nJika hasil terlihat kosong, pastikan filter yang dipilih memiliki siswa dan nilai yang sudah disimpan.',
    actions: ['analytics'],
    followUps: [
      'Bagaimana cara melihat siswa di bawah KKM?',
      'Bagaimana cara membuka rapor dari daftar analisis?',
    ],
  },
  {
    id: 'analytics-remedial',
    signals: [
      'daftar remedial',
      'siswa remedial',
      'belum tuntas',
      'siswa di bawah kkm',
      'nilai di bawah kkm',
      'lulus kkm',
    ],
    reply:
      'Untuk melihat siswa yang belum mencapai KKM:\n\n1. Buka **Analisis Nilai**.\n2. Pilih mapel, tingkat kelas, rombel, dan semester yang ingin diperiksa.\n3. Lihat ringkasan ketuntasan dan bagian daftar siswa yang berada di bawah KKM.\n4. Pastikan KKM yang tampil sesuai pengaturan sekolah dan nilai siswa sudah disimpan.\n5. Klik nama siswa untuk membuka rapor jika ingin memeriksa datanya.\n\nNilai yang sama dapat terlihat berbeda statusnya jika KKM atau filter mapel/semester berbeda.',
    actions: ['analytics'],
    followUps: [
      'Bagaimana cara mengubah KKM?',
      'Bagaimana cara mengekspor laporan analisis?',
    ],
  },
  {
    id: 'settings',
    signals: [
      'pengaturan sekolah',
      'nama sekolah',
      'tahun ajaran',
      'kepala sekolah',
      'wali kelas',
      'tanggal rapor',
      'hari efektif',
      'kkm',
    ],
    reply:
      'Pengaturan sekolah hanya dapat diubah oleh Admin:\n\n1. Buka **Pengaturan**.\n2. Isi identitas sekolah, tahun ajaran, alamat, data Kepala Sekolah, tanggal rapor, serta nama Wali Kelas sesuai kebutuhan.\n3. Atur **Jumlah Hari Efektif** (1–365), potongan kehadiran (0–20), KKM (0–100), dan bobot nilai.\n4. Pastikan jumlah enam bobot penilaian tepat 100%.\n5. Tekan **Simpan Pengaturan** di bagian bawah, lalu konfirmasi.\n\nJika tombol simpan tidak tersedia, akun kemungkinan bukan Admin. Minta Admin sekolah melakukan perubahan.',
    actions: ['settings'],
    followUps: [
      'Bagaimana cara mengatur bobot nilai tepat 100%?',
      'Apa bedanya mengosongkan data lokal dan reset cloud?',
    ],
  },
  {
    id: 'settings-save-help',
    signals: [
      'pengaturan kembali awal',
      'pengaturan tidak tersimpan',
      'pengaturan balik lagi',
      'pengaturan sekolah balik lagi',
      'pengaturan sekolah kembali',
      'setelan sekolah balik lagi',
      'setelah refresh pengaturan',
      'setting balik lagi',
      'setting tidak tersimpan',
      'perubahan pengaturan hilang',
    ],
    reply:
      'Jika pengaturan kembali seperti semula setelah halaman dimuat ulang, pastikan penyimpanan benar-benar selesai:\n\n1. Masuk dengan akun Admin yang benar.\n2. Buka **Pengaturan**, lakukan perubahan, lalu tekan **Simpan Pengaturan** di bagian bawah halaman.\n3. Baca kotak konfirmasi dan tunggu pemberitahuan bahwa penyimpanan berhasil. Jangan muat ulang atau berpindah halaman sebelum proses selesai.\n4. Jika muncul pesan gagal atau izin ditolak, catat teks pesannya, pastikan koneksi internet stabil, lalu coba lagi.\n5. Tekan **Sinkronkan Cloud**, muat ulang setelah ada konfirmasi berhasil, lalu periksa kembali nilai yang disimpan.\n\nJangan gunakan **Reset Semua Data Cloud** untuk memperbaiki setelan yang tidak tersimpan. Jika tetap kembali, minta Admin memeriksa akun sekolah yang sedang aktif dan kirimkan pesan kesalahan lengkap.',
    actions: ['settings'],
    followUps: [
      'Di mana tombol Simpan Pengaturan?',
      'Bagaimana cara memastikan data berhasil tersimpan?',
    ],
  },
  {
    id: 'weights',
    signals: [
      'bobot tepat 100',
      'total bobot',
      'bobot nilai',
      'persentase nilai',
      'kkm dan bobot',
      'tombol simpan pengaturan',
      'profil sekolah dan bobot',
      'simpan profil sekolah',
      'profil sekolah bobot nilai',
    ],
    reply:
      'Total enam bobot nilai akhir harus tepat 100% sebelum pengaturan bisa disimpan.\n\n1. Buka **Pengaturan**.\n2. Atur bobot **Kehadiran**, **Keaktifan**, **Sikap**, **Formatif**, **Sumatif**, dan **SAS**.\n3. Jumlahkan keenam angka tersebut. Contoh: 10 + 10 + 10 + 30 + 20 + 20 = 100.\n4. Jika jumlah belum 100%, sesuaikan salah satu atau beberapa bobot.\n5. Atur **KKM** antara 0–100, tekan **Simpan Pengaturan**, lalu konfirmasi.\n\nPerubahan bobot memengaruhi perhitungan nilai akhir rapor.',
    actions: ['settings'],
    followUps: [
      'Bagaimana cara melihat rumus nilai akhir?',
      'Mengapa tombol Simpan Pengaturan belum aktif?',
    ],
  },
  {
    id: 'reset-data',
    signals: ['kosongkan data lokal', 'reset cloud', 'hapus semua data', 'reset semua data', 'data lokal vs cloud'],
    reply:
      'Kedua tombol reset berbeda dan perlu dipilih dengan hati-hati:\n\n- **Kosongkan Data Lokal** hanya membersihkan salinan sementara pada perangkat ini. Data yang sudah tersimpan di cloud tidak dihapus.\n- **Reset Semua Data Cloud** menghapus data sekolah di cloud, termasuk siswa, mapel, nilai, dan catatan. Tindakan ini hanya untuk Admin dan memerlukan konfirmasi khusus.\n\nJika hanya ingin memuat data terbaru, jangan gunakan tombol reset. Gunakan **Sinkronkan Cloud**. Jika tidak yakin, jangan lanjutkan reset cloud dan hubungi Admin sekolah.',
    actions: ['settings'],
    followUps: [
      'Bagaimana cara menyinkronkan data terbaru?',
      'Apakah nilai yang sudah tersimpan di cloud aman?',
    ],
  },
  {
    id: 'teacher-assignment',
    signals: ['tugaskan guru', 'penugasan guru', 'mapel ke guru', 'kelas ke guru', 'kelola guru', 'akses guru'],
    reply:
      'Admin dapat menetapkan tanggung jawab guru dari **Kelola Guru**:\n\n1. Buka **Kelola Guru**.\n2. Pilih nama akun guru pada daftar di sebelah kiri.\n3. Centang mata pelajaran yang menjadi tanggung jawabnya.\n4. Pilih kelas/rombel yang boleh dikelola.\n5. Tekan tombol simpan penugasan dan tunggu pemberitahuan berhasil.\n6. Minta guru menekan **Sinkronkan Cloud** atau masuk kembali agar daftar terbaru dimuat.\n\nGuru hanya dapat mengisi nilai pada mata pelajaran dan rombel yang ditugaskan, kecuali Admin.',
    actions: ['teachers'],
    followUps: [
      'Kenapa nama guru belum muncul di daftar?',
      'Kenapa guru mendapat pesan izin ditolak?',
    ],
  },
  {
    id: 'teacher-save',
    signals: [
      'simpan penugasan guru',
      'menyimpan penugasan guru',
      'simpan tugas guru',
      'menyegarkan daftar guru',
      'muat ulang daftar guru',
    ],
    reply:
      'Untuk menyimpan penugasan dan memuat daftar guru terbaru:\n\n1. Admin membuka **Kelola Guru** dan memilih akun guru.\n2. Centang mapel serta kelas/rombel yang menjadi tanggung jawab akun tersebut.\n3. Tekan tombol simpan penugasan dan tunggu pemberitahuan berhasil.\n4. Untuk memperbarui daftar akun guru, tekan tombol segarkan di bagian atas daftar.\n5. Minta guru menekan **Sinkronkan Cloud** atau masuk kembali agar penugasan terbaru dimuat.\n\nJika tombol segarkan belum menampilkan akun baru, pastikan guru sudah mendaftar, memverifikasi email, dan masuk ke aplikasi menggunakan akun yang benar.',
    actions: ['teachers'],
    followUps: [
      'Bagaimana cara menetapkan mapel dan rombel ke guru?',
      'Kenapa akun guru belum muncul di daftar?',
    ],
  },
  {
    id: 'role-guide',
    signals: [
      'beda akses admin guru',
      'perbedaan admin dan guru',
      'hak akses guru dan admin',
      'fitur admin guru',
      'kenapa menu admin tidak ada',
      'kenapa tidak bisa tambah siswa',
    ],
    reply:
      'Peran menentukan menu dan perubahan data yang boleh dilakukan:\n\n- **Admin** mengelola pengaturan sekolah, daftar siswa, mata pelajaran, penugasan guru, dan fitur Panel Admin.\n- **Guru** mengisi nilai serta melihat data untuk mapel dan rombel tanggung jawabnya. Guru tidak dapat mengubah daftar siswa atau pengaturan sekolah.\n- Menu **Kelola Guru** dan **Panel Admin** hanya muncul untuk Admin.\n\nJika seharusnya menjadi Admin tetapi menu tersebut tidak terlihat, pastikan masuk dengan akun yang benar lalu minta Admin utama memeriksa akses akun. Jika perlu menambah atau mengubah siswa, minta Admin sekolah melakukannya.',
    actions: ['settings', 'teachers', 'admin'],
    followUps: [
      'Bagaimana cara menugaskan mapel kepada guru?',
      'Bagaimana cara menambah atau mengimpor siswa?',
    ],
  },
  {
    id: 'teacher-missing',
    signals: [
      'guru belum muncul',
      'akun guru belum muncul',
      'nama guru tidak muncul',
      'akun guru tidak ada',
      'daftar guru kosong',
      'guru tidak ada di daftar',
      'guru baru',
    ],
    reply:
      'Jika akun guru belum muncul di **Kelola Guru**:\n\n1. Pastikan guru sudah mendaftar dan memverifikasi email.\n2. Minta guru masuk ke aplikasi setidaknya satu kali agar akun terdaftar pada sekolah.\n3. Pada **Kelola Guru**, tekan tombol segarkan daftar guru.\n4. Jika akun masih belum muncul, pastikan guru masuk dengan email yang benar dan akun tersebut berada pada sekolah yang sama.\n\nSetelah akun tampil, Admin dapat menetapkan mata pelajaran dan rombelnya.',
    actions: ['teachers'],
    followUps: [
      'Bagaimana cara menetapkan mapel dan kelas?',
      'Apa yang perlu dilakukan guru setelah ditugaskan?',
    ],
  },
  {
    id: 'admin-ledger',
    signals: ['panel admin', 'leger nilai', 'edit cepat nilai', 'nilai lintas mapel', 'ubah nilai admin'],
    reply:
      'Di **Panel Admin**, Admin dapat melihat **Leger Nilai Lintas Mapel** untuk memeriksa nilai siswa dari beberapa mata pelajaran.\n\n1. Buka **Panel Admin**.\n2. Pilih kelas atau gunakan pencarian untuk menemukan siswa.\n3. Klik sel nilai yang ingin diperiksa atau diedit.\n4. Untuk mengisi nilai melalui tabel utama, gunakan tindakan membuka **Input Nilai**.\n\nPastikan perubahan yang dibuat sudah divalidasi dan disimpan sebelum meninggalkan halaman.',
    actions: ['admin', 'gradebook'],
    followUps: [
      'Bagaimana cara memberi guru akses Admin?',
      'Bagaimana cara mencari siswa di Panel Admin?',
    ],
  },
  {
    id: 'admin-access',
    signals: ['tambah admin', 'admin baru', 'angkat admin', 'uid firebase', 'cabut akses admin'],
    reply:
      'Admin utama dapat mengelola akses Admin tambahan dari **Panel Admin**:\n\n1. Pastikan pengguna sudah memiliki akun dan berikan UID akun Firebase serta email Google yang benar.\n2. Buka **Panel Admin**, lalu cari bagian **Tambah Admin Tambahan (via UID Firebase)**.\n3. Isi **UID Pengguna Firebase**, **Email Google**, dan **Nama Lengkap Admin**.\n4. Tekan tombol tambah dan periksa pesan hasilnya.\n5. Untuk mencabut akses, pilih Admin pada daftar lalu gunakan tindakan **Cabut Akses** dan konfirmasi.\n\nBerikan akses Admin hanya kepada orang yang memang dipercaya mengelola seluruh data sekolah.',
    actions: ['admin'],
    followUps: [
      'Apa bedanya akses Admin dan Guru?',
      'Bagaimana cara menetapkan mapel kepada guru?',
    ],
  },
  {
    id: 'sync',
    signals: [
      'sinkronkan cloud',
      'menyinkronkan cloud',
      'sinkronisasi cloud',
      'data tidak tersimpan',
      'nilai kembali',
      'data kembali lama',
      'perubahan hilang',
      'muat ulang data',
      'offline',
      'memastikan nilai tersimpan',
      'tersimpan tidak hilang',
      'sudah tersimpan',
    ],
    reply:
      'Jika perubahan tampak hilang atau data belum terbaru:\n\n1. Periksa apakah Anda sudah menekan tombol **Simpan** dan mengonfirmasi penyimpanan.\n2. Pastikan ada pemberitahuan berhasil, bukan pesan gagal atau izin ditolak.\n3. Periksa koneksi internet, lalu tekan **Sinkronkan Cloud** di bagian atas aplikasi.\n4. Pastikan Anda masuk dengan akun dan sekolah yang benar.\n5. Untuk nilai, pastikan jumlah perubahan sudah nol setelah berhasil disimpan.\n\nJangan memilih **Reset Semua Data Cloud** untuk mengatasi masalah sinkronisasi. Jika tetap kembali, simpan teks kesalahan yang tampil dan minta Admin memeriksa akses akun.',
    actions: ['gradebook', 'settings'],
    followUps: [
      'Apa yang harus dilakukan jika muncul izin ditolak?',
      'Bagaimana cara memastikan nilai sudah tersimpan?',
    ],
  },
  {
    id: 'export',
    signals: ['unduh excel', 'ekspor excel', 'rekap excel', 'xlsx nilai', 'cetak rekap pdf', 'ekspor rekap'],
    reply:
      'Ekspor tersedia di beberapa halaman sesuai kebutuhan:\n\n- Untuk nilai satu mapel dan satu kelas, buka **Input Nilai**, pilih kelas/mapel, lalu gunakan **Unduh XLSX** atau **Cetak Rekap PDF** di atas tabel.\n- Untuk rekap seluruh siswa, buka **Siswa** atau **Rapor PDF** dan gunakan tombol ekspor/rekap Excel.\n- Untuk laporan capaian dan analisis, buka **Analisis Nilai** lalu tekan **Ekspor CSV**.\n- Untuk rapor per siswa atau satu kelas, buka **Rapor PDF** dan pilih **Unduh PDF Siswa** atau **PDF Kelas [Rombel]**.',
    actions: ['gradebook', 'students', 'rapor'],
    followUps: [
      'Bagaimana cara mencetak rapor satu kelas?',
      'Bagaimana cara mengimpor siswa dari Excel?',
    ],
  },
  {
    id: 'teacher-name',
    signals: ['nama guru', 'gelar guru', 's p d', 'm p d', 'nama wali kelas'],
    reply:
      'Nama guru dan gelar dapat diatur pada **Atur Mapel** untuk guru mata pelajaran, atau pada **Pengaturan** untuk nama Wali Kelas dan Kepala Sekolah.\n\n1. Buka menu yang sesuai.\n2. Pilih mapel atau rombel yang ingin diperbarui.\n3. Ubah nama pada kolom nama guru, Wali Kelas, atau Kepala Sekolah.\n4. Tekan tombol **Simpan** yang tersedia dan konfirmasi.\n\nPenulisan gelar guru pada pengaturan mapel dapat dirapikan otomatis oleh aplikasi.',
    actions: ['subjects', 'settings'],
    followUps: [
      'Bagaimana cara mengubah wali kelas untuk rombel lain?',
      'Bagaimana cara menetapkan guru ke rombel?',
    ],
  },
];

const STOP_WORDS = new Set([
  'apa',
  'bagaimana',
  'cara',
  'dong',
  'di',
  'dan',
  'dari',
  'dengan',
  'gimana',
  'harus',
  'ini',
  'itu',
  'ke',
  'kenapa',
  'kok',
  'menu',
  'mau',
  'mohon',
  'ingin',
  'saya',
  'sih',
  'tolong',
  'setelah',
  'tidak',
  'untuk',
  'yang',
]);

const PHRASE_ALIASES: Array<[RegExp, string]> = [
  [/\b(?:mata pelajaran|mata mapel)\b/g, 'mapel'],
  [/\b(?:daftar murid|data murid|peserta didik|anak didik|siswa siswi)\b/g, 'siswa'],
  [/\b(?:rombongan belajar|kelompok belajar|rombel kelas)\b/g, 'rombel'],
  [/\b(?:rapot|raport|buku rapor|laporan hasil belajar)\b/g, 'rapor'],
  [/\b(?:setelan|setting|settings|konfigurasi|configuration|config)\b/g, 'pengaturan'],
  [/\b(?:kata sandi|password|passwd)\b/g, 'sandi'],
  [/\b(?:sign in|signin|log in|login)\b/g, 'masuk'],
  [/\b(?:sign out|signout|log out|logout)\b/g, 'keluar'],
  [/\b(?:permission denied|access denied)\b/g, 'izin ditolak'],
  [/\b(?:presensi|absensi|absen|attendance)\b/g, 'kehadiran'],
  [/\b(?:semua kelas|seluruh rombel)\b/g, 'seluruh kelas'],
  [/\b(?:satu rombel)\b/g, 'satu kelas'],
  [/\b(?:muat ulang|reload|refreshed|refresh)\b/g, 'refresh'],
  [/\b(?:xlsx|xls)\b/g, 'excel'],
  [/\b(?:mengapa|knp)\b/g, 'kenapa'],
  [/\b(?:skor nilai|angka nilai)\b/g, 'nilai'],
  [/\b(?:kepsek|kasek)\b/g, 'kepala sekolah'],
  [/\b(?:gak|nggak|enggak|ngga|ga|gk|ndak)\b/g, 'tidak'],
  [/\b(?:gmn|gimana)\b/g, 'bagaimana'],
  [/\b(?:blm|belom)\b/g, 'belum'],
  [/\b(?:sdh|udah)\b/g, 'sudah'],
  [/\b(?:tdk)\b/g, 'tidak'],
  [/\b(?:ngeprint|nge print|mengeprint|printing|print)\b/g, 'cetak'],
  [/\b(?:download|donwload)\b/g, 'unduh'],
  [/\b(?:upload)\b/g, 'impor'],
  [/\b(?:import)\b/g, 'impor'],
  [/\b(?:export)\b/g, 'ekspor'],
  [/\b(?:verif)\b/g, 'verifikasi'],
  [/\b(?:izin)\b/g, 'ijin'],
  [/\b(?:murid|muridnya)\b/g, 'siswa'],
];

const TOKEN_ALIASES: Record<string, string> = {
  akun: 'akun',
  bikin: 'buat',
  buatkan: 'buat',
  dibuat: 'buat',
  angka: 'nilai',
  diatur: 'atur',
  diubah: 'ubah',
  diganti: 'ubah',
  diperbaiki: 'perbaiki',
  diupdate: 'ubah',
  diunduh: 'unduh',
  diisi: 'isi',
  diimpor: 'impor',
  dihapus: 'hapus',
  dimasukkan: 'masuk',
  disimpan: 'simpan',
  ditambahkan: 'tambah',
  ditampilkan: 'tampil',
  error: 'gagal',
  enggak: 'tidak',
  failed: 'gagal',
  gagal: 'gagal',
  ngecek: 'cek',
  mengecek: 'cek',
  hapuskan: 'hapus',
  hilangnya: 'hilang',
  ilang: 'hilang',
  isikan: 'isi',
  mengatur: 'atur',
  mengonfigurasi: 'atur',
  mengedit: 'edit',
  menghapus: 'hapus',
  mengganti: 'ubah',
  mengimpor: 'impor',
  mengisi: 'isi',
  memasukkan: 'masuk',
  masukkan: 'masuk',
  mengubah: 'ubah',
  mengunduh: 'unduh',
  memperbaiki: 'perbaiki',
  menambahkan: 'tambah',
  menyetel: 'atur',
  mendaftar: 'daftar',
  menginput: 'input',
  mengimport: 'impor',
  mengupdate: 'ubah',
  menyimpan: 'simpan',
  mengekspor: 'ekspor',
  mencetak: 'cetak',
  menilai: 'nilai',
  merubah: 'ubah',
  ngatur: 'atur',
  ngisi: 'isi',
  nginput: 'input',
  nambah: 'tambah',
  nambahin: 'tambah',
  ngehapus: 'hapus',
  ngeprint: 'cetak',
  ngubah: 'ubah',
  perbaikan: 'perbaiki',
  perbaiki: 'perbaiki',
  mencari: 'cari',
  pelajaran: 'mapel',
  pengajar: 'guru',
  muncul: 'tampil',
  nyimpen: 'simpan',
  pengaturan: 'pengaturan',
  perubahan: 'ubah',
  rapot: 'rapor',
  raport: 'rapor',
  rapornya: 'rapor',
  revisi: 'ubah',
  rubah: 'ubah',
  save: 'simpan',
  saved: 'simpan',
  saving: 'simpan',
  siswanya: 'siswa',
  simpannya: 'simpan',
  tersimpan: 'simpan',
  tampilkan: 'tampil',
  terlihat: 'tampil',
  terhapus: 'hapus',
  terkunci: 'kunci',
  unggah: 'impor',
  update: 'ubah',
  updated: 'ubah',
  updating: 'ubah',
  nilaiya: 'nilai',
  skor: 'nilai',
  submit: 'simpan',
  setel: 'atur',
  setelan: 'pengaturan',
  diaturkan: 'atur',
  rubahnya: 'ubah',
  ngerubah: 'ubah',
  benerin: 'perbaiki',
  betulin: 'perbaiki',
  alpha: 'alfa',
  classes: 'kelas',
  classroom: 'rombel',
  classrooms: 'rombel',
  mark: 'nilai',
  marks: 'nilai',
  pupil: 'siswa',
  pupils: 'siswa',
  report: 'rapor',
  reports: 'rapor',
  score: 'nilai',
  scores: 'nilai',
  subject: 'mapel',
  subjects: 'mapel',
  student: 'siswa',
  students: 'siswa',
  teacher: 'guru',
  teachers: 'guru',
};

function normalizeQuestion(question: string): string {
  let normalized = question
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  for (const [pattern, replacement] of PHRASE_ALIASES) {
    normalized = normalized.replace(pattern, replacement);
  }

  return normalized
    .split(' ')
    .map((word) => TOKEN_ALIASES[word] || word)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isWithinOneEdit(left: string, right: string): boolean {
  if (left === right) return true;
  if (Math.abs(left.length - right.length) > 1) return false;

  let leftIndex = 0;
  let rightIndex = 0;
  let edits = 0;
  while (leftIndex < left.length && rightIndex < right.length) {
    if (left[leftIndex] === right[rightIndex]) {
      leftIndex += 1;
      rightIndex += 1;
      continue;
    }

    edits += 1;
    if (edits > 1) return false;
    if (left.length > right.length) {
      leftIndex += 1;
    } else if (right.length > left.length) {
      rightIndex += 1;
    } else {
      if (
        leftIndex + 1 < left.length &&
        rightIndex + 1 < right.length &&
        left[leftIndex] === right[rightIndex + 1] &&
        left[leftIndex + 1] === right[rightIndex]
      ) {
        leftIndex += 2;
        rightIndex += 2;
      } else {
        leftIndex += 1;
        rightIndex += 1;
      }
    }
  }

  if (leftIndex < left.length || rightIndex < right.length) edits += 1;
  return edits <= 1;
}

function matchesSignalWord(signalWord: string, questionWords: Set<string>): boolean {
  if (questionWords.has(signalWord)) return true;
  if (signalWord.length < 5) return false;

  for (const questionWord of questionWords) {
    if (questionWord.length >= 5 && isWithinOneEdit(signalWord, questionWord)) {
      return true;
    }
  }
  return false;
}

function scoreFaq(question: string, faq: StaticFaq): number {
  const words = new Set(question.split(' ').filter(Boolean));
  const evidenceScores: number[] = [];
  for (const rawSignal of faq.signals) {
    const signal = normalizeQuestion(rawSignal);
    if (signal.includes(' ')) {
      if (question.includes(signal)) {
        evidenceScores.push(2.1 + Math.min(signal.split(' ').length, 4) * 0.35);
      } else {
        const signalWords = signal
          .split(' ')
          .filter((word) => word.length > 2 && !STOP_WORDS.has(word));
        if (
          signalWords.length > 1 &&
          signalWords.every((word) => matchesSignalWord(word, words))
        ) {
          evidenceScores.push(1.8 + Math.min(signalWords.length, 3) * 0.45);
        }
      }
      continue;
    }
    if (signal.length >= 2 && !STOP_WORDS.has(signal) && words.has(signal)) {
      evidenceScores.push(1.25);
    }
  }
  evidenceScores.sort((a, b) => b - a);
  return (evidenceScores[0] || 0) + (evidenceScores[1] || 0) * 0.25 + (evidenceScores[2] || 0) * 0.1;
}

function getFallbackReply(context: AssistantContext): string {
  if (context.screen === 'login') {
    return 'Saya dapat membantu panduan masuk, membuat akun, memverifikasi email, dan mengatur ulang kata sandi. Coba tanyakan salah satu hal tersebut atau pilih pertanyaan yang tersedia di atas.';
  }
  if (context.screen === 'verify-email') {
    return 'Pada halaman ini, pastikan email sudah diverifikasi. Periksa kotak masuk dan Spam, gunakan **Kirim Ulang Email Verifikasi** bila perlu, lalu tekan **Saya Sudah Verifikasi, Lanjutkan**.';
  }
  const activeTab = context.activeTab;
  const tabName = activeTab ? `menu **${TAB_LABELS[activeTab]}**` : 'aplikasi e-Rapor';
  return `Saya menyediakan panduan bawaan tentang penggunaan ${tabName}, pengisian nilai, data siswa, mata pelajaran, rapor, analisis, dan pengaturan. Pertanyaan belum cocok dengan panduan yang tersedia. Coba sebutkan nama menu atau tindakan yang ingin dilakukan dengan lebih spesifik.`;
}

export function getStaticAssistantResponse(
  rawQuestion: string,
  context: AssistantContext,
): StaticAssistantResponse {
  const question = normalizeQuestion(rawQuestion);
  const bestFaq = FAQS
    .map((faq) => ({ faq, score: scoreFaq(question, faq) }))
    .sort((a, b) => b.score - a.score)[0];
  const faq = bestFaq && bestFaq.score >= 1.25 ? bestFaq.faq : undefined;
  const greeting = context.userName?.trim()
    ? `Halo, Bapak/Ibu ${context.userName.trim()}.\n\n`
    : '';
  const liveGradeContext =
    faq?.id === 'grade-entry' && context.activeTab === 'gradebook'
      ? [
          context.selectedSubjectName ? `Mapel terpilih: **${context.selectedSubjectName}**.` : '',
          context.selectedRombel ? `Rombel: **${context.selectedRombel}**.` : '',
          context.selectedSemester ? `Semester ${context.selectedSemester}.` : '',
          typeof context.unsavedGradesCount === 'number' && context.unsavedGradesCount > 0
            ? `Masih ada perubahan nilai untuk ${context.unsavedGradesCount} siswa yang belum disimpan.`
            : '',
        ]
          .filter(Boolean)
          .join(' ')
      : '';

  return {
    reply: `${greeting}${faq?.reply || getFallbackReply(context)}${
      liveGradeContext ? `\n\n${liveGradeContext}` : ''
    }`,
    suggestedActions: faq
      ? sanitizeSuggestedActions(
          (faq.actions || []).map((targetTab) => ({
            label: `Buka ${TAB_LABELS[targetTab]}`,
            targetTab,
          })),
          context,
        )
      : [],
    followUpQuestions: sanitizeFollowUpQuestions(
      faq?.followUps ||
        getContextualQuickPrompts(context)
          .slice(0, 3)
          .map((prompt) => prompt.question),
    ),
  };
}
