import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_ROMBELS,
  DEFAULT_GRADING_CONFIG,
  DEFAULT_SCHOOL_PROFILE,
  applyKktpScoreUpdate,
  calculateAttendance,
  calculateAverage,
  calculateClassAttendanceStats,
  canEditSubjectGrade,
  computeGradeSummary,
  filterGradesForTeacher,
  filterSubjectsForTeacher,
  formatRombelRangeLabel,
  getAssignedRombels,
  getKktpScoresForTp,
  getPredikat,
  getSchoolRombelsFromStudents,
  getSubjectsForRombel,
  isValidRombelId,
  normalizeTpKktpCounts,
  parseAttendanceCsv,
  resolveSubjectForRombel,
  sortStudentsAlphabetically,
  SUBJECTS,
} from './grading';
import type { Student, SubjectInfo } from '../types/rapor';

test('attendance calculation matches attached spreadsheet formulas', () => {
  // Row 1: S=5, I=4, A=2 => H=89, Nilai Kehadiran = 100 - (5*0 + 4*1 + 2*3) = 90
  const row1 = calculateAttendance({ sakit: 5, ijin: 4, alfa: 2 }, DEFAULT_GRADING_CONFIG);
  assert.equal(row1.hadir, 89);
  assert.equal(row1.nilaiKehadiran, 90);

  // Row 2: S=50, I=7, A=1 => H=42, Nilai Kehadiran = 100 - (50*0 + 7*1 + 1*3) = 90
  const row2 = calculateAttendance({ sakit: 50, ijin: 7, alfa: 1 }, DEFAULT_GRADING_CONFIG);
  assert.equal(row2.hadir, 42);
  assert.equal(row2.nilaiKehadiran, 90);

  // Perfect attendance => H=100, Nilai Kehadiran=100
  const perfect = calculateAttendance({ sakit: 0, ijin: 0, alfa: 0 }, DEFAULT_GRADING_CONFIG);
  assert.equal(perfect.hadir, 100);
  assert.equal(perfect.nilaiKehadiran, 100);
});

test('attendance, participation, attitude, formative, summative, and final report score auto-calculate accurately', () => {
  const mtk = SUBJECTS.find((s) => s.id === 'mtk')!;
  const summary = computeGradeSummary(
    'SISWA PERTAMA',
    mtk,
    {
      attendance: { sakit: 0, ijin: 1, alfa: 0 }, // nilaiKehadiran = 99, hadir = 99
      participation: { keaktifan: 89, sikap: 70 },
      formative: { tp1: 88, tp2: 92, tp3: null, tp4: null }, // avg = 90
      summative: { slm1: 90, slm2: null, sas: 94 }, // rataSumatif = 90 (SLM only), sas = 94
    },
    DEFAULT_GRADING_CONFIG,
  );

  assert.equal(summary.hadir, 99);
  assert.equal(summary.nilaiKehadiran, 99);
  assert.equal(summary.keaktifan, 89);
  assert.equal(summary.sikap, 70);
  assert.equal(summary.rataFormatif, 90);
  assert.equal(summary.rataSumatif, 90);
  assert.equal(summary.sas, 94);
  // 10%*99 + 10%*89 + 10%*70 + 30%*90 + 20%*90 + 20%*94 = 89.6 => 90
  assert.equal(summary.nilaiRapor, 90);
  assert.equal(summary.predikat.kode, 'A');
  assert.equal(summary.predikat.label, 'Sangat Baik');
});

test('partial calculation works when only academic scores are present (ignores null keaktifan/sikap)', () => {
  const mtk = SUBJECTS.find((s) => s.id === 'mtk')!;
  const summary = computeGradeSummary(
    'SISWA KEDUA',
    mtk,
    {
      attendance: { sakit: 50, ijin: 7, alfa: 1 }, // nilaiKehadiran = 90
      participation: { keaktifan: null, sikap: null },
      formative: { tp1: 90, tp2: 90, tp3: null, tp4: null },
      summative: { slm1: 90, slm2: null, sas: null },
    },
    DEFAULT_GRADING_CONFIG,
  );
  // Active weights: 10% + 30% + 20% = 60%; all 90 -> 90
  assert.equal(summary.nilaiRapor, 90);
  assert.equal(summary.predikat.kode, 'A');
});

test('ungraded student returns null nilaiRapor instead of misleading attendance score', () => {
  const mtk = SUBJECTS.find((s) => s.id === 'mtk')!;
  const summary = computeGradeSummary(
    'SISWA KETIGA',
    mtk,
    {
      attendance: { sakit: 0, ijin: 0, alfa: 0 },
      participation: { keaktifan: null, sikap: null },
      formative: { tp1: null, tp2: null, tp3: null, tp4: null },
      summative: { slm1: null, slm2: null, sas: null },
    },
    DEFAULT_GRADING_CONFIG,
  );

  assert.equal(summary.nilaiRapor, null);
  assert.equal(summary.predikat.kode, '-');
});

test('predikat boundaries match Kurikulum Merdeka thresholds', () => {
  assert.equal(getPredikat(90).kode, 'A');
  assert.equal(getPredikat(89).kode, 'B');
  assert.equal(getPredikat(80).kode, 'B');
  assert.equal(getPredikat(79).kode, 'C');
  assert.equal(getPredikat(70).kode, 'C');
  assert.equal(getPredikat(69).kode, 'D');
  assert.equal(getPredikat(null).kode, '-');
});

test('CSV parser handles user spreadsheet format correctly', () => {
  const sampleCsv = `Rekapitulasi Kehadiran Murid,,,,,,,,,,,,,
,,,,,,,,,,,,,
No,Nomor Induk,Nama Murid,JK,ABSENSI,,,,KEHADIRAN,,Persentase Nilai Kehadiran,,,Jumlah Hari Efektif
,,,,S,I,A,HADIR (H),,,Sakit,0%,,
1,232401001,SISWA CONTOH SATU,P,5,4,2,89,90,,Ijin,1%,,
2,232401006,SISWA CONTOH DUA,L,50,7,1,42,90,,Alfa,3%,,
3,232401057,SISWA CONTOH TIGA,P,,,,,,,Total,100%,,`;

  const parsed = parseAttendanceCsv(sampleCsv);
  assert.equal(parsed.length, 3);
  assert.equal(parsed[0].nis, '232401001');
  assert.equal(parsed[0].name, 'SISWA CONTOH SATU');
  assert.equal(parsed[0].gender, 'P');
  assert.deepEqual(parsed[0].attendance, { sakit: 5, ijin: 4, alfa: 2 });
  assert.deepEqual(parsed[2].attendance, { sakit: 0, ijin: 0, alfa: 0 });
});

test('production defaults start clean without static students or dummy teacher names', () => {
  assert.deepEqual(getSchoolRombelsFromStudents([]), []);
  assert.equal(formatRombelRangeLabel([]), 'Belum ada rombel');
  assert.deepEqual(getAssignedRombels([], []), []);

  // School profile defaults are clean and neutral
  assert.equal(DEFAULT_SCHOOL_PROFILE.schoolName, 'Sekolah Dasar');
  assert.equal(DEFAULT_SCHOOL_PROFILE.npsn, '');
  assert.equal(DEFAULT_SCHOOL_PROFILE.address, '');
  assert.equal(DEFAULT_SCHOOL_PROFILE.headmasterName, '');
  assert.equal(DEFAULT_SCHOOL_PROFILE.headmasterNip, '');
  assert.deepEqual(DEFAULT_SCHOOL_PROFILE.homeroomTeachers, {});

  // Template subjects ship without hardcoded personal teacher names
  for (const sub of SUBJECTS) {
    assert.equal(sub.teacherName, '');
  }

  // Dynamic rombel extraction & validation supports custom rombels like 1E
  assert.equal(isValidRombelId('1A'), true);
  assert.equal(isValidRombelId('1E'), true);
  assert.equal(isValidRombelId('7A'), false);
  assert.equal(isValidRombelId(''), false);

  const sampleStudents: Student[] = [
    { id: '1', nis: '101', name: 'MURID A', gender: 'L', rombel: '1E' },
    { id: '2', nis: '102', name: 'MURID B', gender: 'P', rombel: '1A' },
    { id: '3', nis: '103', name: 'MURID C', gender: 'L', rombel: '4B' },
  ];
  assert.deepEqual(getSchoolRombelsFromStudents(sampleStudents), ['1A', '1E', '4B']);
  assert.equal(formatRombelRangeLabel(['1A', '1E', '4B']), '3 Rombel (1A–4B)');

  // IPAS still only applies to grades 3-6
  assert.equal(getSubjectsForRombel('1A').some((s) => s.id === 'ipas'), false);
  assert.equal(getSubjectsForRombel('4B').some((s) => s.id === 'ipas'), true);

  const stats = calculateClassAttendanceStats([
    { sakit: 5, ijin: 4, alfa: 2 },
    { sakit: 50, ijin: 7, alfa: 1 },
  ]);
  assert.equal(stats.avgNilaiKehadiran, 90);
});

test('calculateAverage ignores null entries', () => {
  assert.equal(calculateAverage([80, null, 90, null]), 85);
  assert.equal(calculateAverage([null, null]), null);
});

test('custom subject TP count, SLM count, and class/rombel filtering compute accurately', () => {
  const customSubjects = [
    {
      id: 'seni_rupa',
      code: 'SR',
      name: 'Seni Rupa',
      shortName: 'Seni Rupa',
      rombels: ['1A' as const, '4A' as const, '4B' as const],
      tpCount: 6,
      slmCount: 3,
      tpLabels: ['Garis', 'Warna', 'Bentuk', 'Tekstur', 'Komposisi', 'Karya'],
    },
    {
      id: 'coding_sd',
      code: 'KOD',
      name: 'Koding Dasar',
      shortName: 'Koding',
      grades: [5 as const, 6 as const],
      tpCount: 2,
      slmCount: 1,
      tpLabels: ['Logika', 'Proyek'],
    },
  ];

  assert.equal(getSubjectsForRombel('1A', customSubjects).length, 1);
  assert.equal(getSubjectsForRombel('2A', customSubjects).length, 0);
  assert.equal(getSubjectsForRombel('5B', customSubjects)[0].id, 'coding_sd');

  const seni = customSubjects[0];
  const summarySeni = computeGradeSummary(
    'SISWA SENI',
    seni,
    {
      attendance: { sakit: 0, ijin: 0, alfa: 0 },
      participation: { keaktifan: 90, sikap: 90 },
      formative: { tp1: 80, tp2: 80, tp3: 90, tp4: 90, tp5: 100, tp6: 100 }, // avg = 90
      summative: { slm1: 80, slm2: 90, slm3: 100, sas: 90 }, // rataSumatif = 90, sas = 90
    },
    DEFAULT_GRADING_CONFIG,
  );
  assert.equal(summarySeni.rataFormatif, 90);
  assert.equal(summarySeni.rataSumatif, 90);
  assert.equal(summarySeni.sas, 90);
  assert.equal(summarySeni.nilaiRapor, 91); // 10%*100 + 10%*90 + 10%*90 + 30%*90 + 20%*90 + 20%*90 = 91
});

test('SAS is separated from Asesmen Sumatif (rataSumatif excludes SAS and nilaiRapor weights SAS independently)', () => {
  const mtk = SUBJECTS.find((s) => s.id === 'mtk')!;
  const summary = computeGradeSummary(
    'SISWA SAS',
    mtk,
    {
      attendance: { sakit: 0, ijin: 0, alfa: 0 }, // 100
      participation: { keaktifan: 80, sikap: 80 },
      formative: { tp1: 80, tp2: 80, tp3: null, tp4: null }, // 80
      summative: { slm1: 80, slm2: 80, sas: 100 }, // rataSumatif MUST stay 80, NOT 87
    },
    DEFAULT_GRADING_CONFIG,
  );
  assert.equal(summary.rataSumatif, 80);
  assert.equal(summary.sas, 100);
  // 10%*100 + 10%*80 + 10%*80 + 30%*80 + 20%*80 + 20%*100 = 10 + 8 + 8 + 24 + 16 + 20 = 86
  assert.equal(summary.nilaiRapor, 86);
});

test('teacher can only access assigned rombels and subjects under their responsibility', async () => {
  const { getAssignedRombels, isSubjectAssignedToRombel } = await import('./grading');
  const teacherSubjects = [
    {
      id: 'mtk',
      code: 'MTK',
      name: 'Matematika',
      shortName: 'Matematika',
      rombels: ['4A', '4B'] as const,
      tpCount: 5,
      slmCount: 2,
      tpLabels: [],
    },
    {
      id: 'ipas',
      code: 'IPAS',
      name: 'IPAS',
      shortName: 'IPAS',
      rombels: ['4A'] as const,
      tpCount: 4,
      slmCount: 2,
      tpLabels: [],
    },
  ];

  const catalog = teacherSubjects.map((s) => ({ ...s, rombels: [...s.rombels] }));
  assert.deepEqual(getAssignedRombels(catalog), ['4A', '4B']);
  assert.equal(isSubjectAssignedToRombel('mtk', '4A', catalog), true);
  assert.equal(isSubjectAssignedToRombel('mtk', '4B', catalog), true);
  assert.equal(isSubjectAssignedToRombel('ipas', '4A', catalog), true);
  assert.equal(isSubjectAssignedToRombel('ipas', '4B', catalog), false);
  assert.equal(isSubjectAssignedToRombel('mtk', '1A', catalog), false);
  assert.equal(isSubjectAssignedToRombel('bindo', '4A', catalog), false);
});

test('per-grade TP, SLM, TP labels, and teacherName resolve accurately per rombel', async () => {
  const { resolveSubjectForRombel, formatSubjectTpSlmSummary } = await import('./grading');
  const mtkMultiGrade = {
    id: 'mtk',
    code: 'MTK',
    name: 'Matematika',
    shortName: 'Matematika',
    teacherName: 'Guru A, S.Pd.',
    rombels: ['1A' as const, '4A' as const],
    tpCount: 4,
    slmCount: 2,
    tpLabels: ['TP A', 'TP B', 'TP C', 'TP D'],
    gradeConfigs: {
      1: {
        tpCount: 2,
        slmCount: 1,
        tpLabels: ['Bilangan 1-20', 'Penjumlahan Dasar'],
      },
      4: {
        tpCount: 5,
        slmCount: 3,
        tpLabels: ['Bilangan Cacah', 'Pecahan', 'Geometri', 'Pengukuran', 'Statistika'],
        teacherName: 'Guru B, S.Pd.',
      },
    },
  };

  const resolved1A = resolveSubjectForRombel(mtkMultiGrade, '1A');
  assert.equal(resolved1A.tpCount, 2);
  assert.equal(resolved1A.slmCount, 1);
  assert.equal(resolved1A.teacherName, 'Guru A, S.Pd.');
  assert.deepEqual(resolved1A.tpLabels, ['Bilangan 1-20', 'Penjumlahan Dasar']);

  const resolved4A = resolveSubjectForRombel(mtkMultiGrade, '4A');
  assert.equal(resolved4A.tpCount, 5);
  assert.equal(resolved4A.slmCount, 3);
  assert.equal(resolved4A.teacherName, 'Guru B, S.Pd.');
  assert.equal(resolved4A.tpLabels.length, 5);

  const sum1A = computeGradeSummary(
    'SISWA KELAS 1',
    mtkMultiGrade,
    {
      attendance: { sakit: 0, ijin: 0, alfa: 0 },
      participation: { keaktifan: 90, sikap: 90 },
      formative: { tp1: 80, tp2: 100, tp3: 50, tp4: 50 }, // Grade 1 only uses tp1..tp2 => avg 90
      summative: { slm1: 80, slm2: 40, sas: 90 }, // Grade 1 only uses slm1 => 80
    },
    DEFAULT_GRADING_CONFIG,
    '1A',
  );
  assert.equal(sum1A.rataFormatif, 90);
  assert.equal(sum1A.rataSumatif, 80);

  assert.equal(formatSubjectTpSlmSummary(mtkMultiGrade), '2–5 TP · 1–3 SLM (tiap tingkat)');
});

test('XLSX student workbook parser handles exact user format and adjusts rombels dynamically', async () => {
  const { XLSX } = await import('./xlsxLibrary');
  const {
    normalizeRombelLabel,
    getSchoolRombelsFromStudents,
    syncSubjectsToAvailableRombels,
    getAssignedRombels,
  } = await import('./grading');
  const {
    parseStudentsWorkbookBuffer,
    buildStudentsXlsxTemplateBytes,
  } = await import('./xlsxImport');

  assert.equal(normalizeRombelLabel('Kelas 1A'), '1A');
  assert.equal(normalizeRombelLabel('kelas 2 b'), '2B');
  assert.equal(normalizeRombelLabel('Kelas 1E'), '1E');
  assert.equal(normalizeRombelLabel('Kelas IV C'), '4C');
  assert.equal(normalizeRombelLabel('Kelas 3'), '3A');

  const aoa = [
    ['no', 'NIK', 'Nama Siswa', 'JK', 'rombel kelas'],
    [1, '3198422330 /\n262701042', 'SISWA SATU', 'L', 'Kelas 1A'],
    [2, '3204213885 /\n262701056', 'Siswa Dua', 'L', 'Kelas 1A'],
    [3, '3198117235 /\n262701087', 'SISWA\nTIGA', 'L', 'Kelas 1E'],
    [4, '3204674720 / 262701039', 'SISWA EMPAT', 'L', 'Kelas 3A'],
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Data');
  const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;

  const parsed = parseStudentsWorkbookBuffer(buf);
  assert.equal(parsed.students.length, 4);
  assert.deepEqual(parsed.rombels, ['1A', '1E', '3A']);
  assert.equal(parsed.countsByRombel['1A'], 2);
  assert.equal(parsed.countsByRombel['1E'], 1);
  assert.equal(parsed.countsByRombel['3A'], 1);
  assert.equal(parsed.students[0].nik, '3198422330');
  assert.equal(parsed.students[0].nis, '262701042');
  assert.equal(parsed.students[0].rombel, '1A');
  assert.equal(parsed.students[2].name, 'SISWA TIGA');
  assert.equal(parsed.students[2].rombel, '1E');

  const schoolRombels = getSchoolRombelsFromStudents(parsed.students);
  assert.deepEqual(schoolRombels, ['1A', '1E', '3A']);

  const syncedSubjects = syncSubjectsToAvailableRombels(SUBJECTS, schoolRombels, ALL_ROMBELS);
  const mtk = syncedSubjects.find((s) => s.id === 'mtk')!;
  const ipas = syncedSubjects.find((s) => s.id === 'ipas')!;
  assert.deepEqual(mtk.rombels, ['1A', '1E', '3A']);
  assert.deepEqual(ipas.rombels, ['3A']);
  assert.deepEqual(getAssignedRombels(syncedSubjects, schoolRombels), ['1A', '1E', '3A']);

  // Template round-trip test
  const templateBytes = buildStudentsXlsxTemplateBytes();
  const templateParsed = parseStudentsWorkbookBuffer(templateBytes);
  assert.equal(templateParsed.students.length, 5);
  assert.deepEqual(templateParsed.rombels, ['1A', '1B', '2A']);
});

test('Admin mode unlocks editing across all rombels and builds cross-subject ledger accurately', async () => {
  const {
    buildAdminLedgerRows,
    canEditSubjectGrade,
    createEmptyGrade,
    getEffectiveAdminRombels,
  } = await import('./grading');

  const students: Student[] = [
    { id: 's1', nis: '1001', name: 'ANDI PRATAMA', gender: 'L', rombel: '1A' },
    { id: 's2', nis: '1002', name: 'BUDI SANTOSO', gender: 'L', rombel: '4A' },
  ];

  const subjects = [
    {
      id: 'mtk',
      code: 'MTK',
      name: 'Matematika',
      shortName: 'Matematika',
      rombels: ['1A' as const],
      tpCount: 4,
      slmCount: 2,
      tpLabels: ['Bilangan', 'Penjumlahan', 'Pengukuran', 'Bangun'],
    },
    {
      id: 'ipas',
      code: 'IPAS',
      name: 'IPAS',
      shortName: 'IPAS',
      rombels: ['4A' as const],
      tpCount: 3,
      slmCount: 2,
      tpLabels: ['Alam', 'Sosial', 'Energi'],
    },
  ];

  // Both teachers and Admin can only edit grades for subjects assigned to that rombel
  assert.equal(canEditSubjectGrade('ipas', '1A', subjects, false), false);
  assert.equal(canEditSubjectGrade('ipas', '1A', subjects, true), false);
  assert.equal(canEditSubjectGrade('ipas', '4A', subjects, true), true);
  assert.equal(canEditSubjectGrade('mtk', '4A', subjects, false), false);
  assert.equal(canEditSubjectGrade('mtk', '4A', subjects, true), false);
  assert.equal(canEditSubjectGrade('mtk', '1A', subjects, true), true);

  // Admin rombels combine student rombels and subject rombels sorted naturally
  assert.deepEqual(getEffectiveAdminRombels(students, subjects), ['1A', '4A']);

  const mtkGrade = createEmptyGrade('s1', '1A', 'mtk', '1');
  mtkGrade.participation = { keaktifan: 90, sikap: 90 };
  mtkGrade.formative = { tp1: 90, tp2: 90, tp3: 90, tp4: 90 };
  mtkGrade.summative = { slm1: 90, slm2: 90, sas: 90 };

  const ipasCrossRombelGrade = createEmptyGrade('s1', '1A', 'ipas', '1');
  ipasCrossRombelGrade.participation = { keaktifan: 80, sikap: 80 };
  ipasCrossRombelGrade.formative = { tp1: 80, tp2: 80, tp3: 80, tp4: null };
  ipasCrossRombelGrade.summative = { slm1: 80, slm2: 80, sas: 80 };

  const grades = {
    [mtkGrade.id]: mtkGrade,
    [ipasCrossRombelGrade.id]: ipasCrossRombelGrade,
  };

  const allRows = buildAdminLedgerRows(students, subjects, grades, DEFAULT_GRADING_CONFIG, 'ALL', '1', '');
  assert.equal(allRows.length, 2);
  assert.equal(allRows[0].student.id, 's1');
  assert.equal(allRows[0].cells.length, 2);
  assert.equal(allRows[0].cells[0].isAssignedToRombel, true);
  assert.equal(allRows[0].cells[1].isAssignedToRombel, false);
  assert.equal(allRows[0].cells[0].summary.nilaiRapor, 91);
  assert.equal(allRows[0].cells[1].summary.nilaiRapor, 82);
  assert.equal(allRows[0].gradedCount, 2);
  assert.equal(allRows[0].averageFinal, 87);

  // Filter by rombel and search query
  const filtered4A = buildAdminLedgerRows(students, subjects, grades, DEFAULT_GRADING_CONFIG, '4A', '1', 'budi');
  assert.equal(filtered4A.length, 1);
  assert.equal(filtered4A[0].student.id, 's2');
});

test('regular teachers only see and edit grades for their assigned subjects and optional rombels', () => {
  const subjects = [
    {
      id: 'mtk',
      code: 'MTK',
      name: 'Matematika',
      shortName: 'Matematika',
      rombels: ['1A', '2A'],
      tpCount: 4,
      slmCount: 2,
      tpLabels: ['A', 'B', 'C', 'D'],
    },
    {
      id: 'pjok',
      code: 'PJOK',
      name: 'PJOK',
      shortName: 'PJOK',
      rombels: ['1A', '2A'],
      tpCount: 4,
      slmCount: 2,
      tpLabels: ['A', 'B', 'C', 'D'],
    },
  ];

  const grades = {
    '1_1A_mtk_s1': { id: '1_1A_mtk_s1', studentId: 's1', rombel: '1A', subjectId: 'mtk', semester: '1' as const },
    '1_1A_pjok_s1': { id: '1_1A_pjok_s1', studentId: 's1', rombel: '1A', subjectId: 'pjok', semester: '1' as const },
    '1_2A_pjok_s2': { id: '1_2A_pjok_s2', studentId: 's2', rombel: '2A', subjectId: 'pjok', semester: '1' as const },
  };

  const newTeacher = { role: 'teacher' as const, assignedSubjectIds: [], assignedRombels: [] };
  assert.deepEqual(filterSubjectsForTeacher(subjects, false, newTeacher), []);
  assert.deepEqual(filterGradesForTeacher(grades, false, newTeacher), {});
  assert.equal(canEditSubjectGrade('pjok', '1A', subjects, false, newTeacher), false);

  const pjokTeacher = { role: 'teacher' as const, assignedSubjectIds: ['pjok'], assignedRombels: ['1A'] };
  const pjokSubjects = filterSubjectsForTeacher(subjects, false, pjokTeacher, ['1A', '2A']);
  assert.equal(pjokSubjects.length, 1);
  assert.equal(pjokSubjects[0].id, 'pjok');
  assert.deepEqual(pjokSubjects[0].rombels, ['1A']);

  const pjokGrades = filterGradesForTeacher(grades, false, pjokTeacher);
  assert.deepEqual(Object.keys(pjokGrades), ['1_1A_pjok_s1']);
  assert.equal(canEditSubjectGrade('pjok', '1A', subjects, false, pjokTeacher), true);
  assert.equal(canEditSubjectGrade('pjok', '2A', subjects, false, pjokTeacher), false);
  assert.equal(canEditSubjectGrade('mtk', '1A', subjects, false, pjokTeacher), false);

  // Admin sees all configured subjects, but can only edit grades in rombels assigned to that subject
  assert.equal(filterSubjectsForTeacher(subjects, true, newTeacher).length, 2);
  assert.equal(Object.keys(filterGradesForTeacher(grades, true, newTeacher)).length, 3);
  assert.equal(canEditSubjectGrade('mtk', '1A', subjects, true, newTeacher), true);
  assert.equal(canEditSubjectGrade('mtk', '3A', subjects, true, newTeacher), false);
});

test('teachers can manage and grade subjects they authored, and students sort alphabetically per class', () => {
  const subjectsWithAuthors = [
    {
      id: 'mtk',
      code: 'MTK',
      name: 'Matematika',
      shortName: 'Matematika',
      authorId: 'admin_1',
      rombels: ['1A', '1B'],
      tpCount: 4,
      slmCount: 2,
      tpLabels: ['A', 'B', 'C', 'D'],
    },
    {
      id: 'pjok_guru1',
      code: 'PJOK',
      name: 'PJOK',
      shortName: 'PJOK',
      authorId: 'guru_1',
      rombels: ['1A', '1B'],
      tpCount: 4,
      slmCount: 2,
      tpLabels: ['A', 'B', 'C', 'D'],
    },
  ];
  const grades = {
    '1_1A_mtk_s1': { id: '1_1A_mtk_s1', studentId: 's1', rombel: '1A', subjectId: 'mtk', semester: '1' as const },
    '1_1A_pjok_guru1_s1': { id: '1_1A_pjok_guru1_s1', studentId: 's1', rombel: '1A', subjectId: 'pjok_guru1', semester: '1' as const },
  };
  const guru1Member = { role: 'teacher' as const, assignedSubjectIds: [], assignedRombels: [] };

  const visibleForGuru1 = filterSubjectsForTeacher(
    subjectsWithAuthors,
    false,
    guru1Member,
    ['1A', '1B'],
    'guru_1',
  );
  assert.deepEqual(visibleForGuru1.map((s) => s.id), ['pjok_guru1']);
  assert.deepEqual(
    Object.keys(filterGradesForTeacher(grades, false, guru1Member, subjectsWithAuthors, 'guru_1')),
    ['1_1A_pjok_guru1_s1'],
  );
  assert.equal(canEditSubjectGrade('pjok_guru1', '1A', subjectsWithAuthors, false, guru1Member, 'guru_1'), true);
  assert.equal(canEditSubjectGrade('mtk', '1A', subjectsWithAuthors, false, guru1Member, 'guru_1'), false);

  const restrictedGuru1 = { role: 'teacher' as const, assignedSubjectIds: ['mtk'], assignedRombels: ['1A'] };
  assert.equal(canEditSubjectGrade('mtk', '1A', subjectsWithAuthors, false, restrictedGuru1, 'guru_1'), true);
  assert.equal(canEditSubjectGrade('mtk', '1B', subjectsWithAuthors, false, restrictedGuru1, 'guru_1'), false);
  assert.equal(canEditSubjectGrade('pjok_guru1', '1B', subjectsWithAuthors, false, restrictedGuru1, 'guru_1'), true);

  const unsorted: Student[] = [
    { id: '1B_2', nis: '2', name: 'ZAINAL', gender: 'L', rombel: '1B' },
    { id: '1A_3', nis: '3', name: 'CITRA', gender: 'P', rombel: '1A' },
    { id: '1A_1', nis: '1', name: 'AHMAD', gender: 'L', rombel: '1A' },
    { id: '1A_2', nis: '2', name: 'BUDI', gender: 'L', rombel: '1A' },
    { id: '1B_1', nis: '1', name: 'ANI', gender: 'P', rombel: '1B' },
  ];
  const sorted = sortStudentsAlphabetically(unsorted);
  assert.deepEqual(
    sorted.map((s) => `${s.rombel}:${s.name}`),
    ['1A:AHMAD', '1A:BUDI', '1A:CITRA', '1B:ANI', '1B:ZAINAL'],
  );
});

test('dynamic KKTP counts per TP normalize, update TP average, and compute grade summary cleanly', () => {
  assert.deepEqual(normalizeTpKktpCounts(undefined, 3), [1, 1, 1]);
  assert.deepEqual(normalizeTpKktpCounts([2, 3, 12, 0], 4), [2, 3, 8, 1]);

  const subject: SubjectInfo = {
    id: 'ipa',
    code: 'IPAS',
    name: 'Ilmu Pengetahuan Alam dan Sosial',
    shortName: 'IPAS',
    tpCount: 3,
    slmCount: 2,
    tpLabels: ['TP A', 'TP B', 'TP C'],
    tpKktpCounts: [2, 3, 1],
    gradeConfigs: {
      4: {
        tpCount: 3,
        slmCount: 2,
        tpLabels: ['Tumbuhan', 'Energi', 'Gaya'],
        tpKktpCounts: [2, 3, 1],
      },
    },
  };

  const resolved4A = resolveSubjectForRombel(subject, '4A');
  assert.deepEqual(resolved4A.tpKktpCounts, [2, 3, 1]);

  // Legacy grade with formative.tp3 = 90 but no kktpScores seeds KKTP 1 seamlessly
  const legacyGrade = {
    attendance: { sakit: 0, ijin: 0, alfa: 0 },
    participation: { keaktifan: null, sikap: null },
    formative: { tp1: null, tp2: null, tp3: 90, tp4: null },
    summative: { slm1: null, slm2: null, sas: null },
  };
  assert.deepEqual(getKktpScoresForTp(legacyGrade, 'tp3', 1), [90]);
  assert.deepEqual(getKktpScoresForTp(legacyGrade, 'tp1', 2), [null, null]);

  // Update TP 1 KKTP 1 = 80 and KKTP 2 = 90 => TP 1 average = 85
  const step1 = applyKktpScoreUpdate(legacyGrade, 'tp1', 0, 2, 80);
  const step2 = applyKktpScoreUpdate(
    { ...legacyGrade, formative: step1.formative, kktpScores: step1.kktpScores },
    'tp1',
    1,
    2,
    90,
  );
  assert.equal(step2.formative.tp1, 85);
  assert.deepEqual(step2.kktpScores.tp1, [80, 90]);

  // Update TP 2 with 3 KKTPs: 70, 80, 90 => TP 2 average = 80
  let curGrade = { ...legacyGrade, formative: step2.formative, kktpScores: step2.kktpScores };
  for (const [idx, val] of [70, 80, 90].entries()) {
    const upd = applyKktpScoreUpdate(curGrade, 'tp2', idx, 3, val);
    curGrade = { ...curGrade, formative: upd.formative, kktpScores: upd.kktpScores };
  }
  assert.equal(curGrade.formative.tp2, 80);

  // Average of TP1 (85), TP2 (80), TP3 (90) => round(255 / 3) = 85
  const summary = computeGradeSummary('Budi', subject, curGrade, DEFAULT_GRADING_CONFIG, '4A');
  assert.equal(summary.rataFormatif, 85);
});

test('computeGradebookColumnAverages computes aligned column averages and ignores ungraded cells', async () => {
  const { computeGradebookColumnAverages, createEmptyGrade } = await import('./grading');
  const mtk = SUBJECTS.find((s) => s.id === 'mtk')!;

  const g1 = createEmptyGrade('s1', '1A', 'mtk', '1');
  g1.attendance = { sakit: 2, ijin: 0, alfa: 0 };
  g1.participation = { keaktifan: 90, sikap: 80 };
  g1.kktpScores = { tp1: [80, 90], tp2: [100] };
  g1.formative = { tp1: 85, tp2: 100, tp3: null, tp4: null };
  g1.summative = { slm1: 80, slm2: 90, sas: 86 };

  const g2 = createEmptyGrade('s2', '1A', 'mtk', '1');
  g2.attendance = { sakit: 0, ijin: 2, alfa: 0 };
  g2.participation = { keaktifan: 70, sikap: null };
  g2.kktpScores = { tp1: [60, 70], tp2: [80] };
  g2.formative = { tp1: 65, tp2: 80, tp3: null, tp4: null };
  g2.summative = { slm1: 100, slm2: null, sas: 74 };

  const mtkCustom = { ...mtk, tpCount: 2, slmCount: 2, tpKktpCounts: [2, 1] };
  const s1 = computeGradeSummary('S1', mtkCustom, g1, DEFAULT_GRADING_CONFIG);
  const s2 = computeGradeSummary('S2', mtkCustom, g2, DEFAULT_GRADING_CONFIG);

  const avgs = computeGradebookColumnAverages(
    [
      { record: g1, summary: s1 },
      { record: g2, summary: s2 },
    ],
    ['tp1', 'tp2'],
    [2, 1],
    ['slm1', 'slm2'],
  );

  assert.equal(avgs.sakit, 1);
  assert.equal(avgs.ijin, 1);
  assert.equal(avgs.alfa, 0);
  assert.equal(avgs.keaktifan, 80);
  assert.equal(avgs.sikap, 80); // ignores null in g2
  assert.deepEqual(avgs.tpKktp[0], [70, 80]);
  assert.deepEqual(avgs.tpKktp[1], [90]);
  assert.equal(avgs.tpAvg[0], 75);
  assert.equal(avgs.slm[0], 90);
  assert.equal(avgs.slm[1], 90); // ignores null in g2
  assert.equal(avgs.sas, 80);
  assert.equal(avgs.nilaiRapor, Math.round(((s1.nilaiRapor ?? 0) + (s2.nilaiRapor ?? 0)) / 2));

  const emptyAvgs = computeGradebookColumnAverages([], ['tp1', 'tp2'], [2, 1], ['slm1', 'slm2']);
  assert.equal(emptyAvgs.sakit, null);
  assert.equal(emptyAvgs.nilaiRapor, null);
  assert.equal(emptyAvgs.predikat.kode, '-');
});

test('filterSubjectsByQuery matches subject name, subject code, and main or per-grade teacher name', async () => {
  const { filterSubjectsByQuery } = await import('./grading');
  const sample: SubjectInfo[] = [
    {
      ...SUBJECTS[0],
      id: 'pai',
      code: 'PAI',
      name: 'Pendidikan Agama dan Budi Pekerti',
      shortName: 'Agama',
      teacherName: 'H. Ahmad Fauzi, S.Pd.I.',
    },
    {
      ...SUBJECTS[3],
      id: 'mtk',
      code: 'MTK',
      name: 'Matematika',
      shortName: 'Matematika',
      teacherName: 'Budi Santoso, S.Pd.',
      gradeConfigs: {
        4: {
          tpCount: 4,
          slmCount: 2,
          tpLabels: ['Bilangan', 'Pecahan', 'Geometri', 'Data'],
          teacherName: 'Rina Wijaya, M.Pd.',
        },
      },
    },
    {
      ...SUBJECTS[2],
      id: 'bindo',
      code: 'BIN',
      name: 'Bahasa Indonesia',
      shortName: 'B. Indonesia',
      teacherName: 'Siti Aminah, S.Pd.',
    },
  ];

  assert.equal(filterSubjectsByQuery(sample, '').length, 3);
  assert.equal(filterSubjectsByQuery(sample, '   ').length, 3);
  assert.deepEqual(
    filterSubjectsByQuery(sample, 'mtk').map((s) => s.id),
    ['mtk'],
  );
  assert.deepEqual(
    filterSubjectsByQuery(sample, 'bahasa').map((s) => s.id),
    ['bindo'],
  );
  assert.deepEqual(
    filterSubjectsByQuery(sample, 'ahmad fauzi').map((s) => s.id),
    ['pai'],
  );
  assert.deepEqual(
    filterSubjectsByQuery(sample, 'rina wijaya').map((s) => s.id),
    ['mtk'],
  );
  assert.deepEqual(
    filterSubjectsByQuery(sample, 's.pd.').map((s) => s.id),
    ['pai', 'mtk', 'bindo'],
  );
  assert.equal(filterSubjectsByQuery(sample, 'tidak ada').length, 0);
});

test('clampSubjectKkm and resolveSubjectKkm default to 70 and clamp values between 0 and 100', async () => {
  const { DEFAULT_SUBJECT_KKM, clampSubjectKkm, resolveSubjectKkm } = await import('./grading');

  assert.equal(DEFAULT_SUBJECT_KKM, 70);
  assert.equal(clampSubjectKkm(undefined), 70);
  assert.equal(clampSubjectKkm(null), 70);
  assert.equal(clampSubjectKkm(Number.NaN), 70);
  assert.equal(clampSubjectKkm(-5), 0);
  assert.equal(clampSubjectKkm(120), 100);
  assert.equal(clampSubjectKkm(74.6), 75);

  assert.equal(resolveSubjectKkm(undefined), 70);
  assert.equal(resolveSubjectKkm({}), 70);
  assert.equal(resolveSubjectKkm({}, 75), 75);
  assert.equal(resolveSubjectKkm({ kkm: 80 }, 70), 80);
  assert.equal(resolveSubjectKkm({ kkm: 0 }, 70), 0);
});

test('normalizeTpKktpLabels and getKktpLabelForTp normalize, omit empty, and resolve per grade', async () => {
  const { normalizeTpKktpLabels, getKktpLabelForTp } = await import('./grading');

  // Normalizes to TP count and KKTP counts, omits empty entries when requested
  const normalized = normalizeTpKktpLabels(
    {
      tp1: ['  Mengenal huruf hijaiyah  ', 'Menghafal surat pendek', 'Extra ignored'],
      tp2: ['   '],
    },
    2,
    [2, 1],
    undefined,
    { trim: true, omitEmpty: true },
  );
  assert.deepEqual(normalized, {
    tp1: ['Mengenal huruf hijaiyah', 'Menghafal surat pendek'],
  });

  const subject: SubjectInfo = {
    id: 'pai',
    code: 'PAI',
    name: 'Pendidikan Agama',
    shortName: 'PAI',
    tpCount: 2,
    slmCount: 2,
    tpLabels: ['TP 1', 'TP 2'],
    tpKktpCounts: [2, 1],
    tpKktpLabels: {
      tp1: ['Membaca doa', 'Menulis huruf'],
      tp2: ['Praktik wudhu'],
    },
    gradeConfigs: {
      4: {
        tpCount: 2,
        slmCount: 2,
        tpLabels: ['TP 1 Kls 4', 'TP 2 Kls 4'],
        tpKktpCounts: [2, 1],
        tpKktpLabels: {
          tp1: ['Tadarus QS Al-Hujurat', 'Menjelaskan isi pokok'],
        },
      },
    },
  };

  const resolved4A = resolveSubjectForRombel(subject, '4A');
  assert.equal(getKktpLabelForTp(resolved4A, 0, 0), 'Tadarus QS Al-Hujurat');
  assert.equal(getKktpLabelForTp(resolved4A, 0, 1), 'Menjelaskan isi pokok');
  // Falls back to subject-level tp2 KKTP label if grade 4 doesn't override tp2
  assert.equal(getKktpLabelForTp(resolved4A, 1, 0), 'Praktik wudhu');

  const resolved1A = resolveSubjectForRombel(subject, '1A');
  assert.equal(getKktpLabelForTp(resolved1A, 0, 0), 'Membaca doa');
  assert.equal(getKktpLabelForTp(resolved1A, 0, 5), '');
});

test('non-admin account with stale member role=admin cannot view or edit other teachers subjects or grades', async () => {
  const {
    canEditSubjectGrade,
    filterSubjectsForTeacher,
    filterGradesForTeacher,
  } = await import('./grading');

  const subjects: SubjectInfo[] = [
    {
      ...SUBJECTS[0],
      id: 'sub_other',
      name: 'Mapel Guru Lain',
      authorId: 'guru-b',
      rombels: ['4A', '4B'],
    },
    {
      ...SUBJECTS[1],
      id: 'sub_own',
      name: 'Mapel Buatan Sendiri',
      authorId: 'guru-a',
      rombels: ['4A', '4B'],
    },
    {
      ...SUBJECTS[2],
      id: 'sub_assigned',
      name: 'Mapel Ditugaskan',
      authorId: 'guru-b',
      rombels: ['4A', '4B'],
    },
  ];

  const staleAdminMember = {
    role: 'admin' as const,
    assignedSubjectIds: [],
    assignedRombels: [],
  };

  // Without explicit admin flag or ownership/assignment, stale member.role='admin' gets ZERO access to other teachers' subjects
  assert.equal(
    canEditSubjectGrade('sub_other', '4A', subjects, false, staleAdminMember, 'guru-a'),
    false,
  );
  assert.equal(
    canEditSubjectGrade('sub_assigned', '4A', subjects, false, staleAdminMember, 'guru-a'),
    false,
  );
  // Still allowed on self-authored subject
  assert.equal(
    canEditSubjectGrade('sub_own', '4A', subjects, false, staleAdminMember, 'guru-a'),
    true,
  );

  const visibleWithStaleRole = filterSubjectsForTeacher(
    subjects,
    false,
    staleAdminMember,
    ['4A', '4B'],
    'guru-a',
  );
  assert.deepEqual(
    visibleWithStaleRole.map((s) => s.id),
    ['sub_own'],
  );

  const sampleGrades = {
    '1_4A_sub_other_s1': { subjectId: 'sub_other', rombel: '4A' },
    '1_4A_sub_own_s1': { subjectId: 'sub_own', rombel: '4A' },
    '1_4A_sub_assigned_s1': { subjectId: 'sub_assigned', rombel: '4A' },
    '1_4B_sub_assigned_s2': { subjectId: 'sub_assigned', rombel: '4B' },
  };
  assert.deepEqual(
    Object.keys(
      filterGradesForTeacher(sampleGrades, false, staleAdminMember, subjects, 'guru-a'),
    ),
    ['1_4A_sub_own_s1'],
  );

  // When assigned strictly to sub_assigned in rombel 4A, 4B and sub_other remain denied
  const scopedMember = {
    role: 'teacher' as const,
    assignedSubjectIds: ['sub_assigned'],
    assignedRombels: ['4A'],
  };
  assert.equal(
    canEditSubjectGrade('sub_other', '4A', subjects, false, scopedMember, 'guru-a'),
    false,
  );
  assert.equal(
    canEditSubjectGrade('sub_assigned', '4A', subjects, false, scopedMember, 'guru-a'),
    true,
  );
  assert.equal(
    canEditSubjectGrade('sub_assigned', '4B', subjects, false, scopedMember, 'guru-a'),
    false,
  );
  // Authored subject remains accessible even when assignedRombels=['4A']
  assert.equal(
    canEditSubjectGrade('sub_own', '4B', subjects, false, scopedMember, 'guru-a'),
    true,
  );
  assert.deepEqual(
    Object.keys(filterGradesForTeacher(sampleGrades, false, scopedMember, subjects, 'guru-a')),
    ['1_4A_sub_own_s1', '1_4A_sub_assigned_s1'],
  );
});

test('penanggung jawab teachers can manage assigned subjects without cross-teacher edit or delete privileges', async () => {
  const { canDeleteSubject, canManageSubject, sanitizeSubjectId } = await import('./grading');

  const adminCreatedSubject: SubjectInfo = {
    ...SUBJECTS[0],
    id: 'Mapel_Khusus_Kelas4_2026',
    name: 'Bahasa Daerah',
    authorId: 'admin-uid',
    rombels: ['4A', '4B'],
  };
  const selfCreatedSubject: SubjectInfo = {
    ...SUBJECTS[1],
    id: 'sub_guru_a',
    name: 'Prakarya',
    authorId: 'guru-a',
    rombels: ['4A'],
  };
  const otherTeacherSubject: SubjectInfo = {
    ...SUBJECTS[2],
    id: 'sub_guru_b',
    name: 'Seni Tari',
    authorId: 'guru-b',
    rombels: ['4A'],
  };

  const assignedTeacherMember = {
    role: 'teacher' as const,
    assignedSubjectIds: ['Mapel_Khusus_Kelas4_2026'],
  };

  // Penanggung jawab teacher CAN manage both self-authored and admin-assigned subjects
  assert.equal(canManageSubject(selfCreatedSubject, false, assignedTeacherMember, 'guru-a'), true);
  assert.equal(canManageSubject(adminCreatedSubject, false, assignedTeacherMember, 'guru-a'), true);
  // Cross-teacher unauthorized edits remain strictly denied
  assert.equal(canManageSubject(otherTeacherSubject, false, assignedTeacherMember, 'guru-a'), false);
  assert.equal(canManageSubject(adminCreatedSubject, false, assignedTeacherMember, undefined), false);
  // Admin can manage any subject
  assert.equal(canManageSubject(otherTeacherSubject, true, assignedTeacherMember, 'admin-uid'), true);

  // Assigned teachers cannot delete admin/other-authored subjects, only self-authored (or admin)
  assert.equal(canDeleteSubject(selfCreatedSubject, false, 'guru-a'), true);
  assert.equal(canDeleteSubject(adminCreatedSubject, false, 'guru-a'), false);
  assert.equal(canDeleteSubject(otherTeacherSubject, false, 'guru-a'), false);
  assert.equal(canDeleteSubject(adminCreatedSubject, true, 'admin-uid'), true);

  // Subject ID sanitization preserves valid case, underscores, hyphens, and up to 64 chars
  assert.equal(sanitizeSubjectId('Mapel_Khusus_Kelas4_2026'), 'Mapel_Khusus_Kelas4_2026');
  const fortyEightCharId = 'Matematika_Kelas_4A_Semester_Ganjil_Tahun_2026_X';
  assert.equal(fortyEightCharId.length, 48);
  assert.equal(sanitizeSubjectId(fortyEightCharId), fortyEightCharId);
  assert.equal(sanitizeSubjectId('  sub_A-1!@#  '), 'sub_A-1');
  assert.equal(sanitizeSubjectId('a'.repeat(80)).length, 64);
});

test('buildGradeRecordId and findGradeRecordForStudent handle sanitized and >128 char grade keys', async () => {
  const { buildGradeRecordId, createEmptyGrade, findGradeRecordForStudent } = await import('./grading');

  const longSubjectId = 'mapel_super_panjang_yang_mendekati_batas_64_karakter_1234567890';
  const longStudentId = 'siswa_dengan_id_yang_sangat_panjang_sekali_untuk_menguji_pemotongan_128_karakter_0123456789abcdef';
  const builtId = buildGradeRecordId('1', '4A', longSubjectId, longStudentId);

  assert.ok(builtId.length <= 128);
  assert.match(builtId, /^[a-zA-Z0-9_\-]+$/);

  const emptyGrade = createEmptyGrade(longStudentId, '4A', longSubjectId, '1');
  assert.equal(emptyGrade.id, builtId);

  // Exact match
  const gradesMap = {
    [builtId]: emptyGrade,
  };
  assert.equal(
    findGradeRecordForStudent(gradesMap, longStudentId, '4A', longSubjectId, '1')?.id,
    builtId,
  );

  // Legacy doc keyed differently in Firestore still matches by identity tuple
  const legacyDoc = { ...emptyGrade, id: 'legacy_firestore_doc_id' };
  const legacyMap = {
    legacy_firestore_doc_id: legacyDoc,
  };
  assert.equal(
    findGradeRecordForStudent(legacyMap, longStudentId, '4A', longSubjectId, '1')?.id,
    'legacy_firestore_doc_id',
  );
  assert.equal(
    findGradeRecordForStudent(legacyMap, longStudentId, '4B', longSubjectId, '1'),
    undefined,
  );
});

test('buildSubjectGradeCloudFields separates immutable create identity fields from update mutable fields', async () => {
  const { buildSubjectGradeCloudFields, createEmptyGrade } = await import('./grading');

  const record = createEmptyGrade('stu/101', '4A', 'mtk_khusus', '2');
  record.attendance = { sakit: -2, ijin: 3.6, alfa: 500 };
  record.participation = { keaktifan: 105, sikap: -4 };
  record.formative = { tp1: 88.6, tp2: null, tp3: 75, tp4: 90 };
  record.kktpScores = { tp1: [80, 120, -10] };
  record.summative = { slm1: 92, slm2: 85, sas: 89 };
  record.customDescription = 'D'.repeat(600);

  const { gradeId, createIdentityFields, mutableFields } = buildSubjectGradeCloudFields(
    record,
    'teacher_uid_123',
  );

  assert.match(gradeId, /^[a-zA-Z0-9_\-]+$/);
  assert.equal(createIdentityFields.studentId, 'stu_101');
  assert.equal(createIdentityFields.rombel, '4A');
  assert.equal(createIdentityFields.subjectId, 'mtk_khusus');
  assert.equal(createIdentityFields.semester, '2');
  assert.equal(createIdentityFields.authorId, 'teacher_uid_123');

  // Update payload must not resend immutable identity fields or authorId
  assert.equal('studentId' in mutableFields, false);
  assert.equal('rombel' in mutableFields, false);
  assert.equal('subjectId' in mutableFields, false);
  assert.equal('semester' in mutableFields, false);
  assert.equal('authorId' in mutableFields, false);

  // Clamping and sanitization
  assert.equal(mutableFields.sakit, 0);
  assert.equal(mutableFields.ijin, 4);
  assert.equal(mutableFields.alfa, 365);
  assert.equal(mutableFields.keaktifan, 100);
  assert.equal(mutableFields.sikap, 0);
  assert.equal(mutableFields.tp1, 89);
  assert.equal(mutableFields.tp2, null);
  assert.deepEqual(mutableFields.kktpScores, { tp1: [80, 100, 0] });
  assert.equal((mutableFields.customDescription as string).length, 500);
  assert.equal(mutableFields.updatedBy, 'teacher_uid_123');
});

test('validateCloudActorUid preserves valid Firebase UIDs verbatim and rejects unsafe characters', async () => {
  const { validateCloudActorUid } = await import('./grading');

  const mixedCaseUid = 'AbCdEf123_456-XyZ';
  assert.equal(validateCloudActorUid(`  ${mixedCaseUid}  `), mixedCaseUid);
  assert.equal(validateCloudActorUid('0'.repeat(128)), '0'.repeat(128));

  assert.throws(() => validateCloudActorUid(''));
  assert.throws(() => validateCloudActorUid('   '));
  assert.throws(() => validateCloudActorUid(null));
  assert.throws(() => validateCloudActorUid(undefined));
  assert.throws(() => validateCloudActorUid('uid/with/slash'));
  assert.throws(() => validateCloudActorUid('uid.with.dot'));
  assert.throws(() => validateCloudActorUid('a'.repeat(129)));
});

test('buildSubjectGradeCloudFields create payload satisfies all required and allowed keys of firestore.rules isValidSubjectGrade', async () => {
  const { buildSubjectGradeCloudFields, createEmptyGrade } = await import('./grading');

  const requiredCreateKeys = [
    'studentId', 'rombel', 'subjectId', 'semester',
    'sakit', 'ijin', 'alfa',
    'keaktifan', 'sikap',
    'tp1', 'tp2', 'tp3', 'tp4',
    'slm1', 'slm2', 'sas',
    'customDescription', 'authorId', 'createdAt', 'updatedAt',
  ];
  const allowedCreateKeys = new Set([
    'studentId', 'rombel', 'subjectId', 'semester',
    'sakit', 'ijin', 'alfa',
    'keaktifan', 'sikap',
    'tp1', 'tp2', 'tp3', 'tp4', 'tp5', 'tp6', 'tp7', 'tp8', 'tp9', 'tp10',
    'kktpScores',
    'slm1', 'slm2', 'slm3', 'slm4', 'slm5', 'slm6', 'slm7', 'slm8',
    'sts', 'sas',
    'customDescription', 'authorId', 'updatedBy', 'createdAt', 'updatedAt',
  ]);

  const record = createEmptyGrade('6A_212201078', '6A', 'mapel_1_mxinpim3_fa7gn0', '1');
  const { gradeId, createIdentityFields, mutableFields } = buildSubjectGradeCloudFields(
    record,
    'TeacherUid_CaseSensitive99',
  );

  assert.equal(gradeId, '1_6A_mapel_1_mxinpim3_fa7gn0_6A_212201078');
  const simulatedCreateDoc = {
    ...createIdentityFields,
    ...mutableFields,
    createdAt: 'SERVER_TIMESTAMP',
    updatedAt: 'SERVER_TIMESTAMP',
  };

  for (const reqKey of requiredCreateKeys) {
    assert.equal(
      reqKey in simulatedCreateDoc,
      true,
      `Missing required Firestore key: ${reqKey}`,
    );
  }
  for (const key of Object.keys(simulatedCreateDoc)) {
    assert.equal(
      allowedCreateKeys.has(key),
      true,
      `Disallowed Firestore key on create: ${key}`,
    );
  }
});

test('buildSubjectGradeUpdatePayload sends minimal changed fields and preserves existing identity fields', async () => {
  const {
    buildSubjectGradeCloudFields,
    buildSubjectGradeUpdatePayload,
    createEmptyGrade,
  } = await import('./grading');

  const record = createEmptyGrade('6A_212201044', '6A', 'mapel_1_mxinpim3_fa7gn0', '1');
  record.formative.tp1 = 88;
  record.formative.tp2 = 91;
  record.kktpScores = { tp1: [85, 91] };

  const { createIdentityFields, mutableFields } = buildSubjectGradeCloudFields(
    record,
    'IrmPi3m49caudBKk8w5doZ7tFiE3',
  );

  const existingDoc: Record<string, unknown> = {
    studentId: '6A_212201044',
    rombel: '6A',
    subjectId: 'mapel_1_mxinpim3_fa7gn0',
    semester: '1',
    authorId: 'IrmPi3m49caudBKk8w5doZ7tFiE3',
    createdAt: { seconds: 1700000000 },
    sakit: 0,
    ijin: 0,
    alfa: 0,
    keaktifan: null,
    sikap: null,
    tp1: 80,
    tp2: 91,
    tp3: null,
    tp4: null,
    slm1: null,
    slm2: null,
    sas: null,
    customDescription: '',
    updatedBy: 'IrmPi3m49caudBKk8w5doZ7tFiE3',
  };

  const { updateFields, needsCreatedAtBackfill } = buildSubjectGradeUpdatePayload(
    existingDoc,
    createIdentityFields,
    mutableFields,
  );

  assert.equal(needsCreatedAtBackfill, false);
  assert.deepEqual(Object.keys(updateFields).sort(), ['kktpScores', 'tp1']);
  assert.equal(updateFields.tp1, 88);
  assert.deepEqual(updateFields.kktpScores, { tp1: [85, 91] });
  assert.equal('studentId' in updateFields, false);
  assert.equal('authorId' in updateFields, false);
});

test('buildSubjectGradeUpdatePayload backfills missing legacy identity/audit fields and clears removed kktpScores', async () => {
  const {
    buildSubjectGradeCloudFields,
    buildSubjectGradeUpdatePayload,
    createEmptyGrade,
  } = await import('./grading');

  const record = createEmptyGrade('6A_212201044', '6A', 'mapel_1_mxinpim3_fa7gn0', '1');
  record.formative.tp1 = 84;

  const { createIdentityFields, mutableFields } = buildSubjectGradeCloudFields(
    record,
    'IrmPi3m49caudBKk8w5doZ7tFiE3',
  );

  const legacyDoc: Record<string, unknown> = {
    sakit: 0,
    ijin: 0,
    alfa: 0,
    tp1: 75,
    kktpScores: { tp1: [70, 80] },
  };

  const { updateFields, needsCreatedAtBackfill } = buildSubjectGradeUpdatePayload(
    legacyDoc,
    createIdentityFields,
    mutableFields,
  );

  assert.equal(needsCreatedAtBackfill, true);
  assert.equal(updateFields.studentId, '6A_212201044');
  assert.equal(updateFields.rombel, '6A');
  assert.equal(updateFields.subjectId, 'mapel_1_mxinpim3_fa7gn0');
  assert.equal(updateFields.semester, '1');
  assert.equal(updateFields.authorId, 'IrmPi3m49caudBKk8w5doZ7tFiE3');
  assert.equal(updateFields.tp1, 84);
  assert.equal(updateFields.kktpScores, null);
});

test('buildSubjectGradeUpdatePayload repairs null or empty legacy identity and createdAt fields', async () => {
  const {
    buildSubjectGradeCloudFields,
    buildSubjectGradeUpdatePayload,
    createEmptyGrade,
  } = await import('./grading');

  const record = createEmptyGrade('6C_252605099', '6C', 'mapel_1_mxinpim3_fa7gn0', '1');
  record.formative.tp1 = 90;

  const { createIdentityFields, mutableFields } = buildSubjectGradeCloudFields(
    record,
    'IrmPi3m49caudBKk8w5doZ7tFiE3',
  );

  const brokenLegacyDoc: Record<string, unknown> = {
    studentId: '',
    rombel: null,
    subjectId: '',
    semester: null,
    authorId: '',
    createdAt: null,
    tp1: 75,
  };

  const { updateFields, needsCreatedAtBackfill } = buildSubjectGradeUpdatePayload(
    brokenLegacyDoc,
    createIdentityFields,
    mutableFields,
  );

  assert.equal(needsCreatedAtBackfill, true);
  assert.equal(updateFields.studentId, '6C_252605099');
  assert.equal(updateFields.rombel, '6C');
  assert.equal(updateFields.subjectId, 'mapel_1_mxinpim3_fa7gn0');
  assert.equal(updateFields.semester, '1');
  assert.equal(updateFields.authorId, 'IrmPi3m49caudBKk8w5doZ7tFiE3');
  assert.equal(updateFields.tp1, 90);
});

test('getKurikulumMerdekaPhase maps SD grade levels 1-6 to Fase A, B, and C', async () => {
  const { getKurikulumMerdekaPhase } = await import('./grading');

  assert.equal(getKurikulumMerdekaPhase('1A').phase, 'A');
  assert.equal(getKurikulumMerdekaPhase('2C').phase, 'A');
  assert.equal(getKurikulumMerdekaPhase('3A').phase, 'B');
  assert.equal(getKurikulumMerdekaPhase(4).phase, 'B');
  assert.equal(getKurikulumMerdekaPhase('5B').phase, 'C');
  assert.equal(getKurikulumMerdekaPhase(6).phase, 'C');
});

test('sanitizeClassProfiles merges legacy homeroomTeachers and validates rombel keys and bounds', async () => {
  const { sanitizeClassProfiles } = await import('./grading');

  const sanitized = sanitizeClassProfiles(
    {
      '1A': {
        rombel: '1A',
        homeroomTeacher: '  Ibu Siti, S.Pd.  ',
        assistantTeacher: '  Pak Budi, S.Pd.  ',
        assistantRole: 'Guru Pendamping',
        room: 'Ruang 1A',
        capacity: 30,
        notes: 'Kelas inklusi',
      },
      '7Z': {
        rombel: '7Z',
        homeroomTeacher: 'Invalid Grade',
      },
      '2B': {
        rombel: '2B',
        homeroomTeacher: 'Ibu Rina',
        capacity: 250,
      },
    },
    {
      '3A': 'Pak Ahmad, S.Pd.',
    },
  );

  assert.equal('7Z' in sanitized, false);
  assert.equal(sanitized['1A'].homeroomTeacher, 'Ibu Siti, S.Pd.');
  assert.equal(sanitized['1A'].assistantTeacher, 'Pak Budi, S.Pd.');
  assert.equal(sanitized['1A'].assistantRole, 'Guru Pendamping');
  assert.equal(sanitized['1A'].room, 'Ruang 1A');
  assert.equal(sanitized['1A'].capacity, 30);
  assert.equal(sanitized['1A'].notes, 'Kelas inklusi');
  assert.equal(sanitized['2B'].capacity, 100);
  assert.equal(sanitized['3A'].homeroomTeacher, 'Pak Ahmad, S.Pd.');
});

test('syncHomeroomTeachersAndClassProfiles and setHomeroomTeacherInSchool keep maps synchronized', async () => {
  const {
    setHomeroomTeacherInSchool,
    syncHomeroomTeachersAndClassProfiles,
  } = await import('./grading');

  const base = {
    ...DEFAULT_SCHOOL_PROFILE,
    homeroomTeachers: { '1A': 'Ibu A' },
    classProfiles: {
      '1A': {
        rombel: '1A',
        homeroomTeacher: 'Ibu A',
        assistantTeacher: 'Pak Pendamping',
        room: 'Lt. 1 Ruang 01',
      },
      '1E': {
        rombel: '1E',
        homeroomTeacher: '',
        room: 'Ruang Baru',
      },
    },
  };

  const synced = syncHomeroomTeachersAndClassProfiles(base);
  assert.equal(synced.homeroomTeachers['1A'], 'Ibu A');
  assert.equal('1E' in synced.homeroomTeachers, false);
  assert.equal(synced.classProfiles?.['1E']?.room, 'Ruang Baru');

  const updated = setHomeroomTeacherInSchool(synced, '1E', 'Ibu Eka, S.Pd.');
  assert.equal(updated.homeroomTeachers['1E'], 'Ibu Eka, S.Pd.');
  assert.equal(updated.classProfiles?.['1E']?.homeroomTeacher, 'Ibu Eka, S.Pd.');
  assert.equal(updated.classProfiles?.['1E']?.room, 'Ruang Baru');
});

test('getEffectiveSchoolRombels and computeClassDirectorySummaries aggregate configured classes and stats', async () => {
  const {
    computeClassDirectorySummaries,
    getEffectiveAdminRombels,
    getEffectiveSchoolRombels,
  } = await import('./grading');

  const students: Student[] = [
    { id: '1A_1', nis: '101', name: 'Aldi', gender: 'L', rombel: '1A' },
    { id: '1A_2', nis: '102', name: 'Bela', gender: 'P', rombel: '1A' },
  ];
  const subjects: SubjectInfo[] = [
    {
      id: 'mtk',
      code: 'MTK',
      name: 'Matematika',
      shortName: 'Matematika',
      teacherName: 'Pak Andi',
      rombels: ['1A', '1E'],
      tpCount: 2,
      slmCount: 1,
      tpLabels: ['Bilangan', 'Geometri'],
    },
  ];
  const school = {
    homeroomTeachers: { '1A': 'Ibu Siti', '2A': 'Pak Budi' },
    classProfiles: {
      '1A': {
        rombel: '1A',
        homeroomTeacher: 'Ibu Siti',
        assistantTeacher: 'Kak Tari',
        capacity: 20,
      },
      '1E': {
        rombel: '1E',
        homeroomTeacher: '',
        room: 'Ruang 1E',
      },
    },
  };

  const rombels = getEffectiveSchoolRombels(students, school);
  assert.deepEqual(rombels, ['1A', '1E', '2A']);
  assert.deepEqual(getEffectiveAdminRombels(students, subjects, school), ['1A', '1E', '2A']);

  const summaries = computeClassDirectorySummaries({
    rombels,
    students,
    subjects,
    grades: {
      '1_1A_mtk_1A_1': {
        id: '1_1A_mtk_1A_1',
        studentId: '1A_1',
        rombel: '1A',
        subjectId: 'mtk',
        semester: '1',
        attendance: { sakit: 0, ijin: 0, alfa: 0 },
        participation: { keaktifan: 90, sikap: 90 },
        formative: { tp1: 90, tp2: 90, tp3: null, tp4: null },
        summative: { slm1: 90, slm2: null, sas: 90 },
      },
    },
    school,
    config: DEFAULT_GRADING_CONFIG,
    semester: '1',
  });

  const class1A = summaries.find((s) => s.rombel === '1A')!;
  assert.equal(class1A.phase, 'A');
  assert.equal(class1A.totalStudents, 2);
  assert.equal(class1A.maleCount, 1);
  assert.equal(class1A.femaleCount, 1);
  assert.equal(class1A.subjectCount, 1);
  assert.deepEqual(class1A.assignedTeachers, ['Pak Andi']);
  assert.equal(class1A.gradedStudentCount, 1);
  assert.equal(class1A.occupancyPct, 10);
  assert.equal(class1A.profile.assistantTeacher, 'Kak Tari');

  const class1E = summaries.find((s) => s.rombel === '1E')!;
  assert.equal(class1E.totalStudents, 0);
  assert.equal(class1E.profile.room, 'Ruang 1E');
});

