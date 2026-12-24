import type {
  AssignmentLearningPlan,
  FormativeScores,
  GradeLevel,
  GradingConfig,
  RombelId,
  SchoolMemberRecord,
  SchoolTimetableConfig,
  Semester,
  StudentRaporNote,
  StudentSubjectGrade,
  SubjectAttendanceSession,
  SubjectGradeConfig,
  SubjectGradingMethodConfig,
  SubjectInfo,
  SummativeScores,
  TeachingAssignment,
  TeachingSchedule,
} from '../types/rapor';
import type { RaporWorkspaceState } from '../services/raporStorage';
import {
  compareRombelIds,
  getEffectiveRombelsForSubject,
  getEffectiveSchoolRombels,
  getSubjectActiveGrades,
  resolveSubjectForRombel,
} from './grading';
import { findDuplicateSubjectFieldGroups } from './subjectName';
import {
  buildTeachingAssignmentId,
  deriveMemberScopeFromAssignments,
} from './teachingAssignments';
import { createDefaultSchoolGradingMethodConfig, GRADING_METHOD_LABELS } from './gradingMethods';
import { computeTeachingAssignmentSyncOps } from './teacherSync';

export interface SubjectMergePreviewItem {
  fieldKey: string;
  fieldLabel: string;
  winnerId: string;
  winnerName: string;
  winnerCode: string;
  mergedDuplicates: Array<{
    id: string;
    name: string;
    code: string;
  }>;
  affectedGradesCount: number;
  affectedAssignmentsCount: number;
  affectedSchedulesCount: number;
  affectedSessionsCount: number;
}

export interface AssignmentSyncPreviewItem {
  teacherUid: string;
  teacherName: string;
  createdAssignments: number;
  memberSubjectsUpdated: boolean;
  memberRombelsUpdated: boolean;
  assignedSubjectIds: string[];
  assignedRombels: RombelId[];
}

export interface LegacyMigrationSummaryCounts {
  duplicateFieldGroups: number;
  subjectsRemoved: number;
  gradesRemapped: number;
  assignmentsCreated: number;
  assignmentsRemapped: number;
  learningPlansUpdated: number;
  schedulesRemapped: number;
  sessionsRemapped: number;
  timetablesRemapped: number;
  notesRemapped: number;
  membersUpdated: number;
  gradingMethodMigrated: boolean;
}

export interface LegacyMigrationPlan {
  needsMigration: boolean;
  summaryCounts: LegacyMigrationSummaryCounts;
  subjectMerges: SubjectMergePreviewItem[];
  subjectIdRemap: Record<string, string>;
  gradingMethodAction:
    | 'already_configured'
    | 'promoted_from_plan'
    | 'seeded_from_school_weights'
    | 'normalized_existing';
  gradingMethodDescription: string;
  assignmentSyncItems: AssignmentSyncPreviewItem[];
  nextState: RaporWorkspaceState;
  nextMembers: SchoolMemberRecord[];
  // Exact minimal cloud persistence diff operations
  cloudOps: {
    subjectsChanged: boolean;
    configChanged: boolean;
    gradesToUpsert: StudentSubjectGrade[];
    gradeIdsToDelete: string[];
    assignmentsToUpsert: TeachingAssignment[];
    assignmentIdsToDelete: string[];
    plansToUpsert: AssignmentLearningPlan[];
    planIdsToDelete: string[];
    schedulesToUpsert: TeachingSchedule[];
    sessionsToUpsert: SubjectAttendanceSession[];
    sessionIdsToDelete: string[];
    timetablesToUpsert: SchoolTimetableConfig[];
    notesToUpsert: StudentRaporNote[];
    membersToUpdate: SchoolMemberRecord[];
  };
}

function mergeTwoGradesNonDestructively(
  primary: StudentSubjectGrade,
  secondary: StudentSubjectGrade,
  targetSubjectId: string,
): StudentSubjectGrade {
  const targetId = `${primary.semester}_${primary.rombel}_${targetSubjectId}_${primary.studentId}`;

  const mergedFormative: FormativeScores = { ...primary.formative };
  for (const [k, val] of Object.entries(secondary.formative || {})) {
    const tpKey = k as `tp${number}`;
    if (
      (mergedFormative[tpKey] === null || mergedFormative[tpKey] === undefined) &&
      typeof val === 'number'
    ) {
      mergedFormative[tpKey] = val;
    }
  }

  const mergedKktp = primary.kktpScores
    ? { ...primary.kktpScores }
    : secondary.kktpScores
      ? { ...secondary.kktpScores }
      : undefined;
  if (primary.kktpScores && secondary.kktpScores && mergedKktp) {
    for (const [k, arr] of Object.entries(secondary.kktpScores)) {
      const tpKey = k as `tp${number}`;
      if (!mergedKktp[tpKey] && Array.isArray(arr)) {
        mergedKktp[tpKey] = [...arr];
      }
    }
  }

  const mergedSummative: SummativeScores = { ...primary.summative };
  for (const [k, val] of Object.entries(secondary.summative || {})) {
    const key = k as keyof SummativeScores;
    if (
      (mergedSummative[key] === null || mergedSummative[key] === undefined) &&
      typeof val === 'number'
    ) {
      (mergedSummative as unknown as Record<string, number | null>)[key] = val;
    }
  }

  const primaryAttSum =
    primary.attendance.sakit + primary.attendance.ijin + primary.attendance.alfa;
  const secondaryAttSum =
    secondary.attendance.sakit + secondary.attendance.ijin + secondary.attendance.alfa;

  const mergedAssessmentRecords = (() => {
    const list = [
      ...(primary.assessmentRecords || []),
      ...(secondary.assessmentRecords || []),
    ];
    if (list.length === 0) return undefined;
    const seen = new Set<string>();
    const out = [];
    for (const r of list) {
      if (seen.has(r.id)) continue;
      seen.add(r.id);
      out.push(r);
    }
    return out;
  })();

  return {
    ...primary,
    id: targetId,
    subjectId: targetSubjectId,
    attendance: secondaryAttSum > primaryAttSum ? { ...secondary.attendance } : { ...primary.attendance },
    participation: {
      keaktifan: primary.participation?.keaktifan ?? secondary.participation?.keaktifan ?? null,
      sikap: primary.participation?.sikap ?? secondary.participation?.sikap ?? null,
    },
    formative: mergedFormative,
    ...(mergedKktp ? { kktpScores: mergedKktp } : {}),
    summative: mergedSummative,
    customDescription:
      primary.customDescription?.trim() || secondary.customDescription?.trim() || '',
    ...(mergedAssessmentRecords ? { assessmentRecords: mergedAssessmentRecords } : {}),
  };
}

function mergeTwoSubjects(
  winner: SubjectInfo,
  losers: SubjectInfo[],
  schoolRombels: RombelId[],
): SubjectInfo {
  const rombelSet = new Set<RombelId>(getEffectiveRombelsForSubject(winner, schoolRombels));
  const winnerGrades = new Set<GradeLevel>(getSubjectActiveGrades(winner));
  const mergedGradeConfigs: Partial<Record<GradeLevel, SubjectGradeConfig>> = {
    ...(winner.gradeConfigs || {}),
  };

  const prevRefCodes = new Set<string>(winner.previousReferenceCodes || []);
  let cpReference = winner.cpReference;
  let description = winner.description;
  let officialReferenceCode = winner.officialReferenceCode;

  for (const loser of losers) {
    for (const r of getEffectiveRombelsForSubject(loser, schoolRombels)) {
      rombelSet.add(r);
    }
    for (const lvl of getSubjectActiveGrades(loser)) {
      if (!winnerGrades.has(lvl) && !mergedGradeConfigs[lvl]) {
        const resolvedLoser = resolveSubjectForRombel(loser, lvl);
        mergedGradeConfigs[lvl] = {
          tpCount: resolvedLoser.tpCount,
          slmCount: resolvedLoser.slmCount,
          tpLabels: [...resolvedLoser.tpLabels],
          ...(resolvedLoser.tpKktpCounts ? { tpKktpCounts: [...resolvedLoser.tpKktpCounts] } : {}),
          ...(resolvedLoser.tpKktpLabels ? { tpKktpLabels: { ...resolvedLoser.tpKktpLabels } } : {}),
          teacherName: loser.gradeConfigs?.[lvl]?.teacherName || loser.teacherName || '',
        };
      }
    }
    if (loser.referenceCode && loser.referenceCode !== winner.referenceCode) {
      prevRefCodes.add(loser.referenceCode);
    }
    for (const c of loser.previousReferenceCodes || []) {
      if (c && c !== winner.referenceCode) prevRefCodes.add(c);
    }
    if (!cpReference?.trim() && loser.cpReference?.trim()) {
      cpReference = loser.cpReference.trim();
    }
    if (!description?.trim() && loser.description?.trim()) {
      description = loser.description.trim();
    }
    if (!officialReferenceCode?.trim() && loser.officialReferenceCode?.trim()) {
      officialReferenceCode = loser.officialReferenceCode.trim();
    }
  }

  const sortedRombels = Array.from(rombelSet).sort(compareRombelIds);
  const { gradingMethodConfig: _stripSubjectMethod, ...winnerRest } = winner;
  void _stripSubjectMethod;

  return {
    ...winnerRest,
    rombels: sortedRombels,
    ...(Object.keys(mergedGradeConfigs).length > 0 ? { gradeConfigs: mergedGradeConfigs } : {}),
    ...(prevRefCodes.size > 0 ? { previousReferenceCodes: Array.from(prevRefCodes).slice(0, 20) } : {}),
    ...(cpReference ? { cpReference } : {}),
    ...(description ? { description } : {}),
    ...(officialReferenceCode ? { officialReferenceCode } : {}),
  };
}

function normalizeTeacherNameForMatch(raw: string): string {
  return raw
    .toLowerCase()
    .replace(
      /\b(s\.?\s*pd\.?\s*i?\.?|m\.?\s*pd\.?|s\.?\s*ag\.?|s\.?\s*kom\.?|s\.?\s*si\.?|s\.?\s*e\.?|s\.?\s*h\.?|gr\.?|drs\.?|dra\.?|dr\.?|prof\.?|h\.?|hj\.?|ust\.?|ustadz|ustadzah|ibu|bapak|pak|bu)\b/gi,
      ' ',
    )
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

interface DiscoveredRombelTeacher {
  teacherUid: string;
  teacherName: string;
  /** Higher priority wins when multiple sources disagree on the same (subjectId, rombel). */
  priority: number;
  source:
    | 'schedule'
    | 'timetable'
    | 'attendance'
    | 'original_subject'
    | 'member_explicit'
    | 'grade_config';
}

function resolveMemberByHint(
  members: ReadonlyArray<SchoolMemberRecord>,
  hint: { uid?: string; name?: string },
): SchoolMemberRecord | null {
  if (hint.uid) {
    const exact = members.find((m) => m.uid === hint.uid);
    if (exact) return exact;
  }
  const cleanName = normalizeTeacherNameForMatch(hint.name || '');
  if (!cleanName || cleanName.length < 2) return null;

  // Exact normalized displayName match first
  const exactName = members.find(
    (m) => normalizeTeacherNameForMatch(m.displayName || '') === cleanName,
  );
  if (exactName) return exactName;

  // Token-subset match when unambiguous (e.g., "Ahmad Fauzi" matches "Ust. Ahmad Fauzi, S.Pd.I.")
  const candidates = members.filter((m) => {
    const mNorm = normalizeTeacherNameForMatch(m.displayName || '');
    return Boolean(mNorm && (mNorm.includes(cleanName) || cleanName.includes(mNorm)));
  });
  return candidates.length === 1 ? candidates[0] : null;
}

function normalizeSchoolGradingMethod(
  cfg: SubjectGradingMethodConfig,
  academicYear: string,
  semester: Semester,
  actorUid: string,
  actorName: string,
  summary: string,
): SubjectGradingMethodConfig {
  const nowIso = new Date().toISOString();
  const nextVersion = Math.max(1, cfg.version || 1);
  return {
    ...cfg,
    id: 'school_global_grading_method',
    rombel: 'ALL',
    subjectId: 'ALL',
    teacherUid: 'school_admin',
    academicYear: cfg.academicYear || academicYear,
    semester: cfg.semester || semester,
    version: nextVersion,
    updatedAt: nowIso,
    updatedBy: actorUid,
    updatedByName: actorName,
    changeHistory: [
      {
        version: nextVersion,
        timestamp: nowIso,
        actorUid,
        actorName,
        nextMethod: cfg.method,
        summary,
      },
      ...(cfg.changeHistory || []),
    ].slice(0, 30),
  };
}

/**
 * Pure, deterministic, idempotent analyzer & transformer that migrates legacy workspace data
 * to comply with all current school rules:
 * 1) 1 Bidang = 1 Master Mata Pelajaran (merges duplicate subjects & remaps all grades, assignments,
 *    learningPlans, schedules, attendance sessions, timetables, notes, and member scopes cleanly).
 * 2) Single Admin-only School-Wide Grading Method on `config.gradingMethodConfig` (promotes or seeds
 *    from school weights and strips obsolete per-subject overrides).
 * 3) Synchronizes teacher `TeachingAssignment`s & `SchoolMemberRecord` scopes (`assignedSubjectIds`,
 *    `assignedRombels`) and pins every `AssignmentLearningPlan` to its parent Admin assignment.
 */
export function analyzeLegacyWorkspaceMigration(params: {
  workspace: RaporWorkspaceState;
  schoolMembers: ReadonlyArray<SchoolMemberRecord>;
  selectedSemester: Semester;
  actorUid?: string;
  actorName?: string;
}): LegacyMigrationPlan {
  const {
    workspace,
    schoolMembers,
    selectedSemester,
    actorUid = 'admin',
    actorName = 'Admin Sekolah',
  } = params;

  const schoolRombels = getEffectiveSchoolRombels(workspace.students, workspace.school);
  const academicYear = workspace.school.academicYear || '2025/2026';

  // Count usage per subjectId to pick the strongest canonical winner deterministically
  const gradeCountBySubject = new Map<string, number>();
  for (const g of Object.values(workspace.grades || {})) {
    gradeCountBySubject.set(g.subjectId, (gradeCountBySubject.get(g.subjectId) || 0) + 1);
  }
  const activeAsgCountBySubject = new Map<string, number>();
  for (const a of Object.values(workspace.teachingAssignments || {})) {
    if (a.status === 'active') {
      activeAsgCountBySubject.set(a.subjectId, (activeAsgCountBySubject.get(a.subjectId) || 0) + 1);
    }
  }

  // ------------------------------------------------------------------
  // 1. SUBJECT DEDUPLICATION (1 Bidang = 1 Mata Pelajaran)
  // ------------------------------------------------------------------
  const duplicateGroups = findDuplicateSubjectFieldGroups(workspace.subjects);
  const subjectIdRemap = new Map<string, string>();
  const mergedWinnerById = new Map<string, SubjectInfo>();
  const removedSubjectIds = new Set<string>();
  const subjectMerges: SubjectMergePreviewItem[] = [];

  for (const group of duplicateGroups) {
    // Only consider subjects not already handled by another group
    const candidates = group.subjects.filter((s) => !removedSubjectIds.has(s.id));
    if (candidates.length <= 1) continue;

    const ranked = [...candidates].sort((a, b) => {
      const gDiff = (gradeCountBySubject.get(b.id) || 0) - (gradeCountBySubject.get(a.id) || 0);
      if (gDiff !== 0) return gDiff;
      const aDiff =
        (activeAsgCountBySubject.get(b.id) || 0) - (activeAsgCountBySubject.get(a.id) || 0);
      if (aDiff !== 0) return aDiff;
      const actDiff = (b.isActive !== false ? 1 : 0) - (a.isActive !== false ? 1 : 0);
      if (actDiff !== 0) return actDiff;
      // Prefer cleaner name closest to canonical field label (shorter, no class suffix)
      const aExact = a.name.trim().toLowerCase() === group.fieldLabel.toLowerCase() ? 1 : 0;
      const bExact = b.name.trim().toLowerCase() === group.fieldLabel.toLowerCase() ? 1 : 0;
      if (bExact !== aExact) return bExact - aExact;
      if (a.name.length !== b.name.length) return a.name.length - b.name.length;
      return workspace.subjects.indexOf(a) - workspace.subjects.indexOf(b);
    });

    const winner = ranked[0];
    const losers = ranked.slice(1);
    const mergedWinner = mergeTwoSubjects(winner, losers, schoolRombels);
    mergedWinnerById.set(winner.id, mergedWinner);

    for (const loser of losers) {
      subjectIdRemap.set(loser.id, winner.id);
      removedSubjectIds.add(loser.id);
    }

    subjectMerges.push({
      fieldKey: group.fieldKey,
      fieldLabel: group.fieldLabel,
      winnerId: winner.id,
      winnerName: mergedWinner.name,
      winnerCode: mergedWinner.code,
      mergedDuplicates: losers.map((l) => ({ id: l.id, name: l.name, code: l.code })),
      affectedGradesCount: 0,
      affectedAssignmentsCount: 0,
      affectedSchedulesCount: 0,
      affectedSessionsCount: 0,
    });
  }

  let subjectsChanged = removedSubjectIds.size > 0;
  const nextSubjects: SubjectInfo[] = [];
  for (const sub of workspace.subjects) {
    if (removedSubjectIds.has(sub.id)) continue;
    const base = mergedWinnerById.get(sub.id) || sub;
    if (base.gradingMethodConfig) {
      const { gradingMethodConfig: _strip, ...clean } = base;
      void _strip;
      nextSubjects.push(clean);
      subjectsChanged = true;
    } else {
      nextSubjects.push(base);
    }
  }
  const validSubjectIdSet = new Set(nextSubjects.map((s) => s.id));
  const mergePreviewByWinnerId = new Map(subjectMerges.map((m) => [m.winnerId, m]));

  // ------------------------------------------------------------------
  // 2. REMAP GRADES (preserve 100% of historical scores!)
  // ------------------------------------------------------------------
  const nextGrades: Record<string, StudentSubjectGrade> = {};
  const gradesToUpsertMap = new Map<string, StudentSubjectGrade>();
  const gradeIdsToDeleteSet = new Set<string>();
  let gradesRemapped = 0;

  // Insert untouched primary grades first so duplicate merges never overwrite primary scores
  for (const [docKey, grade] of Object.entries(workspace.grades || {})) {
    if (!subjectIdRemap.has(grade.subjectId)) {
      nextGrades[docKey] = grade;
    }
  }

  for (const [oldDocKey, grade] of Object.entries(workspace.grades || {})) {
    const mappedSubjectId = subjectIdRemap.get(grade.subjectId);
    if (!mappedSubjectId) continue;

    gradesRemapped++;
    const preview = mergePreviewByWinnerId.get(mappedSubjectId);
    if (preview) preview.affectedGradesCount++;

    const newDocKey = `${grade.semester}_${grade.rombel}_${mappedSubjectId}_${grade.studentId}`;
    const existingPrimary = nextGrades[newDocKey];
    const mergedGrade: StudentSubjectGrade = existingPrimary
      ? mergeTwoGradesNonDestructively(existingPrimary, grade, mappedSubjectId)
      : {
          ...grade,
          id: newDocKey,
          subjectId: mappedSubjectId,
        };

    nextGrades[newDocKey] = mergedGrade;
    gradesToUpsertMap.set(newDocKey, mergedGrade);
    if (oldDocKey !== newDocKey) {
      gradeIdsToDeleteSet.add(oldDocKey);
    }
  }

  // ------------------------------------------------------------------
  // 3. REMAP TEACHING ASSIGNMENTS
  // ------------------------------------------------------------------
  const nextAssignments: Record<string, TeachingAssignment> = {};
  const assignmentsToUpsertMap = new Map<string, TeachingAssignment>();
  const assignmentIdsToDeleteSet = new Set<string>();
  const assignmentIdRemap = new Map<string, string>();
  let assignmentsRemapped = 0;

  // Insert untouched assignments first
  for (const [id, asg] of Object.entries(workspace.teachingAssignments || {})) {
    if (!subjectIdRemap.has(asg.subjectId)) {
      nextAssignments[id] = asg;
    }
  }

  for (const [oldId, asg] of Object.entries(workspace.teachingAssignments || {})) {
    const mappedSubjectId = subjectIdRemap.get(asg.subjectId);
    if (!mappedSubjectId) continue;

    assignmentsRemapped++;
    const preview = mergePreviewByWinnerId.get(mappedSubjectId);
    if (preview) preview.affectedAssignmentsCount++;

    const newId = buildTeachingAssignmentId({
      academicYear: asg.academicYear,
      semester: asg.semester,
      rombel: asg.rombel,
      subjectId: mappedSubjectId,
      teacherUid: asg.teacherUid,
    });

    const existingTarget = nextAssignments[newId];
    const mergedAsg: TeachingAssignment = existingTarget
      ? {
          ...existingTarget,
          status:
            existingTarget.status === 'active' || asg.status === 'active'
              ? 'active'
              : existingTarget.status,
          jpPerWeek: existingTarget.jpPerWeek ?? asg.jpPerWeek,
          notes: existingTarget.notes?.trim() || asg.notes?.trim() || undefined,
          updatedAt: new Date().toISOString(),
        }
      : {
          ...asg,
          id: newId,
          subjectId: mappedSubjectId,
          updatedAt: new Date().toISOString(),
        };

    nextAssignments[newId] = mergedAsg;
    assignmentsToUpsertMap.set(newId, mergedAsg);
    assignmentIdRemap.set(oldId, newId);
    if (oldId !== newId) {
      assignmentIdsToDeleteSet.add(oldId);
    }
  }

  // ------------------------------------------------------------------
  // 4. MIGRATE GRADING METHOD TO ADMIN-ONLY SCHOOL-WIDE CONFIG
  // ------------------------------------------------------------------
  let nextConfig: GradingConfig = { ...workspace.config };
  let configChanged = false;
  let gradingMethodAction: LegacyMigrationPlan['gradingMethodAction'] = 'already_configured';
  let gradingMethodDescription =
    'Kebijakan Metode Pengolahan Nilai terpusat sekolah sudah aktif dan valid.';

  const existingSchoolMethod = workspace.config.gradingMethodConfig;
  if (!existingSchoolMethod) {
    // Check if any legacy learningPlan or subject carried a gradingMethodConfig we can promote
    const legacyMethodCandidates: SubjectGradingMethodConfig[] = [];
    for (const plan of Object.values(workspace.learningPlans || {})) {
      if (plan.gradingMethodConfig) legacyMethodCandidates.push(plan.gradingMethodConfig);
    }
    for (const sub of workspace.subjects) {
      if (sub.gradingMethodConfig) legacyMethodCandidates.push(sub.gradingMethodConfig);
    }
    legacyMethodCandidates.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));

    if (legacyMethodCandidates.length > 0) {
      const promoted = normalizeSchoolGradingMethod(
        legacyMethodCandidates[0],
        academicYear,
        selectedSemester,
        actorUid,
        actorName,
        `Migrasi kebijakan terpusat sekolah dari konfigurasi mapel sebelumnya (${GRADING_METHOD_LABELS[legacyMethodCandidates[0].method]})`,
      );
      nextConfig = { ...nextConfig, gradingMethodConfig: promoted };
      configChanged = true;
      gradingMethodAction = 'promoted_from_plan';
      gradingMethodDescription = `Mempromosikan metode "${GRADING_METHOD_LABELS[promoted.method]}" dari konfigurasi lama menjadi kebijakan terpusat sekolah (hanya Admin).`;
    } else {
      const seeded = createDefaultSchoolGradingMethodConfig({
        academicYear,
        semester: selectedSemester,
        schoolConfig: workspace.config,
        actorUid,
        actorName,
      });
      nextConfig = { ...nextConfig, gradingMethodConfig: seeded };
      configChanged = true;
      gradingMethodAction = 'seeded_from_school_weights';
      gradingMethodDescription = `Menetapkan kebijakan terpusat sekolah awal "${GRADING_METHOD_LABELS[seeded.method]}" mengikuti bobot & KKM sekolah saat ini (nilai rapor eksisting tidak berubah).`;
    }
  } else if (
    existingSchoolMethod.id !== 'school_global_grading_method' ||
    existingSchoolMethod.subjectId !== 'ALL' ||
    existingSchoolMethod.rombel !== 'ALL'
  ) {
    const normalized = normalizeSchoolGradingMethod(
      existingSchoolMethod,
      academicYear,
      selectedSemester,
      actorUid,
      actorName,
      'Normalisasi identitas kebijakan pengolahan nilai terpusat sekolah',
    );
    nextConfig = { ...nextConfig, gradingMethodConfig: normalized };
    configChanged = true;
    gradingMethodAction = 'normalized_existing';
    gradingMethodDescription = `Menormalisasi kebijakan metode "${GRADING_METHOD_LABELS[normalized.method]}" menjadi standar terpusat sekolah.`;
  }

  // ------------------------------------------------------------------
  // 5. REMAP & NORMALIZE LEARNING PLANS (pin to parent assignment & strip per-subject gradingMethodConfig)
  // ------------------------------------------------------------------
  const nextLearningPlans: Record<string, AssignmentLearningPlan> = {};
  const plansToUpsertMap = new Map<string, AssignmentLearningPlan>();
  const planIdsToDeleteSet = new Set<string>();
  let learningPlansUpdated = 0;

  for (const [oldPlanId, plan] of Object.entries(workspace.learningPlans || {})) {
    const targetAsgId = assignmentIdRemap.get(oldPlanId) || assignmentIdRemap.get(plan.assignmentId) || oldPlanId;
    const parentAsg = nextAssignments[targetAsgId];
    const mappedSubjectId =
      parentAsg?.subjectId || subjectIdRemap.get(plan.subjectId) || plan.subjectId;
    const mappedRombel = parentAsg?.rombel || plan.rombel;
    const mappedTeacherUid = parentAsg?.teacherUid || plan.teacherUid;
    const mappedYear = parentAsg?.academicYear || plan.academicYear;
    const mappedSem = parentAsg?.semester || plan.semester;

    const changed =
      oldPlanId !== targetAsgId ||
      plan.assignmentId !== targetAsgId ||
      plan.subjectId !== mappedSubjectId ||
      plan.rombel !== mappedRombel ||
      plan.teacherUid !== mappedTeacherUid ||
      plan.academicYear !== mappedYear ||
      plan.semester !== mappedSem ||
      Boolean(plan.gradingMethodConfig);

    const { gradingMethodConfig: _stripPlanMethod, ...planRest } = plan;
    void _stripPlanMethod;

    const cleanedPlan: AssignmentLearningPlan = {
      ...planRest,
      assignmentId: targetAsgId,
      subjectId: mappedSubjectId,
      rombel: mappedRombel,
      teacherUid: mappedTeacherUid,
      academicYear: mappedYear,
      semester: mappedSem,
      ...(changed ? { updatedAt: new Date().toISOString() } : {}),
    };

    const existing = nextLearningPlans[targetAsgId];
    if (existing) {
      // Merge targets/resources only if existing has fewer targets
      const mergedPlan: AssignmentLearningPlan =
        cleanedPlan.learningTargets.length > existing.learningTargets.length
          ? {
              ...cleanedPlan,
              learningResources: [
                ...cleanedPlan.learningResources,
                ...existing.learningResources.filter(
                  (r) => !cleanedPlan.learningResources.some((x) => x.id === r.id),
                ),
              ],
            }
          : existing;
      nextLearningPlans[targetAsgId] = mergedPlan;
      plansToUpsertMap.set(targetAsgId, mergedPlan);
      learningPlansUpdated++;
    } else {
      nextLearningPlans[targetAsgId] = cleanedPlan;
      if (changed) {
        plansToUpsertMap.set(targetAsgId, cleanedPlan);
        learningPlansUpdated++;
      }
    }

    if (oldPlanId !== targetAsgId) {
      planIdsToDeleteSet.add(oldPlanId);
    }
  }

  // ------------------------------------------------------------------
  // 6. REMAP SCHEDULES, SUBJECT ATTENDANCE SESSIONS, TIMETABLES & NOTES
  // ------------------------------------------------------------------
  const nextSchedules: Record<string, TeachingSchedule> = {};
  const schedulesToUpsert: TeachingSchedule[] = [];
  let schedulesRemapped = 0;

  for (const [id, sch] of Object.entries(workspace.schedules || {})) {
    const mappedSubjectId = subjectIdRemap.get(sch.subjectId);
    if (mappedSubjectId) {
      const updated: TeachingSchedule = { ...sch, subjectId: mappedSubjectId };
      nextSchedules[id] = updated;
      schedulesToUpsert.push(updated);
      schedulesRemapped++;
      const preview = mergePreviewByWinnerId.get(mappedSubjectId);
      if (preview) preview.affectedSchedulesCount++;
    } else {
      nextSchedules[id] = sch;
    }
  }

  const nextSessions: Record<string, SubjectAttendanceSession> = {};
  const sessionsToUpsert: SubjectAttendanceSession[] = [];
  const sessionIdsToDelete: string[] = [];
  let sessionsRemapped = 0;

  for (const [oldId, sess] of Object.entries(workspace.subjectAttendanceSessions || {})) {
    const mappedSubjectId = subjectIdRemap.get(sess.subjectId);
    if (mappedSubjectId) {
      const newId = `${sess.semester}_${sess.rombel}_${mappedSubjectId}_${sess.scheduleId}_${sess.date}`;
      const updated: SubjectAttendanceSession = {
        ...sess,
        id: newId,
        subjectId: mappedSubjectId,
      };
      nextSessions[newId] = updated;
      sessionsToUpsert.push(updated);
      if (oldId !== newId) sessionIdsToDelete.push(oldId);
      sessionsRemapped++;
      const preview = mergePreviewByWinnerId.get(mappedSubjectId);
      if (preview) preview.affectedSessionsCount++;
    } else {
      nextSessions[oldId] = sess;
    }
  }

  const nextTimetables: Record<string, SchoolTimetableConfig> = {};
  const timetablesToUpsert: SchoolTimetableConfig[] = [];
  let timetablesRemapped = 0;

  for (const [ttId, tt] of Object.entries(workspace.timetables || {})) {
    let ttChanged = false;
    const nextCells = { ...tt.cells };
    for (const [cellKey, cell] of Object.entries(tt.cells || {})) {
      const mappedSub = cell.subjectId ? subjectIdRemap.get(cell.subjectId) : undefined;
      const mappedAsg = cell.assignmentId ? assignmentIdRemap.get(cell.assignmentId) : undefined;
      if (mappedSub || mappedAsg) {
        nextCells[cellKey] = {
          ...cell,
          ...(mappedSub ? { subjectId: mappedSub } : {}),
          ...(mappedAsg ? { assignmentId: mappedAsg } : {}),
        };
        ttChanged = true;
      }
    }

    const nextLoads = (tt.teacherLoads || []).map((load) => {
      if (load.subjectId && subjectIdRemap.has(load.subjectId)) {
        ttChanged = true;
        return { ...load, subjectId: subjectIdRemap.get(load.subjectId)! };
      }
      return load;
    });

    const nextTargetJp: Record<string, Record<string, number>> = {};
    for (const [scopeKey, subjectMap] of Object.entries(tt.curriculumTargetJp || {})) {
      const mappedInner: Record<string, number> = {};
      for (const [subKey, jpVal] of Object.entries(subjectMap || {})) {
        const mappedSub = subjectIdRemap.get(subKey);
        if (mappedSub) {
          ttChanged = true;
          mappedInner[mappedSub] = Math.max(mappedInner[mappedSub] || 0, jpVal);
        } else {
          mappedInner[subKey] = Math.max(mappedInner[subKey] || 0, jpVal);
        }
      }
      nextTargetJp[scopeKey] = mappedInner;
    }

    const nextCodeMap = tt.subjectCodeMap ? { ...tt.subjectCodeMap } : undefined;
    if (nextCodeMap) {
      for (const oldSubId of subjectIdRemap.keys()) {
        if (oldSubId in nextCodeMap) {
          delete nextCodeMap[oldSubId];
          ttChanged = true;
        }
      }
    }

    if (ttChanged) {
      const updatedTt: SchoolTimetableConfig = {
        ...tt,
        cells: nextCells,
        teacherLoads: nextLoads,
        curriculumTargetJp: nextTargetJp,
        ...(nextCodeMap ? { subjectCodeMap: nextCodeMap } : {}),
      };
      nextTimetables[ttId] = updatedTt;
      timetablesToUpsert.push(updatedTt);
      timetablesRemapped++;
    } else {
      nextTimetables[ttId] = tt;
    }
  }

  const nextNotes: Record<string, StudentRaporNote> = {};
  const notesToUpsert: StudentRaporNote[] = [];
  let notesRemapped = 0;

  for (const [noteId, note] of Object.entries(workspace.notes || {})) {
    if (!note.publishedMethodSnapshots) {
      nextNotes[noteId] = note;
      continue;
    }
    let noteChanged = false;
    const nextSnaps = { ...note.publishedMethodSnapshots };
    for (const [oldSubId, newSubId] of subjectIdRemap.entries()) {
      if (oldSubId in nextSnaps) {
        if (!(newSubId in nextSnaps)) {
          nextSnaps[newSubId] = nextSnaps[oldSubId];
        }
        delete nextSnaps[oldSubId];
        noteChanged = true;
      }
    }
    if (noteChanged) {
      const updatedNote: StudentRaporNote = { ...note, publishedMethodSnapshots: nextSnaps };
      nextNotes[noteId] = updatedNote;
      notesToUpsert.push(updatedNote);
      notesRemapped++;
    } else {
      nextNotes[noteId] = note;
    }
  }

  // ------------------------------------------------------------------
  // 7. PER-ROMBEL MULTI-TEACHER ATTRIBUTION & ASSIGNMENT SYNC
  //    Preserves different teachers across rombels & grades for the same master subject
  //    (e.g., Bahasa Arab taught by different teachers per rombel/tingkat).
  // ------------------------------------------------------------------
  const nextMembers: SchoolMemberRecord[] = [];
  const membersToUpdate: SchoolMemberRecord[] = [];
  const assignmentSyncItems: AssignmentSyncPreviewItem[] = [];
  let assignmentsCreated = 0;

  const teacherMembersOnly = schoolMembers.filter((m) => m.role === 'teacher');
  const allMembersPool = schoolMembers;
  const discoveredBySubRombel = new Map<string, DiscoveredRombelTeacher>();

  const registerDiscovered = (
    rawSubjectId: string,
    rombel: RombelId,
    candidate: DiscoveredRombelTeacher,
  ) => {
    const targetSubId = subjectIdRemap.get(rawSubjectId) || rawSubjectId;
    if (!validSubjectIdSet.has(targetSubId) || !rombel || !candidate.teacherUid) return;
    const key = `${targetSubId}::${rombel}`;
    const prev = discoveredBySubRombel.get(key);
    if (!prev || candidate.priority > prev.priority) {
      discoveredBySubRombel.set(key, candidate);
    }
  };

  // 7.1) Evidence from active schedules (highest specificity per rombel!)
  for (const sch of Object.values(nextSchedules)) {
    if (!sch.isActive) continue;
    if (sch.semester !== selectedSemester) continue;
    if (sch.academicYear && sch.academicYear.trim() !== academicYear.trim()) continue;
    const matched = resolveMemberByHint(allMembersPool, {
      uid: sch.teacherUid,
      name: sch.teacherName,
    });
    const uid = matched?.uid || sch.teacherUid;
    const name = matched?.displayName || sch.teacherName || uid;
    if (uid) {
      registerDiscovered(sch.subjectId, sch.rombel, {
        teacherUid: uid,
        teacherName: name,
        priority: 60,
        source: 'schedule',
      });
    }
  }

  // 7.2) Evidence from timetables (cells & teacherLoads)
  for (const tt of Object.values(nextTimetables)) {
    if (tt.semester !== selectedSemester) continue;
    if (tt.academicYear && tt.academicYear.trim() !== academicYear.trim()) continue;
    for (const [cellKey, cell] of Object.entries(tt.cells || {})) {
      if (cell.kind !== 'lesson' || !cell.subjectId) continue;
      // cellKey format: `${day}_${periodNo}_${rombel}`
      const parts = cellKey.split('_');
      const rombel = parts[parts.length - 1] as RombelId;
      if (!rombel) continue;
      const matched = resolveMemberByHint(allMembersPool, {
        uid: cell.teacherUid,
        name: cell.teacherName,
      });
      const uid = matched?.uid || cell.teacherUid || '';
      const name = matched?.displayName || cell.teacherName || uid;
      if (uid) {
        registerDiscovered(cell.subjectId, rombel, {
          teacherUid: uid,
          teacherName: name,
          priority: 55,
          source: 'timetable',
        });
      }
    }
    for (const load of tt.teacherLoads || []) {
      if (!load.subjectId) continue;
      const matched = resolveMemberByHint(allMembersPool, {
        uid: load.teacherUid,
        name: load.teacherName,
      });
      const uid = matched?.uid || load.teacherUid;
      const name = matched?.displayName || load.teacherName || uid;
      if (!uid) continue;
      for (const [rmb, hrs] of Object.entries(load.hoursByRombel || {})) {
        if (typeof hrs === 'number' && hrs > 0) {
          registerDiscovered(load.subjectId, rmb as RombelId, {
            teacherUid: uid,
            teacherName: name,
            priority: 50,
            source: 'timetable',
          });
        }
      }
    }
  }

  // 7.3) Evidence from subject attendance sessions
  for (const sess of Object.values(nextSessions)) {
    if (sess.semester !== selectedSemester) continue;
    const matched = resolveMemberByHint(allMembersPool, {
      uid: sess.teacherUid,
      name: sess.teacherName,
    });
    const uid = matched?.uid || sess.teacherUid;
    const name = matched?.displayName || sess.teacherName || uid;
    if (uid) {
      registerDiscovered(sess.subjectId, sess.rombel, {
        teacherUid: uid,
        teacherName: name,
        priority: 45,
        source: 'attendance',
      });
    }
  }

  // 7.4) Evidence from EACH original subject BEFORE duplicate merging (preserves per-rombel teachers of merged duplicates!)
  for (const origSub of workspace.subjects) {
    const targetSubId = subjectIdRemap.get(origSub.id) || origSub.id;
    const origRombels = getEffectiveRombelsForSubject(origSub, schoolRombels);
    const authorTeacher = origSub.authorId
      ? teacherMembersOnly.find((m) => m.uid === origSub.authorId)
      : null;

    for (const r of origRombels) {
      const lvl = Number(r.charAt(0)) as GradeLevel;
      const gradeTeacherName = origSub.gradeConfigs?.[lvl]?.teacherName?.trim() || '';
      const subTeacherName = origSub.teacherName?.trim() || '';
      const hintName = gradeTeacherName || subTeacherName;

      const matchedByName = hintName
        ? resolveMemberByHint(allMembersPool, { name: hintName })
        : null;
      const resolvedMember = matchedByName || authorTeacher;

      if (resolvedMember) {
        registerDiscovered(targetSubId, r, {
          teacherUid: resolvedMember.uid,
          teacherName: resolvedMember.displayName || hintName || resolvedMember.uid,
          // Higher priority if came from a distinct duplicate subject or explicit per-grade teacher
          priority: subjectIdRemap.has(origSub.id) || gradeTeacherName ? 40 : 25,
          source: gradeTeacherName ? 'grade_config' : 'original_subject',
        });
      }
    }
  }

  // 7.5) Evidence from schoolMembers who have EXPLICIT non-empty assignedRombels
  //      (Never let empty assignedRombels blanket-claim all rombels!)
  for (const member of teacherMembersOnly) {
    const explicitRombels = Array.from(new Set(member.assignedRombels || [])).sort(compareRombelIds);
    if (explicitRombels.length === 0) continue;
    const remappedSubIds = Array.from(
      new Set(
        (member.assignedSubjectIds || [])
          .map((sid) => subjectIdRemap.get(sid) || sid)
          .filter((sid) => validSubjectIdSet.has(sid)),
      ),
    );
    for (const sid of remappedSubIds) {
      const sub = nextSubjects.find((s) => s.id === sid);
      if (!sub) continue;
      const subRombels = getEffectiveRombelsForSubject(sub, schoolRombels);
      for (const r of explicitRombels) {
        if (subRombels.length > 0 && !subRombels.includes(r)) continue;
        registerDiscovered(sid, r, {
          teacherUid: member.uid,
          teacherName: member.displayName || member.email || member.uid,
          priority: 35,
          source: 'member_explicit',
        });
      }
    }
  }

  // 7.6) Reconcile discovered per-(subjectId, rombel) teachers into active TeachingAssignments
  //      Also repairs broken 1-teacher-all-rombels blanket assignments when multi-teacher evidence exists!
  const subjectByIdMap = new Map(nextSubjects.map((s) => [s.id, s]));
  const distinctDiscoveredTeachersBySubject = new Map<string, Set<string>>();
  for (const [pairKey, info] of discoveredBySubRombel.entries()) {
    const [sid] = pairKey.split('::');
    const set = distinctDiscoveredTeachersBySubject.get(sid) || new Set<string>();
    set.add(info.teacherUid);
    distinctDiscoveredTeachersBySubject.set(sid, set);
  }

  const createdCountByTeacher = new Map<string, number>();

  for (const [pairKey, discovered] of discoveredBySubRombel.entries()) {
    const [sid, rmb] = pairKey.split('::');
    const rombel = rmb as RombelId;
    const sub = subjectByIdMap.get(sid);
    if (!sub) continue;

    const currentActiveForPair = Object.values(nextAssignments).filter(
      (a) =>
        a.status === 'active' &&
        a.subjectId === sid &&
        a.rombel === rombel &&
        a.semester === selectedSemester &&
        a.academicYear.trim() === academicYear.trim(),
    );

    const alreadyMatched = currentActiveForPair.find(
      (a) => a.teacherUid === discovered.teacherUid,
    );
    if (alreadyMatched) continue;

    // If another teacher currently holds this rombel, ONLY replace when strong per-rombel evidence
    // (schedule / timetable / attendance / multi-teacher split) contradicts a blanket assignment
    const isMultiTeacherSubject =
      (distinctDiscoveredTeachersBySubject.get(sid)?.size || 0) > 1;
    const hasStrongEvidence =
      discovered.priority >= 45 ||
      (isMultiTeacherSubject && discovered.priority >= 35);

    if (currentActiveForPair.length > 0) {
      if (!hasStrongEvidence) continue;
      for (const stale of currentActiveForPair) {
        if (stale.allowCoTeaching) continue;
        const deactivated: TeachingAssignment = {
          ...stale,
          status: 'inactive',
          updatedAt: new Date().toISOString(),
        };
        nextAssignments[deactivated.id] = deactivated;
        assignmentsToUpsertMap.set(deactivated.id, deactivated);
        assignmentsRemapped++;
      }
    }

    const deterministicId = buildTeachingAssignmentId({
      academicYear,
      semester: selectedSemester,
      rombel,
      subjectId: sid,
      teacherUid: discovered.teacherUid,
    });
    const prevSame = nextAssignments[deterministicId];
    const newAsg: TeachingAssignment = {
      id: deterministicId,
      ...(prevSame?.referenceCode ? { referenceCode: prevSame.referenceCode } : {}),
      teacherUid: discovered.teacherUid,
      teacherName: discovered.teacherName,
      subjectId: sid,
      rombel,
      curriculum: prevSame?.curriculum || sub.curriculum || 'Kurikulum Merdeka',
      academicYear,
      semester: selectedSemester,
      jpPerWeek: prevSame?.jpPerWeek || sub.jpPerWeek || 4,
      status: 'active',
      startDate: prevSame?.startDate || new Date().toISOString().slice(0, 10),
      allowCoTeaching: prevSame?.allowCoTeaching || false,
      notes: prevSame?.notes || 'Diselaraskan per rombel melalui migrasi data',
      createdAt: prevSame?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      assignedByUid: actorUid,
      assignedByName: actorName,
    };
    nextAssignments[newAsg.id] = newAsg;
    assignmentsToUpsertMap.set(newAsg.id, newAsg);
    assignmentsCreated++;
    createdCountByTeacher.set(
      discovered.teacherUid,
      (createdCountByTeacher.get(discovered.teacherUid) || 0) + 1,
    );
  }

  // 7.7) Update per-grade teacher summaries on nextSubjects so SubjectSetupPage & legacy views
  //      accurately reflect all teachers per grade/rombel (never stuck on 1 teacher!)
  const activeAsgsAll = Object.values(nextAssignments).filter(
    (a) =>
      a.status === 'active' &&
      a.semester === selectedSemester &&
      a.academicYear.trim() === academicYear.trim(),
  );
  for (let i = 0; i < nextSubjects.length; i++) {
    const sub = nextSubjects[i];
    const subAsgs = activeAsgsAll.filter((a) => a.subjectId === sub.id);
    if (subAsgs.length === 0) continue;

    const distinctNames = Array.from(
      new Set(subAsgs.map((a) => a.teacherName.trim()).filter(Boolean)),
    );
    if (distinctNames.length === 0) continue;

    let subUpdated = false;
    const nextGradeConfigs: Partial<Record<GradeLevel, SubjectGradeConfig>> = {
      ...(sub.gradeConfigs || {}),
    };

    for (const lvl of [1, 2, 3, 4, 5, 6] as GradeLevel[]) {
      const gradeTeachers = Array.from(
        new Set(
          subAsgs
            .filter((a) => Number(a.rombel.charAt(0)) === lvl)
            .map((a) => a.teacherName.trim())
            .filter(Boolean),
        ),
      );
      if (gradeTeachers.length === 0) continue;
      const desiredGradeTeacher = gradeTeachers.join(', ').slice(0, 100);
      const existingGradeCfg = nextGradeConfigs[lvl];
      if ((existingGradeCfg?.teacherName || '').trim() !== desiredGradeTeacher) {
        const resolved = resolveSubjectForRombel(sub, lvl);
        nextGradeConfigs[lvl] = {
          tpCount: existingGradeCfg?.tpCount ?? resolved.tpCount,
          slmCount: existingGradeCfg?.slmCount ?? resolved.slmCount,
          tpLabels: existingGradeCfg?.tpLabels ?? [...resolved.tpLabels],
          ...(existingGradeCfg?.tpKktpCounts || resolved.tpKktpCounts
            ? { tpKktpCounts: existingGradeCfg?.tpKktpCounts ?? [...(resolved.tpKktpCounts || [])] }
            : {}),
          ...(existingGradeCfg?.tpKktpLabels || resolved.tpKktpLabels
            ? { tpKktpLabels: existingGradeCfg?.tpKktpLabels ?? { ...(resolved.tpKktpLabels || {}) } }
            : {}),
          teacherName: desiredGradeTeacher,
        };
        subUpdated = true;
      }
    }

    if (subUpdated) {
      nextSubjects[i] = {
        ...sub,
        gradeConfigs: nextGradeConfigs,
      };
      subjectsChanged = true;
    }
  }

  // 7.8) Synchronize every SchoolMemberRecord with their true reconciled active TeachingAssignments
  for (const member of schoolMembers) {
    const remappedSubIds = Array.from(
      new Set(
        (member.assignedSubjectIds || [])
          .map((sid) => subjectIdRemap.get(sid) || sid)
          .filter((sid) => validSubjectIdSet.has(sid)),
      ),
    );
    const cleanedRombels = Array.from(new Set(member.assignedRombels || [])).sort(compareRombelIds);

    let createdForTeacher = createdCountByTeacher.get(member.uid) || 0;

    // Fallback sync only for teachers who had explicit subjects + rombels and didn't conflict with multi-teacher attribution
    if (member.role === 'teacher' && remappedSubIds.length > 0 && cleanedRombels.length > 0) {
      const syncOps = computeTeachingAssignmentSyncOps({
        teacherUid: member.uid,
        teacherName: member.displayName || member.email || member.uid,
        assignedSubjectIds: remappedSubIds,
        assignedRombels: cleanedRombels,
        subjects: nextSubjects,
        schoolRombels,
        existingAssignments: nextAssignments,
        academicYear,
        semester: selectedSemester,
      });

      for (const toCreate of syncOps.toUpsert) {
        const existing = nextAssignments[toCreate.id];
        if (!existing || existing.status !== 'active') {
          const fullAsg: TeachingAssignment = {
            ...toCreate,
            assignedByUid: actorUid,
            assignedByName: actorName,
            createdAt: existing?.createdAt || new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
          nextAssignments[fullAsg.id] = fullAsg;
          assignmentsToUpsertMap.set(fullAsg.id, fullAsg);
          createdForTeacher++;
          assignmentsCreated++;
        }
      }
    }

    // Authoritative scope from active assignments (when teacher has active assignments, use exact derived rombels so
    // any repaired blanket assignment removes wrong rombels from that teacher's profile too!)
    const derived = deriveMemberScopeFromAssignments(Object.values(nextAssignments), member.uid);
    const hasActiveAssignments = derived.assignedSubjectIds.length > 0;
    const finalSubIds = (
      hasActiveAssignments
        ? derived.assignedSubjectIds.filter((id) => validSubjectIdSet.has(id))
        : remappedSubIds
    ).sort();
    const finalRombels = (
      hasActiveAssignments ? derived.assignedRombels : cleanedRombels
    ).sort(compareRombelIds);

    const origSubsSorted = [...(member.assignedSubjectIds || [])].sort();
    const origRombelsSorted = [...(member.assignedRombels || [])].sort(compareRombelIds);
    const subChanged = JSON.stringify(origSubsSorted) !== JSON.stringify(finalSubIds);
    const rombelChanged = JSON.stringify(origRombelsSorted) !== JSON.stringify(finalRombels);

    const updatedMember: SchoolMemberRecord =
      subChanged || rombelChanged
        ? {
            ...member,
            assignedSubjectIds: finalSubIds,
            assignedRombels: finalRombels,
          }
        : member;

    nextMembers.push(updatedMember);
    if (subChanged || rombelChanged) {
      membersToUpdate.push(updatedMember);
    }
    if (createdForTeacher > 0 || subChanged || rombelChanged) {
      assignmentSyncItems.push({
        teacherUid: member.uid,
        teacherName: member.displayName || member.email || member.uid,
        createdAssignments: createdForTeacher,
        memberSubjectsUpdated: subChanged,
        memberRombelsUpdated: rombelChanged,
        assignedSubjectIds: finalSubIds,
        assignedRombels: finalRombels,
      });
    }
  }

  const summaryCounts: LegacyMigrationSummaryCounts = {
    duplicateFieldGroups: subjectMerges.length,
    subjectsRemoved: removedSubjectIds.size,
    gradesRemapped,
    assignmentsCreated,
    assignmentsRemapped,
    learningPlansUpdated,
    schedulesRemapped,
    sessionsRemapped,
    timetablesRemapped,
    notesRemapped,
    membersUpdated: membersToUpdate.length,
    gradingMethodMigrated: configChanged,
  };

  const needsMigration =
    subjectsChanged ||
    configChanged ||
    gradesToUpsertMap.size > 0 ||
    assignmentsToUpsertMap.size > 0 ||
    plansToUpsertMap.size > 0 ||
    schedulesToUpsert.length > 0 ||
    sessionsToUpsert.length > 0 ||
    timetablesToUpsert.length > 0 ||
    notesToUpsert.length > 0 ||
    membersToUpdate.length > 0;

  const nextState: RaporWorkspaceState = {
    ...workspace,
    subjects: nextSubjects,
    grades: nextGrades,
    notes: nextNotes,
    schedules: nextSchedules,
    subjectAttendanceSessions: nextSessions,
    teachingAssignments: nextAssignments,
    learningPlans: nextLearningPlans,
    timetables: nextTimetables,
    config: nextConfig,
  };

  return {
    needsMigration,
    summaryCounts,
    subjectMerges,
    subjectIdRemap: Object.fromEntries(subjectIdRemap.entries()),
    gradingMethodAction,
    gradingMethodDescription,
    assignmentSyncItems,
    nextState,
    nextMembers,
    cloudOps: {
      subjectsChanged,
      configChanged,
      gradesToUpsert: Array.from(gradesToUpsertMap.values()),
      gradeIdsToDelete: Array.from(gradeIdsToDeleteSet),
      assignmentsToUpsert: Array.from(assignmentsToUpsertMap.values()),
      assignmentIdsToDelete: Array.from(assignmentIdsToDeleteSet),
      plansToUpsert: Array.from(plansToUpsertMap.values()),
      planIdsToDelete: Array.from(planIdsToDeleteSet),
      schedulesToUpsert,
      sessionsToUpsert,
      sessionIdsToDelete,
      timetablesToUpsert,
      notesToUpsert,
      membersToUpdate,
    },
  };
}
