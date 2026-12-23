import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildClassScheduleView,
  buildSubjectLetterCodeMap,
  buildTeacherCodeDirectory,
  buildTeacherPersonalScheduleView,
  buildTimetableCellKey,
  computeCurriculumAllocationCheck,
  computeTeacherQuotaRows,
  convertTimetableToTeachingSchedules,
  createInitialTimetableConfig,
  DEFAULT_TIMETABLE_PERIODS,
  detectTimetableConflicts,
  formatCompactTimetableCode,
  indexToExcelLetterCode,
  mergeTeacherLoadsFromAssignments,
} from './timetable';
import type { SchoolMemberRecord, SubjectInfo, TeachingAssignment } from '../types/rapor';

const SUBJECTS: SubjectInfo[] = [
  {
    id: 'pai',
    code: 'PAI',
    name: 'Pendidikan Agama Islam',
    shortName: 'PAI',
    tpCount: 4,
    slmCount: 2,
    tpLabels: ['TP1', 'TP2', 'TP3', 'TP4'],
    jpPerWeek: 2,
  },
  {
    id: 'bindo',
    code: 'BIN',
    name: 'Bahasa Indonesia',
    shortName: 'B. Indonesia',
    tpCount: 4,
    slmCount: 2,
    tpLabels: ['TP1', 'TP2', 'TP3', 'TP4'],
    jpPerWeek: 6,
  },
  {
    id: 'mtk',
    code: 'MTK',
    name: 'Matematika',
    shortName: 'Matematika',
    tpCount: 4,
    slmCount: 2,
    tpLabels: ['TP1', 'TP2', 'TP3', 'TP4'],
    jpPerWeek: 6,
  },
];

const MEMBERS: SchoolMemberRecord[] = [
  {
    uid: 'guru-1',
    displayName: 'Dra. Septiana Munawaroh',
    role: 'teacher',
    assignedSubjectIds: ['bindo'],
    assignedRombels: ['1A', '2A'],
  },
  {
    uid: 'guru-2',
    displayName: 'Aoh Jaoharoh, S.Pd.I',
    role: 'teacher',
    assignedSubjectIds: ['pai', 'mtk'],
    assignedRombels: ['1A', '2A'],
  },
];

const ROMBELS = ['1A', '2A'];

test('indexToExcelLetterCode produces A..Z, AA..AB exactly like Excel reference sheet', () => {
  assert.equal(indexToExcelLetterCode(0), 'A');
  assert.equal(indexToExcelLetterCode(25), 'Z');
  assert.equal(indexToExcelLetterCode(26), 'AA');
  assert.equal(indexToExcelLetterCode(27), 'AB');
  assert.equal(DEFAULT_TIMETABLE_PERIODS.length, 14);
  assert.equal(DEFAULT_TIMETABLE_PERIODS[4].isBreak, true);
  assert.equal(DEFAULT_TIMETABLE_PERIODS[8].isBreak, true);
});

test('teacher numeric codes & subject letter codes produce compact codes (A1, B2) deterministically', () => {
  const { teachers, codeByUid } = buildTeacherCodeDirectory({
    schoolMembers: MEMBERS,
  });
  const subjectCodeMap = buildSubjectLetterCodeMap(SUBJECTS);

  assert.equal(teachers.length, 2);
  assert.equal(subjectCodeMap.pai, 'A');
  assert.equal(subjectCodeMap.bindo, 'B');
  assert.equal(subjectCodeMap.mtk, 'C');

  const compact = formatCompactTimetableCode(
    {
      kind: 'lesson',
      subjectId: 'bindo',
      teacherUid: 'guru-1',
      teacherName: 'Dra. Septiana Munawaroh',
    },
    subjectCodeMap,
    codeByUid,
  );
  assert.equal(compact, `B${codeByUid['guru-1']}`);
});

test('detectTimetableConflicts flags same teacher scheduled in 2 classes at the same day & period', () => {
  const config = createInitialTimetableConfig({
    academicYear: '2026/2027',
    semester: '1',
    subjects: SUBJECTS,
    rombels: ROMBELS,
  });

  // Same teacher guru-1 in 1A and 2A on Senin (day=1), Jam ke-1 -> CONFLICT!
  config.cells[buildTimetableCellKey(1, 1, '1A')] = {
    kind: 'lesson',
    subjectId: 'bindo',
    teacherUid: 'guru-1',
    teacherName: 'Dra. Septiana Munawaroh',
  };
  config.cells[buildTimetableCellKey(1, 1, '2A')] = {
    kind: 'lesson',
    subjectId: 'bindo',
    teacherUid: 'guru-1',
    teacherName: 'Dra. Septiana Munawaroh',
  };
  // Different teacher guru-2 in Jam ke-2 -> NO conflict
  config.cells[buildTimetableCellKey(1, 2, '1A')] = {
    kind: 'lesson',
    subjectId: 'pai',
    teacherUid: 'guru-2',
    teacherName: 'Aoh Jaoharoh, S.Pd.I',
  };

  const { conflicts, conflictCellKeys } = detectTimetableConflicts(config, ROMBELS);
  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].teacherUid, 'guru-1');
  assert.deepEqual(conflicts[0].rombels, ['1A', '2A']);
  assert.equal(conflictCellKeys.has('1_1_1A'), true);
  assert.equal(conflictCellKeys.has('1_1_2A'), true);
  assert.equal(conflictCellKeys.has('1_2_1A'), false);
});

test('curriculum allocation check & teacher quota rows compute OK / over (!!!) / under accurately', () => {
  const config = createInitialTimetableConfig({
    academicYear: '2026/2027',
    semester: '1',
  });
  config.curriculumTargetJp = {
    bindo: { '1A': 4, '2A': 2 },
  };
  config.teacherLoads = [
    {
      id: 'load_1',
      teacherUid: 'guru-1',
      teacherName: 'Dra. Septiana Munawaroh',
      subjectId: 'bindo',
      hoursByRombel: { '1A': 4, '2A': 3 }, // 1A exact OK (4=4), 2A over (3>2)
    },
  ];

  const checks = computeCurriculumAllocationCheck(config, ROMBELS);
  assert.equal(checks[0].status, 'ok');
  assert.equal(checks[1].status, 'over');

  // Schedule 2 slots in 1A (under: 2 left) and 4 slots in 2A (over: 4 > 3)
  config.cells[buildTimetableCellKey(1, 1, '1A')] = {
    kind: 'lesson',
    subjectId: 'bindo',
    teacherUid: 'guru-1',
    teacherName: 'Dra. Septiana Munawaroh',
  };
  config.cells[buildTimetableCellKey(1, 2, '1A')] = {
    kind: 'lesson',
    subjectId: 'bindo',
    teacherUid: 'guru-1',
    teacherName: 'Dra. Septiana Munawaroh',
  };
  for (const periodNo of [1, 2, 3, 4]) {
    config.cells[buildTimetableCellKey(2, periodNo, '2A')] = {
      kind: 'lesson',
      subjectId: 'bindo',
      teacherUid: 'guru-1',
      teacherName: 'Dra. Septiana Munawaroh',
    };
  }

  const quotas = computeTeacherQuotaRows({
    config,
    teacherUid: 'guru-1',
    subjects: SUBJECTS,
    rombels: ROMBELS,
    subjectCodeMap: { bindo: 'B' },
    teacherCodeMap: { 'guru-1': 1 },
  });
  assert.equal(quotas.length, 1);
  assert.equal(quotas[0].compactCode, 'B1');
  assert.equal(quotas[0].byRombel['1A'].remainingJp, 2);
  assert.equal(quotas[0].byRombel['1A'].status, 'under');
  assert.equal(quotas[0].byRombel['2A'].remainingJp, -1);
  assert.equal(quotas[0].byRombel['2A'].status, 'over');
});

test('mergeTeacherLoadsFromAssignments seeds loads from active assignments without losing manual values', () => {
  const assignments: TeachingAssignment[] = [
    {
      id: 'asg-1',
      teacherUid: 'guru-1',
      teacherName: 'Dra. Septiana Munawaroh',
      subjectId: 'bindo',
      rombel: '1A',
      curriculum: 'Kurikulum Merdeka',
      academicYear: '2026/2027',
      semester: '1',
      jpPerWeek: 6,
      status: 'active',
      startDate: '2026-07-01',
      assignedByUid: 'admin',
      assignedByName: 'Admin',
    },
    {
      id: 'asg-2',
      teacherUid: 'guru-1',
      teacherName: 'Dra. Septiana Munawaroh',
      subjectId: 'bindo',
      rombel: '2A',
      curriculum: 'Kurikulum Merdeka',
      academicYear: '2026/2027',
      semester: '1',
      jpPerWeek: 4,
      status: 'active',
      startDate: '2026-07-01',
      assignedByUid: 'admin',
      assignedByName: 'Admin',
    },
  ];

  const merged = mergeTeacherLoadsFromAssignments({
    existingLoads: [],
    assignments,
    subjects: SUBJECTS,
    academicYear: '2026/2027',
    semester: '1',
  });
  assert.equal(merged.length, 1);
  assert.equal(merged[0].hoursByRombel['1A'], 6);
  assert.equal(merged[0].hoursByRombel['2A'], 4);
});

test('personal teacher schedule, class schedule, and consecutive-block TeachingSchedule conversion work accurately', () => {
  const config = createInitialTimetableConfig({
    academicYear: '2026/2027',
    semester: '1',
  });
  // Consecutive periods Jam 1 (06:30-07:00) + Jam 2 (07:00-07:45) -> merged 06:30-07:45
  config.cells[buildTimetableCellKey(1, 1, '1A')] = {
    kind: 'lesson',
    subjectId: 'pai',
    teacherUid: 'guru-2',
    teacherName: 'Aoh Jaoharoh, S.Pd.I',
  };
  config.cells[buildTimetableCellKey(1, 2, '1A')] = {
    kind: 'lesson',
    subjectId: 'pai',
    teacherUid: 'guru-2',
    teacherName: 'Aoh Jaoharoh, S.Pd.I',
  };

  const personal = buildTeacherPersonalScheduleView({
    config,
    teacherUid: 'guru-2',
    teacherName: 'Aoh Jaoharoh, S.Pd.I',
    teacherCode: 2,
    subjects: SUBJECTS,
    rombels: ROMBELS,
    subjectCodeMap: { pai: 'A' },
  });
  assert.equal(personal.totalScheduledJp, 2);
  assert.equal(personal.activeDaysCount, 1);
  assert.equal(personal.byDay[1][0].subjectName, 'Pendidikan Agama Islam');
  assert.equal(personal.byDay[1][0].rombel, '1A');

  const classView = buildClassScheduleView({
    config,
    rombel: '1A',
    subjects: SUBJECTS,
    subjectCodeMap: { pai: 'A' },
    teacherCodeMap: { 'guru-2': 2 },
  });
  assert.equal(classView[1][0].subjectName, 'Pendidikan Agama Islam');
  assert.equal(classView[1][0].teacherName, 'Aoh Jaoharoh, S.Pd.I');
  assert.equal(classView[1][0].compactCode, 'A2');

  const converted = convertTimetableToTeachingSchedules({
    config,
    rombels: ROMBELS,
  });
  assert.equal(converted.length, 1);
  assert.equal(converted[0].startTime, '06:30');
  assert.equal(converted[0].endTime, '07:45');
  assert.equal(converted[0].rombel, '1A');
  assert.equal(converted[0].subjectId, 'pai');
});
