import test from 'node:test';
import assert from 'node:assert/strict';
import type { TeachingSchedule } from '../types/rapor';
import {
  canAccessClassesPage,
  canEditClassAttendance,
  canEditClassSettings,
  canEditSubjectAttendanceSession,
  canManageClassStructureAndSchedules,
  canViewClassAttendance,
  canViewClassSettings,
  canViewSubjectAttendanceForRombel,
  canViewSubjectAttendanceSession,
  canViewSubjectScheduleCard,
  getAccessibleRombelsForClassesPage,
  getClassesSubTabsForRole,
  getIsoWeekdayFromDate,
  getTeacherSchedulesForDate,
  type AttendanceAccessContext,
} from './attendanceAccess';

const schedules: TeachingSchedule[] = [
  {
    id: 'sch_5A_mtk_mon',
    rombel: '5A',
    subjectId: 'mtk',
    teacherUid: 'guru_a',
    teacherName: 'Guru A',
    dayOfWeek: 1, // Senin
    startTime: '07:30',
    endTime: '08:40',
    semester: '1',
    academicYear: '2026/2027',
    isActive: true,
  },
  {
    id: 'sch_5A_mtk_tue',
    rombel: '5A',
    subjectId: 'mtk',
    teacherUid: 'guru_a',
    teacherName: 'Guru A',
    dayOfWeek: 2, // Selasa
    startTime: '08:40',
    endTime: '09:50',
    semester: '1',
    academicYear: '2026/2027',
    isActive: true,
  },
  {
    id: 'sch_5A_bindo_mon',
    rombel: '5A',
    subjectId: 'bindo',
    teacherUid: 'guru_b',
    teacherName: 'Guru B',
    dayOfWeek: 1, // Senin
    startTime: '09:50',
    endTime: '11:00',
    semester: '1',
    academicYear: '2026/2027',
    isActive: true,
  },
  {
    id: 'sch_5A_ipas_inactive',
    rombel: '5A',
    subjectId: 'ipas',
    teacherUid: 'guru_c',
    teacherName: 'Guru C',
    dayOfWeek: 1,
    startTime: '11:00',
    endTime: '12:00',
    semester: '1',
    academicYear: '2026/2027',
    isActive: false,
  },
  {
    id: 'sch_5B_mtk_wed',
    rombel: '5B',
    subjectId: 'mtk',
    teacherUid: 'guru_c',
    teacherName: 'Guru C',
    dayOfWeek: 3, // Rabu
    startTime: '07:30',
    endTime: '08:40',
    semester: '1',
    academicYear: '2026/2027',
    effectiveFrom: '2026-08-10',
    effectiveTo: '2026-12-20',
    isActive: true,
  },
];

const schoolMeta = {
  academicYear: '2026/2027',
  homeroomTeachers: { '5A': 'Wali 5A', '5B': 'Wali 5B' },
  classProfiles: {
    '5A': { rombel: '5A', homeroomTeacher: 'Wali 5A', homeroomTeacherUid: 'wali_5a' },
    '5B': { rombel: '5B', homeroomTeacher: 'Wali 5B', homeroomTeacherUid: 'wali_5b' },
  },
};

test('getIsoWeekdayFromDate resolves ISO weekdays matching Senin=1 .. Minggu=7', () => {
  // 2026-08-17 = Monday, 2026-08-18 = Tuesday, 2026-08-19 = Wednesday, 2026-08-23 = Sunday
  assert.equal(getIsoWeekdayFromDate('2026-08-17'), 1);
  assert.equal(getIsoWeekdayFromDate('2026-08-18'), 2);
  assert.equal(getIsoWeekdayFromDate('2026-08-19'), 3);
  assert.equal(getIsoWeekdayFromDate('2026-08-23'), 7);
  assert.equal(getIsoWeekdayFromDate('invalid'), null);
});

test('Wali Kelas can manage own Absensi Kelas & Pengaturan Kelas, view read-only Absensi Mapel, and is blocked from other classes', () => {
  const waliCtx: AttendanceAccessContext = {
    isAdmin: false,
    currentUserUid: 'wali_5a',
    currentMember: {
      uid: 'wali_5a',
      email: 'wali5a@sd.sch.id',
      displayName: 'Wali 5A',
      role: 'teacher',
      assignedSubjectIds: [],
      assignedRombels: ['5A'],
      homeroomRombels: ['5A'],
      addedAt: '2026-01-01',
    },
    school: schoolMeta,
    schedules,
  };

  assert.equal(canAccessClassesPage(waliCtx), true);
  assert.deepEqual(getAccessibleRombelsForClassesPage(waliCtx, ['5A', '5B', '6A']), ['5A']);
  assert.deepEqual(getClassesSubTabsForRole(waliCtx, '5A'), [
    'info',
    'class_attendance',
    'subject_attendance',
    'settings',
  ]);
  assert.deepEqual(getClassesSubTabsForRole(waliCtx, '5B'), []);

  // Own class permissions
  assert.equal(canViewClassAttendance(waliCtx, '5A'), true);
  assert.equal(canEditClassAttendance(waliCtx, '5A'), true);
  assert.equal(canViewClassSettings(waliCtx, '5A'), true);
  assert.equal(canEditClassSettings(waliCtx, '5A'), true);
  assert.equal(canManageClassStructureAndSchedules(waliCtx), false);

  // Can view all subject attendance in 5A (including Guru A & Guru B)
  assert.equal(canViewSubjectAttendanceForRombel(waliCtx, '5A'), true);
  assert.equal(canViewSubjectScheduleCard(waliCtx, schedules[0]), true);
  assert.equal(canViewSubjectScheduleCard(waliCtx, schedules[2]), true);
  assert.equal(
    canViewSubjectAttendanceSession(waliCtx, { rombel: '5A', teacherUid: 'guru_b' }),
    true,
  );

  // Cannot edit Guru B's subject attendance session
  const editOtherSubject = canEditSubjectAttendanceSession(waliCtx, {
    rombel: '5A',
    subjectId: 'bindo',
    schedule: schedules[2],
    date: '2026-08-17',
    semester: '1',
    academicYear: '2026/2027',
  });
  assert.equal(editOtherSubject.allowed, false);

  // Cross-class 5B strictly denied
  assert.equal(canViewClassAttendance(waliCtx, '5B'), false);
  assert.equal(canEditClassAttendance(waliCtx, '5B'), false);
  assert.equal(canViewClassSettings(waliCtx, '5B'), false);
  assert.equal(canViewSubjectAttendanceForRombel(waliCtx, '5B'), false);
});

test('Guru Mapel can only access assigned scheduled subject on scheduled dates and cannot view class attendance or other teachers', () => {
  const guruACtx: AttendanceAccessContext = {
    isAdmin: false,
    currentUserUid: 'guru_a',
    currentMember: {
      uid: 'guru_a',
      email: 'gurua@sd.sch.id',
      displayName: 'Guru A',
      role: 'teacher',
      assignedSubjectIds: ['mtk'],
      assignedRombels: ['5A'],
      homeroomRombels: [],
      addedAt: '2026-01-01',
    },
    school: schoolMeta,
    schedules,
  };

  assert.equal(canAccessClassesPage(guruACtx), true);
  assert.deepEqual(getAccessibleRombelsForClassesPage(guruACtx, ['5A', '5B']), ['5A']);
  assert.deepEqual(getClassesSubTabsForRole(guruACtx, '5A'), ['info', 'subject_attendance']);

  // Forbidden from class attendance, class settings, and schedule management
  assert.equal(canViewClassAttendance(guruACtx, '5A'), false);
  assert.equal(canEditClassAttendance(guruACtx, '5A'), false);
  assert.equal(canViewClassSettings(guruACtx, '5A'), false);
  assert.equal(canEditClassSettings(guruACtx, '5A'), false);
  assert.equal(canManageClassStructureAndSchedules(guruACtx), false);

  // Cannot view Guru B's schedule or session
  assert.equal(canViewSubjectScheduleCard(guruACtx, schedules[0]), true);
  assert.equal(canViewSubjectScheduleCard(guruACtx, schedules[2]), false);
  assert.equal(
    canViewSubjectAttendanceSession(guruACtx, { rombel: '5A', teacherUid: 'guru_b' }),
    false,
  );

  // Allowed on Senin (2026-08-17) and Selasa (2026-08-18) for Matematika 5A
  const monCheck = canEditSubjectAttendanceSession(guruACtx, {
    rombel: '5A',
    subjectId: 'mtk',
    schedule: schedules[0],
    date: '2026-08-17',
    semester: '1',
    academicYear: '2026/2027',
  });
  assert.equal(monCheck.allowed, true);

  // Denied on Rabu (2026-08-19) when Guru A only has Senin & Selasa schedule
  const wedCheck = canEditSubjectAttendanceSession(guruACtx, {
    rombel: '5A',
    subjectId: 'mtk',
    schedule: schedules[0],
    date: '2026-08-19',
    semester: '1',
    academicYear: '2026/2027',
  });
  assert.equal(wedCheck.allowed, false);

  // Denied if trying to fill Bahasa Indonesia (Guru B)
  const bindoCheck = canEditSubjectAttendanceSession(guruACtx, {
    rombel: '5A',
    subjectId: 'bindo',
    schedule: schedules[2],
    date: '2026-08-17',
    semester: '1',
    academicYear: '2026/2027',
  });
  assert.equal(bindoCheck.allowed, false);

  // Denied on inactive schedule or out-of-range effective dates
  const guruCCtx: AttendanceAccessContext = {
    isAdmin: false,
    currentUserUid: 'guru_c',
    school: schoolMeta,
    schedules,
  };
  assert.equal(
    canEditSubjectAttendanceSession(guruCCtx, {
      rombel: '5A',
      subjectId: 'ipas',
      schedule: schedules[3],
      date: '2026-08-17',
      semester: '1',
      academicYear: '2026/2027',
    }).allowed,
    false,
  );
  assert.equal(
    canEditSubjectAttendanceSession(guruCCtx, {
      rombel: '5B',
      subjectId: 'mtk',
      schedule: schedules[4],
      date: '2026-08-05', // Rabu before effectiveFrom 2026-08-10
      semester: '1',
      academicYear: '2026/2027',
    }).allowed,
    false,
  );
  assert.equal(
    canEditSubjectAttendanceSession(guruCCtx, {
      rombel: '5B',
      subjectId: 'mtk',
      schedule: schedules[4],
      date: '2026-08-12', // Rabu inside effective range
      semester: '1',
      academicYear: '2026/2027',
    }).allowed,
    true,
  );
});

test('Dual-role teacher (Wali 5A + Mapel MTK 5B) keeps roles strictly separated without privilege leakage', () => {
  const dualSchedules: TeachingSchedule[] = [
    ...schedules,
    {
      id: 'sch_5B_mtk_thu',
      rombel: '5B',
      subjectId: 'mtk',
      teacherUid: 'guru_dual',
      teacherName: 'Bu Sari',
      dayOfWeek: 4, // Kamis
      startTime: '07:30',
      endTime: '08:40',
      semester: '1',
      academicYear: '2026/2027',
      isActive: true,
    },
  ];
  const dualCtx: AttendanceAccessContext = {
    isAdmin: false,
    currentUserUid: 'guru_dual',
    currentMember: {
      uid: 'guru_dual',
      email: 'sari@sd.sch.id',
      displayName: 'Bu Sari',
      role: 'teacher',
      assignedSubjectIds: ['mtk'],
      assignedRombels: ['5A', '5B'],
      homeroomRombels: ['5A'],
      addedAt: '2026-01-01',
    },
    school: {
      ...schoolMeta,
      classProfiles: {
        ...schoolMeta.classProfiles,
        '5A': { rombel: '5A', homeroomTeacher: 'Bu Sari', homeroomTeacherUid: 'guru_dual' },
      },
    },
    schedules: dualSchedules,
  };

  assert.deepEqual(getAccessibleRombelsForClassesPage(dualCtx, ['5A', '5B', '5C']), ['5A', '5B']);
  // Class 5A (Wali): has full class tabs, read-only subject sessions of others
  assert.deepEqual(getClassesSubTabsForRole(dualCtx, '5A'), [
    'info',
    'class_attendance',
    'subject_attendance',
    'settings',
  ]);
  assert.equal(canEditClassAttendance(dualCtx, '5A'), true);
  assert.equal(canEditClassSettings(dualCtx, '5A'), true);
  assert.equal(
    canEditSubjectAttendanceSession(dualCtx, {
      rombel: '5A',
      subjectId: 'mtk',
      schedule: schedules[0], // Guru A
      date: '2026-08-17',
      semester: '1',
      academicYear: '2026/2027',
    }).allowed,
    false,
  );

  // Class 5B (Subject teacher only): NO class attendance, NO settings, YES own subject on Kamis
  assert.deepEqual(getClassesSubTabsForRole(dualCtx, '5B'), ['info', 'subject_attendance']);
  assert.equal(canViewClassAttendance(dualCtx, '5B'), false);
  assert.equal(canEditClassSettings(dualCtx, '5B'), false);
  assert.equal(
    canViewSubjectAttendanceSession(dualCtx, { rombel: '5B', teacherUid: 'guru_c' }),
    false,
  );
  assert.equal(
    canEditSubjectAttendanceSession(dualCtx, {
      rombel: '5B',
      subjectId: 'mtk',
      schedule: dualSchedules[dualSchedules.length - 1],
      date: '2026-08-20', // Kamis
      semester: '1',
      academicYear: '2026/2027',
    }).allowed,
    true,
  );
});

test('Locked sessions block teachers but allow Admin, and displayName collision never grants Wali Kelas access', () => {
  const imposterCtx: AttendanceAccessContext = {
    isAdmin: false,
    currentUserUid: 'uid_imposter',
    currentMember: {
      uid: 'uid_imposter',
      email: 'imposter@sd.sch.id',
      displayName: 'Wali 5A', // same display name as 5A homeroom, different UID
      role: 'teacher',
      assignedSubjectIds: [],
      assignedRombels: ['5A'],
      homeroomRombels: [],
      addedAt: '2026-01-01',
    },
    school: schoolMeta,
    schedules,
  };
  assert.equal(canViewClassAttendance(imposterCtx, '5A'), false);
  assert.equal(canEditClassSettings(imposterCtx, '5A'), false);

  const guruACtx: AttendanceAccessContext = {
    isAdmin: false,
    currentUserUid: 'guru_a',
    school: schoolMeta,
    schedules,
  };
  const lockedTeacher = canEditSubjectAttendanceSession(guruACtx, {
    rombel: '5A',
    subjectId: 'mtk',
    schedule: schedules[0],
    date: '2026-08-17',
    semester: '1',
    academicYear: '2026/2027',
    existingSession: { status: 'locked', teacherUid: 'guru_a' },
  });
  assert.equal(lockedTeacher.allowed, false);

  const adminCtx: AttendanceAccessContext = {
    isAdmin: true,
    currentUserUid: 'admin_1',
    school: schoolMeta,
    schedules,
  };
  assert.equal(canManageClassStructureAndSchedules(adminCtx), true);
  assert.equal(
    canEditSubjectAttendanceSession(adminCtx, {
      rombel: '5A',
      subjectId: 'mtk',
      schedule: schedules[0],
      date: '2026-08-17',
      semester: '1',
      academicYear: '2026/2027',
      existingSession: { status: 'locked', teacherUid: 'guru_a' },
    }).allowed,
    true,
  );

  // Schedule lookup respects DB teacher assignment
  const guruASchedulesMon = getTeacherSchedulesForDate(schedules, {
    rombel: '5A',
    date: '2026-08-17',
    semester: '1',
    academicYear: '2026/2027',
    teacherUid: 'guru_a',
    isAdmin: false,
  });
  assert.deepEqual(
    guruASchedulesMon.map((s) => s.subjectId),
    ['mtk'],
  );
});
