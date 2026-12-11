import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAssistantSystemPrompt,
  getContextualQuickPrompts,
  isTabAllowedForContext,
  sanitizeFollowUpQuestions,
  sanitizeSuggestedActions,
  stripMarkdownForSpeech,
  type AssistantContext,
} from './assistantKnowledge';

test('isTabAllowedForContext enforces workspace screen and admin-only tabs', () => {
  assert.equal(isTabAllowedForContext('gradebook', { screen: 'login', role: 'guest' }), false);
  assert.equal(isTabAllowedForContext('gradebook', { screen: 'verify-email', role: 'teacher' }), false);
  assert.equal(isTabAllowedForContext('gradebook', { screen: 'workspace', role: 'teacher' }), true);
  assert.equal(isTabAllowedForContext('teachers', { screen: 'workspace', role: 'teacher' }), false);
  assert.equal(isTabAllowedForContext('admin', { screen: 'workspace', role: 'teacher' }), false);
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
      { label: 'Buka Atur Mapel', targetTab: 'subjects' },
      { label: 'Duplikat Atur Mapel', targetTab: 'subjects' }, // duplicate -> skip
      { label: 'Lihat Rapor PDF', targetTab: 'rapor' },
      { label: 'Buka Pengaturan', targetTab: 'settings' },
      { label: 'Buka Siswa', targetTab: 'students' }, // capped at 3
    ],
    teacherContext,
  );

  assert.deepEqual(actions, [
    { label: 'Buka Atur Mapel', targetTab: 'subjects' },
    { label: 'Lihat Rapor PDF', targetTab: 'rapor' },
    { label: 'Buka Pengaturan', targetTab: 'settings' },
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

test('buildAssistantSystemPrompt injects live context and omits admin tabs for teachers', () => {
  const teacherPrompt = buildAssistantSystemPrompt({
    screen: 'workspace',
    activeTab: 'gradebook',
    role: 'teacher',
    userName: 'Siti Aminah',
    schoolName: 'SDN 01 Nusantara',
    selectedRombel: '4A',
    selectedSubjectName: 'Matematika',
    selectedSemester: '1',
    studentCount: 28,
    subjectCount: 2,
    unsavedGradesCount: 3,
  });

  assert.match(teacherPrompt, /Bapak\/Ibu Siti Aminah/);
  assert.match(teacherPrompt, /SDN 01 Nusantara/);
  assert.match(teacherPrompt, /4A/);
  assert.match(teacherPrompt, /Matematika/);
  assert.match(teacherPrompt, /3 siswa/);
  assert.doesNotMatch(
    teacherPrompt.split('Target tab yang diizinkan saat ini:')[1] || '',
    /teachers \(Kelola Guru\)/,
  );
});
