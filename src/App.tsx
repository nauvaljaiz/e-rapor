import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { LogOut, Menu, X } from 'lucide-react';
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
import { auth, googleProvider, testConnection } from './firebase';
import { AdminGradesPanel } from './components/AdminGradesPanel';
import { AnalyticsView } from './components/AnalyticsView';
import { ClassesView } from './components/ClassesView';
import { DapodikHub } from './components/DapodikHub';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GradebookSheet } from './components/GradebookSheet';
import { LoginLoadingScreen, LoginPage } from './components/LoginPage';
import { EASE_SMOOTH, pageVariants, TAB_INDICATOR_SPRING } from './components/MotionPrimitives';
import { NotificationViewport } from './components/NotificationViewport';
import { RaporPreviewView } from './components/RaporPreviewView';
import { SettingsView } from './components/SettingsView';
import { StudentsView } from './components/StudentsView';
import { SubjectSetupPage } from './components/SubjectSetupPage';
import { TeacherAssistantChat } from './components/TeacherAssistantChat';
import { TeacherManagementView } from './components/TeacherManagementView';
import { notifyError, notifyNotice, notifySuccess, notifyWarning } from './utils/notifications';
import type { AssistantContext, AssistantTabId } from './utils/assistantKnowledge';
import {
  mapFirebaseAuthError,
  resolveAuthGateState,
  resolveAuthRedirectPath,
} from './utils/authHelpers';
import {
  addCloudAdmin,
  checkIsAdminUser,
  createDefaultWorkspaceState,
  deleteCloudAttendanceSession,
  deleteCloudSchedule,
  deleteCloudStudent,
  deleteCloudSubjectAttendanceSession,
  ensureCloudSchoolDoc,
  ensureCurrentTeacherMember,
  ensureSingleSchoolMigratedForAdmin,
  formatCloudErrorMessage,
  getLocalWorkspaceOwnerUid,
  isBootstrappedAdminEmail,
  listCloudAdmins,
  listCloudAttendanceAuditLogs,
  listSchoolMembers,
  loadCloudOverrides,
  loadLocalWorkspace,
  mergeClassSettingsOverrides,
  removeCloudAdmin,
  removeSchoolMemberAndLink,
  resetSchoolCloudData,
  resetLocalWorkspace,
  saveCloudAttendanceSession,
  saveCloudClassSettingsOverride,
  saveCloudGrade,
  saveCloudGradesBatch,
  saveCloudRaporNote,
  saveCloudSchedule,
  saveCloudSchoolSettings,
  saveCloudStudent,
  saveCloudSubjectAttendanceSession,
  saveCloudSubjects,
  saveLocalWorkspace,
  setCloudSubjectAttendanceLock,
  setLocalWorkspaceOwnerUid,
  SINGLE_SCHOOL_ID,
  subscribeCloudStudents,
  subscribeCloudSubjects,
  subscribeTeacherMember,
  syncCloudStudentsRoster,
  updateSchoolMemberAssignment,
  type RaporWorkspaceState,
} from './services/raporStorage';
import { processOfflineAttendanceQueue } from './services/attendanceSyncService';
import type {
  AdminUserRecord,
  ClassAttendanceSession,
  ClassProfile,
  GradingConfig,
  OfflineAttendanceQueueItem,
  RombelId,
  SchoolMemberRecord,
  SchoolProfile,
  Semester,
  Student,
  StudentRaporNote,
  StudentSubjectGrade,
  SubjectAttendanceSession,
  SubjectInfo,
  TeachingSchedule,
} from './types/rapor';
import { buildAttendanceSessionId } from './utils/attendance';
import {
  canAccessClassesPage,
  canEditClassAttendance,
  canEditSubjectAttendanceSession,
  getHomeroomRombelsForUser,
  resolveAttendanceAuditActorRole,
  type AttendanceAccessContext,
} from './utils/attendanceAccess';
import {
  isLikelyNetworkOfflineError,
  loadOfflineAttendanceQueue,
  removeOfflineQueueItem,
  saveOfflineAttendanceQueue,
  upsertOfflineQueueItem,
} from './utils/attendanceSync';
import {
  buildSubjectAttendanceSessionId,
  findScheduleTimeConflict,
} from './utils/subjectAttendance';
import {
  canEditSubjectGrade,
  canManageSubject,
  createEmptyGrade,
  DEFAULT_GRADING_CONFIG,
  filterGradesForTeacher,
  filterSubjectsForTeacher,
  formatRombelRangeLabel,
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
} from './utils/grading';

type ActiveTab =
  | 'gradebook'
  | 'analytics'
  | 'subjects'
  | 'rapor'
  | 'students'
  | 'classes'
  | 'dapodik'
  | 'settings'
  | 'teachers'
  | 'admin';

function isAdminOnlyTab(tab: ActiveTab): boolean {
  return (
    tab === 'students' ||
    tab === 'dapodik' ||
    tab === 'settings' ||
    tab === 'teachers' ||
    tab === 'admin'
  );
}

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

function AppShell() {
  const [workspace, setWorkspace] = useState<RaporWorkspaceState>(() => loadLocalWorkspace());
  const workspaceRef = useRef<RaporWorkspaceState>(workspace);
  workspaceRef.current = workspace;
  const schoolRombels = getEffectiveSchoolRombels(workspace.students, workspace.school);
  const [activeTab, setActiveTab] = useState<ActiveTab>('gradebook');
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
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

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

  const isEmailVerified = Boolean(user && (emailVerifiedState || user.emailVerified));
  const verifiedAdmin = Boolean(isAdmin && isEmailVerified);
  const isSignedIn = isEmailVerified;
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
  const canOpenClasses = canAccessClassesPage(accessCtx);

  const visibleSubjects = isSignedIn
    ? filterSubjectsForTeacher(workspace.subjects, verifiedAdmin, currentMember, schoolRombels, user?.uid)
    : workspace.subjects;
  const visibleGrades = isSignedIn
    ? filterGradesForTeacher(workspace.grades, verifiedAdmin, currentMember, workspace.subjects, user?.uid)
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
      if (!currentUser) {
        setActiveTab((prev) =>
          isAdminOnlyTab(prev) || prev === 'classes' ? 'gradebook' : prev,
        );
      }
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    const syncAuthRoute = () => {
      const targetPath = resolveAuthRedirectPath(authGateState, window.location.pathname);
      if (targetPath) {
        window.history.replaceState(null, '', targetPath);
      }
    };
    syncAuthRoute();
    window.addEventListener('popstate', syncAuthRoute);
    return () => window.removeEventListener('popstate', syncAuthRoute);
  }, [authGateState]);

  useEffect(() => {
    if (!isMobileMenuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMobileMenuOpen]);

  useEffect(() => {
    if (!verifiedAdmin && isAdminOnlyTab(activeTab)) {
      setActiveTab('gradebook');
      setIsMobileMenuOpen(false);
      return;
    }
    if (!verifiedAdmin && cloudSyncedReady && activeTab === 'classes' && !canOpenClasses) {
      setActiveTab('gradebook');
      setIsMobileMenuOpen(false);
    }
  }, [verifiedAdmin, cloudSyncedReady, activeTab, canOpenClasses]);

  const loadSingleSchoolWorkspace = async (
    currentUser: User,
    adminFlag: boolean,
    cancelledCheck?: () => boolean,
  ) => {
    const localOwnerUid = getLocalWorkspaceOwnerUid();
    const isSameBrowserOwner = !localOwnerUid || localOwnerUid === currentUser.uid;
    const baseSchool = isSameBrowserOwner ? workspace.school : createDefaultWorkspaceState().school;
    const baseConfig = isSameBrowserOwner ? workspace.config : DEFAULT_GRADING_CONFIG;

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

    const activeSubjects = overrides.subjects.length > 0
      ? overrides.subjects
      : adminFlag && isSameBrowserOwner
        ? workspace.subjects
        : [];
    const mergedStudents = overrides.students.length > 0
      ? overrides.students
      : adminFlag && isSameBrowserOwner
        ? workspace.students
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
        const [adminsList, membersList] = await Promise.all([
          listCloudAdmins(),
          listSchoolMembers(SINGLE_SCHOOL_ID),
        ]);
        if (!cancelledCheck?.()) {
          setAdminUsers(adminsList);
          setSchoolMembers(membersList);
        }
      } catch (adminLoadErr) {
        console.warn('Gagal memuat daftar guru/admin:', adminLoadErr);
      }
      if (
        overrides.subjects.length === 0 &&
        !isTeacherSetupComplete(currentUser.uid)
      ) {
        markTeacherSetupComplete(currentUser.uid);
        setActiveTab('subjects');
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
    // Run when authenticated & verified user changes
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
    if (!authReady || !user || !isEmailVerified || !activeSchoolId || !cloudSyncedReady || verifiedAdmin) {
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
            school: workspace.school,
            schedules: [],
          });
          void loadCloudOverrides(activeSchoolId, {
            assignedSubjectIds: updatedMember.assignedSubjectIds,
            homeroomRombels: nextHomerooms,
            authorUid: user.uid,
            isAdmin: false,
          }).then((overrides) => {
            setWorkspace((prev) => ({
              ...prev,
              grades: overrides.grades,
              notes: overrides.notes,
              attendanceLogs: overrides.attendanceLogs,
              schedules: overrides.schedules,
              subjectAttendanceSessions: overrides.subjectAttendanceSessions,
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
          }).catch(() => {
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
  }, [isSignedIn, verifiedAdmin, visibleSubjects, workspace.students, workspace.school, schoolRombels, selectedRombel, selectedSubjectId]);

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
  ) => {
    if (!user || !user.emailVerified || !verifiedAdmin) return;
    const targetMember = schoolMembers.find((m) => m.uid === memberUid);
    const isTargetActualAdmin =
      adminUsers.some((a) => a.uid === memberUid) ||
      isBootstrappedAdminEmail(targetMember?.email);

    const cleanHomerooms = Array.isArray(homeroomRombels)
      ? Array.from(new Set(homeroomRombels))
      : undefined;

    await updateSchoolMemberAssignment(
      SINGLE_SCHOOL_ID,
      memberUid,
      assignedSubjectIds,
      assignedRombels,
      isTargetActualAdmin ? 'admin' : 'teacher',
      cleanHomerooms,
    );

    if (cleanHomerooms !== undefined) {
      const nextProfiles: Record<RombelId, ClassProfile> = {
        ...(workspace.school.classProfiles || {}),
      };
      const displacedUids = new Set<string>();
      const targetDisplayName =
        targetMember?.displayName || targetMember?.email || '';

      // Clear memberUid from rombels no longer assigned to them
      for (const [rombel, profile] of Object.entries(nextProfiles)) {
        if (profile.homeroomTeacherUid === memberUid && !cleanHomerooms.includes(rombel)) {
          nextProfiles[rombel] = {
            ...profile,
            homeroomTeacherUid: undefined,
          };
        }
      }

      // Bind memberUid to newly assigned rombels and track displaced teachers
      for (const rombel of cleanHomerooms) {
        const existing =
          nextProfiles[rombel] ||
          normalizeClassProfile(rombel, undefined, workspace.school.homeroomTeachers?.[rombel]);
        if (existing.homeroomTeacherUid && existing.homeroomTeacherUid !== memberUid) {
          displacedUids.add(existing.homeroomTeacherUid);
        }
        nextProfiles[rombel] = {
          ...existing,
          homeroomTeacherUid: memberUid,
          homeroomTeacher: existing.homeroomTeacher.trim() || targetDisplayName,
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
        ...workspace.school,
        classProfiles: nextProfiles,
      });
      await saveCloudSchoolSettings(SINGLE_SCHOOL_ID, syncedSchool, workspace.config);
      setWorkspace((prev) => {
        const next = { ...prev, school: syncedSchool };
        persistLocalWorkspaceForSession(next, SINGLE_SCHOOL_ID, user.uid, verifiedAdmin);
        return next;
      });
    }

    const membersList = await listSchoolMembers(SINGLE_SCHOOL_ID);
    setSchoolMembers(membersList);
  };

  const handleRemoveMember = async (memberUid: string) => {
    if (!user || !user.emailVerified || !isAdmin) return;
    await removeSchoolMemberAndLink(SINGLE_SCHOOL_ID, memberUid);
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

  const handleChangeRombel = (rombel: RombelId) => {
    const validSubjects = getSubjectsForRombel(rombel, visibleSubjects);
    if (!verifiedAdmin && activeTab === 'gradebook' && visibleSubjects.length > 0 && validSubjects.length === 0) {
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
    const targetSchoolId = activeSchoolId || (user?.uid ? SINGLE_SCHOOL_ID : '');
    const previousIds = new Set(workspace.subjects.map((s) => s.id));
    const isFullListEditor = verifiedAdmin || !isSignedIn;

    const authorizedEditedSubjects = isFullListEditor
      ? nextEditedSubjects
      : nextEditedSubjects.filter(
          (s) =>
            Boolean(user?.uid) &&
            (canManageSubject(s, false, currentMember, user?.uid) ||
              (!s.authorId && !previousIds.has(s.id))),
        );

    const stampedEdited = authorizedEditedSubjects.map((s) => {
      const resolvedAuthorId =
        s.authorId ||
        (user?.uid && (verifiedAdmin || !previousIds.has(s.id)) ? user.uid : undefined);
      return {
        ...s,
        ...(resolvedAuthorId ? { authorId: resolvedAuthorId } : {}),
      };
    });

    const editedIdSet = new Set(stampedEdited.map((s) => s.id));
    const mergedAllSubjects = isFullListEditor
      ? stampedEdited
      : [
          ...workspace.subjects.filter(
            (s) => !canManageSubject(s, false, currentMember, user?.uid) && !editedIdSet.has(s.id),
          ),
          ...stampedEdited,
        ];

    if (user && isEmailVerified && targetSchoolId) {
      try {
        let activeMember = currentMember;
        if (!verifiedAdmin && !activeMember) {
          activeMember = await ensureCurrentTeacherMember(
            targetSchoolId,
            user.uid,
            user.email,
            user.displayName,
            false,
          );
          setCurrentMember(activeMember);
        }
        await saveCloudSubjects(
          targetSchoolId,
          stampedEdited,
          verifiedAdmin ? undefined : user.uid,
          verifiedAdmin ? undefined : activeMember?.assignedSubjectIds,
        );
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
        subjects: mergedAllSubjects,
      };
      persistLocalWorkspaceForSession(next, targetSchoolId, user?.uid, verifiedAdmin);
      return next;
    });

    const nextVisible = isSignedIn
      ? filterSubjectsForTeacher(
          mergedAllSubjects,
          verifiedAdmin,
          currentMember,
          schoolRombels,
          user?.uid,
        )
      : mergedAllSubjects;

    const assigned = verifiedAdmin
      ? getEffectiveAdminRombels(workspace.students, nextVisible, workspace.school)
      : getAssignedRombels(nextVisible, schoolRombels);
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
      const validForCurrent = getSubjectsForRombel(nextRombel, nextVisible);
      if (validForCurrent.length > 0 && !validForCurrent.some((s) => s.id === selectedSubjectId)) {
        setSelectedSubjectId(validForCurrent[0].id);
      }
    }
  };

  const handleUpdateGrade = (updated: StudentSubjectGrade) => {
    if (
      !canEditSubjectGrade(
        updated.subjectId,
        updated.rombel,
        workspace.subjects,
        verifiedAdmin,
        isSignedIn ? currentMember : null,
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
    let effectiveMember: SchoolMemberRecord | null = isSignedIn ? currentMember : null;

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
    setWorkspace((prev) => {
      const next: RaporWorkspaceState = {
        ...prev,
        notes: {
          ...prev.notes,
          [note.id]: note,
        },
      };
      persistLocalWorkspaceForSession(next, targetSchoolId, user?.uid, verifiedAdmin);
      return next;
    });
    if (user && isEmailVerified && targetSchoolId) {
      void saveCloudRaporNote(targetSchoolId, note, selectedSemester).catch((err) => {
        notifyWarning(
          `Catatan tersimpan di lokal; sinkronisasi cloud tertunda (${formatCloudErrorMessage(err)}).`,
        );
      });
    }
  };

  const handleAddStudent = (
    student: Student,
    initialAttendance?: { sakit: number; ijin: number; alfa: number },
  ) => {
    if (!verifiedAdmin) return;
    const targetSchoolId = activeSchoolId || (user?.uid ? SINGLE_SCHOOL_ID : '');
    const prevRombels = getEffectiveSchoolRombels(workspace.students, workspace.school);
    const nextStudents = sortStudentsAlphabetically([...workspace.students, student]);
    const nextRombels = getEffectiveSchoolRombels(nextStudents, workspace.school);
    const nextSubjects = syncSubjectsToAvailableRombels(
      workspace.subjects,
      nextRombels,
      prevRombels,
    );

    const nextGrades = { ...workspace.grades };
    if (initialAttendance && selectedSubjectId) {
      const empty = createEmptyGrade(
        student.id,
        student.rombel,
        selectedSubjectId,
        selectedSemester,
      );
      nextGrades[empty.id] = {
        ...empty,
        attendance: initialAttendance,
      };
    }

    const nextState: RaporWorkspaceState = {
      ...workspace,
      students: nextStudents,
      subjects: nextSubjects,
      grades: nextGrades,
    };
    persistLocalWorkspaceForSession(nextState, targetSchoolId, user?.uid, verifiedAdmin);
    setWorkspace(nextState);

    setSelectedRombel(student.rombel);
    const validForStudent = getSubjectsForRombel(student.rombel, nextSubjects);
    if (validForStudent.length > 0 && !validForStudent.some((s) => s.id === selectedSubjectId)) {
      setSelectedSubjectId(validForStudent[0].id);
    }

    if (user && isEmailVerified && targetSchoolId) {
      void saveCloudStudent(targetSchoolId, student).catch(() => {
        notifyWarning('Perubahan siswa tersimpan di lokal; sinkronisasi cloud tertunda.');
      });
      if (nextSubjects.length > 0) {
        void saveCloudSubjects(targetSchoolId, nextSubjects).catch(() => {
          notifyWarning('Perubahan mapel tersimpan di lokal; sinkronisasi cloud tertunda.');
        });
      }
    }
  };

  const handleDeleteStudent = (studentId: string) => {
    if (!verifiedAdmin) return;
    const targetSchoolId = activeSchoolId || (user?.uid ? SINGLE_SCHOOL_ID : '');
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
    const prevRombels = getEffectiveSchoolRombels(current.students, current.school);
    const nextStudents = sortStudentsAlphabetically(
      current.students.map((s) => (s.id === updated.id ? updated : s)),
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

    if (selectedRombel !== updated.rombel) {
      setSelectedRombel(updated.rombel);
    }

    if (user && isEmailVerified && targetSchoolId) {
      void saveCloudStudent(targetSchoolId, updated).catch(() => {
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
      let existing = nextStudents.find(
        (s) => s.rombel === rombel && s.nis === row.nis,
      );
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
    let nextStudents: Student[];
    if (mode === 'replace') {
      nextStudents = importedStudents;
    } else {
      const merged = [...workspace.students];
      for (const imp of importedStudents) {
        const idx = merged.findIndex(
          (s) => s.id === imp.id || (s.rombel === imp.rombel && s.nis === imp.nis),
        );
        if (idx >= 0) {
          merged[idx] = imp;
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

  const handleSaveSettings = async (
    nextSchool: SchoolProfile,
    nextConfig: GradingConfig,
  ) => {
    if (!verifiedAdmin) {
      throw new Error('Hanya Admin Sekolah yang dapat mengubah pengaturan sekolah.');
    }
    const targetSchoolId = activeSchoolId || (user?.uid ? SINGLE_SCHOOL_ID : '');
    if (user && isEmailVerified && targetSchoolId) {
      await saveCloudSchoolSettings(targetSchoolId, nextSchool, nextConfig);
    }
    setWorkspace((prev) => {
      const next = { ...prev, school: nextSchool, config: nextConfig };
      persistLocalWorkspaceForSession(next, targetSchoolId, user?.uid, verifiedAdmin);
      return next;
    });
  };

  const handleSaveSchoolClasses = async (nextSchool: SchoolProfile) => {
    if (!verifiedAdmin) {
      throw new Error('Hanya Admin Sekolah yang dapat menyimpan struktur kelas.');
    }
    const prevProfiles = workspace.school.classProfiles || {};
    const syncedSchool = syncHomeroomTeachersAndClassProfiles(nextSchool);
    const nextProfiles = syncedSchool.classProfiles || {};

    await handleSaveSettings(syncedSchool, workspace.config);

    // Sync homeroomTeacherUid bindings -> members/{uid}.homeroomRombels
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
        // ignore refresh failure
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
    setWorkspace((prev) => {
      const mergedSchool = mergeClassSettingsOverrides(prev.school, {
        [rombel]: patch,
      });
      return {
        ...prev,
        school: mergedSchool,
      };
    });
  };

  const handleSaveAttendanceSession = async (
    session: ClassAttendanceSession,
    meta?: { baseUpdatedAt?: string },
  ): Promise<{ savedOffline?: boolean } | void> => {
    if (!canEditClassAttendance(accessCtx, session.rombel)) {
      throw new Error('Anda tidak memiliki izin mengubah absensi kelas ini.');
    }
    const targetSchoolId = activeSchoolId || (user?.uid ? SINGLE_SCHOOL_ID : '');
    const actorName =
      currentMember?.displayName || user?.displayName || user?.email || 'Guru';
    const sessionWithYear: ClassAttendanceSession = {
      ...session,
      id: session.id || buildAttendanceSessionId(session.semester, session.rombel, session.date),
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
    const actorName =
      currentMember?.displayName || user?.displayName || user?.email || 'Guru';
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

  const handleSaveSchedule = async (
    schedule: Omit<TeachingSchedule, 'id'> & { id?: string },
  ) => {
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
    const saved = await saveCloudSchedule(targetSchoolId, schedule);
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
      throw new Error(editCheck.reason || 'Anda tidak memiliki izin mengisi sesi absensi mapel ini.');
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
    const actorName =
      currentMember?.displayName || user?.displayName || user?.email || 'Guru';

    try {
      const saved = await saveCloudSubjectAttendanceSession(
        targetSchoolId,
        {
          ...session,
          id: sessionId,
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
    const actorName =
      currentMember?.displayName || user?.displayName || user?.email || 'Admin';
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
    const actorName =
      currentMember?.displayName || user?.displayName || user?.email || 'Admin';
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
        const actorName =
          currentMember?.displayName || user.displayName || user.email || 'Guru';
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

  const handleGoogleAuth = async () => {
    if (user) {
      await handleSignOutOnly();
      return;
    }
    const err = await handleGoogleSignInForLogin();
    if (err) notifyError(err);
  };

  const navTabs: Array<{ id: ActiveTab; label: string }> = [
    { id: 'gradebook', label: 'Input Nilai' },
    { id: 'analytics', label: 'Analisis Nilai' },
    { id: 'subjects', label: 'Atur Mapel' },
    { id: 'rapor', label: 'Rapor PDF' },
    ...(verifiedAdmin || canOpenClasses
      ? [{ id: 'classes' as const, label: 'Kelas' }]
      : []),
    ...(verifiedAdmin
      ? [
          { id: 'students' as const, label: 'Siswa' },
          { id: 'dapodik' as const, label: 'Data Pokok' },
          { id: 'settings' as const, label: 'Pengaturan' },
          { id: 'teachers' as const, label: 'Kelola Guru' },
          { id: 'admin' as const, label: 'Panel Admin' },
        ]
      : []),
  ];

  const authButtonLabel =
    isAuthenticating && !user
      ? 'Menghubungkan...'
      : user
        ? `Keluar (${user.displayName?.split(' ')[0] || 'Guru'})`
        : 'Masuk Akun Guru';

  const userInitials = (() => {
    const raw = (currentMember?.displayName || user?.displayName || user?.email || 'GR').trim();
    const parts = raw.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return raw.slice(0, 2).toUpperCase();
  })();

  const assistantContext: AssistantContext = {
    screen:
      authGateState === 'login'
        ? 'login'
        : authGateState === 'verify-email'
          ? 'verify-email'
          : 'workspace',
    activeTab: authGateState === 'authenticated' ? activeTab : undefined,
    role: authGateState !== 'authenticated' ? 'guest' : verifiedAdmin ? 'admin' : 'teacher',
    userName: currentMember?.displayName || user?.displayName || undefined,
    schoolName: workspace.school.schoolName,
    selectedRombel: selectedRombel || undefined,
    selectedSubjectName:
      visibleSubjects.find((s) => s.id === selectedSubjectId)?.name || undefined,
    selectedSemester,
    studentCount: workspace.students.length,
    subjectCount: visibleSubjects.length,
    userId: authGateState === 'authenticated' ? user?.uid : undefined,
  };

  const navigateTab = (targetTab: ActiveTab) => {
    if (isAdminOnlyTab(targetTab) && !verifiedAdmin) {
      return;
    }
    if (targetTab === 'classes' && !verifiedAdmin && !canOpenClasses) {
      return;
    }
    setActiveTab(targetTab);
    setIsMobileMenuOpen(false);
  };

  const handleAssistantNavigateTab = (targetTab: AssistantTabId) => {
    navigateTab(targetTab);
  };

  const authViewKey =
    authGateState === 'loading'
      ? 'gate-loading'
      : authGateState === 'authenticated'
        ? 'gate-authenticated'
        : 'gate-login';

  return (
    <AnimatePresence mode="wait" initial={false}>
      {authGateState === 'loading' ? (
        <motion.div
          key={authViewKey}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: EASE_SMOOTH }}
        >
          <LoginLoadingScreen />
        </motion.div>
      ) : authGateState === 'login' || authGateState === 'verify-email' ? (
        <motion.div
          key={authViewKey}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2, ease: EASE_SMOOTH }}
        >
          <LoginPage
            modeGate={authGateState}
            pendingEmail={user?.email}
            isAuthenticating={isAuthenticating}
            onEmailSignIn={handleEmailSignIn}
            onEmailSignUp={handleEmailSignUp}
            onPasswordReset={handlePasswordReset}
            onGoogleSignIn={handleGoogleSignInForLogin}
            onResendVerification={handleResendVerification}
            onCheckVerification={handleCheckVerification}
            onSignOutPending={handleSignOutOnly}
          />
          <TeacherAssistantChat context={assistantContext} />
        </motion.div>
      ) : (
        <motion.div
          key={authViewKey}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: EASE_SMOOTH }}
          className="min-h-screen bg-slate-50 text-slate-900 flex flex-col"
        >
      {/* Desktop 3-Zone Top Bar (lg+) with Hamburger Menu for Tablet & Mobile (<lg) */}
      <header className="no-print sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-slate-200/80">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4 xl:gap-8">
          {/* Zone 1: Minimal crest + brand wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('gradebook');
              setIsMobileMenuOpen(false);
            }}
            className="group inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700"
          >
            <span className="w-7 h-7 rounded-lg bg-sky-900 text-white inline-flex items-center justify-center shrink-0">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
                className="w-3.5 h-3.5"
              >
                <path
                  d="M4.5 6.25C4.5 5.28 5.28 4.5 6.25 4.5H11V19.5H6.25C5.28 19.5 4.5 18.72 4.5 17.75V6.25Z"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinejoin="round"
                />
                <path
                  d="M19.5 6.25C19.5 5.28 18.72 4.5 17.75 4.5H13V19.5H17.75C18.72 19.5 19.5 18.72 19.5 17.75V6.25Z"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinejoin="round"
                />
                <path
                  d="M15.25 9.25H17.25M15.25 12.75H17.25"
                  stroke="#7dd3fc"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                />
              </svg>
            </span>
            <span className="font-display text-[15px] font-bold tracking-tight text-slate-900">
              e-Rapor SD
            </span>
          </a>

          {/* Zone 2: Crisp underline navigation tabs (desktop lg+) */}
          <nav
            aria-label="Navigasi Utama"
            className="hidden lg:flex items-center h-full gap-1 xl:gap-2 overflow-x-auto no-scrollbar max-w-full"
          >
            {navTabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => navigateTab(tab.id)}
                  className={`relative h-full px-2.5 xl:px-3.5 inline-flex items-center text-[13px] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-700 ${
                    isActive
                      ? 'text-sky-900 font-semibold'
                      : 'text-slate-500 hover:text-slate-900 font-medium'
                  }`}
                >
                  <span>{tab.label}</span>
                  {isActive && (
                    <motion.span
                      layoutId="desktop-nav-indicator"
                      transition={TAB_INDICATOR_SPRING}
                      className="absolute inset-x-1 bottom-0 h-[2px] bg-sky-800 rounded-full"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Minimal account trigger (desktop lg+) */}
          <div className="hidden lg:flex items-center shrink-0">
            <button
              type="button"
              onClick={handleGoogleAuth}
              disabled={isAuthenticating}
              className={`inline-flex items-center gap-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 disabled:opacity-60 ${
                user
                  ? 'pl-1.5 pr-2.5 py-1.5 text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  : 'px-3.5 py-2 text-white bg-sky-800 hover:bg-sky-900'
              }`}
            >
              {user && (
                <span className="w-6 h-6 rounded-md bg-sky-900 text-white text-[10px] font-semibold inline-flex items-center justify-center shrink-0">
                  {userInitials}
                </span>
              )}
              <span>{authButtonLabel}</span>
              {user && <LogOut className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />}
            </button>
          </div>

          {/* Hamburger Menu Trigger (khusus tablet & HP: < lg) */}
          <button
            type="button"
            aria-label={isMobileMenuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
            aria-expanded={isMobileMenuOpen}
            aria-controls="mobile-hamburger-menu"
            data-testid="hamburger-menu-button"
            onClick={() => setIsMobileMenuOpen((prev) => !prev)}
            className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-slate-200/80 bg-white text-slate-700 hover:text-slate-900 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 shrink-0"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={isMobileMenuOpen ? 'close' : 'menu'}
                initial={{ opacity: 0, rotate: -90, scale: 0.7 }}
                animate={{ opacity: 1, rotate: 0, scale: 1 }}
                exit={{ opacity: 0, rotate: 90, scale: 0.7 }}
                transition={{ duration: 0.14, ease: EASE_SMOOTH }}
                className="inline-flex items-center justify-center"
              >
                {isMobileMenuOpen ? (
                  <X className="w-5 h-5" aria-hidden="true" />
                ) : (
                  <Menu className="w-5 h-5" aria-hidden="true" />
                )}
              </motion.span>
            </AnimatePresence>
          </button>
        </div>

        {/* Hamburger Menu Drawer & Backdrop (khusus tablet & HP: < lg) */}
        <AnimatePresence>
          {isMobileMenuOpen && (
            <>
              <motion.div
                key="mobile-menu-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18, ease: EASE_SMOOTH }}
                onClick={() => setIsMobileMenuOpen(false)}
                aria-hidden="true"
                className="lg:hidden fixed inset-x-0 top-14 bottom-0 bg-slate-900/25 backdrop-blur-[1px] z-30"
              />
              <motion.div
                key="mobile-menu-panel"
                id="mobile-hamburger-menu"
                data-testid="mobile-hamburger-menu"
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2, ease: EASE_SMOOTH }}
                className="lg:hidden absolute inset-x-0 top-full bg-white border-b border-slate-200 shadow-lg z-40"
              >
                <div className="px-4 sm:px-6 py-3.5 space-y-3">
                  <nav aria-label="Navigasi Mobile" className="flex flex-col gap-0.5">
                    {navTabs.map((tab, idx) => {
                      const isActive = activeTab === tab.id;
                      return (
                        <motion.button
                          key={tab.id}
                          type="button"
                          initial={{ opacity: 0, x: -8 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{
                            duration: 0.18,
                            delay: idx * 0.02,
                            ease: EASE_SMOOTH,
                          }}
                          onClick={() => navigateTab(tab.id)}
                          className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-lg text-left text-sm flex items-center justify-between transition-colors ${
                            isActive
                              ? 'bg-sky-50 text-sky-900 font-semibold'
                              : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900 font-medium'
                          }`}
                        >
                          <span>{tab.label}</span>
                          {isActive && (
                            <span className="text-xs font-medium text-sky-700">Aktif</span>
                          )}
                        </motion.button>
                      );
                    })}
                  </nav>

                  {verifiedAdmin && (
                    <div className="pt-2.5 border-t border-slate-200/80 grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab(activeTab === 'dapodik' ? 'gradebook' : 'dapodik');
                          setIsMobileMenuOpen(false);
                        }}
                        className={`min-h-[40px] px-2 text-xs font-medium rounded-lg border transition-colors ${
                          activeTab === 'dapodik'
                            ? 'bg-sky-900 text-white border-sky-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        Data Pokok
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab(activeTab === 'teachers' ? 'gradebook' : 'teachers');
                          setIsMobileMenuOpen(false);
                        }}
                        className={`min-h-[40px] px-2 text-xs font-medium rounded-lg border transition-colors ${
                          activeTab === 'teachers'
                            ? 'bg-sky-900 text-white border-sky-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        Kelola Guru
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab(activeTab === 'admin' ? 'gradebook' : 'admin');
                          setIsMobileMenuOpen(false);
                        }}
                        className={`min-h-[40px] px-2 text-xs font-medium rounded-lg border transition-colors ${
                          activeTab === 'admin'
                            ? 'bg-sky-900 text-white border-sky-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        Panel Admin
                      </button>
                    </div>
                  )}

                  <div className="pt-3 border-t border-slate-200/80">
                    <button
                      type="button"
                      onClick={() => {
                        setIsMobileMenuOpen(false);
                        void handleGoogleAuth();
                      }}
                      disabled={isAuthenticating}
                      className="w-full min-h-[44px] px-4 py-2.5 text-sm font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900 disabled:opacity-60 transition-colors"
                    >
                      {authButtonLabel}
                    </button>
                  </div>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </header>

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-5">
        <motion.div
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: EASE_SMOOTH }}
          data-testid={verifiedAdmin ? 'admin-mode-bar' : undefined}
          className="no-print pb-4 border-b border-slate-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight leading-snug text-balance">
              {workspace.school.schoolName}
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 leading-relaxed">
              <span className="tabular-nums whitespace-nowrap">
                TA {workspace.school.academicYear} · Sem {selectedSemester}
              </span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="tabular-nums whitespace-nowrap">
                {formatRombelRangeLabel(schoolRombels)}
              </span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="tabular-nums whitespace-nowrap">
                {workspace.students.length} siswa
              </span>
              {user && user.emailVerified && (
                <>
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <span className="font-medium text-sky-900 whitespace-nowrap">
                    {verifiedAdmin
                      ? `Admin (${schoolMembers.length} guru)`
                      : visibleSubjects.length > 0
                        ? `Guru · ${visibleSubjects.length} mapel`
                        : 'Guru · Belum ada mapel'}
                  </span>
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {verifiedAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => setActiveTab(activeTab === 'dapodik' ? 'gradebook' : 'dapodik')}
                  className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeTab === 'dapodik'
                      ? 'bg-sky-900 text-white border-sky-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  Data Pokok
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab(activeTab === 'teachers' ? 'gradebook' : 'teachers')}
                  className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeTab === 'teachers'
                      ? 'bg-sky-900 text-white border-sky-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  Kelola Guru
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab(activeTab === 'admin' ? 'gradebook' : 'admin')}
                  className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeTab === 'admin'
                      ? 'bg-sky-900 text-white border-sky-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  Panel Admin
                </button>
              </>
            )}
            {user && user.emailVerified && (
              <button
                type="button"
                onClick={() => void handleManualCloudSync()}
                disabled={isSyncingCloud}
                className="min-h-[36px] px-3 py-1.5 text-xs font-medium text-sky-900 bg-white border border-slate-200 rounded-lg hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isSyncingCloud ? 'Menyinkronkan...' : 'Sinkronkan Cloud'}
              </button>
            )}
          </div>
        </motion.div>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeTab}
            variants={pageVariants}
            initial="initial"
            animate="animate"
            exit="exit"
          >
            {activeTab === 'gradebook' && (
              <GradebookSheet
                students={workspace.students}
                subjects={visibleSubjects}
                grades={visibleGrades}
                config={workspace.config}
                school={workspace.school}
                selectedRombel={selectedRombel}
                selectedSubjectId={selectedSubjectId}
                selectedSemester={selectedSemester}
                onChangeRombel={handleChangeRombel}
                onChangeSubject={setSelectedSubjectId}
                onChangeSemester={setSelectedSemester}
                onUpdateGrade={handleUpdateGrade}
                onSaveGrades={handleSaveGradesBatch}
                onOpenStudentRapor={(studentId) => {
                  setSelectedStudentId(studentId);
                  setActiveTab('rapor');
                }}
                onOpenSubjectModal={() => navigateTab('subjects')}
                onOpenSettings={() => navigateTab('students')}
                isAdmin={verifiedAdmin}
                isSignedIn={isSignedIn}
                currentMember={isSignedIn ? currentMember : null}
                currentUserUid={user?.uid}
              />
            )}

            {activeTab === 'analytics' && (
              <AnalyticsView
                students={workspace.students}
                subjects={visibleSubjects}
                grades={verifiedAdmin ? workspace.grades : visibleGrades}
                config={workspace.config}
                school={workspace.school}
                selectedSemester={selectedSemester}
                onChangeSemester={setSelectedSemester}
                isAdmin={verifiedAdmin}
                isSignedIn={isSignedIn}
                currentMember={isSignedIn ? currentMember : null}
                currentUserUid={user?.uid}
                onOpenStudentRapor={(studentId) => {
                  const targetStudent = workspace.students.find((s) => s.id === studentId);
                  if (targetStudent) {
                    setSelectedRombel(targetStudent.rombel);
                  }
                  setSelectedStudentId(studentId);
                  navigateTab('rapor');
                }}
                onNavigateTab={(tab) => navigateTab(tab)}
              />
            )}

            {activeTab === 'subjects' && (
              <SubjectSetupPage
                subjects={workspace.subjects}
                allExistingSubjectIds={workspace.subjects.map((s) => s.id)}
                availableRombels={schoolRombels}
                isTeacherSignedIn={isSignedIn}
                isAdmin={verifiedAdmin}
                currentMember={isSignedIn ? currentMember : null}
                currentUserUid={user?.uid}
                teacherName={currentMember?.displayName || user?.displayName || user?.email}
                schedules={workspace.schedules}
                schoolMembers={schoolMembers}
                adminUsers={adminUsers}
                defaultSemester={selectedSemester}
                academicYear={workspace.school.academicYear}
                onSaveSchedule={handleSaveSchedule}
                onDeleteSchedule={handleDeleteSchedule}
                onBackToGradebook={() => navigateTab('gradebook')}
                onSaveSubjects={handleSaveSubjects}
              />
            )}

            {activeTab === 'rapor' && (
              <RaporPreviewView
                students={workspace.students}
                subjects={visibleSubjects}
                grades={visibleGrades}
                notes={workspace.notes}
                config={workspace.config}
                school={workspace.school}
                selectedRombel={selectedRombel}
                selectedStudentId={selectedStudentId}
                selectedSemester={selectedSemester}
                onChangeRombel={handleChangeRombel}
                onSelectStudent={setSelectedStudentId}
                onChangeSemester={setSelectedSemester}
                onUpdateNote={handleUpdateNote}
                isAdmin={verifiedAdmin}
                onSaveSchool={handleSaveSchoolClasses}
                onOpenClasses={() => navigateTab('classes')}
              />
            )}

            {activeTab === 'students' && verifiedAdmin && user && (
              <StudentsView
                students={workspace.students}
                subjects={workspace.subjects}
                visibleSubjects={visibleSubjects}
                grades={visibleGrades}
                notes={workspace.notes}
                selectedSemester={selectedSemester}
                config={workspace.config}
                school={workspace.school}
                selectedRombel={selectedRombel}
                onChangeRombel={handleChangeRombel}
                onAddStudent={handleAddStudent}
                onUpdateStudent={handleUpdateStudent}
                onDeleteStudent={handleDeleteStudent}
                onImportCsvRows={handleImportCsvRows}
                onImportXlsxStudents={handleImportXlsxStudents}
                isAdmin={verifiedAdmin}
              />
            )}

            {activeTab === 'classes' && user && (verifiedAdmin || canOpenClasses) && (
              <ClassesView
                students={workspace.students}
                subjects={workspace.subjects}
                grades={workspace.grades}
                config={workspace.config}
                school={workspace.school}
                selectedRombel={selectedRombel}
                selectedSemester={selectedSemester}
                attendanceLogs={workspace.attendanceLogs}
                schedules={workspace.schedules}
                subjectAttendanceSessions={workspace.subjectAttendanceSessions}
                attendanceAuditLogs={workspace.attendanceAuditLogs}
                offlineQueue={offlineQueue}
                isOnline={isOnline}
                isSyncingOffline={isSyncingOffline}
                schoolMembers={schoolMembers}
                adminUsers={adminUsers}
                currentUserUid={user.uid}
                currentMember={currentMember}
                onChangeRombel={handleChangeRombel}
                onChangeSemester={setSelectedSemester}
                onSaveSchool={handleSaveSchoolClasses}
                onSaveClassSettingsOverride={handleSaveClassSettingsOverride}
                onSaveAttendanceSession={handleSaveAttendanceSession}
                onDeleteAttendanceSession={handleDeleteAttendanceSession}
                onSaveSchedule={handleSaveSchedule}
                onDeleteSchedule={handleDeleteSchedule}
                onSaveSubjectAttendanceSession={handleSaveSubjectAttendanceSession}
                onSetSubjectAttendanceLock={handleSetSubjectAttendanceLock}
                onDeleteSubjectAttendanceSession={handleDeleteSubjectAttendanceSession}
                onLoadAuditLogs={handleLoadAuditLogs}
                onSyncOfflineQueue={() => handleSyncOfflineQueue()}
                onForceOverwriteOfflineItem={(queueId) => handleSyncOfflineQueue(queueId)}
                onDiscardOfflineItem={handleDiscardOfflineItem}
                onApplyAttendanceToGrades={handleSaveGradesBatch}
                onNavigateTab={(tab) => navigateTab(tab)}
                isAdmin={verifiedAdmin}
              />
            )}

            {activeTab === 'settings' && verifiedAdmin && user && (
              <SettingsView
                students={workspace.students}
                subjects={workspace.subjects}
                visibleSubjects={visibleSubjects}
                config={workspace.config}
                school={workspace.school}
                onSaveSettings={handleSaveSettings}
                onOpenSubjectModal={() => navigateTab('subjects')}
                onResetDemoData={handleResetDemo}
                onResetAllSchoolData={handleResetAllSchoolData}
                isAdmin={verifiedAdmin}
                canResetCloudData={verifiedAdmin}
                currentUserUid={user?.uid}
                currentUserEmail={user?.email}
                currentMember={currentMember}
                isSyncingCloud={isSyncingCloud}
                onSyncCloud={() => void handleManualCloudSync()}
              />
            )}

            {activeTab === 'teachers' && verifiedAdmin && user && (
              <TeacherManagementView
                currentUserEmail={user.email || ''}
                schoolName={workspace.school.schoolName}
                school={workspace.school}
                schoolRombels={schoolRombels}
                isRefreshingMembers={isRefreshingMembers}
                schoolMembers={schoolMembers}
                adminUids={adminUsers.map((a) => a.uid)}
                students={workspace.students}
                subjects={workspace.subjects}
                onRefreshMembers={() => void handleRefreshMembers()}
                onOpenSubjectModal={() => setActiveTab('subjects')}
                onOpenAdminPanel={() => setActiveTab('admin')}
                onUpdateTeacherAssignment={handleUpdateTeacherAssignment}
                onRemoveSchoolMember={handleRemoveMember}
              />
            )}

            {activeTab === 'admin' && verifiedAdmin && user && (
              <AdminGradesPanel
                currentUserUid={user.uid}
                currentUserEmail={user.email || ''}
                schoolName={workspace.school.schoolName}
                school={workspace.school}
                students={workspace.students}
                subjects={workspace.subjects}
                grades={workspace.grades}
                config={workspace.config}
                selectedSemester={selectedSemester}
                onChangeSemester={setSelectedSemester}
                onUpdateGrade={handleUpdateGrade}
                onOpenInGradebook={(rombel, subjectId) => {
                  setSelectedRombel(rombel);
                  setSelectedSubjectId(subjectId);
                  setSelectedStudentId(null);
                  setActiveTab('gradebook');
                }}
                onOpenSubjectModal={() => setActiveTab('subjects')}
                onOpenSettings={() => setActiveTab('students')}
                onOpenTeacherManagement={() => setActiveTab('teachers')}
                adminUsers={adminUsers}
                onAddAdminUser={handleAddAdminUser}
                onRemoveAdminUser={handleRemoveAdminUser}
              />
            )}

            {activeTab === 'dapodik' && verifiedAdmin && user && (
              <DapodikHub
                schoolId={activeSchoolId || SINGLE_SCHOOL_ID}
                school={workspace.school}
                config={workspace.config}
                students={workspace.students}
                subjects={workspace.subjects}
                grades={workspace.grades}
                schedules={Object.values(workspace.schedules || {})}
                schoolMembers={schoolMembers}
                selectedSemester={selectedSemester}
                userName={currentMember?.displayName || user.displayName || user.email || 'Admin'}
                userEmail={user.email || ''}
                isAdmin={verifiedAdmin}
                isSyncingCloud={isSyncingCloud}
                onSyncCloud={() => handleManualCloudSync()}
                onSaveSchoolProfile={async (patch) => {
                  const syncedSchool = syncHomeroomTeachersAndClassProfiles({
                    ...workspaceRef.current.school,
                    ...patch,
                  });
                  await handleSaveSettings(syncedSchool, workspaceRef.current.config);
                }}
                onUpdateStudent={handleUpdateStudent}
                onBatchUpdateStudents={handleBatchUpdateStudents}
                onImportStudents={handleImportStudentsBatch}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>
      <TeacherAssistantChat
        context={assistantContext}
        onNavigateTab={handleAssistantNavigateTab}
      />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <AppShell />
        <NotificationViewport />
      </MotionConfig>
    </ErrorBoundary>
  );
}
