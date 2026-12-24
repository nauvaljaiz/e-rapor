import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildManagedPtkMemberUid,
  computeTeachingAssignmentSyncOps,
  isManagedPtkMemberUid,
  propagateTeacherProfileToWorkspace,
  reconcileGtkTeachersWithMembers,
} from './teacherSync';
import { createDefaultDapodikState } from '../data/dapodikSeed';
import type {
  SchoolMemberRecord,
  SchoolProfile,
  SchoolTimetableConfig,
  SubjectInfo,
  TeachingAssignment,
  TeachingSchedule,
} from '../types/rapor';

const BASE_SCHOOL: SchoolProfile = {
  schoolName: 'SDN 1 Nusantara',
  npsn: '12345678',
  address: 'Jl. Merdeka',
  academicYear: '2026/2027',
  semester: '1',
  headmasterName: 'Drs. Kepala',
  headmasterNip: '19700101',
  reportDate: '2026-12-20',
  homeroomTeachers: { '5A': 'Ibu Sari' },
  classProfiles: {
    '5A': {
      rombel: '5A',
      homeroomTeacher: 'Ibu Sari',
      homeroomTeacherUid: 'uid-sari',
      homeroomTeacherNip: '',
    },
  },
};

const BASE_SUBJECTS: SubjectInfo[] = [
  {
    id: 'mtk',
    code: 'MTK',
    name: 'Matematika',
    shortName: 'MTK',
    teacherName: 'Ibu Sari',
    rombels: ['5A', '5B'],
    tpCount: 4,
    slmCount: 2,
    tpLabels: ['TP 1', 'TP 2', 'TP 3', 'TP 4'],
  },
  {
    id: 'ipas',
    code: 'IPAS',
    name: 'IPAS',
    shortName: 'IPAS',
    rombels: ['5A', '5B'],
    tpCount: 4,
    slmCount: 2,
    tpLabels: ['TP 1', 'TP 2', 'TP 3', 'TP 4'],
  },
];

test('reconcileGtkTeachersWithMembers backfills auth teacher accounts into GTK and mirrors assignments', () => {
  const state = createDefaultDapodikState();
  const members: SchoolMemberRecord[] = [
    {
      uid: 'uid-sari',
      referenceCode: 'GUR-SAR-001',
      email: 'sari@sd.sch.id',
      displayName: 'Ibu Sari',
      role: 'teacher',
      assignedSubjectIds: ['mtk'],
      assignedRombels: ['5A'],
      homeroomRombels: ['5A'],
    },
  ];

  const first = reconcileGtkTeachersWithMembers({
    state,
    schoolMembers: members,
    subjects: BASE_SUBJECTS,
    school: BASE_SCHOOL,
  });

  assert.equal(first.changed, true);
  assert.equal(first.nextState.ptk.length, 1);
  assert.equal(first.nextState.ptk[0].memberUid, 'uid-sari');
  assert.equal(first.nextState.ptk[0].referenceCode, 'GUR-SAR-001');
  assert.equal(first.nextState.ptk[0].nama, 'Ibu Sari');
  assert.equal(first.nextState.penugasan.length, 2); // Wali Kelas 5A + Mapel MTK
  assert.equal(first.nextState.ptk[0].penugasanHistory?.length, 2);

  // Re-running with same inputs must be completely idempotent
  const second = reconcileGtkTeachersWithMembers({
    state: first.nextState,
    schoolMembers: members,
    subjects: BASE_SUBJECTS,
    school: BASE_SCHOOL,
  });
  assert.equal(second.changed, false);
});

test('reconcileGtkTeachersWithMembers generates managed member upsert for GTK-only Guru and upgrades on auth login', () => {
  const state = createDefaultDapodikState();
  state.ptk = [
    {
      id: 'ptk-100',
      nama: 'Pak Ahmad, S.Pd.',
      nik: '3201010101010001',
      nuptk: '1234567890123456',
      nip: '198505052010011005',
      jk: 'L',
      kategori: 'Guru',
      status_kepegawaian: 'PNS',
      jenis_ptk: 'Guru Kelas',
      mapel: 'Matematika',
      tmt_pns: '2010-01-01',
      sertifikasi: 'Sudah',
      email: 'ahmad@sd.sch.id',
      aktif: true,
    },
  ];

  const step1 = reconcileGtkTeachersWithMembers({
    state,
    schoolMembers: [],
    subjects: BASE_SUBJECTS,
  });

  assert.equal(step1.membersToCreateOrUpdate.length, 1);
  const managedUid = buildManagedPtkMemberUid('ptk-100');
  assert.equal(isManagedPtkMemberUid(managedUid), true);
  assert.equal(step1.membersToCreateOrUpdate[0].uid, managedUid);
  assert.equal(step1.nextState.ptk[0].memberUid, managedUid);

  // Later, teacher signs in with real Firebase Auth UID using same email
  const step2 = reconcileGtkTeachersWithMembers({
    state: step1.nextState,
    schoolMembers: [
      {
        uid: managedUid,
        displayName: 'Pak Ahmad, S.Pd.',
        email: 'ahmad@sd.sch.id',
        role: 'teacher',
        assignedSubjectIds: ['mtk'],
        assignedRombels: ['5A'],
        homeroomRombels: ['5A'],
      },
      {
        uid: 'firebase-auth-ahmad',
        displayName: 'Ahmad',
        email: 'ahmad@sd.sch.id',
        role: 'teacher',
        assignedSubjectIds: [],
        assignedRombels: [],
        homeroomRombels: [],
      },
    ],
    subjects: BASE_SUBJECTS,
  });

  assert.equal(step2.nextState.ptk[0].memberUid, 'firebase-auth-ahmad');
  assert.equal(step2.managedMerges.length, 1);
  assert.equal(step2.managedMerges[0].fromManagedUid, managedUid);
  assert.equal(step2.managedMerges[0].toAuthUid, 'firebase-auth-ahmad');
  assert.deepEqual(step2.managedMerges[0].mergedSubjectIds, ['mtk']);
  assert.deepEqual(step2.managedMerges[0].mergedHomeroomRombels, ['5A']);
});

test('propagateTeacherProfileToWorkspace syncs renamed teacher & NIP across school, subjects, assignments, schedules, and timetables', () => {
  const assignments: Record<string, TeachingAssignment> = {
    a1: {
      id: 'a1',
      teacherUid: 'uid-sari',
      teacherName: 'Ibu Sari',
      subjectId: 'mtk',
      rombel: '5A',
      curriculum: 'Kurikulum Merdeka',
      academicYear: '2026/2027',
      semester: '1',
      status: 'active',
      startDate: '2026-07-15',
      assignedByUid: 'admin-1',
      assignedByName: 'Admin',
    },
  };
  const schedules: Record<string, TeachingSchedule> = {
    s1: {
      id: 's1',
      rombel: '5A',
      subjectId: 'mtk',
      teacherUid: 'uid-sari',
      teacherName: 'Ibu Sari',
      dayOfWeek: 1,
      startTime: '07:30',
      endTime: '08:40',
      semester: '1',
      academicYear: '2026/2027',
      isActive: true,
    },
  };
  const timetables: Record<string, SchoolTimetableConfig> = {
    t1: {
      id: 't1',
      academicYear: '2026/2027',
      semester: '1',
      meta: { wakaKurikulumName: 'Waka', scheduleDate: '2026-07-01' },
      activeDays: [1, 2, 3, 4, 5],
      periods: [],
      curriculumTargetJp: {},
      teacherLoads: [
        {
          id: 'l1',
          teacherUid: 'uid-sari',
          teacherName: 'Ibu Sari',
          subjectId: 'mtk',
          hoursByRombel: { '5A': 4 },
        },
      ],
      cells: {
        '1_1_5A': {
          kind: 'lesson',
          subjectId: 'mtk',
          teacherUid: 'uid-sari',
          teacherName: 'Ibu Sari',
        },
      },
    },
  };

  const result = propagateTeacherProfileToWorkspace({
    memberUid: 'uid-sari',
    oldName: 'Ibu Sari',
    newName: 'Sari Dewi, S.Pd.',
    nip: '198802022015012002',
    school: BASE_SCHOOL,
    subjects: BASE_SUBJECTS,
    teachingAssignments: assignments,
    schedules,
    timetables,
  });

  assert.equal(result.schoolChanged, true);
  assert.equal(result.school.homeroomTeachers['5A'], 'Sari Dewi, S.Pd.');
  assert.equal(result.school.classProfiles?.['5A']?.homeroomTeacher, 'Sari Dewi, S.Pd.');
  assert.equal(result.school.classProfiles?.['5A']?.homeroomTeacherNip, '198802022015012002');
  assert.equal(result.subjectsChanged, true);
  assert.equal(result.subjects[0].teacherName, 'Sari Dewi, S.Pd.');
  assert.equal(result.updatedAssignments.length, 1);
  assert.equal(result.updatedAssignments[0].teacherName, 'Sari Dewi, S.Pd.');
  assert.equal(result.updatedSchedules.length, 1);
  assert.equal(result.updatedSchedules[0].teacherName, 'Sari Dewi, S.Pd.');
  assert.equal(result.updatedTimetables.length, 1);
  assert.equal(result.updatedTimetables[0].teacherLoads[0].teacherName, 'Sari Dewi, S.Pd.');
  assert.equal(result.updatedTimetables[0].cells['1_1_5A'].teacherName, 'Sari Dewi, S.Pd.');
});

test('computeTeachingAssignmentSyncOps creates missing assignments, deactivates removed ones, and respects conflicts', () => {
  const existing: Record<string, TeachingAssignment> = {
    'asg-other': {
      id: 'asg-other',
      teacherUid: 'uid-budi',
      teacherName: 'Pak Budi',
      subjectId: 'mtk',
      rombel: '5B',
      curriculum: 'Kurikulum Merdeka',
      academicYear: '2026/2027',
      semester: '1',
      status: 'active',
      startDate: '2026-07-15',
      assignedByUid: 'admin-1',
      assignedByName: 'Admin',
    },
    'asg-old-ipas': {
      id: 'asg-old-ipas',
      teacherUid: 'uid-sari',
      teacherName: 'Ibu Sari',
      subjectId: 'ipas',
      rombel: '5A',
      curriculum: 'Kurikulum Merdeka',
      academicYear: '2026/2027',
      semester: '1',
      status: 'active',
      startDate: '2026-07-15',
      assignedByUid: 'admin-1',
      assignedByName: 'Admin',
    },
  };

  const ops = computeTeachingAssignmentSyncOps({
    teacherUid: 'uid-sari',
    teacherName: 'Ibu Sari',
    assignedSubjectIds: ['mtk'],
    assignedRombels: ['5A', '5B'],
    subjects: BASE_SUBJECTS,
    schoolRombels: ['5A', '5B'],
    existingAssignments: existing,
    academicYear: '2026/2027',
    semester: '1',
  });

  // 5A mtk should be created, 5B mtk skipped (held by Pak Budi), 5A ipas deactivated
  assert.equal(ops.toUpsert.length, 1);
  assert.equal(ops.toUpsert[0].subjectId, 'mtk');
  assert.equal(ops.toUpsert[0].rombel, '5A');
  assert.equal(ops.toDeactivate.length, 1);
  assert.equal(ops.toDeactivate[0].id, 'asg-old-ipas');
});
