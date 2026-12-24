import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Calculator,
  Check,
  ChevronRight,
  Copy,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { ConfirmModal } from '../../shared/components/ConfirmModal';
import {
  AccessDeniedState,
  AnimatedBanner,
  AnimatedSection,
  AnimatedTabPanel,
  BTN_SECONDARY,
  PageHeader,
  ReferenceCodeAutoField,
  ReferenceCodeBadge,
  SlidingTabIndicator,
  StatusBadge,
} from '../../shared/components';
import { SubjectScheduleEditorSection } from './SubjectScheduleEditorSection';
import { TeachingAssignmentManagerPanel } from './TeachingAssignmentManagerPanel';
import { GradingMethodSettingsPanel } from './GradingMethodSettingsPanel';
import { LegacyMigrationCard } from '../settings/LegacyMigrationCard';
import type {
  AdminUserRecord,
  AssignmentLearningPlan,
  GradeLevel,
  GradingConfig,
  RombelId,
  SchoolMemberRecord,
  SchoolProfile,
  Semester,
  Student,
  StudentSubjectGrade,
  SubjectGradeConfig,
  SubjectGradingMethodConfig,
  SubjectGroup,
  SubjectInfo,
  TeachingAssignment,
  TeachingAssignmentHistoryEntry,
  TeachingAssignmentStatus,
  TeachingSchedule,
} from '../../types/rapor';
import {
  checkMasterSubjectDependencies,
  findDuplicateMasterSubject,
  findDuplicateSubjectFieldGroups,
  getCanonicalSubjectField,
} from '../../utils/teachingAssignments';
import {
  ALL_ROMBELS,
  canDeleteSubject,
  canManageSubject,
  clampKktpCount,
  clampSlmCount,
  clampSubjectKkm,
  clampTpCount,
  compareRombelIds,
  DEFAULT_GRADING_CONFIG,
  DEFAULT_SUBJECT_KKM,
  filterSubjectsByQuery,
  formatSubjectRombelsSummary,
  formatSubjectTpSlmSummary,
  getEffectiveRombelsForSubject,
  getSubjectActiveGrades,
  getSubjectTeacherSearchNames,
  normalizeTpKktpCounts,
  normalizeTpKktpLabels,
  resolveSubjectForRombel,
  resolveSubjectKkm,
  SUBJECTS,
} from '../../utils/grading';
import {
  formatTeacherNameWithTitles,
  loadRememberedTeacherName,
  resolveAutoTeacherName,
  saveRememberedTeacherName,
} from '../../utils/teacherName';
import { formatCloudErrorMessage } from '../../services/raporStorage';
import { notifyError, notifySuccess } from '../../utils/notifications';
import { capitalizeSubjectName } from '../../utils/subjectName';

interface SubjectSetupPageProps {
  subjects: SubjectInfo[];
  allExistingSubjectIds?: string[];
  availableRombels?: RombelId[];
  isTeacherSignedIn: boolean;
  isAdmin?: boolean;
  currentMember?: SchoolMemberRecord | null;
  currentUserUid?: string;
  teacherName?: string | null;
  schedules?: Record<string, TeachingSchedule>;
  students?: Student[];
  grades?: Record<string, StudentSubjectGrade>;
  school?: SchoolProfile;
  schoolConfig?: GradingConfig;
  teachingAssignments?: Record<string, TeachingAssignment>;
  teachingAssignmentHistory?: TeachingAssignmentHistoryEntry[];
  learningPlans?: Record<string, AssignmentLearningPlan>;
  schoolMembers?: SchoolMemberRecord[];
  adminUsers?: AdminUserRecord[];
  defaultSemester?: Semester;
  academicYear?: string;
  onSaveSchedule?: (schedule: Omit<TeachingSchedule, 'id'> & { id?: string }) => Promise<void>;
  onDeleteSchedule?: (scheduleId: string) => Promise<void>;
  onSaveTeachingAssignment?: (
    assignment: Omit<TeachingAssignment, 'id' | 'assignedByUid' | 'assignedByName'> & {
      id?: string;
    },
  ) => Promise<TeachingAssignment>;
  onUpdateTeachingAssignmentStatus?: (
    assignmentId: string,
    nextStatus: TeachingAssignmentStatus,
    endDate?: string,
  ) => Promise<void>;
  onSaveSchoolSettings?: (nextSchool: SchoolProfile, nextConfig: GradingConfig) => Promise<void>;
  onBackToGradebook: () => void;
  onSaveSubjects: (nextSubjects: SubjectInfo[]) => Promise<void> | void;
}

const SUBJECT_GROUP_OPTIONS: Array<{ value: SubjectGroup; label: string }> = [
  { value: 'Wajib', label: 'Mata Pelajaran Wajib' },
  { value: 'Pilihan', label: 'Mata Pelajaran Pilihan' },
  { value: 'Muatan Lokal', label: 'Muatan Lokal' },
  { value: 'Ekstrakurikuler', label: 'Ekstrakurikuler' },
];

const GRADE_LEVELS: GradeLevel[] = [1, 2, 3, 4, 5, 6];

function createUniqueSubjectId(name: string, existingIds: Set<string>): string {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 24) || 'mapel';
  const suffix = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8) || '0'}`;
  const availableBaseLength = Math.max(1, 32 - suffix.length - 1);
  const candidateBase = base.slice(0, availableBaseLength);
  let candidate = `${candidateBase}_${suffix}`;
  let counter = 2;
  while (existingIds.has(candidate)) {
    const counterSuffix = `_${counter++}`;
    candidate = `${candidateBase.slice(0, 32 - suffix.length - counterSuffix.length - 1)}_${suffix}${counterSuffix}`;
  }
  return candidate;
}

function buildShortCode(name: string, fallbackIndex: number): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0);
  if (words.length >= 2) {
    return words
      .slice(0, 4)
      .map((w) => w[0].toUpperCase())
      .join('');
  }
  if (words.length === 1) {
    return words[0].slice(0, 4).toUpperCase();
  }
  return `MP${fallbackIndex + 1}`;
}

function buildFullGradeConfigs(subject: SubjectInfo): Record<GradeLevel, SubjectGradeConfig> {
  const map = {} as Record<GradeLevel, SubjectGradeConfig>;
  for (const lvl of GRADE_LEVELS) {
    const resolved = resolveSubjectForRombel(subject, lvl);
    const explicitTeacher = subject.gradeConfigs?.[lvl]?.teacherName?.trim() || '';
    const tpKktpCounts = normalizeTpKktpCounts(resolved.tpKktpCounts, resolved.tpCount);
    map[lvl] = {
      tpCount: resolved.tpCount,
      slmCount: resolved.slmCount,
      tpLabels: [...resolved.tpLabels],
      tpKktpCounts,
      tpKktpLabels: normalizeTpKktpLabels(resolved.tpKktpLabels, resolved.tpCount, tpKktpCounts),
      teacherName: explicitTeacher,
    };
  }
  return map;
}

function cloneOwnedSubjects(
  subjects: SubjectInfo[],
  effectivePoolRombels: RombelId[],
  isAdmin: boolean,
  currentMember?: SchoolMemberRecord | null,
  currentUserUid?: string,
): SubjectInfo[] {
  const ownedSubjects = isAdmin
    ? subjects
    : subjects.filter((s) => canManageSubject(s, false, currentMember, currentUserUid));
  return ownedSubjects.map((s) => {
    const tpCount = clampTpCount(s.tpCount);
    const tpKktpCounts = normalizeTpKktpCounts(s.tpKktpCounts, tpCount);
    return {
      ...s,
      teacherName: s.teacherName?.trim() || '',
      kkm: clampSubjectKkm(s.kkm, DEFAULT_SUBJECT_KKM),
      rombels: [...getEffectiveRombelsForSubject(s, effectivePoolRombels)],
      tpCount,
      slmCount: clampSlmCount(s.slmCount),
      tpLabels: [...(s.tpLabels || [])],
      tpKktpCounts,
      tpKktpLabels: normalizeTpKktpLabels(s.tpKktpLabels, tpCount, tpKktpCounts),
      gradeConfigs: buildFullGradeConfigs(s),
    };
  });
}

export const SubjectSetupPage: React.FC<SubjectSetupPageProps> = ({
  subjects,
  allExistingSubjectIds = [],
  availableRombels,
  isTeacherSignedIn,
  isAdmin = false,
  currentMember = null,
  currentUserUid,
  teacherName,
  schedules = {},
  students = [],
  grades = {},
  school,
  schoolConfig = DEFAULT_GRADING_CONFIG,
  teachingAssignments = {},
  teachingAssignmentHistory = [],
  learningPlans = {},
  schoolMembers = [],
  adminUsers = [],
  defaultSemester = '1',
  academicYear = '2025/2026',
  onSaveSchedule,
  onDeleteSchedule,
  onSaveTeachingAssignment,
  onUpdateTeachingAssignmentStatus,
  onSaveSchoolSettings,
  onBackToGradebook,
  onSaveSubjects,
}) => {
  const [activeCatalogTab, setActiveCatalogTab] = useState<
    'master' | 'assignments' | 'grading_methods'
  >('master');
  const [assignmentSubjectFilter, setAssignmentSubjectFilter] = useState<string>('ALL');
  const effectivePoolRombels = useMemo(
    () =>
      availableRombels && availableRombels.length > 0
        ? [...availableRombels].sort(compareRombelIds)
        : ALL_ROMBELS,
    [availableRombels],
  );

  const [drafts, setDrafts] = useState<SubjectInfo[]>(() =>
    cloneOwnedSubjects(subjects, effectivePoolRombels, isAdmin, currentMember, currentUserUid),
  );
  const [selectedId, setSelectedId] = useState<string>(() => drafts[0]?.id || '');
  const [activeConfigGrade, setActiveConfigGrade] = useState<GradeLevel>(() =>
    drafts[0] ? getSubjectActiveGrades(drafts[0])[0] || 1 : 1,
  );
  const [isDirty, setIsDirty] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saveSuccessNotice, setSaveSuccessNotice] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [confirmSaveList, setConfirmSaveList] = useState<SubjectInfo[] | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const manuallyClearedTeacherIdsRef = useRef<Set<string>>(new Set());
  const listContainerRef = useRef<HTMLDivElement>(null);
  const selectedIdRef = useRef<string>(selectedId);
  selectedIdRef.current = selectedId;

  const rememberedTeacherName = useMemo(
    () => (isTeacherSignedIn ? loadRememberedTeacherName(currentUserUid) : ''),
    [isTeacherSignedIn, currentUserUid, subjects],
  );

  const autoTeacherName = useMemo(
    () =>
      resolveAutoTeacherName({
        isTeacherSignedIn,
        isAdmin,
        currentUserUid,
        accountDisplayName: teacherName,
        savedSubjects: subjects,
        draftSubjects: drafts,
        rememberedName: rememberedTeacherName,
      }),
    [
      isTeacherSignedIn,
      isAdmin,
      currentUserUid,
      teacherName,
      subjects,
      drafts,
      rememberedTeacherName,
    ],
  );

  // Reset drafts immediately if authenticated account or admin role changes
  useEffect(() => {
    const cloned = cloneOwnedSubjects(
      subjects,
      effectivePoolRombels,
      isAdmin,
      currentMember,
      currentUserUid,
    );
    setDrafts(cloned);
    setSelectedId(cloned[0]?.id || '');
    setActiveConfigGrade(cloned[0] ? getSubjectActiveGrades(cloned[0])[0] || 1 : 1);
    setIsDirty(false);
    setConfirmSaveList(null);
    setPendingDeleteId(null);
    setFormError(null);
    setSaveSuccessNotice(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUserUid, isAdmin]);

  // Sync incoming cloud/workspace subjects cleanly when user has no unsaved edits
  useEffect(() => {
    if (isDirty) return;
    const cloned = cloneOwnedSubjects(
      subjects,
      effectivePoolRombels,
      isAdmin,
      currentMember,
      currentUserUid,
    );
    setDrafts(cloned);
    if (cloned.length === 0) {
      setSelectedId('');
      setActiveConfigGrade(1);
    } else if (!cloned.some((item) => item.id === selectedIdRef.current)) {
      setSelectedId(cloned[0].id);
      setActiveConfigGrade(getSubjectActiveGrades(cloned[0])[0] || 1);
    }
  }, [subjects, effectivePoolRombels, isAdmin, currentMember, currentUserUid, isDirty]);

  // Auto-fill teacher name for signed-in users who already have created/assigned subjects
  useEffect(() => {
    if (!isTeacherSignedIn || !autoTeacherName || drafts.length === 0) return;
    setDrafts((prev) => {
      let changed = false;
      const next = prev.map((item) => {
        const isOwnedByUser = isAdmin
          ? !item.authorId || item.authorId === currentUserUid
          : canManageSubject(item, false, currentMember, currentUserUid);
        if (
          isOwnedByUser &&
          !item.teacherName?.trim() &&
          !manuallyClearedTeacherIdsRef.current.has(item.id)
        ) {
          changed = true;
          return {
            ...item,
            teacherName: autoTeacherName,
          };
        }
        return item;
      });
      return changed ? next : prev;
    });
  }, [isTeacherSignedIn, autoTeacherName, isAdmin, currentMember, currentUserUid, drafts.length]);

  const activeDraft = useMemo(
    () => drafts.find((d) => d.id === selectedId) || drafts[0] || null,
    [drafts, selectedId],
  );

  const filteredDrafts = useMemo(
    () => filterSubjectsByQuery(drafts, searchQuery),
    [drafts, searchQuery],
  );

  const activeGradeConfig: SubjectGradeConfig = useMemo(() => {
    if (!activeDraft) {
      return {
        tpCount: 4,
        slmCount: 2,
        tpLabels: [
          'Tujuan Pembelajaran 1',
          'Tujuan Pembelajaran 2',
          'Tujuan Pembelajaran 3',
          'Tujuan Pembelajaran 4',
        ],
        tpKktpCounts: [1, 1, 1, 1],
        tpKktpLabels: {},
        teacherName: '',
      };
    }
    const existing = activeDraft.gradeConfigs?.[activeConfigGrade];
    if (existing) {
      const tpKktpCounts = normalizeTpKktpCounts(existing.tpKktpCounts, existing.tpCount);
      return {
        ...existing,
        tpKktpCounts,
        tpKktpLabels: normalizeTpKktpLabels(
          existing.tpKktpLabels,
          existing.tpCount,
          tpKktpCounts,
          activeDraft.tpKktpLabels,
        ),
      };
    }
    const resolved = resolveSubjectForRombel(activeDraft, activeConfigGrade);
    const tpKktpCounts = normalizeTpKktpCounts(resolved.tpKktpCounts, resolved.tpCount);
    return {
      tpCount: resolved.tpCount,
      slmCount: resolved.slmCount,
      tpLabels: [...resolved.tpLabels],
      tpKktpCounts,
      tpKktpLabels: normalizeTpKktpLabels(resolved.tpKktpLabels, resolved.tpCount, tpKktpCounts),
      teacherName: '',
    };
  }, [activeDraft, activeConfigGrade]);

  const markModified = () => {
    setIsDirty(true);
    setFormError(null);
    setSaveSuccessNotice(null);
    setConfirmSaveList(null);
  };

  const handleSelectSubject = (item: SubjectInfo) => {
    setSelectedId(item.id);
    const activeGrades = getSubjectActiveGrades(item);
    setActiveConfigGrade(activeGrades[0] || 1);
    setFormError(null);
  };

  const updateActiveDraft = (updater: (prev: SubjectInfo) => SubjectInfo) => {
    if (!activeDraft) return;
    markModified();
    setDrafts((prev) => prev.map((item) => (item.id === activeDraft.id ? updater(item) : item)));
  };

  const updateActiveGradeConfig = (
    updater: (prevCfg: SubjectGradeConfig) => SubjectGradeConfig,
  ) => {
    updateActiveDraft((prev) => {
      const fullConfigs = buildFullGradeConfigs(prev);
      const nextCfg = updater(fullConfigs[activeConfigGrade]);
      return {
        ...prev,
        gradeConfigs: {
          ...fullConfigs,
          [activeConfigGrade]: nextCfg,
        },
      };
    });
  };

  const handleAddSubject = () => {
    const existingIds = new Set([...allExistingSubjectIds, ...drafts.map((d) => d.id)]);
    const idx = drafts.length;
    const defaultName = `Mata Pelajaran ${idx + 1}`;
    const newId = createUniqueSubjectId(`mapel_${idx + 1}`, existingIds);
    const defaultTpLabels = [
      'Tujuan Pembelajaran 1',
      'Tujuan Pembelajaran 2',
      'Tujuan Pembelajaran 3',
      'Tujuan Pembelajaran 4',
    ];
    const baseTeacher = isTeacherSignedIn ? autoTeacherName : '';
    const newSubject: SubjectInfo = {
      id: newId,
      code: `MP${idx + 1}`,
      name: defaultName,
      shortName: defaultName,
      teacherName: baseTeacher,
      kkm: DEFAULT_SUBJECT_KKM,
      ...(currentUserUid ? { authorId: currentUserUid } : {}),
      rombels: [],
      tpCount: 4,
      slmCount: 2,
      tpLabels: defaultTpLabels,
      tpKktpCounts: [1, 1, 1, 1],
    };
    newSubject.gradeConfigs = buildFullGradeConfigs(newSubject);
    setDrafts((prev) => [...prev, newSubject]);
    setSelectedId(newId);
    setActiveConfigGrade(1);
    setSearchQuery('');
    markModified();
    requestAnimationFrame(() => {
      if (listContainerRef.current) {
        listContainerRef.current.scrollTop = listContainerRef.current.scrollHeight;
      }
    });
  };

  const handleStartCustomList = () => {
    const existingIds = new Set([...allExistingSubjectIds, ...drafts.map((d) => d.id)]);
    const newId = createUniqueSubjectId('mapel_1', existingIds);
    const defaultTpLabels = [
      'Tujuan Pembelajaran 1',
      'Tujuan Pembelajaran 2',
      'Tujuan Pembelajaran 3',
      'Tujuan Pembelajaran 4',
    ];
    const baseTeacher = isTeacherSignedIn ? autoTeacherName : '';
    const starter: SubjectInfo = {
      id: newId,
      code: 'MP1',
      name: '',
      shortName: '',
      teacherName: baseTeacher,
      kkm: DEFAULT_SUBJECT_KKM,
      ...(currentUserUid ? { authorId: currentUserUid } : {}),
      rombels: [],
      tpCount: 4,
      slmCount: 2,
      tpLabels: defaultTpLabels,
      tpKktpCounts: [1, 1, 1, 1],
    };
    starter.gradeConfigs = buildFullGradeConfigs(starter);
    setDrafts([starter]);
    setSelectedId(starter.id);
    setActiveConfigGrade(1);
    setSearchQuery('');
    markModified();
  };

  const handleLoadDefaultSubjects = () => {
    const takenIds = new Set(
      isAdmin ? [] : allExistingSubjectIds.filter((id) => !drafts.some((d) => d.id === id)),
    );
    const seeded = SUBJECTS.map((s) => {
      const alreadyOwned = drafts.some(
        (draft) => draft.id === s.id && draft.authorId === currentUserUid,
      );
      const uniqueId =
        isAdmin && !takenIds.has(s.id)
          ? s.id
          : alreadyOwned
            ? s.id
            : createUniqueSubjectId(s.id, takenIds);
      takenIds.add(uniqueId);
      const item: SubjectInfo = {
        ...s,
        id: uniqueId,
        teacherName: isTeacherSignedIn ? autoTeacherName : '',
        kkm: clampSubjectKkm(s.kkm, DEFAULT_SUBJECT_KKM),
        ...(currentUserUid ? { authorId: currentUserUid } : {}),
        rombels: [...getEffectiveRombelsForSubject(s, effectivePoolRombels)],
        tpLabels: [...s.tpLabels],
      };
      item.gradeConfigs = buildFullGradeConfigs(item);
      return item;
    });
    setDrafts(seeded);
    if (seeded[0]) {
      setSelectedId(seeded[0].id);
      setActiveConfigGrade(getSubjectActiveGrades(seeded[0])[0] || 1);
    }
    setSearchQuery('');
    markModified();
  };

  const handleConfirmDeleteSubject = (id: string) => {
    const dep = checkMasterSubjectDependencies(id, {
      assignments: Object.values(teachingAssignments),
      grades,
      schedules,
      learningPlans,
    });
    if (dep.hasDependencies) {
      // Soft-deactivate instead of hard-deleting to preserve academic history
      setDrafts((prev) =>
        prev.map((d) => (d.id === id ? { ...d, isActive: false } : d)),
      );
      setPendingDeleteId(null);
      markModified();
      notifySuccess(
        'Mata pelajaran dinonaktifkan (tidak dihapus permanen) demi menjaga riwayat penugasan & nilai. Klik Simpan untuk menerapkan.',
      );
      return;
    }
    const next = drafts.filter((d) => d.id !== id);
    setDrafts(next);
    setPendingDeleteId(null);
    if (selectedId === id) {
      if (next[0]) {
        setSelectedId(next[0].id);
        setActiveConfigGrade(getSubjectActiveGrades(next[0])[0] || 1);
      } else {
        setSelectedId('');
      }
    }
    markModified();
  };

  const handleResetDrafts = () => {
    const resetList = cloneOwnedSubjects(
      subjects,
      effectivePoolRombels,
      isAdmin,
      currentMember,
      currentUserUid,
    );
    setDrafts(resetList);
    setSelectedId(resetList[0]?.id || '');
    setActiveConfigGrade(resetList[0] ? getSubjectActiveGrades(resetList[0])[0] || 1 : 1);
    setPendingDeleteId(null);
    setConfirmSaveList(null);
    setFormError(null);
    setSaveSuccessNotice(null);
    setSearchQuery('');
    setIsDirty(false);
  };

  const toggleGradeLevel = (grade: GradeLevel) => {
    if (!activeDraft) return;
    const gradeRombels = effectivePoolRombels.filter((r) => Number(r.charAt(0)) === grade);
    if (gradeRombels.length === 0) return;
    const current = activeDraft.rombels || [];
    const allSelected = gradeRombels.every((r) => current.includes(r));
    const nextRombels = allSelected
      ? current.filter((r) => !gradeRombels.includes(r))
      : Array.from(new Set([...current, ...gradeRombels])).sort(compareRombelIds);
    updateActiveDraft((prev) => ({
      ...prev,
      rombels: nextRombels,
      grades: undefined,
      minGrade: undefined,
    }));
    if (!allSelected) {
      setActiveConfigGrade(grade);
    }
  };

  const toggleSingleRombel = (rombel: RombelId) => {
    if (!activeDraft) return;
    const current = activeDraft.rombels || [];
    const exists = current.includes(rombel);
    const nextRombels = exists
      ? current.filter((r) => r !== rombel)
      : Array.from(new Set([...current, rombel])).sort(compareRombelIds);
    updateActiveDraft((prev) => ({
      ...prev,
      rombels: nextRombels,
      grades: undefined,
      minGrade: undefined,
    }));
    if (!exists) {
      setActiveConfigGrade(Number(rombel.charAt(0)) as GradeLevel);
    }
  };

  const handleChangeTpCount = (nextVal: number) => {
    const count = clampTpCount(nextVal);
    updateActiveGradeConfig((prevCfg) => {
      const nextLabels = Array.from({ length: count }, (_, idx) => {
        return prevCfg.tpLabels[idx] || `Tujuan Pembelajaran ${idx + 1}`;
      });
      const nextKktpCounts = normalizeTpKktpCounts(prevCfg.tpKktpCounts, count);
      const nextKktpLabels = normalizeTpKktpLabels(prevCfg.tpKktpLabels, count, nextKktpCounts);
      return {
        ...prevCfg,
        tpCount: count,
        tpLabels: nextLabels,
        tpKktpCounts: nextKktpCounts,
        tpKktpLabels: nextKktpLabels,
      };
    });
  };

  const handleChangeTpKktpCount = (tpIdx: number, nextVal: number) => {
    const count = clampKktpCount(nextVal);
    updateActiveGradeConfig((prevCfg) => {
      const current = normalizeTpKktpCounts(prevCfg.tpKktpCounts, prevCfg.tpCount);
      current[tpIdx] = count;
      return { ...prevCfg, tpKktpCounts: current };
    });
  };

  const handleChangeTpKktpLabel = (tpIdx: number, kktpIdx: number, value: string) => {
    updateActiveGradeConfig((prevCfg) => {
      const tpKey = `tp${tpIdx + 1}` as `tp${number}`;
      const kktpCount = normalizeTpKktpCounts(prevCfg.tpKktpCounts, prevCfg.tpCount)[tpIdx] ?? 1;
      const existingMap = prevCfg.tpKktpLabels || {};
      const currentArr = Array.from({ length: kktpCount }, (_, k) => existingMap[tpKey]?.[k] || '');
      currentArr[kktpIdx] = value.slice(0, 100);
      return {
        ...prevCfg,
        tpKktpLabels: {
          ...existingMap,
          [tpKey]: currentArr,
        },
      };
    });
  };

  const handleChangeSlmCount = (nextVal: number) => {
    const count = clampSlmCount(nextVal);
    updateActiveGradeConfig((prevCfg) => ({ ...prevCfg, slmCount: count }));
  };

  const handleCopyGradeConfigToAll = () => {
    if (!activeDraft) return;
    updateActiveDraft((prev) => {
      const fullConfigs = buildFullGradeConfigs(prev);
      const source = fullConfigs[activeConfigGrade];
      const sourceKktp = normalizeTpKktpCounts(source.tpKktpCounts, source.tpCount);
      const sourceKktpLabels = normalizeTpKktpLabels(
        source.tpKktpLabels,
        source.tpCount,
        sourceKktp,
      );
      const cloneKktpLabels = () =>
        normalizeTpKktpLabels(sourceKktpLabels, source.tpCount, sourceKktp);
      const nextConfigs = {} as Record<GradeLevel, SubjectGradeConfig>;
      for (const lvl of GRADE_LEVELS) {
        nextConfigs[lvl] = {
          tpCount: source.tpCount,
          slmCount: source.slmCount,
          tpLabels: [...source.tpLabels],
          tpKktpCounts: [...sourceKktp],
          tpKktpLabels: cloneKktpLabels(),
          teacherName: fullConfigs[lvl].teacherName || '',
        };
      }
      return {
        ...prev,
        tpCount: source.tpCount,
        slmCount: source.slmCount,
        tpLabels: [...source.tpLabels],
        tpKktpCounts: [...sourceKktp],
        tpKktpLabels: cloneKktpLabels(),
        gradeConfigs: nextConfigs,
      };
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) {
      const msg =
        'Akses ditolak: Hanya Operator/Admin sekolah yang dapat membuat, mengubah, atau menghapus Master Mata Pelajaran.';
      setFormError(msg);
      notifyError(msg);
      return;
    }
    for (let i = 0; i < drafts.length; i++) {
      const item = drafts[i];
      const trimmedName = item.name.trim();
      if (!trimmedName) {
        const msg = `Nama mata pelajaran ke-${i + 1} wajib diisi.`;
        setSelectedId(item.id);
        setFormError(msg);
        notifyError(msg);
        return;
      }
      if (!item.code.trim()) {
        const msg = `Kode mata pelajaran "${trimmedName}" wajib diisi.`;
        setSelectedId(item.id);
        setFormError(msg);
        notifyError(msg);
        return;
      }
      const duplicate = findDuplicateMasterSubject(drafts, {
        id: item.id,
        code: item.code,
        name: trimmedName,
      });
      if (duplicate) {
        const fieldInfo = getCanonicalSubjectField(trimmedName, item.code);
        const msg = `Aturan 1 Bidang = 1 Mapel: "${trimmedName}" (${item.code.toUpperCase()}) berada di bidang "${fieldInfo.label}" yang sama dengan "${duplicate.name}" (${duplicate.code}). Tidak boleh ada lebih dari 1 mata pelajaran dalam 1 bidang — gunakan 1 Master Mapel lalu atur penugasan guru & rombel di tab Penugasan Guru.`;
        setSelectedId(item.id);
        setFormError(msg);
        notifyError(msg);
        return;
      }
      const rombels = item.rombels || [];
      if (rombels.length === 0) {
        const msg = `Pilih minimal 1 kelas/rombel untuk "${trimmedName}".`;
        setSelectedId(item.id);
        setFormError(msg);
        notifyError(msg);
        return;
      }
    }

    const normalized: SubjectInfo[] = drafts.map((item, idx) => {
      const cleanName = capitalizeSubjectName(item.name.trim()).slice(0, 100);
      const cleanCode = (item.code.trim() || buildShortCode(cleanName, idx))
        .toUpperCase()
        .slice(0, 16);
      const cleanShort = (item.shortName.trim() || cleanName).slice(0, 40);
      const cleanTeacher = formatTeacherNameWithTitles(item.teacherName || '').slice(0, 100);
      const fullConfigs = buildFullGradeConfigs(item);

      const cleanGradeConfigs: Partial<Record<GradeLevel, SubjectGradeConfig>> = {};
      for (const lvl of GRADE_LEVELS) {
        const cfg = fullConfigs[lvl];
        const tpCount = clampTpCount(cfg.tpCount);
        const slmCount = clampSlmCount(cfg.slmCount);
        const tpLabels = Array.from({ length: tpCount }, (_, tIdx) => {
          const lbl = cfg.tpLabels[tIdx]?.trim();
          return (lbl || `Tujuan Pembelajaran ${tIdx + 1}`).slice(0, 80);
        });
        const tpKktpCounts = normalizeTpKktpCounts(cfg.tpKktpCounts, tpCount);
        const tpKktpLabels = normalizeTpKktpLabels(
          cfg.tpKktpLabels,
          tpCount,
          tpKktpCounts,
          undefined,
          { trim: true, omitEmpty: true },
        );
        const gradeTeacher = formatTeacherNameWithTitles(cfg.teacherName || '').slice(0, 100);
        cleanGradeConfigs[lvl] = {
          tpCount,
          slmCount,
          tpLabels,
          tpKktpCounts,
          ...(Object.keys(tpKktpLabels).length > 0 ? { tpKktpLabels } : {}),
          ...(gradeTeacher ? { teacherName: gradeTeacher } : {}),
        };
      }

      const activeGrades = getSubjectActiveGrades(item);
      const primaryGrade = activeGrades[0] || 1;
      const primaryCfg = cleanGradeConfigs[primaryGrade]!;

      return {
        id: item.id,
        code: cleanCode,
        name: cleanName,
        shortName: cleanShort,
        teacherName: cleanTeacher,
        kkm: clampSubjectKkm(item.kkm, DEFAULT_SUBJECT_KKM),
        group: item.group || 'Wajib',
        jenjang: 'SD',
        curriculum: (item.curriculum?.trim() || 'Kurikulum Merdeka').slice(0, 64),
        ...(typeof item.jpPerWeek === 'number' && !Number.isNaN(item.jpPerWeek)
          ? { jpPerWeek: Math.max(0, Math.min(20, Math.round(item.jpPerWeek))) }
          : {}),
        isActive: item.isActive !== false,
        ...(item.description?.trim() ? { description: item.description.trim().slice(0, 500) } : {}),
        ...(item.officialReferenceCode?.trim()
          ? { officialReferenceCode: item.officialReferenceCode.trim().slice(0, 64) }
          : {}),
        ...(item.cpReference?.trim() ? { cpReference: item.cpReference.trim().slice(0, 2000) } : {}),
        ...(item.authorId || (isAdmin ? currentUserUid : undefined)
          ? { authorId: item.authorId || currentUserUid }
          : {}),
        rombels: item.rombels && item.rombels.length > 0 ? item.rombels : ALL_ROMBELS,
        tpCount: primaryCfg.tpCount,
        slmCount: primaryCfg.slmCount,
        tpLabels: [...primaryCfg.tpLabels],
        tpKktpCounts: [
          ...(primaryCfg.tpKktpCounts || normalizeTpKktpCounts(undefined, primaryCfg.tpCount)),
        ],
        ...(primaryCfg.tpKktpLabels && Object.keys(primaryCfg.tpKktpLabels).length > 0
          ? {
              tpKktpLabels: normalizeTpKktpLabels(
                primaryCfg.tpKktpLabels,
                primaryCfg.tpCount,
                primaryCfg.tpKktpCounts,
                undefined,
                { trim: true, omitEmpty: true },
              ),
            }
          : {}),
        gradeConfigs: cleanGradeConfigs,
      };
    });

    setDrafts(normalized);
    setFormError(null);
    setSaveSuccessNotice(null);
    setConfirmSaveList(normalized);
  };

  const handleConfirmSave = async () => {
    if (!confirmSaveList || isSaving) return;
    setIsSaving(true);
    try {
      await onSaveSubjects(confirmSaveList);
      if (isTeacherSignedIn && currentUserUid) {
        const savedTeacher =
          confirmSaveList.find(
            (s) => (!isAdmin || s.authorId === currentUserUid) && s.teacherName?.trim(),
          )?.teacherName || '';
        if (savedTeacher) {
          saveRememberedTeacherName(currentUserUid, savedTeacher);
        }
      }
      setConfirmSaveList(null);
      setIsDirty(false);
      const successMsg = `${confirmSaveList.length} mata pelajaran berhasil disimpan dan disinkronkan ke Input Nilai.`;
      setSaveSuccessNotice(successMsg);
      notifySuccess(successMsg);
    } catch (error) {
      const rawMessage = error instanceof Error ? error.message : '';
      const errMsg =
        rawMessage.startsWith('Konflik ID mata pelajaran:') ||
        rawMessage.startsWith('Akses ditolak:')
          ? rawMessage
          : formatCloudErrorMessage(error);
      setFormError(errMsg);
      notifyError(errMsg);
    } finally {
      setIsSaving(false);
    }
  };

  const activeRombels = activeDraft?.rombels || [];
  const activePersistedSubjectIds = useMemo(
    () => new Set(subjects.map((s) => s.id)),
    [subjects],
  );
  const scheduleCountBySubjectId = useMemo(() => {
    const counts = new Map<string, number>();
    const targetYear = (academicYear || '2025/2026').trim();
    for (const sch of Object.values(schedules)) {
      if (!sch.isActive) continue;
      if (sch.semester !== defaultSemester || sch.academicYear.trim() !== targetYear) continue;
      if (!isAdmin && currentUserUid && sch.teacherUid !== currentUserUid) continue;
      counts.set(sch.subjectId, (counts.get(sch.subjectId) || 0) + 1);
    }
    return counts;
  }, [schedules, defaultSemester, academicYear, isAdmin, currentUserUid]);

  const pendingDeleteDependency = useMemo(() => {
    if (!pendingDeleteId) return null;
    return checkMasterSubjectDependencies(pendingDeleteId, {
      assignments: Object.values(teachingAssignments),
      grades,
      schedules,
      learningPlans,
    });
  }, [pendingDeleteId, teachingAssignments, grades, schedules, learningPlans]);

  const activeAssignmentsCount = useMemo(
    () =>
      Object.values(teachingAssignments).filter((a) => a.status === 'active').length,
    [teachingAssignments],
  );

  const activeAssignmentsBySubjectId = useMemo(() => {
    const map = new Map<string, TeachingAssignment[]>();
    for (const a of Object.values(teachingAssignments)) {
      if (a.status !== 'active') continue;
      if (a.semester !== defaultSemester) continue;
      const list = map.get(a.subjectId) || [];
      list.push(a);
      map.set(a.subjectId, list);
    }
    for (const list of map.values()) {
      list.sort((x, y) => compareRombelIds(x.rombel, y.rombel));
    }
    return map;
  }, [teachingAssignments, defaultSemester]);

  const duplicateFieldGroups = useMemo(
    () => findDuplicateSubjectFieldGroups(drafts),
    [drafts],
  );

  const activeDraftDuplicate = useMemo(() => {
    if (!activeDraft || (!activeDraft.name.trim() && !activeDraft.code.trim())) return null;
    return findDuplicateMasterSubject(drafts, {
      id: activeDraft.id,
      code: activeDraft.code,
      name: activeDraft.name,
    });
  }, [activeDraft, drafts]);

  const handleSaveAdminSchoolGradingMethod = async (nextMethodConfig: SubjectGradingMethodConfig) => {
    if (!onSaveSchoolSettings || !school) return;
    const nextConfig: GradingConfig = {
      ...schoolConfig,
      ...(nextMethodConfig.method === 'weighted_average'
        ? {
            bobotKehadiran: nextMethodConfig.includeComponents.kehadiran
              ? Math.round(nextMethodConfig.weights.kehadiran)
              : 0,
            bobotKeaktifan: nextMethodConfig.includeComponents.keaktifan
              ? Math.round(nextMethodConfig.weights.keaktifan)
              : 0,
            bobotSikap: nextMethodConfig.includeComponents.sikap
              ? Math.round(nextMethodConfig.weights.sikap)
              : 0,
            bobotFormatif: nextMethodConfig.includeComponents.formatif
              ? Math.round(nextMethodConfig.weights.formatif)
              : 0,
            bobotSumatif: nextMethodConfig.includeComponents.sumatif
              ? Math.round(nextMethodConfig.weights.sumatif)
              : 0,
            bobotSas: nextMethodConfig.includeComponents.sas
              ? Math.round(nextMethodConfig.weights.sas)
              : 0,
          }
        : {}),
      gradingMethodConfig: nextMethodConfig,
    };
    await onSaveSchoolSettings(school, nextConfig);
    notifySuccess(
      'Metode Pengolahan Nilai sekolah berhasil disimpan dan diterapkan seragam ke seluruh mata pelajaran & kelas.',
    );
  };

  if (!isAdmin) {
    return (
      <AccessDeniedState
        pathname="/akademik/mata-pelajaran"
        roleLabel="Guru"
        onBackDashboard={onBackToGradebook}
      />
    );
  }

  return (
    <div className="space-y-6" data-testid="subject-setup-page">
      <PageHeader
        title="Katalog Master Mata Pelajaran & Penugasan Guru"
        description="Kelola master mata pelajaran terpusat, referensi CP, dan penugasan guru per rombel serta riwayatnya."
        meta={
          <>
            {isTeacherSignedIn && teacherName && (
              <>
                <span>Operator/Admin: {teacherName}</span>
                <span className="text-slate-300" aria-hidden="true">·</span>
              </>
            )}
            <span className="tabular-nums font-medium text-slate-700 whitespace-nowrap">
              {drafts.length} Master Mapel
            </span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="tabular-nums font-medium text-slate-700 whitespace-nowrap">
              {activeAssignmentsCount} Penugasan Aktif
            </span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <StatusBadge tone={isDirty ? 'amber' : 'emerald'}>
              {isDirty ? 'Ada perubahan belum disimpan' : 'Tersinkron dengan Input Nilai'}
            </StatusBadge>
          </>
        }
        actions={
          <>
            <button
              type="button"
              onClick={onBackToGradebook}
              className={BTN_SECONDARY}
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Kembali ke Input Nilai</span>
            </button>
            {activeCatalogTab === 'master' && isDirty && (
              <button
                type="button"
                onClick={handleResetDrafts}
                className={BTN_SECONDARY}
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset Perubahan</span>
              </button>
            )}
          </>
        }
      />

      {onSaveTeachingAssignment && onUpdateTeachingAssignmentStatus && (
        <div
          role="tablist"
          aria-label="Mode Katalog Mata Pelajaran dan Penugasan"
          className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-xl"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeCatalogTab === 'master'}
            onClick={() => setActiveCatalogTab('master')}
            className={`relative inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
              activeCatalogTab === 'master'
                ? 'text-white'
                : 'text-slate-700 hover:text-slate-900 hover:bg-white/70'
            }`}
          >
            {activeCatalogTab === 'master' && (
              <SlidingTabIndicator
                layoutId="subject-catalog-main-tab"
                className="bg-sky-800 rounded-lg shadow-xs"
              />
            )}
            <BookOpen className="relative z-10 w-3.5 h-3.5" aria-hidden="true" />
            <span className="relative z-10">Master Mata Pelajaran</span>
            <span
              className={`relative z-10 px-1.5 py-0.5 text-[11px] font-mono rounded-md ${
                activeCatalogTab === 'master'
                  ? 'bg-sky-700 text-sky-100'
                  : 'bg-slate-200/80 text-slate-600'
              }`}
            >
              {drafts.length}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeCatalogTab === 'assignments'}
            onClick={() => setActiveCatalogTab('assignments')}
            className={`relative inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
              activeCatalogTab === 'assignments'
                ? 'text-white'
                : 'text-slate-700 hover:text-slate-900 hover:bg-white/70'
            }`}
          >
            {activeCatalogTab === 'assignments' && (
              <SlidingTabIndicator
                layoutId="subject-catalog-main-tab"
                className="bg-sky-800 rounded-lg shadow-xs"
              />
            )}
            <Users className="relative z-10 w-3.5 h-3.5" aria-hidden="true" />
            <span className="relative z-10">Penugasan Guru &amp; Riwayat</span>
            <span
              className={`relative z-10 px-1.5 py-0.5 text-[11px] font-mono rounded-md ${
                activeCatalogTab === 'assignments'
                  ? 'bg-sky-700 text-sky-100'
                  : 'bg-slate-200/80 text-slate-600'
              }`}
            >
              {activeAssignmentsCount}
            </span>
          </button>
          {onSaveSchoolSettings && school && (
            <button
              type="button"
              role="tab"
              aria-selected={activeCatalogTab === 'grading_methods'}
              onClick={() => setActiveCatalogTab('grading_methods')}
              className={`relative inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
                activeCatalogTab === 'grading_methods'
                  ? 'text-white'
                  : 'text-slate-700 hover:text-slate-900 hover:bg-white/70'
              }`}
            >
              {activeCatalogTab === 'grading_methods' && (
                <SlidingTabIndicator
                  layoutId="subject-catalog-main-tab"
                  className="bg-sky-800 rounded-lg shadow-xs"
                />
              )}
              <Calculator className="relative z-10 w-3.5 h-3.5" aria-hidden="true" />
              <span className="relative z-10">Metode Penilaian Sekolah</span>
            </button>
          )}
        </div>
      )}

      {activeCatalogTab === 'grading_methods' && onSaveSchoolSettings && school ? (
        <GradingMethodSettingsPanel
          isSchoolWide
          schoolConfig={schoolConfig}
          allSubjects={subjects}
          students={students}
          grades={grades}
          schoolAcademicYear={academicYear}
          schoolSemester={defaultSemester}
          actorUid={currentUserUid || 'admin'}
          actorName={teacherName || 'Admin Sekolah'}
          onSaveConfig={handleSaveAdminSchoolGradingMethod}
        />
      ) : activeCatalogTab === 'assignments' &&
      onSaveTeachingAssignment &&
      onUpdateTeachingAssignmentStatus ? (
        <TeachingAssignmentManagerPanel
          subjects={subjects}
          availableRombels={effectivePoolRombels}
          schoolMembers={schoolMembers}
          adminUsers={adminUsers}
          academicYear={academicYear}
          defaultSemester={defaultSemester}
          initialSubjectFilter={assignmentSubjectFilter}
          assignments={teachingAssignments}
          history={teachingAssignmentHistory}
          onSaveAssignment={onSaveTeachingAssignment}
          onUpdateStatus={onUpdateTeachingAssignmentStatus}
        />
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6">

      <AnimatedBanner show={duplicateFieldGroups.length > 0} bannerKey="subject-duplicate-field-banner">
        <div className="space-y-3">
          <div
            role="alert"
            className="bg-amber-50 border border-amber-200 text-amber-950 px-4 py-3 rounded-xl text-xs sm:text-[13px] space-y-1"
          >
            <div className="font-semibold">
              Terdeteksi duplikat bidang mata pelajaran (Aturan: 1 Bidang = 1 Mapel)
            </div>
            <p className="text-amber-900">
              Satu bidang studi hanya boleh memiliki 1 Master Mapel. Anda dapat menggabungkannya secara otomatis melalui panel migrasi di bawah (tanpa menghapus nilai siswa) atau hapus manual lalu atur pembagian guru &amp; kelas di tab <strong>Penugasan Guru &amp; Riwayat</strong>:
            </p>
            <ul className="list-disc pl-5 text-xs text-amber-900 space-y-0.5">
              {duplicateFieldGroups.map((g) => (
                <li key={g.fieldKey}>
                  <strong>{g.fieldLabel}:</strong>{' '}
                  {g.subjects.map((s) => `${s.name} (${s.code})`).join(', ')}
                </li>
              ))}
            </ul>
          </div>
          <LegacyMigrationCard isAdmin={isAdmin} />
        </div>
      </AnimatedBanner>

      <AnimatedBanner show={Boolean(saveSuccessNotice)} bannerKey="subject-save-success">
        <div
          role="status"
          className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 rounded-xl text-xs sm:text-[13px] font-medium flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <span>{saveSuccessNotice}</span>
          <button
            type="button"
            onClick={onBackToGradebook}
            className="w-full sm:w-auto min-h-[40px] sm:min-h-0 px-3.5 py-2 sm:py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 whitespace-nowrap shrink-0"
          >
            Buka Input Nilai
          </button>
        </div>
      </AnimatedBanner>

      <ConfirmModal
        isOpen={Boolean(confirmSaveList)}
        title="Konfirmasi Simpan Mata Pelajaran"
        description={
          confirmSaveList ? (
            <>
              Validasi berhasil. Simpan{' '}
              <span className="font-semibold text-slate-900">
                {confirmSaveList.length} mata pelajaran
              </span>{' '}
              dan sinkronkan ke cloud serta halaman Input Nilai?
            </>
          ) : null
        }
        variant="success"
        confirmLabel="Ya, Simpan Mapel"
        cancelLabel="Kembali Edit"
        isProcessing={isSaving}
        onCancel={() => setConfirmSaveList(null)}
        onConfirm={handleConfirmSave}
      />

      <ConfirmModal
        isOpen={Boolean(pendingDeleteId)}
        title={
          pendingDeleteDependency?.hasDependencies
            ? 'Mapel Memiliki Dependensi — Nonaktifkan Saja?'
            : 'Konfirmasi Hapus Mata Pelajaran'
        }
        description={
          pendingDeleteId ? (
            pendingDeleteDependency?.hasDependencies ? (
              <div className="space-y-2 text-left">
                <p>
                  Mata pelajaran{' '}
                  <span className="font-semibold text-slate-900">
                    &quot;{drafts.find((d) => d.id === pendingDeleteId)?.name || 'ini'}&quot;
                  </span>{' '}
                  tidak dapat dihapus permanen karena masih digunakan pada:
                </p>
                <ul className="list-disc pl-5 text-xs text-slate-700 space-y-0.5">
                  {pendingDeleteDependency.totalAssignmentCount > 0 && (
                    <li>{pendingDeleteDependency.totalAssignmentCount} data penugasan guru</li>
                  )}
                  {pendingDeleteDependency.gradeRecordCount > 0 && (
                    <li>{pendingDeleteDependency.gradeRecordCount} catatan nilai peserta didik</li>
                  )}
                  {pendingDeleteDependency.scheduleCount > 0 && (
                    <li>{pendingDeleteDependency.scheduleCount} jadwal mengajar</li>
                  )}
                  {pendingDeleteDependency.learningPlanCount > 0 && (
                    <li>{pendingDeleteDependency.learningPlanCount} perangkat pembelajaran (TP/KKTP)</li>
                  )}
                </ul>
                <p className="text-xs text-slate-600">
                  Anda dapat menonaktifkan mata pelajaran ini agar tidak muncul pada penugasan baru sambil tetap menjaga riwayat akademik historis.
                </p>
              </div>
            ) : (
              <>
                Yakin ingin menghapus mata pelajaran{' '}
                <span className="font-semibold text-slate-900">
                  &quot;{drafts.find((d) => d.id === pendingDeleteId)?.name || 'ini'}&quot;
                </span>
                ? Perubahan akan tersinkron setelah Anda menyimpan daftar mapel.
              </>
            )
          ) : null
        }
        variant={pendingDeleteDependency?.hasDependencies ? 'primary' : 'danger'}
        confirmLabel={
          pendingDeleteDependency?.hasDependencies
            ? 'Ya, Nonaktifkan Mapel'
            : 'Ya, Hapus Mapel'
        }
        cancelLabel="Batal"
        onCancel={() => setPendingDeleteId(null)}
        onConfirm={() => {
          if (pendingDeleteId) {
            handleConfirmDeleteSubject(pendingDeleteId);
          }
        }}
      />

      {/* Workspace 2 Kolom: Daftar Mapel & Editor Detail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Kolom Kiri: Daftar Mata Pelajaran */}
        <AnimatedSection delay={0.07} className="lg:col-span-4 bg-white border border-slate-200/80 rounded-xl p-4 space-y-3 lg:sticky lg:top-5">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 tabular-nums">
                Daftar Mata Pelajaran (
                {searchQuery.trim() ? `${filteredDrafts.length}/${drafts.length}` : drafts.length})
              </h3>
              <span className="text-xs text-slate-500 whitespace-nowrap">
                Pilih untuk edit
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleStartCustomList}
                className="min-h-[38px] inline-flex items-center justify-center px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                Mulai dari Kosong
              </button>
              <button
                type="button"
                onClick={handleAddSubject}
                className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-sky-900 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Tambah Mapel
              </button>
            </div>
            {drafts.length > 0 && (
              <div className="relative">
                <label htmlFor="subject-list-search" className="sr-only">
                  Cari nama guru, nama mapel, atau kode mapel
                </label>
                <Search
                  className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="subject-list-search"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                    } else if (e.key === 'Escape' && searchQuery) {
                      e.preventDefault();
                      setSearchQuery('');
                    }
                  }}
                  placeholder="Cari nama guru, mapel, atau kode..."
                  className="w-full h-9 pl-8 pr-8 text-xs text-slate-900 bg-slate-50 border border-slate-300 rounded-lg placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-700"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Hapus pencarian"
                    className="w-6 h-6 inline-flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 rounded-md absolute right-1.5 top-1/2 -translate-y-1/2 transition-colors"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            )}
          </div>

          {drafts.length === 0 ? (
            <div className="p-4 text-center bg-slate-50 border border-dashed border-slate-300 rounded-lg space-y-2.5">
              <p className="text-xs text-slate-600 leading-relaxed">
                Belum ada mata pelajaran. Tambah manual atau muat template SD.
              </p>
              <button
                type="button"
                onClick={handleLoadDefaultSubjects}
                className="w-full min-h-[38px] px-3 py-1.5 text-xs font-medium text-sky-900 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 transition-colors"
              >
                Muat Template Mapel SD
              </button>
            </div>
          ) : filteredDrafts.length === 0 ? (
            <div className="p-4 text-center bg-slate-50 border border-dashed border-slate-300 rounded-lg space-y-2.5">
              <p className="text-xs text-slate-600 leading-relaxed">
                Tidak ada mata pelajaran yang cocok dengan{' '}
                <span className="font-semibold text-slate-800">&quot;{searchQuery.trim()}&quot;</span>.
              </p>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="w-full min-h-[36px] px-3 py-1.5 text-xs font-medium text-sky-900 bg-white border border-slate-200 hover:border-slate-300 rounded-lg hover:bg-slate-100 transition-colors"
              >
                Reset Pencarian
              </button>
            </div>
          ) : (
            <div
              ref={listContainerRef}
              className="border border-slate-200 rounded-xl divide-y divide-slate-200/80 overflow-y-auto max-h-[280px] lg:max-h-[560px] bg-white"
            >
              {filteredDrafts.map((item) => {
                const isSelected = activeDraft?.id === item.id;
                const rombelLabel = formatSubjectRombelsSummary(item, effectivePoolRombels);
                const hasRombels = (item.rombels?.length || 0) > 0;
                const tpSlmLabel = formatSubjectTpSlmSummary(item);
                const assignedTeacherNames = Array.from(
                  new Set(
                    (activeAssignmentsBySubjectId.get(item.id) || [])
                      .map((a) => a.teacherName.trim())
                      .filter(Boolean),
                  ),
                );
                const teacherNames =
                  assignedTeacherNames.length > 0
                    ? assignedTeacherNames
                    : getSubjectTeacherSearchNames(item);
                const teacherDisplay =
                  teacherNames.length > 1
                    ? `${teacherNames[0]} (+${teacherNames.length - 1} guru)`
                    : teacherNames[0] || '';
                const teacherTitle = teacherNames.join(', ');
                return (
                  <div
                    key={item.id}
                    className={`group flex items-center gap-2 px-3.5 py-2.5 transition-colors ${
                      isSelected
                        ? 'bg-sky-50/95 text-slate-900'
                        : 'bg-white text-slate-800 hover:bg-slate-50/90'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectSubject(item)}
                      aria-current={isSelected ? 'true' : undefined}
                      className="flex-1 text-left min-w-0 py-0.5 space-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 rounded-md"
                    >
                      {/* Baris 1: Kode & Nama Mata Pelajaran */}
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`font-mono text-[11px] font-bold tracking-wide shrink-0 ${
                            isSelected ? 'text-sky-800' : 'text-sky-700'
                          }`}
                        >
                          {item.code || 'MP'}
                        </span>
                        <span
                          className={`text-[13px] leading-snug truncate ${
                            isSelected
                              ? 'font-semibold text-sky-950'
                              : 'font-semibold text-slate-900'
                          }`}
                          title={item.name || '(Belum dinamai)'}
                        >
                          {item.name || '(Belum dinamai)'}
                        </span>
                        {item.isActive === false && (
                          <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-amber-100 text-amber-800 border border-amber-200 rounded shrink-0">
                            Non-Aktif
                          </span>
                        )}
                      </div>

                      {/* Baris 2: Nama Guru (baris khusus agar tidak terpotong oleh info kelas/TP) */}
                      <p
                        className={`text-xs truncate ${
                          teacherDisplay
                            ? isSelected
                              ? 'text-slate-800 font-medium'
                              : 'text-slate-600'
                            : 'text-slate-400 italic'
                        }`}
                        title={teacherTitle || undefined}
                      >
                        {teacherDisplay ? `Guru: ${teacherDisplay}` : 'Belum ada guru mapel'}
                      </p>

                      {/* Baris 3: Cakupan Kelas & Struktur TP/SLM */}
                      <div className="flex items-center gap-1.5 text-[11px] leading-tight truncate tabular-nums">
                        <span
                          className={
                            hasRombels
                              ? 'text-slate-500 truncate'
                              : 'text-amber-700 font-medium shrink-0'
                          }
                        >
                          {rombelLabel}
                        </span>
                        <span aria-hidden="true" className="text-slate-300 shrink-0">
                          ·
                        </span>
                        <span
                          className={`font-mono shrink-0 ${
                            isSelected ? 'text-sky-800 font-medium' : 'text-slate-600'
                          }`}
                        >
                          {tpSlmLabel}
                        </span>
                        <span aria-hidden="true" className="text-slate-300 shrink-0">
                          ·
                        </span>
                        <span className="font-mono text-slate-500 shrink-0">
                          KKM {resolveSubjectKkm(item, DEFAULT_SUBJECT_KKM)}
                        </span>
                        {(onSaveSchedule || Object.keys(schedules).length > 0) && (
                          <>
                            <span aria-hidden="true" className="text-slate-300 shrink-0">
                              ·
                            </span>
                            <span
                              className={`font-mono shrink-0 ${
                                (scheduleCountBySubjectId.get(item.id) || 0) > 0
                                  ? 'text-emerald-700 font-medium'
                                  : 'text-slate-400'
                              }`}
                            >
                              {(scheduleCountBySubjectId.get(item.id) || 0) > 0
                                ? `${scheduleCountBySubjectId.get(item.id)} jam`
                                : 'Belum ada jam'}
                            </span>
                          </>
                        )}
                      </div>
                    </button>

                    <div className="flex items-center gap-0.5 shrink-0">
                      {isSelected && (
                        <ChevronRight
                          className="hidden lg:block w-4 h-4 text-sky-700 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                      {canDeleteSubject(item, isAdmin, currentUserUid) ? (
                        <button
                          type="button"
                          onClick={() => setPendingDeleteId(item.id)}
                          aria-label={`Hapus mapel ${item.name || item.code}`}
                          className={`w-9 h-9 inline-flex items-center justify-center rounded-lg transition-colors shrink-0 ${
                            isSelected
                              ? 'text-slate-500 hover:text-rose-700 hover:bg-rose-50'
                              : 'text-slate-400 sm:opacity-70 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 hover:text-rose-700 hover:bg-rose-50'
                          }`}
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      ) : (
                        <span
                          title="Mapel ditugaskan oleh Admin (tidak dapat dihapus oleh guru)"
                          className="px-2 py-0.5 text-[10px] font-medium text-sky-800 bg-sky-50 border border-sky-200 rounded-md whitespace-nowrap"
                        >
                          Ditugaskan
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </AnimatedSection>

        {/* Kolom Kanan: Editor Detail Mata Pelajaran */}
        <AnimatedSection delay={0.12} className="lg:col-span-8 bg-white border border-slate-200/80 rounded-xl p-4 sm:p-6 space-y-6 sm:space-y-7">
          <AnimatedBanner show={Boolean(formError)} bannerKey="subject-form-error">
            <div
              role="alert"
              className="bg-rose-50 border border-rose-200 text-rose-900 px-4 py-3 rounded-lg text-sm font-medium"
            >
              {formError}
            </div>
          </AnimatedBanner>

          {!activeDraft ? (
            <div className="py-10 sm:py-14 px-5 sm:px-6 text-center border border-dashed border-slate-300 rounded-xl bg-slate-50/50 space-y-3">
              <p className="text-base font-semibold text-slate-800">
                Belum Ada Mata Pelajaran Dipilih
              </p>
              <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
                Klik Tambah Mapel untuk membuat mata pelajaran baru, atau muat template mapel Kurikulum Merdeka SD lalu lengkapi nama guru mapel dan kelasnya.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 sm:inline-grid gap-2.5 pt-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={handleAddSubject}
                  className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[42px] sm:min-h-[40px] py-2 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  Tambah Mapel
                </button>
                <button
                  type="button"
                  onClick={handleLoadDefaultSubjects}
                  className="inline-flex items-center justify-center px-4 min-h-[42px] sm:min-h-[40px] py-2 text-xs font-medium text-sky-900 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 whitespace-nowrap shrink-0"
                >
                  Muat Template Mapel SD
                </button>
              </div>
            </div>
          ) : (
            <AnimatedTabPanel panelKey={activeDraft.id} className="space-y-6 sm:space-y-7">
              {/* 1. Identitas Mapel */}
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">
                      1. Identitas Mata Pelajaran
                    </h3>
                    <p className="text-xs sm:text-[13px] text-slate-600 mt-1 leading-relaxed">
                      Nama mapel, kode singkat di tabel nilai, dan identitas kode referensi otomatis sekolah.
                    </p>
                  </div>
                  {activeDraft.referenceCode && (
                    <ReferenceCodeBadge
                      code={activeDraft.referenceCode}
                      label="Kode Mapel"
                      size="md"
                      showPrefixLabel
                    />
                  )}
                </div>
                {!activeDraft.referenceCode && (
                  <ReferenceCodeAutoField
                    label="Kode Referensi Mata Pelajaran"
                    helperText="Kode unik (mis. MPL-MAT-001) dibuat otomatis berdasarkan nama mapel saat disimpan."
                  />
                )}

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                  <div className="sm:col-span-8">
                    <label
                      htmlFor="subject-name-input"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Nama Mata Pelajaran
                    </label>
                    <input
                      id="subject-name-input"
                      type="text"
                      value={activeDraft.name}
                      onChange={(e) => {
                        const val = capitalizeSubjectName(e.target.value);
                        updateActiveDraft((prev) => ({
                          ...prev,
                          name: val,
                          shortName: val.slice(0, 32),
                        }));
                      }}
                      placeholder="Contoh: Matematika, Bahasa Indonesia, Seni Rupa"
                      className="w-full h-10 px-3.5 text-sm text-slate-900 bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label
                      htmlFor="subject-code-input"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Kode Singkat
                    </label>
                    <input
                      id="subject-code-input"
                      type="text"
                      maxLength={12}
                      value={activeDraft.code}
                      onChange={(e) =>
                        updateActiveDraft((prev) => ({
                          ...prev,
                          code: e.target.value.toUpperCase(),
                        }))
                      }
                      placeholder="MTK"
                      className="w-full h-10 px-3.5 text-sm font-mono uppercase text-slate-900 bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                    />
                  </div>
                  {activeDraftDuplicate && (
                    <div className="sm:col-span-12 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900">
                      <strong>Bidang mapel sudah ada:</strong> "{activeDraft.name || activeDraft.code}" bentrok bidang{' '}
                      <strong>
                        {getCanonicalSubjectField(activeDraft.name, activeDraft.code).label}
                      </strong>{' '}
                      dengan <strong>{activeDraftDuplicate.name} ({activeDraftDuplicate.code})</strong>. Satu bidang hanya boleh memiliki 1 mata pelajaran.
                    </div>
                  )}
                  <div className="sm:col-span-12">
                    <label
                      htmlFor="subject-teacher-input"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Nama Guru Mata Pelajaran (Utama)
                    </label>
                    <div className="relative">
                      <UserCheck
                        className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        id="subject-teacher-input"
                        type="text"
                        maxLength={100}
                        value={activeDraft.teacherName || ''}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          if (!nextVal.trim()) {
                            manuallyClearedTeacherIdsRef.current.add(activeDraft.id);
                          } else {
                            manuallyClearedTeacherIdsRef.current.delete(activeDraft.id);
                          }
                          updateActiveDraft((prev) => ({
                            ...prev,
                            teacherName: nextVal,
                          }));
                        }}
                        onBlur={() => {
                          const rawName = activeDraft.teacherName || '';
                          const formatted = formatTeacherNameWithTitles(rawName);
                          if (formatted && formatted !== rawName) {
                            updateActiveDraft((prev) => ({
                              ...prev,
                              teacherName: formatted,
                            }));
                            if (isTeacherSignedIn && currentUserUid) {
                              saveRememberedTeacherName(currentUserUid, formatted);
                            }
                          } else if (formatted && isTeacherSignedIn && currentUserUid) {
                            saveRememberedTeacherName(currentUserUid, formatted);
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            const rawName = activeDraft.teacherName || '';
                            const formatted = formatTeacherNameWithTitles(rawName);
                            if (formatted && formatted !== rawName) {
                              e.preventDefault();
                              updateActiveDraft((prev) => ({
                                ...prev,
                                teacherName: formatted,
                              }));
                              if (isTeacherSignedIn && currentUserUid) {
                                saveRememberedTeacherName(currentUserUid, formatted);
                              }
                            }
                          }
                        }}
                        placeholder="Nama lengkap & gelar guru mapel (contoh: Budi Santoso, S.Pd., Gr.)"
                        className="w-full h-10 pl-10 pr-3.5 text-sm text-slate-900 bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                      />
                    </div>
                    {(() => {
                      const activeAsgsForDraft = activeAssignmentsBySubjectId.get(activeDraft.id) || [];
                      const groupedByTeacher = new Map<string, RombelId[]>();
                      for (const asg of activeAsgsForDraft) {
                        const key = asg.teacherName.trim() || asg.teacherUid;
                        const list = groupedByTeacher.get(key) || [];
                        if (!list.includes(asg.rombel)) list.push(asg.rombel);
                        groupedByTeacher.set(key, list);
                      }
                      return (
                        <div className="mt-2.5 p-3 rounded-xl bg-slate-50/90 border border-slate-200/80 space-y-2 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-slate-800">
                              Guru Pengampu per Rombel &amp; Tingkat ({groupedByTeacher.size} guru · {activeAsgsForDraft.length} rombel)
                            </span>
                            {onSaveTeachingAssignment && (
                              <button
                                type="button"
                                onClick={() => {
                                  setAssignmentSubjectFilter(activeDraft.id);
                                  setActiveCatalogTab('assignments');
                                }}
                                className="px-2.5 py-1 rounded-md bg-white border border-sky-200 text-sky-900 font-semibold hover:bg-sky-50 cursor-pointer"
                              >
                                Atur Guru per Rombel
                              </button>
                            )}
                          </div>
                          {groupedByTeacher.size === 0 ? (
                            <p className="text-[11px] text-slate-500">
                              Belum ada penugasan guru per rombel untuk Semester {defaultSemester}. Klik{' '}
                              <strong>Atur Guru per Rombel</strong> untuk membagi beberapa guru pada tingkat/rombel berbeda.
                            </p>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {Array.from(groupedByTeacher.entries()).map(([tName, rombels]) => (
                                <span
                                  key={tName}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] text-slate-800"
                                >
                                  <strong className="font-semibold text-slate-900">{tName}</strong>
                                  <span className="text-slate-300">·</span>
                                  <span className="font-mono text-sky-900">
                                    {rombels.sort(compareRombelIds).join(', ')}
                                  </span>
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })()}
                    {(() => {
                      const rawName = activeDraft.teacherName || '';
                      const formattedPreview = formatTeacherNameWithTitles(rawName);
                      const hasCorrection = Boolean(rawName.trim() && formattedPreview !== rawName.trim());
                      if (hasCorrection) {
                        return (
                          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-sky-900 bg-sky-50/80 border border-sky-200/80 rounded-lg px-3 py-1.5">
                            <span className="min-w-0 break-words">
                              Koreksi gelar otomatis:{' '}
                              <strong className="font-semibold text-sky-950">
                                {formattedPreview}
                              </strong>
                            </span>
                            <button
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => {
                                updateActiveDraft((prev) => ({
                                  ...prev,
                                  teacherName: formattedPreview,
                                }));
                                if (isTeacherSignedIn && currentUserUid) {
                                  saveRememberedTeacherName(currentUserUid, formattedPreview);
                                }
                              }}
                              className="px-2.5 py-1 text-xs font-semibold text-sky-900 bg-white border border-sky-300 rounded-md hover:bg-sky-100 whitespace-nowrap shrink-0"
                            >
                              Terapkan
                            </button>
                          </div>
                        );
                      }
                      return (
                        <p className="mt-1.5 text-xs text-slate-500 leading-relaxed">
                          {isTeacherSignedIn && autoTeacherName && rawName.trim() === autoTeacherName
                            ? 'Terisi otomatis dari akun/mapel Anda · Gelar depan & belakang otomatis dirapikan.'
                            : 'Gelar depan & belakang (Prof., Dr., H., S.Pd., M.Pd., Gr., dll.) otomatis dirapikan saat selesai mengetik.'}
                        </p>
                      );
                    })()}
                  </div>

                  {/* Metadata Master Mata Pelajaran (Terpusat) */}
                  <div className="sm:col-span-4">
                    <label
                      htmlFor="subject-group-select"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Kelompok Mata Pelajaran
                    </label>
                    <select
                      id="subject-group-select"
                      value={activeDraft.group || 'Wajib'}
                      onChange={(e) =>
                        updateActiveDraft((prev) => ({
                          ...prev,
                          group: e.target.value as SubjectGroup,
                        }))
                      }
                      className="w-full h-10 px-3 text-sm text-slate-900 bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                    >
                      {SUBJECT_GROUP_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-4">
                    <label
                      htmlFor="subject-curriculum-input"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Kurikulum
                    </label>
                    <input
                      id="subject-curriculum-input"
                      type="text"
                      maxLength={64}
                      value={activeDraft.curriculum || 'Kurikulum Merdeka'}
                      onChange={(e) =>
                        updateActiveDraft((prev) => ({
                          ...prev,
                          curriculum: e.target.value,
                        }))
                      }
                      placeholder="Kurikulum Merdeka"
                      className="w-full h-10 px-3 text-sm text-slate-900 bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="subject-jp-input"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      JP / Minggu
                    </label>
                    <input
                      id="subject-jp-input"
                      type="number"
                      min={0}
                      max={20}
                      value={activeDraft.jpPerWeek ?? ''}
                      onChange={(e) => {
                        const raw = e.target.value;
                        updateActiveDraft((prev) => ({
                          ...prev,
                          jpPerWeek:
                            raw === ''
                              ? undefined
                              : Math.max(0, Math.min(20, Math.round(Number(raw)))),
                        }));
                      }}
                      placeholder="4"
                      className="w-full h-10 px-3 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="subject-status-select"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Status Master
                    </label>
                    <select
                      id="subject-status-select"
                      value={activeDraft.isActive === false ? 'inactive' : 'active'}
                      onChange={(e) =>
                        updateActiveDraft((prev) => ({
                          ...prev,
                          isActive: e.target.value === 'active',
                        }))
                      }
                      className="w-full h-10 px-2.5 text-sm text-slate-900 bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                    >
                      <option value="active">Aktif</option>
                      <option value="inactive">Non-Aktif</option>
                    </select>
                  </div>

                  <div className="sm:col-span-4">
                    <label
                      htmlFor="subject-refcode-input"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Kode Referensi Resmi (Opsional)
                    </label>
                    <input
                      id="subject-refcode-input"
                      type="text"
                      maxLength={64}
                      value={activeDraft.officialReferenceCode || ''}
                      onChange={(e) =>
                        updateActiveDraft((prev) => ({
                          ...prev,
                          officialReferenceCode: e.target.value,
                        }))
                      }
                      placeholder="Contoh: DAPODIK-MTK-SD"
                      className="w-full h-10 px-3 text-sm font-mono text-slate-900 bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                    />
                  </div>
                  <div className="sm:col-span-8">
                    <label
                      htmlFor="subject-desc-input"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Deskripsi Singkat Mata Pelajaran (Opsional)
                    </label>
                    <input
                      id="subject-desc-input"
                      type="text"
                      maxLength={500}
                      value={activeDraft.description || ''}
                      onChange={(e) =>
                        updateActiveDraft((prev) => ({
                          ...prev,
                          description: e.target.value,
                        }))
                      }
                      placeholder="Ringkasan ruang lingkup mata pelajaran di satuan pendidikan"
                      className="w-full h-10 px-3 text-sm text-slate-900 bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                    />
                  </div>
                  <div className="sm:col-span-12">
                    <label
                      htmlFor="subject-cp-textarea"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Referensi Capaian Pembelajaran (CP) Resmi (Read-Only untuk Guru)
                    </label>
                    <textarea
                      id="subject-cp-textarea"
                      rows={2}
                      maxLength={2000}
                      value={activeDraft.cpReference || ''}
                      onChange={(e) =>
                        updateActiveDraft((prev) => ({
                          ...prev,
                          cpReference: e.target.value,
                        }))
                      }
                      placeholder="Tempelkan kutipan resmi Capaian Pembelajaran (CP) dari dokumen kurikulum pemerintah sebagai rujukan guru saat menyusun TP & KKTP..."
                      className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700 resize-y"
                    />
                  </div>
                </div>
              </div>

              {/* 2. KKM Mata Pelajaran */}
              <div className="pt-6 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    2. KKM Mata Pelajaran
                  </h3>
                  <p className="text-xs sm:text-[13px] text-slate-600 mt-1 leading-relaxed">
                    Batas nilai minimal ketuntasan siswa pada mata pelajaran ini (0–100, default {DEFAULT_SUBJECT_KKM}).
                  </p>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <label htmlFor="subject-kkm-input" className="sr-only">
                    KKM Mata Pelajaran (0–100)
                  </label>
                  <div className="inline-flex items-center border border-slate-300 rounded-lg overflow-hidden bg-white h-10">
                    <button
                      type="button"
                      onClick={() =>
                        updateActiveDraft((prev) => ({
                          ...prev,
                          kkm: clampSubjectKkm(
                            (prev.kkm ?? DEFAULT_SUBJECT_KKM) - 1,
                            DEFAULT_SUBJECT_KKM,
                          ),
                        }))
                      }
                      disabled={resolveSubjectKkm(activeDraft, DEFAULT_SUBJECT_KKM) <= 0}
                      aria-label="Kurangi nilai KKM"
                      className="w-10 h-full flex items-center justify-center text-base font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 transition-colors shrink-0"
                    >
                      -
                    </button>
                    <input
                      id="subject-kkm-input"
                      type="number"
                      min={0}
                      max={100}
                      value={resolveSubjectKkm(activeDraft, DEFAULT_SUBJECT_KKM)}
                      onChange={(e) => {
                        const raw = e.target.value;
                        updateActiveDraft((prev) => ({
                          ...prev,
                          kkm:
                            raw === ''
                              ? 0
                              : clampSubjectKkm(Number(raw), DEFAULT_SUBJECT_KKM),
                        }));
                      }}
                      className="w-14 h-full text-center font-mono tabular-nums text-sm font-semibold text-slate-900 border-x border-slate-200 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateActiveDraft((prev) => ({
                          ...prev,
                          kkm: clampSubjectKkm(
                            (prev.kkm ?? DEFAULT_SUBJECT_KKM) + 1,
                            DEFAULT_SUBJECT_KKM,
                          ),
                        }))
                      }
                      disabled={resolveSubjectKkm(activeDraft, DEFAULT_SUBJECT_KKM) >= 100}
                      aria-label="Tambah nilai KKM"
                      className="w-10 h-full flex items-center justify-center text-base font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 transition-colors shrink-0"
                    >
                      +
                    </button>
                  </div>
                  {resolveSubjectKkm(activeDraft, DEFAULT_SUBJECT_KKM) !== DEFAULT_SUBJECT_KKM && (
                    <button
                      type="button"
                      onClick={() =>
                        updateActiveDraft((prev) => ({
                          ...prev,
                          kkm: DEFAULT_SUBJECT_KKM,
                        }))
                      }
                      className="h-10 px-3 text-xs font-medium text-sky-900 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 whitespace-nowrap transition-colors"
                    >
                      Default {DEFAULT_SUBJECT_KKM}
                    </button>
                  )}
                </div>
              </div>

              {/* 3. Kelas / Rombel yang Diajar */}
              <div className="pt-6 border-t border-slate-200 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900 tabular-nums">
                      3. Kelas / Rombel yang Diajar ({activeRombels.length}/{effectivePoolRombels.length})
                    </h3>
                    <p className="text-xs sm:text-[13px] text-slate-600 mt-1 leading-relaxed">
                      {availableRombels && availableRombels.length > 0
                        ? 'Klik nama kelas (Kelas 1–6) untuk memilih seluruh tingkat, atau klik rombel tertentu.'
                        : 'Belum ada data siswa aktif — rombel menampilkan standar 1A–6D dan akan menyesuaikan setelah impor siswa.'}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        updateActiveDraft((prev) => ({
                          ...prev,
                          rombels: [...effectivePoolRombels],
                          grades: undefined,
                          minGrade: undefined,
                        }))
                      }
                      className="min-h-[40px] sm:min-h-0 inline-flex items-center justify-center px-3 py-2 sm:py-1.5 text-xs font-medium text-sky-900 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 whitespace-nowrap shrink-0"
                    >
                      Pilih Semua
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateActiveDraft((prev) => ({
                          ...prev,
                          rombels: [],
                          grades: undefined,
                          minGrade: undefined,
                        }))
                      }
                      className="min-h-[40px] sm:min-h-0 inline-flex items-center justify-center px-3 py-2 sm:py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      Kosongkan
                    </button>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden">
                  {GRADE_LEVELS.map((lvl) => {
                    const gradeRombels = Array.from(
                      new Set([
                        ...effectivePoolRombels.filter((r) => Number(r.charAt(0)) === lvl),
                        ...activeRombels.filter((r) => Number(r.charAt(0)) === lvl),
                      ]),
                    ).sort(compareRombelIds);
                    const allChecked =
                      gradeRombels.length > 0 && gradeRombels.every((r) => activeRombels.includes(r));
                    return (
                      <div
                        key={lvl}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 px-3.5 sm:px-4 py-3 sm:py-2.5 bg-white hover:bg-slate-50/60 transition-colors"
                      >
                        <button
                          type="button"
                          disabled={gradeRombels.length === 0}
                          onClick={() => toggleGradeLevel(lvl)}
                          className={`self-start sm:self-auto min-h-[36px] sm:min-h-0 text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                            gradeRombels.length === 0
                              ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                              : allChecked
                                ? 'bg-sky-800 text-white'
                                : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                          }`}
                        >
                          Kelas {lvl}
                        </button>
                        <div className="grid grid-cols-4 sm:flex sm:flex-wrap items-center sm:justify-end gap-1.5 w-full sm:w-auto">
                          {gradeRombels.length === 0 ? (
                            <span className="col-span-4 text-xs text-slate-500">Belum ada rombel</span>
                          ) : (
                            gradeRombels.map((rombel) => {
                              const checked = activeRombels.includes(rombel);
                              return (
                                <label
                                  key={rombel}
                                  className={`inline-flex items-center justify-center min-w-[2.5rem] h-9 sm:h-8 px-2.5 text-xs font-mono rounded-lg border cursor-pointer select-none transition-colors ${
                                    checked
                                      ? 'bg-sky-50 border-sky-700 text-sky-900 font-semibold'
                                      : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleSingleRombel(rombel)}
                                    className="sr-only"
                                    aria-label={`Rombel ${rombel}`}
                                  />
                                  {rombel}
                                </label>
                              );
                            })
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 4. Pengaturan TP, KKTP, SLM & Guru per Tingkat */}
              <div className="pt-6 border-t border-slate-200 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">
                      4. Pengaturan TP, KKTP, SLM &amp; Guru per Tingkat
                    </h3>
                    <p className="text-xs sm:text-[13px] text-slate-600 mt-1 leading-relaxed">
                      Pilih tab tingkat kelas di bawah untuk mengatur jumlah TP, KKTP tiap TP, SLM, dan guru khusus tingkat tersebut.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyGradeConfigToAll}
                    className="w-full sm:w-auto min-h-[40px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-sky-900 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    Samakan ke Semua Tingkat
                  </button>
                </div>

                {/* Tab Tingkat Kelas */}
                <div
                  role="tablist"
                  aria-label="Pilih Tingkat Kelas untuk TP dan SLM"
                  className="grid grid-cols-3 sm:grid-cols-6 gap-1 p-1 bg-slate-100 border border-slate-200 rounded-xl"
                >
                  {GRADE_LEVELS.map((lvl) => {
                    const cfg =
                      activeDraft.gradeConfigs?.[lvl] || resolveSubjectForRombel(activeDraft, lvl);
                    const isGradeActiveInSubject = activeRombels.some(
                      (r) => Number(r.charAt(0)) === lvl,
                    );
                    const isSelectedTab = activeConfigGrade === lvl;
                    return (
                      <button
                        key={lvl}
                        type="button"
                        role="tab"
                        aria-selected={isSelectedTab}
                        onClick={() => setActiveConfigGrade(lvl)}
                        className={`relative flex flex-col items-center justify-center px-2.5 py-2.5 rounded-lg text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 ${
                          isSelectedTab
                            ? 'text-white'
                            : isGradeActiveInSubject
                              ? 'bg-white text-slate-900 hover:bg-sky-50/70'
                              : 'bg-transparent text-slate-400 hover:bg-white/60 hover:text-slate-600'
                        }`}
                      >
                        {isSelectedTab && (
                          <SlidingTabIndicator
                            layoutId="subject-grade-tab-indicator"
                            className="bg-sky-800 rounded-lg shadow-xs"
                          />
                        )}
                        <span className="relative z-10 text-sm font-semibold leading-tight whitespace-nowrap">
                          Kelas {lvl}
                        </span>
                        <span
                          className={`relative z-10 text-[11px] font-mono tabular-nums mt-1 leading-tight whitespace-nowrap ${
                            isSelectedTab
                              ? 'text-sky-100'
                              : isGradeActiveInSubject
                                ? 'text-slate-500'
                                : 'text-slate-400'
                          }`}
                        >
                          {isSelectedTab || isGradeActiveInSubject
                            ? `${cfg.tpCount} TP · ${cfg.slmCount} SLM`
                            : 'Nonaktif'}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Detail Konfigurasi Tingkat Aktif (Target Redesign Utama) */}
                {(() => {
                  const activeGradeRombels = activeRombels
                    .filter((r) => Number(r.charAt(0)) === activeConfigGrade)
                    .sort(compareRombelIds);
                  const hasPoolRombelsForActiveGrade = effectivePoolRombels.some(
                    (r) => Number(r.charAt(0)) === activeConfigGrade,
                  );
                  return (
                    <AnimatedTabPanel
                      panelKey={`${activeDraft.id}-grade-${activeConfigGrade}`}
                      className="pt-5 border-t border-slate-200 space-y-6"
                    >
                      {/* Ringkasan Tingkat Terpilih */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-semibold text-slate-900">
                            Detail Pengaturan Kelas {activeConfigGrade}
                          </h4>
                          <p className="text-xs text-slate-600 mt-0.5">
                            {activeGradeRombels.length > 0
                              ? `Berlaku untuk rombel: ${activeGradeRombels.join(', ')}`
                              : `Kelas ${activeConfigGrade} belum dicentang di bagian rombel di atas.`}
                          </p>
                        </div>
                        {activeGradeRombels.length === 0 && hasPoolRombelsForActiveGrade && (
                          <button
                            type="button"
                            onClick={() => toggleGradeLevel(activeConfigGrade)}
                            className="px-3 py-1.5 text-xs font-medium text-sky-900 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 whitespace-nowrap shrink-0"
                          >
                            Aktifkan Kelas {activeConfigGrade}
                          </button>
                        )}
                      </div>

                      {/* Baris Kontrol Utama: Jumlah TP, Jumlah SLM, & Guru Kelas */}
                      <div className="grid grid-cols-2 md:grid-cols-12 gap-3.5 sm:gap-4 items-end">
                        <div className="col-span-1 md:col-span-3">
                          <label
                            htmlFor="subject-tp-count"
                            className="block text-xs font-semibold text-slate-800 mb-1.5"
                          >
                            Jumlah TP (1–10)
                          </label>
                          <div className="flex md:inline-flex items-center border border-slate-300 rounded-lg overflow-hidden bg-white h-10 w-full md:w-auto">
                            <button
                              type="button"
                              onClick={() => handleChangeTpCount(activeGradeConfig.tpCount - 1)}
                              disabled={activeGradeConfig.tpCount <= 1}
                              aria-label={`Kurangi jumlah TP Kelas ${activeConfigGrade}`}
                              className="w-10 h-full flex items-center justify-center text-base font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 transition-colors shrink-0"
                            >
                              -
                            </button>
                            <input
                              id="subject-tp-count"
                              type="number"
                              min={1}
                              max={10}
                              value={activeGradeConfig.tpCount}
                              onChange={(e) => handleChangeTpCount(Number(e.target.value) || 1)}
                              className="flex-1 md:flex-none md:w-12 min-w-0 h-full text-center font-mono tabular-nums text-sm font-semibold text-slate-900 border-x border-slate-200 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => handleChangeTpCount(activeGradeConfig.tpCount + 1)}
                              disabled={activeGradeConfig.tpCount >= 10}
                              aria-label={`Tambah jumlah TP Kelas ${activeConfigGrade}`}
                              className="w-10 h-full flex items-center justify-center text-base font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 transition-colors shrink-0"
                            >
                              +
                            </button>
                          </div>
                        </div>

                        <div className="col-span-1 md:col-span-3">
                          <label
                            htmlFor="subject-slm-count"
                            className="block text-xs font-semibold text-slate-800 mb-1.5"
                          >
                            Jumlah SLM (0–8)
                          </label>
                          <div className="flex md:inline-flex items-center border border-slate-300 rounded-lg overflow-hidden bg-white h-10 w-full md:w-auto">
                            <button
                              type="button"
                              onClick={() => handleChangeSlmCount(activeGradeConfig.slmCount - 1)}
                              disabled={activeGradeConfig.slmCount <= 0}
                              aria-label={`Kurangi jumlah SLM Kelas ${activeConfigGrade}`}
                              className="w-10 h-full flex items-center justify-center text-base font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 transition-colors shrink-0"
                            >
                              -
                            </button>
                            <input
                              id="subject-slm-count"
                              type="number"
                              min={0}
                              max={8}
                              value={activeGradeConfig.slmCount}
                              onChange={(e) => handleChangeSlmCount(Number(e.target.value) || 0)}
                              className="flex-1 md:flex-none md:w-12 min-w-0 h-full text-center font-mono tabular-nums text-sm font-semibold text-slate-900 border-x border-slate-200 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => handleChangeSlmCount(activeGradeConfig.slmCount + 1)}
                              disabled={activeGradeConfig.slmCount >= 8}
                              aria-label={`Tambah jumlah SLM Kelas ${activeConfigGrade}`}
                              className="w-10 h-full flex items-center justify-center text-base font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 transition-colors shrink-0"
                            >
                              +
                            </button>
                          </div>
                        </div>

                        <div className="col-span-2 md:col-span-6">
                          <label
                            htmlFor="subject-grade-teacher-input"
                            className="block text-xs font-semibold text-slate-800 mb-1.5"
                          >
                            Guru Mapel Kelas {activeConfigGrade} (Opsional)
                          </label>
                          <input
                            id="subject-grade-teacher-input"
                            type="text"
                            maxLength={100}
                            value={activeGradeConfig.teacherName || ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              updateActiveGradeConfig((prevCfg) => ({
                                ...prevCfg,
                                teacherName: val,
                              }));
                            }}
                            onBlur={() => {
                              const rawGradeTeacher = activeGradeConfig.teacherName || '';
                              const formatted = formatTeacherNameWithTitles(rawGradeTeacher);
                              if (formatted && formatted !== rawGradeTeacher) {
                                updateActiveGradeConfig((prevCfg) => ({
                                  ...prevCfg,
                                  teacherName: formatted,
                                }));
                              }
                            }}
                            placeholder={
                              activeDraft.teacherName?.trim()
                                ? `Mengikuti guru utama: ${activeDraft.teacherName.trim()}`
                                : 'Isi jika guru kelas ini berbeda dari guru utama'
                            }
                            className="w-full h-10 px-3.5 text-sm text-slate-900 bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                          />
                        </div>
                      </div>

                      {/* Daftar Terpadu Tujuan Pembelajaran (TP), KKTP & Deskripsi KKTP per TP */}
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <h5 className="text-xs font-semibold text-slate-800">
                            Daftar Tujuan Pembelajaran (TP), KKTP &amp; Deskripsi KKTP — Kelas {activeConfigGrade}
                          </h5>
                          <span className="text-xs text-slate-600">
                            Jika KKTP &gt; 1, nilai TP dihitung otomatis dari rata-rata KKTP-nya.
                          </span>
                        </div>

                        <div className="border border-slate-200 rounded-xl overflow-hidden bg-white divide-y divide-slate-200">
                          <div className="hidden sm:flex items-center gap-4 px-4 py-2.5 bg-slate-50 text-xs font-semibold text-slate-700">
                            <div className="w-16 shrink-0">Kode</div>
                            <div className="flex-1 min-w-0">Topik TP &amp; Deskripsi KKTP (Opsional)</div>
                            <div className="w-[236px] shrink-0 flex items-center justify-between gap-2">
                              <span>Jumlah KKTP</span>
                              <span className="text-right">Hitungan</span>
                            </div>
                          </div>

                          {Array.from({ length: activeGradeConfig.tpCount }, (_, tIdx) => {
                            const kktpVal = activeGradeConfig.tpKktpCounts?.[tIdx] ?? 1;
                            const tpKey = `tp${tIdx + 1}` as `tp${number}`;
                            const kktpLabels = activeGradeConfig.tpKktpLabels?.[tpKey] || [];
                            const hasMultipleKktp = kktpVal > 1;
                            return (
                              <div
                                key={tIdx}
                                className="px-3.5 sm:px-4 py-3.5 hover:bg-slate-50/40 transition-colors"
                              >
                                <div className="flex flex-col sm:flex-row sm:items-start gap-3 sm:gap-4">
                                  {/* Kode TP + Ringkasan Mobile */}
                                  <div className="flex items-center justify-between sm:w-16 sm:shrink-0">
                                    <span className="inline-flex items-center justify-center min-w-[3.75rem] h-8 sm:h-9 px-2.5 rounded-lg bg-sky-50 border border-sky-200 text-xs font-mono font-semibold text-sky-900 tabular-nums whitespace-nowrap">
                                      TP {tIdx + 1}
                                    </span>
                                    <span
                                      className={`sm:hidden text-xs font-medium tabular-nums ${
                                        hasMultipleKktp ? 'text-sky-800' : 'text-slate-500'
                                      }`}
                                    >
                                      {hasMultipleKktp
                                        ? `Rata-rata ${kktpVal} KKTP`
                                        : '1 nilai langsung'}
                                    </span>
                                  </div>

                                  {/* Kolom Tengah: Nama TP + Grid Deskripsi KKTP */}
                                  <div className="flex-1 min-w-0 space-y-2.5">
                                    <div>
                                      <label htmlFor={`tp-label-${tIdx}`} className="sr-only">
                                        Nama TP {tIdx + 1} (Kelas {activeConfigGrade})
                                      </label>
                                      <input
                                        id={`tp-label-${tIdx}`}
                                        type="text"
                                        value={activeGradeConfig.tpLabels[tIdx] || ''}
                                        onChange={(e) => {
                                          const val = e.target.value;
                                          updateActiveGradeConfig((prevCfg) => {
                                            const nextLabels = Array.from(
                                              { length: prevCfg.tpCount },
                                              (_, i) =>
                                                prevCfg.tpLabels[i] ||
                                                `Tujuan Pembelajaran ${i + 1}`,
                                            );
                                            nextLabels[tIdx] = val;
                                            return { ...prevCfg, tpLabels: nextLabels };
                                          });
                                        }}
                                        placeholder={`Tujuan Pembelajaran ${tIdx + 1}`}
                                        className="w-full h-10 sm:h-9 px-3 text-sm font-medium text-slate-900 bg-white border border-slate-200 hover:border-slate-300 rounded-lg placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-700"
                                      />
                                    </div>

                                    {/* Mobile Stepper Jumlah KKTP */}
                                    <div className="flex sm:hidden items-center justify-between gap-3 py-1">
                                      <span className="text-xs font-medium text-slate-700">
                                        Jumlah KKTP (1–8)
                                      </span>
                                      <div className="inline-flex items-center border border-slate-300 rounded-lg overflow-hidden bg-white h-9 shrink-0">
                                        <button
                                          type="button"
                                          onClick={() => handleChangeTpKktpCount(tIdx, kktpVal - 1)}
                                          disabled={kktpVal <= 1}
                                          aria-label={`Kurangi KKTP TP ${tIdx + 1} Kelas ${activeConfigGrade}`}
                                          className="w-9 h-full flex items-center justify-center text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 transition-colors"
                                        >
                                          -
                                        </button>
                                        <span className="w-9 text-center font-mono tabular-nums text-sm font-semibold text-sky-900 border-x border-slate-200">
                                          {kktpVal}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => handleChangeTpKktpCount(tIdx, kktpVal + 1)}
                                          disabled={kktpVal >= 8}
                                          aria-label={`Tambah KKTP TP ${tIdx + 1} Kelas ${activeConfigGrade}`}
                                          className="w-9 h-full flex items-center justify-center text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 transition-colors"
                                        >
                                          +
                                        </button>
                                      </div>
                                    </div>

                                    {/* Input Deskripsi KKTP Simetris */}
                                    <div className="space-y-1.5">
                                      <span className="sm:hidden block text-xs font-medium text-slate-700">
                                        Deskripsi KKTP (Opsional)
                                      </span>
                                      <div
                                        className={`grid gap-2 ${
                                          hasMultipleKktp ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'
                                        }`}
                                      >
                                        {Array.from({ length: kktpVal }, (_, kIdx) => (
                                          <div
                                            key={kIdx}
                                            className="flex items-stretch h-10 sm:h-9 bg-white border border-slate-200 hover:border-slate-300 rounded-lg overflow-hidden focus-within:ring-2 focus-within:ring-sky-700 focus-within:border-sky-700 transition-shadow"
                                          >
                                            <label
                                              htmlFor={`tp-kktp-desc-${tIdx}-${kIdx}`}
                                              className="inline-flex items-center justify-center min-w-[2.5rem] px-2 bg-slate-50 border-r border-slate-200 font-mono tabular-nums text-[11px] font-semibold text-slate-600 select-none shrink-0"
                                            >
                                              K{kIdx + 1}
                                            </label>
                                            <input
                                              id={`tp-kktp-desc-${tIdx}-${kIdx}`}
                                              type="text"
                                              maxLength={100}
                                              value={kktpLabels[kIdx] || ''}
                                              onChange={(e) =>
                                                handleChangeTpKktpLabel(tIdx, kIdx, e.target.value)
                                              }
                                              aria-label={`Deskripsi KKTP ${kIdx + 1} TP ${tIdx + 1} Kelas ${activeConfigGrade}`}
                                              placeholder={
                                                kktpVal === 1
                                                  ? 'Deskripsi KKTP (opsional)...'
                                                  : `Deskripsi KKTP ${kIdx + 1} (opsional)...`
                                              }
                                              className="flex-1 min-w-0 h-full px-2.5 text-xs sm:text-[13px] text-slate-900 bg-transparent placeholder:text-slate-400 focus:outline-none"
                                            />
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  </div>

                                  {/* Desktop Kontrol Jumlah KKTP & Hitungan Sejajar */}
                                  <div className="hidden sm:flex sm:w-[236px] sm:shrink-0 items-center justify-between gap-2.5">
                                    <div className="inline-flex items-center border border-slate-300 rounded-lg overflow-hidden bg-white h-9 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => handleChangeTpKktpCount(tIdx, kktpVal - 1)}
                                        disabled={kktpVal <= 1}
                                        aria-label={`Kurangi KKTP TP ${tIdx + 1} Kelas ${activeConfigGrade}`}
                                        className="w-8 h-full flex items-center justify-center text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 transition-colors"
                                      >
                                        -
                                      </button>
                                      <span className="w-8 text-center font-mono tabular-nums text-sm font-semibold text-sky-900 border-x border-slate-200">
                                        {kktpVal}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => handleChangeTpKktpCount(tIdx, kktpVal + 1)}
                                        disabled={kktpVal >= 8}
                                        aria-label={`Tambah KKTP TP ${tIdx + 1} Kelas ${activeConfigGrade}`}
                                        className="w-8 h-full flex items-center justify-center text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 transition-colors"
                                      >
                                        +
                                      </button>
                                    </div>
                                    <span
                                      className={`text-xs text-right tabular-nums whitespace-nowrap ${
                                        hasMultipleKktp
                                          ? 'font-medium text-sky-800'
                                          : 'text-slate-500'
                                      }`}
                                    >
                                      {hasMultipleKktp
                                        ? `Rata-rata ${kktpVal} KKTP`
                                        : '1 nilai langsung'}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </AnimatedTabPanel>
                  );
                })()}
              </div>

              {/* 5. Atur Jam Mengajar per Rombel */}
              {(onSaveSchedule || Object.keys(schedules).length > 0) && (
                <SubjectScheduleEditorSection
                  subject={activeDraft}
                  allSubjects={drafts}
                  isSubjectPersisted={activePersistedSubjectIds.has(activeDraft.id)}
                  activeRombels={activeRombels}
                  schedules={schedules}
                  schoolMembers={schoolMembers}
                  adminUsers={adminUsers}
                  defaultSemester={defaultSemester}
                  academicYear={academicYear}
                  isAdmin={isAdmin}
                  currentUserUid={currentUserUid}
                  onSaveSchedule={onSaveSchedule}
                  onDeleteSchedule={onDeleteSchedule}
                />
              )}
            </AnimatedTabPanel>
          )}
        </AnimatedSection>
      </div>

      {/* Footer Aksi Halaman */}
      <AnimatedSection delay={0.16} className="bg-white border border-slate-200/80 rounded-xl px-4 sm:px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <span className="text-xs sm:text-[13px] text-slate-600 leading-relaxed">
          {isAdmin
            ? 'Kolom TP, KKTP, SLM, dan nama guru mapel pada halaman Input Nilai otomatis menyesuaikan setiap tingkat kelas.'
            : 'Anda hanya dapat mengelola & mengisi nilai untuk mata pelajaran tanggung jawab Anda sendiri.'}
        </span>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:items-center gap-2.5 w-full lg:w-auto shrink-0">
          <button
            type="button"
            onClick={onBackToGradebook}
            className="order-2 sm:order-1 w-full lg:w-auto min-h-[42px] sm:min-h-[40px] inline-flex items-center justify-center px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            Kembali ke Input Nilai
          </button>
          <button
            type="submit"
            className="order-1 sm:order-2 w-full lg:w-auto min-h-[42px] sm:min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900 transition-colors whitespace-nowrap shrink-0"
          >
            <Check className="w-4 h-4" aria-hidden="true" />
            Simpan &amp; Sinkronkan ke Input Nilai
          </button>
        </div>
      </AnimatedSection>
        </form>
      )}
    </div>
  );
};
