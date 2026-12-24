import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  Building2,
  CalendarCheck2,
  DoorOpen,
  Info,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings2,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  WifiOff,
} from 'lucide-react';
import { ClassAttendancePanel } from './ClassAttendancePanel';
import { ConfirmModal } from '../../shared/components/ConfirmModal';
import {
  AnimatedBanner,
  AnimatedCard,
  AnimatedSection,
  AnimatedTabPanel,
  PageHeader,
  ReferenceCodeBadge,
  SlidingTabIndicator,
  StatusBadge,
} from '../../shared/components';
import { SubjectAttendancePanel } from './SubjectAttendancePanel';
import { TeachingScheduleManager } from './TeachingScheduleManager';
import { formatCloudErrorMessage } from '../../services/raporStorage';
import type {
  AdminUserRecord,
  AttendanceAuditLog,
  ClassAttendanceSession,
  ClassProfile,
  GradeLevel,
  GradingConfig,
  OfflineAttendanceQueueItem,
  RombelId,
  SchoolMemberRecord,
  SchoolProfile,
  Semester,
  Student,
  StudentSubjectGrade,
  SubjectAttendanceSession,
  SubjectInfo,
  TeachingSchedule,
} from '../../types/rapor';
import { getClassAttendanceSessions } from '../../utils/attendance';
import {
  canAccessClassesPage,
  canEditClassAttendance,
  canManageClassStructureAndSchedules,
  getAccessibleRombelsForClassesPage,
  getClassesSubTabsForRole,
  getHomeroomRombelsForUser,
  isHomeroomTeacherForRombel,
  type AttendanceAccessContext,
} from '../../utils/attendanceAccess';
import {
  compareRombelIds,
  computeClassDirectorySummaries,
  getEffectiveSchoolRombels,
  getSchoolRombelsFromStudents,
  getSubjectsForRombel,
  normalizeClassProfile,
  normalizeRombelLabel,
  resolveSubjectForRombel,
  sanitizeClassProfiles,
  sortStudentsAlphabetically,
  syncHomeroomTeachersAndClassProfiles,
} from '../../utils/grading';
import { notifyError, notifySuccess } from '../../utils/notifications';
import { formatTeacherNameWithTitles, isEmailLike } from '../../utils/teacherName';

type ClassesDetailMode = 'info' | 'class_attendance' | 'subject_attendance' | 'settings';

interface ClassesViewProps {
  students: Student[];
  subjects: SubjectInfo[];
  grades: Record<string, StudentSubjectGrade>;
  config: GradingConfig;
  school: SchoolProfile;
  selectedRombel: RombelId;
  selectedSemester: Semester;
  attendanceLogs?: Record<string, ClassAttendanceSession>;
  schedules?: Record<string, TeachingSchedule>;
  subjectAttendanceSessions?: Record<string, SubjectAttendanceSession>;
  attendanceAuditLogs?: AttendanceAuditLog[];
  offlineQueue?: OfflineAttendanceQueueItem[];
  isOnline?: boolean;
  isSyncingOffline?: boolean;
  schoolMembers?: SchoolMemberRecord[];
  adminUsers?: AdminUserRecord[];
  currentUserUid?: string | null;
  currentMember?: SchoolMemberRecord | null;
  onChangeRombel: (rombel: RombelId) => void;
  onChangeSemester?: (semester: Semester) => void;
  onSaveSchool: (nextSchool: SchoolProfile) => Promise<void>;
  onSaveClassSettingsOverride?: (
    rombel: RombelId,
    patch: Pick<ClassProfile, 'assistantTeacher' | 'room' | 'capacity' | 'notes'>,
  ) => Promise<void>;
  onSaveAttendanceSession?: (
    session: ClassAttendanceSession,
    meta?: { baseUpdatedAt?: string },
  ) => Promise<{ savedOffline?: boolean } | void>;
  onDeleteAttendanceSession?: (
    sessionId: string,
    meta?: { rombel: RombelId; semester: Semester; academicYear: string; date: string },
  ) => Promise<void>;
  onSaveSchedule?: (
    schedule: Omit<TeachingSchedule, 'id'> & { id?: string },
  ) => Promise<void>;
  onDeleteSchedule?: (scheduleId: string) => Promise<void>;
  onSaveSubjectAttendanceSession?: (
    session: Omit<SubjectAttendanceSession, 'dayOfWeek'> & {
      dayOfWeek?: SubjectAttendanceSession['dayOfWeek'];
    },
    meta?: { baseUpdatedAt?: string },
  ) => Promise<{ savedOffline?: boolean } | void>;
  onSetSubjectAttendanceLock?: (
    session: SubjectAttendanceSession,
    locked: boolean,
  ) => Promise<void>;
  onDeleteSubjectAttendanceSession?: (
    session: SubjectAttendanceSession,
  ) => Promise<void>;
  onLoadAuditLogs?: () => Promise<void>;
  onSyncOfflineQueue?: () => Promise<void>;
  onForceOverwriteOfflineItem?: (queueId: string) => Promise<void>;
  onDiscardOfflineItem?: (queueId: string) => void;
  onApplyAttendanceToGrades?: (records: StudentSubjectGrade[]) => Promise<void>;
  onNavigateTab?: (tab: 'gradebook' | 'students' | 'rapor' | 'subjects') => void;
  routeRombel?: RombelId;
  routeSubView?: ClassesDetailMode;
  onNavigateClassRoute?: (rombel: RombelId, subView: ClassesDetailMode) => void;
  isAdmin?: boolean;
}

const STANDARD_ROMBEL_PACKAGE: RombelId[] = ['1A', '2A', '3A', '4A', '5A', '6A'];
const GRADE_LEVELS: GradeLevel[] = [1, 2, 3, 4, 5, 6];
const GRADE_FILTERS: Array<GradeLevel | 'ALL'> = ['ALL', 1, 2, 3, 4, 5, 6];
const MAX_CLASSES = 60;

function buildComparableProfilesMap(
  draftMap: Record<RombelId, ClassProfile>,
): Record<RombelId, ClassProfile> {
  return sanitizeClassProfiles(draftMap);
}

function areProfilesEqual(
  a: Record<RombelId, ClassProfile>,
  b: Record<RombelId, ClassProfile>,
): boolean {
  return JSON.stringify(buildComparableProfilesMap(a)) === JSON.stringify(buildComparableProfilesMap(b));
}

export const ClassesView: React.FC<ClassesViewProps> = ({
  students,
  subjects,
  grades,
  config,
  school,
  selectedRombel,
  selectedSemester,
  attendanceLogs = {},
  schedules = {},
  subjectAttendanceSessions = {},
  attendanceAuditLogs = [],
  offlineQueue = [],
  isOnline = true,
  isSyncingOffline = false,
  schoolMembers = [],
  adminUsers = [],
  currentUserUid,
  currentMember,
  onChangeRombel,
  onChangeSemester,
  onSaveSchool,
  onSaveClassSettingsOverride,
  onSaveAttendanceSession,
  onDeleteAttendanceSession,
  onSaveSchedule,
  onDeleteSchedule,
  onSaveSubjectAttendanceSession,
  onSetSubjectAttendanceLock,
  onDeleteSubjectAttendanceSession,
  onLoadAuditLogs,
  onSyncOfflineQueue,
  onForceOverwriteOfflineItem,
  onDiscardOfflineItem,
  onApplyAttendanceToGrades,
  onNavigateTab,
  routeRombel,
  routeSubView,
  onNavigateClassRoute,
  isAdmin = true,
}) => {
  const accessCtx: AttendanceAccessContext = useMemo(
    () => ({
      isAdmin,
      currentUserUid,
      currentMember,
      school,
      schedules: Object.values(schedules),
    }),
    [isAdmin, currentUserUid, currentMember, school, schedules],
  );

  const canManageStructure = canManageClassStructureAndSchedules(accessCtx);
  const canOpenClassesPage = canAccessClassesPage(accessCtx);
  const homeroomRombels = useMemo(() => getHomeroomRombelsForUser(accessCtx), [accessCtx]);

  const initialProfiles = useMemo(
    () => sanitizeClassProfiles(school.classProfiles, school.homeroomTeachers),
    [school.classProfiles, school.homeroomTeachers],
  );

  const [profilesDraft, setProfilesDraft] = useState<Record<RombelId, ClassProfile>>(initialProfiles);
  const [assistantExpanded, setAssistantExpanded] = useState<Record<RombelId, boolean>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [gradeFilter, setGradeFilter] = useState<GradeLevel | 'ALL'>('ALL');
  const [newClassInput, setNewClassInput] = useState('');
  const [activeRombel, setActiveRombel] = useState<RombelId>(routeRombel || selectedRombel || '');
  const [detailMode, setDetailMode] = useState<ClassesDetailMode>(() =>
    routeSubView || (isAdmin ? 'settings' : 'subject_attendance'),
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [pendingDeleteRombel, setPendingDeleteRombel] = useState<RombelId | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    setProfilesDraft(sanitizeClassProfiles(school.classProfiles, school.homeroomTeachers));
    setAssistantExpanded({});
    setConfirmSaveOpen(false);
  }, [school.classProfiles, school.homeroomTeachers]);

  const studentRombels = useMemo(() => getSchoolRombelsFromStudents(students), [students]);

  // Build effective school snapshot using draft profiles so newly added classes appear immediately
  const draftSchoolSnapshot = useMemo(() => {
    const nextHomeroom: Record<RombelId, string> = {};
    for (const [rombel, profile] of Object.entries(profilesDraft)) {
      if (profile.homeroomTeacher.trim()) {
        nextHomeroom[rombel] = profile.homeroomTeacher.trim();
      }
    }
    return {
      ...school,
      homeroomTeachers: nextHomeroom,
      classProfiles: profilesDraft,
    };
  }, [school, profilesDraft]);

  const allSchoolRombelsRaw = useMemo(
    () => getEffectiveSchoolRombels(students, draftSchoolSnapshot),
    [students, draftSchoolSnapshot],
  );

  // Scoped strictly to rombels allowed for this user role
  const allClassRombels = useMemo(
    () => getAccessibleRombelsForClassesPage(accessCtx, allSchoolRombelsRaw),
    [accessCtx, allSchoolRombelsRaw],
  );

  useEffect(() => {
    if (allClassRombels.length === 0) {
      if (activeRombel !== '') setActiveRombel('');
      return;
    }
    if (activeRombel && allClassRombels.includes(activeRombel)) {
      return;
    }
    if (selectedRombel && allClassRombels.includes(selectedRombel)) {
      setActiveRombel(selectedRombel);
      return;
    }
    setActiveRombel(allClassRombels[0]);
  }, [allClassRombels, activeRombel, selectedRombel]);

  const allowedSubTabs = useMemo(
    () => getClassesSubTabsForRole(accessCtx, activeRombel),
    [accessCtx, activeRombel],
  );

  useEffect(() => {
    if (routeRombel && allClassRombels.includes(routeRombel) && routeRombel !== activeRombel) {
      setActiveRombel(routeRombel);
    }
  }, [routeRombel, allClassRombels, activeRombel]);

  useEffect(() => {
    if (routeSubView && allowedSubTabs.includes(routeSubView) && routeSubView !== detailMode) {
      setDetailMode(routeSubView);
    }
  }, [routeSubView, allowedSubTabs, detailMode]);

  useEffect(() => {
    if (allowedSubTabs.length > 0 && !allowedSubTabs.includes(detailMode)) {
      setDetailMode(allowedSubTabs[0]);
    }
  }, [allowedSubTabs, detailMode]);

  const isHomeroomOfActive = isHomeroomTeacherForRombel(accessCtx, activeRombel);
  const canEditActiveClassAttendance = canEditClassAttendance(accessCtx, activeRombel);

  const memberOptionsForHomeroom = useMemo(() => {
    const map = new Map<string, { uid: string; label: string; email?: string }>();
    for (const m of schoolMembers) {
      map.set(m.uid, {
        uid: m.uid,
        label: m.displayName || m.email || m.uid,
        email: m.email,
      });
    }
    for (const a of adminUsers) {
      if (!map.has(a.uid)) {
        map.set(a.uid, {
          uid: a.uid,
          label: a.displayName || a.email || a.uid,
          email: a.email,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.label.localeCompare(b.label, 'id', { sensitivity: 'base' }),
    );
  }, [schoolMembers, adminUsers]);

  const directorySummaries = useMemo(
    () =>
      computeClassDirectorySummaries({
        rombels: allClassRombels,
        students,
        subjects,
        grades,
        school: draftSchoolSnapshot,
        config,
        semester: selectedSemester,
      }),
    [allClassRombels, students, subjects, grades, draftSchoolSnapshot, config, selectedSemester],
  );

  const filteredSummaries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return directorySummaries.filter((item) => {
      if (gradeFilter !== 'ALL' && item.gradeLevel !== gradeFilter) return false;
      if (!q) return true;
      const haystack = [
        `kelas ${item.rombel}`,
        item.rombel,
        item.phaseLabel,
        item.profile.homeroomTeacher,
        item.profile.assistantTeacher || '',
        item.profile.assistantRole || '',
        item.profile.room || '',
        item.profile.notes || '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [directorySummaries, gradeFilter, searchQuery]);

  const activeSummary = useMemo(
    () => directorySummaries.find((s) => s.rombel === activeRombel) || null,
    [directorySummaries, activeRombel],
  );

  const activeProfile: ClassProfile | null = useMemo(() => {
    if (!activeRombel) return null;
    return (
      profilesDraft[activeRombel] ||
      normalizeClassProfile(activeRombel, undefined, school.homeroomTeachers?.[activeRombel])
    );
  }, [activeRombel, profilesDraft, school.homeroomTeachers]);

  const hasAssistantEnabled = useMemo(() => {
    if (!activeRombel || !activeProfile) return false;
    if (activeRombel in assistantExpanded) {
      return assistantExpanded[activeRombel];
    }
    return Boolean(
      activeProfile.assistantTeacher?.trim() ||
        activeProfile.assistantRole?.trim() ||
        activeProfile.assistantTeacherNip?.trim(),
    );
  }, [activeRombel, activeProfile, assistantExpanded]);

  const teacherNameSuggestions = useMemo(() => {
    const set = new Set<string>();
    for (const member of schoolMembers) {
      const name = member.displayName?.trim();
      if (name && !isEmailLike(name)) {
        set.add(formatTeacherNameWithTitles(name));
      }
    }
    for (const sub of subjects) {
      if (sub.teacherName?.trim() && !isEmailLike(sub.teacherName)) {
        set.add(formatTeacherNameWithTitles(sub.teacherName));
      }
      if (sub.gradeConfigs) {
        for (const cfg of Object.values(sub.gradeConfigs)) {
          if (cfg?.teacherName?.trim() && !isEmailLike(cfg.teacherName)) {
            set.add(formatTeacherNameWithTitles(cfg.teacherName));
          }
        }
      }
    }
    for (const profile of Object.values(profilesDraft)) {
      if (profile.homeroomTeacher?.trim()) {
        set.add(profile.homeroomTeacher.trim());
      }
      if (profile.assistantTeacher?.trim()) {
        set.add(profile.assistantTeacher.trim());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id', { sensitivity: 'base' }));
  }, [schoolMembers, subjects, profilesDraft]);

  const kpiStats = useMemo(() => {
    const totalClasses = directorySummaries.length;
    const totalStudents = students.length;
    const maleTotal = students.filter((s) => s.gender === 'L').length;
    const femaleTotal = students.filter((s) => s.gender === 'P').length;
    const filledHomeroom = directorySummaries.filter(
      (s) => s.profile.homeroomTeacher.trim().length > 0,
    ).length;
    const withAssistant = directorySummaries.filter(
      (s) => Boolean(s.profile.assistantTeacher?.trim()),
    ).length;
    return {
      totalClasses,
      totalStudents,
      maleTotal,
      femaleTotal,
      filledHomeroom,
      withAssistant,
    };
  }, [directorySummaries, students]);

  const missingPackageRombels = useMemo(
    () => STANDARD_ROMBEL_PACKAGE.filter((r) => !allClassRombels.includes(r)),
    [allClassRombels],
  );

  const isDirty = useMemo(
    () => !areProfilesEqual(profilesDraft, initialProfiles),
    [profilesDraft, initialProfiles],
  );

  const activeClassStudents = useMemo(() => {
    if (!activeRombel) return [];
    return sortStudentsAlphabetically(students.filter((s) => s.rombel === activeRombel));
  }, [students, activeRombel]);

  const activeClassSubjects = useMemo(() => {
    if (!activeRombel) return [];
    return getSubjectsForRombel(activeRombel, subjects).map((sub) =>
      resolveSubjectForRombel(sub, activeRombel),
    );
  }, [activeRombel, subjects]);

  const activeClassAttendanceDays = useMemo(() => {
    if (!activeRombel) return 0;
    return getClassAttendanceSessions(attendanceLogs, activeRombel, selectedSemester).length;
  }, [attendanceLogs, activeRombel, selectedSemester]);

  const activeAttendanceGradeLevel = (Number(activeRombel.charAt(0)) || 1) as GradeLevel;
  const activeAttendanceSuffix = activeRombel ? activeRombel.slice(1) : 'A';
  const activeAttendanceGradeRombels = useMemo(
    () => allClassRombels.filter((r) => Number(r.charAt(0)) === activeAttendanceGradeLevel),
    [allClassRombels, activeAttendanceGradeLevel],
  );

  const attendanceDaysByRombel = useMemo(() => {
    const map: Record<RombelId, number> = {};
    for (const sess of Object.values(attendanceLogs)) {
      if (sess.semester === selectedSemester) {
        map[sess.rombel] = (map[sess.rombel] || 0) + 1;
      }
    }
    return map;
  }, [attendanceLogs, selectedSemester]);

  const showError = (msg: string) => {
    setFormError(msg);
    setStatusMessage(null);
    notifyError(msg);
  };

  const showSuccess = (msg: string) => {
    setStatusMessage(msg);
    setFormError(null);
    notifySuccess(msg);
  };

  const selectClass = (rombel: RombelId) => {
    setActiveRombel(rombel);
    onChangeRombel(rombel);
    onNavigateClassRoute?.(rombel, detailMode);
    setFormError(null);
  };

  const changeDetailMode = (nextMode: ClassesDetailMode) => {
    setDetailMode(nextMode);
    if (activeRombel) {
      onNavigateClassRoute?.(activeRombel, nextMode);
    }
  };

  const updateActiveProfile = (patch: Partial<ClassProfile>) => {
    if (!activeRombel) return;
    setFormError(null);
    setStatusMessage(null);
    setProfilesDraft((prev) => {
      const current =
        prev[activeRombel] ||
        normalizeClassProfile(activeRombel, undefined, school.homeroomTeachers?.[activeRombel]);
      return {
        ...prev,
        [activeRombel]: {
          ...current,
          ...patch,
          rombel: activeRombel,
        },
      };
    });
  };

  const handleToggleAssistant = (enabled: boolean) => {
    if (!activeRombel) return;
    setAssistantExpanded((prev) => ({ ...prev, [activeRombel]: enabled }));
    if (!enabled) {
      updateActiveProfile({
        assistantTeacher: '',
        assistantRole: '',
        assistantTeacherNip: '',
      });
    }
  };

  const handleAddClass = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeRombelLabel(newClassInput);
    if (!normalized) {
      showError(
        'Format nama kelas tidak valid. Gunakan angka 1–6 diikuti huruf/angka (contoh: 1A, 1E, 4B).',
      );
      return;
    }
    if (allClassRombels.includes(normalized)) {
      showError(`Kelas ${normalized} sudah ada dalam daftar kelas sekolah.`);
      selectClass(normalized);
      return;
    }
    if (allClassRombels.length >= MAX_CLASSES) {
      showError(`Maksimal ${MAX_CLASSES} kelas yang dapat dikelola di satu sekolah.`);
      return;
    }
    setProfilesDraft((prev) => ({
      ...prev,
      [normalized]: normalizeClassProfile(normalized),
    }));
    setNewClassInput('');
    setGradeFilter('ALL');
    setSearchQuery('');
    setActiveRombel(normalized);
    onChangeRombel(normalized);
    showSuccess(
      `Kelas ${normalized} ditambahkan ke draf. Lengkapi Wali Kelas / ruang lalu klik Simpan Pengaturan Kelas.`,
    );
  };

  const handleAddPackage = () => {
    if (missingPackageRombels.length === 0) return;
    const availableSlots = Math.max(0, MAX_CLASSES - allClassRombels.length);
    const toAdd = missingPackageRombels.slice(0, availableSlots);
    if (toAdd.length === 0) {
      showError(`Maksimal ${MAX_CLASSES} kelas sudah tercapai.`);
      return;
    }
    setProfilesDraft((prev) => {
      const next = { ...prev };
      for (const r of toAdd) {
        if (!next[r]) {
          next[r] = normalizeClassProfile(r);
        }
      }
      return next;
    });
    setGradeFilter('ALL');
    setSearchQuery('');
    setActiveRombel(toAdd[0]);
    onChangeRombel(toAdd[0]);
    showSuccess(
      `${toAdd.length} kelas (${toAdd.join(', ')}) ditambahkan ke draf. Klik Simpan Pengaturan Kelas untuk menyimpan ke cloud.`,
    );
  };

  const handleResetDraft = () => {
    setProfilesDraft(sanitizeClassProfiles(school.classProfiles, school.homeroomTeachers));
    setAssistantExpanded({});
    setFormError(null);
    setStatusMessage('Perubahan draf dikembalikan ke data tersimpan terakhir.');
  };

  const handleRequestSave = () => {
    setFormError(null);
    setStatusMessage(null);
    if (!canManageStructure) {
      if (!activeRombel || !activeProfile || !isHomeroomOfActive) {
        showError('Anda tidak memiliki izin mengubah pengaturan kelas ini.');
        return;
      }
      setConfirmSaveOpen(true);
      return;
    }
    const normalizedEntries = Object.entries(profilesDraft);
    if (normalizedEntries.length > MAX_CLASSES) {
      showError(`Maksimal ${MAX_CLASSES} kelas yang dapat disimpan.`);
      return;
    }
    for (const [rombel, profile] of normalizedEntries) {
      const hasAssistantMeta = Boolean(
        profile.assistantRole?.trim() || profile.assistantTeacherNip?.trim(),
      );
      if (hasAssistantMeta && !profile.assistantTeacher?.trim()) {
        setActiveRombel(rombel);
        showError(
          `Nama Guru Pendamping wajib diisi pada Kelas ${rombel} jika peran atau NIP pendamping dicantumkan.`,
        );
        return;
      }
    }
    setConfirmSaveOpen(true);
  };

  const handleConfirmSave = async () => {
    setIsSaving(true);
    setFormError(null);
    try {
      if (!canManageStructure) {
        if (!activeRombel || !activeProfile || !onSaveClassSettingsOverride) {
          throw new Error('Tidak dapat menyimpan pengaturan operasional kelas.');
        }
        const cleanAssistant = activeProfile.assistantTeacher?.trim()
          ? formatTeacherNameWithTitles(activeProfile.assistantTeacher)
          : '';
        await onSaveClassSettingsOverride(activeRombel, {
          assistantTeacher: cleanAssistant,
          room: (activeProfile.room || '').trim(),
          capacity: activeProfile.capacity,
          notes: (activeProfile.notes || '').trim(),
        });
        setConfirmSaveOpen(false);
        showSuccess(`Pengaturan operasional Kelas ${activeRombel} berhasil disimpan.`);
        return;
      }

      const formattedProfiles: Record<RombelId, ClassProfile> = {};
      for (const [rombel, profile] of Object.entries(profilesDraft)) {
        const cleanHomeroom = profile.homeroomTeacher.trim()
          ? formatTeacherNameWithTitles(profile.homeroomTeacher)
          : '';
        const cleanAssistant = profile.assistantTeacher?.trim()
          ? formatTeacherNameWithTitles(profile.assistantTeacher)
          : '';
        formattedProfiles[rombel] = normalizeClassProfile(rombel, {
          ...profile,
          homeroomTeacher: cleanHomeroom,
          homeroomTeacherUid: profile.homeroomTeacherUid?.trim() || undefined,
          assistantTeacher: cleanAssistant,
        });
      }

      const nextHomeroomTeachers: Record<RombelId, string> = {};
      for (const [rombel, profile] of Object.entries(formattedProfiles)) {
        if (profile.homeroomTeacher.trim()) {
          nextHomeroomTeachers[rombel] = profile.homeroomTeacher.trim();
        }
      }

      const syncedSchool = syncHomeroomTeachersAndClassProfiles({
        ...school,
        homeroomTeachers: nextHomeroomTeachers,
        classProfiles: formattedProfiles,
      });

      await onSaveSchool(syncedSchool);
      setProfilesDraft(syncedSchool.classProfiles || {});
      setConfirmSaveOpen(false);
      showSuccess('Pengaturan kelas, wali kelas, dan guru pendamping berhasil disimpan.');
    } catch (error) {
      showError(`Gagal menyimpan pengaturan kelas: ${formatCloudErrorMessage(error)}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleRequestDeleteClass = (rombel: RombelId) => {
    const enrolledCount = students.filter((s) => s.rombel === rombel).length;
    if (enrolledCount > 0) {
      showError(
        `Kelas ${rombel} masih memiliki ${enrolledCount} siswa terdaftar. Pindahkan atau hapus siswa di menu Siswa terlebih dahulu sebelum menghapus kelas.`,
      );
      return;
    }
    setPendingDeleteRombel(rombel);
  };

  const handleConfirmDeleteClass = async () => {
    if (!pendingDeleteRombel) return;
    const target = pendingDeleteRombel;
    setIsDeleting(true);
    setFormError(null);
    try {
      const nextProfiles = { ...profilesDraft };
      delete nextProfiles[target];

      const nextHomeroomTeachers = { ...(school.homeroomTeachers || {}) };
      delete nextHomeroomTeachers[target];
      for (const [rombel, profile] of Object.entries(nextProfiles)) {
        if (profile.homeroomTeacher.trim()) {
          nextHomeroomTeachers[rombel] = profile.homeroomTeacher.trim();
        } else {
          delete nextHomeroomTeachers[rombel];
        }
      }

      const isSavedOnServer =
        Boolean(school.classProfiles?.[target]) || Boolean(school.homeroomTeachers?.[target]);

      if (isSavedOnServer) {
        const syncedSchool = syncHomeroomTeachersAndClassProfiles({
          ...school,
          homeroomTeachers: nextHomeroomTeachers,
          classProfiles: nextProfiles,
        });
        await onSaveSchool(syncedSchool);
        setProfilesDraft(syncedSchool.classProfiles || {});
      } else {
        setProfilesDraft(nextProfiles);
      }

      const remaining = Object.keys(nextProfiles)
        .concat(studentRombels)
        .filter((r) => r !== target)
        .sort(compareRombelIds);
      const fallback = remaining[0] || '';
      setActiveRombel(fallback);
      if (fallback) onChangeRombel(fallback);
      setPendingDeleteRombel(null);
      showSuccess(`Kelas ${target} berhasil dihapus.`);
    } catch (error) {
      showError(`Gagal menghapus kelas ${target}: ${formatCloudErrorMessage(error)}`);
    } finally {
      setIsDeleting(false);
    }
  };

  if (!canOpenClassesPage) {
    return (
      <div
        data-testid="classes-admin-only"
        className="bg-white border border-amber-200 rounded-xl px-5 py-8 text-center space-y-2"
      >
        <h2 className="text-base font-semibold text-slate-900">
          Akses Halaman Kelas Dibatasi
        </h2>
        <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
          Halaman Kelas hanya dapat diakses oleh Admin Sekolah, Wali Kelas yang ditetapkan, atau
          Guru Mata Pelajaran yang memiliki jadwal mengajar aktif.
        </p>
      </div>
    );
  }

  const accessibleStudentCount = students.filter((s) => allClassRombels.includes(s.rombel)).length;
  const activeClassSubjectAttendanceCount = Object.values(subjectAttendanceSessions).filter(
    (sess) => sess.rombel === activeRombel && sess.semester === selectedSemester,
  ).length;
  const myActiveScheduleCount = Object.values(schedules).filter(
    (sch) => sch.isActive && (!currentUserUid ? false : sch.teacherUid === currentUserUid),
  ).length;
  const pendingOfflineCount = offlineQueue.filter(
    (item) => item.status === 'pending_sync' || item.status === 'syncing',
  ).length;
  const conflictOfflineItems = offlineQueue.filter((item) => item.status === 'conflict');
  const rejectedOfflineItems = offlineQueue.filter((item) => item.status === 'rejected');
  const pendingClassOfflineCount = offlineQueue.filter(
    (item) =>
      item.kind === 'class' &&
      item.rombel === activeRombel &&
      (item.status === 'pending_sync' || item.status === 'conflict'),
  ).length;
  const teacherRoleSummaryLabel = (() => {
    if (canManageStructure) return 'Admin Sekolah';
    const isHomeroomAny = homeroomRombels.length > 0;
    const isSubjectAny = myActiveScheduleCount > 0;
    if (isHomeroomAny && isSubjectAny) return 'Wali Kelas & Guru Mapel';
    if (isHomeroomAny) return 'Wali Kelas';
    return 'Guru Mata Pelajaran';
  })();

  const formattedHomeroomPreview = activeProfile?.homeroomTeacher.trim()
    ? formatTeacherNameWithTitles(activeProfile.homeroomTeacher)
    : '';
  const showHomeroomSuggestion =
    Boolean(formattedHomeroomPreview) &&
    formattedHomeroomPreview !== activeProfile?.homeroomTeacher.trim();

  const formattedAssistantPreview = activeProfile?.assistantTeacher?.trim()
    ? formatTeacherNameWithTitles(activeProfile.assistantTeacher)
    : '';
  const showAssistantSuggestion =
    Boolean(formattedAssistantPreview) &&
    formattedAssistantPreview !== activeProfile?.assistantTeacher?.trim();

  return (
    <div className="space-y-6" data-testid="classes-view">
      <PageHeader
        title="Kelas & Kehadiran"
        description={
          canManageStructure
            ? 'Kelola struktur rombongan belajar, wali kelas, jadwal mengajar, absensi kelas harian, dan absensi mata pelajaran.'
            : 'Pantau kelas yang Anda ampu, isi absensi sesuai penugasan, dan kelola administrasi kelas binaan.'
        }
        meta={
          <>
            <StatusBadge tone="sky">{teacherRoleSummaryLabel}</StatusBadge>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="tabular-nums">TA {school.academicYear}</span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span>Semester {selectedSemester}</span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="tabular-nums">{allClassRombels.length} Kelas</span>
            {!isOnline && (
              <>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <StatusBadge tone="amber">Mode Offline</StatusBadge>
              </>
            )}
          </>
        }
        actions={
          onChangeSemester ? (
            <div
              className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs"
              role="group"
              aria-label="Pilih Semester Kelas"
            >
              {(['1', '2'] as const).map((sem) => {
                const active = selectedSemester === sem;
                return (
                  <button
                    key={sem}
                    type="button"
                    onClick={() => onChangeSemester(sem)}
                    className={`px-3 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-sky-800 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Semester {sem}
                  </button>
                );
              })}
            </div>
          ) : undefined
        }
      />

      {/* KPI Ringkas — Single-elevation metric strip */}
      <AnimatedSection
        delay={0.04}
        className="bg-white border border-slate-200/80 rounded-xl overflow-hidden"
      >
        {canManageStructure ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200/80">
            <div className="bg-white p-3.5 sm:p-4 lg:p-5 min-w-0 flex flex-col justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-medium text-slate-500 leading-snug">
                <Building2 className="w-3.5 h-3.5 text-sky-800 shrink-0" aria-hidden="true" />
                <span>Total Kelas / Rombel</span>
              </div>
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="text-xl sm:text-2xl font-bold text-slate-900 tabular-nums leading-none">
                  {kpiStats.totalClasses}
                </span>
                <span className="text-[11px] sm:text-xs text-slate-500 truncate">
                  {allClassRombels.length > 0
                    ? `${allClassRombels[0]}–${allClassRombels[allClassRombels.length - 1]}`
                    : 'Belum ada kelas'}
                </span>
              </div>
            </div>

            <div className="bg-white p-3.5 sm:p-4 lg:p-5 min-w-0 flex flex-col justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-medium text-slate-500 leading-snug">
                <Users className="w-3.5 h-3.5 text-sky-800 shrink-0" aria-hidden="true" />
                <span>Total Siswa Terdaftar</span>
              </div>
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="text-xl sm:text-2xl font-bold text-slate-900 tabular-nums leading-none">
                  {kpiStats.totalStudents}
                </span>
                <span className="text-[11px] sm:text-xs text-slate-500 tabular-nums truncate">
                  {kpiStats.maleTotal} L · {kpiStats.femaleTotal} P
                </span>
              </div>
            </div>

            <div className="bg-white p-3.5 sm:p-4 lg:p-5 min-w-0 flex flex-col justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-medium text-slate-500 leading-snug">
                <UserCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
                <span>Wali Kelas Terisi</span>
              </div>
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="text-xl sm:text-2xl font-bold text-slate-900 tabular-nums leading-none">
                  {kpiStats.filledHomeroom}
                  <span className="text-xs sm:text-sm font-medium text-slate-400">
                    /{kpiStats.totalClasses}
                  </span>
                </span>
                <span className="text-[11px] sm:text-xs text-slate-500 truncate">
                  {kpiStats.totalClasses === 0
                    ? '—'
                    : kpiStats.filledHomeroom === kpiStats.totalClasses
                      ? 'Lengkap'
                      : `${kpiStats.totalClasses - kpiStats.filledHomeroom} belum diisi`}
                </span>
              </div>
            </div>

            <div className="bg-white p-3.5 sm:p-4 lg:p-5 min-w-0 flex flex-col justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-medium text-slate-500 leading-snug">
                <UserPlus className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
                <span>Guru Pendamping Aktif</span>
              </div>
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="text-xl sm:text-2xl font-bold text-slate-900 tabular-nums leading-none">
                  {kpiStats.withAssistant}
                </span>
                <span className="text-[11px] sm:text-xs text-slate-500 truncate">
                  {kpiStats.withAssistant === 1 ? '1 kelas' : `${kpiStats.withAssistant} kelas`}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200/80">
            <div className="bg-white p-3.5 sm:p-4 min-w-0 flex flex-col justify-between gap-1.5">
              <span className="text-[11px] sm:text-xs font-medium text-slate-500">
                Kelas Diakses
              </span>
              <span className="text-lg sm:text-xl font-bold text-slate-900 tabular-nums">
                {allClassRombels.length} Kelas
              </span>
            </div>
            <div className="bg-white p-3.5 sm:p-4 min-w-0 flex flex-col justify-between gap-1.5">
              <span className="text-[11px] sm:text-xs font-medium text-slate-500">
                Siswa pada Kelas Anda
              </span>
              <span className="text-lg sm:text-xl font-bold text-slate-900 tabular-nums">
                {accessibleStudentCount}
              </span>
            </div>
            <div className="bg-white p-3.5 sm:p-4 min-w-0 flex flex-col justify-between gap-1.5">
              <span className="text-[11px] sm:text-xs font-medium text-slate-500">
                Peran Akses
              </span>
              <span className="text-sm sm:text-base font-semibold text-sky-900 truncate">
                {teacherRoleSummaryLabel}
              </span>
            </div>
            <div className="bg-white p-3.5 sm:p-4 min-w-0 flex flex-col justify-between gap-1.5">
              <span className="text-[11px] sm:text-xs font-medium text-slate-500">
                Jadwal Mengajar Aktif
              </span>
              <span className="text-lg sm:text-xl font-bold text-emerald-800 tabular-nums">
                {myActiveScheduleCount} Sesi
              </span>
            </div>
          </div>
        )}
      </AnimatedSection>

      {/* Banner Offline Sync / Antrean Draf Absensi */}
      {(!isOnline || offlineQueue.length > 0) && (
        <div
          data-testid="offline-queue-banner"
          className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 space-y-2.5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-start gap-2.5 min-w-0">
              <WifiOff className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="text-xs text-amber-950 leading-relaxed">
                <span className="font-semibold">
                  {!isOnline
                    ? 'Mode Offline — Perubahan absensi disimpan sebagai draf lokal.'
                    : 'Antrean Sinkronisasi Absensi Offline'}
                </span>
                {offlineQueue.length > 0 && (
                  <span className="ml-1.5 text-amber-900 tabular-nums">
                    ({pendingOfflineCount} menunggu
                    {conflictOfflineItems.length > 0 ? ` · ${conflictOfflineItems.length} konflik` : ''}
                    {rejectedOfflineItems.length > 0 ? ` · ${rejectedOfflineItems.length} ditolak` : ''}
                    )
                  </span>
                )}
              </div>
            </div>

            {onSyncOfflineQueue && offlineQueue.length > 0 && (
              <button
                type="button"
                disabled={isSyncingOffline || !isOnline}
                onClick={() => void onSyncOfflineQueue()}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-950 bg-white border border-amber-300 rounded-lg hover:bg-amber-100 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isSyncingOffline ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                {isSyncingOffline ? 'Menyinkronkan...' : 'Sinkronkan Sekarang'}
              </button>
            )}
          </div>

          {(conflictOfflineItems.length > 0 || rejectedOfflineItems.length > 0) && (
            <div className="space-y-1.5 pt-2 border-t border-amber-200/80">
              {[...conflictOfflineItems, ...rejectedOfflineItems].map((item) => (
                <div
                  key={item.queueId}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white/90 border border-amber-200 rounded-lg px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900">
                      {item.kind === 'class' ? 'Absensi Kelas' : 'Absensi Mapel'} {item.rombel} ·{' '}
                      {item.date}
                      <span
                        className={`ml-2 text-[11px] font-medium ${
                          item.status === 'conflict' ? 'text-amber-700' : 'text-rose-700'
                        }`}
                      >
                        ({item.status === 'conflict' ? 'Konflik Versi' : 'Ditolak Server'})
                      </span>
                    </div>
                    {item.statusReason && (
                      <p className="text-[11px] text-slate-600 mt-0.5">{item.statusReason}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {item.status === 'conflict' && onForceOverwriteOfflineItem && (
                      <button
                        type="button"
                        disabled={!isOnline || isSyncingOffline}
                        onClick={() => void onForceOverwriteOfflineItem(item.queueId)}
                        className="px-2.5 py-1 text-[11px] font-medium text-white bg-amber-700 rounded-md hover:bg-amber-800 disabled:opacity-50 whitespace-nowrap"
                      >
                        Timpa Server
                      </button>
                    )}
                    {onDiscardOfflineItem && (
                      <button
                        type="button"
                        onClick={() => onDiscardOfflineItem(item.queueId)}
                        className="px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-slate-100 border border-slate-300 rounded-md hover:bg-slate-200 whitespace-nowrap"
                      >
                        Buang Draf
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Master-Detail Layout (or Full-Width on Info / Attendance / Homeroom Settings) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        {/* Kolom Kiri: Tambah Kelas & Direktori (khusus Admin pada mode Pengaturan Kelas) */}
        {detailMode === 'settings' && canManageStructure && (
        <section className="lg:col-span-5 space-y-4">
          <AnimatedCard
            delay={0.04}
            className="bg-white border border-slate-200/80 rounded-xl overflow-hidden"
          >
            <div className="p-4 sm:p-5 border-b border-slate-200 space-y-3.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-base sm:text-[17px] font-semibold text-slate-900 leading-snug">
                    Daftar Kelas &amp; Rombel
                  </h2>
                  <p className="text-xs sm:text-[13px] text-slate-500 mt-0.5 leading-relaxed">
                    Tambah rombel baru lalu pilih kelas untuk mengatur wali kelas, pendamping, dan
                    ruang.
                  </p>
                </div>
                {missingPackageRombels.length > 0 && (
                  <button
                    type="button"
                    onClick={handleAddPackage}
                    data-testid="add-package-rombels-btn"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-sky-900 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 whitespace-nowrap shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    Buat Paket 1A–6A
                  </button>
                )}
              </div>

              {/* Form Tambah Kelas */}
              <form onSubmit={handleAddClass} className="flex items-stretch gap-2">
                <label htmlFor="new-class-input" className="sr-only">
                  Nama Kelas atau Rombel Baru
                </label>
                <input
                  id="new-class-input"
                  data-testid="new-class-input"
                  type="text"
                  maxLength={12}
                  value={newClassInput}
                  onChange={(e) => setNewClassInput(e.target.value)}
                  placeholder="Tambah kelas baru (cth: 1A, 1E, 4B)..."
                  className="flex-1 min-w-0 h-10 sm:h-9 px-3 text-xs sm:text-sm bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                />
                <button
                  type="submit"
                  data-testid="add-class-btn"
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 h-10 sm:h-9 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  Tambah Kelas
                </button>
              </form>

              {/* Pencarian & Filter Tingkat */}
              <div className="space-y-2.5">
                <div className="relative">
                  <Search
                    className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    aria-label="Cari kelas, wali kelas, pendamping, atau ruang"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari kelas, wali kelas, pendamping, ruang..."
                    className="w-full h-9 pl-8 pr-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-700"
                  />
                </div>

                <div
                  role="group"
                  aria-label="Filter Tingkat Kelas"
                  className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto"
                >
                  {GRADE_FILTERS.map((lvl) => {
                    const isActive = gradeFilter === lvl;
                    return (
                      <button
                        key={String(lvl)}
                        type="button"
                        onClick={() => setGradeFilter(lvl)}
                        className={`flex-1 min-w-[44px] px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                          isActive
                            ? 'bg-white text-slate-900 shadow-xs font-semibold'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {lvl === 'ALL' ? 'Semua' : `Kls ${lvl}`}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Daftar Kelas */}
            <div className="divide-y divide-slate-200 max-h-[540px] overflow-y-auto">
              {filteredSummaries.length === 0 ? (
                <div className="px-4 py-10 text-center space-y-2">
                  <p className="text-xs sm:text-sm font-medium text-slate-700">
                    {allClassRombels.length === 0
                      ? 'Belum ada kelas terdaftar.'
                      : 'Tidak ada kelas yang sesuai dengan pencarian/filter.'}
                  </p>
                  <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
                    {allClassRombels.length === 0
                      ? 'Ketik nama kelas di atas (misal 1A) atau klik "Buat Paket 1A–6A" untuk memulai.'
                      : 'Ubah kata kunci pencarian atau pilih filter "Semua".'}
                  </p>
                </div>
              ) : (
                filteredSummaries.map((item) => {
                  const isSelected = item.rombel === activeRombel;
                  const homeroomText = item.profile.homeroomTeacher.trim() || 'Wali belum diisi';
                  const assistantText = item.profile.assistantTeacher?.trim();
                  const roomText = item.profile.room?.trim();

                  return (
                    <button
                      key={item.rombel}
                      type="button"
                      data-testid={`class-item-${item.rombel}`}
                      onClick={() => selectClass(item.rombel)}
                      className={`w-full text-left px-4 py-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-700 ${
                        isSelected
                          ? 'bg-sky-50/90'
                          : 'bg-white hover:bg-slate-50/80'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0 flex items-baseline gap-2">
                          <span
                            className={`text-sm font-bold ${
                              isSelected ? 'text-sky-950' : 'text-slate-900'
                            }`}
                          >
                            Kelas {item.rombel}
                          </span>
                          <span className="text-[11px] text-slate-500 truncate">
                            {item.phaseLabel}
                          </span>
                        </div>
                        <span className="font-mono text-xs font-semibold tabular-nums text-slate-700 shrink-0">
                          {item.totalStudents}
                          {item.profile.capacity ? `/${item.profile.capacity}` : ''} siswa
                        </span>
                      </div>

                      <div className="mt-1 text-xs text-slate-700 truncate">
                        Wali:{' '}
                        <span
                          className={
                            item.profile.homeroomTeacher.trim()
                              ? 'font-medium text-slate-900'
                              : 'text-slate-400'
                          }
                        >
                          {homeroomText}
                        </span>
                      </div>

                      {(assistantText || roomText || (attendanceDaysByRombel[item.rombel] ?? 0) > 0) && (
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                          {assistantText && (
                            <span className="text-sky-800 font-medium truncate max-w-full">
                              Pendamping: {assistantText}
                              {item.profile.assistantRole ? ` (${item.profile.assistantRole})` : ''}
                            </span>
                          )}
                          {assistantText && roomText && (
                            <span className="text-slate-300" aria-hidden="true">
                              ·
                            </span>
                          )}
                          {roomText && <span className="truncate">Ruang: {roomText}</span>}
                          {(assistantText || roomText) &&
                            (attendanceDaysByRombel[item.rombel] ?? 0) > 0 && (
                              <span className="text-slate-300" aria-hidden="true">
                                ·
                              </span>
                            )}
                          {(attendanceDaysByRombel[item.rombel] ?? 0) > 0 && (
                            <span className="text-emerald-800 font-medium tabular-nums">
                              Absen: {attendanceDaysByRombel[item.rombel]} hari
                            </span>
                          )}
                        </div>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </AnimatedCard>
        </section>
        )}

        {/* Kolom Kanan (atau Full-Width): Detail Kelas, Absensi Kelas, Absensi Mapel, Pengaturan */}
        <section
          className={`${
            detailMode === 'settings' && canManageStructure ? 'lg:col-span-7' : 'lg:col-span-12'
          } space-y-4`}
        >
          <AnimatedCard
            delay={0.08}
            className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-5"
          >
            {!activeRombel || !activeProfile || !activeSummary ? (
              <div className="py-14 text-center space-y-2.5">
                <div className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200 text-slate-500 flex items-center justify-center mx-auto">
                  <DoorOpen className="w-5 h-5" aria-hidden="true" />
                </div>
                <h3 className="text-base font-semibold text-slate-900">
                  {canManageStructure
                    ? 'Pilih atau Tambah Kelas Terlebih Dahulu'
                    : 'Belum Ada Kelas yang Ditugaskan'}
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
                  {canManageStructure
                    ? 'Tambahkan kelas baru di panel kiri atau pilih rombel yang sudah ada untuk mengatur wali kelas, guru pendamping, jadwal mengajar, ruang, dan kapasitas.'
                    : 'Hubungi Admin Sekolah untuk menetapkan kelas wali atau jadwal mengajar aktif bagi akun Anda.'}
                </p>
              </div>
            ) : (
              <>
                {/* Header Detail Kelas */}
                <div className="space-y-3.5 pb-4 border-b border-slate-200">
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3.5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                        <h2 className="text-base sm:text-lg font-bold text-slate-900">
                          {detailMode === 'info'
                            ? `Informasi Kelas & Siswa ${activeRombel}`
                            : detailMode === 'class_attendance'
                              ? `Absensi Kelas ${activeRombel}`
                              : detailMode === 'subject_attendance'
                                ? `Absensi Mata Pelajaran ${activeRombel}`
                                : `Pengaturan Kelas ${activeRombel}`}
                        </h2>
                        {detailMode === 'settings' && isDirty && (
                          <span className="text-xs font-medium text-amber-700">
                            · Perubahan belum disimpan
                          </span>
                        )}
                      </div>
                      <p className="mt-2 grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-x-3 gap-y-1.5 text-xs sm:text-[13px] text-slate-600 leading-relaxed tabular-nums">
                        {activeProfile.referenceCode && (
                          <ReferenceCodeBadge
                            code={activeProfile.referenceCode}
                            label="Kode Rombel"
                            size="xs"
                          />
                        )}
                        {activeProfile.gradeLevelCode && (
                          <ReferenceCodeBadge
                            code={activeProfile.gradeLevelCode}
                            label="Kode Tingkat"
                            size="xs"
                            copyable={false}
                          />
                        )}
                        <span className="font-medium text-slate-800">
                          {activeSummary.phaseLabel}
                        </span>
                        <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span>
                          <strong className="font-medium text-slate-800">
                            {activeSummary.totalStudents} Siswa
                          </strong>{' '}
                          <span className="text-slate-500">
                            ({activeSummary.maleCount} L, {activeSummary.femaleCount} P)
                          </span>
                        </span>
                        <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span>{activeSummary.subjectCount} Mapel</span>
                        {activeSummary.averageScore !== null && (
                          <>
                            <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                              ·
                            </span>
                            <span>
                              Rata-rata{' '}
                              <strong className="font-semibold text-slate-800">
                                {activeSummary.averageScore}
                              </strong>
                            </span>
                          </>
                        )}
                        {activeProfile.homeroomTeacher.trim() && (
                          <>
                            <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                              ·
                            </span>
                            <span className="col-span-2 sm:col-span-1 truncate">
                              Wali:{' '}
                              <strong className="font-medium text-slate-800">
                                {activeProfile.homeroomTeacher.trim()}
                              </strong>
                            </span>
                          </>
                        )}
                      </p>
                    </div>

                    {onNavigateTab && (canManageStructure || isHomeroomOfActive) && (
                      <div className="grid grid-cols-3 lg:flex lg:items-center gap-2 w-full lg:w-auto shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onChangeRombel(activeRombel);
                            onNavigateTab('gradebook');
                          }}
                          className="inline-flex items-center justify-center gap-1.5 min-h-[40px] lg:min-h-0 lg:h-9 px-2 sm:px-3 text-xs font-medium text-sky-900 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 whitespace-nowrap"
                        >
                          <span>Input Nilai</span>
                          <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        </button>
                        {canManageStructure && (
                          <button
                            type="button"
                            onClick={() => {
                              onChangeRombel(activeRombel);
                              onNavigateTab('students');
                            }}
                            className="inline-flex items-center justify-center gap-1.5 min-h-[40px] lg:min-h-0 lg:h-9 px-2 sm:px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                          >
                            <span>Siswa</span>
                            <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            onChangeRombel(activeRombel);
                            onNavigateTab('rapor');
                          }}
                          className="inline-flex items-center justify-center gap-1.5 min-h-[40px] lg:min-h-0 lg:h-9 px-2 sm:px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                        >
                          <span>Rapor PDF</span>
                          <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Role-scoped Sub-Tab Switcher + Quick Rombel Switcher */}
                  <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
                    <div
                      role="tablist"
                      aria-label="Menu detail kelas"
                      className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-full xl:w-auto"
                    >
                      {allowedSubTabs.includes('info') && (
                        <button
                          type="button"
                          role="tab"
                          aria-selected={detailMode === 'info'}
                          data-testid="class-mode-info-btn"
                          onClick={() => changeDetailMode('info')}
                          className={`relative inline-flex items-center justify-center gap-1.5 min-h-[38px] xl:min-h-0 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                            detailMode === 'info'
                              ? 'text-slate-900 font-semibold'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {detailMode === 'info' && (
                            <SlidingTabIndicator layoutId="classes-detail-tab-indicator" />
                          )}
                          <span className="relative z-10 inline-flex items-center gap-1.5">
                            <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>Info &amp; Siswa</span>
                          </span>
                        </button>
                      )}
                      {allowedSubTabs.includes('class_attendance') && (
                        <button
                          type="button"
                          role="tab"
                          aria-selected={detailMode === 'class_attendance'}
                          data-testid="class-mode-class-attendance-btn"
                          onClick={() => changeDetailMode('class_attendance')}
                          className={`relative inline-flex items-center justify-center gap-1.5 min-h-[38px] xl:min-h-0 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap tabular-nums ${
                            detailMode === 'class_attendance'
                              ? 'text-slate-900 font-semibold'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {detailMode === 'class_attendance' && (
                            <SlidingTabIndicator layoutId="classes-detail-tab-indicator" />
                          )}
                          <span className="relative z-10 inline-flex items-center gap-1.5">
                            <CalendarCheck2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>Absensi Kelas ({activeClassAttendanceDays})</span>
                          </span>
                        </button>
                      )}
                      {allowedSubTabs.includes('subject_attendance') && (
                        <button
                          type="button"
                          role="tab"
                          aria-selected={detailMode === 'subject_attendance'}
                          data-testid="class-mode-subject-attendance-btn"
                          onClick={() => changeDetailMode('subject_attendance')}
                          className={`relative inline-flex items-center justify-center gap-1.5 min-h-[38px] xl:min-h-0 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap tabular-nums ${
                            detailMode === 'subject_attendance'
                              ? 'text-slate-900 font-semibold'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {detailMode === 'subject_attendance' && (
                            <SlidingTabIndicator layoutId="classes-detail-tab-indicator" />
                          )}
                          <span className="relative z-10 inline-flex items-center gap-1.5">
                            <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>Absensi Mapel ({activeClassSubjectAttendanceCount})</span>
                          </span>
                        </button>
                      )}
                      {allowedSubTabs.includes('settings') && (
                        <button
                          type="button"
                          role="tab"
                          aria-selected={detailMode === 'settings'}
                          data-testid="class-mode-settings-btn"
                          onClick={() => changeDetailMode('settings')}
                          className={`relative inline-flex items-center justify-center gap-1.5 min-h-[38px] xl:min-h-0 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                            detailMode === 'settings'
                              ? 'text-slate-900 font-semibold'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {detailMode === 'settings' && (
                            <SlidingTabIndicator layoutId="classes-detail-tab-indicator" />
                          )}
                          <span className="relative z-10 inline-flex items-center gap-1.5">
                            <Settings2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>Pengaturan Kelas</span>
                          </span>
                        </button>
                      )}
                    </div>

                    {!(detailMode === 'settings' && canManageStructure) &&
                      allClassRombels.length > 0 && (
                        canManageStructure ? (
                          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 w-full xl:w-auto">
                            <div
                              role="group"
                              aria-label="Tingkat Kelas"
                              className="grid grid-cols-3 sm:grid-cols-6 xl:inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-full sm:w-auto"
                            >
                              {GRADE_LEVELS.map((lvl) => {
                                const rombelsInGrade = allClassRombels.filter(
                                  (r) => Number(r.charAt(0)) === lvl,
                                );
                                const hasClasses = rombelsInGrade.length > 0;
                                const targetRombel = rombelsInGrade.includes(
                                  `${lvl}${activeAttendanceSuffix}`,
                                )
                                  ? `${lvl}${activeAttendanceSuffix}`
                                  : rombelsInGrade[0];
                                return (
                                  <button
                                    key={lvl}
                                    type="button"
                                    disabled={!hasClasses}
                                    onClick={() => targetRombel && selectClass(targetRombel)}
                                    className={`min-h-[36px] xl:min-h-0 flex items-center justify-center px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                                      activeAttendanceGradeLevel === lvl
                                        ? 'bg-white text-slate-900 shadow-sm'
                                        : hasClasses
                                          ? 'text-slate-600 hover:text-slate-900'
                                          : 'text-slate-400 opacity-45 cursor-not-allowed'
                                    }`}
                                  >
                                    Kelas {lvl}
                                  </button>
                                );
                              })}
                            </div>
                            {activeAttendanceGradeRombels.length > 0 && (
                              <div
                                role="group"
                                aria-label="Pilih kelas"
                                className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-full sm:w-auto"
                              >
                                {activeAttendanceGradeRombels.map((rombelId) => {
                                  const isCurrent = rombelId === activeRombel;
                                  return (
                                    <button
                                      key={rombelId}
                                      type="button"
                                      onClick={() => selectClass(rombelId)}
                                      className={`min-h-[36px] xl:min-h-0 flex items-center justify-center px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                                        isCurrent
                                          ? 'bg-sky-800 text-white'
                                          : 'text-slate-700 hover:bg-white/70'
                                      }`}
                                    >
                                      {rombelId}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        ) : (
                          <div
                            role="group"
                            aria-label="Pilih kelas yang Anda akses"
                            className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg"
                          >
                            {allClassRombels.map((rombelId) => {
                              const isCurrent = rombelId === activeRombel;
                              return (
                                <button
                                  key={rombelId}
                                  type="button"
                                  onClick={() => selectClass(rombelId)}
                                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                                    isCurrent
                                      ? 'bg-sky-800 text-white'
                                      : 'text-slate-700 hover:bg-white/70'
                                  }`}
                                >
                                  Kelas {rombelId}
                                </button>
                              );
                            })}
                          </div>
                        )
                      )}
                  </div>
                </div>

                <AnimatedTabPanel panelKey={detailMode} className="space-y-5">
                {detailMode === 'info' && (
                  <div className="space-y-5" data-testid="class-info-panel">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70">
                        <div className="text-[11px] font-medium text-slate-500">Wali Kelas</div>
                        <div className="mt-1 text-sm font-semibold text-slate-900 truncate">
                          {activeProfile.homeroomTeacher.trim() || 'Belum ditentukan'}
                        </div>
                        {activeProfile.homeroomTeacherNip && (
                          <div className="text-[11px] font-mono text-slate-500 mt-0.5 truncate">
                            NIP {activeProfile.homeroomTeacherNip}
                          </div>
                        )}
                      </div>
                      <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70">
                        <div className="text-[11px] font-medium text-slate-500">
                          Guru Pendamping
                        </div>
                        <div className="mt-1 text-sm font-semibold text-slate-900 truncate">
                          {activeProfile.assistantTeacher?.trim() || 'Tidak ada'}
                        </div>
                        {activeProfile.assistantRole && (
                          <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                            {activeProfile.assistantRole}
                          </div>
                        )}
                      </div>
                      <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70">
                        <div className="text-[11px] font-medium text-slate-500">
                          Ruang / Kapasitas
                        </div>
                        <div className="mt-1 text-sm font-semibold text-slate-900 truncate">
                          {activeProfile.room?.trim() || 'Belum diatur'}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                          {activeSummary.totalStudents}
                          {activeProfile.capacity ? `/${activeProfile.capacity}` : ''} siswa
                        </div>
                      </div>
                      <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70">
                        <div className="text-[11px] font-medium text-slate-500">
                          Sesi Absensi Semester {selectedSemester}
                        </div>
                        <div className="mt-1 text-sm font-semibold text-slate-900 tabular-nums">
                          {activeClassAttendanceDays} Kelas · {activeClassSubjectAttendanceCount}{' '}
                          Mapel
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Data tersimpan terpisah
                        </div>
                      </div>
                    </div>

                    {activeProfile.notes?.trim() && (
                      <div className="px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 leading-relaxed">
                        <span className="font-semibold text-slate-900">Catatan Kelas: </span>
                        {activeProfile.notes}
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Mata Pelajaran & Guru Pengampu */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                            <BookOpen className="w-3.5 h-3.5 text-sky-800" aria-hidden="true" />
                            Mapel &amp; Guru Pengampu ({activeClassSubjects.length})
                          </h4>
                          {onNavigateTab && canManageStructure && (
                            <button
                              type="button"
                              onClick={() => {
                                onChangeRombel(activeRombel);
                                onNavigateTab('subjects');
                              }}
                              className="text-[11px] font-medium text-sky-800 hover:underline whitespace-nowrap"
                            >
                              Atur Mapel
                            </button>
                          )}
                        </div>
                        <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-[300px] overflow-y-auto">
                          {activeClassSubjects.length === 0 ? (
                            <div className="px-3 py-4 text-center text-xs text-slate-500">
                              Belum ada mata pelajaran aktif di kelas {activeRombel}.
                            </div>
                          ) : (
                            activeClassSubjects.map((sub) => (
                              <div
                                key={sub.id}
                                className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <div className="font-medium text-slate-900 truncate">
                                    {sub.code} — {sub.shortName}
                                  </div>
                                  <div className="text-[11px] text-slate-500 truncate">
                                    {sub.teacherName?.trim() || 'Guru mapel belum diisi'}
                                  </div>
                                </div>
                                <span className="font-mono text-[11px] text-slate-500 shrink-0 tabular-nums">
                                  {sub.tpCount} TP
                                </span>
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                      {/* Daftar Siswa */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                            <Users className="w-3.5 h-3.5 text-sky-800" aria-hidden="true" />
                            Daftar Siswa Kelas {activeRombel} ({activeClassStudents.length})
                          </h4>
                          {onNavigateTab && canManageStructure && (
                            <button
                              type="button"
                              onClick={() => {
                                onChangeRombel(activeRombel);
                                onNavigateTab('students');
                              }}
                              className="text-[11px] font-medium text-sky-800 hover:underline whitespace-nowrap"
                            >
                              Kelola Siswa
                            </button>
                          )}
                        </div>
                        <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-[300px] overflow-y-auto">
                          {activeClassStudents.length === 0 ? (
                            <div className="px-3 py-4 text-center text-xs text-slate-500">
                              Belum ada siswa terdaftar di kelas {activeRombel}.
                            </div>
                          ) : (
                            activeClassStudents.map((st, idx) => (
                              <div
                                key={st.id}
                                className="px-3 py-1.5 flex items-center justify-between gap-2 text-xs"
                              >
                                <div className="min-w-0 flex items-center gap-2">
                                  <span className="font-mono text-[11px] text-slate-400 tabular-nums w-5 shrink-0">
                                    {idx + 1}.
                                  </span>
                                  <span className="font-medium text-slate-800 truncate">
                                    {st.name}
                                  </span>
                                </div>
                                <span className="font-mono text-[11px] text-slate-500 shrink-0 tabular-nums">
                                  {st.gender} · {st.nis}
                                </span>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {detailMode === 'class_attendance' && allowedSubTabs.includes('class_attendance') && (
                  <ClassAttendancePanel
                    rombel={activeRombel}
                    semester={selectedSemester}
                    students={activeClassStudents}
                    subjects={subjects}
                    grades={grades}
                    config={config}
                    schoolName={school.schoolName}
                    academicYear={school.academicYear}
                    attendanceLogs={attendanceLogs}
                    canEdit={canEditActiveClassAttendance}
                    pendingOfflineCount={pendingClassOfflineCount}
                    onChangeSemester={onChangeSemester}
                    onSaveAttendanceSession={
                      onSaveAttendanceSession || (async () => {})
                    }
                    onDeleteAttendanceSession={
                      onDeleteAttendanceSession || (async () => {})
                    }
                    onApplyAttendanceToGrades={onApplyAttendanceToGrades}
                    onNavigateTab={onNavigateTab}
                  />
                )}

                {detailMode === 'subject_attendance' &&
                  allowedSubTabs.includes('subject_attendance') && (
                    <SubjectAttendancePanel
                      rombel={activeRombel}
                      allAccessibleRombels={allClassRombels}
                      semester={selectedSemester}
                      academicYear={school.academicYear}
                      schoolName={school.schoolName}
                      students={activeClassStudents}
                      allStudents={students}
                      subjects={subjects}
                      schedules={schedules}
                      subjectAttendanceSessions={subjectAttendanceSessions}
                      attendanceAuditLogs={attendanceAuditLogs}
                      offlineQueue={offlineQueue}
                      accessCtx={accessCtx}
                      onChangeSemester={onChangeSemester}
                      onSaveSubjectAttendanceSession={
                        onSaveSubjectAttendanceSession || (async () => {})
                      }
                      onSetSubjectAttendanceLock={onSetSubjectAttendanceLock}
                      onDeleteSubjectAttendanceSession={onDeleteSubjectAttendanceSession}
                      onLoadAuditLogs={onLoadAuditLogs}
                    />
                  )}

                {detailMode === 'settings' && allowedSubTabs.includes('settings') && (
                  <>

                {/* Datalist Saran Nama Guru */}
                <datalist id="cls-teacher-suggestions">
                  {teacherNameSuggestions.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>

                <datalist id="cls-assistant-role-suggestions">
                  <option value="Asisten Wali Kelas" />
                  <option value="Guru Pendamping Khusus (GPK)" />
                  <option value="Guru Pendamping ABK" />
                  <option value="Guru Magang / PPL" />
                </datalist>

                {/* Bagian 1: Wali Kelas */}
                <div className="space-y-3">
                  <div>
                    <h3 className="text-xs sm:text-[13px] font-semibold text-slate-900">
                      1. Wali Kelas Utama
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                      {canManageStructure
                        ? `Tautkan akun guru (UID) sebagai wali kelas agar hak akses Absensi Kelas & Pengaturan Operasional Kelas ${activeRombel} otomatis aktif.`
                        : `Anda dapat mengubah data operasional kelas (pendamping, ruang, kapasitas, catatan). Penetapan Wali Kelas dan penghapusan kelas hanya dilakukan oleh Admin.`}
                    </p>
                  </div>

                  {canManageStructure ? (
                    <div className="space-y-3">
                      <div>
                        <label
                          htmlFor="cls-homeroom-uid"
                          className="block text-xs font-medium text-slate-700 mb-1.5"
                        >
                          Akun Wali Kelas (Pengikatan Hak Akses UID)
                        </label>
                        <select
                          id="cls-homeroom-uid"
                          data-testid="class-homeroom-uid-select"
                          value={activeProfile.homeroomTeacherUid || ''}
                          onChange={(e) => {
                            const nextUid = e.target.value;
                            const found = memberOptionsForHomeroom.find((m) => m.uid === nextUid);
                            const patch: Partial<ClassProfile> = {
                              homeroomTeacherUid: nextUid || undefined,
                            };
                            if (found && !activeProfile.homeroomTeacher.trim()) {
                              patch.homeroomTeacher = found.label;
                            }
                            updateActiveProfile(patch);
                          }}
                          className="w-full h-10 sm:h-9 px-3 text-xs sm:text-sm bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                        >
                          <option value="">-- Belum ditautkan ke akun guru --</option>
                          {memberOptionsForHomeroom.map((opt) => (
                            <option key={opt.uid} value={opt.uid}>
                              {opt.label}
                              {opt.email ? ` (${opt.email})` : ''}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                        <div className="sm:col-span-8">
                          <label
                            htmlFor="cls-homeroom"
                            className="block text-xs font-medium text-slate-700 mb-1.5"
                          >
                            Nama &amp; Gelar Wali Kelas
                          </label>
                          <input
                            id="cls-homeroom"
                            data-testid="class-homeroom-input"
                            type="text"
                            list="cls-teacher-suggestions"
                            maxLength={100}
                            value={activeProfile.homeroomTeacher}
                            onChange={(e) =>
                              updateActiveProfile({ homeroomTeacher: e.target.value })
                            }
                            placeholder="Contoh: Siti Aminah, S.Pd."
                            className="w-full h-10 sm:h-9 px-3 text-sm bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                          />
                          {showHomeroomSuggestion && (
                            <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-sky-900 bg-sky-50 border border-sky-200 rounded-md px-2.5 py-1">
                              <span className="truncate">
                                Format gelar: <strong>{formattedHomeroomPreview}</strong>
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  updateActiveProfile({
                                    homeroomTeacher: formattedHomeroomPreview,
                                  })
                                }
                                className="font-semibold underline hover:text-sky-950 whitespace-nowrap shrink-0"
                              >
                                Terapkan
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="sm:col-span-4">
                          <label
                            htmlFor="cls-homeroom-nip"
                            className="block text-xs font-medium text-slate-700 mb-1.5"
                          >
                            NIP Wali Kelas (Opsional)
                          </label>
                          <input
                            id="cls-homeroom-nip"
                            data-testid="class-homeroom-nip-input"
                            type="text"
                            maxLength={40}
                            value={activeProfile.homeroomTeacherNip || ''}
                            onChange={(e) =>
                              updateActiveProfile({ homeroomTeacherNip: e.target.value })
                            }
                            placeholder="19850101..."
                            className="w-full h-10 sm:h-9 px-3 text-sm font-mono bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                          />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="px-3.5 py-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
                      <div className="font-semibold text-slate-900">
                        {activeProfile.homeroomTeacher.trim() || 'Wali kelas belum diisi'}
                      </div>
                      {activeProfile.homeroomTeacherNip && (
                        <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                          NIP {activeProfile.homeroomTeacherNip}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Bagian 2: Guru Pendamping / Asisten */}
                <div className="pt-4 border-t border-slate-200 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-xs sm:text-[13px] font-semibold text-slate-900">
                        2. Guru Pendamping / Asisten Kelas (Jika Ada)
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                        Opsional untuk kelas paralel, Guru Pendamping Khusus (GPK), atau asisten
                        mengajar di kelas ini.
                      </p>
                    </div>
                  </div>

                  <label
                    htmlFor="cls-has-assistant"
                    className="inline-flex items-center gap-2.5 text-xs sm:text-[13px] font-medium text-slate-800 cursor-pointer select-none"
                  >
                    <input
                      id="cls-has-assistant"
                      data-testid="class-has-assistant-toggle"
                      type="checkbox"
                      checked={hasAssistantEnabled}
                      onChange={(e) => handleToggleAssistant(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 text-sky-800 focus:ring-sky-700"
                    />
                    <span>Kelas {activeRombel} memiliki Guru Pendamping / Asisten</span>
                  </label>

                  {hasAssistantEnabled && (
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-1">
                      <div className="sm:col-span-6">
                        <label
                          htmlFor="cls-assistant"
                          className="block text-xs font-medium text-slate-700 mb-1.5"
                        >
                          Nama &amp; Gelar Pendamping
                        </label>
                        <input
                          id="cls-assistant"
                          data-testid="class-assistant-input"
                          type="text"
                          list="cls-teacher-suggestions"
                          maxLength={100}
                          value={activeProfile.assistantTeacher || ''}
                          onChange={(e) =>
                            updateActiveProfile({ assistantTeacher: e.target.value })
                          }
                          placeholder="Contoh: Rahma Putri, S.Pd."
                          className="w-full h-10 sm:h-9 px-3 text-sm bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                        />
                        {showAssistantSuggestion && (
                          <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-sky-900 bg-sky-50 border border-sky-200 rounded-md px-2.5 py-1">
                            <span className="truncate">
                              Format gelar: <strong>{formattedAssistantPreview}</strong>
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                updateActiveProfile({
                                  assistantTeacher: formattedAssistantPreview,
                                })
                              }
                              className="font-semibold underline hover:text-sky-950 whitespace-nowrap shrink-0"
                            >
                              Terapkan
                            </button>
                          </div>
                        )}
                      </div>

                      {canManageStructure && (
                        <>
                          <div className="sm:col-span-6">
                            <label
                              htmlFor="cls-assistant-role"
                              className="block text-xs font-medium text-slate-700 mb-1.5"
                            >
                              Peran / Tugas Pendamping
                            </label>
                            <input
                              id="cls-assistant-role"
                              data-testid="class-assistant-role-input"
                              type="text"
                              list="cls-assistant-role-suggestions"
                              maxLength={60}
                              value={activeProfile.assistantRole || ''}
                              onChange={(e) =>
                                updateActiveProfile({ assistantRole: e.target.value })
                              }
                              placeholder="Asisten Wali Kelas / GPK"
                              className="w-full h-10 sm:h-9 px-3 text-sm bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                            />
                          </div>

                          <div className="sm:col-span-6">
                            <label
                              htmlFor="cls-assistant-nip"
                              className="block text-xs font-medium text-slate-700 mb-1.5"
                            >
                              NIP Pendamping (Opsional)
                            </label>
                            <input
                              id="cls-assistant-nip"
                              type="text"
                              maxLength={40}
                              value={activeProfile.assistantTeacherNip || ''}
                              onChange={(e) =>
                                updateActiveProfile({ assistantTeacherNip: e.target.value })
                              }
                              placeholder="NIP / NUPTK (opsional)"
                              className="w-full h-10 sm:h-9 px-3 text-sm font-mono bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                            />
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>

                {/* Bagian 3: Ruang, Kapasitas & Catatan */}
                <div className="pt-4 border-t border-slate-200 space-y-3">
                  <div>
                    <h3 className="text-xs sm:text-[13px] font-semibold text-slate-900">
                      3. Ruang Belajar, Kapasitas &amp; Catatan Kelas
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                      Catat lokasi ruang kelas, daya tampung siswa maksimal, dan keterangan khusus
                      kelas ini.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-7">
                      <label
                        htmlFor="cls-room"
                        className="block text-xs font-medium text-slate-700 mb-1.5"
                      >
                        Nama / Lokasi Ruang Kelas
                      </label>
                      <input
                        id="cls-room"
                        data-testid="class-room-input"
                        type="text"
                        maxLength={60}
                        value={activeProfile.room || ''}
                        onChange={(e) => updateActiveProfile({ room: e.target.value })}
                        placeholder="Contoh: Gedung A · Ruang 01"
                        className="w-full h-10 sm:h-9 px-3 text-sm bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                      />
                    </div>

                    <div className="sm:col-span-5">
                      <label
                        htmlFor="cls-capacity"
                        className="block text-xs font-medium text-slate-700 mb-1.5"
                      >
                        Daya Tampung / Kapasitas (Siswa)
                      </label>
                      <input
                        id="cls-capacity"
                        data-testid="class-capacity-input"
                        type="number"
                        min={1}
                        max={100}
                        value={activeProfile.capacity ?? ''}
                        onChange={(e) => {
                          const raw = e.target.value;
                          if (raw === '') {
                            updateActiveProfile({ capacity: undefined });
                            return;
                          }
                          const num = Math.max(1, Math.min(100, Math.round(Number(raw) || 1)));
                          updateActiveProfile({ capacity: num });
                        }}
                        placeholder="Contoh: 28"
                        className="w-full h-10 sm:h-9 px-3 text-sm font-mono tabular-nums bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                      />
                      {activeProfile.capacity !== undefined && activeProfile.capacity > 0 && (
                        <div className="mt-1.5 space-y-1">
                          <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                            <span>
                              Terisi {activeSummary.totalStudents}/{activeProfile.capacity} kursi
                            </span>
                            <span
                              className={
                                activeSummary.totalStudents > activeProfile.capacity
                                  ? 'font-semibold text-rose-700'
                                  : 'font-semibold text-slate-700'
                              }
                            >
                              {Math.round(
                                (activeSummary.totalStudents / activeProfile.capacity) * 100,
                              )}
                              %
                            </span>
                          </div>
                          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full transition-all ${
                                activeSummary.totalStudents > activeProfile.capacity
                                  ? 'bg-rose-600'
                                  : 'bg-sky-700'
                              }`}
                              style={{
                                width: `${Math.min(
                                  100,
                                  Math.round(
                                    (activeSummary.totalStudents / activeProfile.capacity) * 100,
                                  ),
                                )}%`,
                              }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="cls-notes"
                        className="text-xs font-medium text-slate-700"
                      >
                        Catatan / Keterangan Tambahan (Opsional)
                      </label>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {(activeProfile.notes || '').length}/300
                      </span>
                    </div>
                    <textarea
                      id="cls-notes"
                      data-testid="class-notes-input"
                      rows={2}
                      maxLength={300}
                      value={activeProfile.notes || ''}
                      onChange={(e) => updateActiveProfile({ notes: e.target.value })}
                      placeholder="Contoh: Fokus pendampingan literasi dasar, jadwal piket ruang, atau catatan koordinasi wali kelas..."
                      className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700 resize-y"
                    />
                  </div>
                </div>

                {/* Banners & Tombol Aksi */}
                <div className="pt-4 border-t border-slate-200 space-y-3">
                  <AnimatedBanner show={Boolean(formError)} bannerKey="classes-error">
                    <div
                      role="alert"
                      className="bg-rose-50 border border-rose-200 text-rose-900 px-3 py-2 rounded-lg text-xs font-medium"
                    >
                      {formError}
                    </div>
                  </AnimatedBanner>

                  <AnimatedBanner show={Boolean(statusMessage)} bannerKey="classes-status">
                    <div
                      role="status"
                      className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-3 py-2 rounded-lg text-xs font-medium"
                    >
                      {statusMessage}
                    </div>
                  </AnimatedBanner>

                  <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {canManageStructure && (
                        <button
                          type="button"
                          data-testid="delete-class-btn"
                          onClick={() => handleRequestDeleteClass(activeRombel)}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 whitespace-nowrap shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Hapus Kelas {activeRombel}
                        </button>
                      )}

                      {isDirty && (
                        <button
                          type="button"
                          onClick={handleResetDraft}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
                        >
                          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                          Reset Draf
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      data-testid="save-classes-btn"
                      disabled={!isDirty || isSaving}
                      onClick={handleRequestSave}
                      className="w-full sm:w-auto min-h-[42px] sm:min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap shrink-0"
                    >
                      <Save className="w-3.5 h-3.5" aria-hidden="true" />
                      {isSaving
                        ? 'Menyimpan...'
                        : canManageStructure
                          ? 'Simpan Pengaturan Kelas'
                          : 'Simpan Pengaturan Operasional'}
                    </button>
                  </div>
                </div>

                {/* Bagian 4: Jadwal Mengajar Guru (Khusus Admin) */}
                {canManageStructure && onSaveSchedule && onDeleteSchedule && (
                  <div className="pt-5 border-t border-slate-200">
                    <TeachingScheduleManager
                      rombels={allClassRombels}
                      subjects={subjects}
                      schoolMembers={schoolMembers}
                      adminUsers={adminUsers}
                      schedules={schedules}
                      defaultRombel={activeRombel}
                      defaultSemester={selectedSemester}
                      academicYear={school.academicYear}
                      onSaveSchedule={onSaveSchedule}
                      onDeleteSchedule={onDeleteSchedule}
                    />
                  </div>
                )}
                  </>
                )}
                </AnimatedTabPanel>
              </>
            )}
          </AnimatedCard>
        </section>
      </div>

      {/* Confirm Save Modal */}
      <ConfirmModal
        isOpen={confirmSaveOpen}
        title={
          canManageStructure
            ? 'Simpan Pengaturan Kelas?'
            : `Simpan Pengaturan Operasional Kelas ${activeRombel}?`
        }
        description={
          canManageStructure ? (
            <span>
              Perubahan data kelas, wali kelas, guru pendamping, ruang, dan kapasitas untuk{' '}
              <strong>{allClassRombels.length} kelas</strong> akan disimpan dan disinkronkan ke
              halaman Pengaturan serta Rapor PDF.
            </span>
          ) : (
            <span>
              Perubahan data pendamping, ruang, kapasitas, dan catatan operasional untuk{' '}
              <strong>Kelas {activeRombel}</strong> akan disimpan.
            </span>
          )
        }
        variant="success"
        confirmLabel={
          canManageStructure
            ? 'Ya, Simpan Pengaturan Kelas'
            : 'Ya, Simpan Pengaturan Operasional'
        }
        isProcessing={isSaving}
        confirmTestId="confirm-save-classes-btn"
        onCancel={() => {
          if (!isSaving) setConfirmSaveOpen(false);
        }}
        onConfirm={handleConfirmSave}
      />

      {/* Confirm Delete Class Modal */}
      <ConfirmModal
        isOpen={Boolean(pendingDeleteRombel)}
        title={`Hapus Kelas ${pendingDeleteRombel || ''}?`}
        description={
          <span>
            Data pengaturan kelas, wali kelas, dan pendamping untuk{' '}
            <strong>Kelas {pendingDeleteRombel}</strong> akan dihapus dari direktori kelas sekolah.
          </span>
        }
        variant="danger"
        confirmLabel={`Ya, Hapus Kelas ${pendingDeleteRombel || ''}`}
        isProcessing={isDeleting}
        confirmTestId="confirm-delete-class-btn"
        onCancel={() => {
          if (!isDeleting) setPendingDeleteRombel(null);
        }}
        onConfirm={handleConfirmDeleteClass}
      />
    </div>
  );
};
