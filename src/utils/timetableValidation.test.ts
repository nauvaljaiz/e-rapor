import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  SchoolProfile,
  SchoolTimetableConfig,
  SubjectInfo,
  TeachingAssignment,
} from '../types/rapor';
import { createInitialTimetableConfig, buildTimetableCellKey } from './timetable';
import {
  applyCopySchedulePreview,
  buildScheduleCsvContent,
  computeSchedulingDashboardStats,
  generateScheduleOptimizationRecommendations,
  intervalsOverlap,
  isTimetablePublishedForTeachers,
  parseTimeToMinutes,
  previewCopySchedule,
  validateCandidatePlacement,
  validateTimetableSchedule,
} from './timetableValidation';

const MOCK_SCHOOL: SchoolProfile = {
  schoolName: 'SDTQ Baitussalam',
  npsn: '20260001',
  address: 'Tajurhalang',
  headmasterName: 'Ahmad Yani, S.Pd.',
  headmasterNip: '19800101',
  academicYear: '2026/2027',
  semester: '1',
  reportDate: '21 Desember 2026',
  homeroomTeachers: { '4A': 'Bu Sari', '5A': 'Pak Budi' },
};

const MOCK_SUBJECTS: SubjectInfo[] = [
  { id: 'mtk', code: 'MTK', name: 'Matematika', shortName: 'MTK', rombels: ['4A', '5A'], tpCount: 4, slmCount: 2, tpLabels: [] },
  { id: 'ipas', code: 'IPAS', name: 'IPAS', shortName: 'IPAS', rombels: ['4A', '5A'], tpCount: 4, slmCount: 2, tpLabels: [] },
  { id: 'pjok', code: 'PJOK', name: 'PJOK', shortName: 'PJOK', rombels: ['4A', '5A'], tpCount: 4, slmCount: 2, tpLabels: [] },
];

const MOCK_ASSIGNMENTS: TeachingAssignment[] = [
  {
    id: 'a1',
    academicYear: '2026/2027',
    semester: '1',
    rombel: '4A',
    subjectId: 'mtk',
    teacherUid: 'guru-a',
    teacherName: 'Guru A',
    curriculum: 'Kurikulum Merdeka',
    status: 'active',
    startDate: '2026-07-01',
    assignedByUid: 'admin',
    assignedByName: 'Admin',
  },
  {
    id: 'a2',
    academicYear: '2026/2027',
    semester: '1',
    rombel: '5A',
    subjectId: 'ipas',
    teacherUid: 'guru-a',
    teacherName: 'Guru A',
    curriculum: 'Kurikulum Merdeka',
    status: 'active',
    startDate: '2026-07-01',
    assignedByUid: 'admin',
    assignedByName: 'Admin',
  },
];

function makeBaseConfig(): SchoolTimetableConfig {
  return createInitialTimetableConfig({
    academicYear: '2026/2027',
    semester: '1',
    school: MOCK_SCHOOL,
    subjects: MOCK_SUBJECTS,
    rombels: ['4A', '5A'],
  });
}

test('intervalsOverlap detects partial overlaps and ignores adjacent non-overlapping intervals', () => {
  const aStart = parseTimeToMinutes('07:00')!;
  const aEnd = parseTimeToMinutes('08:00')!;
  const bStart = parseTimeToMinutes('07:30')!;
  const bEnd = parseTimeToMinutes('08:30')!;
  const cStart = parseTimeToMinutes('08:00')!;
  const cEnd = parseTimeToMinutes('08:35')!;

  assert.equal(intervalsOverlap(aStart, aEnd, bStart, bEnd), true);
  assert.equal(intervalsOverlap(aStart, aEnd, cStart, cEnd), false);
});

test('Schedule Validation Engine detects partial time-interval teacher overlap, rombel overlap, and room conflict', () => {
  const cfg = makeBaseConfig();
  cfg.rooms = [
    { id: 'lab-1', code: 'LAB-1', name: 'Lab IPA', type: 'lab', allowConcurrentUse: false, isActive: true },
    { id: 'lap', code: 'LAP', name: 'Lapangan', type: 'field', allowConcurrentUse: true, isActive: true },
  ];

  // Teacher A has 07:00-08:00 in 4A and 07:20-07:55 in 5A (partial overlap across different periods!)
  cfg.cells[buildTimetableCellKey(1, 1, '4A')] = {
    kind: 'lesson',
    subjectId: 'mtk',
    teacherUid: 'guru-a',
    teacherName: 'Guru A',
    roomId: 'lab-1',
    roomName: 'Lab IPA',
    startTimeOverride: '07:00',
    endTimeOverride: '08:00',
  };
  cfg.cells[buildTimetableCellKey(1, 2, '5A')] = {
    kind: 'lesson',
    subjectId: 'ipas',
    teacherUid: 'guru-a',
    teacherName: 'Guru A',
    roomId: 'lab-1',
    roomName: 'Lab IPA',
    startTimeOverride: '07:20',
    endTimeOverride: '07:55',
  };
  // Rombel 4A also gets a second lesson at 07:40-08:15 (overlapping 07:00-08:00!)
  cfg.cells[buildTimetableCellKey(1, 2, '4A')] = {
    kind: 'lesson',
    subjectId: 'pjok',
    teacherUid: 'guru-b',
    teacherName: 'Guru B',
    roomId: 'lap',
    startTimeOverride: '07:40',
    endTimeOverride: '08:15',
  };

  const res = validateTimetableSchedule({
    config: cfg,
    rombels: ['4A', '5A'],
    subjects: MOCK_SUBJECTS,
    assignments: MOCK_ASSIGNMENTS,
  });

  assert.equal(res.status, 'invalid');
  assert.ok(res.issues.some((i) => i.code === 'teacher_conflict' && i.severity === 'invalid'));
  assert.ok(res.issues.some((i) => i.code === 'room_conflict' && i.severity === 'invalid'));
  assert.ok(res.issues.some((i) => i.code === 'rombel_conflict' && i.severity === 'invalid'));
  assert.ok(res.issues.some((i) => i.code === 'assignment_mismatch' && i.severity === 'warning'));
});

test('Teacher availability enforces hard constraints as invalid and soft constraints as warning', () => {
  const cfg = makeBaseConfig();
  cfg.teacherAvailability = {
    'guru-a': {
      teacherUid: 'guru-a',
      availableDays: [1, 2, 3], // Not available Thursday (4)
      unavailableSlots: ['1_1'], // Blocked Monday period 1
      preferredTimeOfDay: 'morning',
      maxDailyJp: 1,
    },
  };

  // Blocked slot -> invalid
  const blockedCheck = validateCandidatePlacement({
    config: cfg,
    rombels: ['4A', '5A'],
    subjects: MOCK_SUBJECTS,
    day: 1,
    periodNos: [1],
    rombel: '4A',
    entry: { kind: 'lesson', subjectId: 'mtk', teacherUid: 'guru-a', teacherName: 'Guru A' },
  });
  assert.equal(blockedCheck.status, 'invalid');
  assert.ok(blockedCheck.issues.some((i) => i.code === 'teacher_unavailable'));

  // Afternoon period on allowed day -> warning (soft constraint)
  const prefCheck = validateCandidatePlacement({
    config: cfg,
    rombels: ['4A', '5A'],
    subjects: MOCK_SUBJECTS,
    day: 2,
    periodNos: [12], // 13:20-13:55
    rombel: '4A',
    entry: { kind: 'lesson', subjectId: 'mtk', teacherUid: 'guru-a', teacherName: 'Guru A' },
  });
  assert.equal(prefCheck.status, 'warning');
  assert.ok(prefCheck.issues.some((i) => i.code === 'teacher_preference'));
});

test('Copy Schedule previews teacher conflicts before applying and valid_only skips conflicting cells', () => {
  const cfg = makeBaseConfig();
  cfg.cells[buildTimetableCellKey(1, 1, '4A')] = {
    kind: 'lesson',
    subjectId: 'mtk',
    teacherUid: 'guru-a',
    teacherName: 'Guru A',
  };
  cfg.cells[buildTimetableCellKey(1, 2, '4A')] = {
    kind: 'activity',
    activityLabel: 'UPACARA',
  };

  const preview = previewCopySchedule({
    sourceConfig: cfg,
    targetConfig: cfg,
    mode: 'rombel_to_rombel',
    sourceRombel: '4A',
    targetRombel: '5A',
    rombels: ['4A', '5A'],
    subjects: MOCK_SUBJECTS,
  });

  // Copying Guru A at Mon P1 from 4A -> 5A conflicts with Guru A already teaching 4A at Mon P1!
  assert.equal(preview.conflictCount, 1);
  assert.equal(preview.validCount, 1);

  const { nextConfig, appliedCount } = applyCopySchedulePreview(cfg, preview, 'valid_only');
  assert.equal(appliedCount, 1);
  assert.equal(nextConfig.cells[buildTimetableCellKey(1, 1, '5A')], undefined);
  assert.equal(nextConfig.cells[buildTimetableCellKey(1, 2, '5A')]?.activityLabel, 'UPACARA');
});

test('Schedule Optimization Assistant generates conflict-free recommendations and improves quality score', () => {
  const cfg = makeBaseConfig();
  cfg.teacherLoads = [
    {
      id: 'l1',
      teacherUid: 'guru-a',
      teacherName: 'Guru A',
      subjectId: 'mtk',
      hoursByRombel: { '4A': 2, '5A': 2 },
    },
  ];
  cfg.teacherAvailability = {
    'guru-a': {
      teacherUid: 'guru-a',
      availableDays: [1, 2],
      unavailableSlots: ['1_1'],
      preferredTimeOfDay: 'morning',
    },
  };

  const report = generateScheduleOptimizationRecommendations({
    config: cfg,
    rombels: ['4A', '5A'],
    subjects: MOCK_SUBJECTS,
  });

  assert.equal(report.unscheduledBefore, 4);
  assert.equal(report.recommendations.length, 4);
  assert.equal(report.unscheduledAfter, 0);
  assert.ok(report.projectedScore >= report.currentScore);
  // Must never schedule on blocked slot 1_1 or outside available days [1, 2]
  for (const rec of report.recommendations) {
    assert.ok(rec.day === 1 || rec.day === 2);
    assert.notEqual(`${rec.day}_${rec.periodNo}`, '1_1');
  }
});

test('Publication visibility, dashboard stats, and role-scoped CSV export work accurately', () => {
  const cfg = makeBaseConfig();
  cfg.status = 'draft';
  assert.equal(isTimetablePublishedForTeachers(cfg), false);

  cfg.status = 'published';
  assert.equal(isTimetablePublishedForTeachers(cfg), true);

  cfg.cells[buildTimetableCellKey(1, 1, '4A')] = {
    kind: 'lesson',
    subjectId: 'mtk',
    teacherUid: 'guru-a',
    teacherName: '=Guru A', // formula-injection attempt
  };
  cfg.cells[buildTimetableCellKey(1, 2, '5A')] = {
    kind: 'lesson',
    subjectId: 'ipas',
    teacherUid: 'guru-b',
    teacherName: 'Guru B',
  };

  const stats = computeSchedulingDashboardStats({
    config: cfg,
    rombels: ['4A', '5A'],
    subjects: MOCK_SUBJECTS,
    teachers: [
      { uid: 'guru-a', name: 'Guru A', code: 1 },
      { uid: 'guru-b', name: 'Guru B', code: 2 },
      { uid: 'guru-c', name: 'Guru C', code: 3 },
    ],
  });
  assert.equal(stats.totalScheduledSessions, 2);
  assert.equal(stats.unscheduledTeachers.length, 1);
  assert.equal(stats.unscheduledTeachers[0].uid, 'guru-c');

  // Role-scoped CSV for guru-a must NOT leak guru-b and must sanitize leading '='
  const csv = buildScheduleCsvContent({
    config: cfg,
    subjects: MOCK_SUBJECTS,
    rombels: ['4A', '5A'],
    filterTeacherUid: 'guru-a',
  });
  assert.ok(csv.includes("'=Guru A"));
  assert.equal(csv.includes('Guru B'), false);
});
