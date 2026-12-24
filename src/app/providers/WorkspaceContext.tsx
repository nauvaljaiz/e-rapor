import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  auth,
  googleProvider,
  mapFirebaseAuthError,
  resolveAuthGateState,
  testConnection,
  type AuthGateState,
} from '../../core/auth';
import {
  resolveUserAccessProfile,
  type UserAccessProfile,
} from '../../core/authorization/roleAccess';
import {
  addCloudAdmin,
  checkIsAdminUser,
  createCloudScheduleChangeRequest,
  createCloudScheduleNotification,
  createDefaultWorkspaceState,
  createReferenceCodeServiceForSchool,
  deleteCloudAttendanceSession,
  deleteCloudGrade,
  deleteCloudLearningPlan,
  deleteCloudSchedule,
  deleteCloudStudent,
  deleteCloudSubjectAttendanceSession,
  deleteCloudTeachingAssignment,
  ensureCloudSchoolDoc,
  ensureCurrentTeacherMember,
  ensureSingleSchoolMigratedForAdmin,
  formatCloudErrorMessage,
  getLocalWorkspaceOwnerUid,
  isBootstrappedAdminEmail,
  listCloudAdmins,
  listCloudAttendanceAuditLogs,
  listSchoolMembers,
  loadCloudDapodikDocs,
  loadCloudOverrides,
  loadLocalWorkspace,
  markCloudScheduleNotificationRead,
  mergeClassSettingsOverrides,
  mergeDapodikCloudDocsIntoState,
  persistMigratedReferenceCodesToCloud,
  processOfflineAttendanceQueue,
  removeCloudAdmin,
  removeSchoolMemberAndLink,
  resetSchoolCloudData,
  resetLocalWorkspace,
  saveCloudAttendanceSession,
  saveCloudClassSettingsOverride,
  saveCloudGrade,
  saveCloudGradesBatch,
  saveCloudLearningPlan,
  saveCloudRaporNote,
  saveCloudSchedule,
  saveCloudSchoolSettings,
  saveCloudStudent,
  saveCloudSubjectAttendanceSession,
  saveCloudSubjects,
  saveCloudTeachingAssignment,
  saveCloudTimetable,
  saveLocalWorkspace,
  setCloudSubjectAttendanceLock,
  setLocalWorkspaceOwnerUid,
  SINGLE_SCHOOL_ID,
  subscribeCloudStudents,
  subscribeCloudSubjects,
  subscribeTeacherMember,
  syncCloudStudentsRoster,
  updateCloudScheduleChangeRequestStatus,
  updateSchoolMemberAssignment,
  upsertSchoolMemberProfile,
  type RaporWorkspaceState,
  type ResetSchoolDataResult,
} from '../../core/api';
import type {
  AdminUserRecord,
  AssignmentLearningPlan,
  ClassAttendanceSession,
  ClassProfile,
  GradingConfig,
  OfflineAttendanceQueueItem,
  RombelId,
  SchoolMemberRecord,
  SchoolProfile,
  SchoolTimetableConfig,
  ScheduleChangeRequest,
  ScheduleNotificationItem,
  Semester,
  Student,
  StudentRaporNote,
  StudentSubjectGrade,
  SubjectAttendanceSession,
  SubjectInfo,
  TeachingAssignment,
  TeachingAssignmentHistoryAction,
  TeachingAssignmentStatus,
  TeachingSchedule,
} from '../../types/rapor';
import type {
  ReferenceCodeActor,
  ReferenceCodeAuditLog,
  ReferenceCodeConfig,
  ReferenceCodeEntityInput,
  ReferenceCodeMigrationStats,
  ReferenceEntityType,
} from '../../types/referenceCode';
import {
  createDefaultReferenceCodeConfig,
  isProvisionalOfflineCode,
} from '../../utils/referenceCodes';
import {
  canEditAssignmentLearningPlan,
  deriveMemberScopeFromAssignments,
  findAssignmentForSubjectRombel,
  findDuplicateSubjectFieldGroups,
  getActiveAssignmentsForTeacher,
  resolveSubjectWithAssignmentContext,
  validateTeachingAssignmentConflict,
} from '../../utils/teachingAssignments';
import {
  analyzeLegacyWorkspaceMigration,
  type LegacyMigrationPlan,
} from '../../utils/legacyDataMigration';
import { buildAttendanceSessionId } from '../../utils/attendance';
import {
  canEditClassAttendance,
  canEditSubjectAttendanceSession,
  getHomeroomRombelsForUser,
  resolveAttendanceAuditActorRole,
  type AttendanceAccessContext,
} from '../../utils/attendanceAccess';
import {
  isLikelyNetworkOfflineError,
  loadOfflineAttendanceQueue,
  removeOfflineQueueItem,
  saveOfflineAttendanceQueue,
  upsertOfflineQueueItem,
} from '../../utils/attendanceSync';
import {
  buildSubjectAttendanceSessionId,
  findScheduleTimeConflict,
} from '../../utils/subjectAttendance';
import {
  computeTeachingAssignmentSyncOps,
  propagateTeacherProfileToWorkspace,
  reconcileGtkTeachersWithMembers,
  type ManagedMemberMergePlan,
} from '../../utils/teacherSync';
import { loadDapodikState, saveDapodikState } from '../../utils/dapodikEngine';
import { convertTimetableToTeachingSchedules } from '../../utils/timetable';
import {
  canEditSubjectGrade,
  canManageSubject,
  createEmptyGrade,
  DEFAULT_GRADING_CONFIG,
  filterGradesForTeacher,
  filterSubjectsForTeacher,
  getAssignedRombels,
  getEffectiveAdminRombels,
  getEffectiveRombelsForSubject,
  getEffectiveSchoolRombels,
  getSubjectsForRombel,
  isSubjectAssignedToRombel,
  normalizeClassProfile,
  sortStudentsAlphabetically,
  syncHomeroomTeachersAndClassProfiles,
  syncSubjectsToAvailableRombels,
  type ParsedCsvRow,
} from '../../utils/grading';
import {
  notifyError,
  notifyNotice,
  notifySuccess,
  notifyWarning,
} from '../../utils/notifications';

function persistLocalWorkspaceForSession(
  next: RaporWorkspaceState,
  activeSchoolId: string,
  currentUid?: string,
  isAdmin?: boolean,
): void {
  if (!currentUid || !activeSchoolId || activeSchoolId === currentUid || !isAdmin) {
    saveLocalWorkspace(next);
    if (currentUid) {
      setLocalWorkspaceOwnerUid(currentUid);
    }
  }
}

function getTeacherSetupFlagKey(uid: string): string {
  return `erapor_teacher_setup_done_${uid}`;
}

function markTeacherSetupComplete(uid: string): void {
  try {
    localStorage.setItem(getTeacherSetupFlagKey(uid), '1');
  } catch (error) {
    console.warn('Gagal menyimpan status pengaturan guru di perangkat:', error);
  }
}

function isTeacherSetupComplete(uid: string): boolean {
  try {
    return localStorage.getItem(getTeacherSetupFlagKey(uid)) === '1';
  } catch (error) {
    console.warn('Gagal membaca status pengaturan guru dari perangkat:', error);
    return false;
  }
}

function resolveInitialSelection(
  subjects: SubjectInfo[],
  schoolRombels?: RombelId[],
): {
  rombel: RombelId;
  subjectId: string;
} {
  const assigned = getAssignedRombels(subjects, schoolRombels);
  const rombel = assigned[0] || schoolRombels?.[0] || '';
  const validSubjects = rombel ? getSubjectsForRombel(rombel, subjects) : subjects;
  const subjectId =
    validSubjects.find((s) => s.id === 'mtk')?.id || validSubjects[0]?.id || '';
  return { rombel, subjectId };
}

export interface WorkspaceContextValue {
  workspace: RaporWorkspaceState;
  schoolRombels: RombelId[];
  selectedRombel: RombelId;
  selectedSubjectId: string;
  selectedSemester: Semester;
  selectedStudentId: string | null;
  setSelectedRombel: (rombel: RombelId) => void;
  setSelectedSubjectId: (subjectId: string) => void;
  setSelectedSemester: (semester: Semester) => void;
  setSelectedStudentId: (studentId: string | null) => void;

  user: User | null;
  authReady: boolean;
  isAuthenticating: boolean;
  isEmailVerified: boolean;
  verifiedAdmin: boolean;
  isSignedIn: boolean;
  authGateState: AuthGateState;
  activeSchoolId: string;
  currentMember: SchoolMemberRecord | null;
  cloudSyncedReady: boolean;
  isSyncingCloud: boolean;
  adminUsers: AdminUserRecord[];
  schoolMembers: SchoolMemberRecord[];
  isRefreshingMembers: boolean;
  offlineQueue: OfflineAttendanceQueueItem[];
  isOnline: boolean;
  isSyncingOffline: boolean;

  accessCtx: AttendanceAccessContext;
  userAccessProfile: UserAccessProfile;
  visibleSubjects: SubjectInfo[];
  visibleGrades: Record<string, StudentSubjectGrade>;

  handleRefreshMembers: () => Promise<void>;
  handleManualCloudSync: () => Promise<void>;
  handleUpdateTeacherAssignment: (
    memberUid: string,
    assignedSubjectIds: string[],
    assignedRombels: RombelId[],
    homeroomRombels?: RombelId[],
    meta?: { displayName?: string; email?: string; nip?: string },
  ) => Promise<void>;
  handleSyncGtkTeacherToWorkspace: (params: {
    memberUid: string;
    displayName: string;
    email?: string;
    oldName?: string;
    nip?: string;
    jenisPtk?: string;
    aktif?: boolean;
  }) => Promise<SchoolMemberRecord | null>;
  handleMergeManagedTeacherMember: (plan: ManagedMemberMergePlan) => Promise<void>;
  handleRemoveMember: (memberUid: string) => Promise<void>;
  handleAddAdminUser: (uid: string, email: string, displayName: string) => Promise<void>;
  handleRemoveAdminUser: (uid: string) => Promise<void>;
  handleChangeRombel: (rombel: RombelId, options?: { enforceGradebookGuard?: boolean }) => void;
  handleSaveSubjects: (nextEditedSubjects: SubjectInfo[]) => Promise<void>;
  handleSaveTeachingAssignment: (
    assignment: Omit<TeachingAssignment, 'id' | 'assignedByUid' | 'assignedByName'> & {
      id?: string;
    },
    actionOverride?: TeachingAssignmentHistoryAction,
  ) => Promise<TeachingAssignment>;
  handleUpdateTeachingAssignmentStatus: (
    assignmentId: string,
    nextStatus: TeachingAssignmentStatus,
    endDate?: string,
  ) => Promise<void>;
  handleSaveLearningPlan: (
    assignmentId: string,
    plan: AssignmentLearningPlan,
  ) => Promise<AssignmentLearningPlan>;
  handleUpdateGrade: (updated: StudentSubjectGrade) => void;
  handleSaveGradesBatch: (records: StudentSubjectGrade[]) => Promise<void>;
  handleUpdateNote: (note: StudentRaporNote) => void;
  handleAddStudent: (
    student: Student,
    initialAttendance?: { sakit: number; ijin: number; alfa: number },
  ) => void;
  handleDeleteStudent: (studentId: string) => void;
  handleUpdateStudent: (updated: Student) => void;
  handleBatchUpdateStudents: (updatedList: Student[]) => void;
  handleImportStudentsBatch: (newStudents: Student[]) => void;
  handleImportCsvRows: (rombel: RombelId, rows: ParsedCsvRow[]) => void;
  handleImportXlsxStudents: (importedStudents: Student[], mode: 'replace' | 'merge') => Promise<void>;
  handleSaveSettings: (nextSchool: SchoolProfile, nextConfig: GradingConfig) => Promise<void>;
  handleSaveSchoolProfilePatch: (patch: Partial<SchoolProfile>) => Promise<void>;
  handleSaveSchoolClasses: (nextSchool: SchoolProfile) => Promise<void>;
  handleSaveClassSettingsOverride: (
    rombel: RombelId,
    patch: Pick<ClassProfile, 'assistantTeacher' | 'room' | 'capacity' | 'notes'>,
  ) => Promise<void>;
  handleSaveAttendanceSession: (
    session: ClassAttendanceSession,
    meta?: { baseUpdatedAt?: string },
  ) => Promise<{ savedOffline?: boolean } | void>;
  handleDeleteAttendanceSession: (
    sessionId: string,
    meta?: { rombel: RombelId; semester: Semester; academicYear: string; date: string },
  ) => Promise<void>;
  handleSaveSchedule: (schedule: Omit<TeachingSchedule, 'id'> & { id?: string }) => Promise<void>;
  handleDeleteSchedule: (scheduleId: string) => Promise<void>;
  handleSaveTimetable: (config: SchoolTimetableConfig) => Promise<SchoolTimetableConfig>;
  handleSyncTimetableToTeachingSchedules: (config: SchoolTimetableConfig) => Promise<number>;
  handleSubmitScheduleChangeRequest: (
    req: Omit<ScheduleChangeRequest, 'id' | 'requesterUid' | 'status' | 'createdAt' | 'updatedAt'>,
  ) => Promise<ScheduleChangeRequest>;
  handleUpdateScheduleChangeRequestStatus: (
    request: ScheduleChangeRequest,
    nextStatus: ScheduleChangeRequest['status'],
    reviewNote?: string,
  ) => Promise<ScheduleChangeRequest>;
  handleSendScheduleNotification: (
    payload: Omit<ScheduleNotificationItem, 'id' | 'createdBy' | 'createdAt' | 'readByUids'>,
  ) => Promise<ScheduleNotificationItem>;
  handleMarkScheduleNotificationRead: (notif: ScheduleNotificationItem) => Promise<void>;
  handleSaveSubjectAttendanceSession: (
    session: Omit<SubjectAttendanceSession, 'dayOfWeek'> & {
      dayOfWeek?: SubjectAttendanceSession['dayOfWeek'];
    },
    meta?: { baseUpdatedAt?: string },
  ) => Promise<{ savedOffline?: boolean } | void>;
  handleSetSubjectAttendanceLock: (
    session: SubjectAttendanceSession,
    locked: boolean,
  ) => Promise<void>;
  handleDeleteSubjectAttendanceSession: (session: SubjectAttendanceSession) => Promise<void>;
  handleLoadAuditLogs: () => Promise<void>;
  handleSyncOfflineQueue: (forceOverwriteQueueId?: string) => Promise<void>;
  handleDiscardOfflineItem: (queueId: string) => void;
  handleResetDemo: () => void;
  handleResetAllSchoolData: () => Promise<ResetSchoolDataResult>;
  legacyMigrationPlan: LegacyMigrationPlan;
  isRunningLegacyMigration: boolean;
  handleRunLegacyDataMigration: () => Promise<LegacyMigrationPlan>;
  referenceCodeConfig: ReferenceCodeConfig;
  referenceCodeAuditLogs: ReferenceCodeAuditLog[];
  isMigratingReferenceCodes: boolean;
  handleRefreshReferenceCodeAudit: () => Promise<void>;
  handleUpdateReferenceCodeConfig: (nextConfig: ReferenceCodeConfig) => Promise<ReferenceCodeConfig>;
  handleResetReferenceSequence: (
    entityType: ReferenceEntityType,
    scopeKey: string,
    newLastSequence: number,
  ) => Promise<void>;
  handleRunReferenceCodeMigration: (options?: { silent?: boolean }) => Promise<ReferenceCodeMigrationStats>;
  handleRegenerateReferenceCode: (params: {
    entityType: ReferenceEntityType;
    entityId: string;
    previousCode?: string;
    customCode?: string;
    reason?: string;
  }) => Promise<string>;
  reserveEntityReferenceCode: (
    entityType: ReferenceEntityType,
    input: ReferenceCodeEntityInput,
  ) => Promise<{ code: string; expiresAt: string }>;
  handleSignOutOnly: () => Promise<void>;
  handleGoogleSignInForLogin: () => Promise<string | null>;
  handleEmailSignIn: (emailInput: string, passwordInput: string) => Promise<string | null>;
  handleEmailSignUp: (
    displayNameInput: string,
    emailInput: string,
    passwordInput: string,
  ) => Promise<string | null>;
  handlePasswordReset: (emailInput: string) => Promise<string | null>;
  handleResendVerification: () => Promise<string | null>;
  handleCheckVerification: () => Promise<string | null>;
  handleGoogleAuth: () => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

interface WorkspaceProviderProps {
  children: React.ReactNode;
  onFirstTimeAdminSetup?: () => void;
}

export const WorkspaceProvider: React.FC<WorkspaceProviderProps> = ({
  children,
  onFirstTimeAdminSetup,
}) => {
  const [workspace, setWorkspace] = useState<RaporWorkspaceState>(() => loadLocalWorkspace());
  const workspaceRef = useRef<RaporWorkspaceState>(workspace);
  workspaceRef.current = workspace;
  const schoolRombels = getEffectiveSchoolRombels(workspace.students, workspace.school);

  const [selectedRombel, setSelectedRombel] = useState<RombelId>(
    () =>
      resolveInitialSelection(
        workspace.subjects,
        getEffectiveSchoolRombels(workspace.students, workspace.school),
      ).rombel,
  );
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(
    () =>
      resolveInitialSelection(
        workspace.subjects,
        getEffectiveSchoolRombels(workspace.students, workspace.school),
      ).subjectId,
  );
  const [selectedSemester, setSelectedSemester] = useState<Semester>('1');
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);

  const [user, setUser] = useState<User | null>(null);
  const [emailVerifiedState, setEmailVerifiedState] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [isAuthenticating, setIsAuthenticating] = useState(false);

  const [isAdmin, setIsAdmin] = useState(false);
  const [activeSchoolId, setActiveSchoolId] = useState<string>('');
  const [currentMember, setCurrentMember] = useState<SchoolMemberRecord | null>(null);
  const [cloudSyncedReady, setCloudSyncedReady] = useState(false);
  const [isSyncingCloud, setIsSyncingCloud] = useState(false);
  const [adminUsers, setAdminUsers] = useState<AdminUserRecord[]>([]);
  const [schoolMembers, setSchoolMembers] = useState<SchoolMemberRecord[]>([]);
  const [isRefreshingMembers, setIsRefreshingMembers] = useState(false);
  const [offlineQueue, setOfflineQueue] = useState<OfflineAttendanceQueueItem[]>([]);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [isSyncingOffline, setIsSyncingOffline] = useState(false);
  const offlineSyncInFlightRef = useRef(false);

  const [referenceCodeConfig, setReferenceCodeConfig] = useState<ReferenceCodeConfig>(() =>
    createDefaultReferenceCodeConfig(),
  );
  const [referenceCodeAuditLogs, setReferenceCodeAuditLogs] = useState<ReferenceCodeAuditLog[]>([]);
  const [isMigratingReferenceCodes, setIsMigratingReferenceCodes] = useState(false);
  const [isRunningLegacyMigration, setIsRunningLegacyMigration] = useState(false);
  const autoMigrationKeyRef = useRef<string>('');

  const refCodeBundle = useMemo(
    () =>
      createReferenceCodeServiceForSchool(
        activeSchoolId || SINGLE_SCHOOL_ID,
        Boolean(user && (emailVerifiedState || user.emailVerified)),
      ),
    [activeSchoolId, user, emailVerifiedState],
  );
  const refCodeServiceRef = useRef(refCodeBundle.service);
  refCodeServiceRef.current = refCodeBundle.service;

  useEffect(() => {
    let active = true;
    void refCodeBundle.service
      .refreshConfig()
      .then((cfg) => {
        if (active) setReferenceCodeConfig(cfg);
      })
      .catch(() => {});
    void refCodeBundle.service
      .listAuditLogs()
      .then((logs) => {
        if (active) setReferenceCodeAuditLogs(logs);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [refCodeBundle]);

  const isEmailVerified = Boolean(user && (emailVerifiedState || user.emailVerified));
  const verifiedAdmin = Boolean(isAdmin && isEmailVerified);
  const isSignedIn = isEmailVerified;

  const getCurrentRefActor = useCallback((): ReferenceCodeActor => ({
    uid: user?.uid || 'local_admin',
    name: currentMember?.displayName || user?.displayName || user?.email || 'Operator',
    role: verifiedAdmin || !user ? 'admin' : 'teacher',
  }), [user, currentMember, verifiedAdmin]);
  const authGateState = resolveAuthGateState({
    authReady,
    hasUser: Boolean(user),
    emailVerified: isEmailVerified,
  });

  const accessCtx: AttendanceAccessContext = useMemo(
    () => ({
      isAdmin: verifiedAdmin,
      currentUserUid: user?.uid || null,
      currentMember,
      school: workspace.school,
      schedules: Object.values(workspace.schedules || {}),
    }),
    [verifiedAdmin, user?.uid, currentMember, workspace.school, workspace.schedules],
  );

  const userAccessProfile = useMemo(
    () =>
      resolveUserAccessProfile({
        isAuthenticated: isSignedIn,
        isAdmin: verifiedAdmin,
        attendanceAccessCtx: accessCtx,
      }),
    [isSignedIn, verifiedAdmin, accessCtx],
  );

  const effectiveTeacherMember = useMemo(() => {
    if (verifiedAdmin || !user?.uid) return currentMember;
    const allAssignments = Object.values(workspace.teachingAssignments || {});
    const derived = deriveMemberScopeFromAssignments(allAssignments, user.uid, {
      academicYear: workspace.school.academicYear,
      semester: selectedSemester,
    });
    if (derived.assignedSubjectIds.length === 0) return currentMember;
    const mergedSubIds = Array.from(
      new Set([...(currentMember?.assignedSubjectIds || []), ...derived.assignedSubjectIds]),
    );
    const mergedRombels = Array.from(
      new Set([...(currentMember?.assignedRombels || []), ...derived.assignedRombels]),
    );
    return {
      ...(currentMember || {
        uid: user.uid,
        displayName: user.displayName || user.email || user.uid,
        role: 'teacher' as const,
      }),
      assignedSubjectIds: mergedSubIds,
      assignedRombels: mergedRombels,
    };
  }, [
    verifiedAdmin,
    user?.uid,
    user?.displayName,
    user?.email,
    currentMember,
    workspace.teachingAssignments,
    workspace.school.academicYear,
    selectedSemester,
  ]);

  const rawVisibleSubjects = isSignedIn
    ? filterSubjectsForTeacher(
        workspace.subjects.filter((s) => verifiedAdmin || s.isActive !== false),
        verifiedAdmin,
        effectiveTeacherMember,
        schoolRombels,
        user?.uid,
      )
    : workspace.subjects;

  const visibleSubjects = useMemo(() => {
    const allAssignments = Object.values(workspace.teachingAssignments || {});
    if (allAssignments.length === 0 && Object.keys(workspace.learningPlans || {}).length === 0) {
      return rawVisibleSubjects;
    }
    return rawVisibleSubjects.map((sub) => {
      if (!selectedRombel) return sub;
      const matchedAsg = findAssignmentForSubjectRombel({
        assignments: allAssignments,
        subjectId: sub.id,
        rombel: selectedRombel,
        academicYear: workspace.school.academicYear,
        semester: selectedSemester,
        preferredTeacherUid: verifiedAdmin ? null : user?.uid,
      });
      if (!matchedAsg) return sub;
      const plan = workspace.learningPlans?.[matchedAsg.id] || null;
      return resolveSubjectWithAssignmentContext({
        subject: sub,
        rombel: selectedRombel,
        assignment: matchedAsg,
        learningPlan: plan,
      });
    });
  }, [
    rawVisibleSubjects,
    workspace.teachingAssignments,
    workspace.learningPlans,
    workspace.school.academicYear,
    selectedRombel,
    selectedSemester,
    verifiedAdmin,
    user?.uid,
  ]);

  const visibleGrades = isSignedIn
    ? filterGradesForTeacher(
        workspace.grades,
        verifiedAdmin,
        effectiveTeacherMember,
        workspace.subjects,
        user?.uid,
      )
    : workspace.grades;

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    void testConnection();
    let lastUid: string | null = null;
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      const nextUid = currentUser?.uid || null;
      if (nextUid !== lastUid) {
        lastUid = nextUid;
        setIsAdmin(false);
        setActiveSchoolId('');
        setCurrentMember(null);
        setCloudSyncedReady(false);
        setAdminUsers([]);
        setSchoolMembers([]);
        setIsRefreshingMembers(false);
        setOfflineQueue(
          nextUid ? loadOfflineAttendanceQueue(SINGLE_SCHOOL_ID, nextUid) : [],
        );
      }
      setUser(currentUser);
      setEmailVerifiedState(Boolean(currentUser?.emailVerified));
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const loadSingleSchoolWorkspace = async (
    currentUser: User,
    adminFlag: boolean,
    cancelledCheck?: () => boolean,
  ) => {
    const localOwnerUid = getLocalWorkspaceOwnerUid();
    const isSameBrowserOwner = !localOwnerUid || localOwnerUid === currentUser.uid;
    const baseSchool = isSameBrowserOwner
      ? workspaceRef.current.school
      : createDefaultWorkspaceState().school;
    const baseConfig = isSameBrowserOwner
      ? workspaceRef.current.config
      : DEFAULT_GRADING_CONFIG;

    if (adminFlag) {
      try {
        await ensureSingleSchoolMigratedForAdmin(currentUser.uid);
      } catch (migErr) {
        console.warn('Migrasi otomatis sekolah dilewati:', migErr);
      }
      if (cancelledCheck?.()) return;
    }

    let memberRecord: SchoolMemberRecord | null = null;
    if (!adminFlag) {
      memberRecord = await ensureCurrentTeacherMember(
        SINGLE_SCHOOL_ID,
        currentUser.uid,
        currentUser.email,
        currentUser.displayName,
        false,
      );
      if (cancelledCheck?.()) return;
      setCurrentMember(memberRecord);
    } else {
      setCurrentMember(null);
    }

    const { school, config } = await ensureCloudSchoolDoc(
      SINGLE_SCHOOL_ID,
      baseSchool,
      baseConfig,
      adminFlag,
    );
    if (cancelledCheck?.()) return;

    const homeroomRombelsForLoad = adminFlag
      ? []
      : getHomeroomRombelsForUser({
          isAdmin: false,
          currentUserUid: currentUser.uid,
          currentMember: memberRecord,
          school,
          schedules: [],
        });

    const overrides = await loadCloudOverrides(
      SINGLE_SCHOOL_ID,
      adminFlag
        ? { isAdmin: true }
        : {
            assignedSubjectIds: memberRecord?.assignedSubjectIds || [],
            homeroomRombels: homeroomRombelsForLoad,
            authorUid: currentUser.uid,
            isAdmin: false,
          },
    );
    if (cancelledCheck?.()) return;

    const mergedSchool = mergeClassSettingsOverrides(
      school,
      overrides.classSettingsOverrides,
    );

    const activeSubjects =
      overrides.subjects.length > 0
        ? overrides.subjects
        : adminFlag && isSameBrowserOwner
          ? workspaceRef.current.subjects
          : [];
    const mergedStudents =
      overrides.students.length > 0
        ? overrides.students
        : adminFlag && isSameBrowserOwner
          ? workspaceRef.current.students
          : [];
    const nextSchoolRombels = getEffectiveSchoolRombels(mergedStudents, mergedSchool);

    const nextState: RaporWorkspaceState = {
      students: mergedStudents,
      subjects: activeSubjects,
      grades: overrides.grades,
      notes: overrides.notes,
      attendanceLogs: overrides.attendanceLogs,
      schedules: overrides.schedules,
      subjectAttendanceSessions: overrides.subjectAttendanceSessions,
      attendanceAuditLogs: [],
      teachingAssignments: overrides.teachingAssignments || {},
      teachingAssignmentHistory: overrides.teachingAssignmentHistory || [],
      learningPlans: overrides.learningPlans || {},
      timetables: overrides.timetables || {},
      scheduleChangeRequests: overrides.scheduleChangeRequests || {},
      scheduleNotifications: overrides.scheduleNotifications || [],
      school: mergedSchool,
      config,
    };
    setWorkspace(nextState);
    persistLocalWorkspaceForSession(nextState, SINGLE_SCHOOL_ID, currentUser.uid, adminFlag);

    setActiveSchoolId(SINGLE_SCHOOL_ID);
    setCloudSyncedReady(true);

    const scopedSubjects = adminFlag
      ? activeSubjects
      : filterSubjectsForTeacher(
          activeSubjects,
          false,
          memberRecord,
          nextSchoolRombels,
          currentUser.uid,
        );
    const assigned = adminFlag
      ? getEffectiveAdminRombels(mergedStudents, scopedSubjects, school)
      : getAssignedRombels(scopedSubjects, nextSchoolRombels);
    const targetRombel = assigned.includes(selectedRombel)
      ? selectedRombel
      : assigned[0] || nextSchoolRombels[0] || '';
    if (targetRombel !== selectedRombel) {
      setSelectedRombel(targetRombel);
      setSelectedStudentId(null);
    }
    const validForRombel = getSubjectsForRombel(targetRombel, scopedSubjects);
    if (validForRombel.length > 0 && !validForRombel.some((s) => s.id === selectedSubjectId)) {
      setSelectedSubjectId(validForRombel[0].id);
    }

    if (adminFlag) {
      try {
        const [adminsList, membersList, cloudDapodik] = await Promise.all([
          listCloudAdmins(),
          listSchoolMembers(SINGLE_SCHOOL_ID),
          loadCloudDapodikDocs(SINGLE_SCHOOL_ID).catch(() => ({
            hasCloudData: false,
            docsBySection: {},
          })),
        ]);
        if (!cancelledCheck?.()) {
          let hydratedMembers = membersList;
          try {
            const localDapodik = loadDapodikState(SINGLE_SCHOOL_ID);
            const dapodikState = cloudDapodik.hasCloudData
              ? mergeDapodikCloudDocsIntoState(localDapodik, cloudDapodik.docsBySection)
              : localDapodik;
            const reconciled = reconcileGtkTeachersWithMembers({
              state: dapodikState,
              schoolMembers: membersList,
              adminUids: adminsList.map((a) => a.uid),
              bootstrappedAdminChecker: isBootstrappedAdminEmail,
              subjects: activeSubjects,
              school: mergedSchool,
              teachingAssignments: overrides.teachingAssignments || {},
            });
            if (reconciled.changed) {
              saveDapodikState(reconciled.nextState, SINGLE_SCHOOL_ID);
            }
            if (reconciled.membersToCreateOrUpdate.length > 0) {
              for (const item of reconciled.membersToCreateOrUpdate) {
                try {
                  await upsertSchoolMemberProfile(SINGLE_SCHOOL_ID, item.uid, {
                    displayName: item.displayName,
                    email: item.email,
                    role: 'teacher',
                  });
                } catch (syncErr) {
                  console.warn('Gagal menyinkronkan profil guru GTK ke members:', item.uid, syncErr);
                }
              }
              hydratedMembers = await listSchoolMembers(SINGLE_SCHOOL_ID);
            }
          } catch (gtkHydrateErr) {
            console.warn('Hydrasi awal guru GTK dilewati:', gtkHydrateErr);
          }

          if (!cancelledCheck?.()) {
            setAdminUsers(adminsList);
            setSchoolMembers(hydratedMembers);
          }
        }
      } catch (adminLoadErr) {
        console.warn('Gagal memuat daftar guru/admin:', adminLoadErr);
      }
      if (overrides.subjects.length === 0 && !isTeacherSetupComplete(currentUser.uid)) {
        markTeacherSetupComplete(currentUser.uid);
        onFirstTimeAdminSetup?.();
      }
    }
  };

  useEffect(() => {
    if (!authReady || !user || !isEmailVerified) return;
    let cancelled = false;
    const isCancelled = () =>
      cancelled || !auth.currentUser || auth.currentUser.uid !== user.uid;

    const syncFromCloud = async () => {
      try {
        await user.getIdToken();
        if (isCancelled()) return;

        const adminFlag = await checkIsAdminUser();
        if (isCancelled()) return;
        setIsAdmin(adminFlag);

        await loadSingleSchoolWorkspace(user, adminFlag, isCancelled);
      } catch (err) {
        if (!cancelled) {
          console.warn('Sinkronisasi cloud tertunda, menggunakan data lokal:', err);
          notifyWarning('Mode lokal aktif (sinkronisasi cloud tertunda).');
        }
      }
    };

    void syncFromCloud();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, user?.uid, isEmailVerified]);

  useEffect(() => {
    if (!authReady || !user || !isEmailVerified || !activeSchoolId || !cloudSyncedReady) {
      return;
    }
    const unsubStudents = subscribeCloudStudents(
      activeSchoolId,
      (cloudStudents) => {
        let nextRombels: RombelId[] = [];
        setWorkspace((prev) => {
          nextRombels = getEffectiveSchoolRombels(cloudStudents, prev.school);
          const next: RaporWorkspaceState = {
            ...prev,
            students: cloudStudents,
          };
          persistLocalWorkspaceForSession(next, activeSchoolId, user.uid, verifiedAdmin);
          return next;
        });
        if (nextRombels.length > 0) {
          setSelectedRombel((curr) =>
            curr && nextRombels.includes(curr) ? curr : nextRombels[0] || curr,
          );
        }
      },
      (err) => {
        console.warn('Pembaruan real-time siswa tertunda:', err);
      },
    );

    const unsubSubjects = subscribeCloudSubjects(
      activeSchoolId,
      (cloudSubjects) => {
        setWorkspace((prev) => {
          const next: RaporWorkspaceState = {
            ...prev,
            subjects: cloudSubjects,
          };
          persistLocalWorkspaceForSession(next, activeSchoolId, user.uid, verifiedAdmin);
          return next;
        });
      },
      (err) => {
        console.warn('Pembaruan real-time mapel tertunda:', err);
      },
    );

    return () => {
      unsubStudents();
      unsubSubjects();
    };
  }, [authReady, user, isEmailVerified, activeSchoolId, cloudSyncedReady, verifiedAdmin]);

  useEffect(() => {
    if (
      !authReady ||
      !user ||
      !isEmailVerified ||
      !activeSchoolId ||
      !cloudSyncedReady ||
      verifiedAdmin
    ) {
      return;
    }
    let lastSig = currentMember
      ? `${currentMember.assignedSubjectIds.join(',')}|${currentMember.assignedRombels.join(',')}|${(currentMember.homeroomRombels || []).join(',')}`
      : '';

    const unsubMember = subscribeTeacherMember(
      activeSchoolId,
      user.uid,
      (updatedMember) => {
        if (!updatedMember) return;
        setCurrentMember(updatedMember);
        const nextSig = `${updatedMember.assignedSubjectIds.join(',')}|${updatedMember.assignedRombels.join(',')}|${(updatedMember.homeroomRombels || []).join(',')}`;
        if (nextSig !== lastSig) {
          lastSig = nextSig;
          const nextHomerooms = getHomeroomRombelsForUser({
            isAdmin: false,
            currentUserUid: user.uid,
            currentMember: updatedMember,
            school: workspaceRef.current.school,
            schedules: [],
          });
          void loadCloudOverrides(activeSchoolId, {
            assignedSubjectIds: updatedMember.assignedSubjectIds,
            homeroomRombels: nextHomerooms,
            authorUid: user.uid,
            isAdmin: false,
          })
            .then((overrides) => {
              setWorkspace((prev) => ({
                ...prev,
                grades: overrides.grades,
                notes: overrides.notes,
                attendanceLogs: overrides.attendanceLogs,
                schedules: overrides.schedules,
                subjectAttendanceSessions: overrides.subjectAttendanceSessions,
                teachingAssignments: overrides.teachingAssignments || prev.teachingAssignments,
                teachingAssignmentHistory:
                  overrides.teachingAssignmentHistory || prev.teachingAssignmentHistory,
                learningPlans: overrides.learningPlans || prev.learningPlans,
                timetables: overrides.timetables || prev.timetables,
                scheduleChangeRequests:
                  overrides.scheduleChangeRequests || prev.scheduleChangeRequests,
                scheduleNotifications:
                  overrides.scheduleNotifications || prev.scheduleNotifications,
                school: mergeClassSettingsOverrides(
                  prev.school,
                  overrides.classSettingsOverrides,
                ),
              }));
              notifyNotice(
                updatedMember.assignedSubjectIds.length > 0 || nextHomerooms.length > 0
                  ? `Penugasan diperbarui (${updatedMember.assignedSubjectIds.length} mapel, ${nextHomerooms.length} wali kelas).`
                  : 'Menunggu penetapan tugas oleh Admin.',
              );
            })
            .catch(() => {
              // ignore
            });
        }
      },
      (err) => {
        console.warn('Pembaruan tanggung jawab guru tertunda:', err);
      },
    );
    return () => unsubMember();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, user?.uid, isEmailVerified, activeSchoolId, cloudSyncedReady, verifiedAdmin]);

  useEffect(() => {
    if (!isSignedIn) return;
    if (visibleSubjects.length === 0) {
      if (!verifiedAdmin && selectedSubjectId !== '') {
        setSelectedSubjectId('');
      }
      return;
    }
    const allowedRombels = verifiedAdmin
      ? getEffectiveAdminRombels(workspace.students, visibleSubjects, workspace.school)
      : getAssignedRombels(visibleSubjects, schoolRombels);
    const nextRombel = allowedRombels.includes(selectedRombel)
      ? selectedRombel
      : allowedRombels[0] || selectedRombel;
    if (nextRombel && nextRombel !== selectedRombel) {
      setSelectedRombel(nextRombel);
      setSelectedStudentId(null);
    }
    const validForRombel = getSubjectsForRombel(nextRombel || selectedRombel, visibleSubjects);
    if (validForRombel.length > 0 && !validForRombel.some((s) => s.id === selectedSubjectId)) {
      setSelectedSubjectId(validForRombel[0].id);
    }
  }, [
    isSignedIn,
    verifiedAdmin,
    visibleSubjects,
    workspace.students,
    workspace.school,
    schoolRombels,
    selectedRombel,
    selectedSubjectId,
  ]);

  const handleRefreshMembers = async () => {
    if (!user || !user.emailVerified || !isAdmin) return;
    setIsRefreshingMembers(true);
    try {
      const [adminsList, membersList] = await Promise.all([
        listCloudAdmins(),
        listSchoolMembers(SINGLE_SCHOOL_ID),
      ]);
      setAdminUsers(adminsList);
      setSchoolMembers(membersList);
      notifySuccess('Daftar akun guru dan admin berhasil dimuat ulang.');
    } catch (err) {
      console.warn('Gagal menyegarkan daftar guru:', err);
      notifyError('Gagal memuat ulang daftar guru dari Firestore.');
    } finally {
      setIsRefreshingMembers(false);
    }
  };

  const handleManualCloudSync = async () => {
    if (!user || !user.emailVerified || isSyncingCloud) return;
    setIsSyncingCloud(true);
    try {
      await loadSingleSchoolWorkspace(user, isAdmin);
      notifySuccess('Data sekolah berhasil disinkronkan dari cloud.');
    } catch (err) {
      console.warn('Gagal menyinkronkan ulang data cloud:', err);
      notifyError('Gagal menyinkronkan ulang data dari Firestore.');
    } finally {
      setIsSyncingCloud(false);
    }
  };

  const handleUpdateTeacherAssignment = async (
    memberUid: string,
    assignedSubjectIds: string[],
    assignedRombels: RombelId[],
    homeroomRombels?: RombelId[],
    meta?: { displayName?: string; email?: string; nip?: string },
  ) => {
    if (!user || !user.emailVerified || !verifiedAdmin) return;
    const targetMember = schoolMembers.find((m) => m.uid === memberUid);
    const isTargetActualAdmin =
      adminUsers.some((a) => a.uid === memberUid) ||
      isBootstrappedAdminEmail(targetMember?.email || meta?.email);
    const targetDisplayName = (
      meta?.displayName?.trim() ||
      targetMember?.displayName ||
      meta?.email ||
      targetMember?.email ||
      memberUid
    ).trim();
    const targetNip = (meta?.nip || '').trim();

    const cleanHomerooms = Array.isArray(homeroomRombels)
      ? Array.from(new Set(homeroomRombels))
      : undefined;

    if (!targetMember) {
      let generatedRefCode: string | undefined;
      try {
        generatedRefCode = await refCodeServiceRef.current.generateCode(
          'teacher',
          { entityId: memberUid, name: targetDisplayName },
          getCurrentRefActor(),
          { origin: isOnline ? 'online' : 'offline' },
        );
        refCodeBundle.persistLocal();
      } catch {
        // optional
      }
      await upsertSchoolMemberProfile(SINGLE_SCHOOL_ID, memberUid, {
        displayName: targetDisplayName,
        email: meta?.email,
        role: isTargetActualAdmin ? 'admin' : 'teacher',
        referenceCode: generatedRefCode,
        assignedSubjectIds,
        assignedRombels,
        homeroomRombels: cleanHomerooms || [],
      });
    } else {
      await updateSchoolMemberAssignment(
        SINGLE_SCHOOL_ID,
        memberUid,
        assignedSubjectIds,
        assignedRombels,
        isTargetActualAdmin ? 'admin' : 'teacher',
        cleanHomerooms,
      );
    }

    if (cleanHomerooms !== undefined) {
      const currentSchool = workspaceRef.current.school;
      const nextProfiles: Record<RombelId, ClassProfile> = {
        ...(currentSchool.classProfiles || {}),
      };
      const displacedUids = new Set<string>();

      for (const [rombel, profile] of Object.entries(nextProfiles)) {
        if (profile.homeroomTeacherUid === memberUid && !cleanHomerooms.includes(rombel)) {
          const sameName =
            profile.homeroomTeacher.trim().toLowerCase() === targetDisplayName.toLowerCase();
          nextProfiles[rombel] = {
            ...profile,
            homeroomTeacherUid: undefined,
            ...(sameName ? { homeroomTeacher: '', homeroomTeacherNip: undefined } : {}),
          };
        }
      }

      for (const rombel of cleanHomerooms) {
        const existing =
          nextProfiles[rombel] ||
          normalizeClassProfile(rombel, undefined, currentSchool.homeroomTeachers?.[rombel]);
        const isReassigned = existing.homeroomTeacherUid !== memberUid;
        if (existing.homeroomTeacherUid && existing.homeroomTeacherUid !== memberUid) {
          displacedUids.add(existing.homeroomTeacherUid);
        }
        nextProfiles[rombel] = {
          ...existing,
          homeroomTeacherUid: memberUid,
          homeroomTeacher:
            isReassigned || !existing.homeroomTeacher.trim()
              ? targetDisplayName
              : existing.homeroomTeacher,
          ...(targetNip
            ? { homeroomTeacherNip: targetNip }
            : isReassigned
              ? { homeroomTeacherNip: undefined }
              : {}),
        };
      }

      for (const otherUid of displacedUids) {
        const otherMember = schoolMembers.find((m) => m.uid === otherUid);
        if (!otherMember) continue;
        const remainingOtherHomerooms = (otherMember.homeroomRombels || []).filter(
          (r) => !cleanHomerooms.includes(r),
        );
        const isOtherAdmin =
          adminUsers.some((a) => a.uid === otherUid) ||
          isBootstrappedAdminEmail(otherMember.email);
        await updateSchoolMemberAssignment(
          SINGLE_SCHOOL_ID,
          otherUid,
          otherMember.assignedSubjectIds,
          otherMember.assignedRombels,
          isOtherAdmin ? 'admin' : 'teacher',
          remainingOtherHomerooms,
        );
      }

      const syncedSchool = syncHomeroomTeachersAndClassProfiles({
        ...currentSchool,
        classProfiles: nextProfiles,
      });
      await saveCloudSchoolSettings(SINGLE_SCHOOL_ID, syncedSchool, workspaceRef.current.config);
      setWorkspace((prev) => {
        const next = { ...prev, school: syncedSchool };
        persistLocalWorkspaceForSession(next, SINGLE_SCHOOL_ID, user.uid, verifiedAdmin);
        return next;
      });
    }

    // Sync active-period TeachingAssignments so MySubjectsPage, TeachingAssignmentManagerPanel,
    // and SchedulingPage stay synchronized with assignments saved from GTK -> Guru.
    try {
      const latestWs = workspaceRef.current;
      const effectiveRombels = getEffectiveSchoolRombels(latestWs.students, latestWs.school);
      const syncOps = computeTeachingAssignmentSyncOps({
        teacherUid: memberUid,
        teacherName: targetDisplayName,
        assignedSubjectIds,
        assignedRombels,
        subjects: latestWs.subjects,
        schoolRombels: effectiveRombels,
        existingAssignments: latestWs.teachingAssignments || {},
        academicYear: latestWs.school.academicYear,
        semester: selectedSemester,
      });

      if (syncOps.toUpsert.length > 0 || syncOps.toDeactivate.length > 0) {
        const actorName = currentMember?.displayName || user.displayName || user.email || 'Admin';
        const nextAssignmentsMap = { ...(latestWs.teachingAssignments || {}) };
        const nextHistoryEntries = [...(latestWs.teachingAssignmentHistory || [])];

        for (const toDeact of syncOps.toDeactivate) {
          const subjectObj = latestWs.subjects.find((s) => s.id === toDeact.subjectId);
          try {
            const { assignment, historyEntry } = await saveCloudTeachingAssignment(
              SINGLE_SCHOOL_ID,
              { ...toDeact, status: 'inactive' },
              {
                isAdmin: true,
                actorName,
                subjectName: subjectObj?.name || toDeact.subjectId,
                previousAssignment: toDeact,
                action: 'deactivated',
              },
            );
            nextAssignmentsMap[assignment.id] = assignment;
            nextHistoryEntries.unshift(historyEntry);
          } catch (asgErr) {
            console.warn('Gagal menonaktifkan penugasan sinkron:', toDeact.id, asgErr);
          }
        }

        for (const toUp of syncOps.toUpsert) {
          const subjectObj = latestWs.subjects.find((s) => s.id === toUp.subjectId);
          const prevAsg = nextAssignmentsMap[toUp.id] || null;
          let refCode = prevAsg?.referenceCode || toUp.referenceCode;
          if (!refCode || isProvisionalOfflineCode(refCode)) {
            try {
              refCode = await refCodeServiceRef.current.generateCode(
                'teaching_assignment',
                { entityId: toUp.id, academicYear: toUp.academicYear },
                getCurrentRefActor(),
                { origin: isOnline ? 'online' : 'offline' },
              );
            } catch {
              refCode = refCodeServiceRef.current.generateOfflineSafeCode('teaching_assignment');
            }
          }
          try {
            const { assignment, historyEntry } = await saveCloudTeachingAssignment(
              SINGLE_SCHOOL_ID,
              { ...toUp, referenceCode: refCode },
              {
                isAdmin: true,
                actorName,
                subjectName: subjectObj?.name || toUp.subjectId,
                previousAssignment: prevAsg,
                action: prevAsg ? (prevAsg.status !== 'active' ? 'reactivated' : 'updated') : 'created',
              },
            );
            nextAssignmentsMap[assignment.id] = assignment;
            nextHistoryEntries.unshift(historyEntry);
          } catch (asgErr) {
            console.warn('Gagal menyinkronkan penugasan guru ke Akademik:', toUp.id, asgErr);
          }
        }

        refCodeBundle.persistLocal();
        setWorkspace((prev) => {
          const next: RaporWorkspaceState = {
            ...prev,
            teachingAssignments: nextAssignmentsMap,
            teachingAssignmentHistory: nextHistoryEntries.slice(0, 300),
          };
          persistLocalWorkspaceForSession(next, SINGLE_SCHOOL_ID, user.uid, verifiedAdmin);
          return next;
        });
      }
    } catch (syncAsgErr) {
      console.warn('Sinkronisasi penugasan akademik dilewati:', syncAsgErr);
    }

    const membersList = await listSchoolMembers(SINGLE_SCHOOL_ID);
    setSchoolMembers(membersList);
  };

  const handleSyncGtkTeacherToWorkspace = async (params: {
    memberUid: string;
    displayName: string;
    email?: string;
    oldName?: string;
    nip?: string;
    jenisPtk?: string;
    aktif?: boolean;
  }): Promise<SchoolMemberRecord | null> => {
    if (!user || !user.emailVerified || !verifiedAdmin) return null;
    const cleanUid = params.memberUid.trim();
    const cleanName = params.displayName.trim();
    if (!cleanUid || !cleanName) return null;

    const existingMember = schoolMembers.find((m) => m.uid === cleanUid);
    const isTargetAdmin =
      adminUsers.some((a) => a.uid === cleanUid) ||
      isBootstrappedAdminEmail(existingMember?.email || params.email);

    let refCode = existingMember?.referenceCode;
    if (!refCode || isProvisionalOfflineCode(refCode)) {
      try {
        refCode = await refCodeServiceRef.current.generateCode(
          'teacher',
          { entityId: cleanUid, name: cleanName },
          getCurrentRefActor(),
          { origin: isOnline ? 'online' : 'offline' },
        );
        refCodeBundle.persistLocal();
      } catch {
        refCode = refCodeServiceRef.current.generateOfflineSafeCode('teacher');
      }
    }

    await upsertSchoolMemberProfile(SINGLE_SCHOOL_ID, cleanUid, {
      displayName: cleanName,
      email: params.email,
      role: isTargetAdmin ? 'admin' : 'teacher',
      referenceCode: refCode,
    });

    // Propagate teacher name / NIP / Kepala Sekolah across all app modules
    const latestWs = workspaceRef.current;
    const prop = propagateTeacherProfileToWorkspace({
      memberUid: cleanUid,
      oldName: params.oldName || existingMember?.displayName,
      newName: cleanName,
      nip: params.nip,
      jenisPtk: params.jenisPtk,
      school: latestWs.school,
      subjects: latestWs.subjects,
      teachingAssignments: latestWs.teachingAssignments || {},
      schedules: latestWs.schedules || {},
      timetables: latestWs.timetables || {},
    });

    const actorName = currentMember?.displayName || user.displayName || user.email || 'Admin';
    const nextAssignmentsMap = { ...(latestWs.teachingAssignments || {}) };
    for (const asg of prop.updatedAssignments) {
      try {
        const sub = latestWs.subjects.find((s) => s.id === asg.subjectId);
        const saved = await saveCloudTeachingAssignment(SINGLE_SCHOOL_ID, asg, {
          isAdmin: true,
          actorName,
          subjectName: sub?.name || asg.subjectId,
          previousAssignment: latestWs.teachingAssignments?.[asg.id] || null,
          action: 'updated',
        });
        nextAssignmentsMap[saved.assignment.id] = saved.assignment;
      } catch (err) {
        console.warn('Gagal menyinkronkan nama guru pada penugasan:', asg.id, err);
      }
    }

    const nextSchedulesMap = { ...(latestWs.schedules || {}) };
    for (const sch of prop.updatedSchedules) {
      try {
        const savedSch = await saveCloudSchedule(SINGLE_SCHOOL_ID, sch);
        nextSchedulesMap[savedSch.id] = savedSch;
      } catch (err) {
        console.warn('Gagal menyinkronkan nama guru pada jadwal:', sch.id, err);
      }
    }

    const nextTimetablesMap = { ...(latestWs.timetables || {}) };
    for (const tt of prop.updatedTimetables) {
      try {
        const savedTt = await saveCloudTimetable(SINGLE_SCHOOL_ID, tt, { isAdmin: true });
        nextTimetablesMap[savedTt.id] = savedTt;
      } catch (err) {
        console.warn('Gagal menyinkronkan nama guru pada matriks jadwal:', tt.id, err);
      }
    }

    if (prop.schoolChanged) {
      try {
        await saveCloudSchoolSettings(SINGLE_SCHOOL_ID, prop.school, latestWs.config);
      } catch (err) {
        console.warn('Gagal menyinkronkan profil wali kelas/kepsek ke cloud:', err);
      }
    }

    if (prop.subjectsChanged) {
      try {
        await saveCloudSubjects(SINGLE_SCHOOL_ID, prop.subjects);
      } catch (err) {
        console.warn('Gagal menyinkronkan nama guru pada master mapel ke cloud:', err);
      }
    }

    if (
      prop.schoolChanged ||
      prop.subjectsChanged ||
      prop.updatedAssignments.length > 0 ||
      prop.updatedSchedules.length > 0 ||
      prop.updatedTimetables.length > 0
    ) {
      setWorkspace((prev) => {
        const next: RaporWorkspaceState = {
          ...prev,
          school: prop.schoolChanged ? prop.school : prev.school,
          subjects: prop.subjectsChanged ? prop.subjects : prev.subjects,
          teachingAssignments:
            prop.updatedAssignments.length > 0 ? nextAssignmentsMap : prev.teachingAssignments,
          schedules: prop.updatedSchedules.length > 0 ? nextSchedulesMap : prev.schedules,
          timetables: prop.updatedTimetables.length > 0 ? nextTimetablesMap : prev.timetables,
        };
        persistLocalWorkspaceForSession(next, SINGLE_SCHOOL_ID, user.uid, verifiedAdmin);
        return next;
      });
    }

    const membersList = await listSchoolMembers(SINGLE_SCHOOL_ID);
    setSchoolMembers(membersList);
    return membersList.find((m) => m.uid === cleanUid) || null;
  };

  const handleMergeManagedTeacherMember = async (plan: ManagedMemberMergePlan) => {
    if (!user || !user.emailVerified || !verifiedAdmin) return;
    const targetAuth = schoolMembers.find((m) => m.uid === plan.toAuthUid);
    if (!targetAuth) return;

    await handleUpdateTeacherAssignment(
      plan.toAuthUid,
      plan.mergedSubjectIds,
      plan.mergedRombels,
      plan.mergedHomeroomRombels,
      { displayName: targetAuth.displayName, email: targetAuth.email },
    );

    try {
      await removeSchoolMemberAndLink(SINGLE_SCHOOL_ID, plan.fromManagedUid);
    } catch (err) {
      console.warn('Gagal menghapus placeholder guru GTK setelah migrasi:', plan.fromManagedUid, err);
    }

    const membersList = await listSchoolMembers(SINGLE_SCHOOL_ID);
    setSchoolMembers(membersList);
  };

  const handleRemoveMember = async (memberUid: string) => {
    if (!user || !user.emailVerified || !isAdmin) return;
    const targetMember = schoolMembers.find((m) => m.uid === memberUid);

    await removeSchoolMemberAndLink(SINGLE_SCHOOL_ID, memberUid);

    // Clean stale homeroomTeacherUid references on school.classProfiles
    const currentSchool = workspaceRef.current.school;
    const nextProfiles: Record<RombelId, ClassProfile> = {
      ...(currentSchool.classProfiles || {}),
    };
    let schoolMutated = false;
    for (const [rombel, prof] of Object.entries(nextProfiles)) {
      if (prof.homeroomTeacherUid === memberUid) {
        const sameName =
          targetMember?.displayName &&
          prof.homeroomTeacher.trim().toLowerCase() ===
            targetMember.displayName.trim().toLowerCase();
        nextProfiles[rombel] = {
          ...prof,
          homeroomTeacherUid: undefined,
          ...(sameName ? { homeroomTeacher: '', homeroomTeacherNip: undefined } : {}),
        };
        schoolMutated = true;
      }
    }
    if (schoolMutated) {
      const syncedSchool = syncHomeroomTeachersAndClassProfiles({
        ...currentSchool,
        classProfiles: nextProfiles,
      });
      try {
        await saveCloudSchoolSettings(SINGLE_SCHOOL_ID, syncedSchool, workspaceRef.current.config);
      } catch (err) {
        console.warn('Gagal membersihkan wali kelas setelah hapus guru:', err);
      }
      setWorkspace((prev) => {
        const next = { ...prev, school: syncedSchool };
        persistLocalWorkspaceForSession(next, SINGLE_SCHOOL_ID, user.uid, verifiedAdmin);
        return next;
      });
    }

    const membersList = await listSchoolMembers(SINGLE_SCHOOL_ID);
    setSchoolMembers(membersList);
  };

  const handleAddAdminUser = async (uid: string, email: string, displayName: string) => {
    await addCloudAdmin(uid, email, displayName);
    const updatedAdmins = await listCloudAdmins();
    setAdminUsers(updatedAdmins);
  };

  const handleRemoveAdminUser = async (uid: string) => {
    await removeCloudAdmin(uid);
    const updatedAdmins = await listCloudAdmins();
    setAdminUsers(updatedAdmins);
  };

  const handleChangeRombel = (
    rombel: RombelId,
    options?: { enforceGradebookGuard?: boolean },
  ) => {
    const validSubjects = getSubjectsForRombel(rombel, visibleSubjects);
    if (
      !verifiedAdmin &&
      options?.enforceGradebookGuard &&
      visibleSubjects.length > 0 &&
      validSubjects.length === 0
    ) {
      return;
    }
    setSelectedRombel(rombel);
    if (validSubjects.length > 0 && !validSubjects.some((s) => s.id === selectedSubjectId)) {
      setSelectedSubjectId(validSubjects[0].id);
    } else if (verifiedAdmin && validSubjects.length === 0) {
      setSelectedSubjectId('');
    }
    setSelectedStudentId(null);
  };

  const handleSaveSubjects = async (nextEditedSubjects: SubjectInfo[]) => {
    if (isSignedIn && !verifiedAdmin) {
      throw new Error(
        'Akses ditolak: Master mata pelajaran hanya dapat dikelola oleh Operator/Admin Sekolah.',
      );
    }
    const duplicateGroups = findDuplicateSubjectFieldGroups(nextEditedSubjects);
    if (duplicateGroups.length > 0) {
      const first = duplicateGroups[0];
      const names = first.subjects.map((s) => `"${s.name}" (${s.code})`).join(' & ');
      throw new Error(
        `Setiap bidang mata pelajaran hanya boleh memiliki 1 entri: bidang "${first.fieldLabel}" terdeteksi ganda (${names}). Hapus duplikatnya lalu atur penugasan guru/rombel pada menu Penugasan Guru.`,
      );
    }
    const targetSchoolId = activeSchoolId || (user?.uid ? SINGLE_SCHOOL_ID : '');
    const previousById = new Map(workspace.subjects.map((s) => [s.id, s]));
    const previousIds = new Set(workspace.subjects.map((s) => s.id));
    const actor = getCurrentRefActor();

    const stampedEdited: SubjectInfo[] = [];
    for (const s of nextEditedSubjects) {
      const existing = previousById.get(s.id);
      const resolvedAuthorId = s.authorId || (user?.uid ? user.uid : undefined);
      // Immutability guarantee: keep existing referenceCode unchanged on edit!
      let referenceCode = existing?.referenceCode || s.referenceCode;
      if (!referenceCode || isProvisionalOfflineCode(referenceCode)) {
        try {
          referenceCode = await refCodeServiceRef.current.generateCode(
            'subject',
            { entityId: s.id, name: s.name, subjectName: s.name, subjectCode: s.code },
            actor,
            { origin: isOnline ? 'online' : 'offline' },
          );
        } catch {
          referenceCode = refCodeServiceRef.current.generateOfflineSafeCode('subject');
        }
      }
      stampedEdited.push({
        ...s,
        referenceCode,
        ...(existing?.previousReferenceCodes
          ? { previousReferenceCodes: existing.previousReferenceCodes }
          : {}),
        ...(resolvedAuthorId ? { authorId: resolvedAuthorId } : {}),
      });
    }

    // Record deleted subjects in reference index so deleted codes are NEVER reused
    const nextIdSet = new Set(stampedEdited.map((s) => s.id));
    for (const prevSub of workspace.subjects) {
      if (!nextIdSet.has(prevSub.id) && prevSub.referenceCode) {
        void refCodeServiceRef.current
          .markEntityDeleted('subject', prevSub.id, prevSub.referenceCode, actor)
          .catch(() => {});
      }
    }
    refCodeBundle.persistLocal();

    if (user && isEmailVerified && targetSchoolId) {
      try {
        await saveCloudSubjects(targetSchoolId, stampedEdited);
        markTeacherSetupComplete(user.uid);
      } catch (err) {
        console.warn('Gagal menyinkronkan mapel ke Firestore:', err);
        throw err;
      }
    }

    const newlyAdded = stampedEdited.find((s) => !previousIds.has(s.id));

    setWorkspace((prev) => {
      const next: RaporWorkspaceState = {
        ...prev,
        subjects: stampedEdited,
      };
      persistLocalWorkspaceForSession(next, targetSchoolId, user?.uid, verifiedAdmin);
      return next;
    });

    const assigned = getEffectiveAdminRombels(
      workspace.students,
      stampedEdited,
      workspace.school,
    );
    if (newlyAdded) {
      const allowedRombels = getEffectiveRombelsForSubject(newlyAdded, schoolRombels);
      if (allowedRombels.includes(selectedRombel)) {
        setSelectedSubjectId(newlyAdded.id);
      } else if (allowedRombels.length > 0) {
        setSelectedRombel(allowedRombels[0]);
        setSelectedSubjectId(newlyAdded.id);
        setSelectedStudentId(null);
      }
    } else {
      const nextRombel = assigned.includes(selectedRombel)
        ? selectedRombel
        : assigned[0] || selectedRombel;
      if (nextRombel !== selectedRombel) {
        setSelectedRombel(nextRombel);
        setSelectedStudentId(null);
      }
      const validForCurrent = getSubjectsForRombel(nextRombel, stampedEdited);
      if (validForCurrent.length > 0 && !validForCurrent.some((s) => s.id === selectedSubjectId)) {
        setSelectedSubjectId(validForCurrent[0].id);
      }
    }
  };

  const syncTeacherMemberFromAssignments = async (
    targetSchoolId: string,
    affectedTeacherUids: string[],
    allAssignmentsMap: Record<string, TeachingAssignment>,
  ) => {
    const allList = Object.values(allAssignmentsMap);
    const uniqueUids = Array.from(new Set(affectedTeacherUids.filter(Boolean)));
    for (const teacherUid of uniqueUids) {
      const member = schoolMembers.find((m) => m.uid === teacherUid);
      if (!member) continue;
      const derived = deriveMemberScopeFromAssignments(allList, teacherUid);
      const isTargetAdmin =
        adminUsers.some((a) => a.uid === teacherUid) || isBootstrappedAdminEmail(member.email);
      try {
        await updateSchoolMemberAssignment(
          targetSchoolId,
          teacherUid,
          derived.assignedSubjectIds,
          derived.assignedRombels,
          isTargetAdmin ? 'admin' : 'teacher',
          member.homeroomRombels,
        );
      } catch (err) {
        console.warn('Gagal menyinkronkan cakupan anggota guru dari penugasan:', teacherUid, err);
      }
    }
    if (uniqueUids.length > 0) {
      try {
        const refreshed = await listSchoolMembers(targetSchoolId);
        setSchoolMembers(refreshed);
      } catch {
        // ignore refresh failure
      }
    }
  };

  const handleSaveTeachingAssignment = async (
    assignmentInput: Omit<TeachingAssignment, 'id' | 'assignedByUid' | 'assignedByName'> & {
      id?: string;
    },
    actionOverride?: TeachingAssignmentHistoryAction,
  ): Promise<TeachingAssignment> => {
    if (!verifiedAdmin || !user || !isEmailVerified) {
      throw new Error(
        'Akses ditolak: Hanya Operator/Admin Sekolah yang dapat membuat atau mengubah penugasan guru.',
      );
    }

    const existingList = Object.values(workspaceRef.current.teachingAssignments || {});
    const previousAssignment = assignmentInput.id
      ? workspaceRef.current.teachingAssignments?.[assignmentInput.id] || null
      : null;

    const conflict = validateTeachingAssignmentConflict(existingList, {
      id: assignmentInput.id || '',
      teacherUid: assignmentInput.teacherUid,
      subjectId: assignmentInput.subjectId,
      rombel: assignmentInput.rombel,
      academicYear: assignmentInput.academicYear,
      semester: assignmentInput.semester,
      status: assignmentInput.status,
      allowCoTeaching: assignmentInput.allowCoTeaching,
    });
    if (conflict.blocking) {
      throw new Error(conflict.reason || 'Terjadi bentrok penugasan guru pada rombel dan periode ini.');
    }

    const targetSchoolId = activeSchoolId || SINGLE_SCHOOL_ID;
    const actorName = currentMember?.displayName || user.displayName || user.email || 'Admin';
    const subjectObj = workspaceRef.current.subjects.find((s) => s.id === assignmentInput.subjectId);
    const subjectName = subjectObj?.name || assignmentInput.subjectId;

    // Assign or preserve stable referenceCode for TeachingAssignment
    let assignmentRefCode = previousAssignment?.referenceCode || assignmentInput.referenceCode;
    if (!assignmentRefCode || isProvisionalOfflineCode(assignmentRefCode)) {
      try {
        assignmentRefCode = await refCodeServiceRef.current.generateCode(
          'teaching_assignment',
          {
            entityId: assignmentInput.id,
            academicYear: assignmentInput.academicYear || workspaceRef.current.school.academicYear,
          },
          getCurrentRefActor(),
          { origin: isOnline ? 'online' : 'offline' },
        );
      } catch {
        assignmentRefCode = refCodeServiceRef.current.generateOfflineSafeCode('teaching_assignment');
      }
      refCodeBundle.persistLocal();
    }

    const { assignment, historyEntry } = await saveCloudTeachingAssignment(
      targetSchoolId,
      { ...assignmentInput, referenceCode: assignmentRefCode },
      {
        isAdmin: true,
        actorName,
        subjectName,
        previousAssignment,
        action: actionOverride,
      },
    );

    const nextAssignmentsMap = {
      ...(workspaceRef.current.teachingAssignments || {}),
      [assignment.id]: assignment,
    };

    setWorkspace((prev) => {
      const next: RaporWorkspaceState = {
        ...prev,
        teachingAssignments: nextAssignmentsMap,
        teachingAssignmentHistory: [historyEntry, ...(prev.teachingAssignmentHistory || [])].slice(
          0,
          300,
        ),
      };
      persistLocalWorkspaceForSession(next, targetSchoolId, user.uid, verifiedAdmin);
      return next;
    });

    await syncTeacherMemberFromAssignments(
      targetSchoolId,
      [assignment.teacherUid, previousAssignment?.teacherUid || ''],
      nextAssignmentsMap,
    );

    return assignment;
  };

  const handleUpdateTeachingAssignmentStatus = async (
    assignmentId: string,
    nextStatus: TeachingAssignmentStatus,
    endDate?: string,
  ): Promise<void> => {
    const existing = workspaceRef.current.teachingAssignments?.[assignmentId];
    if (!existing) {
      throw new Error('Data penugasan tidak ditemukan.');
    }
    const actionOverride: TeachingAssignmentHistoryAction =
      nextStatus === 'ended'
        ? 'ended'
        : nextStatus === 'inactive'
          ? 'deactivated'
          : 'reactivated';
    await handleSaveTeachingAssignment(
      {
        ...existing,
        status: nextStatus,
        endDate:
          nextStatus === 'ended'
            ? endDate || existing.endDate || new Date().toISOString().slice(0, 10)
            : existing.endDate,
      },
      actionOverride,
    );
  };

  const handleSaveLearningPlan = async (
    assignmentId: string,
    plan: AssignmentLearningPlan,
  ): Promise<AssignmentLearningPlan> => {
    if (!user || !isEmailVerified) {
      throw new Error('Silakan masuk dengan akun terverifikasi terlebih dahulu.');
    }
    const assignment = workspaceRef.current.teachingAssignments?.[assignmentId] || null;
    if (!canEditAssignmentLearningPlan(assignment, user.uid, verifiedAdmin)) {
      throw new Error(
        'Akses ditolak: Anda hanya dapat mengelola TP, KKTP, dan materi pada penugasan aktif milik Anda.',
      );
    }
    const targetSchoolId = activeSchoolId || SINGLE_SCHOOL_ID;
    const actor = getCurrentRefActor();
    const subObj = workspaceRef.current.subjects.find((s) => s.id === plan.subjectId);
    const prevPlan = workspaceRef.current.learningPlans?.[assignmentId];
    const prevTpById = new Map((prevPlan?.learningTargets || []).map((t) => [t.id, t]));

    // Stamp stable referenceCode on new TP & KKTP items; never mutate existing ones
    const stampedTargets = [];
    for (const tp of plan.learningTargets || []) {
      const prevTp = prevTpById.get(tp.id);
      let tpRefCode = prevTp?.referenceCode || tp.referenceCode;
      if (!tpRefCode || isProvisionalOfflineCode(tpRefCode)) {
        try {
          tpRefCode = await refCodeServiceRef.current.generateCode(
            'learning_target',
            {
              entityId: `${assignmentId}_${tp.id}`,
              subjectName: subObj?.name || plan.subjectId,
              subjectCode: subObj?.code,
              academicYear: plan.academicYear,
            },
            actor,
            { origin: isOnline ? 'online' : 'offline' },
          );
        } catch {
          tpRefCode = refCodeServiceRef.current.generateOfflineSafeCode('learning_target');
        }
      }
      const prevKktpById = new Map((prevTp?.kktpItems || []).map((k) => [k.id, k]));
      const stampedKktps = [];
      for (const crit of tp.kktpItems || []) {
        const prevCrit = prevKktpById.get(crit.id);
        let critRefCode = prevCrit?.referenceCode || crit.referenceCode;
        if (!critRefCode || isProvisionalOfflineCode(critRefCode)) {
          try {
            critRefCode = await refCodeServiceRef.current.generateCode(
              'kktp',
              {
                entityId: `${assignmentId}_${tp.id}_${crit.id}`,
                subjectName: subObj?.name || plan.subjectId,
                subjectCode: subObj?.code,
                academicYear: plan.academicYear,
              },
              actor,
              { origin: isOnline ? 'online' : 'offline' },
            );
          } catch {
            critRefCode = refCodeServiceRef.current.generateOfflineSafeCode('kktp');
          }
        }
        stampedKktps.push({ ...crit, referenceCode: critRefCode });
      }
      stampedTargets.push({ ...tp, referenceCode: tpRefCode, kktpItems: stampedKktps });
    }
    refCodeBundle.persistLocal();

    const planWithCodes: AssignmentLearningPlan = {
      ...plan,
      learningTargets: stampedTargets,
    };

    const saved = await saveCloudLearningPlan(targetSchoolId, planWithCodes, assignment!, {
      isAdmin: verifiedAdmin,
      currentUserUid: user.uid,
    });
    setWorkspace((prev) => {
      const next: RaporWorkspaceState = {
        ...prev,
        learningPlans: {
          ...(prev.learningPlans || {}),
          [saved.id]: saved,
        },
      };
      persistLocalWorkspaceForSession(next, targetSchoolId, user.uid, verifiedAdmin);
      return next;
    });
    return saved;
  };

  const handleUpdateGrade = (updated: StudentSubjectGrade) => {
    if (
      !canEditSubjectGrade(
        updated.subjectId,
        updated.rombel,
        workspace.subjects,
        verifiedAdmin,
        isSignedIn ? effectiveTeacherMember : null,
        user?.uid,
      )
    ) {
      notifyWarning('Anda tidak memiliki izin mengubah nilai pada mata pelajaran atau rombel ini.');
      return;
    }
    const targetSchoolId = activeSchoolId || (user?.uid ? SINGLE_SCHOOL_ID : '');
    setWorkspace((prev) => {
      const next: RaporWorkspaceState = {
        ...prev,
        grades: {
          ...prev.grades,
          [updated.id]: updated,
        },
      };
      persistLocalWorkspaceForSession(next, targetSchoolId, user?.uid, verifiedAdmin);
      return next;
    });
    if (user && isEmailVerified && targetSchoolId) {
      void saveCloudGrade(targetSchoolId, updated).catch((err) => {
        notifyWarning(
          `Perubahan nilai tersimpan di lokal; sinkronisasi cloud tertunda (${formatCloudErrorMessage(err)}).`,
        );
      });
    }
  };

  const handleSaveGradesBatch = async (records: StudentSubjectGrade[]) => {
    if (records.length === 0) return;

    const targetSchoolId = activeSchoolId || (user?.uid ? SINGLE_SCHOOL_ID : '');
    let effectiveMember: SchoolMemberRecord | null = isSignedIn ? effectiveTeacherMember : null;

    if (user && isEmailVerified && targetSchoolId && !verifiedAdmin && !effectiveMember) {
      setIsSyncingCloud(true);
      try {
        effectiveMember = await ensureCurrentTeacherMember(
          targetSchoolId,
          user.uid,
          user.email,
          user.displayName,
          false,
        );
        setCurrentMember(effectiveMember);
      } catch (err) {
        setIsSyncingCloud(false);
        console.warn('Gagal memastikan keanggotaan guru:', err);
        throw err;
      }
    }

    const validRecords = records.filter((rec) =>
      canEditSubjectGrade(
        rec.subjectId,
        rec.rombel,
        workspace.subjects,
        verifiedAdmin,
        effectiveMember,
        user?.uid,
      ),
    );
    if (validRecords.length === 0 || validRecords.length !== records.length) {
      setIsSyncingCloud(false);
      throw new Error(
        'Akses ditolak: akun Anda belum ditugaskan sebagai pengampu mata pelajaran atau rombel ini.',
      );
    }

    if (user && isEmailVerified && targetSchoolId) {
      setIsSyncingCloud(true);
      try {
        await saveCloudGradesBatch(targetSchoolId, validRecords);
      } catch (err) {
        console.warn('Gagal menyimpan batch nilai ke Firestore:', err);
        throw err;
      } finally {
        setIsSyncingCloud(false);
      }
    }

    setWorkspace((prev) => {
      const mergedGrades = { ...prev.grades };
      for (const rec of validRecords) {
        mergedGrades[rec.id] = rec;
      }
      const next: RaporWorkspaceState = {
        ...prev,
        grades: mergedGrades,
      };
      persistLocalWorkspaceForSession(next, targetSchoolId, user?.uid, verifiedAdmin);
      return next;
    });
  };

  const handleUpdateNote = (note: StudentRaporNote) => {
    const targetSchoolId = activeSchoolId || (user?.uid ? SINGLE_SCHOOL_ID : '');
    const existingNote = workspaceRef.current.notes[note.id];
    const preservedRef = existingNote?.referenceCode || note.referenceCode;
    const baseNote: StudentRaporNote = preservedRef
      ? { ...note, referenceCode: preservedRef }
      : note;

    const commitNote = (finalNote: StudentRaporNote) => {
      setWorkspace((prev) => {
        const next: RaporWorkspaceState = {
          ...prev,
          notes: {
            ...prev.notes,
            [finalNote.id]: finalNote,
          },
        };
        persistLocalWorkspaceForSession(next, targetSchoolId, user?.uid, verifiedAdmin);
        return next;
      });
      if (user && isEmailVerified && targetSchoolId) {
        void saveCloudRaporNote(targetSchoolId, finalNote, selectedSemester).catch((err) => {
          notifyWarning(
            `Catatan tersimpan di lokal; sinkronisasi cloud tertunda (${formatCloudErrorMessage(err)}).`,
          );
        });
      }
    };

    if (!baseNote.referenceCode) {
      void refCodeServiceRef.current
        .generateCode(
          'report_card',
          { entityId: baseNote.id, academicYear: workspaceRef.current.school.academicYear },
          getCurrentRefActor(),
          { origin: isOnline ? 'online' : 'offline' },
        )
        .then((code) => {
          refCodeBundle.persistLocal();
          commitNote({ ...baseNote, referenceCode: code });
        })
        .catch(() => commitNote(baseNote));
      return;
    }

    commitNote(baseNote);
  };

  const handleAddStudent = (
    student: Student,
    initialAttendance?: { sakit: number; ijin: number; alfa: number },
  ) => {
    if (!verifiedAdmin) return;
    const targetSchoolId = activeSchoolId || (user?.uid ? SINGLE_SCHOOL_ID : '');

    const finalizeAdd = (codedStudent: Student) => {
      const current = workspaceRef.current;
      const prevRombels = getEffectiveSchoolRombels(current.students, current.school);
      const nextStudents = sortStudentsAlphabetically([...current.students, codedStudent]);
      const nextRombels = getEffectiveSchoolRombels(nextStudents, current.school);
      const nextSubjects = syncSubjectsToAvailableRombels(
        current.subjects,
        nextRombels,
        prevRombels,
      );

      const nextGrades = { ...current.grades };
      if (initialAttendance && selectedSubjectId) {
        const empty = createEmptyGrade(
          codedStudent.id,
          codedStudent.rombel,
          selectedSubjectId,
          selectedSemester,
        );
        nextGrades[empty.id] = {
          ...empty,
          attendance: initialAttendance,
        };
      }

      const nextState: RaporWorkspaceState = {
        ...current,
        students: nextStudents,
        subjects: nextSubjects,
        grades: nextGrades,
      };
      workspaceRef.current = nextState;
      persistLocalWorkspaceForSession(nextState, targetSchoolId, user?.uid, verifiedAdmin);
      setWorkspace(nextState);

      setSelectedRombel(codedStudent.rombel);
      const validForStudent = getSubjectsForRombel(codedStudent.rombel, nextSubjects);
      if (validForStudent.length > 0 && !validForStudent.some((s) => s.id === selectedSubjectId)) {
        setSelectedSubjectId(validForStudent[0].id);
      }

      if (user && isEmailVerified && targetSchoolId) {
        void saveCloudStudent(targetSchoolId, codedStudent).catch(() => {
          notifyWarning('Perubahan siswa tersimpan di lokal; sinkronisasi cloud tertunda.');
        });
        if (nextSubjects.length > 0) {
          void saveCloudSubjects(targetSchoolId, nextSubjects).catch(() => {
            notifyWarning('Perubahan mapel tersimpan di lokal; sinkronisasi cloud tertunda.');
          });
        }
      }
    };

    if (student.referenceCode && !isProvisionalOfflineCode(student.referenceCode)) {
      finalizeAdd(student);
      return;
    }

    void refCodeServiceRef.current
      .generateCode(
        'student',
        { entityId: student.id, academicYear: workspaceRef.current.school.academicYear },
        getCurrentRefActor(),
        {
          origin: isOnline ? 'online' : 'offline',
          reservedCode: student.referenceCode,
        },
      )
      .then((code) => {
        refCodeBundle.persistLocal();
        finalizeAdd({ ...student, referenceCode: code });
      })
      .catch(() => {
        const fallback = refCodeServiceRef.current.generateOfflineSafeCode('student');
        finalizeAdd({ ...student, referenceCode: fallback });
      });
  };

  const handleDeleteStudent = (studentId: string) => {
    if (!verifiedAdmin) return;
    const targetSchoolId = activeSchoolId || (user?.uid ? SINGLE_SCHOOL_ID : '');
    const targetStudent = workspaceRef.current.students.find((s) => s.id === studentId);
    if (targetStudent?.referenceCode) {
      void refCodeServiceRef.current
        .markEntityDeleted('student', studentId, targetStudent.referenceCode, getCurrentRefActor())
        .then(() => refCodeBundle.persistLocal())
        .catch(() => {});
    }
    setWorkspace((prev) => {
      const next: RaporWorkspaceState = {
        ...prev,
        students: prev.students.filter((s) => s.id !== studentId),
      };
      persistLocalWorkspaceForSession(next, targetSchoolId, user?.uid, verifiedAdmin);
      return next;
    });
    if (user && isEmailVerified && targetSchoolId) {
      void deleteCloudStudent(targetSchoolId, studentId).catch(() => {
        notifyWarning('Penghapusan siswa tersimpan di lokal; sinkronisasi cloud tertunda.');
      });
    }
  };

  const handleUpdateStudent = (updated: Student) => {
    if (!verifiedAdmin) return;
    const targetSchoolId = activeSchoolId || (user?.uid ? SINGLE_SCHOOL_ID : '');
    const current = workspaceRef.current;
    // Stability guarantee: student referenceCode NEVER changes on name or rombel edit!
    const existingStudent = current.students.find((s) => s.id === updated.id);
    const stableUpdated: Student = {
      ...updated,
      ...(existingStudent?.referenceCode
        ? { referenceCode: existingStudent.referenceCode }
        : updated.referenceCode
          ? { referenceCode: updated.referenceCode }
          : {}),
      ...(existingStudent?.previousReferenceCodes
        ? { previousReferenceCodes: existingStudent.previousReferenceCodes }
        : {}),
    };
    const prevRombels = getEffectiveSchoolRombels(current.students, current.school);
    const nextStudents = sortStudentsAlphabetically(
      current.students.map((s) => (s.id === stableUpdated.id ? stableUpdated : s)),
    );
    const nextRombels = getEffectiveSchoolRombels(nextStudents, current.school);
    const nextSubjects = syncSubjectsToAvailableRombels(
      current.subjects,
      nextRombels,
      prevRombels,
    );

    const nextState: RaporWorkspaceState = {
      ...current,
      students: nextStudents,
      subjects: nextSubjects,
    };
    workspaceRef.current = nextState;
    persistLocalWorkspaceForSession(nextState, targetSchoolId, user?.uid, verifiedAdmin);
    setWorkspace(nextState);

    if (selectedRombel !== stableUpdated.rombel) {
      setSelectedRombel(stableUpdated.rombel);
    }

    if (user && isEmailVerified && targetSchoolId) {
      void saveCloudStudent(targetSchoolId, stableUpdated).catch(() => {
        notifyWarning('Perubahan siswa tersimpan di lokal; sinkronisasi cloud tertunda.');
      });
      if (nextSubjects.length > 0 && nextRombels.join(',') !== prevRombels.join(',')) {
        void saveCloudSubjects(targetSchoolId, nextSubjects).catch(() => {
          notifyWarning('Perubahan mapel tersimpan di lokal; sinkronisasi cloud tertunda.');
        });
      }
    }
  };

  const handleBatchUpdateStudents = (updatedList: Student[]) => {
    if (!verifiedAdmin || updatedList.length === 0) return;
    const targetSchoolId = activeSchoolId || (user?.uid ? SINGLE_SCHOOL_ID : '');
    const current = workspaceRef.current;
    const patchById = new Map(updatedList.map((s) => [s.id, s]));
    const prevRombels = getEffectiveSchoolRombels(current.students, current.school);
    const nextStudents = sortStudentsAlphabetically(
      current.students.map((s) => patchById.get(s.id) || s),
    );
    const nextRombels = getEffectiveSchoolRombels(nextStudents, current.school);
    const nextSubjects = syncSubjectsToAvailableRombels(
      current.subjects,
      nextRombels,
      prevRombels,
    );

    const nextState: RaporWorkspaceState = {
      ...current,
      students: nextStudents,
      subjects: nextSubjects,
    };
    workspaceRef.current = nextState;
    persistLocalWorkspaceForSession(nextState, targetSchoolId, user?.uid, verifiedAdmin);
    setWorkspace(nextState);

    if (user && isEmailVerified && targetSchoolId) {
      void syncCloudStudentsRoster(targetSchoolId, nextStudents, false).catch(() => {
        notifyWarning('Perubahan massal siswa tersimpan di lokal; sinkronisasi cloud tertunda.');
      });
      if (nextSubjects.length > 0 && nextRombels.join(',') !== prevRombels.join(',')) {
        void saveCloudSubjects(targetSchoolId, nextSubjects).catch(() => {
          notifyWarning('Perubahan mapel tersimpan di lokal; sinkronisasi cloud tertunda.');
        });
      }
    }
  };

  const handleImportStudentsBatch = (newStudents: Student[]) => {
    if (!verifiedAdmin || newStudents.length === 0) return;
    const targetSchoolId = activeSchoolId || (user?.uid ? SINGLE_SCHOOL_ID : '');
    const current = workspaceRef.current;
    const prevRombels = getEffectiveSchoolRombels(current.students, current.school);
    const existingIds = new Set(current.students.map((s) => s.id));
    const merged = [
      ...current.students,
      ...newStudents.filter((s) => !existingIds.has(s.id)),
    ];
    const nextStudents = sortStudentsAlphabetically(merged);
    const nextRombels = getEffectiveSchoolRombels(nextStudents, current.school);
    const nextSubjects = syncSubjectsToAvailableRombels(
      current.subjects,
      nextRombels,
      prevRombels,
    );

    const nextState: RaporWorkspaceState = {
      ...current,
      students: nextStudents,
      subjects: nextSubjects,
    };
    workspaceRef.current = nextState;
    persistLocalWorkspaceForSession(nextState, targetSchoolId, user?.uid, verifiedAdmin);
    setWorkspace(nextState);

    if (user && isEmailVerified && targetSchoolId) {
      void syncCloudStudentsRoster(targetSchoolId, nextStudents, false).catch(() => {
        notifyWarning('Impor siswa tersimpan di lokal; sinkronisasi cloud tertunda.');
      });
      if (nextSubjects.length > 0 && nextRombels.join(',') !== prevRombels.join(',')) {
        void saveCloudSubjects(targetSchoolId, nextSubjects).catch(() => {
          notifyWarning('Perubahan mapel tersimpan di lokal; sinkronisasi cloud tertunda.');
        });
      }
    }
  };

  const handleImportCsvRows = (rombel: RombelId, rows: ParsedCsvRow[]) => {
    if (!verifiedAdmin) return;
    const targetSchoolId = activeSchoolId || (user?.uid ? SINGLE_SCHOOL_ID : '');
    const nextStudents = [...workspace.students];
    const nextGrades = { ...workspace.grades };
    const touchedStudents: Student[] = [];
    const touchedGrades: StudentSubjectGrade[] = [];

    for (const row of rows) {
      let existing = nextStudents.find((s) => s.rombel === rombel && s.nis === row.nis);
      if (!existing) {
        existing = {
          id: `${rombel}_${row.nis}`,
          nis: row.nis,
          name: row.name,
          gender: row.gender,
          rombel,
        };
        nextStudents.push(existing);
      } else {
        existing.name = row.name;
        existing.gender = row.gender;
      }
      touchedStudents.push(existing);

      if (
        selectedSubjectId &&
        (verifiedAdmin || isSubjectAssignedToRombel(selectedSubjectId, rombel, workspace.subjects))
      ) {
        const gKey = `${selectedSemester}_${rombel}_${selectedSubjectId}_${existing.id}`;
        const base =
          nextGrades[gKey] ||
          createEmptyGrade(existing.id, rombel, selectedSubjectId, selectedSemester);
        const updatedGrade: StudentSubjectGrade = {
          ...base,
          attendance: row.attendance,
        };
        nextGrades[gKey] = updatedGrade;
        touchedGrades.push(updatedGrade);
      }
    }

    const next: RaporWorkspaceState = {
      ...workspace,
      students: sortStudentsAlphabetically(nextStudents),
      grades: nextGrades,
    };
    persistLocalWorkspaceForSession(next, targetSchoolId, user?.uid, verifiedAdmin);
    setWorkspace(next);

    if (user && isEmailVerified && targetSchoolId) {
      for (const st of touchedStudents) {
        void saveCloudStudent(targetSchoolId, st).catch(() => {
          notifyWarning('Perubahan impor CSV tersimpan di lokal; sinkronisasi cloud tertunda.');
        });
      }
      for (const gr of touchedGrades) {
        void saveCloudGrade(targetSchoolId, gr).catch(() => {
          notifyWarning('Perubahan impor CSV tersimpan di lokal; sinkronisasi cloud tertunda.');
        });
      }
    }
  };

  const handleImportXlsxStudents = async (
    importedStudents: Student[],
    mode: 'replace' | 'merge',
  ) => {
    if (!verifiedAdmin || importedStudents.length === 0) return;

    const targetSchoolId = activeSchoolId || (user?.uid ? SINGLE_SCHOOL_ID : '');
    const prevSchoolRombels = getEffectiveSchoolRombels(workspace.students, workspace.school);
    const existingById = new Map(workspace.students.map((s) => [s.id, s]));
    const existingByNis = new Map(workspace.students.map((s) => [`${s.rombel}_${s.nis}`, s]));
    const actor = getCurrentRefActor();

    // Stamp auto referenceCode for imported students while preserving existing codes
    const codedImports: Student[] = [];
    for (const imp of importedStudents) {
      const matched = existingById.get(imp.id) || existingByNis.get(`${imp.rombel}_${imp.nis}`);
      let refCode = matched?.referenceCode || imp.referenceCode;
      if (!refCode || isProvisionalOfflineCode(refCode)) {
        try {
          refCode = await refCodeServiceRef.current.generateCode(
            'student',
            { entityId: imp.id, academicYear: workspace.school.academicYear },
            actor,
            { origin: isOnline ? 'online' : 'offline' },
          );
        } catch {
          refCode = refCodeServiceRef.current.generateOfflineSafeCode('student');
        }
      }
      codedImports.push({ ...imp, referenceCode: refCode });
    }
    refCodeBundle.persistLocal();

    let nextStudents: Student[];
    if (mode === 'replace') {
      nextStudents = codedImports;
    } else {
      const merged = [...workspace.students];
      for (const imp of codedImports) {
        const idx = merged.findIndex(
          (s) => s.id === imp.id || (s.rombel === imp.rombel && s.nis === imp.nis),
        );
        if (idx >= 0) {
          merged[idx] = { ...imp, referenceCode: merged[idx].referenceCode || imp.referenceCode };
        } else {
          merged.push(imp);
        }
      }
      nextStudents = merged;
    }

    const sortedNextStudents = sortStudentsAlphabetically(nextStudents);
    const nextSchoolRombels = getEffectiveSchoolRombels(sortedNextStudents, workspace.school);
    const nextSubjects = syncSubjectsToAvailableRombels(
      workspace.subjects,
      nextSchoolRombels,
      prevSchoolRombels,
    );

    const nextState: RaporWorkspaceState = {
      ...workspace,
      students: sortedNextStudents,
      subjects: nextSubjects,
    };
    persistLocalWorkspaceForSession(nextState, targetSchoolId, user?.uid, verifiedAdmin);
    setWorkspace(nextState);

    const assignedAfter = getAssignedRombels(nextSubjects, nextSchoolRombels);
    const targetRombel =
      mode === 'replace'
        ? assignedAfter[0] || nextSchoolRombels[0] || selectedRombel
        : assignedAfter.includes(selectedRombel)
          ? selectedRombel
          : assignedAfter[0] || nextSchoolRombels[0] || selectedRombel;
    setSelectedRombel(targetRombel);
    setSelectedStudentId(null);
    const validForTarget = getSubjectsForRombel(targetRombel, nextSubjects);
    if (validForTarget.length > 0 && !validForTarget.some((s) => s.id === selectedSubjectId)) {
      setSelectedSubjectId(validForTarget[0].id);
    }

    if (user && isEmailVerified && targetSchoolId) {
      setIsSyncingCloud(true);
      try {
        await syncCloudStudentsRoster(targetSchoolId, nextStudents, mode === 'replace');
        if (nextSubjects.length > 0) {
          await saveCloudSubjects(targetSchoolId, nextSubjects);
        }
        notifySuccess(
          `Data ${nextStudents.length} siswa tersinkron ke cloud (${workspace.school.schoolName}).`,
        );
      } catch (err) {
        console.warn('Gagal menyinkronkan impor siswa ke Firestore:', err);
        notifyWarning('Perubahan siswa tersimpan di lokal; sinkronisasi cloud gagal/tertunda.');
      } finally {
        setIsSyncingCloud(false);
      }
    } else {
      notifyWarning('Data siswa tersimpan lokal. Masuk akun Google untuk menyinkronkan ke cloud.');
    }
  };

  const handleSaveSettings = async (nextSchool: SchoolProfile, nextConfig: GradingConfig) => {
    if (!verifiedAdmin) {
      throw new Error('Hanya Admin Sekolah yang dapat mengubah pengaturan sekolah.');
    }
    const targetSchoolId = activeSchoolId || (user?.uid ? SINGLE_SCHOOL_ID : '');
    const academicYearCode = refCodeServiceRef.current.composeCode('academic_year', {
      academicYear: nextSchool.academicYear,
    });
    const semesterCode = refCodeServiceRef.current.composeCode('semester', {
      academicYear: nextSchool.academicYear,
      semester: nextSchool.semester,
    });
    const enrichedSchool: SchoolProfile = {
      ...nextSchool,
      academicYearCode,
      semesterCode,
    };
    if (user && isEmailVerified && targetSchoolId) {
      await saveCloudSchoolSettings(targetSchoolId, enrichedSchool, nextConfig);
    }
    setWorkspace((prev) => {
      const next = { ...prev, school: enrichedSchool, config: nextConfig };
      persistLocalWorkspaceForSession(next, targetSchoolId, user?.uid, verifiedAdmin);
      return next;
    });
  };

  const handleSaveSchoolProfilePatch = async (patch: Partial<SchoolProfile>) => {
    const syncedSchool = syncHomeroomTeachersAndClassProfiles({
      ...workspaceRef.current.school,
      ...patch,
    });
    await handleSaveSettings(syncedSchool, workspaceRef.current.config);
  };

  const handleSaveSchoolClasses = async (nextSchool: SchoolProfile) => {
    if (!verifiedAdmin) {
      throw new Error('Hanya Admin Sekolah yang dapat menyimpan struktur kelas.');
    }
    const prevProfiles = workspace.school.classProfiles || {};
    const syncedSchool = syncHomeroomTeachersAndClassProfiles(nextSchool);
    const nextProfiles = syncedSchool.classProfiles || {};

    await handleSaveSettings(syncedSchool, workspace.config);

    const affectedUids = new Set<string>();
    const allRombels = new Set([...Object.keys(prevProfiles), ...Object.keys(nextProfiles)]);
    for (const r of allRombels) {
      const prevUid = prevProfiles[r]?.homeroomTeacherUid || '';
      const nextUid = nextProfiles[r]?.homeroomTeacherUid || '';
      if (prevUid !== nextUid) {
        if (prevUid) affectedUids.add(prevUid);
        if (nextUid) affectedUids.add(nextUid);
      }
    }

    if (affectedUids.size > 0 && user && isEmailVerified) {
      const targetSchoolId = activeSchoolId || SINGLE_SCHOOL_ID;
      for (const teacherUid of affectedUids) {
        const member = schoolMembers.find((m) => m.uid === teacherUid);
        if (!member) continue;
        const computedHomerooms = Object.entries(nextProfiles)
          .filter(([, profile]) => profile.homeroomTeacherUid === teacherUid)
          .map(([rombel]) => rombel);
        const isTargetAdmin =
          adminUsers.some((a) => a.uid === teacherUid) ||
          isBootstrappedAdminEmail(member.email);
        try {
          await updateSchoolMemberAssignment(
            targetSchoolId,
            teacherUid,
            member.assignedSubjectIds,
            member.assignedRombels,
            isTargetAdmin ? 'admin' : 'teacher',
            computedHomerooms,
          );
        } catch (syncErr) {
          console.warn('Gagal menyinkronkan homeroomRombels guru:', teacherUid, syncErr);
        }
      }
      try {
        const membersList = await listSchoolMembers(targetSchoolId);
        setSchoolMembers(membersList);
      } catch {
        // ignore
      }
    }
  };

  const handleSaveClassSettingsOverride = async (
    rombel: RombelId,
    patch: Pick<ClassProfile, 'assistantTeacher' | 'room' | 'capacity' | 'notes'>,
  ) => {
    const targetSchoolId = activeSchoolId || (user?.uid ? SINGLE_SCHOOL_ID : '');
    if (!user || !isEmailVerified || !targetSchoolId) {
      throw new Error('Silakan masuk akun guru terverifikasi terlebih dahulu.');
    }
    await saveCloudClassSettingsOverride(targetSchoolId, rombel, patch);
    setWorkspace((prev) => ({
      ...prev,
      school: mergeClassSettingsOverrides(prev.school, {
        [rombel]: patch,
      }),
    }));
  };

  const handleSaveAttendanceSession = async (
    session: ClassAttendanceSession,
    meta?: { baseUpdatedAt?: string },
  ): Promise<{ savedOffline?: boolean } | void> => {
    if (!canEditClassAttendance(accessCtx, session.rombel)) {
      throw new Error('Anda tidak memiliki izin mengubah absensi kelas ini.');
    }
    const targetSchoolId = activeSchoolId || (user?.uid ? SINGLE_SCHOOL_ID : '');
    const actorName = currentMember?.displayName || user?.displayName || user?.email || 'Guru';
    const sessionId =
      session.id || buildAttendanceSessionId(session.semester, session.rombel, session.date);
    const existingAtt = workspaceRef.current.attendanceLogs[sessionId];
    let attRefCode = existingAtt?.referenceCode || session.referenceCode;
    if (!attRefCode || isProvisionalOfflineCode(attRefCode)) {
      try {
        attRefCode = await refCodeServiceRef.current.generateCode(
          'class_attendance',
          {
            entityId: sessionId,
            rombel: session.rombel,
            academicYear: session.academicYear || workspace.school.academicYear || '2025/2026',
          },
          getCurrentRefActor(),
          { origin: isOnline ? 'online' : 'offline' },
        );
      } catch {
        attRefCode = refCodeServiceRef.current.generateOfflineSafeCode('class_attendance');
      }
      refCodeBundle.persistLocal();
    }
    const sessionWithYear: ClassAttendanceSession = {
      ...session,
      id: sessionId,
      referenceCode: attRefCode,
      academicYear: session.academicYear || workspace.school.academicYear || '2025/2026',
    };

    try {
      let savedSession = sessionWithYear;
      if (user && isEmailVerified && targetSchoolId) {
        savedSession = await saveCloudAttendanceSession(targetSchoolId, sessionWithYear, {
          origin: 'online',
          actorName,
          actorRole: resolveAttendanceAuditActorRole(accessCtx, 'class', session.rombel),
          baseUpdatedAt: meta?.baseUpdatedAt,
        });
      }
      setWorkspace((prev) => {
        const next: RaporWorkspaceState = {
          ...prev,
          attendanceLogs: {
            ...prev.attendanceLogs,
            [savedSession.id]: savedSession,
          },
        };
        persistLocalWorkspaceForSession(next, targetSchoolId, user?.uid, verifiedAdmin);
        return next;
      });
    } catch (err) {
      if (user && targetSchoolId && isLikelyNetworkOfflineError(err)) {
        const queueItem: OfflineAttendanceQueueItem = {
          queueId: `class_${sessionWithYear.id}`,
          kind: 'class',
          action: 'save',
          schoolId: targetSchoolId,
          sessionId: sessionWithYear.id,
          rombel: sessionWithYear.rombel,
          date: sessionWithYear.date,
          semester: sessionWithYear.semester,
          academicYear: sessionWithYear.academicYear || '2025/2026',
          records: sessionWithYear.records,
          actorUid: user.uid,
          actorName,
          baseUpdatedAt: meta?.baseUpdatedAt,
          queuedAt: new Date().toISOString(),
          status: 'pending_sync',
        };
        setOfflineQueue((prev) => {
          const next = upsertOfflineQueueItem(prev, queueItem);
          saveOfflineAttendanceQueue(targetSchoolId, user.uid, next);
          return next;
        });
        setWorkspace((prev) => ({
          ...prev,
          attendanceLogs: {
            ...prev.attendanceLogs,
            [sessionWithYear.id]: sessionWithYear,
          },
        }));
        return { savedOffline: true };
      }
      throw err;
    }
  };

  const handleDeleteAttendanceSession = async (
    sessionId: string,
    meta?: { rombel: RombelId; semester: Semester; academicYear: string; date: string },
  ) => {
    const existing = workspace.attendanceLogs[sessionId];
    const targetRombel = meta?.rombel || existing?.rombel || '';
    if (!verifiedAdmin && (!targetRombel || !canEditClassAttendance(accessCtx, targetRombel))) {
      throw new Error('Anda tidak memiliki izin menghapus catatan absensi kelas ini.');
    }
    const targetSchoolId = activeSchoolId || (user?.uid ? SINGLE_SCHOOL_ID : '');
    const actorName = currentMember?.displayName || user?.displayName || user?.email || 'Guru';
    if (user && isEmailVerified && targetSchoolId) {
      await deleteCloudAttendanceSession(targetSchoolId, sessionId, {
        rombel: targetRombel || undefined,
        semester: meta?.semester || existing?.semester,
        academicYear: meta?.academicYear || existing?.academicYear || workspace.school.academicYear,
        date: meta?.date || existing?.date,
        actorName,
        actorRole: resolveAttendanceAuditActorRole(accessCtx, 'class', targetRombel),
      });
    }
    setWorkspace((prev) => {
      const nextLogs = { ...prev.attendanceLogs };
      delete nextLogs[sessionId];
      const next: RaporWorkspaceState = {
        ...prev,
        attendanceLogs: nextLogs,
      };
      persistLocalWorkspaceForSession(next, targetSchoolId, user?.uid, verifiedAdmin);
      return next;
    });
  };

  const handleSaveSchedule = async (schedule: Omit<TeachingSchedule, 'id'> & { id?: string }) => {
    if (!verifiedAdmin) {
      throw new Error('Hanya Admin Sekolah yang dapat mengelola jadwal mengajar.');
    }
    const subjectNameById = new Map(
      workspace.subjects.map((s) => [s.id, s.shortName || s.name || s.code]),
    );
    const conflict = findScheduleTimeConflict(
      workspace.schedules,
      {
        id: schedule.id,
        rombel: schedule.rombel,
        subjectId: schedule.subjectId,
        teacherUid: schedule.teacherUid,
        dayOfWeek: schedule.dayOfWeek,
        startTime: schedule.startTime,
        endTime: schedule.endTime,
        semester: schedule.semester,
        academicYear: schedule.academicYear,
        isActive: schedule.isActive,
      },
      { subjectNameById },
    );
    if (conflict?.blocking) {
      throw new Error(conflict.message);
    }
    const targetSchoolId = activeSchoolId || (user?.uid ? SINGLE_SCHOOL_ID : '');
    const existingSchedule = schedule.id ? workspaceRef.current.schedules[schedule.id] : undefined;
    let scheduleRefCode = existingSchedule?.referenceCode || schedule.referenceCode;
    if (!scheduleRefCode || isProvisionalOfflineCode(scheduleRefCode)) {
      try {
        scheduleRefCode = await refCodeServiceRef.current.generateCode(
          'schedule',
          {
            entityId: schedule.id,
            academicYear: schedule.academicYear || workspace.school.academicYear,
          },
          getCurrentRefActor(),
          { origin: isOnline ? 'online' : 'offline' },
        );
      } catch {
        scheduleRefCode = refCodeServiceRef.current.generateOfflineSafeCode('schedule');
      }
      refCodeBundle.persistLocal();
    }
    const saved = await saveCloudSchedule(targetSchoolId, {
      ...schedule,
      referenceCode: scheduleRefCode,
    });
    setWorkspace((prev) => ({
      ...prev,
      schedules: {
        ...prev.schedules,
        [saved.id]: saved,
      },
    }));
  };

  const handleDeleteSchedule = async (scheduleId: string) => {
    if (!verifiedAdmin) {
      throw new Error('Hanya Admin Sekolah yang dapat menghapus jadwal mengajar.');
    }
    const targetSchoolId = activeSchoolId || (user?.uid ? SINGLE_SCHOOL_ID : '');
    const existingSch = workspaceRef.current.schedules[scheduleId];
    if (existingSch?.referenceCode) {
      void refCodeServiceRef.current
        .markEntityDeleted('schedule', scheduleId, existingSch.referenceCode, getCurrentRefActor())
        .then(() => refCodeBundle.persistLocal())
        .catch(() => {});
    }
    await deleteCloudSchedule(targetSchoolId, scheduleId);
    setWorkspace((prev) => {
      const nextSchedules = { ...prev.schedules };
      delete nextSchedules[scheduleId];
      return {
        ...prev,
        schedules: nextSchedules,
      };
    });
  };

  const handleSaveTimetable = async (
    config: SchoolTimetableConfig,
  ): Promise<SchoolTimetableConfig> => {
    if (!verifiedAdmin) {
      throw new Error(
        'Akses ditolak: Hanya Operator/Admin Sekolah yang dapat menyimpan matriks penjadwalan.',
      );
    }
    const targetSchoolId = activeSchoolId || (user?.uid ? SINGLE_SCHOOL_ID : '');
    let saved: SchoolTimetableConfig = {
      ...config,
      updatedAt: new Date().toISOString(),
      updatedBy: user?.uid,
    };
    if (user && isEmailVerified && targetSchoolId) {
      saved = await saveCloudTimetable(targetSchoolId, config, { isAdmin: verifiedAdmin });
    }
    setWorkspace((prev) => {
      const next: RaporWorkspaceState = {
        ...prev,
        timetables: {
          ...(prev.timetables || {}),
          [saved.id]: saved,
        },
      };
      persistLocalWorkspaceForSession(next, targetSchoolId, user?.uid, verifiedAdmin);
      return next;
    });
    return saved;
  };

  const handleSyncTimetableToTeachingSchedules = async (
    config: SchoolTimetableConfig,
  ): Promise<number> => {
    if (!verifiedAdmin) {
      throw new Error(
        'Akses ditolak: Hanya Operator/Admin Sekolah yang dapat menyinkronkan jadwal ke Absensi Mapel.',
      );
    }
    const targetSchoolId = activeSchoolId || (user?.uid ? SINGLE_SCHOOL_ID : '');
    const blocks = convertTimetableToTeachingSchedules({
      config,
      rombels: schoolRombels,
    });

    const nextSchedulesMap: Record<string, TeachingSchedule> = {
      ...workspace.schedules,
    };

    for (const [id, existing] of Object.entries(workspace.schedules)) {
      if (
        existing.academicYear.trim() === config.academicYear.trim() &&
        existing.semester === config.semester &&
        existing.notes === 'Disinkronkan dari Matriks Penjadwalan Sekolah'
      ) {
        if (user && isEmailVerified && targetSchoolId) {
          await deleteCloudSchedule(targetSchoolId, id);
        }
        delete nextSchedulesMap[id];
      }
    }

    let createdCount = 0;
    for (const block of blocks) {
      if (user && isEmailVerified && targetSchoolId) {
        const saved = await saveCloudSchedule(targetSchoolId, block);
        nextSchedulesMap[saved.id] = saved;
      } else {
        const localId = `tt_${block.semester}_${block.rombel}_${block.subjectId}_${block.dayOfWeek}_${block.startTime.replace(':', '')}`;
        nextSchedulesMap[localId] = { ...block, id: localId };
      }
      createdCount++;
    }

    setWorkspace((prev) => {
      const next: RaporWorkspaceState = {
        ...prev,
        schedules: nextSchedulesMap,
      };
      persistLocalWorkspaceForSession(next, targetSchoolId, user?.uid, verifiedAdmin);
      return next;
    });
    return createdCount;
  };

  const handleSubmitScheduleChangeRequest = async (
    req: Omit<ScheduleChangeRequest, 'id' | 'requesterUid' | 'status' | 'createdAt' | 'updatedAt'>,
  ): Promise<ScheduleChangeRequest> => {
    if (!user || !isEmailVerified) {
      throw new Error('Silakan masuk dengan akun terverifikasi terlebih dahulu.');
    }
    const targetSchoolId = activeSchoolId || SINGLE_SCHOOL_ID;
    const saved = await createCloudScheduleChangeRequest(targetSchoolId, req);
    setWorkspace((prev) => {
      const next: RaporWorkspaceState = {
        ...prev,
        scheduleChangeRequests: {
          ...(prev.scheduleChangeRequests || {}),
          [saved.id]: saved,
        },
      };
      persistLocalWorkspaceForSession(next, targetSchoolId, user.uid, verifiedAdmin);
      return next;
    });
    return saved;
  };

  const handleUpdateScheduleChangeRequestStatus = async (
    request: ScheduleChangeRequest,
    nextStatus: ScheduleChangeRequest['status'],
    reviewNote?: string,
  ): Promise<ScheduleChangeRequest> => {
    if (!user || !isEmailVerified) {
      throw new Error('Silakan masuk dengan akun terverifikasi terlebih dahulu.');
    }
    const targetSchoolId = activeSchoolId || SINGLE_SCHOOL_ID;
    const actorName = currentMember?.displayName || user.displayName || user.email || 'Pengguna';
    const updated = await updateCloudScheduleChangeRequestStatus(
      targetSchoolId,
      request,
      nextStatus,
      { isAdmin: verifiedAdmin, actorName, reviewNote },
    );
    setWorkspace((prev) => {
      const next: RaporWorkspaceState = {
        ...prev,
        scheduleChangeRequests: {
          ...(prev.scheduleChangeRequests || {}),
          [updated.id]: updated,
        },
      };
      persistLocalWorkspaceForSession(next, targetSchoolId, user.uid, verifiedAdmin);
      return next;
    });
    return updated;
  };

  const handleSendScheduleNotification = async (
    payload: Omit<ScheduleNotificationItem, 'id' | 'createdBy' | 'createdAt' | 'readByUids'>,
  ): Promise<ScheduleNotificationItem> => {
    if (!verifiedAdmin || !user || !isEmailVerified) {
      throw new Error('Hanya Operator/Admin yang dapat mengirim notifikasi jadwal.');
    }
    const targetSchoolId = activeSchoolId || SINGLE_SCHOOL_ID;
    // Deduplicate identical recent notification within last 60 seconds
    const recentDup = (workspaceRef.current.scheduleNotifications || []).find(
      (n) =>
        n.timetableId === payload.timetableId &&
        n.recipientUid === payload.recipientUid &&
        n.type === payload.type &&
        n.title === payload.title &&
        n.message === payload.message &&
        Date.now() - new Date(n.createdAt).getTime() < 60_000,
    );
    if (recentDup) return recentDup;

    const saved = await createCloudScheduleNotification(targetSchoolId, payload, {
      isAdmin: verifiedAdmin,
    });
    setWorkspace((prev) => {
      const next: RaporWorkspaceState = {
        ...prev,
        scheduleNotifications: [saved, ...(prev.scheduleNotifications || [])].slice(0, 120),
      };
      persistLocalWorkspaceForSession(next, targetSchoolId, user.uid, verifiedAdmin);
      return next;
    });
    return saved;
  };

  const handleMarkScheduleNotificationRead = async (
    notif: ScheduleNotificationItem,
  ): Promise<void> => {
    if (!user || !isEmailVerified) return;
    const targetSchoolId = activeSchoolId || SINGLE_SCHOOL_ID;
    const updated = await markCloudScheduleNotificationRead(targetSchoolId, notif);
    setWorkspace((prev) => ({
      ...prev,
      scheduleNotifications: (prev.scheduleNotifications || []).map((n) =>
        n.id === updated.id ? updated : n,
      ),
    }));
  };

  const handleSaveSubjectAttendanceSession = async (
    session: Omit<SubjectAttendanceSession, 'dayOfWeek'> & {
      dayOfWeek?: SubjectAttendanceSession['dayOfWeek'];
    },
    meta?: { baseUpdatedAt?: string },
  ): Promise<{ savedOffline?: boolean } | void> => {
    const targetSchoolId = activeSchoolId || (user?.uid ? SINGLE_SCHOOL_ID : '');
    const scheduleObj = workspace.schedules[session.scheduleId] || null;
    const existingSession =
      workspace.subjectAttendanceSessions[session.id] ||
      Object.values(workspace.subjectAttendanceSessions).find(
        (s) => s.scheduleId === session.scheduleId && s.date === session.date,
      ) ||
      null;

    const editCheck = canEditSubjectAttendanceSession(accessCtx, {
      rombel: session.rombel,
      subjectId: session.subjectId,
      schedule: scheduleObj,
      date: session.date,
      semester: session.semester,
      academicYear: session.academicYear,
      existingSession,
    });
    if (!editCheck.allowed) {
      throw new Error(
        editCheck.reason || 'Anda tidak memiliki izin mengisi sesi absensi mapel ini.',
      );
    }

    const sessionId =
      session.id ||
      buildSubjectAttendanceSessionId({
        semester: session.semester,
        rombel: session.rombel,
        subjectId: session.subjectId,
        scheduleId: session.scheduleId,
        date: session.date,
        academicYear: session.academicYear,
      });
    const actorName = currentMember?.displayName || user?.displayName || user?.email || 'Guru';
    const subForRef = workspaceRef.current.subjects.find((s) => s.id === session.subjectId);
    let subjAttRefCode = existingSession?.referenceCode || session.referenceCode;
    if (!subjAttRefCode || isProvisionalOfflineCode(subjAttRefCode)) {
      try {
        subjAttRefCode = await refCodeServiceRef.current.generateCode(
          'subject_attendance',
          {
            entityId: sessionId,
            subjectName: subForRef?.name || session.subjectId,
            subjectCode: subForRef?.code,
            academicYear: session.academicYear || workspace.school.academicYear,
          },
          getCurrentRefActor(),
          { origin: isOnline ? 'online' : 'offline' },
        );
      } catch {
        subjAttRefCode = refCodeServiceRef.current.generateOfflineSafeCode('subject_attendance');
      }
      refCodeBundle.persistLocal();
    }

    try {
      const saved = await saveCloudSubjectAttendanceSession(
        targetSchoolId,
        {
          ...session,
          id: sessionId,
          referenceCode: subjAttRefCode,
        },
        {
          origin: 'online',
          actorName,
          actorRole: resolveAttendanceAuditActorRole(accessCtx, 'subject', session.rombel),
          baseUpdatedAt: meta?.baseUpdatedAt,
          isAdmin: verifiedAdmin,
        },
      );
      setWorkspace((prev) => ({
        ...prev,
        subjectAttendanceSessions: {
          ...prev.subjectAttendanceSessions,
          [saved.id]: saved,
        },
      }));
    } catch (err) {
      if (user && targetSchoolId && isLikelyNetworkOfflineError(err)) {
        const queueItem: OfflineAttendanceQueueItem = {
          queueId: `subject_${sessionId}`,
          kind: 'subject',
          action: 'save',
          schoolId: targetSchoolId,
          sessionId,
          rombel: session.rombel,
          subjectId: session.subjectId,
          scheduleId: session.scheduleId,
          date: session.date,
          semester: session.semester,
          academicYear: session.academicYear,
          records: session.records,
          sessionStatus: session.status,
          startTime: session.startTime,
          endTime: session.endTime,
          actorUid: user.uid,
          actorName,
          baseUpdatedAt: meta?.baseUpdatedAt,
          queuedAt: new Date().toISOString(),
          status: 'pending_sync',
        };
        setOfflineQueue((prev) => {
          const next = upsertOfflineQueueItem(prev, queueItem);
          saveOfflineAttendanceQueue(targetSchoolId, user.uid, next);
          return next;
        });
        return { savedOffline: true };
      }
      throw err;
    }
  };

  const handleSetSubjectAttendanceLock = async (
    session: SubjectAttendanceSession,
    locked: boolean,
  ) => {
    if (!verifiedAdmin) {
      throw new Error('Hanya Admin Sekolah yang dapat mengunci atau membuka kunci sesi absensi.');
    }
    const targetSchoolId = activeSchoolId || (user?.uid ? SINGLE_SCHOOL_ID : '');
    const actorName = currentMember?.displayName || user?.displayName || user?.email || 'Admin';
    const updatedSession = await setCloudSubjectAttendanceLock(
      targetSchoolId,
      session,
      locked,
      actorName,
    );
    setWorkspace((prev) => ({
      ...prev,
      subjectAttendanceSessions: {
        ...prev.subjectAttendanceSessions,
        [session.id]: updatedSession,
      },
    }));
  };

  const handleDeleteSubjectAttendanceSession = async (session: SubjectAttendanceSession) => {
    if (!verifiedAdmin) {
      throw new Error('Hanya Admin Sekolah yang dapat menghapus sesi absensi mata pelajaran.');
    }
    const targetSchoolId = activeSchoolId || (user?.uid ? SINGLE_SCHOOL_ID : '');
    const actorName = currentMember?.displayName || user?.displayName || user?.email || 'Admin';
    await deleteCloudSubjectAttendanceSession(targetSchoolId, session, actorName);
    setWorkspace((prev) => {
      const nextSessions = { ...prev.subjectAttendanceSessions };
      delete nextSessions[session.id];
      return {
        ...prev,
        subjectAttendanceSessions: nextSessions,
      };
    });
  };

  const handleLoadAuditLogs = async () => {
    const targetSchoolId = activeSchoolId || (user?.uid ? SINGLE_SCHOOL_ID : '');
    if (!user || !isEmailVerified || !targetSchoolId) return;
    const logs = await listCloudAttendanceAuditLogs(targetSchoolId, {
      isAdmin: verifiedAdmin,
      homeroomRombels: getHomeroomRombelsForUser(accessCtx),
    });
    setWorkspace((prev) => ({
      ...prev,
      attendanceAuditLogs: logs,
    }));
  };

  const handleSyncOfflineQueue = useCallback(
    async (forceOverwriteQueueId?: string) => {
      const targetSchoolId = activeSchoolId || (user?.uid ? SINGLE_SCHOOL_ID : '');
      if (!user || !isEmailVerified || !targetSchoolId || offlineSyncInFlightRef.current) return;
      offlineSyncInFlightRef.current = true;
      setIsSyncingOffline(true);
      try {
        const actorName = currentMember?.displayName || user.displayName || user.email || 'Guru';
        const summary = await processOfflineAttendanceQueue({
          schoolId: targetSchoolId,
          actorUid: user.uid,
          actorName,
          accessCtx,
          forceOverwriteQueueId,
        });
        setOfflineQueue(summary.remainingQueue);
        if (
          summary.syncedClassSessions.length > 0 ||
          summary.syncedSubjectSessions.length > 0
        ) {
          setWorkspace((prev) => {
            const nextAttendance = { ...prev.attendanceLogs };
            for (const s of summary.syncedClassSessions) nextAttendance[s.id] = s;
            const nextSubjectSessions = { ...prev.subjectAttendanceSessions };
            for (const s of summary.syncedSubjectSessions) nextSubjectSessions[s.id] = s;
            return {
              ...prev,
              attendanceLogs: nextAttendance,
              subjectAttendanceSessions: nextSubjectSessions,
            };
          });
        }
        if (summary.syncedCount > 0) {
          notifySuccess(
            `${summary.syncedCount} draf absensi offline berhasil disinkronkan ke server.`,
          );
        }
        if (summary.conflictCount > 0) {
          notifyWarning(
            `${summary.conflictCount} draf absensi mengalami konflik versi. Tinjau di halaman Kelas.`,
          );
        }
        if (summary.rejectedCount > 0) {
          notifyError(
            `${summary.rejectedCount} draf absensi ditolak server karena hak akses/jadwal berubah.`,
          );
        }
      } catch (err) {
        notifyError(`Gagal menyinkronkan antrean offline: ${formatCloudErrorMessage(err)}`);
      } finally {
        offlineSyncInFlightRef.current = false;
        setIsSyncingOffline(false);
      }
    },
    [activeSchoolId, user, isEmailVerified, currentMember, accessCtx],
  );

  const handleDiscardOfflineItem = (queueId: string) => {
    const targetSchoolId = activeSchoolId || SINGLE_SCHOOL_ID;
    if (!user?.uid) return;
    setOfflineQueue((prev) => {
      const next = removeOfflineQueueItem(prev, queueId);
      saveOfflineAttendanceQueue(targetSchoolId, user.uid, next);
      return next;
    });
    notifyNotice('Draf absensi offline telah dibuang.');
  };

  useEffect(() => {
    if (
      !isOnline ||
      !cloudSyncedReady ||
      !user ||
      !isEmailVerified ||
      offlineSyncInFlightRef.current
    ) {
      return;
    }
    const hasPending = offlineQueue.some((item) => item.status === 'pending_sync');
    if (hasPending) {
      void handleSyncOfflineQueue();
    }
  }, [isOnline, cloudSyncedReady, user, isEmailVerified, offlineQueue, handleSyncOfflineQueue]);

  const handleResetDemo = () => {
    if (!verifiedAdmin) return;
    const fresh = resetLocalWorkspace();
    setWorkspace(fresh);
    setSelectedRombel('');
    setSelectedSubjectId('');
    setSelectedStudentId(null);
    notifySuccess('Data lokal pada perangkat berhasil diatur ulang.');
  };

  const handleResetAllSchoolData = async () => {
    if (!user || !isEmailVerified || !verifiedAdmin) {
      throw new Error('Reset data cloud memerlukan Admin dengan email terverifikasi.');
    }

    const deleted = await resetSchoolCloudData(SINGLE_SCHOOL_ID);
    const fresh = createDefaultWorkspaceState();
    saveLocalWorkspace(fresh);
    setLocalWorkspaceOwnerUid(user.uid);
    setWorkspace(fresh);
    setSelectedRombel('');
    setSelectedSubjectId('');
    setSelectedStudentId(null);
    return deleted;
  };

  const handleSignOutOnly = async () => {
    if (isAuthenticating) return;
    setIsAuthenticating(true);
    try {
      await signOut(auth);
      const fresh = resetLocalWorkspace();
      setWorkspace(fresh);
      setSelectedRombel('');
      setSelectedSubjectId('');
      setSelectedStudentId(null);
      notifySuccess('Anda berhasil keluar dari akun.');
    } finally {
      setIsAuthenticating(false);
    }
  };

  const handleGoogleSignInForLogin = async (): Promise<string | null> => {
    if (isAuthenticating) return null;
    setIsAuthenticating(true);
    try {
      await signInWithPopup(auth, googleProvider);
      notifySuccess('Berhasil masuk dengan akun Google.');
      return null;
    } catch (err) {
      const msg = mapFirebaseAuthError(err);
      if (msg) console.warn('Login Google tidak selesai:', err);
      return msg || null;
    } finally {
      setIsAuthenticating(false);
    }
  };

  const handleEmailSignIn = async (
    emailInput: string,
    passwordInput: string,
  ): Promise<string | null> => {
    if (isAuthenticating) return null;
    setIsAuthenticating(true);
    try {
      await signInWithEmailAndPassword(auth, emailInput, passwordInput);
      notifySuccess('Berhasil masuk ke akun.');
      return null;
    } catch (err) {
      return mapFirebaseAuthError(err) || null;
    } finally {
      setIsAuthenticating(false);
    }
  };

  const handleEmailSignUp = async (
    displayNameInput: string,
    emailInput: string,
    passwordInput: string,
  ): Promise<string | null> => {
    if (isAuthenticating) return null;
    setIsAuthenticating(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, emailInput, passwordInput);
      if (displayNameInput.trim()) {
        await updateProfile(cred.user, { displayName: displayNameInput.trim() });
      }
      await sendEmailVerification(cred.user);
      setUser(cred.user);
      setEmailVerifiedState(Boolean(cred.user.emailVerified));
      return null;
    } catch (err) {
      return mapFirebaseAuthError(err) || null;
    } finally {
      setIsAuthenticating(false);
    }
  };

  const handlePasswordReset = async (emailInput: string): Promise<string | null> => {
    try {
      await sendPasswordResetEmail(auth, emailInput);
      return null;
    } catch (err) {
      return mapFirebaseAuthError(err) || null;
    }
  };

  const handleResendVerification = async (): Promise<string | null> => {
    if (!auth.currentUser) return 'Sesi akun tidak ditemukan. Silakan masuk kembali.';
    try {
      await sendEmailVerification(auth.currentUser);
      return null;
    } catch (err) {
      return mapFirebaseAuthError(err) || null;
    }
  };

  const handleCheckVerification = async (): Promise<string | null> => {
    if (!auth.currentUser) return 'Sesi akun tidak ditemukan. Silakan masuk kembali.';
    try {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
      const refreshed = auth.currentUser;
      setUser(refreshed);
      setEmailVerifiedState(Boolean(refreshed?.emailVerified));
      if (!refreshed?.emailVerified) {
        return 'Email Anda belum terverifikasi. Klik tautan verifikasi pada kotak masuk email Anda terlebih dahulu.';
      }
      notifySuccess('Email berhasil diverifikasi.');
      return null;
    } catch (err) {
      return mapFirebaseAuthError(err) || null;
    }
  };

  const handleRefreshReferenceCodeAudit = useCallback(async () => {
    const logs = await refCodeServiceRef.current.listAuditLogs();
    setReferenceCodeAuditLogs(logs);
  }, []);

  const handleUpdateReferenceCodeConfig = useCallback(
    async (nextConfig: ReferenceCodeConfig): Promise<ReferenceCodeConfig> => {
      if (isSignedIn && !verifiedAdmin) {
        throw new Error('Akses ditolak: Hanya Admin yang dapat mengubah konfigurasi kode referensi.');
      }
      const saved = await refCodeServiceRef.current.updateConfig(nextConfig, getCurrentRefActor());
      refCodeBundle.persistLocal();
      setReferenceCodeConfig(saved);
      await handleRefreshReferenceCodeAudit();
      return saved;
    },
    [isSignedIn, verifiedAdmin, getCurrentRefActor, refCodeBundle, handleRefreshReferenceCodeAudit],
  );

  const handleResetReferenceSequence = useCallback(
    async (entityType: ReferenceEntityType, scopeKey: string, newLastSequence: number) => {
      if (isSignedIn && !verifiedAdmin) {
        throw new Error('Akses ditolak: Hanya Admin yang dapat mereset sequence kode referensi.');
      }
      await refCodeServiceRef.current.resetSequence(
        entityType,
        scopeKey,
        newLastSequence,
        getCurrentRefActor(),
      );
      refCodeBundle.persistLocal();
      await handleRefreshReferenceCodeAudit();
    },
    [isSignedIn, verifiedAdmin, getCurrentRefActor, refCodeBundle, handleRefreshReferenceCodeAudit],
  );

  const handleRunReferenceCodeMigration = useCallback(
    async (options?: { silent?: boolean }): Promise<ReferenceCodeMigrationStats> => {
      setIsMigratingReferenceCodes(true);
      try {
        const beforeWs = workspaceRef.current;
        const beforeMembers = schoolMembers;
        const actor = getCurrentRefActor();
        const result = await refCodeServiceRef.current.migrateLegacyWorkspace({
          school: beforeWs.school,
          students: beforeWs.students,
          subjects: beforeWs.subjects,
          schoolMembers: beforeMembers,
          teachingAssignments: beforeWs.teachingAssignments || {},
          schedules: beforeWs.schedules || {},
          learningPlans: beforeWs.learningPlans || {},
          attendanceLogs: beforeWs.attendanceLogs || {},
          subjectAttendanceSessions: beforeWs.subjectAttendanceSessions || {},
          notes: beforeWs.notes || {},
          actor,
        });

        refCodeBundle.persistLocal();

        if (result.stats.migratedCount > 0) {
          const targetSchoolId = activeSchoolId || (user?.uid ? SINGLE_SCHOOL_ID : '');
          setWorkspace((prev) => {
            const next: RaporWorkspaceState = {
              ...prev,
              school: result.school,
              students: result.students,
              subjects: result.subjects,
              teachingAssignments: result.teachingAssignments,
              schedules: result.schedules,
              learningPlans: result.learningPlans,
              attendanceLogs: result.attendanceLogs,
              subjectAttendanceSessions: result.subjectAttendanceSessions,
              notes: result.notes,
            };
            persistLocalWorkspaceForSession(next, targetSchoolId, user?.uid, verifiedAdmin);
            return next;
          });
          setSchoolMembers(result.schoolMembers);

          if (user && isEmailVerified && verifiedAdmin && targetSchoolId) {
            try {
              await persistMigratedReferenceCodesToCloud({
                schoolId: targetSchoolId,
                before: {
                  school: beforeWs.school,
                  students: beforeWs.students,
                  subjects: beforeWs.subjects,
                  schoolMembers: beforeMembers,
                  teachingAssignments: beforeWs.teachingAssignments || {},
                  schedules: beforeWs.schedules || {},
                  learningPlans: beforeWs.learningPlans || {},
                  attendanceLogs: beforeWs.attendanceLogs || {},
                  subjectAttendanceSessions: beforeWs.subjectAttendanceSessions || {},
                  notes: beforeWs.notes || {},
                },
                after: {
                  school: result.school,
                  students: result.students,
                  subjects: result.subjects,
                  schoolMembers: result.schoolMembers,
                  teachingAssignments: result.teachingAssignments,
                  schedules: result.schedules,
                  learningPlans: result.learningPlans,
                  attendanceLogs: result.attendanceLogs,
                  subjectAttendanceSessions: result.subjectAttendanceSessions,
                  notes: result.notes,
                },
                actor,
              });
            } catch (err) {
              console.warn('Sebagian migrasi kode referensi ke cloud tertunda:', err);
            }
          }

          if (!options?.silent) {
            notifySuccess(
              `Migrasi selesai: ${result.stats.migratedCount} data lama mendapatkan kode referensi otomatis.`,
            );
          }
        } else if (!options?.silent) {
          notifyNotice('Seluruh data sudah memiliki kode referensi yang valid.');
        }

        await handleRefreshReferenceCodeAudit();
        return result.stats;
      } finally {
        setIsMigratingReferenceCodes(false);
      }
    },
    [
      schoolMembers,
      getCurrentRefActor,
      refCodeBundle,
      activeSchoolId,
      user,
      verifiedAdmin,
      isEmailVerified,
      handleRefreshReferenceCodeAudit,
    ],
  );

  // Automatic silent idempotent migration once per session when data is ready
  useEffect(() => {
    const key = `${activeSchoolId || 'local'}_${cloudSyncedReady ? 'cloud' : 'local'}_${verifiedAdmin ? 'adm' : 'usr'}`;
    if (user && !cloudSyncedReady) return;
    if (user && !verifiedAdmin) return;
    if (autoMigrationKeyRef.current === key) return;
    const ws = workspaceRef.current;
    const hasMissing =
      !ws.school.academicYearCode ||
      ws.students.some((s) => !s.referenceCode) ||
      ws.subjects.some((s) => !s.referenceCode) ||
      schoolMembers.some((m) => !m.referenceCode) ||
      Object.values(ws.teachingAssignments || {}).some((a) => !a.referenceCode) ||
      Object.values(ws.schedules || {}).some((s) => !s.referenceCode);
    if (!hasMissing) {
      autoMigrationKeyRef.current = key;
      return;
    }
    autoMigrationKeyRef.current = key;
    void handleRunReferenceCodeMigration({ silent: true }).catch(() => {});
  }, [activeSchoolId, cloudSyncedReady, verifiedAdmin, user, schoolMembers, handleRunReferenceCodeMigration]);

  const handleRegenerateReferenceCode = useCallback(
    async (params: {
      entityType: ReferenceEntityType;
      entityId: string;
      previousCode?: string;
      customCode?: string;
      reason?: string;
    }): Promise<string> => {
      if (isSignedIn && !verifiedAdmin) {
        throw new Error('Akses ditolak: Hanya Admin yang dapat mengubah/meregenerasi kode referensi.');
      }
      const actor = getCurrentRefActor();
      const ws = workspaceRef.current;
      const targetSchoolId = activeSchoolId || (user?.uid ? SINGLE_SCHOOL_ID : '');
      const entityData: ReferenceCodeEntityInput = {
        entityId: params.entityId,
        academicYear: ws.school.academicYear,
        semester: ws.school.semester,
      };
      if (params.entityType === 'teacher') {
        const m = schoolMembers.find((item) => item.uid === params.entityId);
        entityData.name = m?.displayName || params.entityId;
      } else if (params.entityType === 'subject') {
        const s = ws.subjects.find((item) => item.id === params.entityId);
        entityData.name = s?.name || params.entityId;
        entityData.subjectName = s?.name;
        entityData.subjectCode = s?.code;
      }

      const res = await refCodeServiceRef.current.regenerateCode(
        params.entityType,
        params.entityId,
        params.previousCode,
        entityData,
        actor,
        { customCode: params.customCode, reason: params.reason },
      );
      refCodeBundle.persistLocal();

      // Apply updated code & previousCode alias to the matching entity
      if (params.entityType === 'student') {
        const nextStudents = ws.students.map((st) =>
          st.id === params.entityId
            ? {
                ...st,
                referenceCode: res.code,
                previousReferenceCodes: Array.from(
                  new Set([...(st.previousReferenceCodes || []), ...(res.previousCode ? [res.previousCode] : [])]),
                ),
              }
            : st,
        );
        const updated = nextStudents.find((st) => st.id === params.entityId);
        setWorkspace((prev) => ({ ...prev, students: nextStudents }));
        if (updated && user && isEmailVerified && targetSchoolId) {
          void saveCloudStudent(targetSchoolId, updated).catch(() => {});
        }
      } else if (params.entityType === 'subject') {
        const nextSubjects = ws.subjects.map((sub) =>
          sub.id === params.entityId
            ? {
                ...sub,
                referenceCode: res.code,
                previousReferenceCodes: Array.from(
                  new Set([...(sub.previousReferenceCodes || []), ...(res.previousCode ? [res.previousCode] : [])]),
                ),
              }
            : sub,
        );
        setWorkspace((prev) => ({ ...prev, subjects: nextSubjects }));
        if (user && isEmailVerified && targetSchoolId) {
          void saveCloudSubjects(targetSchoolId, nextSubjects).catch(() => {});
        }
      } else if (params.entityType === 'teacher') {
        const nextMembers = schoolMembers.map((m) =>
          m.uid === params.entityId
            ? {
                ...m,
                referenceCode: res.code,
                previousReferenceCodes: Array.from(
                  new Set([...(m.previousReferenceCodes || []), ...(res.previousCode ? [res.previousCode] : [])]),
                ),
              }
            : m,
        );
        setSchoolMembers(nextMembers);
        if (user && isEmailVerified && targetSchoolId) {
          await persistMigratedReferenceCodesToCloud({
            schoolId: targetSchoolId,
            before: {
              school: ws.school,
              students: ws.students,
              subjects: ws.subjects,
              schoolMembers,
              teachingAssignments: ws.teachingAssignments || {},
              schedules: ws.schedules || {},
              learningPlans: ws.learningPlans || {},
              attendanceLogs: ws.attendanceLogs || {},
              subjectAttendanceSessions: ws.subjectAttendanceSessions || {},
              notes: ws.notes || {},
            },
            after: {
              school: ws.school,
              students: ws.students,
              subjects: ws.subjects,
              schoolMembers: nextMembers,
              teachingAssignments: ws.teachingAssignments || {},
              schedules: ws.schedules || {},
              learningPlans: ws.learningPlans || {},
              attendanceLogs: ws.attendanceLogs || {},
              subjectAttendanceSessions: ws.subjectAttendanceSessions || {},
              notes: ws.notes || {},
            },
            actor,
          }).catch(() => {});
        }
      }

      await handleRefreshReferenceCodeAudit();
      return res.code;
    },
    [
      isSignedIn,
      verifiedAdmin,
      getCurrentRefActor,
      activeSchoolId,
      user,
      schoolMembers,
      refCodeBundle,
      isEmailVerified,
      handleRefreshReferenceCodeAudit,
    ],
  );

  const reserveEntityReferenceCode = useCallback(
    async (
      entityType: ReferenceEntityType,
      input: ReferenceCodeEntityInput,
    ): Promise<{ code: string; expiresAt: string }> => {
      const res = await refCodeServiceRef.current.reserveCode(
        entityType,
        {
          academicYear: workspaceRef.current.school.academicYear,
          semester: workspaceRef.current.school.semester,
          ...input,
        },
        getCurrentRefActor(),
      );
      refCodeBundle.persistLocal();
      return res;
    },
    [getCurrentRefActor, refCodeBundle],
  );

  const handleGoogleAuth = async () => {
    if (user) {
      await handleSignOutOnly();
      return;
    }
    const err = await handleGoogleSignInForLogin();
    if (err) notifyError(err);
  };

  const legacyMigrationPlan = useMemo(
    () =>
      analyzeLegacyWorkspaceMigration({
        workspace,
        schoolMembers,
        selectedSemester,
        actorUid: user?.uid || 'admin',
        actorName: currentMember?.displayName || user?.displayName || user?.email || 'Admin Sekolah',
      }),
    [
      workspace,
      schoolMembers,
      selectedSemester,
      user?.uid,
      user?.displayName,
      user?.email,
      currentMember?.displayName,
    ],
  );

  const handleRunLegacyDataMigration = async (): Promise<LegacyMigrationPlan> => {
    if (isSignedIn && !verifiedAdmin) {
      throw new Error('Akses ditolak: Hanya Admin Sekolah yang dapat menjalankan migrasi data lama.');
    }
    const plan = analyzeLegacyWorkspaceMigration({
      workspace: workspaceRef.current,
      schoolMembers,
      selectedSemester,
      actorUid: user?.uid || 'admin',
      actorName: currentMember?.displayName || user?.displayName || user?.email || 'Admin Sekolah',
    });
    if (!plan.needsMigration) {
      return plan;
    }

    setIsRunningLegacyMigration(true);
    const targetSchoolId = activeSchoolId || SINGLE_SCHOOL_ID;
    const isCloudActive = Boolean(user && isEmailVerified && targetSchoolId);

    try {
      if (isCloudActive) {
        const ops = plan.cloudOps;
        const actorName =
          currentMember?.displayName || user?.displayName || user?.email || 'Admin Sekolah';

        // 1) Save school-wide grading method config first (Admin-only)
        if (ops.configChanged) {
          await saveCloudSchoolSettings(
            targetSchoolId,
            plan.nextState.school,
            plan.nextState.config,
          );
        }

        // 2) Save deduplicated master subjects (1 bidang = 1 mapel)
        if (ops.subjectsChanged) {
          await saveCloudSubjects(targetSchoolId, plan.nextState.subjects);
        }

        // 3) Upsert remapped/merged grades BEFORE deleting old duplicate grade IDs
        if (ops.gradesToUpsert.length > 0) {
          await saveCloudGradesBatch(targetSchoolId, ops.gradesToUpsert);
        }
        for (const oldGradeId of ops.gradeIdsToDelete) {
          try {
            await deleteCloudGrade(targetSchoolId, oldGradeId);
          } catch (err) {
            console.warn('Gagal menghapus dokumen nilai duplikat lama:', oldGradeId, err);
          }
        }

        // 4) Upsert remapped/newly synced TeachingAssignments BEFORE deleting old IDs
        const subjectById = new Map(plan.nextState.subjects.map((s) => [s.id, s]));
        for (const asg of ops.assignmentsToUpsert) {
          await saveCloudTeachingAssignment(targetSchoolId, asg, {
            isAdmin: true,
            actorName,
            subjectName: subjectById.get(asg.subjectId)?.name || asg.subjectId,
            previousAssignment: workspaceRef.current.teachingAssignments?.[asg.id] || null,
            action: workspaceRef.current.teachingAssignments?.[asg.id] ? 'updated' : 'created',
          });
        }
        for (const oldAsgId of ops.assignmentIdsToDelete) {
          try {
            await deleteCloudTeachingAssignment(targetSchoolId, oldAsgId);
          } catch (err) {
            console.warn('Gagal menghapus penugasan lama hasil remap:', oldAsgId, err);
          }
        }

        // 5) Upsert cleaned/remapped LearningPlans BEFORE deleting old IDs
        for (const lp of ops.plansToUpsert) {
          const parentAsg = plan.nextState.teachingAssignments[lp.assignmentId];
          if (parentAsg) {
            await saveCloudLearningPlan(targetSchoolId, lp, parentAsg, {
              isAdmin: true,
              currentUserUid: user?.uid || 'admin',
            });
          }
        }
        for (const oldPlanId of ops.planIdsToDelete) {
          try {
            await deleteCloudLearningPlan(targetSchoolId, oldPlanId);
          } catch (err) {
            console.warn('Gagal menghapus perangkat pembelajaran lama hasil remap:', oldPlanId, err);
          }
        }

        // 6) Upsert remapped schedules
        for (const sch of ops.schedulesToUpsert) {
          await saveCloudSchedule(targetSchoolId, sch);
        }

        // 7) Upsert remapped subject attendance sessions BEFORE deleting old IDs
        for (const sess of ops.sessionsToUpsert) {
          await saveCloudSubjectAttendanceSession(targetSchoolId, sess, {
            isAdmin: true,
            actorName,
            actorRole: 'admin',
            forceOverwrite: true,
          });
        }
        for (const oldSessId of ops.sessionIdsToDelete) {
          const oldSess = workspaceRef.current.subjectAttendanceSessions?.[oldSessId];
          if (oldSess) {
            try {
              await deleteCloudSubjectAttendanceSession(targetSchoolId, oldSess, actorName);
            } catch (err) {
              console.warn('Gagal menghapus absensi mapel lama hasil remap:', oldSessId, err);
            }
          }
        }

        // 8) Upsert remapped timetables & rapor notes
        for (const tt of ops.timetablesToUpsert) {
          await saveCloudTimetable(targetSchoolId, tt, { isAdmin: true });
        }
        for (const note of ops.notesToUpsert) {
          await saveCloudRaporNote(targetSchoolId, note, note.semester);
        }

        // 9) Update synchronized SchoolMemberRecord assignments
        for (const m of ops.membersToUpdate) {
          const isTargetAdmin =
            adminUsers.some((a) => a.uid === m.uid) || isBootstrappedAdminEmail(m.email);
          await updateSchoolMemberAssignment(
            targetSchoolId,
            m.uid,
            m.assignedSubjectIds,
            m.assignedRombels,
            isTargetAdmin ? 'admin' : 'teacher',
            m.homeroomRombels,
          );
        }
        if (ops.membersToUpdate.length > 0) {
          try {
            const refreshedMembers = await listSchoolMembers(targetSchoolId);
            setSchoolMembers(refreshedMembers);
          } catch {
            setSchoolMembers(plan.nextMembers);
          }
        }
      } else {
        setSchoolMembers(plan.nextMembers);
      }

      persistLocalWorkspaceForSession(plan.nextState, targetSchoolId, user?.uid, verifiedAdmin);
      setWorkspace(plan.nextState);
      return plan;
    } finally {
      setIsRunningLegacyMigration(false);
    }
  };

  const value: WorkspaceContextValue = {
    workspace,
    schoolRombels,
    selectedRombel,
    selectedSubjectId,
    selectedSemester,
    selectedStudentId,
    setSelectedRombel,
    setSelectedSubjectId,
    setSelectedSemester,
    setSelectedStudentId,
    user,
    authReady,
    isAuthenticating,
    isEmailVerified,
    verifiedAdmin,
    isSignedIn,
    authGateState,
    activeSchoolId,
    currentMember,
    cloudSyncedReady,
    isSyncingCloud,
    adminUsers,
    schoolMembers,
    isRefreshingMembers,
    offlineQueue,
    isOnline,
    isSyncingOffline,
    accessCtx,
    userAccessProfile,
    visibleSubjects,
    visibleGrades,
    handleRefreshMembers,
    handleManualCloudSync,
    handleUpdateTeacherAssignment,
    handleSyncGtkTeacherToWorkspace,
    handleMergeManagedTeacherMember,
    handleRemoveMember,
    handleAddAdminUser,
    handleRemoveAdminUser,
    handleChangeRombel,
    handleSaveSubjects,
    handleSaveTeachingAssignment,
    handleUpdateTeachingAssignmentStatus,
    handleSaveLearningPlan,
    handleUpdateGrade,
    handleSaveGradesBatch,
    handleUpdateNote,
    handleAddStudent,
    handleDeleteStudent,
    handleUpdateStudent,
    handleBatchUpdateStudents,
    handleImportStudentsBatch,
    handleImportCsvRows,
    handleImportXlsxStudents,
    handleSaveSettings,
    handleSaveSchoolProfilePatch,
    handleSaveSchoolClasses,
    handleSaveClassSettingsOverride,
    handleSaveAttendanceSession,
    handleDeleteAttendanceSession,
    handleSaveSchedule,
    handleDeleteSchedule,
    handleSaveTimetable,
    handleSyncTimetableToTeachingSchedules,
    handleSubmitScheduleChangeRequest,
    handleUpdateScheduleChangeRequestStatus,
    handleSendScheduleNotification,
    handleMarkScheduleNotificationRead,
    handleSaveSubjectAttendanceSession,
    handleSetSubjectAttendanceLock,
    handleDeleteSubjectAttendanceSession,
    handleLoadAuditLogs,
    handleSyncOfflineQueue,
    handleDiscardOfflineItem,
    handleResetDemo,
    handleResetAllSchoolData,
    legacyMigrationPlan,
    isRunningLegacyMigration,
    handleRunLegacyDataMigration,
    referenceCodeConfig,
    referenceCodeAuditLogs,
    isMigratingReferenceCodes,
    handleRefreshReferenceCodeAudit,
    handleUpdateReferenceCodeConfig,
    handleResetReferenceSequence,
    handleRunReferenceCodeMigration,
    handleRegenerateReferenceCode,
    reserveEntityReferenceCode,
    handleSignOutOnly,
    handleGoogleSignInForLogin,
    handleEmailSignIn,
    handleEmailSignUp,
    handlePasswordReset,
    handleResendVerification,
    handleCheckVerification,
    handleGoogleAuth,
  };

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
};

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspace harus digunakan di dalam WorkspaceProvider.');
  }
  return ctx;
}
