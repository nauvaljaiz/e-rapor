import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  ClassAttendanceSession,
  Student,
  StudentSubjectGrade,
  SubjectInfo,
} from '../types/rapor';
import { DEFAULT_GRADING_CONFIG } from './grading';
import {
  applyAttendanceRecapToSubjectGrades,
  areDailyDraftsEqual,
  buildAttendanceSessionId,
  buildBaselineDraftByDate,
  buildClassAttendanceCsvExport,
  buildInitialDailyDraft,
  computeDailyAttendanceCounts,
  computeSemesterStudentAttendanceRecap,
  formatShortAttendanceDateParts,
  formatWeekRangeLabel,
  getClassAttendanceSessions,
  getDisplayedAttendanceDates,
  getEffectiveWeekDates,
  getNextAttendanceStatus,
  getTodayLocalIsoDate,
  getWeekStartMonday,
  groupSessionsByWeek,
  isValidAttendanceDate,
  mergeDraftSessionsForRecap,
  normalizeAttendanceStatus,
  normalizeClassAttendanceSession,
  parseAttendanceCodeKey,
  sanitizeAttendanceLogsMap,
  sanitizeAttendanceRecords,
  shiftIsoDate,
} from './attendance';

const sampleStudents: Student[] = [
  { id: '1A_102', nis: '102', name: 'Budi Santoso', gender: 'L', rombel: '1A' },
  { id: '1A_101', nis: '101', name: 'Ani Wijaya', gender: 'P', rombel: '1A' },
  { id: '1A_103', nis: '103', name: 'Citra Dewi', gender: 'P', rombel: '1A' },
];

const sampleSubjects: SubjectInfo[] = [
  {
    id: 'mtk',
    code: 'MTK',
    name: 'Matematika',
    shortName: 'Matematika',
    rombels: ['1A', '2A'],
    tpCount: 4,
    slmCount: 2,
    tpLabels: ['TP1', 'TP2', 'TP3', 'TP4'],
  },
  {
    id: 'bindo',
    code: 'BIN',
    name: 'Bahasa Indonesia',
    shortName: 'B. Indonesia',
    rombels: ['1A'],
    tpCount: 4,
    slmCount: 2,
    tpLabels: ['TP1', 'TP2', 'TP3', 'TP4'],
  },
  {
    id: 'ipas',
    code: 'IPAS',
    name: 'IPAS',
    shortName: 'IPAS',
    rombels: ['3A'],
    tpCount: 4,
    slmCount: 2,
    tpLabels: ['TP1', 'TP2', 'TP3', 'TP4'],
  },
];

test('isValidAttendanceDate validates real calendar YYYY-MM-DD dates', () => {
  assert.equal(isValidAttendanceDate('2026-08-17'), true);
  assert.equal(isValidAttendanceDate('2024-02-29'), true); // leap year
  assert.equal(isValidAttendanceDate('2025-02-29'), false); // non-leap year
  assert.equal(isValidAttendanceDate('2025-13-01'), false);
  assert.equal(isValidAttendanceDate('17-08-2026'), false);
  assert.equal(isValidAttendanceDate(''), false);
});

test('getTodayLocalIsoDate formats local date cleanly as YYYY-MM-DD', () => {
  const dt = new Date(2026, 2, 5, 23, 45, 0); // March 5, 2026 local
  assert.equal(getTodayLocalIsoDate(dt), '2026-03-05');
});

test('buildAttendanceSessionId builds Firestore-safe deterministic ID', () => {
  assert.equal(buildAttendanceSessionId('1', '1A', '2026-08-17'), '1_1A_2026-08-17');
  assert.equal(buildAttendanceSessionId('2', '4B', '2026-01-12'), '2_4B_2026-01-12');
});

test('normalizeAttendanceStatus and sanitizeAttendanceRecords clean inputs and enforce note length', () => {
  assert.equal(normalizeAttendanceStatus('hadir'), 'H');
  assert.equal(normalizeAttendanceStatus('s'), 'S');
  assert.equal(normalizeAttendanceStatus('izin'), 'I');
  assert.equal(normalizeAttendanceStatus('alpha'), 'A');
  assert.equal(normalizeAttendanceStatus('invalid'), 'H');

  const longNote = 'Demam tinggi '.repeat(20);
  const cleaned = sanitizeAttendanceRecords({
    '1A_101': { status: 'S', note: `  ${longNote}  ` },
    '1A_102': { status: 'I', note: '   ' },
    '': { status: 'A' },
  });

  assert.equal(cleaned['1A_101']?.status, 'S');
  assert.equal(cleaned['1A_101']?.note?.length, 120);
  assert.deepEqual(cleaned['1A_102'], { status: 'I' });
  assert.equal('' in cleaned, false);
});

test('normalizeClassAttendanceSession and sanitizeAttendanceLogsMap reject invalid records', () => {
  const valid = normalizeClassAttendanceSession({
    rombel: '1A',
    semester: '1',
    date: '2026-08-17',
    records: { '1A_101': { status: 'H' } },
  });
  assert.ok(valid);
  assert.equal(valid.id, '1_1A_2026-08-17');

  const logs = sanitizeAttendanceLogsMap({
    bad_date: { rombel: '1A', semester: '1', date: '2026-02-30', records: {} },
    bad_rombel: { rombel: '9Z', semester: '1', date: '2026-08-17', records: {} },
    good: valid,
  });
  assert.deepEqual(Object.keys(logs), ['1_1A_2026-08-17']);
});

test('buildInitialDailyDraft, areDailyDraftsEqual, and computeDailyAttendanceCounts track daily sheet', () => {
  const saved: ClassAttendanceSession = {
    id: '1_1A_2026-08-17',
    rombel: '1A',
    semester: '1',
    date: '2026-08-17',
    records: {
      '1A_101': { status: 'S', note: 'Surat dokter' },
      '1A_102': { status: 'A' },
    },
  };

  const draft = buildInitialDailyDraft(sampleStudents, saved);
  assert.equal(draft['1A_101'].status, 'S');
  assert.equal(draft['1A_101'].note, 'Surat dokter');
  assert.equal(draft['1A_102'].status, 'A');
  assert.equal(draft['1A_103'].status, 'H');

  const draftCopy = { ...draft, '1A_103': { status: 'H' as const } };
  assert.equal(areDailyDraftsEqual(draft, draftCopy), true);
  assert.equal(
    areDailyDraftsEqual(draft, { ...draft, '1A_103': { status: 'I' } }),
    false,
  );

  const counts = computeDailyAttendanceCounts(sampleStudents, draft);
  assert.deepEqual(counts, {
    totalStudents: 3,
    hadir: 1,
    sakit: 1,
    ijin: 0,
    alfa: 1,
    presentPct: 33,
  });
});

test('computeSemesterStudentAttendanceRecap aggregates across dates and computes attendance score', () => {
  const logs: Record<string, ClassAttendanceSession> = {
    '1_1A_2026-08-17': {
      id: '1_1A_2026-08-17',
      rombel: '1A',
      semester: '1',
      date: '2026-08-17',
      records: {
        '1A_101': { status: 'S' },
        '1A_102': { status: 'H' },
        '1A_103': { status: 'A' },
      },
    },
    '1_1A_2026-08-18': {
      id: '1_1A_2026-08-18',
      rombel: '1A',
      semester: '1',
      date: '2026-08-18',
      records: {
        '1A_101': { status: 'I' },
        '1A_102': { status: 'H' },
        '1A_103': { status: 'A' },
      },
    },
    '2_1A_2026-01-10': {
      id: '2_1A_2026-01-10',
      rombel: '1A',
      semester: '2',
      date: '2026-01-10',
      records: {
        '1A_101': { status: 'A' },
      },
    },
  };

  const sem1Sessions = getClassAttendanceSessions(logs, '1A', '1');
  assert.deepEqual(
    sem1Sessions.map((s) => s.date),
    ['2026-08-18', '2026-08-17'],
  );

  const recap = computeSemesterStudentAttendanceRecap(
    sampleStudents,
    sem1Sessions,
    DEFAULT_GRADING_CONFIG,
  );
  // Sorted alphabetically: Ani (101), Budi (102), Citra (103)
  assert.equal(recap[0].student.name, 'Ani Wijaya');
  assert.equal(recap[0].recordedDays, 2);
  assert.equal(recap[0].hadirDays, 0);
  assert.equal(recap[0].sakit, 1);
  assert.equal(recap[0].ijin, 1);
  assert.equal(recap[0].alfa, 0);
  assert.equal(recap[0].presentPct, 0);
  // Default config: potonganSakit=0, potonganIjin=1, potonganAlfa=3 => 100 - (1*0 + 1*1) = 99
  assert.equal(recap[0].nilaiKehadiran, 99);

  assert.equal(recap[1].student.name, 'Budi Santoso');
  assert.equal(recap[1].hadirDays, 2);
  assert.equal(recap[1].nilaiKehadiran, 100);

  assert.equal(recap[2].student.name, 'Citra Dewi');
  assert.equal(recap[2].alfa, 2);
  // 100 - (2 * 3) = 94
  assert.equal(recap[2].nilaiKehadiran, 94);
});

test('applyAttendanceRecapToSubjectGrades syncs S/I/A safely without overwriting scores', () => {
  const sessions: ClassAttendanceSession[] = [
    {
      id: '1_1A_2026-08-17',
      rombel: '1A',
      semester: '1',
      date: '2026-08-17',
      records: {
        '1A_101': { status: 'S' },
        '1A_102': { status: 'H' },
        '1A_103': { status: 'A' },
      },
    },
  ];

  const existingGrades: Record<string, StudentSubjectGrade> = {
    '1_1A_mtk_1A_101': {
      id: '1_1A_mtk_1A_101',
      studentId: '1A_101',
      rombel: '1A',
      subjectId: 'mtk',
      semester: '1',
      attendance: { sakit: 0, ijin: 0, alfa: 0 },
      participation: { keaktifan: 88, sikap: 90 },
      formative: { tp1: 85, tp2: 86, tp3: 87, tp4: 88 },
      summative: { slm1: 84, slm2: 86, sas: 90 },
      customDescription: 'Baik sekali',
    },
  };

  const result = applyAttendanceRecapToSubjectGrades({
    rombel: '1A',
    semester: '1',
    students: sampleStudents,
    subjects: sampleSubjects,
    existingGrades,
    sessions,
  });

  // 3 students * 2 subjects in 1A (mtk & bindo) = 6 records
  assert.equal(result.totalSubjectsAffected, 2);
  assert.equal(result.totalStudentsAffected, 3);
  assert.equal(result.updatedRecords.length, 6);

  const aniMtk = result.updatedRecords.find(
    (g) => g.studentId === '1A_101' && g.subjectId === 'mtk',
  );
  assert.ok(aniMtk);
  assert.deepEqual(aniMtk.attendance, { sakit: 1, ijin: 0, alfa: 0 });
  assert.equal(aniMtk.formative.tp1, 85);
  assert.equal(aniMtk.summative.sas, 90);
  assert.equal(aniMtk.customDescription, 'Baik sekali');
});

test('buildClassAttendanceCsvExport produces safe CSV with BOM and formula escaping', () => {
  const sessions: ClassAttendanceSession[] = [
    {
      id: '1_1A_2026-08-17',
      rombel: '1A',
      semester: '1',
      date: '2026-08-17',
      records: {
        '1A_101': { status: 'S', note: '=SUM(A1)' },
      },
    },
  ];
  const recapRows = computeSemesterStudentAttendanceRecap(sampleStudents, sessions);
  const csv = buildClassAttendanceCsvExport({
    rombel: '1A',
    semester: '1',
    schoolName: 'SDN Nusantara',
    academicYear: '2025/2026',
    sessions,
    recapRows,
  });

  assert.equal(csv.startsWith('\uFEFF'), true);
  assert.equal(csv.includes('Ani Wijaya'), true);
  assert.equal(csv.includes('2026-08-17'), true);
  assert.equal(csv.includes('S (=SUM(A1))'), true);
});

test('spreadsheet attendance grid helpers parse codes, cycle statuses, and sort displayed dates', () => {
  assert.equal(parseAttendanceCodeKey('h'), 'H');
  assert.equal(parseAttendanceCodeKey('SAKIT'), 'S');
  assert.equal(parseAttendanceCodeKey('izin'), 'I');
  assert.equal(parseAttendanceCodeKey('A'), 'A');
  assert.equal(parseAttendanceCodeKey('99'), null);
  assert.equal(parseAttendanceCodeKey('X'), null);

  assert.equal(getNextAttendanceStatus('H'), 'S');
  assert.equal(getNextAttendanceStatus('S'), 'I');
  assert.equal(getNextAttendanceStatus('I'), 'A');
  assert.equal(getNextAttendanceStatus('A'), 'H');

  assert.deepEqual(formatShortAttendanceDateParts('2026-12-17'), {
    dayMonth: '17/12',
    weekdayShort: 'Kam',
  });

  const savedSessions: ClassAttendanceSession[] = [
    {
      id: '1_1A_2026-12-15',
      rombel: '1A',
      semester: '1',
      date: '2026-12-15',
      records: { '1A_101': { status: 'S' } },
    },
    {
      id: '1_1A_2026-12-16',
      rombel: '1A',
      semester: '1',
      date: '2026-12-16',
      records: { '1A_102': { status: 'I' } },
    },
  ];

  assert.deepEqual(getDisplayedAttendanceDates(savedSessions, '2026-12-17'), [
    '2026-12-15',
    '2026-12-16',
    '2026-12-17',
  ]);

  const draftByDate = buildBaselineDraftByDate(sampleStudents, savedSessions, '2026-12-17');
  draftByDate['2026-12-17']['1A_103'] = { status: 'A' };

  const merged = mergeDraftSessionsForRecap({
    rombel: '1A',
    semester: '1',
    students: sampleStudents,
    savedSessions,
    draftByDate,
    activeDate: '2026-12-17',
  });
  assert.equal(merged.length, 3);
  const recap = computeSemesterStudentAttendanceRecap(sampleStudents, merged);
  const citra = recap.find((r) => r.student.id === '1A_103');
  assert.equal(citra?.alfa, 1);
});

test('weekly helpers compute Monday week start, Mon-Sat dates, cross-month labels, and week archive groups', () => {
  // 2026-12-17 is Thursday -> Monday is 2026-12-14
  assert.equal(getWeekStartMonday('2026-12-17'), '2026-12-14');
  // 2026-12-20 is Sunday -> still Monday 2026-12-14 week; 2026-12-21 is Monday -> new week
  assert.equal(getWeekStartMonday('2026-12-20'), '2026-12-14');
  assert.equal(getWeekStartMonday('2026-12-21'), '2026-12-21');

  assert.deepEqual(getEffectiveWeekDates('2026-12-14'), [
    '2026-12-14',
    '2026-12-15',
    '2026-12-16',
    '2026-12-17',
    '2026-12-18',
    '2026-12-19',
  ]);

  assert.equal(shiftIsoDate('2026-12-14', 7), '2026-12-21');
  assert.equal(formatWeekRangeLabel('2026-12-14'), '14–19 Des 2026');
  assert.equal(formatWeekRangeLabel('2026-11-30'), '30 Nov – 5 Des 2026');
  assert.equal(formatWeekRangeLabel('2026-12-28'), '28 Des 2026 – 2 Jan 2027');

  const archivedSessions: ClassAttendanceSession[] = [
    {
      id: '1_1A_2026-12-07',
      rombel: '1A',
      semester: '1',
      date: '2026-12-07',
      records: { '1A_101': { status: 'S' }, '1A_102': { status: 'H' }, '1A_103': { status: 'H' } },
    },
    {
      id: '1_1A_2026-12-15',
      rombel: '1A',
      semester: '1',
      date: '2026-12-15',
      records: { '1A_101': { status: 'H' }, '1A_102': { status: 'I' }, '1A_103': { status: 'A' } },
    },
    {
      id: '1_1A_2026-12-17',
      rombel: '1A',
      semester: '1',
      date: '2026-12-17',
      records: { '1A_101': { status: 'H' }, '1A_102': { status: 'H' }, '1A_103': { status: 'H' } },
    },
  ];

  const groups = groupSessionsByWeek(archivedSessions, sampleStudents);
  assert.equal(groups.length, 2);
  // Newest week first
  assert.equal(groups[0].weekStart, '2026-12-14');
  assert.equal(groups[0].recordedDaysCount, 2);
  assert.equal(groups[0].ijinTotal, 1);
  assert.equal(groups[0].alfaTotal, 1);

  assert.equal(groups[1].weekStart, '2026-12-07');
  assert.equal(groups[1].recordedDaysCount, 1);
  assert.equal(groups[1].sakitTotal, 1);
});

test('getClassAttendanceSessions filters cleanly by academicYear, monthPrefix, and date', () => {
  const logs: Record<string, ClassAttendanceSession> = {
    '1_1A_2025-08-10': {
      id: '1_1A_2025-08-10',
      rombel: '1A',
      semester: '1',
      academicYear: '2025/2026',
      date: '2025-08-10',
      records: { '1A_101': { status: 'H' } },
    },
    '1_1A_2026-08-17': {
      id: '1_1A_2026-08-17',
      rombel: '1A',
      semester: '1',
      academicYear: '2026/2027',
      date: '2026-08-17',
      records: { '1A_101': { status: 'S' } },
    },
    '1_1A_2026-09-02': {
      id: '1_1A_2026-09-02',
      rombel: '1A',
      semester: '1',
      academicYear: '2026/2027',
      date: '2026-09-02',
      records: { '1A_101': { status: 'I' } },
    },
  };

  const year2026 = getClassAttendanceSessions(logs, '1A', '1', { academicYear: '2026/2027' });
  assert.deepEqual(
    year2026.map((s) => s.date),
    ['2026-09-02', '2026-08-17'],
  );

  const augOnly = getClassAttendanceSessions(logs, '1A', '1', {
    academicYear: '2026/2027',
    monthPrefix: '2026-08',
  });
  assert.deepEqual(
    augOnly.map((s) => s.date),
    ['2026-08-17'],
  );

  const exactDate = getClassAttendanceSessions(logs, '1A', '1', { date: '2025-08-10' });
  assert.deepEqual(
    exactDate.map((s) => s.date),
    ['2025-08-10'],
  );
});



