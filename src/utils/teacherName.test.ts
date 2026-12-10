import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatStudentName,
  formatTeacherNameWithTitles,
  resolveAutoTeacherName,
} from './teacherName';
import type { SubjectInfo } from '../types/rapor';

function makeSubject(overrides: Partial<SubjectInfo> = {}): SubjectInfo {
  return {
    id: 'mtk',
    code: 'MTK',
    name: 'Matematika',
    shortName: 'Matematika',
    teacherName: '',
    rombels: ['1A'],
    tpCount: 4,
    slmCount: 2,
    tpLabels: ['TP 1', 'TP 2', 'TP 3', 'TP 4'],
    ...overrides,
  };
}

test('autocorrects common Indonesian Sarjana & Profesi suffix titles with or without commas/dots', () => {
  assert.equal(formatTeacherNameWithTitles('budi santoso spd'), 'Budi Santoso, S.Pd.');
  assert.equal(formatTeacherNameWithTitles('budi santoso s.pd'), 'Budi Santoso, S.Pd.');
  assert.equal(formatTeacherNameWithTitles('budi santoso, s.pd'), 'Budi Santoso, S.Pd.');
  assert.equal(formatTeacherNameWithTitles('siti aminah spdi'), 'Siti Aminah, S.Pd.I.');
  assert.equal(formatTeacherNameWithTitles('siti aminah, s. pd. sd'), 'Siti Aminah, S.Pd.SD.');
  assert.equal(formatTeacherNameWithTitles('agus salim spd gr'), 'Agus Salim, S.Pd., Gr.');
  assert.equal(formatTeacherNameWithTitles('agus salim, s.pd.gr'), 'Agus Salim, S.Pd., Gr.');
  assert.equal(formatTeacherNameWithTitles('rina wati s.pd.,gr.'), 'Rina Wati, S.Pd., Gr.');
  assert.equal(formatTeacherNameWithTitles('dina aulia amapd'), 'Dina Aulia, A.Ma.Pd.');
  assert.equal(formatTeacherNameWithTitles('rizky pratama s.kom, m.kom'), 'Rizky Pratama, S.Kom., M.Kom.');
  assert.equal(formatTeacherNameWithTitles('ahmad dahlan s.ag m.pd.i'), 'Ahmad Dahlan, S.Ag., M.Pd.I.');
  assert.equal(formatTeacherNameWithTitles('dewi lestari, s.e, m.m'), 'Dewi Lestari, S.E., M.M.');
  assert.equal(formatTeacherNameWithTitles('hendra wijaya, s.h., m.kn'), 'Hendra Wijaya, S.H., M.Kn.');
  assert.equal(formatTeacherNameWithTitles('farida hanum, s.si, m.si'), 'Farida Hanum, S.Si., M.Si.');
  assert.equal(formatTeacherNameWithTitles('faisal akbar s.or'), 'Faisal Akbar, S.Or.');
  assert.equal(formatTeacherNameWithTitles('nisa rahma s.pd.aud'), 'Nisa Rahma, S.Pd.AUD.');
  assert.equal(formatTeacherNameWithTitles('umar faruq, lc, m.a'), 'Umar Faruq, Lc., M.A.');
  assert.equal(formatTeacherNameWithTitles('bambang pamungkas, ph.d'), 'Bambang Pamungkas, Ph.D.');
});

test('autocorrects Indonesian prefix titles (gelar depan) combined with suffix titles', () => {
  assert.equal(
    formatTeacherNameWithTitles('prof dr h ahmad fauzi s.pd.i m.pd gr'),
    'Prof. Dr. H. Ahmad Fauzi, S.Pd.I., M.Pd., Gr.',
  );
  assert.equal(formatTeacherNameWithTitles('drs ahmad dahlan'), 'Drs. Ahmad Dahlan');
  assert.equal(formatTeacherNameWithTitles('dra. hj. ratna sari, m.pd'), 'Dra. Hj. Ratna Sari, M.Pd.');
  assert.equal(formatTeacherNameWithTitles('kh hasyim asyari'), 'K.H. Hasyim Asyari');
  assert.equal(formatTeacherNameWithTitles('k. h. abdurrahman wahid'), 'K.H. Abdurrahman Wahid');
  assert.equal(formatTeacherNameWithTitles('ir sukarno'), 'Ir. Sukarno');
  assert.equal(formatTeacherNameWithTitles('ust. abdul somad, lc., m.a.'), 'Ust. Abdul Somad, Lc., M.A.');
  assert.equal(formatTeacherNameWithTitles('drg. maya kusuma, m.kes'), 'drg. Maya Kusuma, M.Kes.');
  assert.equal(formatTeacherNameWithTitles('dr. anisa putri'), 'dr. Anisa Putri');
});

test('preserves normal names, middle initials, apostrophes, particles, and avoids false positives', () => {
  assert.equal(formatTeacherNameWithTitles('Siti Aminah'), 'Siti Aminah');
  assert.equal(formatTeacherNameWithTitles('BUDI SANTOSO'), 'Budi Santoso');
  assert.equal(formatTeacherNameWithTitles('Eko Ma'), 'Eko Ma');
  assert.equal(formatTeacherNameWithTitles('Adi Se'), 'Adi Se');
  assert.equal(formatTeacherNameWithTitles('Ahmad A. Fauzi, s.pd'), 'Ahmad A. Fauzi, S.Pd.');
  assert.equal(formatTeacherNameWithTitles("ma'ruf amin, s.ag"), "Ma'ruf Amin, S.Ag.");
  assert.equal(formatTeacherNameWithTitles('muhammad bin abdullah, s.pd.i'), 'Muhammad bin Abdullah, S.Pd.I.');
  assert.equal(formatTeacherNameWithTitles('guru@sekolah.sch.id'), 'guru@sekolah.sch.id');
  assert.equal(formatTeacherNameWithTitles('   '), '');
});

test('deduplicates repeated titles, splits glued multi-degree strings, and is strictly idempotent', () => {
  assert.equal(formatTeacherNameWithTitles('Ani Wijaya, s.pd, s.pd'), 'Ani Wijaya, S.Pd.');
  assert.equal(formatTeacherNameWithTitles('Ani Wijaya s.pd.m.pd'), 'Ani Wijaya, S.Pd., M.Pd.');
  assert.equal(formatTeacherNameWithTitles('Ani Wijaya, S.Pd., M.Pd., Gr.'), 'Ani Wijaya, S.Pd., M.Pd., Gr.');

  const samples = [
    'Prof. Dr. H. Ahmad Fauzi, S.Pd., Gr.',
    'Prof. Dr. Hj. Siti Aminah, S.Pd.I., M.Pd.',
    'Dr. H. Budi Santoso, S.Pd.SD., M.Pd.',
    'Drs. H. Ahmad Dahlan, M.Ag.',
    'K.H. Abdurrahman Wahid',
    'drg. Maya Kusuma, M.Kes.',
    'Ust. Abdul Somad, Lc., M.A.',
    'Ahmad A. Fauzi, S.Pd.',
  ];
  for (const s of samples) {
    assert.equal(formatTeacherNameWithTitles(s), s);
  }
});

test('resolveAutoTeacherName returns empty when signed out and prioritizes authored subject name with titles when signed in', () => {
  assert.equal(
    resolveAutoTeacherName({
      isTeacherSignedIn: false,
      currentUserUid: 'uid-1',
      accountDisplayName: 'Nauval Jaiz',
      savedSubjects: [makeSubject({ authorId: 'uid-1', teacherName: 'nauval jaiz spd' })],
    }),
    '',
  );

  // Uses formatted name from previously created mapel over plain Google displayName
  assert.equal(
    resolveAutoTeacherName({
      isTeacherSignedIn: true,
      currentUserUid: 'uid-1',
      accountDisplayName: 'Nauval Jaiz',
      savedSubjects: [makeSubject({ authorId: 'uid-1', teacherName: 'nauval jaiz spd gr' })],
    }),
    'Nauval Jaiz, S.Pd., Gr.',
  );

  // Falls back to rememberedName if subjects currently have blank teacherName
  assert.equal(
    resolveAutoTeacherName({
      isTeacherSignedIn: true,
      currentUserUid: 'uid-1',
      accountDisplayName: 'Nauval Jaiz',
      rememberedName: 'nauval jaiz, s.pd.',
      savedSubjects: [makeSubject({ authorId: 'uid-1', teacherName: '' })],
    }),
    'Nauval Jaiz, S.Pd.',
  );

  // Falls back to accountDisplayName (formatted) and ignores raw email strings
  assert.equal(
    resolveAutoTeacherName({
      isTeacherSignedIn: true,
      currentUserUid: 'uid-2',
      accountDisplayName: 'siti rahmawati spd',
      savedSubjects: [],
    }),
    'Siti Rahmawati, S.Pd.',
  );

  assert.equal(
    resolveAutoTeacherName({
      isTeacherSignedIn: true,
      currentUserUid: 'uid-3',
      accountDisplayName: 'guru@gmail.com',
      savedSubjects: [],
    }),
    '',
  );
});

test('formatStudentName formats student names in Title Case without all-caps', () => {
  assert.equal(formatStudentName('BUDI SANTOSO'), 'Budi Santoso');
  assert.equal(formatStudentName('siti nur haliza'), 'Siti Nur Haliza');
  assert.equal(formatStudentName('  muhammad   rizky al-faruq  '), 'Muhammad Rizky Al-Faruq');
  assert.equal(formatStudentName("ma'ruf amin"), "Ma'ruf Amin");
  assert.equal(formatStudentName('ahmad a. fauzi'), 'Ahmad A. Fauzi');
  assert.equal(formatStudentName('MUHAMMAD BIN ABDULLAH'), 'Muhammad bin Abdullah');
  assert.equal(formatStudentName('   '), '');
});
