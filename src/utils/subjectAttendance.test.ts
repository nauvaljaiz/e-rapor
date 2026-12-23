import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  Student,
  SubjectAttendanceSession,
  SubjectInfo,
  TeachingSchedule,
} from '../types/rapor';
import {
  buildSubjectAttendanceCsvExport,
  buildSubjectAttendanceSessionId,
  buildTeachingScheduleId,
  computeSubjectAttendanceRecapByStudent,
  computeSubjectAttendanceRecapBySubject,
  filterAndNormalizeRecordsForClassStudents,
  filterSubjectAttendanceSessions,
  findScheduleTimeConflict,
  hasDuplicateSubjectAttendanceSession,
  normalizeSubjectAttendanceSession,
  normalizeTeachingSchedule,
  resolveDefaultScheduleTeacher,
  suggestNextAvailableTimeSlot,
} from './subjectAttendance';

const students5A: Student[] = [
  { id: '5A_101', nis: '101', name: 'Ani Wijaya', gender: 'P', rombel: '5A' },
  { id: '5A_102', nis: '102', name: 'Budi Santoso', gender: 'L', rombel: '5A' },
];

const students5B: Student[] = [
  { id: '5B_201', nis: '201', name: 'Citra Kirana', gender: 'P', rombel: '5B' },
];

const subjects: SubjectInfo[] = [
  {
    id: 'mtk',
    code: 'MTK',
    name: 'Matematika',
    shortName: 'Matematika',
    rombels: ['5A', '5B'],
    tpCount: 4,
    slmCount: 2,
    tpLabels: ['TP1', 'TP2', 'TP3', 'TP4'],
  },
  {
    id: 'bindo',
    code: 'BIN',
    name: 'Bahasa Indonesia',
    shortName: 'B. Indonesia',
    rombels: ['5A'],
    tpCount: 4,
    slmCount: 2,
    tpLabels: ['TP1', 'TP2', 'TP3', 'TP4'],
  },
];

test('TeachingSchedule and SubjectAttendanceSession IDs and normalizers stay deterministic and safe', () => {
  const schId = buildTeachingScheduleId({
    semester: '1',
    academicYear: '2026/2027',
    rombel: '5A',
    subjectId: 'mtk',
    dayOfWeek: 1,
    startTime: '07:30',
  });
  assert.equal(schId, 'sch_2026_2027_1_5A_mtk_d1_0730');

  const sch = normalizeTeachingSchedule({
    rombel: '5A',
    subjectId: 'mtk',
    teacherUid: 'guru_a',
    teacherName: 'Guru A',
    dayOfWeek: 1,
    startTime: '07:30',
    endTime: '08:40',
    semester: '1',
    academicYear: '2026/2027',
  });
  assert.ok(sch);
  assert.equal(sch.id, schId);

  const sessId = buildSubjectAttendanceSessionId({
    semester: '1',
    rombel: '5A',
    subjectId: 'mtk',
    scheduleId: schId,
    date: '2026-08-17',
    academicYear: '2026/2027',
  });
  const sess = normalizeSubjectAttendanceSession({
    rombel: '5A',
    subjectId: 'mtk',
    scheduleId: schId,
    teacherUid: 'guru_a',
    semester: '1',
    academicYear: '2026/2027',
    date: '2026-08-17',
    records: { '5A_101': { status: 'H' } },
  });
  assert.ok(sess);
  assert.equal(sess.id, sessId);
  assert.equal(sess.dayOfWeek, 1);
});

test('filterAndNormalizeRecordsForClassStudents strips wrong-class students and enforces clean statuses', () => {
  const cleaned = filterAndNormalizeRecordsForClassStudents(
    {
      '5A_101': { status: 'H' },
      '5A_102': { status: 'S', note: 'Demam' },
      '5B_201': { status: 'A', note: 'Wrong class student' },
    },
    [...students5A, ...students5B],
    '5A',
  );
  assert.deepEqual(Object.keys(cleaned), ['5A_101', '5A_102']);
  assert.equal('5B_201' in cleaned, false);
});

test('hasDuplicateSubjectAttendanceSession detects duplicate session for same schedule/date/class/semester/year', () => {
  const existing: SubjectAttendanceSession[] = [
    {
      id: 'sess_1',
      rombel: '5A',
      subjectId: 'mtk',
      scheduleId: 'sch_1',
      teacherUid: 'guru_a',
      teacherName: 'Guru A',
      semester: '1',
      academicYear: '2026/2027',
      date: '2026-08-17',
      dayOfWeek: 1,
      status: 'submitted',
      records: {},
    },
  ];

  const dup = hasDuplicateSubjectAttendanceSession(existing, {
    id: 'sess_other',
    rombel: '5A',
    subjectId: 'mtk',
    scheduleId: 'sch_1',
    semester: '1',
    academicYear: '2026/2027',
    date: '2026-08-17',
  });
  assert.ok(dup);
  assert.equal(dup.id, 'sess_1');

  const sameId = hasDuplicateSubjectAttendanceSession(existing, {
    id: 'sess_1',
    rombel: '5A',
    subjectId: 'mtk',
    scheduleId: 'sch_1',
    semester: '1',
    academicYear: '2026/2027',
    date: '2026-08-17',
  });
  assert.equal(sameId, null);
});

test('Subject attendance recap separates subjects, academic years, months, and counts ONLY relevant recorded subject sessions', () => {
  const sessions: SubjectAttendanceSession[] = [
    {
      id: 's1',
      rombel: '5A',
      subjectId: 'mtk',
      scheduleId: 'sch_mtk_1',
      teacherUid: 'guru_a',
      teacherName: 'Guru A',
      semester: '1',
      academicYear: '2026/2027',
      date: '2026-08-17',
      dayOfWeek: 1,
      status: 'submitted',
      records: {
        '5A_101': { status: 'H' },
        '5A_102': { status: 'A' },
      },
    },
    {
      id: 's2',
      rombel: '5A',
      subjectId: 'mtk',
      scheduleId: 'sch_mtk_2',
      teacherUid: 'guru_a',
      teacherName: 'Guru A',
      semester: '1',
      academicYear: '2026/2027',
      date: '2026-08-18',
      dayOfWeek: 2,
      status: 'submitted',
      records: {
        '5A_101': { status: 'S' },
        '5A_102': { status: 'H' },
      },
    },
    {
      id: 's3',
      rombel: '5A',
      subjectId: 'bindo',
      scheduleId: 'sch_bindo_1',
      teacherUid: 'guru_b',
      teacherName: 'Guru B',
      semester: '1',
      academicYear: '2026/2027',
      date: '2026-08-17',
      dayOfWeek: 1,
      status: 'submitted',
      records: {
        '5A_101': { status: 'H' },
        '5A_102': { status: 'H' },
      },
    },
    {
      id: 's_prev_year',
      rombel: '5A',
      subjectId: 'mtk',
      scheduleId: 'sch_mtk_old',
      teacherUid: 'guru_a',
      teacherName: 'Guru A',
      semester: '1',
      academicYear: '2025/2026',
      date: '2025-08-18',
      dayOfWeek: 1,
      status: 'submitted',
      records: {
        '5A_101': { status: 'A' },
      },
    },
  ];

  // Filter MTK in TA 2026/2027 only (2 sessions)
  const mtk2026 = filterSubjectAttendanceSessions(sessions, {
    rombel: '5A',
    subjectId: 'mtk',
    semester: '1',
    academicYear: '2026/2027',
    monthPrefix: '2026-08',
  });
  assert.equal(mtk2026.length, 2);

  const studentRecap = computeSubjectAttendanceRecapByStudent(students5A, mtk2026);
  // Ani: 1 H, 1 S out of 2 recorded MTK sessions -> 50%
  assert.equal(studentRecap[0].recordedSessions, 2);
  assert.equal(studentRecap[0].hadir, 1);
  assert.equal(studentRecap[0].sakit, 1);
  assert.equal(studentRecap[0].presentPct, 50);

  // Budi: 1 H, 1 A out of 2 -> 50%
  assert.equal(studentRecap[1].recordedSessions, 2);
  assert.equal(studentRecap[1].alfa, 1);
  assert.equal(studentRecap[1].presentPct, 50);

  // Subject breakdown across both MTK and Bahasa Indonesia in 2026/2027
  const all2026 = filterSubjectAttendanceSessions(sessions, {
    rombel: '5A',
    academicYear: '2026/2027',
  });
  const bySubject = computeSubjectAttendanceRecapBySubject(all2026, subjects);
  assert.equal(bySubject.length, 2);
  const bindoRow = bySubject.find((r) => r.subjectId === 'bindo');
  assert.ok(bindoRow);
  assert.equal(bindoRow.sessionCount, 1);
  assert.equal(bindoRow.presentPct, 100);

  const csv = buildSubjectAttendanceCsvExport({
    schoolName: 'SDN Nobuhiko',
    rombelLabel: '5A',
    subjectLabel: 'Matematika',
    semester: '1',
    academicYear: '2026/2027',
    sessions: mtk2026,
    studentRows: studentRecap,
    subjects,
  });
  assert.equal(csv.startsWith('\uFEFF'), true);
  assert.equal(csv.includes('Matematika'), true);
  assert.equal(csv.includes('Ani Wijaya'), true);
});

test('Student moved to another rombel only aggregates sessions recorded for their current rombel', () => {
  const movedStudent: Student[] = [
    { id: 'stu_move', nis: '999', name: 'Dewi Pindah', gender: 'P', rombel: '5B' },
  ];
  const sessions: SubjectAttendanceSession[] = [
    {
      id: 'old_5A',
      rombel: '5A',
      subjectId: 'mtk',
      scheduleId: 'sch_1',
      teacherUid: 'guru_a',
      teacherName: 'Guru A',
      semester: '1',
      academicYear: '2026/2027',
      date: '2026-08-17',
      dayOfWeek: 1,
      status: 'submitted',
      records: { stu_move: { status: 'A' } },
    },
    {
      id: 'new_5B',
      rombel: '5B',
      subjectId: 'mtk',
      scheduleId: 'sch_2',
      teacherUid: 'guru_c',
      teacherName: 'Guru C',
      semester: '1',
      academicYear: '2026/2027',
      date: '2026-08-19',
      dayOfWeek: 3,
      status: 'submitted',
      records: { stu_move: { status: 'H' } },
    },
  ];
  const recap5B = computeSubjectAttendanceRecapByStudent(movedStudent, sessions);
  assert.equal(recap5B[0].recordedSessions, 1);
  assert.equal(recap5B[0].hadir, 1);
  assert.equal(recap5B[0].alfa, 0);
});

test('findScheduleTimeConflict blocks rombel and teacher overlaps, warns on parallel same-subject, and allows adjacent/inactive/other-period slots', () => {
  const baseSchedules: TeachingSchedule[] = [
    {
      id: 'sch_5a_mtk_mon',
      rombel: '5A',
      subjectId: 'mtk',
      teacherUid: 'guru_a',
      teacherName: 'Guru A',
      dayOfWeek: 1,
      startTime: '07:30',
      endTime: '08:40',
      semester: '1',
      academicYear: '2026/2027',
      isActive: true,
    },
    {
      id: 'sch_5b_bindo_mon_inactive',
      rombel: '5B',
      subjectId: 'bindo',
      teacherUid: 'guru_b',
      teacherName: 'Guru B',
      dayOfWeek: 1,
      startTime: '07:30',
      endTime: '08:40',
      semester: '1',
      academicYear: '2026/2027',
      isActive: false,
    },
  ];
  const subjectNameById = new Map([
    ['mtk', 'Matematika'],
    ['bindo', 'Bahasa Indonesia'],
  ]);

  // Same rombel, different subject, overlapping time -> blocking rombel_overlap
  const rombelConflict = findScheduleTimeConflict(
    baseSchedules,
    {
      rombel: '5A',
      subjectId: 'bindo',
      teacherUid: 'guru_b',
      dayOfWeek: 1,
      startTime: '08:00',
      endTime: '09:00',
      semester: '1',
      academicYear: '2026/2027',
    },
    { subjectNameById },
  );
  assert.ok(rombelConflict);
  assert.equal(rombelConflict.kind, 'rombel_overlap');
  assert.equal(rombelConflict.blocking, true);
  assert.equal(rombelConflict.message.includes('Matematika'), true);

  // Different rombel, same teacher, overlapping time -> blocking teacher_overlap
  const teacherConflict = findScheduleTimeConflict(
    baseSchedules,
    {
      rombel: '5B',
      subjectId: 'mtk',
      teacherUid: 'guru_a',
      dayOfWeek: 1,
      startTime: '07:30',
      endTime: '08:40',
      semester: '1',
      academicYear: '2026/2027',
    },
    { subjectNameById },
  );
  assert.ok(teacherConflict);
  assert.equal(teacherConflict.kind, 'teacher_overlap');
  assert.equal(teacherConflict.blocking, true);

  // Different rombel, different teacher, same subject, overlapping time -> non-blocking warning
  const parallelWarning = findScheduleTimeConflict(
    baseSchedules,
    {
      rombel: '5B',
      subjectId: 'mtk',
      teacherUid: 'guru_c',
      dayOfWeek: 1,
      startTime: '07:30',
      endTime: '08:40',
      semester: '1',
      academicYear: '2026/2027',
    },
    { subjectNameById },
  );
  assert.ok(parallelWarning);
  assert.equal(parallelWarning.kind, 'subject_same_time');
  assert.equal(parallelWarning.blocking, false);

  // Adjacent slot (08:40–09:50) -> allowed
  const adjacent = findScheduleTimeConflict(baseSchedules, {
    rombel: '5A',
    subjectId: 'bindo',
    teacherUid: 'guru_a',
    dayOfWeek: 1,
    startTime: '08:40',
    endTime: '09:50',
    semester: '1',
    academicYear: '2026/2027',
  });
  assert.equal(adjacent, null);

  // Editing same schedule ID -> allowed
  const selfEdit = findScheduleTimeConflict(baseSchedules, {
    id: 'sch_5a_mtk_mon',
    rombel: '5A',
    subjectId: 'mtk',
    teacherUid: 'guru_a',
    dayOfWeek: 1,
    startTime: '07:30',
    endTime: '08:40',
    semester: '1',
    academicYear: '2026/2027',
  });
  assert.equal(selfEdit, null);

  // Different day, semester, or academic year -> allowed
  assert.equal(
    findScheduleTimeConflict(baseSchedules, {
      rombel: '5A',
      subjectId: 'mtk',
      teacherUid: 'guru_a',
      dayOfWeek: 2,
      startTime: '07:30',
      endTime: '08:40',
      semester: '1',
      academicYear: '2026/2027',
    }),
    null,
  );
  assert.equal(
    findScheduleTimeConflict(baseSchedules, {
      rombel: '5A',
      subjectId: 'mtk',
      teacherUid: 'guru_a',
      dayOfWeek: 1,
      startTime: '07:30',
      endTime: '08:40',
      semester: '2',
      academicYear: '2026/2027',
    }),
    null,
  );
  assert.equal(
    findScheduleTimeConflict(baseSchedules, {
      rombel: '5A',
      subjectId: 'mtk',
      teacherUid: 'guru_a',
      dayOfWeek: 1,
      startTime: '07:30',
      endTime: '08:40',
      semester: '1',
      academicYear: '2025/2026',
    }),
    null,
  );

  // Invalid / reversed time -> null (validated separately as endTime <= startTime)
  assert.equal(
    findScheduleTimeConflict(baseSchedules, {
      rombel: '5A',
      subjectId: 'mtk',
      teacherUid: 'guru_a',
      dayOfWeek: 1,
      startTime: '09:00',
      endTime: '08:00',
      semester: '1',
      academicYear: '2026/2027',
    }),
    null,
  );
});

test('suggestNextAvailableTimeSlot skips occupied rombel, teacher, and same-subject slots', () => {
  const existing: TeachingSchedule[] = [
    {
      id: 's1',
      rombel: '5A',
      subjectId: 'mtk',
      teacherUid: 'guru_a',
      teacherName: 'Guru A',
      dayOfWeek: 1,
      startTime: '07:30',
      endTime: '08:40',
      semester: '1',
      academicYear: '2026/2027',
      isActive: true,
    },
    {
      id: 's2',
      rombel: '5B',
      subjectId: 'bindo',
      teacherUid: 'guru_b',
      teacherName: 'Guru B',
      dayOfWeek: 1,
      startTime: '08:40',
      endTime: '09:50',
      semester: '1',
      academicYear: '2026/2027',
      isActive: true,
    },
  ];

  // For 5B adding mtk with guru_c: skips 07:30 (same subject warning) and 08:40 (5B rombel busy) -> 09:50–11:00
  const suggested = suggestNextAvailableTimeSlot(existing, {
    rombel: '5B',
    subjectId: 'mtk',
    teacherUid: 'guru_c',
    dayOfWeek: 1,
    semester: '1',
    academicYear: '2026/2027',
  });
  assert.deepEqual(suggested, { startTime: '09:50', endTime: '11:00' });

  // For 5A adding bindo with guru_a: skips 07:30 (5A busy) and 08:40 (bindo in 5B) -> 09:50–11:00
  const suggested5A = suggestNextAvailableTimeSlot(existing, {
    rombel: '5A',
    subjectId: 'bindo',
    teacherUid: 'guru_a',
    dayOfWeek: 1,
    semester: '1',
    academicYear: '2026/2027',
  });
  assert.deepEqual(suggested5A, { startTime: '09:50', endTime: '11:00' });

  // For 5A adding ipas with guru_a: skips 07:30 (5A busy) -> 08:40–09:50
  const suggestedIpas = suggestNextAvailableTimeSlot(existing, {
    rombel: '5A',
    subjectId: 'ipas',
    teacherUid: 'guru_a',
    dayOfWeek: 1,
    semester: '1',
    academicYear: '2026/2027',
  });
  assert.deepEqual(suggestedIpas, { startTime: '08:40', endTime: '09:50' });
});

test('resolveDefaultScheduleTeacher automatically prioritizes subject creator (authorId), preserves subject teacherName with titles, and supports grade overrides', () => {
  const teacherOptions = [
    { uid: 'uid_admin', label: 'Admin Sekolah', email: 'admin@sekolah.id', isAdmin: true },
    { uid: 'uid_budi', label: 'Budi Santoso', email: 'budi@sekolah.id' },
    { uid: 'uid_siti', label: 'Siti Rahma', email: 'siti@sekolah.id' },
  ];

  // 1. Subject created by Budi with degree title in teacherName -> selects uid_budi & preserves titled name
  const createdByBudi = resolveDefaultScheduleTeacher({
    subject: {
      authorId: 'uid_budi',
      teacherName: 'Budi Santoso, S.Pd.',
    },
    rombel: '5A',
    teacherOptions,
    currentUserUid: 'uid_admin',
  });
  assert.deepEqual(createdByBudi, {
    teacherUid: 'uid_budi',
    teacherName: 'Budi Santoso, S.Pd.',
    source: 'author',
  });

  // 2. Grade-level override for Grade 6 pointing to Siti -> selects uid_siti
  const gradeOverride = resolveDefaultScheduleTeacher({
    subject: {
      authorId: 'uid_budi',
      teacherName: 'Budi Santoso, S.Pd.',
      gradeConfigs: {
        6: { tpCount: 4, slmCount: 2, tpLabels: [], teacherName: 'Siti Rahma, S.Pd.SD.' },
      },
    },
    rombel: '6A',
    teacherOptions,
    currentUserUid: 'uid_admin',
  });
  assert.deepEqual(gradeOverride, {
    teacherUid: 'uid_siti',
    teacherName: 'Siti Rahma, S.Pd.SD.',
    source: 'grade_teacher',
  });

  // 3. Creator without teacherName -> selects authorId and uses account label
  const authorNoName = resolveDefaultScheduleTeacher({
    subject: {
      authorId: 'uid_siti',
      teacherName: '',
    },
    rombel: '4A',
    teacherOptions,
    currentUserUid: 'uid_admin',
  });
  assert.deepEqual(authorNoName, {
    teacherUid: 'uid_siti',
    teacherName: 'Siti Rahma',
    source: 'author',
  });

  // 4. Legacy subject without authorId -> matches by normalized teacherName ignoring titles
  const legacyMatch = resolveDefaultScheduleTeacher({
    subject: {
      teacherName: 'Dra. Siti Rahma, M.Pd.',
    },
    rombel: '5B',
    teacherOptions,
    currentUserUid: 'uid_admin',
  });
  assert.deepEqual(legacyMatch, {
    teacherUid: 'uid_siti',
    teacherName: 'Dra. Siti Rahma, M.Pd.',
    source: 'subject_teacher',
  });
});


