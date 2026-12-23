import React, { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  Copy,
  FileSpreadsheet,
  Grid3X3,
  Layers,
  LayoutDashboard,
  Plus,
  Printer,
  RefreshCw,
  Save,
  School,
  ShieldCheck,
  SlidersHorizontal,
  UserCheck,
} from 'lucide-react';
import type {
  AdminUserRecord,
  AssignmentLearningPlan,
  RombelId,
  ScheduleChangeRequest,
  ScheduleNotificationItem,
  SchoolMemberRecord,
  SchoolProfile,
  SchoolTimetableConfig,
  Semester,
  SubjectInfo,
  TeachingAssignment,
  TeachingSchedule,
  TimetablePublicationStatus,
} from '../../types/rapor';
import {
  AnimatedTabPanel,
  BTN_PRIMARY,
  BTN_SECONDARY,
  PageContainer,
  PageHeader,
  SlidingTabIndicator,
  StatusBadge,
} from '../../shared/components';
import {
  buildSubjectLetterCodeMap,
  buildTeacherCodeDirectory,
  buildTimetableCellKey,
  buildTimetableConfigId,
  createInitialTimetableConfig,
  detectTimetableConflicts,
  exportTimetableToExcelFile,
  getTimetableDayLabel,
} from '../../utils/timetable';
import {
  getEffectiveTimetableStatus,
  TIMETABLE_STATUS_LABELS,
  validateTimetableSchedule,
} from '../../utils/timetableValidation';
import { formatCloudErrorMessage } from '../../core/errors';
import { notifyError, notifySuccess } from '../../utils/notifications';
import { TimetableMatrixEditor } from './TimetableMatrixEditor';
import {
  TimetableCurriculumLoadPanel,
  TimetableSettingsPanel,
} from './TimetableCurriculumLoadPanel';
import {
  ClassSchedulePanel,
  MasterPrintSchedulePanel,
  TeacherPersonalSchedulePanel,
} from './TimetablePrintViews';
import {
  CopyScheduleModal,
  ManualScheduleModal,
  TimetableDashboardPanel,
  TimetableOperationsSuite,
  TimetableValidationAssistantPanel,
} from './TimetableOperationsPanel';
import { TeacherScheduleWorkspace } from './TeacherScheduleWorkspace';

interface SchedulingPageProps {
  isAdmin: boolean;
  currentUserUid: string;
  currentUserName: string;
  homeroomRombels: RombelId[];
  school: SchoolProfile;
  selectedSemester: Semester;
  onChangeSemester: (semester: Semester) => void;
  rombels: RombelId[];
  subjects: SubjectInfo[];
  schoolMembers: SchoolMemberRecord[];
  adminUsers: AdminUserRecord[];
  assignments: Record<string, TeachingAssignment>;
  learningPlans: Record<string, AssignmentLearningPlan>;
  schedules: Record<string, TeachingSchedule>;
  timetables: Record<string, SchoolTimetableConfig>;
  scheduleChangeRequests: Record<string, ScheduleChangeRequest>;
  scheduleNotifications: ScheduleNotificationItem[];
  onSaveTimetable: (config: SchoolTimetableConfig) => Promise<SchoolTimetableConfig>;
  onSyncTimetableToTeachingSchedules: (config: SchoolTimetableConfig) => Promise<number>;
  onSubmitScheduleChangeRequest: (
    req: Omit<ScheduleChangeRequest, 'id' | 'requesterUid' | 'status' | 'createdAt' | 'updatedAt'>,
  ) => Promise<ScheduleChangeRequest>;
  onUpdateScheduleChangeRequestStatus: (
    request: ScheduleChangeRequest,
    nextStatus: ScheduleChangeRequest['status'],
    reviewNote?: string,
  ) => Promise<ScheduleChangeRequest>;
  onSendScheduleNotification: (
    payload: Omit<ScheduleNotificationItem, 'id' | 'createdBy' | 'createdAt' | 'readByUids'>,
  ) => Promise<ScheduleNotificationItem>;
  onMarkScheduleNotificationRead: (notif: ScheduleNotificationItem) => Promise<void>;
  onOpenMySubjects: (assignmentId?: string) => void;
  onOpenClassAttendance: (rombel: RombelId) => void;
}

type AdminSchedulingTab =
  | 'dashboard'
  | 'matrix'
  | 'pembagian'
  | 'validasi'
  | 'operasional'
  | 'per_guru'
  | 'per_kelas'
  | 'cetak_induk'
  | 'alokasi_waktu';

type TeacherSchedulingTab = 'my_schedule' | 'homeroom_class';

export const SchedulingPage: React.FC<SchedulingPageProps> = ({
  isAdmin,
  currentUserUid,
  currentUserName,
  homeroomRombels,
  school,
  selectedSemester,
  onChangeSemester,
  rombels,
  subjects,
  schoolMembers,
  adminUsers,
  assignments,
  learningPlans,
  schedules,
  timetables,
  scheduleChangeRequests,
  scheduleNotifications,
  onSaveTimetable,
  onSyncTimetableToTeachingSchedules,
  onSubmitScheduleChangeRequest,
  onUpdateScheduleChangeRequestStatus,
  onSendScheduleNotification,
  onMarkScheduleNotificationRead,
  onOpenMySubjects,
  onOpenClassAttendance,
}) => {
  const academicYear = school.academicYear || '2025/2026';
  const periodId = useMemo(
    () => buildTimetableConfigId(academicYear, selectedSemester),
    [academicYear, selectedSemester],
  );

  const persistedConfig = useMemo<SchoolTimetableConfig>(() => {
    const existing = timetables[periodId];
    if (existing) return existing;
    return createInitialTimetableConfig({
      academicYear,
      semester: selectedSemester,
      school,
      subjects,
      rombels,
    });
  }, [timetables, periodId, academicYear, selectedSemester, school, subjects, rombels]);

  const [draftConfig, setDraftConfig] = useState<SchoolTimetableConfig>(persistedConfig);
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isSyncingSchedules, setIsSyncingSchedules] = useState(false);

  const [adminTab, setAdminTab] = useState<AdminSchedulingTab>('dashboard');
  const [teacherTab, setTeacherTab] = useState<TeacherSchedulingTab>('my_schedule');
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [isCopyModalOpen, setIsCopyModalOpen] = useState(false);

  useEffect(() => {
    if (!isDirty) {
      setDraftConfig(persistedConfig);
    }
  }, [persistedConfig, isDirty]);

  useEffect(() => {
    setDraftConfig(persistedConfig);
    setIsDirty(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [periodId]);

  const activeConfig = isAdmin ? draftConfig : persistedConfig;

  const assignmentsList = useMemo(() => Object.values(assignments || {}), [assignments]);
  const schedulesList = useMemo(() => Object.values(schedules || {}), [schedules]);
  const requestsList = useMemo(
    () =>
      Object.values(scheduleChangeRequests || {})
        .filter((r) => r.academicYear === academicYear && r.semester === selectedSemester)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [scheduleChangeRequests, academicYear, selectedSemester],
  );
  const periodNotifications = useMemo(
    () =>
      (scheduleNotifications || []).filter(
        (n) => n.academicYear === academicYear && n.semester === selectedSemester,
      ),
    [scheduleNotifications, academicYear, selectedSemester],
  );

  const { teachers, codeByUid: teacherCodeMap } = useMemo(() => {
    const mergedMembers = [...schoolMembers];
    if (currentUserUid && !mergedMembers.some((m) => m.uid === currentUserUid)) {
      mergedMembers.push({
        uid: currentUserUid,
        displayName: currentUserName,
        role: isAdmin ? 'admin' : 'teacher',
        assignedSubjectIds: [],
        assignedRombels: [],
      });
    }
    return buildTeacherCodeDirectory({
      schoolMembers: mergedMembers,
      adminUsers,
      assignments: assignmentsList,
      existingLoads: activeConfig.teacherLoads,
      existingCodeMap: activeConfig.teacherCodeMap,
    });
  }, [
    schoolMembers,
    currentUserUid,
    currentUserName,
    isAdmin,
    adminUsers,
    assignmentsList,
    activeConfig.teacherLoads,
    activeConfig.teacherCodeMap,
  ]);

  const subjectCodeMap = useMemo(
    () => buildSubjectLetterCodeMap(subjects, activeConfig.subjectCodeMap),
    [subjects, activeConfig.subjectCodeMap],
  );

  const [selectedAdminTeacherUid, setSelectedAdminTeacherUid] = useState<string>(
    teachers[0]?.uid || currentUserUid,
  );
  const effectiveAdminTeacherUid = teachers.some((t) => t.uid === selectedAdminTeacherUid)
    ? selectedAdminTeacherUid
    : teachers[0]?.uid || currentUserUid;

  const { conflicts, conflictCellKeys } = useMemo(
    () => detectTimetableConflicts(activeConfig, rombels),
    [activeConfig, rombels],
  );

  const fullValidation = useMemo(
    () =>
      validateTimetableSchedule({
        config: activeConfig,
        rombels,
        subjects,
        assignments: assignmentsList,
      }),
    [activeConfig, rombels, subjects, assignmentsList],
  );

  const handleChangeConfig = (
    updater: (prev: SchoolTimetableConfig) => SchoolTimetableConfig,
  ) => {
    if (!isAdmin) return;
    setDraftConfig((prev) => updater(prev));
    setIsDirty(true);
  };

  const handleSave = async (overrideConfig?: SchoolTimetableConfig, logSummary?: string) => {
    if (!isAdmin || isSaving) return;
    setIsSaving(true);
    try {
      const base = overrideConfig || draftConfig;
      const nowIso = new Date().toISOString();
      const nextLogs = logSummary
        ? [
            {
              id: `log_${Date.now()}`,
              timestamp: nowIso,
              actorUid: currentUserUid,
              actorName: currentUserName,
              action: 'save' as const,
              summary: logSummary,
            },
            ...(base.changeLogs || []),
          ].slice(0, 100)
        : base.changeLogs;

      const payload: SchoolTimetableConfig = {
        ...base,
        id: periodId,
        academicYear,
        semester: selectedSemester,
        teacherCodeMap,
        subjectCodeMap,
        ...(nextLogs ? { changeLogs: nextLogs } : {}),
      };
      const saved = await onSaveTimetable(payload);
      setDraftConfig(saved);
      setIsDirty(false);
      notifySuccess(
        fullValidation.invalidCount > 0
          ? `Jadwal tersimpan (catatan: masih ada ${fullValidation.invalidCount} konflik keras yang perlu diselesaikan).`
          : 'Matriks penjadwalan guru berhasil disimpan ke cloud.',
      );
    } catch (error) {
      notifyError(formatCloudErrorMessage(error));
    } finally {
      setIsSaving(false);
    }
  };

  const handlePublishSchedule = async (notes: string) => {
    if (!isAdmin) return;
    if (fullValidation.invalidCount > 0) {
      notifyError(
        `Selesaikan ${fullValidation.invalidCount} konflik keras terlebih dahulu sebelum mempublikasikan jadwal.`,
      );
      return;
    }
    const nowIso = new Date().toISOString();
    const prevStatus = getEffectiveTimetableStatus(draftConfig);
    const nextVersion = (draftConfig.version || 0) + 1;
    const nextStatus: TimetablePublicationStatus =
      prevStatus === 'published' || prevStatus === 'revised' ? 'revised' : 'published';

    const nextConfig: SchoolTimetableConfig = {
      ...draftConfig,
      id: periodId,
      academicYear,
      semester: selectedSemester,
      status: nextStatus,
      version: nextVersion,
      publishedAt: nowIso,
      publishedBy: currentUserUid,
      publishedByName: currentUserName,
      publicationNotes: notes.trim() || undefined,
      publications: [
        {
          version: nextVersion,
          status: nextStatus,
          publishedAt: nowIso,
          publishedBy: currentUserUid,
          publishedByName: currentUserName,
          notes: notes.trim() || undefined,
        },
        ...(draftConfig.publications || []),
      ].slice(0, 50),
      changeLogs: [
        {
          id: `log_${Date.now()}`,
          timestamp: nowIso,
          actorUid: currentUserUid,
          actorName: currentUserName,
          action: 'publish' as const,
          summary: `${nextStatus === 'revised' ? 'Mempublikasikan revisi' : 'Mempublikasikan'} jadwal v${nextVersion}${notes.trim() ? `: ${notes.trim()}` : ''}`,
        },
        ...(draftConfig.changeLogs || []),
      ].slice(0, 100),
      teacherCodeMap,
      subjectCodeMap,
    };

    try {
      const saved = await onSaveTimetable(nextConfig);
      setDraftConfig(saved);
      setIsDirty(false);
      await onSyncTimetableToTeachingSchedules(saved);
      await onSendScheduleNotification({
        timetableId: periodId,
        academicYear,
        semester: selectedSemester,
        recipientUid: 'all',
        type: nextStatus === 'revised' ? 'changed' : 'published',
        title:
          nextStatus === 'revised'
            ? `Revisi Jadwal v${nextVersion} Diterbitkan`
            : `Jadwal Pelajaran TA ${academicYear} Sem ${selectedSemester} Diterbitkan`,
        message:
          notes.trim() ||
          `Operator/Admin Sekolah telah mempublikasikan jadwal mengajar resmi v${nextVersion}. Silakan periksa halaman Jadwal Mengajar Saya.`,
      });
      notifySuccess(
        `Jadwal v${nextVersion} berhasil dipublikasikan, disinkronkan ke Absensi Mapel, dan notifikasi dikirim ke semua guru.`,
      );
    } catch (error) {
      notifyError(formatCloudErrorMessage(error));
    }
  };

  const handleChangePublicationStatus = async (status: TimetablePublicationStatus) => {
    if (!isAdmin) return;
    if (status === 'valid' && fullValidation.invalidCount > 0) {
      notifyError('Jadwal belum dapat ditandai Valid karena masih ada konflik keras.');
      return;
    }
    const nowIso = new Date().toISOString();
    const nextConfig: SchoolTimetableConfig = {
      ...draftConfig,
      status,
      changeLogs: [
        {
          id: `log_${Date.now()}`,
          timestamp: nowIso,
          actorUid: currentUserUid,
          actorName: currentUserName,
          action: 'status_change' as const,
          summary: `Mengubah status jadwal menjadi ${TIMETABLE_STATUS_LABELS[status]}`,
        },
        ...(draftConfig.changeLogs || []),
      ].slice(0, 100),
    };
    await handleSave(nextConfig);
  };

  const handleSyncToAttendanceSchedules = async () => {
    if (!isAdmin || isSyncingSchedules) return;
    if (fullValidation.invalidCount > 0) {
      notifyError(
        `Selesaikan ${fullValidation.invalidCount} konflik jadwal terlebih dahulu sebelum menyinkronkan ke Absensi Mapel.`,
      );
      return;
    }
    setIsSyncingSchedules(true);
    try {
      const payload: SchoolTimetableConfig = {
        ...draftConfig,
        id: periodId,
        academicYear,
        semester: selectedSemester,
        teacherCodeMap,
        subjectCodeMap,
      };
      if (isDirty) {
        await onSaveTimetable(payload);
        setIsDirty(false);
      }
      const syncedCount = await onSyncTimetableToTeachingSchedules(payload);
      notifySuccess(
        `${syncedCount} blok jadwal mengajar berhasil disinkronkan ke Absensi Mata Pelajaran & Dashboard Guru.`,
      );
    } catch (error) {
      notifyError(formatCloudErrorMessage(error));
    } finally {
      setIsSyncingSchedules(false);
    }
  };

  const handleReviewChangeRequest = async (
    req: ScheduleChangeRequest,
    nextStatus: 'approved' | 'rejected',
    reviewNote: string,
  ) => {
    try {
      await onUpdateScheduleChangeRequestStatus(req, nextStatus, reviewNote);
      await onSendScheduleNotification({
        timetableId: periodId,
        academicYear,
        semester: selectedSemester,
        recipientUid: req.requesterUid,
        type: nextStatus === 'approved' ? 'request_approved' : 'request_rejected',
        title:
          nextStatus === 'approved'
            ? `Permintaan Perubahan Jadwal Disetujui · Kelas ${req.sourceRombel}`
            : `Permintaan Perubahan Jadwal Ditolak · Kelas ${req.sourceRombel}`,
        message: reviewNote.trim()
          ? `Permintaan Anda untuk ${getTimetableDayLabel(req.sourceDay)} Jam ${req.sourcePeriodNo} ${nextStatus === 'approved' ? 'disetujui' : 'ditolak'}. Catatan: ${reviewNote.trim()}`
          : `Permintaan perubahan jadwal Anda untuk ${getTimetableDayLabel(req.sourceDay)} Jam ${req.sourcePeriodNo} telah ${nextStatus === 'approved' ? 'disetujui' : 'ditolak'} oleh ${currentUserName}.`,
        relatedCellKey: req.sourceCellKey,
      });
      notifySuccess(
        `Permintaan ${req.requesterName} telah ${nextStatus === 'approved' ? 'disetujui' : 'ditolak'} & notifikasi dikirim.`,
      );
    } catch (error) {
      notifyError(formatCloudErrorMessage(error));
    }
  };

  const handleExportExcel = async (focusTeacherUid?: string) => {
    try {
      await exportTimetableToExcelFile({
        config: activeConfig,
        school,
        subjects,
        rombels,
        teachers,
        subjectCodeMap,
        teacherCodeMap,
        focusTeacherUid,
      });
      notifySuccess('File Excel jadwal pelajaran berhasil diunduh.');
    } catch (error) {
      notifyError(formatCloudErrorMessage(error));
    }
  };

  const handlePrint = () => {
    window.print();
  };

  // ============================================================
  // RENDER: GURU BIASA / WALI KELAS (Jadwal Mengajar Saya)
  // ============================================================
  if (!isAdmin) {
    return (
      <PageContainer testId="teacher-scheduling-page">
        <PageHeader
          title="Jadwal Mengajar Saya"
          description="Pusat jadwal mengajar pribadi, agenda harian, detail perangkat pembelajaran (TP/KKTP), notifikasi perubahan, dan pengajuan penyesuaian jadwal."
          meta={
            <>
              <span className="font-medium text-slate-700">{currentUserName}</span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="tabular-nums font-medium text-slate-700">
                TA {academicYear}
              </span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span>Semester {selectedSemester}</span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <StatusBadge tone="sky">
                {TIMETABLE_STATUS_LABELS[getEffectiveTimetableStatus(activeConfig)]}
              </StatusBadge>
            </>
          }
          actions={
            <select
              aria-label="Pilih Semester"
              value={selectedSemester}
              onChange={(e) => onChangeSemester(e.target.value as Semester)}
              className="h-9 px-3 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-700 print:hidden"
            >
              <option value="1">Semester 1 (Ganjil)</option>
              <option value="2">Semester 2 (Genap)</option>
            </select>
          }
        />

        {homeroomRombels.length > 0 && (
          <div
            role="tablist"
            aria-label="Mode Jadwal Guru"
            className="inline-flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-xl print:hidden"
          >
            <button
              type="button"
              role="tab"
              aria-selected={teacherTab === 'my_schedule'}
              onClick={() => setTeacherTab('my_schedule')}
              className={`relative inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors ${
                teacherTab === 'my_schedule'
                  ? 'text-white'
                  : 'text-slate-700 hover:bg-white/70'
              }`}
            >
              {teacherTab === 'my_schedule' && (
                <SlidingTabIndicator
                  layoutId="teacher-schedule-tab"
                  className="bg-sky-800 rounded-lg shadow-xs"
                />
              )}
              <UserCheck className="relative z-10 w-3.5 h-3.5" aria-hidden="true" />
              <span className="relative z-10">Jadwal Mengajar Saya</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={teacherTab === 'homeroom_class'}
              onClick={() => setTeacherTab('homeroom_class')}
              className={`relative inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors ${
                teacherTab === 'homeroom_class'
                  ? 'text-white'
                  : 'text-slate-700 hover:bg-white/70'
              }`}
            >
              {teacherTab === 'homeroom_class' && (
                <SlidingTabIndicator
                  layoutId="teacher-schedule-tab"
                  className="bg-sky-800 rounded-lg shadow-xs"
                />
              )}
              <School className="relative z-10 w-3.5 h-3.5" aria-hidden="true" />
              <span className="relative z-10">
                Jadwal Kelas Binaan ({homeroomRombels.join(', ')})
              </span>
            </button>
          </div>
        )}

        <AnimatedTabPanel panelKey={teacherTab}>
          {teacherTab === 'homeroom_class' && homeroomRombels.length > 0 ? (
            <ClassSchedulePanel
              config={activeConfig}
              school={school}
              subjects={subjects}
              rombels={homeroomRombels}
              subjectCodeMap={subjectCodeMap}
              teacherCodeMap={teacherCodeMap}
              onPrint={handlePrint}
              onExportExcel={() => void handleExportExcel(currentUserUid)}
            />
          ) : (
            <TeacherScheduleWorkspace
              config={activeConfig}
              school={school}
              subjects={subjects}
              rombels={rombels}
              teachers={teachers}
              subjectCodeMap={subjectCodeMap}
              currentUserUid={currentUserUid}
              currentUserName={currentUserName}
              assignments={assignments}
              learningPlans={learningPlans}
              fallbackSchedules={schedulesList}
              changeRequests={requestsList}
              notifications={periodNotifications}
              onSubmitChangeRequest={onSubmitScheduleChangeRequest}
              onCancelChangeRequest={async (req) => {
                try {
                  await onUpdateScheduleChangeRequestStatus(req, 'cancelled');
                  notifySuccess('Permintaan perubahan jadwal dibatalkan.');
                } catch (err) {
                  notifyError(formatCloudErrorMessage(err));
                }
              }}
              onMarkNotificationRead={onMarkScheduleNotificationRead}
              onPrint={handlePrint}
              onExportExcel={() => void handleExportExcel(currentUserUid)}
              onOpenMySubjects={onOpenMySubjects}
              onOpenClassAttendance={onOpenClassAttendance}
            />
          )}
        </AnimatedTabPanel>
      </PageContainer>
    );
  }

  // ============================================================
  // RENDER: OPERATOR / ADMIN (Full Scheduling Management Suite)
  // ============================================================
  const pendingRequestsCount = requestsList.filter((r) => r.status === 'pending').length;
  const pubStatus = getEffectiveTimetableStatus(activeConfig);

  const adminTabs: Array<{
    id: AdminSchedulingTab;
    label: string;
    icon: React.FC<{ className?: string }>;
    badge?: string | number;
  }> = [
    { id: 'dashboard', label: 'Dashboard & Kalender', icon: LayoutDashboard },
    {
      id: 'matrix',
      label: 'Matriks Jadwal (Edit)',
      icon: Grid3X3,
      badge: fullValidation.invalidCount > 0 ? `${fullValidation.invalidCount}!` : undefined,
    },
    {
      id: 'pembagian',
      label: 'Pembagian Jam & Kurikulum',
      icon: Layers,
      badge: activeConfig.teacherLoads.length || undefined,
    },
    {
      id: 'validasi',
      label: 'Validasi & Optimasi',
      icon: ShieldCheck,
      badge:
        fullValidation.invalidCount + fullValidation.warningCount > 0
          ? fullValidation.invalidCount + fullValidation.warningCount
          : undefined,
    },
    {
      id: 'operasional',
      label: 'Ruangan, Ketersediaan & Usulan',
      icon: SlidersHorizontal,
      badge: pendingRequestsCount > 0 ? pendingRequestsCount : undefined,
    },
    { id: 'per_guru', label: 'Jadwal per Guru', icon: UserCheck },
    { id: 'per_kelas', label: 'Jadwal per Kelas', icon: School },
    { id: 'cetak_induk', label: 'Cetak Jadwal Induk', icon: Printer },
    { id: 'alokasi_waktu', label: 'Alokasi Waktu & Kode', icon: Clock },
  ];

  return (
    <PageContainer testId="admin-scheduling-page">
      <PageHeader
        title="Manajemen Penjadwalan Guru & Jadwal Sekolah"
        description="Susun, validasi bentrok, optimalkan distribusi jam, publikasikan jadwal resmi, dan kelola penggantian sesi secara terpusat."
        meta={
          <>
            <span className="tabular-nums font-medium text-slate-700">
              TA {academicYear}
            </span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span>Semester {selectedSemester}</span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="tabular-nums">{rombels.length} Kelas</span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <StatusBadge
              tone={
                fullValidation.invalidCount > 0
                  ? 'rose'
                  : isDirty
                    ? 'amber'
                    : pubStatus === 'published' || pubStatus === 'revised'
                      ? 'emerald'
                      : 'sky'
              }
            >
              {fullValidation.invalidCount > 0
                ? `${fullValidation.invalidCount} Konflik Keras`
                : isDirty
                  ? 'Draf belum disimpan'
                  : `${TIMETABLE_STATUS_LABELS[pubStatus]} v${activeConfig.version || 1}`}
            </StatusBadge>
          </>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <select
              aria-label="Pilih Semester Penjadwalan"
              value={selectedSemester}
              onChange={(e) => onChangeSemester(e.target.value as Semester)}
              className="h-9 px-3 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-700"
            >
              <option value="1">Semester 1</option>
              <option value="2">Semester 2</option>
            </select>
            <button
              type="button"
              onClick={() => setIsManualModalOpen(true)}
              className={BTN_SECONDARY}
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Tambah Manual</span>
            </button>
            <button
              type="button"
              onClick={() => setIsCopyModalOpen(true)}
              className={BTN_SECONDARY}
            >
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Salin Jadwal</span>
            </button>
            <button
              type="button"
              onClick={() => void handleExportExcel()}
              className={BTN_SECONDARY}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Excel</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSyncToAttendanceSchedules()}
              disabled={isSyncingSchedules || fullValidation.invalidCount > 0}
              className={BTN_SECONDARY}
              title="Sinkronkan matriks ke Absensi Mata Pelajaran & Dashboard Guru"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isSyncingSchedules ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{isSyncingSchedules ? 'Sinkron...' : 'Sinkron Absensi'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSave(undefined, 'Menyimpan pembaruan matriks jadwal')}
              disabled={isSaving}
              className={BTN_PRIMARY}
            >
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isSaving ? 'Menyimpan...' : 'Simpan Draf'}</span>
            </button>
          </div>
        }
      />

      {/* Tab Bar */}
      <div
        role="tablist"
        aria-label="Navigasi Modul Penjadwalan"
        className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-xl print:hidden"
      >
        {adminTabs.map((tab) => {
          const Icon = tab.icon;
          const isSelected = adminTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setAdminTab(tab.id)}
              className={`relative inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors ${
                isSelected
                  ? 'text-white'
                  : 'text-slate-700 hover:text-slate-900 hover:bg-white/70'
              }`}
            >
              {isSelected && (
                <SlidingTabIndicator
                  layoutId="admin-scheduling-tab"
                  className="bg-sky-800 rounded-lg shadow-xs"
                />
              )}
              <Icon className="relative z-10 w-3.5 h-3.5 shrink-0" />
              <span className="relative z-10 whitespace-nowrap">{tab.label}</span>
              {tab.badge !== undefined && (
                <span
                  className={`relative z-10 px-1.5 py-0.5 text-[10px] font-mono rounded ${
                    String(tab.badge).includes('!')
                      ? 'bg-rose-600 text-white'
                      : isSelected
                        ? 'bg-sky-700 text-sky-100'
                        : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <AnimatedTabPanel panelKey={adminTab}>
        {adminTab === 'dashboard' && (
          <TimetableDashboardPanel
            config={activeConfig}
            rombels={rombels}
            subjects={subjects}
            teachers={teachers}
            assignments={assignmentsList}
            validation={fullValidation}
            pendingRequestsCount={pendingRequestsCount}
            onChangeConfig={handleChangeConfig}
            onPublishSchedule={handlePublishSchedule}
            onChangePublicationStatus={handleChangePublicationStatus}
            onOpenManualModal={() => setIsManualModalOpen(true)}
            onOpenCopyModal={() => setIsCopyModalOpen(true)}
            onJumpToTab={(t) => setAdminTab(t as AdminSchedulingTab)}
          />
        )}

        {adminTab === 'matrix' && (
          <TimetableMatrixEditor
            config={activeConfig}
            subjects={subjects}
            rombels={rombels}
            teachers={teachers}
            subjectCodeMap={subjectCodeMap}
            teacherCodeMap={teacherCodeMap}
            conflicts={conflicts}
            conflictCellKeys={conflictCellKeys}
            onChangeConfig={handleChangeConfig}
            onGoToPembagian={() => setAdminTab('pembagian')}
          />
        )}

        {adminTab === 'pembagian' && (
          <TimetableCurriculumLoadPanel
            config={activeConfig}
            subjects={subjects}
            rombels={rombels}
            teachers={teachers}
            assignments={assignmentsList}
            subjectCodeMap={subjectCodeMap}
            teacherCodeMap={teacherCodeMap}
            onChangeConfig={handleChangeConfig}
          />
        )}

        {adminTab === 'validasi' && (
          <TimetableValidationAssistantPanel
            config={activeConfig}
            rombels={rombels}
            subjects={subjects}
            validation={fullValidation}
            onApplyRecommendations={(nextCfg, count) => {
              const nowIso = new Date().toISOString();
              handleChangeConfig(() => ({
                ...nextCfg,
                changeLogs: [
                  {
                    id: `log_${Date.now()}`,
                    timestamp: nowIso,
                    actorUid: currentUserUid,
                    actorName: currentUserName,
                    action: 'optimize_apply' as const,
                    summary: `Menerapkan ${count} slot rekomendasi dari Asisten Optimasi`,
                  },
                  ...(nextCfg.changeLogs || []),
                ].slice(0, 100),
              }));
              notifySuccess(`${count} slot rekomendasi berhasil diterapkan ke draf matriks.`);
            }}
            onJumpToMatrix={() => setAdminTab('matrix')}
          />
        )}

        {adminTab === 'operasional' && (
          <TimetableOperationsSuite
            config={activeConfig}
            rombels={rombels}
            subjects={subjects}
            teachers={teachers}
            changeRequests={requestsList}
            currentUserUid={currentUserUid}
            currentUserName={currentUserName}
            onChangeConfig={handleChangeConfig}
            onReviewRequest={handleReviewChangeRequest}
            onSendNotification={async (payload) => {
              await onSendScheduleNotification(payload);
            }}
          />
        )}

        {adminTab === 'per_guru' && (
          <TeacherPersonalSchedulePanel
            config={activeConfig}
            school={school}
            subjects={subjects}
            rombels={rombels}
            teachers={teachers}
            subjectCodeMap={subjectCodeMap}
            selectedTeacherUid={effectiveAdminTeacherUid}
            canSelectOtherTeachers
            onChangeTeacher={setSelectedAdminTeacherUid}
            fallbackSchedules={schedulesList}
            onPrint={handlePrint}
            onExportExcel={() => void handleExportExcel(effectiveAdminTeacherUid)}
            onOpenClassAttendance={onOpenClassAttendance}
          />
        )}

        {adminTab === 'per_kelas' && (
          <ClassSchedulePanel
            config={activeConfig}
            school={school}
            subjects={subjects}
            rombels={rombels}
            subjectCodeMap={subjectCodeMap}
            teacherCodeMap={teacherCodeMap}
            onPrint={handlePrint}
            onExportExcel={() => void handleExportExcel()}
          />
        )}

        {adminTab === 'cetak_induk' && (
          <MasterPrintSchedulePanel
            config={activeConfig}
            school={school}
            subjects={subjects}
            rombels={rombels}
            teachers={teachers}
            subjectCodeMap={subjectCodeMap}
            teacherCodeMap={teacherCodeMap}
            conflictCellKeys={conflictCellKeys}
            onPrint={handlePrint}
            onExportExcel={() => void handleExportExcel()}
          />
        )}

        {adminTab === 'alokasi_waktu' && (
          <TimetableSettingsPanel
            config={activeConfig}
            subjects={subjects}
            teachers={teachers}
            subjectCodeMap={subjectCodeMap}
            onChangeConfig={handleChangeConfig}
          />
        )}
      </AnimatedTabPanel>

      {/* Manual / Block Scheduling Modal */}
      <ManualScheduleModal
        isOpen={isManualModalOpen}
        onClose={() => setIsManualModalOpen(false)}
        config={activeConfig}
        rombels={rombels}
        subjects={subjects}
        teachers={teachers}
        assignments={assignmentsList}
        onApplyPlacement={({ day, periodNos, rombel, entry }) => {
          handleChangeConfig((prev) => {
            const nextCells = { ...prev.cells };
            for (const pNo of periodNos) {
              nextCells[buildTimetableCellKey(day, pNo, rombel)] = entry;
            }
            return { ...prev, cells: nextCells };
          });
          notifySuccess(
            `${periodNos.length} jam pelajaran (${getTimetableDayLabel(day)}, Kelas ${rombel}) ditambahkan ke draf.`,
          );
        }}
      />

      {/* Copy Schedule with Conflict Preview Modal */}
      <CopyScheduleModal
        isOpen={isCopyModalOpen}
        onClose={() => setIsCopyModalOpen(false)}
        config={activeConfig}
        allTimetables={timetables}
        rombels={rombels}
        subjects={subjects}
        assignments={assignmentsList}
        onApplyConfig={(nextCfg, summary) => {
          const nowIso = new Date().toISOString();
          handleChangeConfig(() => ({
            ...nextCfg,
            changeLogs: [
              {
                id: `log_${Date.now()}`,
                timestamp: nowIso,
                actorUid: currentUserUid,
                actorName: currentUserName,
                action: 'copy_schedule' as const,
                summary,
              },
              ...(nextCfg.changeLogs || []),
            ].slice(0, 100),
          }));
        }}
      />
    </PageContainer>
  );
};
