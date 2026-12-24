import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AdminUserRecord,
  AssignmentLearningPlan,
  AttendanceAuditActorRole,
  AttendanceAuditLog,
  ClassAttendanceSession,
  ClassProfile,
  FormativeScores,
  GradeLevel,
  GradingConfig,
  RombelId,
  SchoolInviteRecord,
  SchoolMemberRecord,
  SchoolProfile,
  SchoolTimetableConfig,
  ScheduleChangeRequest,
  ScheduleNotificationItem,
  SchoolWorkspaceSummary,
  Semester,
  Student,
  StudentRaporNote,
  StudentSubjectGrade,
  SubjectAttendanceSession,
  SubjectAttendanceSessionStatus,
  SubjectGradeConfig,
  SubjectGroup,
  SubjectInfo,
  SummativeScores,
  TeachingAssignment,
  TeachingAssignmentHistoryAction,
  TeachingAssignmentHistoryEntry,
  TeachingSchedule,
} from '../types/rapor';
import {
  buildTeachingAssignmentId,
  canEditAssignmentLearningPlan,
} from '../utils/teachingAssignments';
import {
  buildAttendanceSessionId,
  isValidAttendanceDate,
  normalizeClassAttendanceSession,
  sanitizeAttendanceLogsMap,
  sanitizeAttendanceRecords,
} from '../utils/attendance';
import { getIsoWeekdayFromDate } from '../utils/attendanceAccess';
import {
  buildSubjectAttendanceSessionId,
  buildTeachingScheduleId,
  normalizeAttendanceAuditLog,
  normalizeSubjectAttendanceSession,
  normalizeTeachingSchedule,
  sanitizeSubjectAttendanceSessionsMap,
  sanitizeTeachingSchedulesMap,
  summarizeAttendanceCountsForAudit,
} from '../utils/subjectAttendance';
import {
  ALL_ROMBELS,
  buildSubjectGradeCloudFields,
  buildSubjectGradeUpdatePayload,
  clampAttendanceCount,
  clampScore,
  clampSlmCount,
  clampSubjectKkm,
  clampTpCount,
  DEFAULT_GRADING_CONFIG,
  DEFAULT_SCHOOL_PROFILE,
  getEffectiveRombelsForSubject,
  isValidRombelId,
  normalizeTpKktpCounts,
  normalizeTpKktpLabels,
  sanitizeClassProfiles,
  sanitizeDocIdSegment,
  sanitizeKktpScores,
  sanitizeSubjectId,
  sortStudentsAlphabetically,
  SUBJECTS,
  syncHomeroomTeachersAndClassProfiles,
  validateCloudActorUid,
} from '../utils/grading';

const LOCAL_STORAGE_KEY = 'erapor_sd_workspace_v1';
const LOCAL_OWNER_KEY = 'erapor_sd_workspace_owner_v1';
export const PRIMARY_ADMIN_EMAIL = 'nauvaljaiz.hk@gmail.com';
export const SINGLE_SCHOOL_ID = 'main_school';

export function getLocalWorkspaceOwnerUid(): string {
  try {
    return localStorage.getItem(LOCAL_OWNER_KEY) || '';
  } catch {
    return '';
  }
}

export function setLocalWorkspaceOwnerUid(uid: string): void {
  try {
    if (uid) {
      localStorage.setItem(LOCAL_OWNER_KEY, uid);
    } else {
      localStorage.removeItem(LOCAL_OWNER_KEY);
    }
  } catch {
    // ignore
  }
}

export function getManualLinkedSchoolId(uid: string): string {
  try {
    return localStorage.getItem(`erapor_linked_school_${uid}`) || '';
  } catch {
    return '';
  }
}

export function setManualLinkedSchoolId(uid: string, schoolId: string): void {
  try {
    if (schoolId) {
      localStorage.setItem(`erapor_linked_school_${uid}`, schoolId);
    } else {
      localStorage.removeItem(`erapor_linked_school_${uid}`);
    }
  } catch {
    // ignore
  }
}

export function getAdminLastSchoolId(uid: string): string {
  try {
    return localStorage.getItem(`erapor_admin_last_school_${uid}`) || '';
  } catch {
    return '';
  }
}

export function setAdminLastSchoolId(uid: string, schoolId: string): void {
  try {
    if (schoolId) {
      localStorage.setItem(`erapor_admin_last_school_${uid}`, schoolId);
    } else {
      localStorage.removeItem(`erapor_admin_last_school_${uid}`);
    }
  } catch {
    // ignore
  }
}

export function isBootstrappedAdminEmail(email: string | null | undefined): boolean {
  return Boolean(email && email.trim().toLowerCase() === PRIMARY_ADMIN_EMAIL);
}

export interface RaporWorkspaceState {
  students: Student[];
  subjects: SubjectInfo[];
  grades: Record<string, StudentSubjectGrade>;
  notes: Record<string, StudentRaporNote>;
  attendanceLogs: Record<string, ClassAttendanceSession>;
  schedules: Record<string, TeachingSchedule>;
  subjectAttendanceSessions: Record<string, SubjectAttendanceSession>;
  attendanceAuditLogs: AttendanceAuditLog[];
  teachingAssignments: Record<string, TeachingAssignment>;
  teachingAssignmentHistory: TeachingAssignmentHistoryEntry[];
  learningPlans: Record<string, AssignmentLearningPlan>;
  timetables: Record<string, SchoolTimetableConfig>;
  scheduleChangeRequests: Record<string, ScheduleChangeRequest>;
  scheduleNotifications: ScheduleNotificationItem[];
  config: GradingConfig;
  school: SchoolProfile;
}

// sanitizeKktpScores imported from ../utils/grading

function normalizeGradeConfigs(
  rawConfigs: unknown,
  fallbackTpCount: number,
  fallbackSlmCount: number,
  fallbackTpLabels: string[],
  fallbackTpKktpCounts?: number[],
  fallbackTpKktpLabels?: Partial<Record<`tp${number}`, string[]>>,
): Partial<Record<GradeLevel, SubjectGradeConfig>> | undefined {
  if (!rawConfigs || typeof rawConfigs !== 'object') return undefined;
  const record = rawConfigs as Record<string, unknown>;
  const out: Partial<Record<GradeLevel, SubjectGradeConfig>> = {};
  let hasAny = false;

  for (const lvl of [1, 2, 3, 4, 5, 6] as GradeLevel[]) {
    const entry = record[String(lvl)];
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Partial<SubjectGradeConfig>;
    const tpCount = clampTpCount(typeof obj.tpCount === 'number' ? obj.tpCount : fallbackTpCount);
    const slmCount = clampSlmCount(typeof obj.slmCount === 'number' ? obj.slmCount : fallbackSlmCount);
    const tpLabels = Array.from({ length: tpCount }, (_, i) => {
      const lbl = Array.isArray(obj.tpLabels) ? String(obj.tpLabels[i] || '').trim() : '';
      return (lbl || fallbackTpLabels[i] || `Tujuan Pembelajaran ${i + 1}`).slice(0, 80);
    });
    const tpKktpCounts = normalizeTpKktpCounts(obj.tpKktpCounts, tpCount, fallbackTpKktpCounts);
    const tpKktpLabels = normalizeTpKktpLabels(
      obj.tpKktpLabels,
      tpCount,
      tpKktpCounts,
      fallbackTpKktpLabels,
      { trim: true, omitEmpty: true },
    );
    const teacherName =
      typeof obj.teacherName === 'string' ? obj.teacherName.trim().slice(0, 100) : '';
    out[lvl] = {
      tpCount,
      slmCount,
      tpLabels,
      tpKktpCounts,
      ...(Object.keys(tpKktpLabels).length > 0 ? { tpKktpLabels } : {}),
      ...(teacherName ? { teacherName } : {}),
    };
    hasAny = true;
  }

  return hasAny ? out : undefined;
}

function normalizeSubjectInfo(raw: Partial<SubjectInfo>, idx: number): SubjectInfo | null {
  if (!raw || typeof raw !== 'object') return null;
  const rawId = String(raw.id || '').trim();
  const cleanId = /^[a-zA-Z0-9_\-]{1,64}$/.test(rawId)
    ? rawId
    : rawId
        .replace(/[^a-zA-Z0-9_\-]/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 64);
  const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 100) : '';
  if (!cleanId || !name) return null;

  const defaultMatch = SUBJECTS.find((s) => s.id === cleanId);
  const code =
    typeof raw.code === 'string' && raw.code.trim()
      ? raw.code.trim().toUpperCase().slice(0, 16)
      : `MP${idx + 1}`;
  const shortName =
    typeof raw.shortName === 'string' && raw.shortName.trim()
      ? raw.shortName.trim().slice(0, 40)
      : name.slice(0, 24);
  const teacherName =
    typeof raw.teacherName === 'string'
      ? raw.teacherName.trim().slice(0, 100)
      : defaultMatch?.teacherName || '';
  const tpCount = clampTpCount(raw.tpCount);
  const slmCount = clampSlmCount(raw.slmCount);
  const validRombels = Array.isArray(raw.rombels)
    ? raw.rombels.filter((r): r is RombelId => isValidRombelId(r))
    : undefined;
  const tpLabels = Array.isArray(raw.tpLabels)
    ? raw.tpLabels.map((l) => String(l || '').slice(0, 80)).slice(0, 10)
    : [];
  const tpKktpCounts = normalizeTpKktpCounts(raw.tpKktpCounts, tpCount);
  const tpKktpLabels = normalizeTpKktpLabels(raw.tpKktpLabels, tpCount, tpKktpCounts, undefined, {
    trim: true,
    omitEmpty: true,
  });
  const gradeConfigs = normalizeGradeConfigs(
    raw.gradeConfigs,
    tpCount,
    slmCount,
    tpLabels,
    tpKktpCounts,
    tpKktpLabels,
  );

  const authorId =
    typeof raw.authorId === 'string' && raw.authorId.trim()
      ? raw.authorId.trim().slice(0, 128)
      : undefined;

  const VALID_SUBJECT_GROUPS: SubjectGroup[] = [
    'Wajib',
    'Pilihan',
    'Muatan Lokal',
    'P5',
    'Ekstrakurikuler',
  ];
  const group = VALID_SUBJECT_GROUPS.includes(raw.group as SubjectGroup)
    ? (raw.group as SubjectGroup)
    : undefined;
  const curriculum =
    typeof raw.curriculum === 'string' && raw.curriculum.trim()
      ? raw.curriculum.trim().slice(0, 80)
      : undefined;
  const jpPerWeek =
    typeof raw.jpPerWeek === 'number' && Number.isFinite(raw.jpPerWeek)
      ? Math.max(1, Math.min(20, Math.round(raw.jpPerWeek)))
      : undefined;
  const isActive = typeof raw.isActive === 'boolean' ? raw.isActive : true;
  const description =
    typeof raw.description === 'string' && raw.description.trim()
      ? raw.description.trim().slice(0, 600)
      : undefined;
  const officialReferenceCode =
    typeof raw.officialReferenceCode === 'string' && raw.officialReferenceCode.trim()
      ? raw.officialReferenceCode.trim().slice(0, 40)
      : undefined;
  const cpReference =
    typeof raw.cpReference === 'string' && raw.cpReference.trim()
      ? raw.cpReference.trim().slice(0, 1500)
      : undefined;
  const referenceCode =
    typeof raw.referenceCode === 'string' && raw.referenceCode.trim()
      ? raw.referenceCode.trim().toUpperCase().slice(0, 40)
      : undefined;
  const previousReferenceCodes = Array.isArray(raw.previousReferenceCodes)
    ? raw.previousReferenceCodes.map((c) => String(c || '').trim().toUpperCase()).filter(Boolean).slice(0, 20)
    : undefined;

  return {
    id: cleanId,
    code,
    ...(referenceCode ? { referenceCode } : {}),
    ...(previousReferenceCodes && previousReferenceCodes.length > 0 ? { previousReferenceCodes } : {}),
    name,
    shortName,
    ...(group ? { group } : {}),
    jenjang: 'SD',
    ...(curriculum ? { curriculum } : {}),
    ...(jpPerWeek !== undefined ? { jpPerWeek } : {}),
    isActive,
    ...(description ? { description } : {}),
    ...(officialReferenceCode ? { officialReferenceCode } : {}),
    ...(cpReference ? { cpReference } : {}),
    teacherName,
    ...(authorId ? { authorId } : {}),
    kkm: clampSubjectKkm(raw.kkm, 70),
    rombels: validRombels && validRombels.length > 0 ? validRombels : undefined,
    grades: Array.isArray(raw.grades) ? raw.grades : undefined,
    minGrade: raw.minGrade,
    tpCount,
    slmCount,
    tpLabels,
    tpKktpCounts,
    ...(Object.keys(tpKktpLabels).length > 0 ? { tpKktpLabels } : {}),
    ...(gradeConfigs ? { gradeConfigs } : {}),
  };
}

export function createDefaultWorkspaceState(): RaporWorkspaceState {
  return {
    students: [],
    subjects: [],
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
    school: {
      ...DEFAULT_SCHOOL_PROFILE,
      homeroomTeachers: {},
      classProfiles: {},
    },
  };
}

export function loadLocalWorkspace(): RaporWorkspaceState {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) {
      return createDefaultWorkspaceState();
    }
    const parsed = JSON.parse(raw) as Partial<RaporWorkspaceState>;
    const fallback = createDefaultWorkspaceState();

    // Normalize subjects cleanly (allow empty list for clean production start)
    let normalizedSubjects: SubjectInfo[] = [];
    if (Array.isArray(parsed.subjects) && parsed.subjects.length > 0) {
      normalizedSubjects = parsed.subjects
        .map((s, idx) => normalizeSubjectInfo(s, idx))
        .filter((s): s is SubjectInfo => s !== null);
    }

    // Normalize existing localStorage grades so older saved objects gain participation & dynamic TP/SLM cleanly
    const rawGrades =
      parsed.grades && typeof parsed.grades === 'object' ? parsed.grades : {};
    const normalizedGrades: Record<string, StudentSubjectGrade> = {};
    for (const [k, g] of Object.entries(rawGrades)) {
      if (!g || typeof g !== 'object') continue;
      const seededDefault = { keaktifan: null, sikap: null };
      const formative: FormativeScores = {
        tp1: clampScore(g.formative?.tp1),
        tp2: clampScore(g.formative?.tp2),
        tp3: clampScore(g.formative?.tp3),
        tp4: clampScore(g.formative?.tp4),
      };
      for (let i = 5; i <= 10; i++) {
        const key = `tp${i}` as `tp${number}`;
        if (g.formative && key in g.formative) {
          formative[key] = clampScore(g.formative[key]);
        }
      }

      const summative: SummativeScores = {
        slm1: clampScore(g.summative?.slm1),
        slm2: clampScore(g.summative?.slm2),
        sas: clampScore(g.summative?.sas),
      };
      for (let i = 3; i <= 8; i++) {
        const key = `slm${i}` as `slm${number}`;
        if (g.summative && key in g.summative) {
          summative[key] = clampScore(g.summative[key]);
        }
      }

      const kktpScores = sanitizeKktpScores(g.kktpScores);
      normalizedGrades[k] = {
        ...g,
        participation: g.participation
          ? {
              keaktifan: clampScore(g.participation.keaktifan),
              sikap: clampScore(g.participation.sikap),
            }
          : seededDefault,
        formative,
        ...(kktpScores ? { kktpScores } : {}),
        summative,
      };
    }

    // Normalize config when migrating from earlier versions (pre-participation or pre-separated-SAS)
    let mergedConfig = parsed.config ? { ...fallback.config, ...parsed.config } : fallback.config;
    if (
      parsed.config &&
      parsed.config.bobotKeaktifan === undefined &&
      parsed.config.bobotSikap === undefined &&
      parsed.config.bobotFormatif === 40 &&
      parsed.config.bobotSumatif === 50
    ) {
      mergedConfig = {
        ...fallback.config,
        ...parsed.config,
        bobotKehadiran: parsed.config.bobotKehadiran ?? 10,
        bobotKeaktifan: 10,
        bobotSikap: 10,
        bobotFormatif: 30,
        bobotSumatif: 20,
        bobotSas: 20,
      };
    } else if (parsed.config && parsed.config.bobotSas === undefined) {
      if (parsed.config.bobotSumatif === 40) {
        mergedConfig = {
          ...mergedConfig,
          bobotSumatif: 20,
          bobotSas: 20,
        };
      } else {
        mergedConfig = {
          ...mergedConfig,
          bobotSas: 0,
        };
      }
    }

    return {
      students:
        Array.isArray(parsed.students) && parsed.students.length > 0
          ? sortStudentsAlphabetically(parsed.students)
          : fallback.students,
      subjects: normalizedSubjects,
      grades: normalizedGrades,
      notes: parsed.notes && typeof parsed.notes === 'object' ? parsed.notes : fallback.notes,
      attendanceLogs: sanitizeAttendanceLogsMap(parsed.attendanceLogs),
      schedules: sanitizeTeachingSchedulesMap(parsed.schedules),
      subjectAttendanceSessions: sanitizeSubjectAttendanceSessionsMap(
        parsed.subjectAttendanceSessions,
      ),
      attendanceAuditLogs: Array.isArray(parsed.attendanceAuditLogs)
        ? parsed.attendanceAuditLogs
            .map((l) => normalizeAttendanceAuditLog(l))
            .filter((l): l is AttendanceAuditLog => l !== null)
            .slice(0, 200)
        : [],
      teachingAssignments:
        parsed.teachingAssignments && typeof parsed.teachingAssignments === 'object'
          ? (parsed.teachingAssignments as Record<string, TeachingAssignment>)
          : {},
      teachingAssignmentHistory: Array.isArray(parsed.teachingAssignmentHistory)
        ? (parsed.teachingAssignmentHistory as TeachingAssignmentHistoryEntry[]).slice(0, 200)
        : [],
      learningPlans:
        parsed.learningPlans && typeof parsed.learningPlans === 'object'
          ? (parsed.learningPlans as Record<string, AssignmentLearningPlan>)
          : {},
      timetables:
        parsed.timetables && typeof parsed.timetables === 'object'
          ? (parsed.timetables as Record<string, SchoolTimetableConfig>)
          : {},
      scheduleChangeRequests:
        parsed.scheduleChangeRequests && typeof parsed.scheduleChangeRequests === 'object'
          ? (parsed.scheduleChangeRequests as Record<string, ScheduleChangeRequest>)
          : {},
      scheduleNotifications: Array.isArray(parsed.scheduleNotifications)
        ? (parsed.scheduleNotifications as ScheduleNotificationItem[]).slice(0, 120)
        : [],
      config: mergedConfig,
      school: parsed.school
        ? syncHomeroomTeachersAndClassProfiles({
            ...fallback.school,
            ...parsed.school,
            homeroomTeachers: {
              ...fallback.school.homeroomTeachers,
              ...(parsed.school.homeroomTeachers || {}),
            },
            classProfiles: {
              ...fallback.school.classProfiles,
              ...(parsed.school.classProfiles || {}),
            },
          })
        : fallback.school,
    };
  } catch {
    return createDefaultWorkspaceState();
  }
}

export function saveLocalWorkspace(state: RaporWorkspaceState): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Gagal menyimpan state ke localStorage:', err);
  }
}

export function resetLocalWorkspace(): RaporWorkspaceState {
  const fresh = createDefaultWorkspaceState();
  try {
    localStorage.removeItem(LOCAL_STORAGE_KEY);
    localStorage.removeItem(LOCAL_OWNER_KEY);
  } catch (err) {
    console.warn('Gagal membersihkan data lokal:', err);
  }
  return fresh;
}

function sanitizeHomeroomTeachers(
  raw: unknown,
): Record<RombelId, string> {
  if (!raw || typeof raw !== 'object') return {};
  const entries = Object.entries(raw as Record<string, unknown>);
  const out: Record<RombelId, string> = {};
  let count = 0;
  for (const [k, v] of entries) {
    if (count >= 60) break;
    if (!isValidRombelId(k) || typeof v !== 'string') continue;
    const clean = v.trim().slice(0, 100);
    if (clean) {
      out[k] = clean;
      count++;
    }
  }
  return out;
}

function sanitizeId(raw: string): string {
  return sanitizeDocIdSegment(raw);
}

function firestoreTimestampToIso(val: unknown): string | undefined {
  if (typeof val === 'string' && val.trim()) return val.trim();
  if (val && typeof val === 'object' && typeof (val as { toDate?: () => Date }).toDate === 'function') {
    try {
      return (val as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return undefined;
    }
  }
  return undefined;
}

export function mergeClassSettingsOverrides(
  school: SchoolProfile,
  overrides: Record<RombelId, Partial<ClassProfile>>,
): SchoolProfile {
  const nextProfiles: Record<RombelId, ClassProfile> = {
    ...(school.classProfiles || {}),
  };
  for (const [rombel, patch] of Object.entries(overrides)) {
    if (!isValidRombelId(rombel) || !patch) continue;
    const prev = nextProfiles[rombel] || {
      rombel,
      homeroomTeacher: school.homeroomTeachers?.[rombel] || '',
    };
    nextProfiles[rombel] = {
      ...prev,
      ...(patch.assistantTeacher !== undefined ? { assistantTeacher: patch.assistantTeacher } : {}),
      ...(patch.room !== undefined ? { room: patch.room } : {}),
      ...(patch.capacity !== undefined ? { capacity: patch.capacity } : {}),
      ...(patch.notes !== undefined ? { notes: patch.notes } : {}),
    };
  }
  return syncHomeroomTeachersAndClassProfiles({
    ...school,
    classProfiles: nextProfiles,
  });
}

export { sanitizeSubjectId };

function requireVerifiedActorUid(): string {
  const current = auth.currentUser;
  if (!current || !current.emailVerified || !current.uid) {
    throw new Error(
      'Sesi akun belum terverifikasi atau telah berakhir. Silakan login ulang dengan email terverifikasi.',
    );
  }
  return validateCloudActorUid(current.uid);
}

async function refreshVerifiedActorUid(): Promise<string> {
  const current = auth.currentUser;
  if (!current || !current.uid) {
    throw new Error(
      'Sesi akun belum terverifikasi atau telah berakhir. Silakan login ulang dengan email terverifikasi.',
    );
  }

  let tokenVerified = false;
  try {
    const tokenResult = await current.getIdTokenResult();
    tokenVerified = tokenResult.claims?.email_verified === true;
  } catch {
    tokenVerified = false;
  }

  if (!current.emailVerified || !tokenVerified) {
    try {
      await current.reload();
      const refreshed = await current.getIdTokenResult(true);
      tokenVerified = refreshed.claims?.email_verified === true;
    } catch {
      // Fallback to current state check below
    }
  }

  if (!current.emailVerified || !tokenVerified) {
    throw new Error(
      'Sesi akun belum terverifikasi atau telah berakhir. Silakan login ulang dengan email terverifikasi.',
    );
  }
  return validateCloudActorUid(current.uid);
}

export async function checkIsAdminUser(): Promise<boolean> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) return false;
  if (isBootstrappedAdminEmail(currentUser.email)) return true;

  const adminId = sanitizeId(currentUser.uid);
  const path = `admins/${adminId}`;
  try {
    const snap = await getDoc(doc(db, 'admins', adminId));
    return snap.exists();
  } catch (error) {
    // Non-admin users may receive permission denied if rule restricts, though admins/{ownUid} allows self-get
    console.warn(`Admin status check skipped at ${path}:`, error);
    return false;
  }
}

export async function listAllCloudSchools(): Promise<SchoolWorkspaceSummary[]> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) return [];
  const path = 'schools';
  try {
    const snap = await getDocs(query(collection(db, path), limit(200)));
    const rows: SchoolWorkspaceSummary[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      rows.push({
        schoolId: docSnap.id,
        ownerId: String(d.ownerId || docSnap.id),
        ownerEmail: typeof d.ownerEmail === 'string' ? d.ownerEmail : '',
        ownerName: typeof d.ownerName === 'string' ? d.ownerName : '',
        schoolName: typeof d.schoolName === 'string' ? d.schoolName : 'Sekolah Dasar',
        academicYear: typeof d.academicYear === 'string' ? d.academicYear : '2025/2026',
        semester: d.semester === '2' ? '2' : '1',
      });
    });
    rows.sort((a, b) => a.schoolName.localeCompare(b.schoolName));
    return rows;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listCloudAdmins(): Promise<AdminUserRecord[]> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) return [];
  const path = 'admins';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    const list: AdminUserRecord[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      list.push({
        uid: String(d.uid || docSnap.id),
        email: String(d.email || ''),
        displayName: String(d.displayName || ''),
        addedBy: String(d.addedBy || ''),
      });
    });
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addCloudAdmin(
  targetUidRaw: string,
  emailRaw: string,
  displayNameRaw: string,
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) return;
  const adminId = sanitizeId(targetUidRaw.trim());
  const path = `admins/${adminId}`;
  const cleanEmail = emailRaw.trim().slice(0, 120);
  const cleanName = (displayNameRaw.trim() || cleanEmail || adminId).slice(0, 100);
  try {
    const ref = doc(db, 'admins', adminId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: adminId,
        email: cleanEmail,
        displayName: cleanName,
        addedBy: currentUser.uid,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        email: cleanEmail,
        displayName: cleanName,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeCloudAdmin(targetUidRaw: string): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) return;
  const adminId = sanitizeId(targetUidRaw.trim());
  const path = `admins/${adminId}`;
  try {
    await deleteDoc(doc(db, 'admins', adminId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
  try {
    const memberRef = doc(db, 'schools', SINGLE_SCHOOL_ID, 'members', adminId);
    const memberSnap = await getDoc(memberRef);
    if (memberSnap.exists() && memberSnap.data().role === 'admin') {
      await updateDoc(memberRef, {
        role: 'teacher',
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // ignore optional member role demotion failure
  }
}

// --- Firestore Cloud Persistence (Only called when authenticated with verified email) ---
export async function ensureCloudSchoolDoc(
  targetSchoolIdRaw: string,
  school: SchoolProfile,
  config: GradingConfig,
  canCreateIfMissing = true,
): Promise<{ school: SchoolProfile; config: GradingConfig }> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const path = `schools/${schoolId}`;

  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) {
    return { school, config };
  }

  let snap;
  try {
    snap = await getDoc(doc(db, 'schools', schoolId));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (!snap.exists()) {
    if (!canCreateIfMissing) {
      return { school, config };
    }
    const ownerUid = sanitizeId(currentUser.uid);
    const ownerEmail = (currentUser.email || school.ownerEmail || '').trim().slice(0, 120);
    const ownerName = (currentUser.displayName || school.ownerName || '').trim().slice(0, 100);
    try {
      await setDoc(doc(db, 'schools', schoolId), {
        ownerId: ownerUid,
        ownerEmail,
        ownerName,
        schoolName: (school.schoolName.trim() || 'Sekolah Dasar').slice(0, 120),
        npsn: school.npsn.slice(0, 32),
        address: school.address.slice(0, 240),
        academicYear: (school.academicYear.trim() || '2025/2026').slice(0, 20),
        semester: school.semester === '2' ? '2' : '1',
        headmasterName: school.headmasterName.slice(0, 120),
        headmasterNip: school.headmasterNip.slice(0, 40),
        reportDate: school.reportDate.slice(0, 40),
        hariEfektif: Math.max(1, Math.min(365, Math.round(config.hariEfektif || 100))),
        potonganSakit: Math.max(0, Math.min(20, Math.round(config.potonganSakit || 0))),
        potonganIjin: Math.max(0, Math.min(20, Math.round(config.potonganIjin || 0))),
        potonganAlfa: Math.max(0, Math.min(20, Math.round(config.potonganAlfa || 0))),
        bobotKehadiran: Math.max(0, Math.min(100, Math.round(config.bobotKehadiran || 0))),
        bobotKeaktifan: Math.max(0, Math.min(100, Math.round(config.bobotKeaktifan || 0))),
        bobotSikap: Math.max(0, Math.min(100, Math.round(config.bobotSikap || 0))),
        bobotFormatif: Math.max(0, Math.min(100, Math.round(config.bobotFormatif || 0))),
        bobotSumatif: Math.max(0, Math.min(100, Math.round(config.bobotSumatif || 0))),
        bobotSas: Math.max(0, Math.min(100, Math.round(config.bobotSas || 0))),
        kkm: Math.max(0, Math.min(100, Math.round(config.kkm || 70))),
        homeroomTeachers: sanitizeHomeroomTeachers(school.homeroomTeachers),
        classProfiles: sanitizeClassProfiles(school.classProfiles, school.homeroomTeachers),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return {
        school: syncHomeroomTeachersAndClassProfiles({
          ...school,
          ownerEmail,
          ownerName,
        }),
        config,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }

  const data = snap.data();
  const cloudHomeroom = sanitizeHomeroomTeachers(data.homeroomTeachers);
  const hasCloudClassProfiles = Boolean(
    data.classProfiles && typeof data.classProfiles === 'object' && !Array.isArray(data.classProfiles),
  );
  const mergedHomeroom =
    Object.keys(cloudHomeroom).length > 0 ? cloudHomeroom : school.homeroomTeachers;
  const mergedClassProfiles = hasCloudClassProfiles
    ? sanitizeClassProfiles(data.classProfiles, mergedHomeroom)
    : sanitizeClassProfiles(school.classProfiles, mergedHomeroom);
  return {
    school: syncHomeroomTeachersAndClassProfiles({
      ...school,
      ownerEmail: typeof data.ownerEmail === 'string' ? data.ownerEmail : school.ownerEmail,
      ownerName: typeof data.ownerName === 'string' ? data.ownerName : school.ownerName,
      schoolName: typeof data.schoolName === 'string' ? data.schoolName : school.schoolName,
      npsn: typeof data.npsn === 'string' ? data.npsn : school.npsn,
      address: typeof data.address === 'string' ? data.address : school.address,
      academicYear: typeof data.academicYear === 'string' ? data.academicYear : school.academicYear,
      ...(typeof data.academicYearCode === 'string' && data.academicYearCode.trim()
        ? { academicYearCode: data.academicYearCode.trim().toUpperCase().slice(0, 40) }
        : school.academicYearCode
          ? { academicYearCode: school.academicYearCode }
          : {}),
      semester: data.semester === '2' ? '2' : '1',
      ...(typeof data.semesterCode === 'string' && data.semesterCode.trim()
        ? { semesterCode: data.semesterCode.trim().toUpperCase().slice(0, 40) }
        : school.semesterCode
          ? { semesterCode: school.semesterCode }
          : {}),
      headmasterName:
        typeof data.headmasterName === 'string' ? data.headmasterName : school.headmasterName,
      headmasterNip:
        typeof data.headmasterNip === 'string' ? data.headmasterNip : school.headmasterNip,
      reportDate: typeof data.reportDate === 'string' ? data.reportDate : school.reportDate,
      homeroomTeachers: mergedHomeroom,
      classProfiles: mergedClassProfiles,
    }),
    config: {
      hariEfektif: typeof data.hariEfektif === 'number' ? data.hariEfektif : config.hariEfektif,
      potonganSakit:
        typeof data.potonganSakit === 'number' ? data.potonganSakit : config.potonganSakit,
      potonganIjin: typeof data.potonganIjin === 'number' ? data.potonganIjin : config.potonganIjin,
      potonganAlfa: typeof data.potonganAlfa === 'number' ? data.potonganAlfa : config.potonganAlfa,
      bobotKehadiran:
        typeof data.bobotKehadiran === 'number' ? data.bobotKehadiran : config.bobotKehadiran,
      bobotKeaktifan:
        typeof data.bobotKeaktifan === 'number' ? data.bobotKeaktifan : config.bobotKeaktifan,
      bobotSikap: typeof data.bobotSikap === 'number' ? data.bobotSikap : config.bobotSikap,
      bobotFormatif:
        typeof data.bobotFormatif === 'number' ? data.bobotFormatif : config.bobotFormatif,
      bobotSumatif:
        typeof data.bobotSas === 'number'
          ? (typeof data.bobotSumatif === 'number' ? data.bobotSumatif : config.bobotSumatif)
          : data.bobotSumatif === 40
            ? 20
            : (typeof data.bobotSumatif === 'number' ? data.bobotSumatif : config.bobotSumatif),
      bobotSas:
        typeof data.bobotSas === 'number'
          ? data.bobotSas
          : data.bobotSumatif === 40
            ? 20
            : 0,
      kkm: typeof data.kkm === 'number' ? data.kkm : config.kkm,
      ...(data.gradingMethodConfig && typeof data.gradingMethodConfig === 'object'
        ? { gradingMethodConfig: data.gradingMethodConfig as GradingConfig['gradingMethodConfig'] }
        : config.gradingMethodConfig
          ? { gradingMethodConfig: config.gradingMethodConfig }
          : {}),
    },
  };
}

export async function loadCloudOverrides(
  targetSchoolIdRaw: string,
  options?: {
    assignedSubjectIds?: string[];
    homeroomRombels?: RombelId[];
    authorUid?: string;
    isAdmin?: boolean;
  },
): Promise<{
  subjects: SubjectInfo[];
  students: Student[];
  grades: Record<string, StudentSubjectGrade>;
  notes: Record<string, StudentRaporNote>;
  attendanceLogs: Record<string, ClassAttendanceSession>;
  schedules: Record<string, TeachingSchedule>;
  subjectAttendanceSessions: Record<string, SubjectAttendanceSession>;
  classSettingsOverrides: Record<RombelId, Partial<ClassProfile>>;
  teachingAssignments: Record<string, TeachingAssignment>;
  teachingAssignmentHistory: TeachingAssignmentHistoryEntry[];
  learningPlans: Record<string, AssignmentLearningPlan>;
  timetables: Record<string, SchoolTimetableConfig>;
  scheduleChangeRequests: Record<string, ScheduleChangeRequest>;
  scheduleNotifications: ScheduleNotificationItem[];
}> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const subjectsPath = `schools/${schoolId}/subjects`;
  const studentsPath = `schools/${schoolId}/students`;
  const gradesPath = `schools/${schoolId}/grades`;
  const notesPath = `schools/${schoolId}/notes`;
  const attendancePath = `schools/${schoolId}/attendance`;
  const schedulesPath = `schools/${schoolId}/schedules`;
  const subjectAttendancePath = `schools/${schoolId}/subjectAttendanceSessions`;
  const classSettingsPath = `schools/${schoolId}/classSettings`;
  const assignmentsPath = `schools/${schoolId}/teachingAssignments`;
  const assignmentHistoryPath = `schools/${schoolId}/teachingAssignmentHistory`;
  const learningPlansPath = `schools/${schoolId}/learningPlans`;
  const timetablesPath = `schools/${schoolId}/timetables`;
  const scheduleRequestsPath = `schools/${schoolId}/scheduleChangeRequests`;
  const scheduleNotificationsPath = `schools/${schoolId}/scheduleNotifications`;

  const subjectRows: Array<{ sortOrder: number; subject: SubjectInfo }> = [];
  const students: Student[] = [];
  const grades: Record<string, StudentSubjectGrade> = {};
  const notes: Record<string, StudentRaporNote> = {};
  const attendanceLogs: Record<string, ClassAttendanceSession> = {};
  const schedules: Record<string, TeachingSchedule> = {};
  const subjectAttendanceSessions: Record<string, SubjectAttendanceSession> = {};
  const classSettingsOverrides: Record<RombelId, Partial<ClassProfile>> = {};
  const teachingAssignments: Record<string, TeachingAssignment> = {};
  const teachingAssignmentHistory: TeachingAssignmentHistoryEntry[] = [];
  const learningPlans: Record<string, AssignmentLearningPlan> = {};
  const timetables: Record<string, SchoolTimetableConfig> = {};

  try {
    const subSnap = await getDocs(query(collection(db, subjectsPath), limit(100)));
    subSnap.forEach((docSnap) => {
      const d = docSnap.data();
      const rombels = Array.isArray(d.rombels)
        ? d.rombels.filter((r): r is RombelId => isValidRombelId(r))
        : [];
      const tpLabels = Array.isArray(d.tpLabels)
        ? d.tpLabels.map((l) => String(l || '').slice(0, 80))
        : [];
      const tpCount = clampTpCount(typeof d.tpCount === 'number' ? d.tpCount : 4);
      const slmCount = clampSlmCount(typeof d.slmCount === 'number' ? d.slmCount : 2);
      const tpKktpCounts = normalizeTpKktpCounts(d.tpKktpCounts, tpCount);
      const tpKktpLabels = normalizeTpKktpLabels(d.tpKktpLabels, tpCount, tpKktpCounts, undefined, {
        trim: true,
        omitEmpty: true,
      });
      const gradeConfigs = normalizeGradeConfigs(
        d.gradeConfigs,
        tpCount,
        slmCount,
        tpLabels,
        tpKktpCounts,
        tpKktpLabels,
      );
      const defaultMatch = SUBJECTS.find((s) => s.id === docSnap.id);
      subjectRows.push({
        sortOrder: typeof d.sortOrder === 'number' ? d.sortOrder : 99,
        subject: {
          id: docSnap.id,
          code: String(d.code || docSnap.id.toUpperCase()).slice(0, 16),
          ...(typeof d.referenceCode === 'string' && d.referenceCode.trim()
            ? { referenceCode: d.referenceCode.trim().toUpperCase().slice(0, 40) }
            : {}),
          ...(Array.isArray(d.previousReferenceCodes) && d.previousReferenceCodes.length > 0
            ? { previousReferenceCodes: d.previousReferenceCodes.map((c) => String(c)) }
            : {}),
          name: String(d.name || docSnap.id).slice(0, 100),
          shortName: String(d.shortName || d.name || docSnap.id).slice(0, 40),
          ...(typeof d.group === 'string' ? { group: d.group as SubjectGroup } : {}),
          jenjang: 'SD',
          ...(typeof d.curriculum === 'string' && d.curriculum.trim()
            ? { curriculum: d.curriculum.trim().slice(0, 80) }
            : {}),
          ...(typeof d.jpPerWeek === 'number' && Number.isFinite(d.jpPerWeek)
            ? { jpPerWeek: Math.max(1, Math.min(20, Math.round(d.jpPerWeek))) }
            : {}),
          isActive: typeof d.isActive === 'boolean' ? d.isActive : true,
          ...(typeof d.description === 'string' && d.description.trim()
            ? { description: d.description.trim().slice(0, 600) }
            : {}),
          ...(typeof d.officialReferenceCode === 'string' && d.officialReferenceCode.trim()
            ? { officialReferenceCode: d.officialReferenceCode.trim().slice(0, 40) }
            : {}),
          ...(typeof d.cpReference === 'string' && d.cpReference.trim()
            ? { cpReference: d.cpReference.trim().slice(0, 1500) }
            : {}),
            teacherName:
              typeof d.teacherName === 'string'
                ? d.teacherName.trim().slice(0, 100)
                : defaultMatch?.teacherName || '',
            authorId: typeof d.authorId === 'string' ? d.authorId : undefined,
            kkm: clampSubjectKkm(typeof d.kkm === 'number' ? d.kkm : undefined, 70),
            rombels: rombels.length > 0 ? rombels : ALL_ROMBELS,
          tpCount,
          slmCount,
          tpLabels,
          tpKktpCounts,
          ...(Object.keys(tpKktpLabels).length > 0 ? { tpKktpLabels } : {}),
          ...(gradeConfigs ? { gradeConfigs } : {}),
        },
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, subjectsPath);
  }

  subjectRows.sort((a, b) => a.sortOrder - b.sortOrder);
  const subjects = subjectRows.map((r) => r.subject);

  try {
    const sSnap = await getDocs(query(collection(db, studentsPath), limit(2000)));
    sSnap.forEach((docSnap) => {
      const d = docSnap.data();
      students.push({
        id: docSnap.id,
        ...(typeof d.referenceCode === 'string' && d.referenceCode.trim()
          ? { referenceCode: d.referenceCode.trim().toUpperCase().slice(0, 40) }
          : {}),
        ...(Array.isArray(d.previousReferenceCodes) && d.previousReferenceCodes.length > 0
          ? { previousReferenceCodes: d.previousReferenceCodes.map((c) => String(c)) }
          : {}),
        nis: String(d.nis || ''),
        ...(typeof d.nik === 'string' && d.nik ? { nik: d.nik } : {}),
        name: String(d.name || ''),
        gender: d.gender === 'L' ? 'L' : 'P',
        rombel: (d.rombel || '1A') as RombelId,
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, studentsPath);
  }

  const assignedSubjectIds = options?.assignedSubjectIds;
  const authorUid = options?.authorUid;
  const shouldScopeGrades = Array.isArray(assignedSubjectIds);
  const scopedSubjectIds = shouldScopeGrades
    ? Array.from(
        new Set([
          ...(assignedSubjectIds || []),
          ...(authorUid ? subjects.filter((s) => s.authorId === authorUid).map((s) => s.id) : []),
        ]),
      )
    : [];

  const mapGradeDoc = (docId: string, d: Record<string, unknown>) => {
    const formative: FormativeScores = {
      tp1: clampScore(d.tp1 as number | null | undefined),
      tp2: clampScore(d.tp2 as number | null | undefined),
      tp3: clampScore(d.tp3 as number | null | undefined),
      tp4: clampScore(d.tp4 as number | null | undefined),
    };
    for (let i = 5; i <= 10; i++) {
      const key = `tp${i}` as `tp${number}`;
      if (key in d && d[key] !== undefined) {
        formative[key] = clampScore(d[key] as number | null | undefined);
      }
    }

    const summative: SummativeScores = {
      slm1: clampScore(d.slm1 as number | null | undefined),
      slm2: clampScore(d.slm2 as number | null | undefined),
      sas: clampScore(d.sas as number | null | undefined),
    };
    for (let i = 3; i <= 8; i++) {
      const key = `slm${i}` as `slm${number}`;
      if (key in d && d[key] !== undefined) {
        summative[key] = clampScore(d[key] as number | null | undefined);
      }
    }

    const attSakit = typeof d.sakit === 'number' ? d.sakit : undefined;
    const attIjin = typeof d.ijin === 'number' ? d.ijin : undefined;
    const attAlfa = typeof d.alfa === 'number' ? d.alfa : undefined;

    const kktpScores = sanitizeKktpScores(d.kktpScores);
    grades[docId] = {
      id: docId,
      studentId: String(d.studentId || ''),
      rombel: (d.rombel || '1A') as RombelId,
      subjectId: String(d.subjectId || ''),
      semester: d.semester === '2' ? '2' : '1',
      attendance: {
        sakit: clampAttendanceCount(attSakit),
        ijin: clampAttendanceCount(attIjin),
        alfa: clampAttendanceCount(attAlfa),
      },
      participation: {
        keaktifan: clampScore(d.keaktifan as number | null | undefined),
        sikap: clampScore(d.sikap as number | null | undefined),
      },
      formative,
      ...(kktpScores ? { kktpScores } : {}),
      summative,
      customDescription: typeof d.customDescription === 'string' ? d.customDescription : '',
    };
  };

  if (!shouldScopeGrades) {
    try {
      const gSnap = await getDocs(query(collection(db, gradesPath), limit(5000)));
      gSnap.forEach((docSnap) => {
        mapGradeDoc(docSnap.id, docSnap.data());
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, gradesPath);
    }
  } else if (scopedSubjectIds.length > 0) {
    for (const sid of scopedSubjectIds) {
      const cleanSid = sanitizeSubjectId(sid);
      try {
        const gSnap = await getDocs(
          query(collection(db, gradesPath), where('subjectId', '==', cleanSid), limit(2500)),
        );
        gSnap.forEach((docSnap) => {
          mapGradeDoc(docSnap.id, docSnap.data());
        });
      } catch (error) {
        console.warn(`Gagal memuat nilai mapel ${cleanSid}:`, error);
      }
    }
  }

  if (!shouldScopeGrades || scopedSubjectIds.length > 0) {
    try {
      const nSnap = await getDocs(query(collection(db, notesPath), limit(2000)));
      nSnap.forEach((docSnap) => {
        const d = docSnap.data();
        notes[docSnap.id] = {
          id: docSnap.id,
          ...(typeof d.referenceCode === 'string' && d.referenceCode.trim()
            ? { referenceCode: d.referenceCode.trim().toUpperCase().slice(0, 40) }
            : {}),
          studentId: String(d.studentId || ''),
          rombel: (d.rombel || '1A') as RombelId,
          semester: d.semester === '2' ? '2' : '1',
          catatanWali: String(d.catatanWali || ''),
          ekstrakurikuler: String(d.ekstrakurikuler || ''),
          predikatEkskul: String(d.predikatEkskul || ''),
          ...(d.publishedMethodSnapshots && typeof d.publishedMethodSnapshots === 'object'
            ? {
                publishedMethodSnapshots:
                  d.publishedMethodSnapshots as StudentRaporNote['publishedMethodSnapshots'],
              }
            : {}),
        };
      });
    } catch (error) {
      if (!shouldScopeGrades) {
        handleFirestoreError(error, OperationType.LIST, notesPath);
      }
      console.warn('Catatan rapor dilewati:', error);
    }
  }

  const homeroomRombels = Array.isArray(options?.homeroomRombels)
    ? Array.from(new Set(options.homeroomRombels.filter(isValidRombelId)))
    : [];
  const isAdminActor = Boolean(options?.isAdmin || !shouldScopeGrades);

  // Scoped Class Attendance loading:
  // Admin loads all; Wali Kelas loads ONLY their own homeroomRombels via `where('rombel', 'in', ...)`;
  // pure Subject Teachers skip `/attendance` completely.
  const mapAttendanceDoc = (docId: string, d: Record<string, unknown>) => {
    const normalized = normalizeClassAttendanceSession(
      {
        id: docId,
        ...(typeof d.referenceCode === 'string' && d.referenceCode.trim()
          ? { referenceCode: d.referenceCode.trim().toUpperCase().slice(0, 40) }
          : {}),
        rombel: typeof d.rombel === 'string' ? d.rombel : '',
        semester: d.semester === '2' ? '2' : '1',
        academicYear: typeof d.academicYear === 'string' ? d.academicYear : undefined,
        date: typeof d.date === 'string' ? d.date : '',
        records: d.records as ClassAttendanceSession['records'],
        authorId: typeof d.authorId === 'string' ? d.authorId : undefined,
        updatedAt: firestoreTimestampToIso(d.updatedAt),
        updatedBy: typeof d.updatedBy === 'string' ? d.updatedBy : undefined,
      },
      docId,
    );
    if (normalized) {
      attendanceLogs[normalized.id] = normalized;
    }
  };

  if (isAdminActor) {
    try {
      const attSnap = await getDocs(query(collection(db, attendancePath), limit(1000)));
      attSnap.forEach((docSnap) => mapAttendanceDoc(docSnap.id, docSnap.data()));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, attendancePath);
    }
  } else if (homeroomRombels.length > 0) {
    for (let i = 0; i < homeroomRombels.length; i += 10) {
      const chunk = homeroomRombels.slice(i, i + 10);
      try {
        const attSnap = await getDocs(
          query(collection(db, attendancePath), where('rombel', 'in', chunk), limit(1000)),
        );
        attSnap.forEach((docSnap) => mapAttendanceDoc(docSnap.id, docSnap.data()));
      } catch (error) {
        console.warn('Data absensi kelas wali kelas dilewati:', error);
      }
    }
  }

  // Scoped Teaching Schedules loading
  const mapScheduleDoc = (docId: string, d: Record<string, unknown>) => {
    const normalized = normalizeTeachingSchedule(
      {
        id: docId,
        ...(typeof d.referenceCode === 'string' && d.referenceCode.trim()
          ? { referenceCode: d.referenceCode.trim().toUpperCase().slice(0, 40) }
          : {}),
        rombel: typeof d.rombel === 'string' ? d.rombel : '',
        subjectId: typeof d.subjectId === 'string' ? d.subjectId : '',
        teacherUid: typeof d.teacherUid === 'string' ? d.teacherUid : '',
        teacherName: typeof d.teacherName === 'string' ? d.teacherName : '',
        dayOfWeek: typeof d.dayOfWeek === 'number' ? (d.dayOfWeek as TeachingSchedule['dayOfWeek']) : 1,
        startTime: typeof d.startTime === 'string' ? d.startTime : '07:30',
        endTime: typeof d.endTime === 'string' ? d.endTime : '08:40',
        semester: d.semester === '2' ? '2' : '1',
        academicYear: typeof d.academicYear === 'string' ? d.academicYear : '2025/2026',
        effectiveFrom: typeof d.effectiveFrom === 'string' ? d.effectiveFrom : undefined,
        effectiveTo: typeof d.effectiveTo === 'string' ? d.effectiveTo : undefined,
        isActive: d.isActive !== false,
        notes: typeof d.notes === 'string' ? d.notes : undefined,
        authorId: typeof d.authorId === 'string' ? d.authorId : undefined,
        updatedBy: typeof d.updatedBy === 'string' ? d.updatedBy : undefined,
        createdAt: firestoreTimestampToIso(d.createdAt),
        updatedAt: firestoreTimestampToIso(d.updatedAt),
      },
      docId,
    );
    if (normalized) {
      schedules[normalized.id] = normalized;
    }
  };

  if (isAdminActor) {
    try {
      const schSnap = await getDocs(query(collection(db, schedulesPath), limit(500)));
      schSnap.forEach((docSnap) => mapScheduleDoc(docSnap.id, docSnap.data()));
    } catch (error) {
      console.warn('Data jadwal mengajar dilewati:', error);
    }
  } else {
    if (authorUid) {
      try {
        const schSnap = await getDocs(
          query(collection(db, schedulesPath), where('teacherUid', '==', authorUid), limit(300)),
        );
        schSnap.forEach((docSnap) => mapScheduleDoc(docSnap.id, docSnap.data()));
      } catch (error) {
        console.warn('Jadwal mengajar guru dilewati:', error);
      }
    }
    if (homeroomRombels.length > 0) {
      for (let i = 0; i < homeroomRombels.length; i += 10) {
        const chunk = homeroomRombels.slice(i, i + 10);
        try {
          const schSnap = await getDocs(
            query(collection(db, schedulesPath), where('rombel', 'in', chunk), limit(300)),
          );
          schSnap.forEach((docSnap) => mapScheduleDoc(docSnap.id, docSnap.data()));
        } catch (error) {
          console.warn('Jadwal kelas wali dilewati:', error);
        }
      }
    }
  }

  // Scoped Subject Attendance Sessions loading
  const mapSubjectSessionDoc = (docId: string, d: Record<string, unknown>) => {
    const normalized = normalizeSubjectAttendanceSession(
      {
        id: docId,
        ...(typeof d.referenceCode === 'string' && d.referenceCode.trim()
          ? { referenceCode: d.referenceCode.trim().toUpperCase().slice(0, 40) }
          : {}),
        rombel: typeof d.rombel === 'string' ? d.rombel : '',
        subjectId: typeof d.subjectId === 'string' ? d.subjectId : '',
        scheduleId: typeof d.scheduleId === 'string' ? d.scheduleId : '',
        teacherUid: typeof d.teacherUid === 'string' ? d.teacherUid : '',
        teacherName: typeof d.teacherName === 'string' ? d.teacherName : '',
        semester: d.semester === '2' ? '2' : '1',
        academicYear: typeof d.academicYear === 'string' ? d.academicYear : '2025/2026',
        date: typeof d.date === 'string' ? d.date : '',
        dayOfWeek: typeof d.dayOfWeek === 'number' ? (d.dayOfWeek as SubjectAttendanceSession['dayOfWeek']) : undefined,
        startTime: typeof d.startTime === 'string' ? d.startTime : undefined,
        endTime: typeof d.endTime === 'string' ? d.endTime : undefined,
        status:
          d.status === 'locked'
            ? 'locked'
            : d.status === 'draft'
              ? 'draft'
              : 'submitted',
        records: d.records as SubjectAttendanceSession['records'],
        authorId: typeof d.authorId === 'string' ? d.authorId : undefined,
        updatedAt: firestoreTimestampToIso(d.updatedAt),
        updatedBy: typeof d.updatedBy === 'string' ? d.updatedBy : undefined,
      },
      docId,
    );
    if (normalized) {
      subjectAttendanceSessions[normalized.id] = normalized;
    }
  };

  if (isAdminActor) {
    try {
      const subAttSnap = await getDocs(query(collection(db, subjectAttendancePath), limit(2000)));
      subAttSnap.forEach((docSnap) => mapSubjectSessionDoc(docSnap.id, docSnap.data()));
    } catch (error) {
      console.warn('Data absensi mata pelajaran dilewati:', error);
    }
  } else {
    if (authorUid) {
      try {
        const subAttSnap = await getDocs(
          query(
            collection(db, subjectAttendancePath),
            where('teacherUid', '==', authorUid),
            limit(1000),
          ),
        );
        subAttSnap.forEach((docSnap) => mapSubjectSessionDoc(docSnap.id, docSnap.data()));
      } catch (error) {
        console.warn('Absensi mapel guru dilewati:', error);
      }
    }
    if (homeroomRombels.length > 0) {
      for (let i = 0; i < homeroomRombels.length; i += 10) {
        const chunk = homeroomRombels.slice(i, i + 10);
        try {
          const subAttSnap = await getDocs(
            query(
              collection(db, subjectAttendancePath),
              where('rombel', 'in', chunk),
              limit(1000),
            ),
          );
          subAttSnap.forEach((docSnap) => mapSubjectSessionDoc(docSnap.id, docSnap.data()));
        } catch (error) {
          console.warn('Absensi mapel kelas wali dilewati:', error);
        }
      }
    }
  }

  // Class settings overrides (editable by Wali Kelas for own rombel)
  try {
    const csSnap = await getDocs(query(collection(db, classSettingsPath), limit(100)));
    csSnap.forEach((docSnap) => {
      const d = docSnap.data();
      if (!isValidRombelId(docSnap.id)) return;
      classSettingsOverrides[docSnap.id] = {
        ...(typeof d.assistantTeacher === 'string'
          ? { assistantTeacher: d.assistantTeacher.trim().slice(0, 100) }
          : {}),
        ...(typeof d.room === 'string' ? { room: d.room.trim().slice(0, 60) } : {}),
        ...(typeof d.capacity === 'number' && Number.isFinite(d.capacity)
          ? { capacity: Math.max(1, Math.min(100, Math.round(d.capacity))) }
          : {}),
        ...(typeof d.notes === 'string' ? { notes: d.notes.trim().slice(0, 500) } : {}),
      };
    });
  } catch (error) {
    console.warn('Pengaturan kelas tambahan dilewati:', error);
  }

  // Teaching Assignments (Admin loads all; teacher loads own only)
  try {
    const asgQuery = options?.isAdmin
      ? query(collection(db, assignmentsPath), limit(500))
      : authorUid
        ? query(collection(db, assignmentsPath), where('teacherUid', '==', authorUid), limit(200))
        : null;
    if (asgQuery) {
      const asgSnap = await getDocs(asgQuery);
      asgSnap.forEach((docSnap) => {
        const d = docSnap.data();
        if (!d.teacherUid || !d.subjectId || !isValidRombelId(d.rombel)) return;
        teachingAssignments[docSnap.id] = {
          id: docSnap.id,
          ...(typeof d.referenceCode === 'string' && d.referenceCode.trim()
            ? { referenceCode: d.referenceCode.trim().toUpperCase().slice(0, 40) }
            : {}),
          teacherUid: String(d.teacherUid),
          teacherName: String(d.teacherName || ''),
          subjectId: String(d.subjectId),
          rombel: d.rombel,
          curriculum: String(d.curriculum || 'Kurikulum Merdeka'),
          academicYear: String(d.academicYear || '2025/2026'),
          semester: d.semester === '2' ? '2' : '1',
          ...(typeof d.jpPerWeek === 'number' ? { jpPerWeek: d.jpPerWeek } : {}),
          status:
            d.status === 'inactive' || d.status === 'ended' ? d.status : 'active',
          startDate: String(d.startDate || ''),
          ...(typeof d.endDate === 'string' && d.endDate ? { endDate: d.endDate } : {}),
          assignedByUid: String(d.assignedByUid || ''),
          assignedByName: String(d.assignedByName || ''),
          allowCoTeaching: Boolean(d.allowCoTeaching),
          ...(typeof d.notes === 'string' && d.notes ? { notes: d.notes } : {}),
          createdAt: firestoreTimestampToIso(d.createdAt),
          updatedAt: firestoreTimestampToIso(d.updatedAt),
        };
      });
    }
  } catch (error) {
    console.warn('Penugasan mata pelajaran dilewati:', error);
  }

  // Teaching Assignment History
  try {
    const histQuery = options?.isAdmin
      ? query(collection(db, assignmentHistoryPath), limit(300))
      : authorUid
        ? query(
            collection(db, assignmentHistoryPath),
            where('newTeacherUid', '==', authorUid),
            limit(100),
          )
        : null;
    if (histQuery) {
      const histSnap = await getDocs(histQuery);
      histSnap.forEach((docSnap) => {
        const d = docSnap.data();
        teachingAssignmentHistory.push({
          id: docSnap.id,
          assignmentId: String(d.assignmentId || ''),
          action: (d.action as TeachingAssignmentHistoryAction) || 'updated',
          subjectId: String(d.subjectId || ''),
          subjectName: String(d.subjectName || d.subjectId || ''),
          rombel: String(d.rombel || ''),
          academicYear: String(d.academicYear || ''),
          semester: d.semester === '2' ? '2' : '1',
          ...(typeof d.previousTeacherUid === 'string'
            ? { previousTeacherUid: d.previousTeacherUid }
            : {}),
          ...(typeof d.previousTeacherName === 'string'
            ? { previousTeacherName: d.previousTeacherName }
            : {}),
          ...(typeof d.newTeacherUid === 'string' ? { newTeacherUid: d.newTeacherUid } : {}),
          ...(typeof d.newTeacherName === 'string' ? { newTeacherName: d.newTeacherName } : {}),
          actorUid: String(d.actorUid || ''),
          actorName: String(d.actorName || ''),
          summary: String(d.summary || ''),
          createdAt: firestoreTimestampToIso(d.createdAt) || new Date().toISOString(),
        });
      });
      teachingAssignmentHistory.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
  } catch (error) {
    console.warn('Riwayat penugasan dilewati:', error);
  }

  // Assignment-Scoped Learning Plans (TP, KKTP, Materi, ATP & Grading Method Config)
  try {
    const parseLpDoc = (docSnap: { id: string; data: () => Record<string, unknown> }) => {
      const d = docSnap.data();
      if (!d.assignmentId || !d.subjectId || !isValidRombelId(d.rombel)) return;
      learningPlans[docSnap.id] = {
        id: docSnap.id,
        assignmentId: String(d.assignmentId),
        subjectId: String(d.subjectId),
        rombel: d.rombel,
        teacherUid: String(d.teacherUid || ''),
        curriculum: String(d.curriculum || 'Kurikulum Merdeka'),
        academicYear: String(d.academicYear || '2025/2026'),
        semester: d.semester === '2' ? '2' : '1',
        slmCount: clampSlmCount(typeof d.slmCount === 'number' ? d.slmCount : 2),
        ...(typeof d.kkmOverride === 'number'
          ? { kkmOverride: clampSubjectKkm(d.kkmOverride, 70) }
          : {}),
        learningTargets: Array.isArray(d.learningTargets) ? d.learningTargets : [],
        learningResources: Array.isArray(d.learningResources) ? d.learningResources : [],
        ...(d.gradingMethodConfig && typeof d.gradingMethodConfig === 'object'
          ? {
              gradingMethodConfig:
                d.gradingMethodConfig as AssignmentLearningPlan['gradingMethodConfig'],
            }
          : {}),
        history: Array.isArray(d.history) ? d.history : [],
        updatedAt: firestoreTimestampToIso(d.updatedAt),
        updatedBy: typeof d.updatedBy === 'string' ? d.updatedBy : undefined,
      };
    };

    if (options?.isAdmin) {
      const lpSnap = await getDocs(query(collection(db, learningPlansPath), limit(500)));
      lpSnap.forEach(parseLpDoc);
    } else {
      if (authorUid) {
        const teacherLpSnap = await getDocs(
          query(collection(db, learningPlansPath), where('teacherUid', '==', authorUid), limit(200)),
        );
        teacherLpSnap.forEach(parseLpDoc);
      }
      // Homeroom teachers read learningPlans for their homeroom classes (read-only) so rapor matches subject teachers' methods
      for (const hr of homeroomRombels.slice(0, 10)) {
        try {
          const hrSnap = await getDocs(
            query(collection(db, learningPlansPath), where('rombel', '==', hr), limit(100)),
          );
          hrSnap.forEach(parseLpDoc);
        } catch {
          // ignore if rules not deployed yet
        }
      }
    }
  } catch (error) {
    console.warn('Perangkat pembelajaran (TP/KKTP) dilewati:', error);
  }

  // School Timetables (readable by all verified school members)
  try {
    const ttSnap = await getDocs(query(collection(db, timetablesPath), limit(20)));
    ttSnap.forEach((docSnap) => {
      const d = docSnap.data();
      if (!d.academicYear || !Array.isArray(d.periods)) return;
      timetables[docSnap.id] = {
        id: docSnap.id,
        academicYear: String(d.academicYear),
        semester: d.semester === '2' ? '2' : '1',
        ...(typeof d.status === 'string' ? { status: d.status as SchoolTimetableConfig['status'] } : {}),
        ...(typeof d.version === 'number' ? { version: d.version } : {}),
        ...(typeof d.publishedAt === 'string' ? { publishedAt: d.publishedAt } : {}),
        ...(typeof d.publishedBy === 'string' ? { publishedBy: d.publishedBy } : {}),
        ...(typeof d.publishedByName === 'string' ? { publishedByName: d.publishedByName } : {}),
        ...(typeof d.publicationNotes === 'string' ? { publicationNotes: d.publicationNotes } : {}),
        ...(Array.isArray(d.publications) ? { publications: d.publications } : {}),
        meta:
          d.meta && typeof d.meta === 'object'
            ? {
                wakaKurikulumName: String(d.meta.wakaKurikulumName || ''),
                ...(d.meta.wakaKurikulumNip
                  ? { wakaKurikulumNip: String(d.meta.wakaKurikulumNip) }
                  : {}),
                scheduleDate: String(d.meta.scheduleDate || ''),
                ...(d.meta.district ? { district: String(d.meta.district) } : {}),
                ...(d.meta.regency ? { regency: String(d.meta.regency) } : {}),
              }
            : { wakaKurikulumName: '', scheduleDate: '' },
        activeDays: Array.isArray(d.activeDays) ? d.activeDays : [1, 2, 3, 4, 5, 6],
        periods: d.periods,
        ...(d.dayPeriodOverrides && typeof d.dayPeriodOverrides === 'object'
          ? { dayPeriodOverrides: d.dayPeriodOverrides }
          : {}),
        ...(Array.isArray(d.rooms) ? { rooms: d.rooms } : {}),
        ...(d.teacherAvailability && typeof d.teacherAvailability === 'object'
          ? { teacherAvailability: d.teacherAvailability }
          : {}),
        curriculumTargetJp:
          d.curriculumTargetJp && typeof d.curriculumTargetJp === 'object'
            ? d.curriculumTargetJp
            : {},
        teacherLoads: Array.isArray(d.teacherLoads) ? d.teacherLoads : [],
        cells: d.cells && typeof d.cells === 'object' ? d.cells : {},
        ...(Array.isArray(d.substitutions) ? { substitutions: d.substitutions } : {}),
        ...(Array.isArray(d.cancellations) ? { cancellations: d.cancellations } : {}),
        ...(Array.isArray(d.changeLogs) ? { changeLogs: d.changeLogs } : {}),
        ...(d.teacherCodeMap && typeof d.teacherCodeMap === 'object'
          ? { teacherCodeMap: d.teacherCodeMap }
          : {}),
        ...(d.subjectCodeMap && typeof d.subjectCodeMap === 'object'
          ? { subjectCodeMap: d.subjectCodeMap }
          : {}),
        updatedAt: firestoreTimestampToIso(d.updatedAt),
        updatedBy: typeof d.updatedBy === 'string' ? d.updatedBy : undefined,
      };
    });
  } catch (error) {
    console.warn('Matriks jadwal pelajaran dilewati:', error);
  }

  // Schedule Change Requests (Admin reads all; Teacher reads own via where requesterUid == uid)
  const scheduleChangeRequests: Record<string, ScheduleChangeRequest> = {};
  try {
    const reqQuery = isAdminActor
      ? query(collection(db, scheduleRequestsPath), limit(200))
      : options?.authorUid
        ? query(
            collection(db, scheduleRequestsPath),
            where('requesterUid', '==', options.authorUid),
            limit(100),
          )
        : null;
    if (reqQuery) {
      const reqSnap = await getDocs(reqQuery);
      reqSnap.forEach((docSnap) => {
        const d = docSnap.data();
        if (!d.requesterUid || !d.sourceCellKey) return;
        scheduleChangeRequests[docSnap.id] = {
          id: docSnap.id,
          timetableId: String(d.timetableId || ''),
          academicYear: String(d.academicYear || '2025/2026'),
          semester: d.semester === '2' ? '2' : '1',
          requesterUid: String(d.requesterUid),
          requesterName: String(d.requesterName || ''),
          requestType: d.requestType || 'reschedule',
          sourceCellKey: String(d.sourceCellKey),
          sourceDay: Number(d.sourceDay || 1) as ScheduleChangeRequest['sourceDay'],
          sourcePeriodNo: Number(d.sourcePeriodNo || 1),
          sourceRombel: String(d.sourceRombel || '1A') as RombelId,
          subjectId: String(d.subjectId || ''),
          ...(d.proposedDay ? { proposedDay: Number(d.proposedDay) as ScheduleChangeRequest['sourceDay'] } : {}),
          ...(d.proposedPeriodNo ? { proposedPeriodNo: Number(d.proposedPeriodNo) } : {}),
          ...(d.proposedRoomId ? { proposedRoomId: String(d.proposedRoomId) } : {}),
          ...(d.proposedRoomName ? { proposedRoomName: String(d.proposedRoomName) } : {}),
          ...(d.targetTeacherUid ? { targetTeacherUid: String(d.targetTeacherUid) } : {}),
          ...(d.targetTeacherName ? { targetTeacherName: String(d.targetTeacherName) } : {}),
          reason: String(d.reason || ''),
          status: d.status || 'pending',
          ...(d.reviewedBy ? { reviewedBy: String(d.reviewedBy) } : {}),
          ...(d.reviewedByName ? { reviewedByName: String(d.reviewedByName) } : {}),
          ...(d.reviewNote ? { reviewNote: String(d.reviewNote) } : {}),
          createdAt: firestoreTimestampToIso(d.createdAt) || new Date().toISOString(),
          updatedAt: firestoreTimestampToIso(d.updatedAt),
        };
      });
    }
  } catch (error) {
    console.warn('Permintaan perubahan jadwal dilewati:', error);
  }

  // Schedule Notifications (Admin reads all; Teacher reads 'all' + own uid)
  const scheduleNotifMap = new Map<string, ScheduleNotificationItem>();
  const collectNotifSnap = (snap: Awaited<ReturnType<typeof getDocs>>) => {
    snap.forEach((docSnap) => {
      const d = docSnap.data() as Record<string, unknown>;
      if (!d.title) return;
      scheduleNotifMap.set(docSnap.id, {
        id: docSnap.id,
        timetableId: String(d.timetableId || ''),
        academicYear: String(d.academicYear || '2025/2026'),
        semester: d.semester === '2' ? '2' : '1',
        recipientUid: String(d.recipientUid || 'all'),
        type: (d.type as ScheduleNotificationItem['type']) || 'changed',
        title: String(d.title || ''),
        message: String(d.message || ''),
        ...(typeof d.relatedCellKey === 'string' ? { relatedCellKey: d.relatedCellKey } : {}),
        createdBy: String(d.createdBy || ''),
        createdAt: firestoreTimestampToIso(d.createdAt) || new Date().toISOString(),
        readByUids: Array.isArray(d.readByUids) ? (d.readByUids as string[]) : [],
      });
    });
  };
  try {
    if (isAdminActor) {
      collectNotifSnap(await getDocs(query(collection(db, scheduleNotificationsPath), limit(100))));
    } else if (options?.authorUid) {
      const [allSnap, mineSnap] = await Promise.all([
        getDocs(query(collection(db, scheduleNotificationsPath), where('recipientUid', '==', 'all'), limit(50))),
        getDocs(query(collection(db, scheduleNotificationsPath), where('recipientUid', '==', options.authorUid), limit(50))),
      ]);
      collectNotifSnap(allSnap);
      collectNotifSnap(mineSnap);
    }
  } catch (error) {
    console.warn('Notifikasi jadwal dilewati:', error);
  }
  const scheduleNotifications = Array.from(scheduleNotifMap.values()).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );

  return {
    subjects,
    students: sortStudentsAlphabetically(students),
    grades,
    notes,
    attendanceLogs,
    schedules,
    subjectAttendanceSessions,
    classSettingsOverrides,
    teachingAssignments,
    teachingAssignmentHistory,
    learningPlans,
    timetables,
    scheduleChangeRequests,
    scheduleNotifications,
  };
}

export async function saveCloudSubjects(
  targetSchoolIdRaw: string,
  subjects: SubjectInfo[],
  ownedByUid?: string,
  _assignedSubjectIds?: string[],
): Promise<void> {
  // Enforce centralized Master Subject authority: regular teachers cannot mutate master subjects.
  if (ownedByUid) {
    throw new Error(
      'Akses ditolak: Master mata pelajaran hanya dapat dibuat, diubah, atau dihapus oleh Operator/Admin Sekolah. Guru mengelola TP dan KKTP melalui halaman Mata Pelajaran Saya.',
    );
  }
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const actorUid = requireVerifiedActorUid();
  const subjectsPath = `schools/${schoolId}/subjects`;

  const existingAuthorMap = new Map<string, string>();
  try {
    const existingSnap = await getDocs(query(collection(db, subjectsPath), limit(100)));
    existingSnap.docs.forEach((d) => {
      existingAuthorMap.set(d.id, String(d.data().authorId || ''));
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, subjectsPath);
  }

  const targetIds = new Set<string>();

  for (let idx = 0; idx < subjects.length; idx++) {
    const sub = subjects[idx];
    const subjectId = sanitizeSubjectId(sub.id);
    targetIds.add(subjectId);

    const docPath = `${subjectsPath}/${subjectId}`;
    const ref = doc(db, 'schools', schoolId, 'subjects', subjectId);

    const effectiveRombels = getEffectiveRombelsForSubject(sub).slice(0, 60);
    const safeRombels = effectiveRombels.length > 0 ? effectiveRombels : ALL_ROMBELS;
    const tpCount = clampTpCount(sub.tpCount);
    const slmCount = clampSlmCount(sub.slmCount);
    const tpLabels = Array.from({ length: tpCount }, (_, i) => {
      const lbl = sub.tpLabels?.[i]?.trim();
      return (lbl || `Tujuan Pembelajaran ${i + 1}`).slice(0, 80);
    });
    const tpKktpCounts = normalizeTpKktpCounts(sub.tpKktpCounts, tpCount);
    const tpKktpLabels = normalizeTpKktpLabels(sub.tpKktpLabels, tpCount, tpKktpCounts, undefined, {
      trim: true,
      omitEmpty: true,
    });

    const normalizedGradeConfigs = normalizeGradeConfigs(
      sub.gradeConfigs,
      tpCount,
      slmCount,
      tpLabels,
      tpKktpCounts,
      tpKktpLabels,
    );
    const firestoreGradeConfigs: Record<string, SubjectGradeConfig> = {};
    if (normalizedGradeConfigs) {
      for (const lvl of [1, 2, 3, 4, 5, 6] as GradeLevel[]) {
        const cfg = normalizedGradeConfigs[lvl];
        if (cfg) {
          firestoreGradeConfigs[String(lvl)] = cfg;
        }
      }
    }

    const basePayload: Record<string, unknown> = {
      code: (sub.code.trim() || `MP${idx + 1}`).toUpperCase().slice(0, 16),
      ...(sub.referenceCode?.trim()
        ? { referenceCode: sub.referenceCode.trim().toUpperCase().slice(0, 40) }
        : {}),
      ...(Array.isArray(sub.previousReferenceCodes) && sub.previousReferenceCodes.length > 0
        ? { previousReferenceCodes: sub.previousReferenceCodes.slice(0, 20) }
        : {}),
      name: (sub.name.trim() || 'Mata Pelajaran').slice(0, 100),
      shortName: (sub.shortName.trim() || sub.name.trim() || 'Mapel').slice(0, 40),
      group: sub.group || 'Wajib',
      jenjang: 'SD',
      curriculum: (sub.curriculum || 'Kurikulum Merdeka').trim().slice(0, 80),
      ...(typeof sub.jpPerWeek === 'number' && Number.isFinite(sub.jpPerWeek)
        ? { jpPerWeek: Math.max(1, Math.min(20, Math.round(sub.jpPerWeek))) }
        : {}),
      isActive: sub.isActive !== false,
      description: sub.description?.trim() ? sub.description.trim().slice(0, 600) : null,
      officialReferenceCode: sub.officialReferenceCode?.trim()
        ? sub.officialReferenceCode.trim().slice(0, 40)
        : null,
      cpReference: sub.cpReference?.trim() ? sub.cpReference.trim().slice(0, 1500) : null,
      teacherName: (sub.teacherName || '').trim().slice(0, 100),
      kkm: clampSubjectKkm(sub.kkm, 70),
      rombels: safeRombels,
      tpCount,
      slmCount,
      tpLabels,
      tpKktpCounts,
      tpKktpLabels,
      gradeConfigs: firestoreGradeConfigs,
      sortOrder: Math.max(0, Math.min(200, idx)),
      ...(actorUid ? { updatedBy: actorUid } : {}),
      updatedAt: serverTimestamp(),
    };

    try {
      if (!existingAuthorMap.has(subjectId)) {
        await setDoc(ref, {
          ...basePayload,
          authorId: actorUid,
          createdAt: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, basePayload);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, docPath);
    }
  }

  for (const [oldId] of existingAuthorMap.entries()) {
    if (!targetIds.has(oldId)) {
      const docPath = `${subjectsPath}/${oldId}`;
      try {
        await deleteDoc(doc(db, 'schools', schoolId, 'subjects', oldId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, docPath);
      }
    }
  }
}

export async function saveCloudSchoolSettings(
  targetSchoolIdRaw: string,
  school: SchoolProfile,
  config: GradingConfig,
): Promise<void> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const path = `schools/${schoolId}`;
  const currentUser = auth.currentUser;
  const isOwnerSession = Boolean(currentUser && sanitizeId(currentUser.uid) === schoolId);
  try {
    await updateDoc(doc(db, 'schools', schoolId), {
      ...(isOwnerSession && currentUser?.email
        ? { ownerEmail: currentUser.email.trim().slice(0, 120) }
        : {}),
      ...(isOwnerSession && currentUser?.displayName
        ? { ownerName: currentUser.displayName.trim().slice(0, 100) }
        : {}),
      schoolName: (school.schoolName.trim() || 'Sekolah Dasar').slice(0, 120),
      npsn: school.npsn.slice(0, 32),
      address: school.address.slice(0, 240),
      academicYear: (school.academicYear.trim() || '2025/2026').slice(0, 20),
      ...(school.academicYearCode?.trim()
        ? { academicYearCode: school.academicYearCode.trim().toUpperCase().slice(0, 40) }
        : {}),
      semester: school.semester === '2' ? '2' : '1',
      ...(school.semesterCode?.trim()
        ? { semesterCode: school.semesterCode.trim().toUpperCase().slice(0, 40) }
        : {}),
      headmasterName: school.headmasterName.slice(0, 120),
      headmasterNip: school.headmasterNip.slice(0, 40),
      reportDate: school.reportDate.slice(0, 40),
      hariEfektif: Math.max(1, Math.min(365, Math.round(config.hariEfektif || 100))),
      potonganSakit: Math.max(0, Math.min(20, Math.round(config.potonganSakit || 0))),
      potonganIjin: Math.max(0, Math.min(20, Math.round(config.potonganIjin || 0))),
      potonganAlfa: Math.max(0, Math.min(20, Math.round(config.potonganAlfa || 0))),
      bobotKehadiran: Math.max(0, Math.min(100, Math.round(config.bobotKehadiran || 0))),
      bobotKeaktifan: Math.max(0, Math.min(100, Math.round(config.bobotKeaktifan || 0))),
      bobotSikap: Math.max(0, Math.min(100, Math.round(config.bobotSikap || 0))),
      bobotFormatif: Math.max(0, Math.min(100, Math.round(config.bobotFormatif || 0))),
      bobotSumatif: Math.max(0, Math.min(100, Math.round(config.bobotSumatif || 0))),
      bobotSas: Math.max(0, Math.min(100, Math.round(config.bobotSas || 0))),
      kkm: Math.max(0, Math.min(100, Math.round(config.kkm || 70))),
      ...(config.gradingMethodConfig
        ? {
            gradingMethodConfig: JSON.parse(JSON.stringify(config.gradingMethodConfig)),
          }
        : {}),
      homeroomTeachers: sanitizeHomeroomTeachers(
        syncHomeroomTeachersAndClassProfiles(school).homeroomTeachers,
      ),
      classProfiles: sanitizeClassProfiles(school.classProfiles, school.homeroomTeachers),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveCloudStudent(targetSchoolIdRaw: string, student: Student): Promise<void> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const actorUid = requireVerifiedActorUid();
  const studentId = sanitizeId(student.id);
  const path = `schools/${schoolId}/students/${studentId}`;
  try {
    const ref = doc(db, 'schools', schoolId, 'students', studentId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ...(student.referenceCode?.trim()
          ? { referenceCode: student.referenceCode.trim().toUpperCase().slice(0, 40) }
          : {}),
        nis: sanitizeId(student.nis).slice(0, 32),
        ...(student.nik ? { nik: student.nik.trim().slice(0, 40) } : {}),
        name: student.name.trim().slice(0, 120),
        gender: student.gender,
        rombel: student.rombel,
        authorId: actorUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...(student.referenceCode?.trim() && !snap.data()?.referenceCode
          ? { referenceCode: student.referenceCode.trim().toUpperCase().slice(0, 40) }
          : {}),
        ...(Array.isArray(student.previousReferenceCodes) && student.previousReferenceCodes.length > 0
          ? { previousReferenceCodes: student.previousReferenceCodes.slice(0, 20) }
          : {}),
        nis: sanitizeId(student.nis).slice(0, 32),
        ...(student.nik !== undefined ? { nik: student.nik.trim().slice(0, 40) } : {}),
        name: student.name.trim().slice(0, 120),
        gender: student.gender,
        rombel: student.rombel,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncCloudStudentsRoster(
  targetSchoolIdRaw: string,
  nextStudents: Student[],
  replaceAll: boolean,
): Promise<void> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const actorUid = requireVerifiedActorUid();
  const studentsPath = `schools/${schoolId}/students`;

  let existingIds = new Set<string>();
  try {
    const existingSnap = await getDocs(query(collection(db, studentsPath), limit(2000)));
    existingIds = new Set(existingSnap.docs.map((d) => d.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, studentsPath);
  }

  const targetIds = new Set<string>();
  const batchItems: Array<{ type: 'set' | 'update' | 'delete'; studentId: string; student?: Student }> = [];

  for (const student of nextStudents) {
    if (!isValidRombelId(student.rombel)) continue;
    const studentId = sanitizeId(student.id || `${student.rombel}_${student.nis}`);
    if (!studentId) continue;
    targetIds.add(studentId);
    batchItems.push({
      type: existingIds.has(studentId) ? 'update' : 'set',
      studentId,
      student,
    });
  }

  if (replaceAll) {
    for (const oldId of existingIds) {
      if (!targetIds.has(oldId)) {
        batchItems.push({ type: 'delete', studentId: oldId });
      }
    }
  }

  const CHUNK_SIZE = 400;
  for (let i = 0; i < batchItems.length; i += CHUNK_SIZE) {
    const slice = batchItems.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const item of slice) {
      const ref = doc(db, 'schools', schoolId, 'students', item.studentId);
      if (item.type === 'delete') {
        batch.delete(ref);
      } else if (item.student) {
        const s = item.student;
        const cleanNis = sanitizeId(s.nis || item.studentId).slice(0, 32) || 'SISWA';
        const cleanNik = typeof s.nik === 'string' ? s.nik.trim().slice(0, 40) : '';
        const cleanName = (s.name || '').trim().slice(0, 120) || 'Siswa';
        const cleanGender = s.gender === 'L' ? 'L' : 'P';
        if (item.type === 'set') {
          batch.set(ref, {
            ...(s.referenceCode?.trim()
              ? { referenceCode: s.referenceCode.trim().toUpperCase().slice(0, 40) }
              : {}),
            nis: cleanNis,
            ...(cleanNik ? { nik: cleanNik } : {}),
            name: cleanName,
            gender: cleanGender,
            rombel: s.rombel,
            authorId: actorUid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.update(ref, {
            ...(s.referenceCode?.trim()
              ? { referenceCode: s.referenceCode.trim().toUpperCase().slice(0, 40) }
              : {}),
            nis: cleanNis,
            ...(cleanNik ? { nik: cleanNik } : {}),
            name: cleanName,
            gender: cleanGender,
            rombel: s.rombel,
            updatedAt: serverTimestamp(),
          });
        }
      }
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, studentsPath);
    }
  }
}

export function subscribeCloudStudents(
  targetSchoolIdRaw: string,
  onStudents: (students: Student[]) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const q = query(collection(db, 'schools', schoolId, 'students'), limit(2000));
  return onSnapshot(
    q,
    (snap) => {
      const next: Student[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        next.push({
          id: docSnap.id,
          ...(typeof d.referenceCode === 'string' && d.referenceCode.trim()
            ? { referenceCode: d.referenceCode.trim().toUpperCase().slice(0, 40) }
            : {}),
          ...(Array.isArray(d.previousReferenceCodes) && d.previousReferenceCodes.length > 0
            ? { previousReferenceCodes: d.previousReferenceCodes.map((c) => String(c)) }
            : {}),
          nis: String(d.nis || ''),
          ...(typeof d.nik === 'string' && d.nik ? { nik: d.nik } : {}),
          name: String(d.name || ''),
          gender: d.gender === 'L' ? 'L' : 'P',
          rombel: (d.rombel || '1A') as RombelId,
        });
      });
      onStudents(sortStudentsAlphabetically(next));
    },
    (err) => {
      if (onError) onError(err);
    },
  );
}

export function subscribeCloudSubjects(
  targetSchoolIdRaw: string,
  onSubjects: (subjects: SubjectInfo[]) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const q = query(collection(db, 'schools', schoolId, 'subjects'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const rows: Array<{ sortOrder: number; subject: SubjectInfo }> = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        const rombels = Array.isArray(d.rombels)
          ? d.rombels.filter((r): r is RombelId => isValidRombelId(r))
          : [];
        const tpLabels = Array.isArray(d.tpLabels)
          ? d.tpLabels.map((l) => String(l || '').slice(0, 80))
          : [];
        const tpCount = clampTpCount(typeof d.tpCount === 'number' ? d.tpCount : 4);
        const slmCount = clampSlmCount(typeof d.slmCount === 'number' ? d.slmCount : 2);
        const tpKktpCounts = normalizeTpKktpCounts(d.tpKktpCounts, tpCount);
        const tpKktpLabels = normalizeTpKktpLabels(d.tpKktpLabels, tpCount, tpKktpCounts, undefined, {
          trim: true,
          omitEmpty: true,
        });
        const gradeConfigs = normalizeGradeConfigs(
          d.gradeConfigs,
          tpCount,
          slmCount,
          tpLabels,
          tpKktpCounts,
          tpKktpLabels,
        );
        const defaultMatch = SUBJECTS.find((s) => s.id === docSnap.id);
        rows.push({
          sortOrder: typeof d.sortOrder === 'number' ? d.sortOrder : 99,
          subject: {
            id: docSnap.id,
            code: String(d.code || docSnap.id.toUpperCase()).slice(0, 16),
            ...(typeof d.referenceCode === 'string' && d.referenceCode.trim()
              ? { referenceCode: d.referenceCode.trim().toUpperCase().slice(0, 40) }
              : {}),
            ...(Array.isArray(d.previousReferenceCodes) && d.previousReferenceCodes.length > 0
              ? { previousReferenceCodes: d.previousReferenceCodes.map((c) => String(c)) }
              : {}),
            name: String(d.name || docSnap.id).slice(0, 100),
            shortName: String(d.shortName || d.name || docSnap.id).slice(0, 40),
            ...(typeof d.group === 'string' ? { group: d.group as SubjectGroup } : {}),
            jenjang: 'SD',
            ...(typeof d.curriculum === 'string' && d.curriculum.trim()
              ? { curriculum: d.curriculum.trim().slice(0, 80) }
              : {}),
            ...(typeof d.jpPerWeek === 'number' && Number.isFinite(d.jpPerWeek)
              ? { jpPerWeek: Math.max(1, Math.min(20, Math.round(d.jpPerWeek))) }
              : {}),
            isActive: typeof d.isActive === 'boolean' ? d.isActive : true,
            ...(typeof d.description === 'string' && d.description.trim()
              ? { description: d.description.trim().slice(0, 600) }
              : {}),
            ...(typeof d.officialReferenceCode === 'string' && d.officialReferenceCode.trim()
              ? { officialReferenceCode: d.officialReferenceCode.trim().slice(0, 40) }
              : {}),
            ...(typeof d.cpReference === 'string' && d.cpReference.trim()
              ? { cpReference: d.cpReference.trim().slice(0, 1500) }
              : {}),
            teacherName:
              typeof d.teacherName === 'string'
                ? d.teacherName.trim().slice(0, 100)
                : defaultMatch?.teacherName || '',
            authorId: typeof d.authorId === 'string' ? d.authorId : undefined,
            kkm: clampSubjectKkm(typeof d.kkm === 'number' ? d.kkm : undefined, 70),
            rombels: rombels.length > 0 ? rombels : ALL_ROMBELS,
            tpCount,
            slmCount,
            tpLabels,
            tpKktpCounts,
            ...(Object.keys(tpKktpLabels).length > 0 ? { tpKktpLabels } : {}),
            ...(gradeConfigs ? { gradeConfigs } : {}),
          },
        });
      });
      rows.sort((a, b) => a.sortOrder - b.sortOrder);
      onSubjects(rows.map((r) => r.subject));
    },
    (err) => {
      if (onError) onError(err);
    },
  );
}

function parseMemberRecord(id: string, d: Record<string, unknown>): SchoolMemberRecord {
  const assignedSubjectIds = Array.isArray(d.assignedSubjectIds)
    ? d.assignedSubjectIds.map((s) => String(s || '').trim()).filter((s) => s.length > 0)
    : [];
  const assignedRombels = Array.isArray(d.assignedRombels)
    ? d.assignedRombels.filter((r): r is RombelId => isValidRombelId(r))
    : [];
  const homeroomRombels = Array.isArray(d.homeroomRombels)
    ? Array.from(new Set(d.homeroomRombels.filter((r): r is RombelId => isValidRombelId(r))))
    : [];
  return {
    uid: String(d.uid || id),
    ...(typeof d.referenceCode === 'string' && d.referenceCode.trim()
      ? { referenceCode: d.referenceCode.trim().toUpperCase().slice(0, 40) }
      : {}),
    ...(Array.isArray(d.previousReferenceCodes) && d.previousReferenceCodes.length > 0
      ? { previousReferenceCodes: d.previousReferenceCodes.map((c) => String(c)) }
      : {}),
    email: typeof d.email === 'string' ? d.email : undefined,
    displayName: String(d.displayName || d.email || d.uid || id),
    role: d.role === 'admin' ? 'admin' : 'teacher',
    assignedSubjectIds,
    assignedRombels,
    homeroomRombels,
  };
}

export function subscribeTeacherMember(
  targetSchoolIdRaw: string,
  memberUidRaw: string,
  onMember: (member: SchoolMemberRecord | null) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const memberId = sanitizeId(memberUidRaw);
  return onSnapshot(
    doc(db, 'schools', schoolId, 'members', memberId),
    (docSnap) => {
      if (!docSnap.exists()) {
        onMember(null);
        return;
      }
      onMember(parseMemberRecord(docSnap.id, docSnap.data()));
    },
    (err) => {
      if (onError) onError(err);
    },
  );
}

export async function ensureCurrentTeacherMember(
  targetSchoolIdRaw: string,
  userUidRaw: string,
  userEmailRaw: string | null | undefined,
  userDisplayNameRaw: string | null | undefined,
  isAdmin: boolean,
): Promise<SchoolMemberRecord> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const memberId = sanitizeId(userUidRaw);
  const cleanEmail = (userEmailRaw || '').trim().toLowerCase().slice(0, 120);
  const cleanName = (userDisplayNameRaw || cleanEmail || memberId).trim().slice(0, 100);
  const memberPath = `schools/${schoolId}/members/${memberId}`;
  const ref = doc(db, 'schools', schoolId, 'members', memberId);

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, memberPath);
  }

  if (!snap.exists()) {
    const role: 'admin' | 'teacher' = isAdmin ? 'admin' : 'teacher';
    try {
      await setDoc(ref, {
        uid: memberId,
        ...(cleanEmail ? { email: cleanEmail } : {}),
        displayName: cleanName,
        role,
        assignedSubjectIds: [],
        assignedRombels: [],
        homeroomRombels: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, memberPath);
    }
    return {
      uid: memberId,
      ...(cleanEmail ? { email: cleanEmail } : {}),
      displayName: cleanName,
      role,
      assignedSubjectIds: [],
      assignedRombels: [],
      homeroomRombels: [],
    };
  }

  const existing = parseMemberRecord(snap.id, snap.data());
  const shouldDemoteStaleAdminRole = !isAdmin && existing.role === 'admin';
  if (
    shouldDemoteStaleAdminRole ||
    (cleanName && existing.displayName !== cleanName) ||
    (cleanEmail && existing.email !== cleanEmail)
  ) {
    try {
      await updateDoc(ref, {
        ...(shouldDemoteStaleAdminRole ? { role: 'teacher' } : {}),
        displayName: cleanName,
        ...(cleanEmail ? { email: cleanEmail } : {}),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // ignore optional profile/role sync failure
    }
  }
  return {
    ...existing,
    role: shouldDemoteStaleAdminRole ? 'teacher' : existing.role,
    displayName: cleanName || existing.displayName,
    email: cleanEmail || existing.email,
  };
}

export async function upsertSchoolMemberProfile(
  targetSchoolIdRaw: string,
  memberUidRaw: string,
  profile: {
    displayName: string;
    email?: string;
    role?: 'admin' | 'teacher';
    referenceCode?: string;
    assignedSubjectIds?: string[];
    assignedRombels?: RombelId[];
    homeroomRombels?: RombelId[];
  },
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) return;
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const memberId = sanitizeId(memberUidRaw.trim());
  if (!schoolId || !memberId) return;

  const cleanName = (profile.displayName || memberId).trim().slice(0, 100);
  const cleanEmail = (profile.email || '').trim().toLowerCase().slice(0, 120);
  const role: 'admin' | 'teacher' = profile.role === 'admin' ? 'admin' : 'teacher';
  const cleanRefCode = profile.referenceCode
    ? profile.referenceCode.trim().toUpperCase().slice(0, 40)
    : undefined;
  const cleanSubjects = Array.isArray(profile.assignedSubjectIds)
    ? Array.from(
        new Set(
          profile.assignedSubjectIds
            .map((s) => sanitizeSubjectId(s))
            .filter((s) => s.length > 0),
        ),
      ).slice(0, 50)
    : undefined;
  const cleanRombels = Array.isArray(profile.assignedRombels)
    ? Array.from(new Set(profile.assignedRombels.filter((r) => isValidRombelId(r)))).slice(0, 60)
    : undefined;
  const cleanHomeroom = Array.isArray(profile.homeroomRombels)
    ? Array.from(new Set(profile.homeroomRombels.filter((r) => isValidRombelId(r)))).slice(0, 60)
    : undefined;

  const ref = doc(db, 'schools', schoolId, 'members', memberId);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    await setDoc(ref, {
      uid: memberId,
      displayName: cleanName,
      ...(cleanEmail ? { email: cleanEmail } : {}),
      ...(cleanRefCode ? { referenceCode: cleanRefCode } : {}),
      role,
      assignedSubjectIds: cleanSubjects || [],
      assignedRombels: cleanRombels || [],
      homeroomRombels: cleanHomeroom || [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    await updateDoc(ref, {
      displayName: cleanName,
      ...(profile.email !== undefined ? { email: cleanEmail || null } : {}),
      ...(cleanRefCode ? { referenceCode: cleanRefCode } : {}),
      ...(profile.role ? { role } : {}),
      ...(cleanSubjects !== undefined ? { assignedSubjectIds: cleanSubjects } : {}),
      ...(cleanRombels !== undefined ? { assignedRombels: cleanRombels } : {}),
      ...(cleanHomeroom !== undefined ? { homeroomRombels: cleanHomeroom } : {}),
      updatedAt: serverTimestamp(),
    });
  }
}

export async function updateSchoolMemberAssignment(
  targetSchoolIdRaw: string,
  memberUidRaw: string,
  assignedSubjectIds: string[],
  assignedRombels: RombelId[],
  role?: 'admin' | 'teacher',
  homeroomRombels?: RombelId[],
): Promise<void> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const memberId = sanitizeId(memberUidRaw);
  const ref = doc(db, 'schools', schoolId, 'members', memberId);
  const cleanSubjects = Array.from(
    new Set(assignedSubjectIds.map((s) => sanitizeSubjectId(s)).filter((s) => s.length > 0)),
  ).slice(0, 50);
  const cleanRombels = Array.from(
    new Set(assignedRombels.filter((r) => isValidRombelId(r))),
  ).slice(0, 60);
  const cleanHomeroom = Array.isArray(homeroomRombels)
    ? Array.from(new Set(homeroomRombels.filter((r) => isValidRombelId(r)))).slice(0, 60)
    : undefined;

  await updateDoc(ref, {
    ...(role ? { role } : {}),
    assignedSubjectIds: cleanSubjects,
    assignedRombels: cleanRombels,
    ...(cleanHomeroom !== undefined ? { homeroomRombels: cleanHomeroom } : {}),
    updatedAt: serverTimestamp(),
  });
}

async function deleteMatchingDocuments(
  collectionPath: string,
  fieldName?: string,
  fieldValue?: string,
): Promise<number> {
  let deletedCount = 0;
  while (true) {
    let snapshot;
    try {
      const source = collection(db, collectionPath);
      snapshot = fieldName
        ? await getDocs(query(source, where(fieldName, '==', fieldValue), limit(400)))
        : await getDocs(query(source, limit(400)));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, collectionPath);
    }

    if (snapshot.empty) return deletedCount;
    const batch = writeBatch(db);
    snapshot.docs.forEach((docSnap) => batch.delete(docSnap.ref));
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, collectionPath);
    }
    deletedCount += snapshot.size;
  }
}

export interface ResetSchoolDataResult {
  students: number;
  subjects: number;
  grades: number;
  notes: number;
  attendance?: number;
  subjectAttendanceSessions?: number;
  schedules?: number;
  classSettings?: number;
  membersUpdated: number;
}

export async function resetSchoolCloudData(
  targetSchoolIdRaw: string,
): Promise<ResetSchoolDataResult> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const currentUser = auth.currentUser;
  if (!currentUser?.emailVerified || !(await checkIsAdminUser())) {
    throw new Error('Reset data cloud hanya dapat dilakukan Admin dengan email terverifikasi.');
  }
  if (schoolId !== SINGLE_SCHOOL_ID) {
    throw new Error('Reset data cloud hanya diizinkan untuk workspace sekolah utama.');
  }

  const prefix = `schools/${schoolId}`;
  const membersPath = `${prefix}/members`;
  let membersSnapshot;
  try {
    membersSnapshot = await getDocs(collection(db, membersPath));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, membersPath);
  }

  const assignedMembers = membersSnapshot.docs.filter((member) => {
    const data = member.data();
    return (
      (Array.isArray(data.assignedSubjectIds) && data.assignedSubjectIds.length > 0) ||
      (Array.isArray(data.assignedRombels) && data.assignedRombels.length > 0) ||
      (Array.isArray(data.homeroomRombels) && data.homeroomRombels.length > 0)
    );
  });
  for (let i = 0; i < assignedMembers.length; i += 400) {
    const batch = writeBatch(db);
    assignedMembers.slice(i, i + 400).forEach((member) => {
      batch.update(member.ref, {
        assignedSubjectIds: [],
        assignedRombels: [],
        homeroomRombels: [],
        updatedAt: serverTimestamp(),
      });
    });
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, membersPath);
    }
  }

  const result: ResetSchoolDataResult = {
    grades: await deleteMatchingDocuments(`${prefix}/grades`),
    notes: await deleteMatchingDocuments(`${prefix}/notes`),
    attendance: await deleteMatchingDocuments(`${prefix}/attendance`),
    subjectAttendanceSessions: await deleteMatchingDocuments(`${prefix}/subjectAttendanceSessions`),
    schedules: await deleteMatchingDocuments(`${prefix}/schedules`),
    classSettings: await deleteMatchingDocuments(`${prefix}/classSettings`),
    subjects: await deleteMatchingDocuments(`${prefix}/subjects`),
    students: await deleteMatchingDocuments(`${prefix}/students`),
    membersUpdated: assignedMembers.length,
  };
  await saveCloudSchoolSettings(schoolId, DEFAULT_SCHOOL_PROFILE, DEFAULT_GRADING_CONFIG);
  return result;
}

export async function ensureSingleSchoolMigratedForAdmin(
  adminUidRaw: string,
): Promise<boolean> {
  const adminUid = sanitizeId(adminUidRaw);
  const mainRef = doc(db, 'schools', SINGLE_SCHOOL_ID);
  const mainSnap = await getDoc(mainRef);
  const mainStudentsSnap = await getDocs(
    query(collection(db, `schools/${SINGLE_SCHOOL_ID}/students`), limit(1)),
  );
  if (mainSnap.exists() && !mainStudentsSnap.empty) {
    return false;
  }

  const allSchools = await listAllCloudSchools();
  const candidates = allSchools
    .filter((ws) => ws.schoolId !== SINGLE_SCHOOL_ID)
    .sort((a, b) => {
      if (a.schoolId === adminUid) return -1;
      if (b.schoolId === adminUid) return 1;
      const aPri = a.ownerEmail.toLowerCase() === PRIMARY_ADMIN_EMAIL ? 0 : 1;
      const bPri = b.ownerEmail.toLowerCase() === PRIMARY_ADMIN_EMAIL ? 0 : 1;
      return aPri - bPri;
    });

  let sourceSchoolId = '';
  let sourceOverrides: Awaited<ReturnType<typeof loadCloudOverrides>> | null = null;
  let sourceMeta: { school: SchoolProfile; config: GradingConfig } | null = null;

  for (const cand of candidates) {
    const stuSnap = await getDocs(
      query(collection(db, `schools/${cand.schoolId}/students`), limit(1)),
    );
    if (!stuSnap.empty) {
      sourceSchoolId = cand.schoolId;
      const defaults = createDefaultWorkspaceState();
      sourceMeta = await ensureCloudSchoolDoc(cand.schoolId, defaults.school, DEFAULT_GRADING_CONFIG, false);
      sourceOverrides = await loadCloudOverrides(cand.schoolId);
      break;
    }
  }

  if (!sourceSchoolId || !sourceOverrides || !sourceMeta) {
    return false;
  }

  if (!mainSnap.exists()) {
    await ensureCloudSchoolDoc(SINGLE_SCHOOL_ID, sourceMeta.school, sourceMeta.config, true);
  }
  if (sourceOverrides.students.length > 0) {
    await syncCloudStudentsRoster(SINGLE_SCHOOL_ID, sourceOverrides.students, false);
  }
  if (sourceOverrides.subjects.length > 0) {
    await saveCloudSubjects(SINGLE_SCHOOL_ID, sourceOverrides.subjects);
  }
  for (const g of Object.values(sourceOverrides.grades)) {
    await saveCloudGrade(SINGLE_SCHOOL_ID, g);
  }
  for (const n of Object.values(sourceOverrides.notes)) {
    await saveCloudRaporNote(SINGLE_SCHOOL_ID, n, n.semester);
  }
  return true;
}

export async function listSchoolMembers(targetSchoolIdRaw: string): Promise<SchoolMemberRecord[]> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) return [];
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const path = `schools/${schoolId}/members`;
  try {
    const snap = await getDocs(query(collection(db, path), limit(200)));
    const list: SchoolMemberRecord[] = [];
    snap.forEach((docSnap) => {
      list.push(parseMemberRecord(docSnap.id, docSnap.data()));
    });
    list.sort((a, b) => a.displayName.localeCompare(b.displayName));
    return list;
  } catch (error) {
    console.warn(`Gagal memuat anggota sekolah ${schoolId}:`, error);
    return [];
  }
}

export async function addSchoolMemberAndLink(
  targetSchoolIdRaw: string,
  memberUidRaw: string,
  displayNameRaw: string,
  role: 'admin' | 'teacher' = 'teacher',
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) return;
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const memberId = sanitizeId(memberUidRaw.trim());
  if (!schoolId || !memberId) return;
  const cleanName = (displayNameRaw.trim() || memberId).slice(0, 100);
  const memberRef = doc(db, 'schools', schoolId, 'members', memberId);
  const memberSnap = await getDoc(memberRef);
  if (!memberSnap.exists()) {
    await setDoc(memberRef, {
      uid: memberId,
      displayName: cleanName,
      role,
      createdAt: serverTimestamp(),
    });
  } else {
    await updateDoc(memberRef, {
      displayName: cleanName,
      role,
    });
  }

  try {
    await setDoc(doc(db, 'userWorkspaces', memberId), {
      uid: memberId,
      schoolId,
      role,
      updatedBy: currentUser.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    // Safe fallback if Firestore rules for userWorkspaces haven't been deployed yet
    console.warn('Tautan otomatis userWorkspaces belum tersedia di rules:', err);
  }
}

export async function removeSchoolMemberAndLink(
  targetSchoolIdRaw: string,
  memberUidRaw: string,
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser?.emailVerified || !(await checkIsAdminUser())) {
    throw new Error('Hanya Admin terverifikasi yang dapat menghapus anggota sekolah.');
  }
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const memberId = sanitizeId(memberUidRaw.trim());
  if (!schoolId || !memberId) {
    throw new Error('ID sekolah dan anggota wajib diisi untuk proses penghapusan.');
  }
  if (memberId === currentUser.uid) {
    throw new Error('Admin tidak dapat menghapus keanggotaannya sendiri melalui menu ini.');
  }

  const subjectPath = `schools/${schoolId}/subjects`;
  let ownedSubjects;
  try {
    ownedSubjects = await getDocs(
      query(collection(db, subjectPath), where('authorId', '==', memberId)),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, subjectPath);
  }

  const gradesPath = `schools/${schoolId}/grades`;
  for (const subject of ownedSubjects.docs) {
    await deleteMatchingDocuments(gradesPath, 'subjectId', subject.id);
  }
  await deleteMatchingDocuments(gradesPath, 'authorId', memberId);

  for (let i = 0; i < ownedSubjects.docs.length; i += 400) {
    const batch = writeBatch(db);
    ownedSubjects.docs.slice(i, i + 400).forEach((subject) => batch.delete(subject.ref));
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, subjectPath);
    }
  }

  const memberPath = `schools/${schoolId}/members/${memberId}`;
  try {
    await deleteDoc(doc(db, 'schools', schoolId, 'members', memberId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, memberPath);
  }

  const linkPath = `userWorkspaces/${memberId}`;
  let linkSnap;
  try {
    const linkRef = doc(db, 'userWorkspaces', memberId);
    linkSnap = await getDoc(linkRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, linkPath);
  }
  if (linkSnap.exists() && linkSnap.data().schoolId === schoolId) {
    try {
      await deleteDoc(doc(db, 'userWorkspaces', memberId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, linkPath);
    }
  }
}

export async function listSchoolInvites(targetSchoolIdRaw: string): Promise<SchoolInviteRecord[]> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) return [];
  const schoolId = sanitizeId(targetSchoolIdRaw);
  try {
    const snap = await getDocs(
      query(collection(db, 'invites'), where('schoolId', '==', schoolId), limit(200)),
    );
    const list: SchoolInviteRecord[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      list.push({
        id: docSnap.id,
        email: String(d.email || ''),
        schoolId: String(d.schoolId || schoolId),
        schoolName: String(d.schoolName || 'Sekolah Dasar'),
        role: d.role === 'admin' ? 'admin' : 'teacher',
      });
    });
    return list;
  } catch (error) {
    console.warn('Gagal memuat daftar undangan sekolah:', error);
    return [];
  }
}

export async function createSchoolInvite(
  targetSchoolIdRaw: string,
  schoolNameRaw: string,
  emailRaw: string,
  role: 'admin' | 'teacher' = 'teacher',
): Promise<SchoolInviteRecord> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) {
    throw new Error('Akun belum login atau email belum terverifikasi.');
  }
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const cleanEmail = emailRaw.trim().toLowerCase().slice(0, 120);
  const cleanSchoolName = (schoolNameRaw.trim() || 'Sekolah Dasar').slice(0, 120);
  const inviteId = sanitizeId(`inv_${schoolId.slice(0, 32)}_${cleanEmail}`).slice(0, 128);
  await setDoc(doc(db, 'invites', inviteId), {
    email: cleanEmail,
    schoolId,
    schoolName: cleanSchoolName,
    role,
    invitedBy: currentUser.uid,
    createdAt: serverTimestamp(),
  });
  return {
    id: inviteId,
    email: cleanEmail,
    schoolId,
    schoolName: cleanSchoolName,
    role,
  };
}

export async function deleteSchoolInvite(inviteIdRaw: string): Promise<void> {
  const inviteId = sanitizeId(inviteIdRaw);
  if (!inviteId) return;
  await deleteDoc(doc(db, 'invites', inviteId));
}

export async function linkManualSchoolForCurrentUser(targetSchoolIdRaw: string): Promise<string> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) {
    throw new Error('Silakan masuk dengan akun Google terlebih dahulu.');
  }
  const schoolId = sanitizeId(targetSchoolIdRaw.trim());
  if (!schoolId) {
    throw new Error('ID Sekolah tidak valid.');
  }
  const snap = await getDoc(doc(db, 'schools', schoolId));
  if (!snap.exists()) {
    throw new Error('Ruang kerja sekolah dengan ID tersebut tidak ditemukan.');
  }
  setManualLinkedSchoolId(currentUser.uid, schoolId);
  try {
    await setDoc(doc(db, 'userWorkspaces', sanitizeId(currentUser.uid)), {
      uid: sanitizeId(currentUser.uid),
      schoolId,
      role: 'teacher',
      updatedBy: currentUser.uid,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Manual local link still persists even if userWorkspaces rules aren't deployed
  }
  return schoolId;
}

export async function pushStudentsRosterToSchool(
  targetSchoolIdRaw: string,
  students: Student[],
  replaceAll: boolean,
  subjects?: SubjectInfo[],
): Promise<void> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  if (!schoolId) return;
  await syncCloudStudentsRoster(schoolId, students, replaceAll);
  if (subjects && subjects.length > 0) {
    try {
      const existingSubjectsSnap = await getDocs(
        query(collection(db, `schools/${schoolId}/subjects`), limit(1)),
      );
      if (existingSubjectsSnap.empty) {
        await saveCloudSubjects(schoolId, subjects);
      }
    } catch {
      // ignore optional subject seed failure
    }
  }
}

export async function resolveUserTargetSchoolId(
  userUidRaw: string,
  userEmailRaw: string | null | undefined,
  userDisplayNameRaw: string | null | undefined,
  isAdmin: boolean,
): Promise<{
  schoolId: string;
  linkMode: 'own' | 'shared' | 'invited' | 'admin';
}> {
  const userUid = sanitizeId(userUidRaw);
  const cleanEmail = (userEmailRaw || '').trim().toLowerCase();
  const cleanName = (userDisplayNameRaw || cleanEmail || userUid).trim().slice(0, 100);

  if (isAdmin) {
    const lastAdminSchool = getAdminLastSchoolId(userUid);
    if (lastAdminSchool) {
      try {
        const lastSnap = await getDoc(doc(db, 'schools', lastAdminSchool));
        if (lastSnap.exists()) {
          return { schoolId: lastAdminSchool, linkMode: 'admin' };
        }
      } catch {
        // ignore
      }
    }

    try {
      const ownStudentsSnap = await getDocs(
        query(collection(db, `schools/${userUid}/students`), limit(1)),
      );
      if (!ownStudentsSnap.empty) {
        return { schoolId: userUid, linkMode: 'own' };
      }
      const allSchools = await listAllCloudSchools();
      const ordered = [...allSchools].sort((a, b) => {
        const aPri = a.ownerEmail.toLowerCase() === PRIMARY_ADMIN_EMAIL ? 0 : 1;
        const bPri = b.ownerEmail.toLowerCase() === PRIMARY_ADMIN_EMAIL ? 0 : 1;
        return aPri - bPri;
      });
      for (const candidate of ordered) {
        if (candidate.schoolId === userUid) continue;
        const stuSnap = await getDocs(
          query(collection(db, `schools/${candidate.schoolId}/students`), limit(1)),
        );
        if (!stuSnap.empty) {
          setAdminLastSchoolId(userUid, candidate.schoolId);
          return { schoolId: candidate.schoolId, linkMode: 'admin' };
        }
      }
    } catch {
      // ignore fallback to own
    }
    return { schoolId: userUid, linkMode: 'own' };
  }

  // Non-admin teacher: 1) Check userWorkspaces/{uid}
  try {
    const linkSnap = await getDoc(doc(db, 'userWorkspaces', userUid));
    if (linkSnap.exists()) {
      const linkedSchoolId = sanitizeId(String(linkSnap.data().schoolId || ''));
      if (linkedSchoolId) {
        const schoolSnap = await getDoc(doc(db, 'schools', linkedSchoolId));
        if (schoolSnap.exists()) {
          return { schoolId: linkedSchoolId, linkMode: 'shared' };
        }
      }
    }
  } catch {
    // userWorkspaces may not exist or rules may not be deployed yet
  }

  // 2) Check pending email invite in /invites
  if (cleanEmail) {
    try {
      const inviteSnap = await getDocs(
        query(collection(db, 'invites'), where('email', '==', cleanEmail), limit(5)),
      );
      if (!inviteSnap.empty) {
        const firstDoc = inviteSnap.docs[0];
        const inv = firstDoc.data();
        const targetSchoolId = sanitizeId(String(inv.schoolId || ''));
        const role = inv.role === 'admin' ? 'admin' : 'teacher';
        if (targetSchoolId) {
          const memberRef = doc(db, 'schools', targetSchoolId, 'members', userUid);
          const memberSnap = await getDoc(memberRef);
          if (!memberSnap.exists()) {
            await setDoc(memberRef, {
              uid: userUid,
              displayName: cleanName,
              role,
              inviteId: firstDoc.id,
              createdAt: serverTimestamp(),
            });
          }
          await setDoc(doc(db, 'userWorkspaces', userUid), {
            uid: userUid,
            schoolId: targetSchoolId,
            role,
            updatedBy: userUid,
            updatedAt: serverTimestamp(),
          });
          try {
            await deleteDoc(doc(db, 'invites', firstDoc.id));
          } catch {
            // optional cleanup
          }
          return { schoolId: targetSchoolId, linkMode: 'invited' };
        }
      }
    } catch (err) {
      console.warn('Pemeriksaan undangan sekolah dilewati:', err);
    }
  }

  // 3) Check manual linked schoolId stored in localStorage
  const manualLinkedId = getManualLinkedSchoolId(userUid);
  if (manualLinkedId) {
    try {
      const schoolSnap = await getDoc(doc(db, 'schools', manualLinkedId));
      if (schoolSnap.exists()) {
        return { schoolId: manualLinkedId, linkMode: 'shared' };
      }
    } catch {
      // clear invalid/unlinked manual school id
      setManualLinkedSchoolId(userUid, '');
    }
  }

  return { schoolId: userUid, linkMode: 'own' };
}

export async function deleteCloudStudent(targetSchoolIdRaw: string, studentIdRaw: string): Promise<void> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const studentId = sanitizeId(studentIdRaw);
  const path = `schools/${schoolId}/students/${studentId}`;
  try {
    await deleteDoc(doc(db, 'schools', schoolId, 'students', studentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function isPermissionDeniedFailure(error: unknown): boolean {
  const raw = error instanceof Error ? error.message : String(error || '');
  const lower = raw.toLowerCase();
  return lower.includes('permission') || lower.includes('insufficient');
}

function describeCreatePayloadSummary(
  createIdentityFields: Record<string, unknown>,
  mutableFields: Record<string, unknown>,
  actorUid?: string,
): string {
  const merged = { ...createIdentityFields, ...mutableFields };
  const keys = Object.keys(merged);
  const kktpKeys =
    merged.kktpScores && typeof merged.kktpScores === 'object'
      ? Object.keys(merged.kktpScores as Record<string, unknown>).join(',')
      : 'none';
  return `createPayload(keys=${keys.length}, uid="${actorUid || ''}", author="${String(merged.authorId || '')}", updBy="${String(merged.updatedBy || '')}", studentId="${String(merged.studentId || '')}", sem="${String(merged.semester || '')}", rombel="${String(merged.rombel || '')}", sakit=${typeof merged.sakit}:${String(merged.sakit)}, kktp=[${kktpKeys}])`;
}

function describeUpdatePayloadSummary(
  existingData: Record<string, unknown>,
  updateFields: Record<string, unknown>,
  needsCreatedAtBackfill: boolean,
  actorUid?: string,
): string {
  const sentKeys = [
    ...Object.keys(updateFields),
    ...(needsCreatedAtBackfill ? ['createdAt'] : []),
    'updatedAt',
  ];
  return `updatePayload(keys=${sentKeys.length}:[${sentKeys.join(',')}], uid="${actorUid || ''}", existingAuthor="${String(existingData.authorId ?? '')}", hasCreatedAt=${Boolean(existingData.createdAt)}, existingSubj="${String(existingData.subjectId ?? '')}", existingRombel="${String(existingData.rombel ?? '')}", existingSem="${String(existingData.semester ?? '')}")`;
}

async function diagnoseGradePermissionDenial(
  schoolId: string,
  subjectId: string,
  rombel: RombelId,
  actorUid: string,
  gradeId?: string,
  payloadSummary?: string,
  gradeForUpdateDiff?: StudentSubjectGrade,
): Promise<string> {
  try {
    const cleanSubjectId = sanitizeSubjectId(subjectId);
    const current = auth.currentUser;
    let claimVerified: string = 'unknown';
    if (current) {
      try {
        const tokenRes = await current.getIdTokenResult();
        claimVerified = String(tokenRes.claims?.email_verified === true);
      } catch {
        claimVerified = 'error';
      }
    }
    if (claimVerified === 'false') {
      return `Token autentikasi belum memiliki klaim email_verified=true (silakan keluar lalu masuk kembali).`;
    }

    const [subjectSnap, memberSnap, gradeSnap] = await Promise.all([
      getDoc(doc(db, 'schools', schoolId, 'subjects', cleanSubjectId)),
      getDoc(doc(db, 'schools', schoolId, 'members', actorUid)),
      gradeId ? getDoc(doc(db, 'schools', schoolId, 'grades', gradeId)).catch(() => null) : Promise.resolve(null),
    ]);

    let effectiveSummary = payloadSummary;
    if (gradeSnap && gradeSnap.exists()) {
      const gData = gradeSnap.data() as Record<string, unknown>;
      const docSubjectId = typeof gData.subjectId === 'string' ? gData.subjectId.trim() : '';
      const docRombel = typeof gData.rombel === 'string' ? gData.rombel.trim() : '';
      if (docSubjectId && docSubjectId !== cleanSubjectId) {
        return `Dokumen nilai di server memiliki subjectId="${docSubjectId}" (berbeda dari "${cleanSubjectId}").`;
      }
      if (docRombel && docRombel !== rombel) {
        return `Dokumen nilai di server memiliki rombel="${docRombel}" (berbeda dari "${rombel}").`;
      }
      if (gradeForUpdateDiff) {
        const built = buildSubjectGradeCloudFields(gradeForUpdateDiff, actorUid);
        const { updateFields, needsCreatedAtBackfill } = buildSubjectGradeUpdatePayload(
          gData,
          built.createIdentityFields,
          built.mutableFields,
        );
        effectiveSummary = describeUpdatePayloadSummary(
          gData,
          updateFields,
          needsCreatedAtBackfill,
          actorUid,
        );
      }
    }

    if (!subjectSnap.exists()) {
      return `Dokumen mapel "${cleanSubjectId}" belum ada di server Firestore (simpan ulang di menu Mata Pelajaran).`;
    }

    const subjectData = subjectSnap.data();
    const subjectAuthor = typeof subjectData.authorId === 'string' ? subjectData.authorId : '';
    const subjectRombels = Array.isArray(subjectData.rombels)
      ? subjectData.rombels.filter((r): r is string => typeof r === 'string')
      : [];

    if (subjectRombels.length > 0 && !subjectRombels.includes(rombel)) {
      return `Rombel "${rombel}" belum terdaftar di dokumen mapel "${cleanSubjectId}" di server Firestore.`;
    }

    const isAuthor = Boolean(subjectAuthor && subjectAuthor === actorUid);
    if (isAuthor) {
      const extra = effectiveSummary ? ` [${effectiveSummary}]` : '';
      return `Data mapel "${cleanSubjectId}" di server sudah cocok (authorId="${subjectAuthor}", rombel "${rombel}"), namun aturan Firestore server menolak tulis${extra}.`;
    }

    if (!memberSnap.exists()) {
      return `Akun Anda (${actorUid}) bukan pembuat mapel (authorId="${subjectAuthor || 'kosong'}") dan dokumen keanggotaan belum tercatat di sekolah ini.`;
    }

    const memberData = memberSnap.data();
    const assignedSubjects = Array.isArray(memberData.assignedSubjectIds)
      ? memberData.assignedSubjectIds.map((s) => String(s || ''))
      : [];
    const assignedRombels = Array.isArray(memberData.assignedRombels)
      ? memberData.assignedRombels.map((r) => String(r || ''))
      : [];

    if (!assignedSubjects.includes(cleanSubjectId)) {
      return `Akun Anda (${actorUid}) bukan pembuat mapel (authorId="${subjectAuthor || 'kosong'}") dan "${cleanSubjectId}" belum ada di assignedSubjectIds server.`;
    }

    if (assignedRombels.length > 0 && !assignedRombels.includes(rombel)) {
      return `Penugasan guru di server membatasi rombel ke [${assignedRombels.join(', ')}], tidak termasuk "${rombel}".`;
    }

    const extra = effectiveSummary ? ` [${effectiveSummary}]` : '';
    return `Penugasan mapel "${cleanSubjectId}" & rombel "${rombel}" di server sudah cocok, namun aturan Firestore server menolak tulis${extra}.`;
  } catch {
    return '';
  }
}

export function formatCloudErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error || '');
  let detail = raw;
  let pathInfo = '';
  try {
    const parsed = JSON.parse(raw) as {
      error?: string;
      operationType?: string;
      path?: string | null;
    };
    if (parsed && typeof parsed.error === 'string' && parsed.error) {
      detail = parsed.error;
    }
    if (parsed?.operationType || parsed?.path) {
      pathInfo = ` [${[parsed.operationType, parsed.path].filter(Boolean).join(' ')}]`;
    }
  } catch {
    // plain error string
  }
  const lower = detail.toLowerCase();
  if (lower.includes('permission') || lower.includes('insufficient')) {
    return `Izin Firestore ditolak${pathInfo}: ${detail}. Pastikan aturan Firestore terbaru sudah ter-deploy lewat "npm run deploy:firebase".`;
  }
  if (lower.includes('offline') || lower.includes('network') || lower.includes('unavailable')) {
    return `Koneksi ke server cloud terganggu / offline${pathInfo}. Nilai tersimpan di perangkat ini.`;
  }
  return `${detail || 'Terjadi kesalahan saat menyinkronkan ke cloud.'}${pathInfo}`;
}

export async function saveCloudGrade(
  targetSchoolIdRaw: string,
  grade: StudentSubjectGrade,
  options?: { skipPermissionDiagnosis?: boolean; verifiedActorUid?: string },
): Promise<void> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const actorUid = options?.verifiedActorUid || await refreshVerifiedActorUid();
  const { gradeId, createIdentityFields, mutableFields } = buildSubjectGradeCloudFields(
    grade,
    actorUid,
  );
  const path = `schools/${schoolId}/grades/${gradeId}`;
  const ref = doc(db, 'schools', schoolId, 'grades', gradeId);

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    if (!options?.skipPermissionDiagnosis && isPermissionDeniedFailure(error)) {
      const hint = await diagnoseGradePermissionDenial(
        schoolId,
        createIdentityFields.subjectId,
        createIdentityFields.rombel,
        actorUid,
      );
      if (hint) {
        const msg = error instanceof Error ? error.message : String(error);
        handleFirestoreError(new Error(`${msg} (${hint})`), OperationType.GET, path);
      }
    }
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (!snap.exists()) {
    try {
      await setDoc(ref, {
        ...createIdentityFields,
        ...mutableFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      if (!options?.skipPermissionDiagnosis && isPermissionDeniedFailure(error)) {
        const hint = await diagnoseGradePermissionDenial(
          schoolId,
          createIdentityFields.subjectId,
          createIdentityFields.rombel,
          actorUid,
          gradeId,
          describeCreatePayloadSummary(createIdentityFields, mutableFields, actorUid),
        );
        if (hint) {
          const msg = error instanceof Error ? error.message : String(error);
          handleFirestoreError(new Error(`${msg} (${hint})`), OperationType.CREATE, path);
        }
      }
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  } else {
    const existingData = (snap.data() || {}) as Record<string, unknown>;
    const { updateFields, needsCreatedAtBackfill } = buildSubjectGradeUpdatePayload(
      existingData,
      createIdentityFields,
      mutableFields,
    );
    try {
      await updateDoc(ref, {
        ...updateFields,
        ...(needsCreatedAtBackfill ? { createdAt: serverTimestamp() } : {}),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      if (!options?.skipPermissionDiagnosis && isPermissionDeniedFailure(error)) {
        const hint = await diagnoseGradePermissionDenial(
          schoolId,
          createIdentityFields.subjectId,
          createIdentityFields.rombel,
          actorUid,
          gradeId,
          describeUpdatePayloadSummary(existingData, updateFields, needsCreatedAtBackfill, actorUid),
        );
        if (hint) {
          const msg = error instanceof Error ? error.message : String(error);
          handleFirestoreError(new Error(`${msg} (${hint})`), OperationType.UPDATE, path);
        }
      }
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }
}

export async function saveCloudGradesBatch(
  targetSchoolIdRaw: string,
  gradesList: StudentSubjectGrade[],
): Promise<void> {
  if (gradesList.length === 0) return;
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const actorUid = await refreshVerifiedActorUid();
  const CHUNK_SIZE = 6;
  const failures: Array<{ gradeId: string; grade: StudentSubjectGrade; error: string }> = [];
  for (let i = 0; i < gradesList.length; i += CHUNK_SIZE) {
    const slice = gradesList.slice(i, i + CHUNK_SIZE);
    const results = await Promise.allSettled(
      slice.map((g) =>
        saveCloudGrade(targetSchoolIdRaw, g, {
          skipPermissionDiagnosis: true,
          verifiedActorUid: actorUid,
        }),
      ),
    );
    for (let index = 0; index < results.length; index++) {
      const result = results[index];
      if (result.status === 'rejected') {
        const firstErrMsg =
          result.reason instanceof Error ? result.reason.message : String(result.reason);
        // Retry once for transient non-permission errors during large batch updates
        if (!isPermissionDeniedFailure(firstErrMsg)) {
          try {
            await saveCloudGrade(targetSchoolIdRaw, slice[index], {
              skipPermissionDiagnosis: true,
              verifiedActorUid: actorUid,
            });
            continue;
          } catch (retryErr) {
            failures.push({
              gradeId: sanitizeId(slice[index].id),
              grade: slice[index],
              error: retryErr instanceof Error ? retryErr.message : String(retryErr),
            });
            continue;
          }
        }
        failures.push({
          gradeId: sanitizeId(slice[index].id),
          grade: slice[index],
          error: firstErrMsg,
        });
      }
    }
  }

  if (failures.length > 0) {
    let firstFailure: { error?: string; operationType?: string; path?: string | null } = {};
    try {
      firstFailure = JSON.parse(failures[0].error);
    } catch {
      firstFailure = { error: failures[0].error };
    }

    let diagnosticHint = '';
    if (isPermissionDeniedFailure(firstFailure.error || failures[0].error)) {
      const firstBuilt = buildSubjectGradeCloudFields(failures[0].grade, actorUid);
      const isUpdateFailure = firstFailure.operationType === OperationType.UPDATE;
      diagnosticHint = await diagnoseGradePermissionDenial(
        schoolId,
        failures[0].grade.subjectId,
        failures[0].grade.rombel,
        actorUid,
        failures[0].gradeId,
        describeCreatePayloadSummary(firstBuilt.createIdentityFields, firstBuilt.mutableFields, actorUid),
        isUpdateFailure ? failures[0].grade : undefined,
      );
    }

    const failedIds = failures.slice(0, 10).map(({ gradeId }) => gradeId).join(', ');
    const moreFailures = failures.length > 10 ? `, dan ${failures.length - 10} lainnya` : '';
    const detailSuffix = diagnosticHint ? ` — ${diagnosticHint}` : '';
    throw new Error(
      JSON.stringify({
        error: `${failures.length} dari ${gradesList.length} nilai gagal; ID: ${failedIds}${moreFailures}. ${firstFailure.error || 'Periksa detail kesalahan di konsol.'}${detailSuffix}`,
        operationType: firstFailure.operationType || 'BATCH',
        path: firstFailure.path || null,
      }),
    );
  }
}

export async function saveCloudRaporNote(
  targetSchoolIdRaw: string,
  note: StudentRaporNote,
  semester: Semester,
): Promise<void> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const actorUid = requireVerifiedActorUid();
  const noteId = sanitizeId(note.id);
  const path = `schools/${schoolId}/notes/${noteId}`;
  try {
    const ref = doc(db, 'schools', schoolId, 'notes', noteId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ...(note.referenceCode?.trim()
          ? { referenceCode: note.referenceCode.trim().toUpperCase().slice(0, 40) }
          : {}),
        studentId: sanitizeId(note.studentId),
        rombel: note.rombel,
        semester,
        catatanWali: note.catatanWali.slice(0, 600),
        ekstrakurikuler: note.ekstrakurikuler.slice(0, 120),
        predikatEkskul: note.predikatEkskul.slice(0, 40),
        ...(note.publishedMethodSnapshots
          ? { publishedMethodSnapshots: JSON.parse(JSON.stringify(note.publishedMethodSnapshots)) }
          : {}),
        authorId: actorUid,
        updatedBy: actorUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        catatanWali: note.catatanWali.slice(0, 600),
        ekstrakurikuler: note.ekstrakurikuler.slice(0, 120),
        predikatEkskul: note.predikatEkskul.slice(0, 40),
        ...(note.publishedMethodSnapshots
          ? { publishedMethodSnapshots: JSON.parse(JSON.stringify(note.publishedMethodSnapshots)) }
          : {}),
        updatedBy: actorUid,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function writeAttendanceAuditLog(
  targetSchoolIdRaw: string,
  entry: Omit<AttendanceAuditLog, 'id' | 'createdAt' | 'actorUid'> & { actorUid?: string },
): Promise<AttendanceAuditLog | null> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const actorUid = entry.actorUid ? sanitizeId(entry.actorUid) : await refreshVerifiedActorUid();
  if (!isValidRombelId(entry.rombel) || !isValidAttendanceDate(entry.date)) return null;
  const logId = sanitizeId(
    `audit_${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${actorUid.slice(0, 8)}`,
  );
  const path = `schools/${schoolId}/attendanceAuditLogs/${logId}`;
  const cleanSemester: Semester = entry.semester === '2' ? '2' : '1';
  const cleanYear = (entry.academicYear || '2025/2026').trim().slice(0, 20);
  const cleanActorName = (entry.actorName || actorUid).trim().slice(0, 100);
  const cleanSummary = (entry.summary || '').trim().slice(0, 300);

  try {
    await setDoc(doc(db, 'schools', schoolId, 'attendanceAuditLogs', logId), {
      attendanceType: entry.attendanceType === 'subject' ? 'subject' : 'class',
      sessionId: sanitizeId(entry.sessionId),
      rombel: entry.rombel,
      ...(entry.subjectId ? { subjectId: sanitizeSubjectId(entry.subjectId) } : {}),
      ...(entry.scheduleId ? { scheduleId: sanitizeId(entry.scheduleId) } : {}),
      semester: cleanSemester,
      academicYear: cleanYear,
      date: entry.date.trim(),
      action: entry.action,
      origin: entry.origin === 'offline_sync' ? 'offline_sync' : 'online',
      actorUid,
      actorName: cleanActorName,
      actorRole: entry.actorRole,
      summary: cleanSummary,
      createdAt: serverTimestamp(),
    });
    return {
      ...entry,
      id: logId,
      semester: cleanSemester,
      academicYear: cleanYear,
      actorUid,
      actorName: cleanActorName,
      summary: cleanSummary,
      createdAt: new Date().toISOString(),
    };
  } catch (err) {
    console.warn(`Gagal menulis log audit absensi di ${path}:`, err);
    return null;
  }
}

export async function listCloudAttendanceAuditLogs(
  targetSchoolIdRaw: string,
  options?: { isAdmin?: boolean; actorUid?: string; homeroomRombels?: RombelId[] },
): Promise<AttendanceAuditLog[]> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const logsPath = `schools/${schoolId}/attendanceAuditLogs`;
  const byId = new Map<string, AttendanceAuditLog>();

  const collect = (snap: Awaited<ReturnType<typeof getDocs>>) => {
    snap.forEach((docSnap) => {
      const d = docSnap.data() as Record<string, unknown>;
      const norm = normalizeAttendanceAuditLog(
        {
          id: docSnap.id,
          attendanceType: d.attendanceType === 'subject' ? 'subject' : 'class',
          sessionId: String(d.sessionId || ''),
          rombel: String(d.rombel || ''),
          subjectId: typeof d.subjectId === 'string' ? d.subjectId : undefined,
          scheduleId: typeof d.scheduleId === 'string' ? d.scheduleId : undefined,
          semester: d.semester === '2' ? '2' : '1',
          academicYear: typeof d.academicYear === 'string' ? d.academicYear : '2025/2026',
          date: typeof d.date === 'string' ? d.date : '',
          action: d.action as AttendanceAuditLog['action'],
          origin: d.origin === 'offline_sync' ? 'offline_sync' : 'online',
          actorUid: String(d.actorUid || ''),
          actorName: typeof d.actorName === 'string' ? d.actorName : '',
          actorRole: d.actorRole as AttendanceAuditActorRole,
          summary: typeof d.summary === 'string' ? d.summary : '',
          createdAt: firestoreTimestampToIso(d.createdAt) || '',
        },
        docSnap.id,
      );
      if (norm) byId.set(norm.id, norm);
    });
  };

  if (options?.isAdmin) {
    try {
      const snap = await getDocs(query(collection(db, logsPath), limit(250)));
      collect(snap);
    } catch (error) {
      console.warn('Log audit absensi dilewati:', error);
    }
  } else {
    if (options?.actorUid) {
      try {
        const snap = await getDocs(
          query(collection(db, logsPath), where('actorUid', '==', options.actorUid), limit(150)),
        );
        collect(snap);
      } catch {
        // ignore
      }
    }
    const rombels = (options?.homeroomRombels || []).filter(isValidRombelId);
    for (let i = 0; i < rombels.length; i += 10) {
      try {
        const snap = await getDocs(
          query(
            collection(db, logsPath),
            where('rombel', 'in', rombels.slice(i, i + 10)),
            limit(150),
          ),
        );
        collect(snap);
      } catch {
        // ignore
      }
    }
  }

  return Array.from(byId.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function loadCloudClassAttendanceSessionById(
  targetSchoolIdRaw: string,
  sessionIdRaw: string,
): Promise<ClassAttendanceSession | null> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const sessionId = sanitizeId(sessionIdRaw);
  if (!sessionId) return null;
  const snap = await getDoc(doc(db, 'schools', schoolId, 'attendance', sessionId));
  if (!snap.exists()) return null;
  const d = snap.data();
  return normalizeClassAttendanceSession(
    {
      id: snap.id,
      rombel: typeof d.rombel === 'string' ? d.rombel : '',
      semester: d.semester === '2' ? '2' : '1',
      academicYear: typeof d.academicYear === 'string' ? d.academicYear : undefined,
      date: typeof d.date === 'string' ? d.date : '',
      records: d.records as ClassAttendanceSession['records'],
      authorId: typeof d.authorId === 'string' ? d.authorId : undefined,
      updatedAt: firestoreTimestampToIso(d.updatedAt),
      updatedBy: typeof d.updatedBy === 'string' ? d.updatedBy : undefined,
    },
    snap.id,
  );
}

export async function saveCloudAttendanceSession(
  targetSchoolIdRaw: string,
  session: ClassAttendanceSession,
  options?: {
    origin?: 'online' | 'offline_sync';
    actorName?: string;
    actorRole?: AttendanceAuditActorRole;
    baseUpdatedAt?: string;
    forceOverwrite?: boolean;
  },
): Promise<ClassAttendanceSession> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const actorUid = await refreshVerifiedActorUid();
  if (!isValidRombelId(session.rombel)) {
    throw new Error('Rombel kelas tidak valid untuk pencatatan absensi.');
  }
  if (!isValidAttendanceDate(session.date)) {
    throw new Error('Tanggal absensi tidak valid (gunakan format YYYY-MM-DD).');
  }
  const cleanSemester: Semester = session.semester === '2' ? '2' : '1';
  const cleanDate = session.date.trim();
  const cleanAcademicYear = (session.academicYear || '').trim().slice(0, 20);
  const sessionId = sanitizeId(
    session.id || buildAttendanceSessionId(cleanSemester, session.rombel, cleanDate),
  );
  const cleanRecords = sanitizeAttendanceRecords(session.records);
  const path = `schools/${schoolId}/attendance/${sessionId}`;
  const ref = doc(db, 'schools', schoolId, 'attendance', sessionId);

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  let auditAction: 'create' | 'update' = 'create';
  if (!snap.exists()) {
    try {
      await setDoc(ref, {
        rombel: session.rombel,
        semester: cleanSemester,
        ...(cleanAcademicYear ? { academicYear: cleanAcademicYear } : {}),
        date: cleanDate,
        ...(session.referenceCode?.trim()
          ? { referenceCode: session.referenceCode.trim().toUpperCase().slice(0, 40) }
          : {}),
        records: cleanRecords,
        authorId: actorUid,
        updatedBy: actorUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  } else {
    auditAction = 'update';
    const existingData = snap.data();
    const serverUpdatedAt = firestoreTimestampToIso(existingData?.updatedAt);
    if (
      !options?.forceOverwrite &&
      options?.baseUpdatedAt &&
      serverUpdatedAt &&
      serverUpdatedAt > options.baseUpdatedAt
    ) {
      throw new Error(
        `CONFLICT: Data absensi kelas ${session.rombel} tanggal ${cleanDate} telah diubah pengguna lain (${serverUpdatedAt}).`,
      );
    }
    try {
      await updateDoc(ref, {
        records: cleanRecords,
        ...(cleanAcademicYear ? { academicYear: cleanAcademicYear } : {}),
        updatedBy: actorUid,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  await writeAttendanceAuditLog(schoolId, {
    attendanceType: 'class',
    sessionId,
    rombel: session.rombel,
    semester: cleanSemester,
    academicYear: cleanAcademicYear || '2025/2026',
    date: cleanDate,
    action: auditAction,
    origin: options?.origin === 'offline_sync' ? 'offline_sync' : 'online',
    actorUid,
    actorName: options?.actorName || auth.currentUser?.displayName || actorUid,
    actorRole: options?.actorRole || 'homeroom',
    summary: `Absensi Kelas ${session.rombel} (${cleanDate}): ${summarizeAttendanceCountsForAudit(cleanRecords)}`,
  });

  return {
    id: sessionId,
    ...(session.referenceCode?.trim()
      ? { referenceCode: session.referenceCode.trim().toUpperCase().slice(0, 40) }
      : {}),
    rombel: session.rombel,
    semester: cleanSemester,
    ...(cleanAcademicYear ? { academicYear: cleanAcademicYear } : {}),
    date: cleanDate,
    records: cleanRecords,
    authorId: snap.exists()
      ? (typeof snap.data()?.authorId === 'string' ? snap.data()?.authorId : actorUid)
      : actorUid,
    updatedAt: new Date().toISOString(),
    updatedBy: actorUid,
  };
}

export async function deleteCloudAttendanceSession(
  targetSchoolIdRaw: string,
  sessionIdRaw: string,
  meta?: {
    rombel?: RombelId;
    semester?: Semester;
    academicYear?: string;
    date?: string;
    actorName?: string;
    actorRole?: AttendanceAuditActorRole;
  },
): Promise<void> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const actorUid = await refreshVerifiedActorUid();
  const sessionId = sanitizeId(sessionIdRaw);
  if (!sessionId) return;
  const path = `schools/${schoolId}/attendance/${sessionId}`;
  try {
    await deleteDoc(doc(db, 'schools', schoolId, 'attendance', sessionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
  if (meta?.rombel && meta?.date && isValidAttendanceDate(meta.date)) {
    await writeAttendanceAuditLog(schoolId, {
      attendanceType: 'class',
      sessionId,
      rombel: meta.rombel,
      semester: meta.semester === '2' ? '2' : '1',
      academicYear: meta.academicYear || '2025/2026',
      date: meta.date,
      action: 'delete',
      origin: 'online',
      actorUid,
      actorName: meta.actorName || auth.currentUser?.displayName || actorUid,
      actorRole: meta.actorRole || 'admin',
      summary: `Menghapus catatan absensi kelas ${meta.rombel} tanggal ${meta.date}`,
    });
  }
}

export async function saveCloudClassSettingsOverride(
  targetSchoolIdRaw: string,
  rombelRaw: RombelId,
  patch: Pick<ClassProfile, 'assistantTeacher' | 'room' | 'capacity' | 'notes'>,
): Promise<void> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const actorUid = await refreshVerifiedActorUid();
  const rombel = rombelRaw.trim();
  if (!isValidRombelId(rombel)) {
    throw new Error('Kode rombel tidak valid.');
  }
  const path = `schools/${schoolId}/classSettings/${rombel}`;
  const ref = doc(db, 'schools', schoolId, 'classSettings', rombel);
  const cleanAssistant = (patch.assistantTeacher || '').trim().slice(0, 100);
  const cleanRoom = (patch.room || '').trim().slice(0, 60);
  const cleanCapacity =
    typeof patch.capacity === 'number' && Number.isFinite(patch.capacity) && patch.capacity > 0
      ? Math.max(1, Math.min(100, Math.round(patch.capacity)))
      : null;
  const cleanNotes = (patch.notes || '').trim().slice(0, 500);

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (!snap.exists()) {
    try {
      await setDoc(ref, {
        rombel,
        assistantTeacher: cleanAssistant || null,
        room: cleanRoom || null,
        capacity: cleanCapacity,
        notes: cleanNotes || null,
        authorId: actorUid,
        updatedBy: actorUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  } else {
    try {
      await updateDoc(ref, {
        assistantTeacher: cleanAssistant || null,
        room: cleanRoom || null,
        capacity: cleanCapacity,
        notes: cleanNotes || null,
        updatedBy: actorUid,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }
}

export async function loadCloudScheduleById(
  targetSchoolIdRaw: string,
  scheduleIdRaw: string,
): Promise<TeachingSchedule | null> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const scheduleId = sanitizeId(scheduleIdRaw);
  if (!scheduleId) return null;
  const snap = await getDoc(doc(db, 'schools', schoolId, 'schedules', scheduleId));
  if (!snap.exists()) return null;
  const d = snap.data();
  return normalizeTeachingSchedule(
    {
      id: snap.id,
      rombel: typeof d.rombel === 'string' ? d.rombel : '',
      subjectId: typeof d.subjectId === 'string' ? d.subjectId : '',
      teacherUid: typeof d.teacherUid === 'string' ? d.teacherUid : '',
      teacherName: typeof d.teacherName === 'string' ? d.teacherName : '',
      dayOfWeek: typeof d.dayOfWeek === 'number' ? (d.dayOfWeek as TeachingSchedule['dayOfWeek']) : 1,
      startTime: typeof d.startTime === 'string' ? d.startTime : '07:30',
      endTime: typeof d.endTime === 'string' ? d.endTime : '08:40',
      semester: d.semester === '2' ? '2' : '1',
      academicYear: typeof d.academicYear === 'string' ? d.academicYear : '2025/2026',
      effectiveFrom: typeof d.effectiveFrom === 'string' ? d.effectiveFrom : undefined,
      effectiveTo: typeof d.effectiveTo === 'string' ? d.effectiveTo : undefined,
      isActive: d.isActive !== false,
      notes: typeof d.notes === 'string' ? d.notes : undefined,
      authorId: typeof d.authorId === 'string' ? d.authorId : undefined,
      updatedBy: typeof d.updatedBy === 'string' ? d.updatedBy : undefined,
      createdAt: firestoreTimestampToIso(d.createdAt),
      updatedAt: firestoreTimestampToIso(d.updatedAt),
    },
    snap.id,
  );
}

export async function saveCloudSchedule(
  targetSchoolIdRaw: string,
  schedule: Omit<TeachingSchedule, 'id'> & { id?: string },
): Promise<TeachingSchedule> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const actorUid = await refreshVerifiedActorUid();
  const normalized = normalizeTeachingSchedule(
    {
      ...schedule,
      id:
        schedule.id ||
        buildTeachingScheduleId({
          semester: schedule.semester,
          academicYear: schedule.academicYear,
          rombel: schedule.rombel,
          subjectId: schedule.subjectId,
          dayOfWeek: schedule.dayOfWeek,
          startTime: schedule.startTime,
        }),
    },
    schedule.id,
  );
  if (!normalized) {
    throw new Error('Data jadwal mengajar tidak lengkap atau format tidak valid.');
  }

  const path = `schools/${schoolId}/schedules/${normalized.id}`;
  const ref = doc(db, 'schools', schoolId, 'schedules', normalized.id);
  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  const commonFields = {
    ...(normalized.referenceCode?.trim()
      ? { referenceCode: normalized.referenceCode.trim().toUpperCase().slice(0, 40) }
      : {}),
    rombel: normalized.rombel,
    subjectId: normalized.subjectId,
    teacherUid: normalized.teacherUid,
    teacherName: normalized.teacherName,
    dayOfWeek: normalized.dayOfWeek,
    startTime: normalized.startTime,
    endTime: normalized.endTime,
    semester: normalized.semester,
    academicYear: normalized.academicYear,
    effectiveFrom: normalized.effectiveFrom || null,
    effectiveTo: normalized.effectiveTo || null,
    isActive: normalized.isActive,
    notes: normalized.notes || null,
    updatedBy: actorUid,
  };

  if (!snap.exists()) {
    try {
      await setDoc(ref, {
        ...commonFields,
        authorId: actorUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  } else {
    try {
      await updateDoc(ref, {
        ...commonFields,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  return {
    ...normalized,
    authorId: snap.exists()
      ? (typeof snap.data()?.authorId === 'string' ? snap.data()?.authorId : actorUid)
      : actorUid,
    updatedBy: actorUid,
    updatedAt: new Date().toISOString(),
  };
}

export async function deleteCloudSchedule(
  targetSchoolIdRaw: string,
  scheduleIdRaw: string,
): Promise<void> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  await refreshVerifiedActorUid();
  const scheduleId = sanitizeId(scheduleIdRaw);
  if (!scheduleId) return;
  const path = `schools/${schoolId}/schedules/${scheduleId}`;
  try {
    await deleteDoc(doc(db, 'schools', schoolId, 'schedules', scheduleId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadCloudSubjectAttendanceSessionById(
  targetSchoolIdRaw: string,
  sessionIdRaw: string,
): Promise<SubjectAttendanceSession | null> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const sessionId = sanitizeId(sessionIdRaw);
  if (!sessionId) return null;
  const snap = await getDoc(doc(db, 'schools', schoolId, 'subjectAttendanceSessions', sessionId));
  if (!snap.exists()) return null;
  const d = snap.data();
  return normalizeSubjectAttendanceSession(
    {
      id: snap.id,
      rombel: typeof d.rombel === 'string' ? d.rombel : '',
      subjectId: typeof d.subjectId === 'string' ? d.subjectId : '',
      scheduleId: typeof d.scheduleId === 'string' ? d.scheduleId : '',
      teacherUid: typeof d.teacherUid === 'string' ? d.teacherUid : '',
      teacherName: typeof d.teacherName === 'string' ? d.teacherName : '',
      semester: d.semester === '2' ? '2' : '1',
      academicYear: typeof d.academicYear === 'string' ? d.academicYear : '2025/2026',
      date: typeof d.date === 'string' ? d.date : '',
      dayOfWeek: typeof d.dayOfWeek === 'number' ? (d.dayOfWeek as SubjectAttendanceSession['dayOfWeek']) : undefined,
      startTime: typeof d.startTime === 'string' ? d.startTime : undefined,
      endTime: typeof d.endTime === 'string' ? d.endTime : undefined,
      status:
        d.status === 'locked'
          ? 'locked'
          : d.status === 'draft'
            ? 'draft'
            : 'submitted',
      records: d.records as SubjectAttendanceSession['records'],
      authorId: typeof d.authorId === 'string' ? d.authorId : undefined,
      updatedAt: firestoreTimestampToIso(d.updatedAt),
      updatedBy: typeof d.updatedBy === 'string' ? d.updatedBy : undefined,
    },
    snap.id,
  );
}

export async function saveCloudSubjectAttendanceSession(
  targetSchoolIdRaw: string,
  session: Omit<SubjectAttendanceSession, 'id' | 'dayOfWeek'> & {
    id?: string;
    dayOfWeek?: SubjectAttendanceSession['dayOfWeek'];
  },
  options?: {
    origin?: 'online' | 'offline_sync';
    actorName?: string;
    actorRole?: AttendanceAuditActorRole;
    baseUpdatedAt?: string;
    forceOverwrite?: boolean;
    isAdmin?: boolean;
  },
): Promise<SubjectAttendanceSession> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const actorUid = await refreshVerifiedActorUid();
  if (!isValidRombelId(session.rombel) || !session.subjectId || !session.scheduleId) {
    throw new Error('Data kelas, mata pelajaran, atau jadwal sesi tidak lengkap.');
  }
  if (!isValidAttendanceDate(session.date)) {
    throw new Error('Tanggal absensi mata pelajaran tidak valid.');
  }

  const cleanDate = session.date.trim();
  const weekday = getIsoWeekdayFromDate(cleanDate);
  if (!weekday) {
    throw new Error('Tanggal absensi tidak dapat diproses ke hari kalender.');
  }
  const [dateYear, dateMonth, dateDay] = cleanDate.split('-').map(Number);

  const normalized = normalizeSubjectAttendanceSession(
    {
      ...session,
      dayOfWeek: weekday,
      id:
        session.id ||
        buildSubjectAttendanceSessionId({
          semester: session.semester,
          rombel: session.rombel,
          subjectId: session.subjectId,
          scheduleId: session.scheduleId,
          date: cleanDate,
          academicYear: session.academicYear,
        }),
    },
    session.id,
  );
  if (!normalized) {
    throw new Error('Format sesi absensi mata pelajaran tidak valid.');
  }

  const cleanRecords = sanitizeAttendanceRecords(normalized.records);
  const path = `schools/${schoolId}/subjectAttendanceSessions/${normalized.id}`;
  const ref = doc(db, 'schools', schoolId, 'subjectAttendanceSessions', normalized.id);

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  let auditAction: 'create' | 'update' = 'create';
  if (!snap.exists()) {
    try {
      await setDoc(ref, {
        ...(normalized.referenceCode?.trim()
          ? { referenceCode: normalized.referenceCode.trim().toUpperCase().slice(0, 40) }
          : {}),
        rombel: normalized.rombel,
        subjectId: normalized.subjectId,
        scheduleId: normalized.scheduleId,
        teacherUid: normalized.teacherUid,
        teacherName: normalized.teacherName,
        semester: normalized.semester,
        academicYear: normalized.academicYear,
        date: normalized.date,
        dateYear,
        dateMonth,
        dateDay,
        dayOfWeek: weekday,
        startTime: normalized.startTime || null,
        endTime: normalized.endTime || null,
        status: normalized.status,
        records: cleanRecords,
        authorId: actorUid,
        updatedBy: actorUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  } else {
    auditAction = 'update';
    const existingData = snap.data();
    if (!options?.isAdmin && existingData?.status === 'locked') {
      throw new Error('Sesi absensi mata pelajaran ini sudah dikunci oleh Admin.');
    }
    const serverUpdatedAt = firestoreTimestampToIso(existingData?.updatedAt);
    if (
      !options?.forceOverwrite &&
      options?.baseUpdatedAt &&
      serverUpdatedAt &&
      serverUpdatedAt > options.baseUpdatedAt
    ) {
      throw new Error(
        `CONFLICT: Sesi absensi mapel ${normalized.subjectId} kelas ${normalized.rombel} tanggal ${cleanDate} telah diubah di server (${serverUpdatedAt}).`,
      );
    }
    try {
      await updateDoc(ref, {
        records: cleanRecords,
        status: normalized.status,
        ...(normalized.startTime ? { startTime: normalized.startTime } : {}),
        ...(normalized.endTime ? { endTime: normalized.endTime } : {}),
        ...(options?.isAdmin ? { teacherName: normalized.teacherName } : {}),
        updatedBy: actorUid,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  await writeAttendanceAuditLog(schoolId, {
    attendanceType: 'subject',
    sessionId: normalized.id,
    rombel: normalized.rombel,
    subjectId: normalized.subjectId,
    scheduleId: normalized.scheduleId,
    semester: normalized.semester,
    academicYear: normalized.academicYear,
    date: normalized.date,
    action: auditAction,
    origin: options?.origin === 'offline_sync' ? 'offline_sync' : 'online',
    actorUid,
    actorName: options?.actorName || auth.currentUser?.displayName || actorUid,
    actorRole: options?.actorRole || (options?.isAdmin ? 'admin' : 'subject_teacher'),
    summary: `Absensi Mapel ${normalized.subjectId.toUpperCase()} Kelas ${normalized.rombel} (${normalized.date}): ${summarizeAttendanceCountsForAudit(cleanRecords)}`,
  });

  return {
    ...normalized,
    records: cleanRecords,
    dayOfWeek: weekday,
    authorId: snap.exists()
      ? (typeof snap.data()?.authorId === 'string' ? snap.data()?.authorId : actorUid)
      : actorUid,
    updatedAt: new Date().toISOString(),
    updatedBy: actorUid,
  };
}

export async function setCloudSubjectAttendanceLock(
  targetSchoolIdRaw: string,
  session: SubjectAttendanceSession,
  locked: boolean,
  actorName?: string,
): Promise<SubjectAttendanceSession> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const actorUid = await refreshVerifiedActorUid();
  const nextStatus: SubjectAttendanceSessionStatus = locked ? 'locked' : 'submitted';
  const path = `schools/${schoolId}/subjectAttendanceSessions/${session.id}`;
  try {
    await updateDoc(doc(db, 'schools', schoolId, 'subjectAttendanceSessions', session.id), {
      status: nextStatus,
      updatedBy: actorUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  await writeAttendanceAuditLog(schoolId, {
    attendanceType: 'subject',
    sessionId: session.id,
    rombel: session.rombel,
    subjectId: session.subjectId,
    scheduleId: session.scheduleId,
    semester: session.semester,
    academicYear: session.academicYear,
    date: session.date,
    action: locked ? 'lock' : 'unlock',
    origin: 'online',
    actorUid,
    actorName: actorName || auth.currentUser?.displayName || actorUid,
    actorRole: 'admin',
    summary: `${locked ? 'Mengunci' : 'Membuka kunci'} sesi absensi mapel ${session.subjectId.toUpperCase()} Kelas ${session.rombel} (${session.date})`,
  });

  return {
    ...session,
    status: nextStatus,
    updatedAt: new Date().toISOString(),
    updatedBy: actorUid,
  };
}

export async function deleteCloudSubjectAttendanceSession(
  targetSchoolIdRaw: string,
  session: SubjectAttendanceSession,
  actorName?: string,
): Promise<void> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const actorUid = await refreshVerifiedActorUid();
  const sessionId = sanitizeId(session.id);
  if (!sessionId) return;
  const path = `schools/${schoolId}/subjectAttendanceSessions/${sessionId}`;
  try {
    await deleteDoc(doc(db, 'schools', schoolId, 'subjectAttendanceSessions', sessionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }

  await writeAttendanceAuditLog(schoolId, {
    attendanceType: 'subject',
    sessionId,
    rombel: session.rombel,
    subjectId: session.subjectId,
    scheduleId: session.scheduleId,
    semester: session.semester,
    academicYear: session.academicYear,
    date: session.date,
    action: 'delete',
    origin: 'online',
    actorUid,
    actorName: actorName || auth.currentUser?.displayName || actorUid,
    actorRole: 'admin',
    summary: `Menghapus sesi absensi mapel ${session.subjectId.toUpperCase()} Kelas ${session.rombel} (${session.date})`,
  });
}


export async function saveCloudTeachingAssignment(
  targetSchoolIdRaw: string,
  assignmentInput: Omit<TeachingAssignment, 'id' | 'assignedByUid' | 'assignedByName'> & {
    id?: string;
    assignedByUid?: string;
    assignedByName?: string;
  },
  meta: {
    isAdmin: boolean;
    actorName: string;
    subjectName: string;
    previousAssignment?: TeachingAssignment | null;
    action?: TeachingAssignmentHistoryAction;
  },
): Promise<{
  assignment: TeachingAssignment;
  historyEntry: TeachingAssignmentHistoryEntry;
}> {
  if (!meta.isAdmin) {
    throw new Error(
      'Akses ditolak: Penugasan guru mata pelajaran hanya dapat dibuat atau diubah oleh Operator/Admin Sekolah.',
    );
  }
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const actorUid = await refreshVerifiedActorUid();
  const assignmentId =
    assignmentInput.id && sanitizeId(assignmentInput.id)
      ? sanitizeId(assignmentInput.id)
      : buildTeachingAssignmentId({
          academicYear: assignmentInput.academicYear,
          semester: assignmentInput.semester,
          rombel: assignmentInput.rombel,
          subjectId: assignmentInput.subjectId,
          teacherUid: assignmentInput.teacherUid,
        });

  const nowIso = new Date().toISOString();
  const assignmentPath = `schools/${schoolId}/teachingAssignments/${assignmentId}`;
  const ref = doc(db, 'schools', schoolId, 'teachingAssignments', assignmentId);

  const existingSnap = await getDoc(ref).catch(() => null);
  const isUpdate = Boolean(existingSnap?.exists());

  const cleanAssignment: TeachingAssignment = {
    id: assignmentId,
    ...(assignmentInput.referenceCode?.trim()
      ? { referenceCode: assignmentInput.referenceCode.trim().toUpperCase().slice(0, 40) }
      : typeof existingSnap?.data()?.referenceCode === 'string' && existingSnap.data()?.referenceCode
        ? { referenceCode: String(existingSnap.data()?.referenceCode).trim().toUpperCase().slice(0, 40) }
        : {}),
    teacherUid: sanitizeId(assignmentInput.teacherUid),
    teacherName: assignmentInput.teacherName.trim().slice(0, 100) || assignmentInput.teacherUid,
    subjectId: sanitizeSubjectId(assignmentInput.subjectId),
    rombel: assignmentInput.rombel,
    curriculum: (assignmentInput.curriculum || 'Kurikulum Merdeka').trim().slice(0, 80),
    academicYear: assignmentInput.academicYear.trim().slice(0, 20),
    semester: assignmentInput.semester === '2' ? '2' : '1',
    ...(typeof assignmentInput.jpPerWeek === 'number' && Number.isFinite(assignmentInput.jpPerWeek)
      ? { jpPerWeek: Math.max(1, Math.min(20, Math.round(assignmentInput.jpPerWeek))) }
      : {}),
    status:
      assignmentInput.status === 'inactive' || assignmentInput.status === 'ended'
        ? assignmentInput.status
        : 'active',
    startDate: assignmentInput.startDate || nowIso.slice(0, 10),
    ...(assignmentInput.endDate ? { endDate: assignmentInput.endDate } : {}),
    assignedByUid: isUpdate
      ? String(existingSnap?.data()?.assignedByUid || actorUid)
      : actorUid,
    assignedByName: isUpdate
      ? String(existingSnap?.data()?.assignedByName || meta.actorName)
      : meta.actorName.trim().slice(0, 100) || actorUid,
    allowCoTeaching: Boolean(assignmentInput.allowCoTeaching),
    ...(assignmentInput.notes?.trim()
      ? { notes: assignmentInput.notes.trim().slice(0, 300) }
      : {}),
    createdAt: isUpdate
      ? firestoreTimestampToIso(existingSnap?.data()?.createdAt) || nowIso
      : nowIso,
    updatedAt: nowIso,
  };

  const firestorePayload: Record<string, unknown> = {
    ...(cleanAssignment.referenceCode ? { referenceCode: cleanAssignment.referenceCode } : {}),
    teacherUid: cleanAssignment.teacherUid,
    teacherName: cleanAssignment.teacherName,
    subjectId: cleanAssignment.subjectId,
    rombel: cleanAssignment.rombel,
    curriculum: cleanAssignment.curriculum,
    academicYear: cleanAssignment.academicYear,
    semester: cleanAssignment.semester,
    ...(cleanAssignment.jpPerWeek !== undefined
      ? { jpPerWeek: cleanAssignment.jpPerWeek }
      : { jpPerWeek: null }),
    status: cleanAssignment.status,
    startDate: cleanAssignment.startDate,
    endDate: cleanAssignment.endDate || null,
    assignedByUid: cleanAssignment.assignedByUid,
    assignedByName: cleanAssignment.assignedByName,
    allowCoTeaching: Boolean(cleanAssignment.allowCoTeaching),
    notes: cleanAssignment.notes || null,
    updatedBy: actorUid,
    createdAt: isUpdate ? existingSnap?.data()?.createdAt || serverTimestamp() : serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(ref, firestorePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, assignmentPath);
  }

  // Record immutable assignment history
  const prev = meta.previousAssignment || null;
  const resolvedAction: TeachingAssignmentHistoryAction =
    meta.action ||
    (!isUpdate
      ? 'created'
      : prev && prev.teacherUid !== cleanAssignment.teacherUid
        ? 'reassigned'
        : cleanAssignment.status === 'ended'
          ? 'ended'
          : cleanAssignment.status === 'inactive'
            ? 'deactivated'
            : prev?.status !== 'active' && cleanAssignment.status === 'active'
              ? 'reactivated'
              : 'updated');

  const summary =
    resolvedAction === 'created'
      ? `Menugaskan ${cleanAssignment.teacherName} mengampu ${meta.subjectName} kelas ${cleanAssignment.rombel} (TA ${cleanAssignment.academicYear} Sem ${cleanAssignment.semester}).`
      : resolvedAction === 'reassigned'
        ? `Mengganti pengampu ${meta.subjectName} kelas ${cleanAssignment.rombel} dari ${prev?.teacherName || prev?.teacherUid || '-'} menjadi ${cleanAssignment.teacherName}.`
        : resolvedAction === 'ended'
          ? `Mengakhiri penugasan ${cleanAssignment.teacherName} pada ${meta.subjectName} kelas ${cleanAssignment.rombel}.`
          : resolvedAction === 'deactivated'
            ? `Menonaktifkan penugasan ${cleanAssignment.teacherName} pada ${meta.subjectName} kelas ${cleanAssignment.rombel}.`
            : resolvedAction === 'reactivated'
              ? `Mengaktifkan kembali penugasan ${cleanAssignment.teacherName} pada ${meta.subjectName} kelas ${cleanAssignment.rombel}.`
              : `Memperbarui detail penugasan ${cleanAssignment.teacherName} pada ${meta.subjectName} kelas ${cleanAssignment.rombel}.`;

  const historyId = sanitizeId(`asgh_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const historyEntry: TeachingAssignmentHistoryEntry = {
    id: historyId,
    assignmentId,
    action: resolvedAction,
    subjectId: cleanAssignment.subjectId,
    subjectName: meta.subjectName.slice(0, 100),
    rombel: cleanAssignment.rombel,
    academicYear: cleanAssignment.academicYear,
    semester: cleanAssignment.semester,
    ...(prev?.teacherUid ? { previousTeacherUid: prev.teacherUid } : {}),
    ...(prev?.teacherName ? { previousTeacherName: prev.teacherName } : {}),
    newTeacherUid: cleanAssignment.teacherUid,
    newTeacherName: cleanAssignment.teacherName,
    actorUid,
    actorName: meta.actorName.trim().slice(0, 100) || actorUid,
    summary: summary.slice(0, 400),
    createdAt: nowIso,
  };

  try {
    await setDoc(doc(db, 'schools', schoolId, 'teachingAssignmentHistory', historyId), {
      assignmentId: historyEntry.assignmentId,
      action: historyEntry.action,
      subjectId: historyEntry.subjectId,
      subjectName: historyEntry.subjectName,
      rombel: historyEntry.rombel,
      academicYear: historyEntry.academicYear,
      semester: historyEntry.semester,
      ...(historyEntry.previousTeacherUid
        ? { previousTeacherUid: historyEntry.previousTeacherUid }
        : {}),
      ...(historyEntry.previousTeacherName
        ? { previousTeacherName: historyEntry.previousTeacherName }
        : {}),
      newTeacherUid: historyEntry.newTeacherUid,
      newTeacherName: historyEntry.newTeacherName,
      actorUid: historyEntry.actorUid,
      actorName: historyEntry.actorName,
      summary: historyEntry.summary,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Gagal mencatat riwayat penugasan di Firestore:', err);
  }

  return { assignment: cleanAssignment, historyEntry };
}

export async function saveCloudLearningPlan(
  targetSchoolIdRaw: string,
  plan: AssignmentLearningPlan,
  assignment: TeachingAssignment,
  meta: { isAdmin: boolean; currentUserUid: string },
): Promise<AssignmentLearningPlan> {
  if (!canEditAssignmentLearningPlan(assignment, meta.currentUserUid, meta.isAdmin)) {
    throw new Error(
      'Akses ditolak: Anda hanya dapat mengelola TP, KKTP, dan perangkat pembelajaran untuk penugasan aktif milik Anda sendiri.',
    );
  }

  const schoolId = sanitizeId(targetSchoolIdRaw);
  const actorUid = await refreshVerifiedActorUid();
  const planId = sanitizeId(assignment.id);
  const planPath = `schools/${schoolId}/learningPlans/${planId}`;
  const ref = doc(db, 'schools', schoolId, 'learningPlans', planId);
  const nowIso = new Date().toISOString();

  const cleanGradingMethodConfig = plan.gradingMethodConfig
    ? (JSON.parse(JSON.stringify(plan.gradingMethodConfig)) as AssignmentLearningPlan['gradingMethodConfig'])
    : undefined;

  const cleanPlan: AssignmentLearningPlan = {
    ...plan,
    id: planId,
    assignmentId: planId,
    subjectId: assignment.subjectId,
    rombel: assignment.rombel,
    teacherUid: assignment.teacherUid,
    curriculum: assignment.curriculum,
    academicYear: assignment.academicYear,
    semester: assignment.semester,
    slmCount: clampSlmCount(plan.slmCount),
    learningTargets: plan.learningTargets.slice(0, 10),
    learningResources: plan.learningResources.slice(0, 40),
    ...(cleanGradingMethodConfig ? { gradingMethodConfig: cleanGradingMethodConfig } : {}),
    history: (plan.history || []).slice(0, 50),
    updatedAt: nowIso,
    updatedBy: actorUid,
  };

  try {
    await setDoc(ref, {
      assignmentId: cleanPlan.assignmentId,
      subjectId: cleanPlan.subjectId,
      rombel: cleanPlan.rombel,
      teacherUid: cleanPlan.teacherUid,
      curriculum: cleanPlan.curriculum,
      academicYear: cleanPlan.academicYear,
      semester: cleanPlan.semester,
      slmCount: cleanPlan.slmCount,
      kkmOverride: cleanPlan.kkmOverride ?? null,
      learningTargets: JSON.parse(JSON.stringify(cleanPlan.learningTargets)),
      learningResources: JSON.parse(JSON.stringify(cleanPlan.learningResources)),
      gradingMethodConfig: cleanGradingMethodConfig ?? null,
      history: JSON.parse(JSON.stringify(cleanPlan.history)),
      authorId: actorUid,
      updatedBy: actorUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, planPath);
  }

  return cleanPlan;
}

export async function saveCloudTimetable(
  targetSchoolIdRaw: string,
  config: SchoolTimetableConfig,
  meta: { isAdmin: boolean },
): Promise<SchoolTimetableConfig> {
  if (!meta.isAdmin) {
    throw new Error(
      'Akses ditolak: Hanya Operator/Admin Sekolah yang dapat menyusun atau mengubah Matriks Penjadwalan Sekolah.',
    );
  }
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const actorUid = await refreshVerifiedActorUid();
  const timetableId = sanitizeId(config.id);
  const ttPath = `schools/${schoolId}/timetables/${timetableId}`;
  const ref = doc(db, 'schools', schoolId, 'timetables', timetableId);
  const nowIso = new Date().toISOString();

  const cleanConfig: SchoolTimetableConfig = {
    ...config,
    id: timetableId,
    academicYear: (config.academicYear || '2025/2026').trim().slice(0, 20),
    semester: config.semester === '2' ? '2' : '1',
    updatedAt: nowIso,
    updatedBy: actorUid,
  };

  try {
    await setDoc(ref, {
      academicYear: cleanConfig.academicYear,
      semester: cleanConfig.semester,
      ...(cleanConfig.status ? { status: cleanConfig.status } : {}),
      ...(cleanConfig.version ? { version: cleanConfig.version } : {}),
      ...(cleanConfig.publishedAt ? { publishedAt: cleanConfig.publishedAt } : {}),
      ...(cleanConfig.publishedBy ? { publishedBy: cleanConfig.publishedBy } : {}),
      ...(cleanConfig.publishedByName ? { publishedByName: cleanConfig.publishedByName } : {}),
      ...(cleanConfig.publicationNotes ? { publicationNotes: cleanConfig.publicationNotes } : {}),
      ...(cleanConfig.publications ? { publications: cleanConfig.publications.slice(0, 50) } : {}),
      meta: cleanConfig.meta,
      activeDays: cleanConfig.activeDays,
      periods: cleanConfig.periods,
      ...(cleanConfig.dayPeriodOverrides ? { dayPeriodOverrides: cleanConfig.dayPeriodOverrides } : {}),
      ...(cleanConfig.rooms ? { rooms: cleanConfig.rooms.slice(0, 100) } : {}),
      ...(cleanConfig.teacherAvailability ? { teacherAvailability: cleanConfig.teacherAvailability } : {}),
      curriculumTargetJp: cleanConfig.curriculumTargetJp,
      teacherLoads: cleanConfig.teacherLoads,
      cells: cleanConfig.cells,
      ...(cleanConfig.substitutions ? { substitutions: cleanConfig.substitutions.slice(0, 200) } : {}),
      ...(cleanConfig.cancellations ? { cancellations: cleanConfig.cancellations.slice(0, 200) } : {}),
      ...(cleanConfig.changeLogs ? { changeLogs: cleanConfig.changeLogs.slice(0, 100) } : {}),
      ...(cleanConfig.teacherCodeMap ? { teacherCodeMap: cleanConfig.teacherCodeMap } : {}),
      ...(cleanConfig.subjectCodeMap ? { subjectCodeMap: cleanConfig.subjectCodeMap } : {}),
      updatedBy: actorUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, ttPath);
  }

  return cleanConfig;
}

export async function createCloudScheduleChangeRequest(
  targetSchoolIdRaw: string,
  req: Omit<ScheduleChangeRequest, 'id' | 'requesterUid' | 'status' | 'createdAt' | 'updatedAt'>,
): Promise<ScheduleChangeRequest> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const actorUid = await refreshVerifiedActorUid();
  const reqId = sanitizeId(`sreq_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const reqPath = `schools/${schoolId}/scheduleChangeRequests/${reqId}`;
  const ref = doc(db, 'schools', schoolId, 'scheduleChangeRequests', reqId);
  const nowIso = new Date().toISOString();

  const clean: ScheduleChangeRequest = {
    ...req,
    id: reqId,
    timetableId: sanitizeId(req.timetableId),
    requesterUid: actorUid,
    requesterName: (req.requesterName || actorUid).trim().slice(0, 100),
    reason: req.reason.trim().slice(0, 500),
    status: 'pending',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  try {
    await setDoc(ref, {
      timetableId: clean.timetableId,
      academicYear: clean.academicYear,
      semester: clean.semester,
      requesterUid: clean.requesterUid,
      requesterName: clean.requesterName,
      requestType: clean.requestType,
      sourceCellKey: clean.sourceCellKey,
      sourceDay: clean.sourceDay,
      sourcePeriodNo: clean.sourcePeriodNo,
      sourceRombel: clean.sourceRombel,
      subjectId: clean.subjectId,
      ...(clean.proposedDay ? { proposedDay: clean.proposedDay } : {}),
      ...(clean.proposedPeriodNo ? { proposedPeriodNo: clean.proposedPeriodNo } : {}),
      ...(clean.proposedRoomId ? { proposedRoomId: clean.proposedRoomId } : {}),
      ...(clean.proposedRoomName ? { proposedRoomName: clean.proposedRoomName } : {}),
      ...(clean.targetTeacherUid ? { targetTeacherUid: clean.targetTeacherUid } : {}),
      ...(clean.targetTeacherName ? { targetTeacherName: clean.targetTeacherName } : {}),
      reason: clean.reason,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, reqPath);
  }
  return clean;
}

export async function updateCloudScheduleChangeRequestStatus(
  targetSchoolIdRaw: string,
  request: ScheduleChangeRequest,
  nextStatus: ScheduleChangeRequest['status'],
  meta: { isAdmin: boolean; actorName: string; reviewNote?: string },
): Promise<ScheduleChangeRequest> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const actorUid = await refreshVerifiedActorUid();
  if (!meta.isAdmin && (request.requesterUid !== actorUid || nextStatus !== 'cancelled')) {
    throw new Error('Akses ditolak: Guru hanya dapat membatalkan permintaannya sendiri yang masih menunggu.');
  }
  const reqId = sanitizeId(request.id);
  const reqPath = `schools/${schoolId}/scheduleChangeRequests/${reqId}`;
  const ref = doc(db, 'schools', schoolId, 'scheduleChangeRequests', reqId);
  const nowIso = new Date().toISOString();

  const patch: Record<string, unknown> = {
    status: nextStatus,
    updatedAt: serverTimestamp(),
  };
  if (meta.isAdmin) {
    patch.reviewedBy = actorUid;
    patch.reviewedByName = meta.actorName.trim().slice(0, 100);
    if (meta.reviewNote?.trim()) {
      patch.reviewNote = meta.reviewNote.trim().slice(0, 400);
    }
  }

  try {
    await updateDoc(ref, patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, reqPath);
  }

  return {
    ...request,
    status: nextStatus,
    ...(meta.isAdmin
      ? {
          reviewedBy: actorUid,
          reviewedByName: meta.actorName.trim().slice(0, 100),
          reviewNote: meta.reviewNote?.trim() || request.reviewNote,
        }
      : {}),
    updatedAt: nowIso,
  };
}

export async function createCloudScheduleNotification(
  targetSchoolIdRaw: string,
  payload: Omit<ScheduleNotificationItem, 'id' | 'createdBy' | 'createdAt' | 'readByUids'>,
  meta: { isAdmin: boolean },
): Promise<ScheduleNotificationItem> {
  if (!meta.isAdmin) {
    throw new Error('Hanya Operator/Admin yang dapat mengirim notifikasi jadwal sekolah.');
  }
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const actorUid = await refreshVerifiedActorUid();
  const notifId = sanitizeId(`snotif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const notifPath = `schools/${schoolId}/scheduleNotifications/${notifId}`;
  const ref = doc(db, 'schools', schoolId, 'scheduleNotifications', notifId);
  const nowIso = new Date().toISOString();

  const clean: ScheduleNotificationItem = {
    ...payload,
    id: notifId,
    timetableId: sanitizeId(payload.timetableId),
    title: payload.title.trim().slice(0, 140),
    message: payload.message.trim().slice(0, 600),
    createdBy: actorUid,
    createdAt: nowIso,
    readByUids: [],
  };

  try {
    await setDoc(ref, {
      timetableId: clean.timetableId,
      academicYear: clean.academicYear,
      semester: clean.semester,
      recipientUid: clean.recipientUid,
      type: clean.type,
      title: clean.title,
      message: clean.message,
      ...(clean.relatedCellKey ? { relatedCellKey: clean.relatedCellKey } : {}),
      createdBy: actorUid,
      createdAt: serverTimestamp(),
      readByUids: [],
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, notifPath);
  }
  return clean;
}

export async function markCloudScheduleNotificationRead(
  targetSchoolIdRaw: string,
  notif: ScheduleNotificationItem,
): Promise<ScheduleNotificationItem> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const actorUid = await refreshVerifiedActorUid();
  if (notif.readByUids.includes(actorUid)) return notif;
  const nextReadBy = [...notif.readByUids, actorUid].slice(0, 200);
  const ref = doc(db, 'schools', schoolId, 'scheduleNotifications', sanitizeId(notif.id));
  try {
    await updateDoc(ref, { readByUids: nextReadBy });
  } catch (error) {
    console.warn('Gagal menandai notifikasi jadwal dibaca:', error);
  }
  return { ...notif, readByUids: nextReadBy };
}

export async function deleteCloudGrade(
  targetSchoolIdRaw: string,
  gradeIdRaw: string,
): Promise<void> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const gradeId = sanitizeId(gradeIdRaw);
  const path = `schools/${schoolId}/grades/${gradeId}`;
  try {
    await deleteDoc(doc(db, 'schools', schoolId, 'grades', gradeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteCloudTeachingAssignment(
  targetSchoolIdRaw: string,
  assignmentIdRaw: string,
): Promise<void> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const assignmentId = sanitizeId(assignmentIdRaw);
  const path = `schools/${schoolId}/teachingAssignments/${assignmentId}`;
  try {
    await deleteDoc(doc(db, 'schools', schoolId, 'teachingAssignments', assignmentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteCloudLearningPlan(
  targetSchoolIdRaw: string,
  assignmentIdRaw: string,
): Promise<void> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const assignmentId = sanitizeId(assignmentIdRaw);
  const path = `schools/${schoolId}/learningPlans/${assignmentId}`;
  try {
    await deleteDoc(doc(db, 'schools', schoolId, 'learningPlans', assignmentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
