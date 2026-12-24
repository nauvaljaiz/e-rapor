import type {
  AssignmentLearningPlan,
  GradeLevel,
  LearningPlanHistoryEntry,
  LearningResourceItem,
  LearningTargetCriterion,
  LearningTargetItem,
  RombelId,
  Semester,
  StudentSubjectGrade,
  SubjectInfo,
  TeachingAssignment,
  TeachingSchedule,
} from '../types/rapor';
import {
  clampKktpCount,
  clampSlmCount,
  clampTpCount,
  compareRombelIds,
  getEffectiveRombelsForSubject,
  normalizeTpKktpCounts,
  normalizeTpKktpLabels,
  resolveSubjectForRombel,
  sanitizeSubjectId,
} from './grading';
import {
  findDuplicateSubjectFieldGroups,
  getCanonicalSubjectField,
} from './subjectName';

function sanitizeIdPart(raw: string, maxLen = 32): string {
  return (
    raw
      .trim()
      .replace(/[^a-zA-Z0-9_\-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, maxLen) || 'x'
  );
}

/**
 * Deterministic Firestore-safe ID for a teaching assignment.
 */
export function buildTeachingAssignmentId(params: {
  academicYear: string;
  semester: Semester;
  rombel: RombelId;
  subjectId: string;
  teacherUid: string;
}): string {
  const yr = sanitizeIdPart(params.academicYear.replace(/\//g, '-'), 12);
  const sem = params.semester === '2' ? '2' : '1';
  const rombel = sanitizeIdPart(params.rombel, 16);
  const subject = sanitizeSubjectId(params.subjectId).slice(0, 28);
  const teacher = sanitizeIdPart(params.teacherUid, 36);
  return `asg_${yr}_s${sem}_${rombel}_${subject}_${teacher}`.slice(0, 120);
}

/**
 * Strict centralized authorization helpers:
 * Only Operator / Admin may create, update master metadata, or delete master subjects.
 */
export function canCreateMasterSubject(isAdmin: boolean): boolean {
  return Boolean(isAdmin);
}

export function canEditMasterSubject(isAdmin: boolean): boolean {
  return Boolean(isAdmin);
}

export function canDeleteMasterSubject(isAdmin: boolean): boolean {
  return Boolean(isAdmin);
}

export function canManageTeachingAssignments(isAdmin: boolean): boolean {
  return Boolean(isAdmin);
}

export function isAssignmentActiveForPeriod(
  assignment: Pick<TeachingAssignment, 'status' | 'academicYear' | 'semester'>,
  academicYear?: string,
  semester?: Semester,
): boolean {
  if (assignment.status !== 'active') return false;
  if (academicYear && assignment.academicYear.trim() !== academicYear.trim()) return false;
  if (semester && assignment.semester !== semester) return false;
  return true;
}

export function getActiveAssignmentsForTeacher(
  assignments: ReadonlyArray<TeachingAssignment>,
  teacherUid: string | null | undefined,
  options?: { academicYear?: string; semester?: Semester },
): TeachingAssignment[] {
  const uid = teacherUid?.trim();
  if (!uid) return [];
  return assignments
    .filter(
      (a) =>
        a.teacherUid === uid &&
        isAssignmentActiveForPeriod(a, options?.academicYear, options?.semester),
    )
    .sort(
      (a, b) =>
        compareRombelIds(a.rombel, b.rombel) ||
        a.subjectId.localeCompare(b.subjectId),
    );
}

/**
 * Verifies whether the current actor can open or manage an assignment's learning plan
 * (TP, KKTP, Materi, ATP). Prevents URL parameter tampering across teachers.
 */
export function canAccessTeachingAssignment(
  assignment: Pick<TeachingAssignment, 'teacherUid' | 'status'> | null | undefined,
  currentUserUid: string | null | undefined,
  isAdmin: boolean,
): boolean {
  if (!assignment) return false;
  if (isAdmin) return true;
  const uid = currentUserUid?.trim();
  if (!uid) return false;
  return assignment.status === 'active' && assignment.teacherUid === uid;
}

export function canEditAssignmentLearningPlan(
  assignment: Pick<TeachingAssignment, 'teacherUid' | 'status'> | null | undefined,
  currentUserUid: string | null | undefined,
  isAdmin: boolean,
): boolean {
  return canAccessTeachingAssignment(assignment, currentUserUid, isAdmin);
}

export interface AssignmentConflictResult {
  blocking: boolean;
  reason?: string;
  conflictingAssignment?: TeachingAssignment;
}

/**
 * Validates assignment conflicts for the same (academicYear, semester, rombel, subjectId).
 * - Same teacher already actively assigned to same (subject, rombel, period): always blocked (duplicate).
 * - Different teacher already actively assigned to same (subject, rombel, period):
 *   blocked unless BOTH existing and candidate allow co-teaching (`allowCoTeaching === true`).
 */
export function validateTeachingAssignmentConflict(
  existingAssignments: ReadonlyArray<TeachingAssignment>,
  candidate: Pick<
    TeachingAssignment,
    'id' | 'teacherUid' | 'subjectId' | 'rombel' | 'academicYear' | 'semester' | 'status' | 'allowCoTeaching'
  >,
): AssignmentConflictResult {
  if (candidate.status !== 'active') {
    return { blocking: false };
  }

  for (const other of existingAssignments) {
    if (candidate.id && other.id === candidate.id) continue;
    if (other.status !== 'active') continue;
    if (
      other.academicYear.trim() !== candidate.academicYear.trim() ||
      other.semester !== candidate.semester ||
      other.rombel !== candidate.rombel ||
      other.subjectId !== candidate.subjectId
    ) {
      continue;
    }

    if (other.teacherUid === candidate.teacherUid) {
      return {
        blocking: true,
        reason: `Guru ini sudah memiliki penugasan aktif untuk kelas ${candidate.rombel} pada periode TA ${candidate.academicYear} Semester ${candidate.semester}.`,
        conflictingAssignment: other,
      };
    }

    if (!candidate.allowCoTeaching || !other.allowCoTeaching) {
      return {
        blocking: true,
        reason: `Mata pelajaran pada kelas ${candidate.rombel} (TA ${candidate.academicYear} Sem ${candidate.semester}) sudah ditugaskan kepada ${other.teacherName}. Aktifkan mode Tim Pengajar (Co-Teaching) pada kedua penugasan atau akhiri penugasan sebelumnya.`,
        conflictingAssignment: other,
      };
    }
  }

  return { blocking: false };
}

export interface SubjectDependencyReport {
  hasDependencies: boolean;
  activeAssignmentCount: number;
  totalAssignmentCount: number;
  gradeRecordCount: number;
  scheduleCount: number;
  learningPlanCount: number;
  summary: string;
}

/**
 * Checks whether a master subject is referenced by assignments, grades, schedules, or learning plans
 * before permitting hard deletion. When dependencies exist, Operator should deactivate (`isActive: false`).
 */
export function checkMasterSubjectDependencies(
  subjectId: string,
  deps: {
    assignments?: ReadonlyArray<TeachingAssignment>;
    grades?: Record<string, Pick<StudentSubjectGrade, 'subjectId'>>;
    schedules?: Record<string, Pick<TeachingSchedule, 'subjectId'>>;
    learningPlans?: Record<string, Pick<AssignmentLearningPlan, 'subjectId'>>;
  },
): SubjectDependencyReport {
  const allAssignments = (deps.assignments || []).filter((a) => a.subjectId === subjectId);
  const activeAssignmentCount = allAssignments.filter((a) => a.status === 'active').length;
  const totalAssignmentCount = allAssignments.length;
  const gradeRecordCount = Object.values(deps.grades || {}).filter(
    (g) => g.subjectId === subjectId,
  ).length;
  const scheduleCount = Object.values(deps.schedules || {}).filter(
    (s) => s.subjectId === subjectId,
  ).length;
  const learningPlanCount = Object.values(deps.learningPlans || {}).filter(
    (p) => p.subjectId === subjectId,
  ).length;

  const parts: string[] = [];
  if (totalAssignmentCount > 0) parts.push(`${totalAssignmentCount} penugasan guru`);
  if (gradeRecordCount > 0) parts.push(`${gradeRecordCount} data nilai siswa`);
  if (scheduleCount > 0) parts.push(`${scheduleCount} jadwal mengajar`);
  if (learningPlanCount > 0) parts.push(`${learningPlanCount} perangkat TP/KKTP`);

  const hasDependencies = parts.length > 0;
  return {
    hasDependencies,
    activeAssignmentCount,
    totalAssignmentCount,
    gradeRecordCount,
    scheduleCount,
    learningPlanCount,
    summary: hasDependencies
      ? `Mata pelajaran masih terhubung dengan ${parts.join(', ')}. Nonaktifkan status mapel daripada menghapus agar riwayat akademik tetap aman.`
      : 'Tidak ada dependensi aktif. Mata pelajaran aman untuk dihapus.',
  };
}

/**
 * Checks whether deleting a TP at 0-based `tpIndex` affects existing graded student records
 * for that assignment's (subjectId, rombel, semester).
 */
export function checkTpGradeDependency(params: {
  tpIndex: number;
  subjectId: string;
  rombel: RombelId;
  semester: Semester;
  grades: Record<string, StudentSubjectGrade>;
}): { hasScores: boolean; affectedStudentCount: number } {
  const tpKey = `tp${params.tpIndex + 1}` as `tp${number}`;
  let affected = 0;
  for (const rec of Object.values(params.grades)) {
    if (
      rec.subjectId !== params.subjectId ||
      rec.rombel !== params.rombel ||
      rec.semester !== params.semester
    ) {
      continue;
    }
    const tpScore = rec.formative?.[tpKey];
    const kktpArr = rec.kktpScores?.[tpKey];
    const hasTpVal = typeof tpScore === 'number' && !Number.isNaN(tpScore);
    const hasKktpVal =
      Array.isArray(kktpArr) && kktpArr.some((v) => typeof v === 'number' && !Number.isNaN(v));
    if (hasTpVal || hasKktpVal) {
      affected++;
    }
  }
  return {
    hasScores: affected > 0,
    affectedStudentCount: affected,
  };
}

/**
 * Computes member-level assignedSubjectIds & assignedRombels from active TeachingAssignments
 * so legacy Firestore rules & selectors stay synchronized with first-class assignments.
 */
export function deriveMemberScopeFromAssignments(
  assignments: ReadonlyArray<TeachingAssignment>,
  teacherUid: string,
  options?: { academicYear?: string; semester?: Semester },
): {
  assignedSubjectIds: string[];
  assignedRombels: RombelId[];
} {
  const active = getActiveAssignmentsForTeacher(assignments, teacherUid, options);
  const subjectSet = new Set<string>();
  const rombelSet = new Set<RombelId>();
  for (const a of active) {
    subjectSet.add(a.subjectId);
    rombelSet.add(a.rombel);
  }
  return {
    assignedSubjectIds: Array.from(subjectSet),
    assignedRombels: Array.from(rombelSet).sort(compareRombelIds),
  };
}

/**
 * Finds the active TeachingAssignment for a specific (subjectId, rombel, period),
 * preferring the current teacher's assignment when co-teaching is active.
 */
export function findAssignmentForSubjectRombel(params: {
  assignments: ReadonlyArray<TeachingAssignment>;
  subjectId: string;
  rombel: RombelId;
  academicYear?: string;
  semester?: Semester;
  preferredTeacherUid?: string | null;
}): TeachingAssignment | null {
  const candidates = params.assignments.filter(
    (a) =>
      a.subjectId === params.subjectId &&
      a.rombel === params.rombel &&
      isAssignmentActiveForPeriod(a, params.academicYear, params.semester),
  );
  if (candidates.length === 0) return null;
  if (params.preferredTeacherUid) {
    const mine = candidates.find((a) => a.teacherUid === params.preferredTeacherUid);
    if (mine) return mine;
  }
  return candidates[0];
}

/**
 * Builds an initial AssignmentLearningPlan seeded from the master subject's grade config
 * without modifying or duplicating the master subject itself.
 */
export function createInitialLearningPlanForAssignment(
  assignment: TeachingAssignment,
  masterSubject: SubjectInfo,
): AssignmentLearningPlan {
  const resolved = resolveSubjectForRombel(masterSubject, assignment.rombel);
  const tpCount = clampTpCount(resolved.tpCount);
  const kktpCounts = normalizeTpKktpCounts(resolved.tpKktpCounts, tpCount);
  const kktpLabels = normalizeTpKktpLabels(resolved.tpKktpLabels, tpCount, kktpCounts);
  const now = new Date().toISOString();

  const learningTargets: LearningTargetItem[] = Array.from({ length: tpCount }, (_, idx) => {
    const tpKey = `tp${idx + 1}` as `tp${number}`;
    const kCount = clampKktpCount(kktpCounts[idx]);
    const rawKLabels = kktpLabels[tpKey] || [];
    const kktpItems: LearningTargetCriterion[] = Array.from({ length: kCount }, (_, kIdx) => ({
      id: `kktp_${idx + 1}_${kIdx + 1}`,
      order: kIdx + 1,
      title: rawKLabels[kIdx]?.trim() || `Kriteria ${idx + 1}.${kIdx + 1}`,
      description: '',
      indicator: '',
      assessmentType: 'Formatif',
      passingThreshold: resolved.kkm ?? 70,
    }));

    return {
      id: `tp_${idx + 1}`,
      order: idx + 1,
      code: `TP.${idx + 1}`,
      title: resolved.tpLabels[idx]?.trim() || `Tujuan Pembelajaran ${idx + 1}`,
      description: '',
      unitOrTopic: `Unit ${idx + 1}`,
      kktpItems,
      updatedAt: now,
    };
  });

  return {
    id: assignment.id,
    assignmentId: assignment.id,
    subjectId: assignment.subjectId,
    rombel: assignment.rombel,
    teacherUid: assignment.teacherUid,
    curriculum: assignment.curriculum || masterSubject.curriculum || 'Kurikulum Merdeka',
    academicYear: assignment.academicYear,
    semester: assignment.semester,
    slmCount: clampSlmCount(resolved.slmCount),
    kkmOverride: resolved.kkm,
    learningTargets,
    learningResources: [],
    history: [],
    updatedAt: now,
  };
}

/**
 * Projects an assignment's teacher identity and learning plan (TP/KKTP/SLM) onto a master SubjectInfo
 * for use in Gradebook, Analytics, and e-Rapor without creating duplicate master subjects.
 */
export function resolveSubjectWithAssignmentContext(params: {
  subject: SubjectInfo;
  rombel: RombelId;
  assignment?: TeachingAssignment | null;
  learningPlan?: AssignmentLearningPlan | null;
}): SubjectInfo {
  const { subject, rombel, assignment, learningPlan } = params;
  const baseResolved = resolveSubjectForRombel(subject, rombel);

  const teacherName =
    assignment?.teacherName?.trim() || baseResolved.teacherName || '';

  if (!learningPlan || learningPlan.learningTargets.length === 0) {
    return {
      ...baseResolved,
      teacherName,
      ...(learningPlan?.gradingMethodConfig
        ? { gradingMethodConfig: learningPlan.gradingMethodConfig }
        : {}),
    };
  }

  const orderedTargets = [...learningPlan.learningTargets]
    .sort((a, b) => a.order - b.order)
    .slice(0, 10);
  const tpCount = clampTpCount(orderedTargets.length);
  const tpLabels = orderedTargets.map(
    (tp, idx) => tp.title.trim() || `Tujuan Pembelajaran ${idx + 1}`,
  );
  const tpKktpCounts = orderedTargets.map((tp) =>
    clampKktpCount(tp.kktpItems.length || 1),
  );
  const tpKktpLabels: Partial<Record<`tp${number}`, string[]>> = {};
  orderedTargets.forEach((tp, idx) => {
    const key = `tp${idx + 1}` as `tp${number}`;
    const orderedK = [...tp.kktpItems]
      .sort((a, b) => a.order - b.order)
      .slice(0, 8);
    tpKktpLabels[key] =
      orderedK.length > 0
        ? orderedK.map((k) => k.title.trim())
        : [''];
  });

  return {
    ...baseResolved,
    teacherName,
    kkm: learningPlan.kkmOverride ?? baseResolved.kkm,
    tpCount,
    slmCount: clampSlmCount(learningPlan.slmCount),
    tpLabels,
    tpKktpCounts,
    tpKktpLabels,
    ...(learningPlan.gradingMethodConfig
      ? { gradingMethodConfig: learningPlan.gradingMethodConfig }
      : {}),
  };
}

/**
 * Resolves a subject list for a specific `(rombel, academicYear, semester)` with any
 * active AssignmentLearningPlan (including per-subject/per-class `gradingMethodConfig`).
 */
export function resolveSubjectsForRombelWithPlans(params: {
  subjects: ReadonlyArray<SubjectInfo>;
  rombel: RombelId;
  academicYear: string;
  semester: Semester;
  assignments?: Record<string, TeachingAssignment>;
  learningPlans?: Record<string, AssignmentLearningPlan>;
  preferredTeacherUid?: string | null;
}): SubjectInfo[] {
  const {
    subjects,
    rombel,
    academicYear,
    semester,
    assignments,
    learningPlans,
    preferredTeacherUid,
  } = params;
  const allAssignments = Object.values(assignments || {});
  if (allAssignments.length === 0 && Object.keys(learningPlans || {}).length === 0) {
    return [...subjects];
  }
  return subjects.map((sub) => {
    const matchedAsg = findAssignmentForSubjectRombel({
      assignments: allAssignments,
      subjectId: sub.id,
      rombel,
      academicYear,
      semester,
      preferredTeacherUid,
    });
    if (!matchedAsg) return sub;
    const plan = learningPlans?.[matchedAsg.id] || null;
    return resolveSubjectWithAssignmentContext({
      subject: sub,
      rombel,
      assignment: matchedAsg,
      learningPlan: plan,
    });
  });
}

/**
 * Completeness indicator for "Mata Pelajaran Saya" cards.
 */
export function computeLearningPlanCompleteness(
  plan: AssignmentLearningPlan | null | undefined,
): {
  tpCount: number;
  kktpCount: number;
  resourceCount: number;
  percent: number;
  label: string;
} {
  if (!plan) {
    return {
      tpCount: 0,
      kktpCount: 0,
      resourceCount: 0,
      percent: 0,
      label: 'Belum disusun',
    };
  }
  const tpCount = plan.learningTargets.length;
  const kktpCount = plan.learningTargets.reduce(
    (sum, tp) => sum + tp.kktpItems.length,
    0,
  );
  const resourceCount = plan.learningResources.length;

  let score = 0;
  if (tpCount > 0) score += 40;
  if (plan.learningTargets.some((tp) => tp.description.trim().length > 0)) score += 15;
  if (kktpCount > 0) score += 30;
  if (resourceCount > 0) score += 15;

  const label =
    score >= 85
      ? 'Lengkap'
      : score >= 50
        ? 'Sebagian Lengkap'
        : score > 0
          ? 'Tahap Awal'
          : 'Belum disusun';

  return {
    tpCount,
    kktpCount,
    resourceCount,
    percent: score,
    label,
  };
}

/**
 * Appends an immutable change entry to a learning plan's history (capped to latest 50).
 */
export function appendLearningPlanHistory(
  existing: ReadonlyArray<LearningPlanHistoryEntry> | undefined,
  entry: Omit<LearningPlanHistoryEntry, 'id' | 'timestamp'>,
): LearningPlanHistoryEntry[] {
  const next: LearningPlanHistoryEntry = {
    ...entry,
    id: `lph_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
  };
  return [next, ...(existing || [])].slice(0, 50);
}

/**
 * Ensures unique subject code, name, AND canonical subject field (bidang) for master catalog.
 * Rule: 1 bidang hanya boleh memiliki 1 mata pelajaran (mis. tidak boleh ada lebih dari 1 Matematika).
 */
export function findDuplicateMasterSubject(
  subjects: ReadonlyArray<SubjectInfo>,
  candidate: { id?: string; code: string; name: string },
): SubjectInfo | null {
  const cleanCode = candidate.code.trim().toUpperCase();
  const cleanName = candidate.name.trim().toLowerCase();
  const candidateField = cleanName
    ? getCanonicalSubjectField(candidate.name, candidate.code)
    : null;

  for (const s of subjects) {
    if (candidate.id && s.id === candidate.id) continue;
    if (cleanCode && s.code.trim().toUpperCase() === cleanCode) return s;
    if (cleanName && s.name.trim().toLowerCase() === cleanName) return s;
    if (candidateField && candidateField.key !== 'unknown' && s.name.trim()) {
      const existingField = getCanonicalSubjectField(s.name, s.code);
      if (existingField.key === candidateField.key) return s;
    }
  }
  return null;
}

export { findDuplicateSubjectFieldGroups, getCanonicalSubjectField };

export function getMasterSubjectEffectiveGrades(
  subject: SubjectInfo,
  availableRombels: RombelId[],
): GradeLevel[] {
  const rombels = getEffectiveRombelsForSubject(subject, availableRombels);
  const set = new Set<GradeLevel>();
  for (const r of rombels) {
    const lvl = Number(r.charAt(0));
    if (lvl >= 1 && lvl <= 6) set.add(lvl as GradeLevel);
  }
  return ([1, 2, 3, 4, 5, 6] as GradeLevel[]).filter((g) => set.has(g));
}

export function sanitizeLearningResource(
  raw: Partial<LearningResourceItem>,
): LearningResourceItem {
  const validKinds: LearningResourceItem['kind'][] = [
    'ATP',
    'Materi',
    'Modul Ajar',
    'Asesmen',
  ];
  const kind = validKinds.includes(raw.kind as LearningResourceItem['kind'])
    ? (raw.kind as LearningResourceItem['kind'])
    : 'Materi';
  return {
    id: raw.id || `res_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    kind,
    title: String(raw.title || '').trim().slice(0, 120),
    description: String(raw.description || '').trim().slice(0, 500),
    unitOrTopic: String(raw.unitOrTopic || '').trim().slice(0, 80),
    urlOrRef: String(raw.urlOrRef || '').trim().slice(0, 240),
    updatedAt: raw.updatedAt || new Date().toISOString(),
  };
}
