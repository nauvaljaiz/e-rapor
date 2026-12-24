import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeLegacyWorkspaceMigration } from './legacyDataMigration';
import { DEFAULT_GRADING_CONFIG, DEFAULT_SCHOOL_PROFILE } from './grading';
import { createDefaultSubjectGradingMethodConfig } from './gradingMethods';
import { findDuplicateSubjectFieldGroups } from './subjectName';
import type {
  AssignmentLearningPlan,
  SchoolMemberRecord,
  SubjectInfo,
  TeachingAssignment,
} from '../types/rapor';
import type { RaporWorkspaceState } from '../services/raporStorage';

function buildLegacyWorkspace(): {
  workspace: RaporWorkspaceState;
  members: SchoolMemberRecord[];
} {
  const mtkMain: SubjectInfo = {
    id: 'mtk',
    code: 'MTK',
    referenceCode: 'MAPEL-MTK-001',
    name: 'Matematika',
    shortName: 'MTK',
    kkm: 75,
    rombels: ['1A', '2A'],
    tpCount: 3,
    slmCount: 2,
    tpLabels: ['TP 1', 'TP 2', 'TP 3'],
    teacherName: 'Ibu Ani',
  };

  const mtkDup: SubjectInfo = {
    id: 'mtk_kls4',
    code: 'MTK4',
    referenceCode: 'MAPEL-MTK-002',
    name: 'Matematika Kelas 4',
    shortName: 'MTK 4',
    kkm: 75,
    rombels: ['4A', '4B'],
    tpCount: 4,
    slmCount: 2,
    tpLabels: ['Bilangan Cacah', 'Pecahan', 'Bangun Datar', 'Pengukuran'],
    teacherName: 'Pak Budi',
    cpReference: 'CP Matematika Fase B',
  };

  const ipas: SubjectInfo = {
    id: 'ipas',
    code: 'IPAS',
    name: 'IPAS',
    shortName: 'IPAS',
    kkm: 70,
    rombels: ['4A', '4B'],
    tpCount: 2,
    slmCount: 1,
    tpLabels: ['Tumbuhan', 'Energi'],
    teacherName: 'Bu Rini',
  };

  const asgOldMtk4: TeachingAssignment = {
    id: 'asg_2025_2026_s1_4A_mtk_kls4_guru_budi',
    academicYear: '2025/2026',
    semester: '1',
    rombel: '4A',
    subjectId: 'mtk_kls4',
    teacherUid: 'guru_budi',
    teacherName: 'Pak Budi',
    curriculum: 'Kurikulum Merdeka',
    status: 'active',
    startDate: '2025-07-10',
    assignedByUid: 'admin_1',
    assignedByName: 'Admin',
  };

  const legacyMethod = {
    ...createDefaultSubjectGradingMethodConfig({
      academicYear: '2025/2026',
      semester: '1',
      rombel: '4A',
      subject: mtkDup,
      teacherUid: 'guru_budi',
      schoolConfig: DEFAULT_GRADING_CONFIG,
    }),
    method: 'highest_score' as const,
    updatedAt: '2026-02-15T10:00:00.000Z',
  };

  const planOldMtk4: AssignmentLearningPlan = {
    id: asgOldMtk4.id,
    assignmentId: asgOldMtk4.id,
    subjectId: 'mtk_kls4',
    rombel: '4A',
    teacherUid: 'guru_budi',
    academicYear: '2025/2026',
    semester: '1',
    curriculum: 'Kurikulum Merdeka',
    slmCount: 2,
    learningTargets: [
      {
        id: 'tp1',
        order: 1,
        code: 'TP.1',
        title: 'Bilangan Cacah',
        description: 'Mengoperasikan bilangan cacah',
        unitOrTopic: 'Bab 1',
        kktpItems: [
          {
            id: 'k1',
            order: 1,
            title: 'Penjumlahan',
            description: 'Menjumlahkan bilangan',
            indicator: 'Minimal 80% benar',
            assessmentType: 'Formatif',
            passingThreshold: 75,
          },
        ],
      },
    ],
    learningResources: [],
    history: [],
    gradingMethodConfig: legacyMethod,
    updatedAt: '2026-02-15T10:00:00.000Z',
  };

  const workspace: RaporWorkspaceState = {
    students: [
      { id: 's1', nis: '1001', name: 'Alya', gender: 'P', rombel: '1A' },
      { id: 's2', nis: '1002', name: 'Bima', gender: 'L', rombel: '4A' },
    ],
    subjects: [mtkMain, mtkDup, ipas],
    grades: {
      // Winner has 2 records -> wins over mtk_kls4 (1 record)
      '1_1A_mtk_s1': {
        id: '1_1A_mtk_s1',
        studentId: 's1',
        rombel: '1A',
        subjectId: 'mtk',
        semester: '1',
        attendance: { sakit: 0, ijin: 0, alfa: 0 },
        participation: { keaktifan: 85, sikap: 88 },
        formative: { tp1: 80, tp2: 85, tp3: 90, tp4: null },
        summative: { slm1: 84, slm2: null, sas: 86 },
      },
      '1_4A_mtk_s2': {
        id: '1_4A_mtk_s2',
        studentId: 's2',
        rombel: '4A',
        subjectId: 'mtk',
        semester: '1',
        attendance: { sakit: 0, ijin: 1, alfa: 0 },
        participation: { keaktifan: 80, sikap: null },
        formative: { tp1: 88, tp2: null, tp3: null, tp4: null },
        summative: { slm1: null, slm2: null, sas: null },
      },
      // Duplicate subject grade for SAME student s2 in 4A -> must merge non-destructively!
      '1_4A_mtk_kls4_s2': {
        id: '1_4A_mtk_kls4_s2',
        studentId: 's2',
        rombel: '4A',
        subjectId: 'mtk_kls4',
        semester: '1',
        attendance: { sakit: 1, ijin: 1, alfa: 0 },
        participation: { keaktifan: 70, sikap: 90 }, // keaktifan 80 preserved; sikap 90 filled!
        formative: { tp1: 60, tp2: 92, tp3: 86, tp4: null }, // tp1 88 preserved; tp2 & tp3 filled!
        summative: { slm1: 85, slm2: null, sas: 91 },
      },
    },
    notes: {
      '1_s2': {
        id: '1_s2',
        studentId: 's2',
        rombel: '4A',
        semester: '1',
        catatanWali: 'Baik',
        ekstrakurikuler: 'Pramuka',
        predikatEkskul: 'Baik',
        publishedMethodSnapshots: {
          mtk_kls4: {
            configId: 'old',
            method: 'highest_score',
            version: 1,
            nilaiRapor: 92,
            predikat: 'Sangat Baik',
            publishedAt: '2026-02-15T00:00:00.000Z',
          },
        },
      },
    },
    attendanceLogs: {},
    schedules: {
      sch_1: {
        id: 'sch_1',
        rombel: '4A',
        subjectId: 'mtk_kls4',
        teacherUid: 'guru_budi',
        teacherName: 'Pak Budi',
        dayOfWeek: 1,
        startTime: '07:30',
        endTime: '08:40',
        semester: '1',
        academicYear: '2025/2026',
        isActive: true,
      },
    },
    subjectAttendanceSessions: {
      '1_4A_mtk_kls4_sch_1_2026-01-12': {
        id: '1_4A_mtk_kls4_sch_1_2026-01-12',
        rombel: '4A',
        subjectId: 'mtk_kls4',
        scheduleId: 'sch_1',
        teacherUid: 'guru_budi',
        teacherName: 'Pak Budi',
        semester: '1',
        academicYear: '2025/2026',
        date: '2026-01-12',
        dayOfWeek: 1,
        status: 'submitted',
        records: {},
      },
    },
    attendanceAuditLogs: [],
    teachingAssignments: {
      [asgOldMtk4.id]: asgOldMtk4,
    },
    teachingAssignmentHistory: [],
    learningPlans: {
      [planOldMtk4.assignmentId]: planOldMtk4,
    },
    timetables: {
      tt_1: {
        id: 'tt_1',
        academicYear: '2025/2026',
        semester: '1',
        meta: { wakaKurikulumName: 'Waka Kurikulum', scheduleDate: '2025-07-10' },
        activeDays: [1, 2, 3, 4, 5],
        periods: [],
        curriculumTargetJp: { '4': { mtk_kls4: 5, ipas: 4 } },
        teacherLoads: [
          {
            id: 'tl_1',
            teacherUid: 'guru_budi',
            teacherName: 'Pak Budi',
            subjectId: 'mtk_kls4',
            hoursByRombel: { '4A': 5 },
          },
        ],
        cells: {
          '1_1_4A': {
            kind: 'lesson',
            subjectId: 'mtk_kls4',
            teacherUid: 'guru_budi',
            teacherName: 'Pak Budi',
          },
        },
      },
    },
    scheduleChangeRequests: {},
    scheduleNotifications: [],
    config: { ...DEFAULT_GRADING_CONFIG },
    school: {
      ...DEFAULT_SCHOOL_PROFILE,
      academicYear: '2025/2026',
      semester: '1',
      homeroomTeachers: { '1A': 'Ibu Ani', '4A': 'Pak Budi', '4B': 'Bu Rini' },
    },
  };

  const members: SchoolMemberRecord[] = [
    {
      uid: 'guru_budi',
      displayName: 'Pak Budi',
      role: 'teacher',
      assignedSubjectIds: ['mtk_kls4'],
      assignedRombels: ['4A'],
    },
    {
      // Legacy teacher assigned via schoolMembers WITHOUT any TeachingAssignment record yet!
      uid: 'guru_rini',
      displayName: 'Bu Rini',
      role: 'teacher',
      assignedSubjectIds: ['ipas'],
      assignedRombels: ['4A', '4B'],
    },
  ];

  return { workspace, members };
}

test('analyzeLegacyWorkspaceMigration merges duplicate bidang subjects, preserves all scores, promotes school grading method, syncs teacher assignments, and is strictly idempotent', () => {
  const { workspace, members } = buildLegacyWorkspace();

  const plan = analyzeLegacyWorkspaceMigration({
    workspace,
    schoolMembers: members,
    selectedSemester: '1',
    actorUid: 'admin_1',
    actorName: 'Admin Sekolah',
  });

  assert.equal(plan.needsMigration, true);
  assert.equal(plan.summaryCounts.duplicateFieldGroups, 1);
  assert.equal(plan.summaryCounts.subjectsRemoved, 1);
  assert.equal(plan.subjectIdRemap['mtk_kls4'], 'mtk');

  // 1) Subjects: only 2 subjects left (Matematika + IPAS), zero duplicate bidang!
  assert.equal(plan.nextState.subjects.length, 2);
  assert.deepEqual(findDuplicateSubjectFieldGroups(plan.nextState.subjects), []);
  const mergedMtk = plan.nextState.subjects.find((s) => s.id === 'mtk')!;
  assert.deepEqual(mergedMtk.rombels, ['1A', '2A', '4A', '4B']);
  assert.equal(mergedMtk.cpReference, 'CP Matematika Fase B');
  assert.ok(mergedMtk.previousReferenceCodes?.includes('MAPEL-MTK-002'));

  // 2) Grades: non-destructive merge of s2's 4A grade + old doc ID marked for deletion
  const mergedS2Grade = plan.nextState.grades['1_4A_mtk_s2'];
  assert.ok(mergedS2Grade);
  assert.equal(mergedS2Grade.formative.tp1, 88); // primary preserved
  assert.equal(mergedS2Grade.formative.tp2, 92); // filled from duplicate
  assert.equal(mergedS2Grade.formative.tp3, 86); // filled from duplicate
  assert.equal(mergedS2Grade.summative.sas, 91); // filled from duplicate
  assert.equal(mergedS2Grade.participation?.keaktifan, 80); // primary preserved
  assert.equal(mergedS2Grade.participation?.sikap, 90); // filled from duplicate
  assert.equal(plan.nextState.grades['1_4A_mtk_kls4_s2'], undefined);
  assert.ok(plan.cloudOps.gradeIdsToDelete.includes('1_4A_mtk_kls4_s2'));

  // 3) School-wide Admin grading method promoted from legacy plan & stripped from learningPlans
  assert.equal(plan.gradingMethodAction, 'promoted_from_plan');
  assert.equal(plan.nextState.config.gradingMethodConfig?.id, 'school_global_grading_method');
  assert.equal(plan.nextState.config.gradingMethodConfig?.subjectId, 'ALL');
  assert.equal(plan.nextState.config.gradingMethodConfig?.rombel, 'ALL');
  assert.equal(plan.nextState.config.gradingMethodConfig?.method, 'highest_score');
  for (const lp of Object.values(plan.nextState.learningPlans)) {
    assert.equal(lp.gradingMethodConfig, undefined);
    assert.equal(lp.subjectId, 'mtk');
  }

  // 4) Schedules, sessions, timetables, notes all remapped to 'mtk'
  assert.equal(plan.nextState.schedules['sch_1'].subjectId, 'mtk');
  assert.ok(plan.nextState.subjectAttendanceSessions['1_4A_mtk_sch_1_2026-01-12']);
  assert.ok(plan.cloudOps.sessionIdsToDelete.includes('1_4A_mtk_kls4_sch_1_2026-01-12'));
  assert.equal(plan.nextState.timetables['tt_1'].cells['1_1_4A'].subjectId, 'mtk');
  assert.equal(plan.nextState.timetables['tt_1'].teacherLoads[0].subjectId, 'mtk');
  assert.equal(plan.nextState.timetables['tt_1'].curriculumTargetJp['4']['mtk'], 5);
  assert.ok(plan.nextState.notes['1_s2'].publishedMethodSnapshots?.['mtk']);

  // 5) Teacher assignments & schoolMembers synchronized:
  //    - Pak Budi's assignment remapped from mtk_kls4 -> mtk, member assignedSubjectIds updated to ['mtk']
  //    - Bu Rini's legacy schoolMember scope (ipas, 4A & 4B) auto-created 2 active TeachingAssignments!
  const budiMember = plan.nextMembers.find((m) => m.uid === 'guru_budi')!;
  assert.deepEqual(budiMember.assignedSubjectIds, ['mtk']);
  const riniAssignments = Object.values(plan.nextState.teachingAssignments).filter(
    (a) => a.teacherUid === 'guru_rini' && a.status === 'active',
  );
  assert.equal(riniAssignments.length, 2);
  assert.deepEqual(
    riniAssignments.map((a) => a.rombel).sort(),
    ['4A', '4B'],
  );

  // 6) STRICT IDEMPOTENCY: running migration again on migrated output produces 0 changes!
  const secondRun = analyzeLegacyWorkspaceMigration({
    workspace: plan.nextState,
    schoolMembers: plan.nextMembers,
    selectedSemester: '1',
    actorUid: 'admin_1',
    actorName: 'Admin Sekolah',
  });
  assert.equal(secondRun.needsMigration, false);
  assert.equal(secondRun.summaryCounts.subjectsRemoved, 0);
  assert.equal(secondRun.summaryCounts.gradesRemapped, 0);
  assert.equal(secondRun.summaryCounts.assignmentsCreated, 0);
  assert.equal(secondRun.summaryCounts.gradingMethodMigrated, false);
  assert.equal(secondRun.cloudOps.gradesToUpsert.length, 0);
  assert.equal(secondRun.cloudOps.assignmentsToUpsert.length, 0);
  assert.equal(secondRun.cloudOps.membersToUpdate.length, 0);
});

test('analyzeLegacyWorkspaceMigration seeds default weighted_average school method when no prior gradingMethodConfig exists', () => {
  const workspace: RaporWorkspaceState = {
    students: [],
    subjects: [
      {
        id: 'mtk',
        code: 'MTK',
        name: 'Matematika',
        shortName: 'MTK',
        kkm: 75,
        rombels: ['4A'],
        tpCount: 3,
        slmCount: 2,
        tpLabels: ['TP 1', 'TP 2', 'TP 3'],
      },
    ],
    grades: {},
    notes: {},
    attendanceLogs: {},
    schedules: {},
    subjectAttendanceSessions: {},
    attendanceAuditLogs: [],
    teachingAssignments: {},
    teachingAssignmentHistory: [],
    learningPlans: {},
    timetables: {},
    scheduleChangeRequests: {},
    scheduleNotifications: [],
    config: { ...DEFAULT_GRADING_CONFIG, kkm: 75 },
    school: { ...DEFAULT_SCHOOL_PROFILE },
  };

  const plan = analyzeLegacyWorkspaceMigration({
    workspace,
    schoolMembers: [],
    selectedSemester: '1',
  });

  assert.equal(plan.needsMigration, true);
  assert.equal(plan.gradingMethodAction, 'seeded_from_school_weights');
  assert.equal(plan.nextState.config.gradingMethodConfig?.method, 'weighted_average');
  assert.equal(plan.nextState.config.gradingMethodConfig?.id, 'school_global_grading_method');
  assert.equal(plan.nextState.config.gradingMethodConfig?.kktp.defaultThreshold, 75);

  const second = analyzeLegacyWorkspaceMigration({
    workspace: plan.nextState,
    schoolMembers: [],
    selectedSemester: '1',
  });
  assert.equal(second.needsMigration, false);
});

test('Multi-teacher Bahasa Arab across different rombels & grades: preserves ALL distinct teachers when merging duplicates AND repairs broken 1-teacher-all-rombels blanket assignments', () => {
  const members: SchoolMemberRecord[] = [
    {
      uid: 'u_ahmad',
      displayName: 'Ustadz Ahmad, S.Pd.I.',
      role: 'teacher',
      assignedSubjectIds: ['barab_1'],
      assignedRombels: ['1A', '1B'],
    },
    {
      uid: 'u_fatimah',
      displayName: 'Ustadzah Fatimah, S.Pd.I.',
      role: 'teacher',
      assignedSubjectIds: ['barab_2'],
      assignedRombels: ['3A', '3B'],
    },
    {
      uid: 'u_hasan',
      displayName: 'Ustadz Hasan, S.Ag.',
      role: 'teacher',
      assignedSubjectIds: ['barab_3'],
      assignedRombels: ['5A', '5B'],
    },
  ];

  // Case A: 3 duplicate Bahasa Arab subjects taught by 3 different teachers across different grades/rombels
  const wsBeforeMerge: RaporWorkspaceState = {
    students: [
      { id: 's1', nis: '101', name: 'Siswa 1A', gender: 'L', rombel: '1A' },
      { id: 's2', nis: '102', name: 'Siswa 1B', gender: 'P', rombel: '1B' },
      { id: 's3', nis: '301', name: 'Siswa 3A', gender: 'L', rombel: '3A' },
      { id: 's4', nis: '302', name: 'Siswa 3B', gender: 'P', rombel: '3B' },
      { id: 's5', nis: '501', name: 'Siswa 5A', gender: 'L', rombel: '5A' },
      { id: 's6', nis: '502', name: 'Siswa 5B', gender: 'P', rombel: '5B' },
    ],
    subjects: [
      {
        id: 'barab_1',
        code: 'BARAB',
        name: 'Bahasa Arab',
        shortName: 'B. Arab',
        kkm: 75,
        rombels: ['1A', '1B'],
        tpCount: 3,
        slmCount: 2,
        tpLabels: ['TP 1', 'TP 2', 'TP 3'],
        teacherName: 'Ustadz Ahmad, S.Pd.I.',
        authorId: 'u_ahmad',
      },
      {
        id: 'barab_2',
        code: 'BARAB3',
        name: 'Bahasa Arab Kelas 3',
        shortName: 'B. Arab 3',
        kkm: 75,
        rombels: ['3A', '3B'],
        tpCount: 3,
        slmCount: 2,
        tpLabels: ['TP 1', 'TP 2', 'TP 3'],
        teacherName: 'Ustadzah Fatimah, S.Pd.I.',
        authorId: 'u_fatimah',
      },
      {
        id: 'barab_3',
        code: 'BARAB5',
        name: 'Bahasa Arab Kelas 5',
        shortName: 'B. Arab 5',
        kkm: 75,
        rombels: ['5A', '5B'],
        tpCount: 3,
        slmCount: 2,
        tpLabels: ['TP 1', 'TP 2', 'TP 3'],
        teacherName: 'Ustadz Hasan, S.Ag.',
        authorId: 'u_hasan',
      },
    ],
    grades: {},
    notes: {},
    attendanceLogs: {},
    schedules: {},
    subjectAttendanceSessions: {},
    attendanceAuditLogs: [],
    teachingAssignments: {},
    teachingAssignmentHistory: [],
    learningPlans: {},
    timetables: {},
    scheduleChangeRequests: {},
    scheduleNotifications: [],
    config: { ...DEFAULT_GRADING_CONFIG },
    school: { ...DEFAULT_SCHOOL_PROFILE, academicYear: '2025/2026', semester: '1' },
  };

  const mergedPlan = analyzeLegacyWorkspaceMigration({
    workspace: wsBeforeMerge,
    schoolMembers: members,
    selectedSemester: '1',
  });

  // Only 1 Master Mapel Bahasa Arab remains, covering all 6 rombels
  assert.equal(mergedPlan.nextState.subjects.length, 1);
  assert.deepEqual(mergedPlan.nextState.subjects[0].rombels, ['1A', '1B', '3A', '3B', '5A', '5B']);

  // ALL 3 distinct teachers preserved accurately per rombel!
  const activeAsgs = Object.values(mergedPlan.nextState.teachingAssignments).filter(
    (a) => a.status === 'active',
  );
  assert.equal(activeAsgs.length, 6);
  const teacherByRombel = new Map(activeAsgs.map((a) => [a.rombel, a.teacherUid]));
  assert.equal(teacherByRombel.get('1A'), 'u_ahmad');
  assert.equal(teacherByRombel.get('1B'), 'u_ahmad');
  assert.equal(teacherByRombel.get('3A'), 'u_fatimah');
  assert.equal(teacherByRombel.get('3B'), 'u_fatimah');
  assert.equal(teacherByRombel.get('5A'), 'u_hasan');
  assert.equal(teacherByRombel.get('5B'), 'u_hasan');

  // Per-grade teacher summaries updated on master subject
  assert.equal(mergedPlan.nextState.subjects[0].gradeConfigs?.[1]?.teacherName, 'Ustadz Ahmad, S.Pd.I.');
  assert.equal(mergedPlan.nextState.subjects[0].gradeConfigs?.[3]?.teacherName, 'Ustadzah Fatimah, S.Pd.I.');
  assert.equal(mergedPlan.nextState.subjects[0].gradeConfigs?.[5]?.teacherName, 'Ustadz Hasan, S.Ag.');

  // Case B: Repair already-migrated workspace where Ustadz Ahmad wrongly held blanket assignments across ALL 6 rombels
  // while active schedules show Ustadzah Fatimah in 3A/3B and Ustadz Hasan in 5A/5B!
  const brokenBlanketAssignments: Record<string, TeachingAssignment> = {};
  for (const r of ['1A', '1B', '3A', '3B', '5A', '5B'] as const) {
    const id = `asg_2025_2026_s1_${r}_barab_1_u_ahmad`;
    brokenBlanketAssignments[id] = {
      id,
      academicYear: '2025/2026',
      semester: '1',
      rombel: r,
      subjectId: 'barab_1',
      teacherUid: 'u_ahmad',
      teacherName: 'Ustadz Ahmad, S.Pd.I.',
      curriculum: 'Kurikulum Merdeka',
      status: 'active',
      startDate: '2025-07-10',
      assignedByUid: 'admin_1',
      assignedByName: 'Admin',
    };
  }

  const wsAlreadyMergedBroken: RaporWorkspaceState = {
    ...mergedPlan.nextState,
    teachingAssignments: brokenBlanketAssignments,
    schedules: {
      s3a: {
        id: 's3a',
        rombel: '3A',
        subjectId: 'barab_1',
        teacherUid: 'u_fatimah',
        teacherName: 'Ustadzah Fatimah, S.Pd.I.',
        dayOfWeek: 2,
        startTime: '08:00',
        endTime: '09:10',
        semester: '1',
        academicYear: '2025/2026',
        isActive: true,
      },
      s3b: {
        id: 's3b',
        rombel: '3B',
        subjectId: 'barab_1',
        teacherUid: 'u_fatimah',
        teacherName: 'Ustadzah Fatimah, S.Pd.I.',
        dayOfWeek: 2,
        startTime: '09:30',
        endTime: '10:40',
        semester: '1',
        academicYear: '2025/2026',
        isActive: true,
      },
      s5a: {
        id: 's5a',
        rombel: '5A',
        subjectId: 'barab_1',
        teacherUid: 'u_hasan',
        teacherName: 'Ustadz Hasan, S.Ag.',
        dayOfWeek: 3,
        startTime: '08:00',
        endTime: '09:10',
        semester: '1',
        academicYear: '2025/2026',
        isActive: true,
      },
      s5b: {
        id: 's5b',
        rombel: '5B',
        subjectId: 'barab_1',
        teacherUid: 'u_hasan',
        teacherName: 'Ustadz Hasan, S.Ag.',
        dayOfWeek: 3,
        startTime: '09:30',
        endTime: '10:40',
        semester: '1',
        academicYear: '2025/2026',
        isActive: true,
      },
    },
  };

  const repairPlan = analyzeLegacyWorkspaceMigration({
    workspace: wsAlreadyMergedBroken,
    schoolMembers: [
      {
        uid: 'u_ahmad',
        displayName: 'Ustadz Ahmad, S.Pd.I.',
        role: 'teacher',
        assignedSubjectIds: ['barab_1'],
        assignedRombels: ['1A', '1B', '3A', '3B', '5A', '5B'],
      },
      {
        uid: 'u_fatimah',
        displayName: 'Ustadzah Fatimah, S.Pd.I.',
        role: 'teacher',
        assignedSubjectIds: ['barab_1'],
        assignedRombels: ['3A', '3B'],
      },
      {
        uid: 'u_hasan',
        displayName: 'Ustadz Hasan, S.Ag.',
        role: 'teacher',
        assignedSubjectIds: ['barab_1'],
        assignedRombels: ['5A', '5B'],
      },
    ],
    selectedSemester: '1',
  });

  assert.equal(repairPlan.needsMigration, true);
  const repairedActive = Object.values(repairPlan.nextState.teachingAssignments).filter(
    (a) => a.status === 'active',
  );
  const repairedMap = new Map(repairedActive.map((a) => [a.rombel, a.teacherUid]));
  assert.equal(repairedMap.get('1A'), 'u_ahmad');
  assert.equal(repairedMap.get('1B'), 'u_ahmad');
  assert.equal(repairedMap.get('3A'), 'u_fatimah');
  assert.equal(repairedMap.get('3B'), 'u_fatimah');
  assert.equal(repairedMap.get('5A'), 'u_hasan');
  assert.equal(repairedMap.get('5B'), 'u_hasan');

  // Ustadz Ahmad's member profile trimmed back to ONLY 1A & 1B!
  const ahmadAfter = repairPlan.nextMembers.find((m) => m.uid === 'u_ahmad')!;
  assert.deepEqual(ahmadAfter.assignedRombels, ['1A', '1B']);

  // Second run after repair is strictly idempotent!
  const repairSecond = analyzeLegacyWorkspaceMigration({
    workspace: repairPlan.nextState,
    schoolMembers: repairPlan.nextMembers,
    selectedSemester: '1',
  });
  assert.equal(repairSecond.needsMigration, false);
});
