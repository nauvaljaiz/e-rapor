import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendLearningPlanHistory,
  buildTeachingAssignmentId,
  canAccessTeachingAssignment,
  canCreateMasterSubject,
  canDeleteMasterSubject,
  canEditAssignmentLearningPlan,
  canEditMasterSubject,
  canManageTeachingAssignments,
  checkMasterSubjectDependencies,
  checkTpGradeDependency,
  computeLearningPlanCompleteness,
  createInitialLearningPlanForAssignment,
  deriveMemberScopeFromAssignments,
  findAssignmentForSubjectRombel,
  findDuplicateMasterSubject,
  findDuplicateSubjectFieldGroups,
  getActiveAssignmentsForTeacher,
  getCanonicalSubjectField,
  resolveSubjectWithAssignmentContext,
  validateTeachingAssignmentConflict,
} from './teachingAssignments';
import type {
  AssignmentLearningPlan,
  StudentSubjectGrade,
  SubjectInfo,
  TeachingAssignment,
} from '../types/rapor';

const MASTER_MTK: SubjectInfo = {
  id: 'mtk',
  code: 'MTK',
  name: 'Matematika',
  shortName: 'Matematika',
  group: 'Wajib',
  jenjang: 'SD',
  curriculum: 'Kurikulum Merdeka',
  jpPerWeek: 5,
  isActive: true,
  kkm: 75,
  rombels: ['4A', '5A'],
  tpCount: 2,
  slmCount: 2,
  tpLabels: ['Bilangan Cacah', 'Pecahan'],
};

const MASTER_IPAS: SubjectInfo = {
  id: 'ipas',
  code: 'IPAS',
  name: 'Ilmu Pengetahuan Alam dan Sosial',
  shortName: 'IPAS',
  group: 'Wajib',
  jenjang: 'SD',
  curriculum: 'Kurikulum Merdeka',
  jpPerWeek: 5,
  isActive: true,
  kkm: 70,
  rombels: ['4A', '5A'],
  tpCount: 2,
  slmCount: 2,
  tpLabels: ['Makhluk Hidup', 'Energi'],
};

const ASSIGNMENTS: TeachingAssignment[] = [
  {
    id: buildTeachingAssignmentId({
      academicYear: '2026/2027',
      semester: '1',
      rombel: '4A',
      subjectId: 'mtk',
      teacherUid: 'guru_a',
    }),
    teacherUid: 'guru_a',
    teacherName: 'Ibu Ani, S.Pd.',
    subjectId: 'mtk',
    rombel: '4A',
    curriculum: 'Kurikulum Merdeka',
    academicYear: '2026/2027',
    semester: '1',
    jpPerWeek: 5,
    status: 'active',
    startDate: '2026-07-13',
    assignedByUid: 'admin_1',
    assignedByName: 'Operator Sekolah',
  },
  {
    id: buildTeachingAssignmentId({
      academicYear: '2026/2027',
      semester: '1',
      rombel: '5A',
      subjectId: 'mtk',
      teacherUid: 'guru_c',
    }),
    teacherUid: 'guru_c',
    teacherName: 'Pak Candra, S.Pd.',
    subjectId: 'mtk',
    rombel: '5A',
    curriculum: 'Kurikulum Merdeka',
    academicYear: '2026/2027',
    semester: '1',
    jpPerWeek: 5,
    status: 'active',
    startDate: '2026-07-13',
    assignedByUid: 'admin_1',
    assignedByName: 'Operator Sekolah',
  },
  {
    id: buildTeachingAssignmentId({
      academicYear: '2026/2027',
      semester: '1',
      rombel: '4A',
      subjectId: 'ipas',
      teacherUid: 'guru_a',
    }),
    teacherUid: 'guru_a',
    teacherName: 'Ibu Ani, S.Pd.',
    subjectId: 'ipas',
    rombel: '4A',
    curriculum: 'Kurikulum Merdeka',
    academicYear: '2026/2027',
    semester: '1',
    jpPerWeek: 5,
    status: 'inactive',
    startDate: '2026-07-13',
    endDate: '2026-09-01',
    assignedByUid: 'admin_1',
    assignedByName: 'Operator Sekolah',
  },
];

test('Master subject & assignment management is strictly restricted to Admin/Operator', () => {
  assert.equal(canCreateMasterSubject(true), true);
  assert.equal(canEditMasterSubject(true), true);
  assert.equal(canDeleteMasterSubject(true), true);
  assert.equal(canManageTeachingAssignments(true), true);

  assert.equal(canCreateMasterSubject(false), false);
  assert.equal(canEditMasterSubject(false), false);
  assert.equal(canDeleteMasterSubject(false), false);
  assert.equal(canManageTeachingAssignments(false), false);
});

test('Teacher sees only their own active assignments and cannot access another teacher assignment by ID', () => {
  const guruAActive = getActiveAssignmentsForTeacher(ASSIGNMENTS, 'guru_a', {
    academicYear: '2026/2027',
    semester: '1',
  });
  assert.equal(guruAActive.length, 1);
  assert.equal(guruAActive[0].subjectId, 'mtk');
  assert.equal(guruAActive[0].rombel, '4A');

  const guruAOwn = ASSIGNMENTS[0];
  const guruCOwn = ASSIGNMENTS[1];
  const guruAInactive = ASSIGNMENTS[2];

  assert.equal(canAccessTeachingAssignment(guruAOwn, 'guru_a', false), true);
  assert.equal(canEditAssignmentLearningPlan(guruAOwn, 'guru_a', false), true);

  // Blocked from Guru C's assignment (URL tampering guard)
  assert.equal(canAccessTeachingAssignment(guruCOwn, 'guru_a', false), false);
  assert.equal(canEditAssignmentLearningPlan(guruCOwn, 'guru_a', false), false);

  // Blocked from inactive/ended assignment for editing
  assert.equal(canAccessTeachingAssignment(guruAInactive, 'guru_a', false), false);

  // Admin can inspect any assignment
  assert.equal(canAccessTeachingAssignment(guruCOwn, 'admin_1', true), true);
});

test('validateTeachingAssignmentConflict blocks overlapping teachers unless co-teaching is enabled on both', () => {
  // Duplicate same teacher same subject/rombel/period
  const dup = validateTeachingAssignmentConflict(ASSIGNMENTS, {
    id: 'new_1',
    teacherUid: 'guru_a',
    subjectId: 'mtk',
    rombel: '4A',
    academicYear: '2026/2027',
    semester: '1',
    status: 'active',
  });
  assert.equal(dup.blocking, true);

  // Different teacher same subject/rombel/period without co-teaching
  const clash = validateTeachingAssignmentConflict(ASSIGNMENTS, {
    id: 'new_2',
    teacherUid: 'guru_b',
    subjectId: 'mtk',
    rombel: '4A',
    academicYear: '2026/2027',
    semester: '1',
    status: 'active',
    allowCoTeaching: false,
  });
  assert.equal(clash.blocking, true);

  // Co-teaching allowed when both enable it
  const coList: TeachingAssignment[] = [
    { ...ASSIGNMENTS[0], allowCoTeaching: true },
  ];
  const coOk = validateTeachingAssignmentConflict(coList, {
    id: 'new_3',
    teacherUid: 'guru_b',
    subjectId: 'mtk',
    rombel: '4A',
    academicYear: '2026/2027',
    semester: '1',
    status: 'active',
    allowCoTeaching: true,
  });
  assert.equal(coOk.blocking, false);

  // Inactive assignment does not block new teacher for 4A IPAS
  const reassignedOk = validateTeachingAssignmentConflict(ASSIGNMENTS, {
    id: 'new_4',
    teacherUid: 'guru_b',
    subjectId: 'ipas',
    rombel: '4A',
    academicYear: '2026/2027',
    semester: '1',
    status: 'active',
  });
  assert.equal(reassignedOk.blocking, false);
});

test('Master subject duplicate detection & dependency checks protect academic history', () => {
  const dupCode = findDuplicateMasterSubject([MASTER_MTK, MASTER_IPAS], {
    code: 'mtk',
    name: 'Matematika Lanjutan',
  });
  assert.equal(dupCode?.id, 'mtk');

  const sameSelf = findDuplicateMasterSubject([MASTER_MTK, MASTER_IPAS], {
    id: 'mtk',
    code: 'MTK',
    name: 'Matematika',
  });
  assert.equal(sameSelf, null);

  const deps = checkMasterSubjectDependencies('mtk', {
    assignments: ASSIGNMENTS,
    grades: {
      g1: { subjectId: 'mtk' },
    },
  });
  assert.equal(deps.hasDependencies, true);
  assert.equal(deps.activeAssignmentCount, 2);
  assert.equal(deps.gradeRecordCount, 1);

  const cleanDeps = checkMasterSubjectDependencies('seni', {
    assignments: ASSIGNMENTS,
  });
  assert.equal(cleanDeps.hasDependencies, false);
});

test('Per-assignment TP & KKTP project cleanly into Gradebook/e-Rapor without duplicating master subjects', () => {
  const planA: AssignmentLearningPlan = createInitialLearningPlanForAssignment(
    ASSIGNMENTS[0],
    MASTER_MTK,
  );
  planA.learningTargets = [
    {
      id: 'tp_1',
      order: 1,
      code: 'TP.1',
      title: 'Operasi Bilangan 4A',
      description: 'Siswa mampu mengoperasikan bilangan cacah sampai 10.000',
      unitOrTopic: 'Bab 1',
      kktpItems: [
        {
          id: 'k1',
          order: 1,
          title: 'Penjumlahan bersusun',
          description: 'Menyelesaikan 5 soal penjumlahan',
          indicator: 'Minimal 4 benar',
          assessmentType: 'Formatif',
          passingThreshold: 75,
        },
        {
          id: 'k2',
          order: 2,
          title: 'Pengurangan meminjam',
          description: 'Menyelesaikan 5 soal pengurangan',
          indicator: 'Minimal 4 benar',
          assessmentType: 'Formatif',
          passingThreshold: 75,
        },
      ],
    },
  ];
  planA.history = appendLearningPlanHistory(planA.history, {
    actorUid: 'guru_a',
    actorName: 'Ibu Ani, S.Pd.',
    section: 'TP',
    summary: 'Memperbarui TP.1 dan 2 KKTP untuk kelas 4A',
  });

  // Same master subject resolved for 4A uses Guru A's TP/KKTP & name
  const resolved4A = resolveSubjectWithAssignmentContext({
    subject: MASTER_MTK,
    rombel: '4A',
    assignment: ASSIGNMENTS[0],
    learningPlan: planA,
  });
  assert.equal(resolved4A.name, 'Matematika');
  assert.equal(resolved4A.teacherName, 'Ibu Ani, S.Pd.');
  assert.equal(resolved4A.tpCount, 1);
  assert.deepEqual(resolved4A.tpLabels, ['Operasi Bilangan 4A']);
  assert.deepEqual(resolved4A.tpKktpCounts, [2]);
  assert.deepEqual(resolved4A.tpKktpLabels?.tp1, [
    'Penjumlahan bersusun',
    'Pengurangan meminjam',
  ]);

  // Same master subject resolved for 5A uses Guru C's name and master defaults (isolated from Guru A!)
  const resolved5A = resolveSubjectWithAssignmentContext({
    subject: MASTER_MTK,
    rombel: '5A',
    assignment: ASSIGNMENTS[1],
    learningPlan: null,
  });
  assert.equal(resolved5A.teacherName, 'Pak Candra, S.Pd.');
  assert.equal(resolved5A.tpCount, 2);
  assert.deepEqual(resolved5A.tpLabels, ['Bilangan Cacah', 'Pecahan']);

  const completeness = computeLearningPlanCompleteness(planA);
  assert.equal(completeness.tpCount, 1);
  assert.equal(completeness.kktpCount, 2);
  assert.equal(completeness.percent, 85);
});

test('checkTpGradeDependency detects recorded student scores before TP deletion', () => {
  const grades: Record<string, StudentSubjectGrade> = {
    '1_4A_mtk_s1': {
      id: '1_4A_mtk_s1',
      studentId: 's1',
      rombel: '4A',
      subjectId: 'mtk',
      semester: '1',
      attendance: { sakit: 0, ijin: 0, alfa: 0 },
      participation: { keaktifan: null, sikap: null },
      formative: { tp1: 88, tp2: null, tp3: null, tp4: null },
      summative: { slm1: null, slm2: null, sas: null },
    },
  };
  const depTp1 = checkTpGradeDependency({
    tpIndex: 0,
    subjectId: 'mtk',
    rombel: '4A',
    semester: '1',
    grades,
  });
  assert.equal(depTp1.hasScores, true);
  assert.equal(depTp1.affectedStudentCount, 1);

  const depTp2 = checkTpGradeDependency({
    tpIndex: 1,
    subjectId: 'mtk',
    rombel: '4A',
    semester: '1',
    grades,
  });
  assert.equal(depTp2.hasScores, false);
});

test('deriveMemberScopeFromAssignments & findAssignmentForSubjectRombel stay synchronized', () => {
  const scopeA = deriveMemberScopeFromAssignments(ASSIGNMENTS, 'guru_a', {
    academicYear: '2026/2027',
    semester: '1',
  });
  assert.deepEqual(scopeA.assignedSubjectIds, ['mtk']);
  assert.deepEqual(scopeA.assignedRombels, ['4A']);

  const matched = findAssignmentForSubjectRombel({
    assignments: ASSIGNMENTS,
    subjectId: 'mtk',
    rombel: '5A',
    academicYear: '2026/2027',
    semester: '1',
  });
  assert.equal(matched?.teacherUid, 'guru_c');
});

test('1 Bidang = 1 Mapel: blocks duplicate subjects in the same field (e.g. multiple Matematika variants) while keeping distinct fields allowed', () => {
  // Canonical field normalization collapses class/rombel/alias variants into 1 bidang
  assert.equal(getCanonicalSubjectField('Matematika').key, 'matematika');
  assert.equal(getCanonicalSubjectField('Matematika Kelas 4').key, 'matematika');
  assert.equal(getCanonicalSubjectField('Matematika (4A)').key, 'matematika');
  assert.equal(getCanonicalSubjectField('MTK 1A').key, 'matematika');
  assert.equal(getCanonicalSubjectField('Bahasa Indonesia').key, 'bahasa_indonesia');
  assert.equal(getCanonicalSubjectField('B. Indo Kelas 5').key, 'bahasa_indonesia');
  assert.equal(getCanonicalSubjectField('Pendidikan Pancasila').key, 'pendidikan_pancasila');
  assert.equal(getCanonicalSubjectField('PPKn').key, 'pendidikan_pancasila');
  assert.equal(getCanonicalSubjectField('PJOK').key, 'pjok');
  assert.equal(getCanonicalSubjectField('Penjasorkes Kelas 6').key, 'pjok');
  assert.equal(getCanonicalSubjectField('PAI').key, 'pai');
  assert.equal(
    getCanonicalSubjectField('Pendidikan Agama Islam dan Budi Pekerti').key,
    'pai',
  );

  // Distinct subjects MUST remain distinct
  assert.notEqual(
    getCanonicalSubjectField('Bahasa Indonesia').key,
    getCanonicalSubjectField('Bahasa Inggris').key,
  );
  assert.notEqual(
    getCanonicalSubjectField('Bahasa Inggris').key,
    getCanonicalSubjectField('Bahasa Jawa').key,
  );
  assert.notEqual(
    getCanonicalSubjectField('Seni Rupa').key,
    getCanonicalSubjectField('Seni Musik').key,
  );
  assert.notEqual(
    getCanonicalSubjectField('Pendidikan Agama Islam').key,
    getCanonicalSubjectField('Pendidikan Agama Kristen').key,
  );

  // Duplicate detection catches "Matematika Kelas 4" with different code "MTK4" against master "Matematika"
  const dupField = findDuplicateMasterSubject([MASTER_MTK, MASTER_IPAS], {
    code: 'MTK4',
    name: 'Matematika Kelas 4',
  });
  assert.equal(dupField?.id, 'mtk');

  const dupAlias = findDuplicateMasterSubject([MASTER_MTK, MASTER_IPAS], {
    code: 'MAT',
    name: 'Matematika (Fase B)',
  });
  assert.equal(dupAlias?.id, 'mtk');

  // Allowed: a genuinely different bidang
  const distinctSub = findDuplicateMasterSubject([MASTER_MTK, MASTER_IPAS], {
    code: 'BING',
    name: 'Bahasa Inggris',
  });
  assert.equal(distinctSub, null);

  // Group scanner detects multiple entries in the same bidang
  const groups = findDuplicateSubjectFieldGroups([
    MASTER_MTK,
    { ...MASTER_MTK, id: 'mtk_2', code: 'MTK4', name: 'Matematika Kelas 4' },
    MASTER_IPAS,
  ]);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].fieldKey, 'matematika');
  assert.equal(groups[0].subjects.length, 2);
});

test('Teacher can edit KKM override, SLM, TP, and KKTP on assigned scope, but cannot edit master subject or rombel assignments', () => {
  // Teacher cannot edit master subject catalog or teaching assignments (subject & rombel)
  assert.equal(canEditMasterSubject(false), false);
  assert.equal(canCreateMasterSubject(false), false);
  assert.equal(canManageTeachingAssignments(false), false);

  // Teacher CAN edit learning plan (KKM override, SLM, TP, KKTP) ONLY for their own active assignment
  assert.equal(canEditAssignmentLearningPlan(ASSIGNMENTS[0], 'guru_a', false), true);
  assert.equal(canEditAssignmentLearningPlan(ASSIGNMENTS[0], 'guru_c', false), false);

  const plan = createInitialLearningPlanForAssignment(ASSIGNMENTS[0], MASTER_MTK);
  plan.kkmOverride = 80;
  plan.slmCount = 3;
  const projected = resolveSubjectWithAssignmentContext({
    subject: MASTER_MTK,
    rombel: '4A',
    assignment: ASSIGNMENTS[0],
    learningPlan: plan,
  });
  assert.equal(projected.kkm, 80);
  assert.equal(projected.slmCount, 3);
  // Master subject identity remains locked to Admin's master subject
  assert.equal(projected.id, 'mtk');
  assert.equal(projected.name, 'Matematika');
});
