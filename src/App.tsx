import { useEffect, useState } from 'react';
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
  deleteCloudStudent,
  ensureCloudSchoolDoc,
  ensureCurrentTeacherMember,
  ensureSingleSchoolMigratedForAdmin,
  formatCloudErrorMessage,
  getLocalWorkspaceOwnerUid,
  isBootstrappedAdminEmail,
  listCloudAdmins,
  listSchoolMembers,
  loadCloudOverrides,
  loadLocalWorkspace,
  removeCloudAdmin,
  removeSchoolMemberAndLink,
  resetSchoolCloudData,
  resetLocalWorkspace,
  saveCloudGrade,
  saveCloudGradesBatch,
  saveCloudRaporNote,
  saveCloudSchoolSettings,
  saveCloudStudent,
  saveCloudSubjects,
  saveLocalWorkspace,
  setLocalWorkspaceOwnerUid,
  SINGLE_SCHOOL_ID,
  subscribeCloudStudents,
  subscribeCloudSubjects,
  subscribeTeacherMember,
  syncCloudStudentsRoster,
  updateSchoolMemberAssignment,
  type RaporWorkspaceState,
} from './services/raporStorage';
import type {
  AdminUserRecord,
  GradingConfig,
  RombelId,
  SchoolMemberRecord,
  SchoolProfile,
  Semester,
  Student,
  StudentRaporNote,
  StudentSubjectGrade,
  SubjectInfo,
} from './types/rapor';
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
  getSchoolRombelsFromStudents,
  getSubjectsForRombel,
  isSubjectAssignedToRombel,
  sortStudentsAlphabetically,
  syncSubjectsToAvailableRombels,
  type ParsedCsvRow,
} from './utils/grading';

type ActiveTab = 'gradebook' | 'analytics' | 'subjects' | 'rapor' | 'students' | 'settings' | 'teachers' | 'admin' | 'dapodik';

function isAdminOnlyTab(tab: ActiveTab): boolean {
  return tab === 'students' || tab === 'settings' || tab === 'teachers' || tab === 'admin' || tab === 'dapodik';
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
  const schoolRombels = getSchoolRombelsFromStudents(workspace.students);
  const [activeTab, setActiveTab] = useState<ActiveTab>('gradebook');
  const [selectedRombel, setSelectedRombel] = useState<RombelId>(
    () =>
      resolveInitialSelection(
        workspace.subjects,
        getSchoolRombelsFromStudents(workspace.students),
      ).rombel,
  );
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(
    () =>
      resolveInitialSelection(
        workspace.subjects,
        getSchoolRombelsFromStudents(workspace.students),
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

  const isEmailVerified = Boolean(user && (emailVerifiedState || user.emailVerified));
  const verifiedAdmin = Boolean(isAdmin && isEmailVerified);
  const isSignedIn = isEmailVerified;
  const authGateState = resolveAuthGateState({
    authReady,
    hasUser: Boolean(user),
    emailVerified: isEmailVerified,
  });

  const visibleSubjects = isSignedIn
    ? filterSubjectsForTeacher(workspace.subjects, verifiedAdmin, currentMember, schoolRombels, user?.uid)
    : workspace.subjects;
  const visibleGrades = isSignedIn
    ? filterGradesForTeacher(workspace.grades, verifiedAdmin, currentMember, workspace.subjects, user?.uid)
    : workspace.grades;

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
      }
      setUser(currentUser);
      setEmailVerifiedState(Boolean(currentUser?.emailVerified));
      setAuthReady(true);
      if (!currentUser) {
        setActiveTab((prev) => (isAdminOnlyTab(prev) ? 'gradebook' : prev));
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
    }
  }, [verifiedAdmin, activeTab]);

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

    const overrides = await loadCloudOverrides(
      SINGLE_SCHOOL_ID,
      adminFlag
        ? undefined
        : {
            assignedSubjectIds: memberRecord?.assignedSubjectIds || [],
            authorUid: currentUser.uid,
          },
    );
    if (cancelledCheck?.()) return;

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
    const nextSchoolRombels = getSchoolRombelsFromStudents(mergedStudents);

    const nextState: RaporWorkspaceState = {
      students: mergedStudents,
      subjects: activeSubjects,
      grades: overrides.grades,
      notes: overrides.notes,
      school,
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
      ? getEffectiveAdminRombels(mergedStudents, scopedSubjects)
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
        setWorkspace((prev) => {
          const next: RaporWorkspaceState = {
            ...prev,
            students: cloudStudents,
          };
          persistLocalWorkspaceForSession(next, activeSchoolId, user.uid, verifiedAdmin);
          return next;
        });
        if (cloudStudents.length > 0) {
          const nextRombels = getSchoolRombelsFromStudents(cloudStudents);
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
      ? `${currentMember.assignedSubjectIds.join(',')}|${currentMember.assignedRombels.join(',')}`
      : '';

    const unsubMember = subscribeTeacherMember(
      activeSchoolId,
      user.uid,
      (updatedMember) => {
        if (!updatedMember) return;
        setCurrentMember(updatedMember);
        const nextSig = `${updatedMember.assignedSubjectIds.join(',')}|${updatedMember.assignedRombels.join(',')}`;
        if (nextSig !== lastSig) {
          lastSig = nextSig;
          void loadCloudOverrides(activeSchoolId, {
            assignedSubjectIds: updatedMember.assignedSubjectIds,
            authorUid: user.uid,
          }).then((overrides) => {
            setWorkspace((prev) => ({
              ...prev,
              grades: overrides.grades,
              notes: overrides.notes,
            }));
            notifyNotice(
              updatedMember.assignedSubjectIds.length > 0
                ? `Penugasan diperbarui (${updatedMember.assignedSubjectIds.length} mapel).`
                : 'Menunggu penetapan mapel oleh Admin.',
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
      ? getEffectiveAdminRombels(workspace.students, visibleSubjects)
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
  }, [isSignedIn, verifiedAdmin, visibleSubjects, workspace.students, schoolRombels, selectedRombel, selectedSubjectId]);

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
  ) => {
    if (!user || !user.emailVerified || !verifiedAdmin) return;
    const targetMember = schoolMembers.find((m) => m.uid === memberUid);
    const isTargetActualAdmin =
      adminUsers.some((a) => a.uid === memberUid) ||
      isBootstrappedAdminEmail(targetMember?.email);
    await updateSchoolMemberAssignment(
      SINGLE_SCHOOL_ID,
      memberUid,
      assignedSubjectIds,
      assignedRombels,
      isTargetActualAdmin ? 'admin' : 'teacher',
    );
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
      ? getEffectiveAdminRombels(workspace.students, nextVisible)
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
    const prevRombels = getSchoolRombelsFromStudents(workspace.students);
    const nextStudents = sortStudentsAlphabetically([...workspace.students, student]);
    const nextRombels = getSchoolRombelsFromStudents(nextStudents);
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
    const prevRombels = getSchoolRombelsFromStudents(workspace.students);
    const nextStudents = sortStudentsAlphabetically(
      workspace.students.map((s) => (s.id === updated.id ? updated : s)),
    );
    const nextRombels = getSchoolRombelsFromStudents(nextStudents);
    const nextSubjects = syncSubjectsToAvailableRombels(
      workspace.subjects,
      nextRombels,
      prevRombels,
    );

    const nextState: RaporWorkspaceState = {
      ...workspace,
      students: nextStudents,
      subjects: nextSubjects,
    };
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
    const prevSchoolRombels = getSchoolRombelsFromStudents(workspace.students);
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
    const nextSchoolRombels = getSchoolRombelsFromStudents(sortedNextStudents);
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
    ...(verifiedAdmin
      ? [
          { id: 'dapodik' as const, label: 'Data Pokok' },
          { id: 'students' as const, label: 'Siswa' },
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
    setActiveTab(targetTab);
    setIsMobileMenuOpen(false);
  };

  const handleAssistantNavigateTab = (targetTab: AssistantTabId) => {
    navigateTab(targetTab);
  };

  if (authGateState === 'loading') {
    return <LoginLoadingScreen />;
  }

  if (authGateState === 'login' || authGateState === 'verify-email') {
    return (
      <>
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
      </>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Desktop 3-Zone Top Bar (lg+) with Hamburger Menu for Tablet & Mobile (<lg) */}
      <header className="no-print sticky top-0 z-40 bg-white/85 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 xl:gap-6">
          {/* Zone 1: Bespoke geometric crest + brand wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('gradebook');
              setIsMobileMenuOpen(false);
            }}
            className="group inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700"
          >
            <span className="w-8 h-8 rounded-xl bg-sky-900 text-white inline-flex items-center justify-center shadow-xs ring-1 ring-sky-950/10 transition-transform duration-200 group-hover:scale-[1.03] shrink-0">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
                className="w-4 h-4"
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
            <span className="flex flex-col leading-none">
              <span className="font-display text-[15px] sm:text-base font-bold tracking-tight text-slate-900">
                e-Rapor SD
              </span>
              <span className="block lg:hidden xl:block text-[10px] font-medium tracking-wide text-slate-500 mt-0.5">
                Kurikulum Merdeka
              </span>
            </span>
          </a>

          {/* Zone 2: Floating segmented navigation rail (desktop lg+) */}
          <nav
            aria-label="Navigasi Utama"
            className="hidden lg:flex items-center gap-0.5 p-1 bg-slate-100/90 border border-slate-200/80 rounded-xl overflow-x-auto max-w-full"
          >
            {navTabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => navigateTab(tab.id)}
                  className={`relative px-2 xl:px-3.5 py-1.5 rounded-lg text-xs xl:text-[13px] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 ${
                    isActive
                      ? 'text-sky-950 font-semibold'
                      : 'text-slate-600 hover:text-slate-900 font-medium'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="desktop-nav-indicator"
                      transition={TAB_INDICATOR_SPRING}
                      className="absolute inset-0 bg-white rounded-lg shadow-xs border border-slate-200/80"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Refined account control (desktop lg+) */}
          <div className="hidden lg:flex items-center shrink-0">
            <button
              type="button"
              onClick={handleGoogleAuth}
              disabled={isAuthenticating}
              className={`inline-flex items-center gap-2 text-xs font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 disabled:opacity-60 ${
                user
                  ? 'pl-1.5 pr-3 py-1.5 text-slate-700 bg-slate-50/90 border border-slate-200/90 hover:bg-white hover:border-slate-300 hover:text-slate-900'
                  : 'px-3.5 py-2 text-white bg-sky-800 hover:bg-sky-900 shadow-xs'
              }`}
            >
              {user && (
                <span className="w-6 h-6 rounded-lg bg-sky-900 text-white text-[10px] font-bold inline-flex items-center justify-center shrink-0">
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
            className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-xl border border-slate-200/90 bg-slate-50/80 text-slate-700 hover:text-slate-900 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 shrink-0"
          >
            {isMobileMenuOpen ? (
              <X className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Menu className="w-5 h-5" aria-hidden="true" />
            )}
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
                className="lg:hidden fixed inset-x-0 top-14 sm:top-16 bottom-0 bg-slate-900/30 backdrop-blur-[1px] z-30"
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
                  <nav aria-label="Navigasi Mobile" className="flex flex-col gap-1">
                    {navTabs.map((tab) => {
                      const isActive = activeTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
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
                        </button>
                      );
                    })}
                  </nav>

                  <div className="pt-3 border-t border-slate-200">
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

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-5 sm:space-y-6">
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: EASE_SMOOTH }}
          className="no-print flex flex-col sm:flex-row sm:items-baseline justify-between gap-2.5"
        >
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight leading-tight text-balance">
              {workspace.school.schoolName}
            </h1>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-[13px] text-slate-500 leading-relaxed">
              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                <span className="text-slate-500">Tahun Ajaran</span>
                <span className="font-semibold text-slate-800 tabular-nums">
                  {workspace.school.academicYear}
                </span>
              </span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                <span className="text-slate-500">Semester</span>
                <span className="font-semibold text-slate-800 tabular-nums">
                  {selectedSemester}
                </span>
              </span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="font-medium text-slate-700 tabular-nums whitespace-nowrap">
                {formatRombelRangeLabel(schoolRombels)}
              </span>
              {user && user.emailVerified && (
                <>
                  <span className="text-slate-300" aria-hidden="true">|</span>
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <span className="font-semibold text-sky-900 whitespace-nowrap">
                      {verifiedAdmin
                        ? 'Admin Sekolah'
                        : visibleSubjects.length > 0
                          ? `Guru (${visibleSubjects.length} Mapel)`
                          : 'Guru · Belum Ada Mapel'}
                    </span>
                    {user.email && (
                      <>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span className="text-slate-500 truncate max-w-[220px] sm:max-w-xs">
                          {user.email}
                        </span>
                      </>
                    )}
                  </span>
                </>
              )}
            </p>
          </div>
          {user && user.emailVerified && (
            <button
              type="button"
              onClick={() => void handleManualCloudSync()}
              disabled={isSyncingCloud}
              className="w-full sm:w-auto min-h-[40px] sm:min-h-0 px-3.5 py-2 sm:py-1.5 text-xs font-medium text-sky-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
            >
              {isSyncingCloud ? 'Menyinkronkan...' : 'Sinkronkan Cloud'}
            </button>
          )}
        </motion.div>

        <AnimatePresence initial={false}>
          {verifiedAdmin && (
            <motion.div
              key="admin-mode-bar"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: EASE_SMOOTH }}
              data-testid="admin-mode-bar"
              className="no-print bg-sky-50/80 border border-sky-200 rounded-xl px-4 py-3 sm:py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs sm:text-[13px]"
            >
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sky-950 leading-relaxed">
                <span className="font-semibold">Mode Admin</span>
                <span className="text-sky-700" aria-hidden="true">·</span>
                <span className="text-slate-700">
                  1 Sekolah ({workspace.school.schoolName}) · {workspace.students.length} Siswa · {schoolMembers.length} Akun Guru
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setActiveTab(activeTab === 'teachers' ? 'gradebook' : 'teachers')}
                  className={`flex-1 sm:flex-initial min-h-[40px] sm:min-h-0 px-3.5 py-2 sm:py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                    activeTab === 'teachers'
                      ? 'bg-sky-950 text-white'
                      : 'text-sky-900 bg-white border border-sky-300 hover:bg-sky-50'
                  }`}
                >
                  {activeTab === 'teachers' ? 'Kembali ke Input Nilai' : 'Kelola Guru'}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab(activeTab === 'admin' ? 'gradebook' : 'admin')}
                  className="flex-1 sm:flex-initial min-h-[40px] sm:min-h-0 px-3.5 py-2 sm:py-1.5 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900 whitespace-nowrap shrink-0"
                >
                  {activeTab === 'admin' ? 'Kembali ke Input Nilai' : 'Panel Admin'}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <motion.div
          key={activeTab}
          variants={pageVariants}
          initial="initial"
          animate="animate"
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
                selectedSemester={selectedSemester}
                userName={currentMember?.displayName || user.displayName || user.email || 'Admin'}
                userEmail={user.email || ''}
                isAdmin={verifiedAdmin}
                isSyncingCloud={isSyncingCloud}
                onSyncCloud={handleManualCloudSync}
                onSaveSchoolProfile={async (patch) => {
                  await handleSaveSettings(
                    { ...workspace.school, ...patch },
                    workspace.config,
                  );
                }}
                onUpdateStudent={handleUpdateStudent}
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

            {activeTab === 'settings' && verifiedAdmin && user && (
              <SettingsView
                students={workspace.students}
                subjects={workspace.subjects}
                visibleSubjects={visibleSubjects}
                config={workspace.config}
                school={workspace.school}
                selectedRombel={selectedRombel}
                onChangeRombel={handleChangeRombel}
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
        </motion.div>
      </main>
      <TeacherAssistantChat
        context={assistantContext}
        onNavigateTab={handleAssistantNavigateTab}
      />
    </div>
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
