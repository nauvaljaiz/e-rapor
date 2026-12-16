import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getContextualQuickPrompts,
  isTabAllowedForContext,
  sanitizeFollowUpQuestions,
  sanitizeSuggestedActions,
  stripMarkdownForSpeech,
  type AssistantContext,
} from './assistantKnowledge';
import { getStaticAssistantResponse } from './assistantStatic';

test('isTabAllowedForContext enforces workspace screen and admin-only tabs', () => {
  assert.equal(isTabAllowedForContext('gradebook', { screen: 'login', role: 'guest' }), false);
  assert.equal(isTabAllowedForContext('gradebook', { screen: 'verify-email', role: 'teacher' }), false);
  assert.equal(isTabAllowedForContext('gradebook', { screen: 'workspace', role: 'teacher' }), true);
  assert.equal(isTabAllowedForContext('students', { screen: 'workspace', role: 'teacher' }), false);
  assert.equal(isTabAllowedForContext('settings', { screen: 'workspace', role: 'teacher' }), false);
  assert.equal(isTabAllowedForContext('teachers', { screen: 'workspace', role: 'teacher' }), false);
  assert.equal(isTabAllowedForContext('admin', { screen: 'workspace', role: 'teacher' }), false);
  assert.equal(isTabAllowedForContext('students', { screen: 'workspace', role: 'admin' }), true);
  assert.equal(isTabAllowedForContext('settings', { screen: 'workspace', role: 'admin' }), true);
  assert.equal(isTabAllowedForContext('teachers', { screen: 'workspace', role: 'admin' }), true);
  assert.equal(isTabAllowedForContext('admin', { screen: 'workspace', role: 'admin' }), true);
  assert.equal(isTabAllowedForContext('unknown', { screen: 'workspace', role: 'admin' }), false);
});

test('sanitizeSuggestedActions filters unauthorized, duplicate, and current-tab actions', () => {
  const teacherContext: Pick<AssistantContext, 'screen' | 'role' | 'activeTab'> = {
    screen: 'workspace',
    role: 'teacher',
    activeTab: 'gradebook',
  };
  const actions = sanitizeSuggestedActions(
    [
      { label: 'Buka Input Nilai', targetTab: 'gradebook' }, // current tab -> skip
      { label: 'Buka Kelola Guru', targetTab: 'teachers' }, // admin only -> skip
      { label: 'Buka Pengaturan', targetTab: 'settings' }, // admin only -> skip
      { label: 'Buka Siswa', targetTab: 'students' }, // admin only -> skip
      { label: 'Buka Atur Mapel', targetTab: 'subjects' },
      { label: 'Duplikat Atur Mapel', targetTab: 'subjects' }, // duplicate -> skip
      { label: 'Lihat Rapor PDF', targetTab: 'rapor' },
    ],
    teacherContext,
  );

  assert.deepEqual(actions, [
    { label: 'Buka Atur Mapel', targetTab: 'subjects' },
    { label: 'Lihat Rapor PDF', targetTab: 'rapor' },
  ]);

  assert.deepEqual(
    sanitizeSuggestedActions([{ label: 'Buka Input Nilai', targetTab: 'gradebook' }], {
      screen: 'login',
      role: 'guest',
    }),
    [],
  );
});

test('sanitizeFollowUpQuestions cleans whitespace, deduplicates, and caps at 3', () => {
  const result = sanitizeFollowUpQuestions([
    '  Cara   simpan nilai di kelas? ',
    'cara simpan nilai di kelas?',
    'No', // too short
    'Di mana tombol cetak PDF rapor satu kelas?',
    'Bagaimana cara mengubah nama wali kelas?',
    'Pertanyaan keempat yang harus dipotong',
  ]);

  assert.deepEqual(result, [
    'Cara simpan nilai di kelas?',
    'Di mana tombol cetak PDF rapor satu kelas?',
    'Bagaimana cara mengubah nama wali kelas?',
  ]);
});

test('getContextualQuickPrompts adapts to screen and activeTab', () => {
  const loginPrompts = getContextualQuickPrompts({ screen: 'login', role: 'guest' });
  assert.ok(loginPrompts.length >= 3);
  assert.ok(loginPrompts.some((p) => p.label.toLowerCase().includes('google')));

  const gradebookPrompts = getContextualQuickPrompts({
    screen: 'workspace',
    activeTab: 'gradebook',
    role: 'teacher',
  });
  assert.ok(gradebookPrompts.some((p) => p.label.toLowerCase().includes('nilai')));

  const adminPrompts = getContextualQuickPrompts({
    screen: 'workspace',
    activeTab: 'teachers',
    role: 'admin',
  });
  assert.ok(adminPrompts.some((p) => p.label.toLowerCase().includes('guru')));
});

test('stripMarkdownForSpeech converts markdown and numbered steps for clear TTS', () => {
  const raw = '1. Klik tombol **Simpan Nilai** di kanan atas.\n2. Pilih `Semester 1` lalu tekan *Ya*.';
  const spoken = stripMarkdownForSpeech(raw);
  assert.equal(
    spoken,
    'Langkah 1: Klik tombol Simpan Nilai di kanan atas. Langkah 2: Pilih Semester 1 lalu tekan Ya.',
  );
});

test('static assistant provides a detailed access answer without privileged actions for teachers', () => {
  const response = getStaticAssistantResponse('Akun ini kenapa gak bisa update data nilai?', {
    screen: 'workspace',
    activeTab: 'gradebook',
    role: 'teacher',
    userName: 'Siti Aminah',
  });

  assert.match(response.reply, /Bapak\/Ibu Siti Aminah/);
  assert.match(response.reply, /ditugaskan/i);
  assert.match(response.reply, /izin ditolak/i);
  assert.ok(response.followUpQuestions.length > 0);
  assert.deepEqual(response.suggestedActions, []);
});

test('static assistant explains grade-entry workflow and offers the relevant tab', () => {
  const response = getStaticAssistantResponse('Bagaimana cara mengisi nilai siswa sampai tersimpan?', {
    screen: 'workspace',
    activeTab: 'analytics',
    role: 'teacher',
  });

  assert.match(response.reply, /Simpan Nilai/);
  assert.match(response.reply, /Excel/);
  assert.deepEqual(response.suggestedActions, [
    { label: 'Buka Input Nilai', targetTab: 'gradebook' },
  ]);
});

test('static assistant returns a useful fallback for unsupported questions', () => {
  const response = getStaticAssistantResponse('Pertanyaan yang tidak ada di panduan', {
    screen: 'workspace',
    activeTab: 'settings',
    role: 'admin',
  });

  assert.match(response.reply, /belum cocok dengan panduan/i);
  assert.deepEqual(response.suggestedActions, []);
});

test('static assistant covers the main application guides with varied wording', () => {
  const cases: Array<[string, RegExp]> = [
    ['Bagaimana cara daftar akun guru baru?', /Daftar sekarang/],
    ['Apa arti TP dan KKTP?', /Tujuan Pembelajaran/],
    ['Bagaimana cara impor siswa dari Excel?', /Pilih File XLSX/],
    ['Bagaimana cara impor daftar siswa sekaligus dari file Excel?', /Terapkan Impor/],
    ['Bagaimana cara memasukkan data murid dari CSV?', /Pilih File CSV/],
    ['Bagaimana cara mengisi catatan wali?', /Simpan Catatan/],
    ['Bagaimana cara mengatur bobot nilai?', /100%/],
    ['Bagaimana cara memberi mapel dan rombel ke guru?', /Kelola Guru/],
    ['Bagaimana cara menambahkan admin baru?', /UID Pengguna Firebase/],
    ['Bagaimana cara menyinkronkan cloud?', /Sinkronkan Cloud/],
    ['Bagaimana rumus nilai kehadiran dari hari efektif dan potongan sakit, ijin, alfa?', /Hadir.*hari efektif/s],
    ['Apa arti predikat A, B, C, dan D untuk nilai akhir?', /90–100/],
    ['Bagaimana cara memuat template mata pelajaran SD?', /Muat Template Mapel SD/],
    ['Bagaimana mengatur TP berbeda untuk tiap kelas dan menyamakan ke semua tingkat?', /Samakan ke Semua Tingkat/],
    ['Kenapa setelah refresh pengaturan kembali ke awal?', /Simpan Pengaturan/],
    ['Bagaimana melihat daftar siswa remedial yang belum tuntas KKM?', /belum mencapai KKM/],
    ['Bagaimana mengubah nama Kepala Sekolah, Wali Kelas, dan Tanggal Rapor?', /Kepala Sekolah/],
    ['Impor siswa gagal dan beberapa baris tidak masuk, apa yang harus diperiksa?', /pratinjau/i],
    ['Apa fungsi setiap menu aplikasi dan letaknya?', /Menu utama/],
  ];

  for (const [question, expectedContent] of cases) {
    const response = getStaticAssistantResponse(question, {
      screen: 'workspace',
      role: 'admin',
      activeTab: 'gradebook',
    });
    assert.match(response.reply, expectedContent, `Question did not match a static answer: ${question}`);
  }
});

test('every contextual quick prompt has a detailed matching static guide', () => {
  const contexts: AssistantContext[] = [
    { screen: 'login', role: 'guest' },
    { screen: 'verify-email', role: 'guest' },
    ...(
      [
        ['gradebook', 'teacher'],
        ['subjects', 'teacher'],
        ['rapor', 'teacher'],
        ['students', 'teacher'],
        ['settings', 'teacher'],
        ['analytics', 'teacher'],
        ['teachers', 'admin'],
        ['admin', 'admin'],
        [undefined, 'admin'],
      ] as const
    ).map(([activeTab, role]) => ({
      screen: 'workspace' as const,
      activeTab,
      role,
    })),
  ];
  const expectedGuidance: Record<string, RegExp> = {
    'login-google': /Lanjutkan dengan Google/,
    'login-signup': /Daftar sekarang/,
    'login-forgot': /Lupa kata sandi/,
    'login-overview': /alur kerja e-Rapor/,
    'verify-how': /verifikasi/i,
    'verify-missing': /Spam|Kirim Ulang Email Verifikasi/,
    'verify-switch': /Lanjutkan dengan Google/,
    'gb-flow': /Simpan Nilai/,
    'gb-locked': /tabel siswa atau kolom nilai/i,
    'gb-formula': /Tujuan Pembelajaran/,
    'gb-export': /Unduh XLSX|Ekspor tersedia/,
    'subj-add': /Tambah Mapel/,
    'subj-tpslm': /TP.*KKTP.*SLM/s,
    'subj-save': /Simpan/,
    'subj-title': /gelar/i,
    'rapor-note': /Simpan Catatan/,
    'rapor-pdf': /Unduh PDF/,
    'rapor-sign': /Nama Kepala Sekolah/,
    'rapor-excel': /Excel/,
    'stu-import': /Pilih File XLSX/,
    'stu-add': /Tambah Murid Baru/,
    'stu-export': /Excel/,
    'stu-role': /Admin/,
    'set-sign': /Kepala Sekolah/,
    'set-weight': /100%/,
    'set-save': /Simpan Pengaturan/,
    'set-reset': /Kosongkan Data Lokal/,
    'ana-remedial': /belum mencapai KKM/,
    'ana-tp': /TP|Tujuan Pembelajaran/,
    'ana-csv': /Ekspor CSV/,
    'tch-assign': /Kelola Guru/,
    'tch-missing': /akun guru/i,
    'tch-save': /simpan penugasan/i,
    'adm-ledger': /Leger Nilai/,
    'adm-add': /UID Pengguna Firebase/,
    'adm-jump': /Input Nilai/,
    'gen-flow': /alur kerja e-Rapor/,
    'gen-menus': /Menu utama/,
    'gen-save': /Simpan|Sinkronkan Cloud/,
  };

  for (const context of contexts) {
    for (const prompt of getContextualQuickPrompts(context)) {
      const response = getStaticAssistantResponse(prompt.question, context);
      assert.match(
        response.reply,
        expectedGuidance[prompt.id],
        `Quick prompt did not receive its intended guide: ${prompt.id}`,
      );
      assert.doesNotMatch(response.reply, /belum cocok dengan panduan/i);
    }
  }
});

test('static assistant understands common synonyms, informal Indonesian, and typos', () => {
  const cases: Array<[string, RegExp]> = [
    ['Gmn cara ngeprint rapot buat satu kelas?', /PDF Kelas/],
    ['Aku gak bisa nyimpen nilai, muncul permission denied.', /permission-denied/i],
    ['Setelan sekolah kok balik lagi setelah refresh?', /kembali seperti semula/],
    ['Saya mau nambahin murid baru ke rombel.', /Tambah Murid Baru/],
    ['Saya lupa password akun.', /Lupa kata sandi/],
    ['Bagaimana mengimport daftar peserta didik dari Excel?', /Pilih File XLSX/],
    ['Knp nilai akhir ga muncul?', /kolom \*\*Akhir\*\*/],
    ['Nilai akhir 0 apa artinya?', /angka 0 adalah nilai yang valid/],
    ['File Excel siswa gagal diimpor.', /tidak dapat diterapkan/],
    ['Pengaturann sekolah kembali setelah refres.', /penyimpanan benar-benar selesai/],
  ];

  for (const [question, expectedContent] of cases) {
    const response = getStaticAssistantResponse(question, {
      screen: 'workspace',
      role: 'admin',
      activeTab: 'gradebook',
    });
    assert.match(response.reply, expectedContent, `Question did not match a static answer: ${question}`);
  }
});

test('static assistant routes one thousand compositional question variations', () => {
  const openers = [
    'Bagaimana cara',
    'Gimana caranya',
    'Tolong jelaskan cara',
    'Mohon bantu saya',
    'Bisa bantu cara',
    'Aku ingin tahu cara',
    'Tolong bantu',
    'Cara',
    'Bagaimana langkah',
    'Gmn langkah',
  ];
  const generatedQuestions: Array<[string, RegExp]> = [];
  const addCombinations = (
    actions: string[],
    topics: string[],
    expected: RegExp,
  ) => {
    for (const opener of openers) {
      for (const action of actions) {
        for (const topic of topics) {
          generatedQuestions.push([`${opener} ${action} ${topic}?`, expected]);
        }
      }
    }
  };

  addCombinations(
    ['mengisi', 'isi', 'input', 'masuk', 'memasukkan', 'ngisi'],
    ['nilai siswa', 'nilai murid', 'angka siswa', 'skor murid'],
    /Simpan Nilai/,
  );
  addCombinations(
    ['impor', 'import', 'mengimpor', 'upload', 'unggah'],
    ['siswa dari Excel', 'murid dari Excel', 'daftar peserta didik', 'siswa dari XLSX'],
    /Pilih File XLSX/,
  );
  addCombinations(
    ['cetak', 'print', 'ngeprint', 'mencetak', 'unduh', 'download'],
    ['rapor satu kelas', 'rapot satu rombel', 'PDF satu kelas', 'rapor seluruh kelas'],
    /Rapor PDF/,
  );
  addCombinations(
    ['lupa', 'tidak ingat', 'reset', 'atur ulang'],
    ['kata sandi', 'password', 'sandi'],
    /Lupa kata sandi/,
  );
  addCombinations(
    ['tugaskan', 'menugaskan', 'beri akses', 'atur penugasan'],
    ['mapel ke guru', 'kelas ke guru', 'mata pelajaran dan rombel ke guru'],
    /Kelola Guru/,
  );

  for (const issue of [
    'pengaturan sekolah balik lagi',
    'setting sekolah kembali setelah refresh',
    'setelan tidak tersimpan',
    'perubahan pengaturan hilang setelah refresh',
  ]) {
    for (const opener of openers) {
      generatedQuestions.push([`${opener} ${issue}?`, /Simpan Pengaturan/]);
    }
  }
  for (const issue of [
    'akun guru belum muncul',
    'nama guru tidak tampil',
    'guru tidak ada di daftar',
    'akun guru tertentu belum terlihat',
  ]) {
    for (const opener of openers) {
      generatedQuestions.push([`${opener} ${issue}?`, /Kelola Guru/]);
    }
  }

  assert.equal(generatedQuestions.length, 1000);
  for (const [question, expectedContent] of generatedQuestions) {
    const response = getStaticAssistantResponse(question, {
      screen: 'workspace',
      role: 'admin',
      activeTab: 'gradebook',
    });
    assert.match(response.reply, expectedContent, `Question did not match a static answer: ${question}`);
  }
});
