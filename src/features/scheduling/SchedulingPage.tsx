import React, { useEffect, useMemo, useState } from 'react';
import {
  Clock,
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
  SELECT_CLS,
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
import { TimetablePeriodEditor } from './TimetablePeriodEditor';
import { ManualSchedulePage } from './ManualSchedulePage';
import {
  ClassSchedulePanel,
  MasterPrintSchedulePanel,
  TeacherPersonalSchedulePanel,
} from './TimetablePrintViews';
import {
  CopyScheduleModal,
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

type AdminPrimaryTab = 'overview' | 'schedule' | 'validation' | 'operations' | 'print_settings';
type ScheduleSubTab = 'matrix' | 'tambah_jadwal' | 'pembagian' | 'jam_waktu';
type PrintSettingsSubTab = 'per_guru' | 'per_kelas' | 'cetak_induk' | 'alokasi_waktu';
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

  const [primaryTab, setPrimaryTab] = useState<AdminPrimaryTab>('overview');
  const [scheduleSubTab, setScheduleSubTab] = useState<ScheduleSubTab>('matrix');
  const [printSubTab, setPrintSubTab] = useState<PrintSettingsSubTab>('per_guru');
  const [teacherTab, setTeacherTab] = useState<TeacherSchedulingTab>('my_schedule');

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
          ? `Jadwal tersimpan (${fullValidation.invalidCount} konflik keras perlu diperbaiki).`
          : 'Jadwal sekolah berhasil disimpan.',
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
        `Jadwal v${nextVersion} berhasil dipublikasikan, disinkronkan ke Absensi Mapel, dan notifikasi dikirim ke guru.`,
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
        `${syncedCount} blok jadwal mengajar berhasil disinkronkan ke Absensi Mata Pelajaran.`,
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
        `Permintaan ${req.requesterName} telah ${nextStatus === 'approved' ? 'disetujui' : 'ditolak'}.`,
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

  const handleJumpToSection = (target: string) => {
    if (target === 'matrix') {
      setPrimaryTab('schedule');
      setScheduleSubTab('matrix');
    } else if (target === 'tambah_jadwal') {
      setPrimaryTab('schedule');
      setScheduleSubTab('tambah_jadwal');
    } else if (target === 'pembagian') {
      setPrimaryTab('schedule');
      setScheduleSubTab('pembagian');
    } else if (target === 'jam_waktu') {
      setPrimaryTab('schedule');
      setScheduleSubTab('jam_waktu');
    } else if (target === 'validasi') {
      setPrimaryTab('validation');
    } else if (target === 'operasional') {
      setPrimaryTab('operations');
    } else if (target === 'per_guru' || target === 'per_kelas' || target === 'cetak_induk' || target === 'alokasi_waktu') {
      setPrimaryTab('print_settings');
      setPrintSubTab(target);
    } else {
      setPrimaryTab('overview');
    }
  };

  // ============================================================
  // RENDER: GURU BIASA / WALI KELAS (Jadwal Mengajar Saya)
  // ============================================================
  if (!isAdmin) {
    const pubStatus = getEffectiveTimetableStatus(activeConfig);
    return (
      <PageContainer testId="teacher-scheduling-page">
        <PageHeader
          title="Jadwal Mengajar Saya"
          description="Pantau jadwal mengajar mingguan, agenda harian, detail perangkat pembelajaran, serta status pengajuan penyesuaian jadwal."
          meta={
            <>
              <span className="font-medium text-slate-700">{currentUserName}</span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="tabular-nums">TA {academicYear}</span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span>Semester {selectedSemester}</span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <StatusBadge
                tone={pubStatus === 'published' || pubStatus === 'revised' ? 'emerald' : 'amber'}
              >
                {TIMETABLE_STATUS_LABELS[pubStatus]}
              </StatusBadge>
            </>
          }
          actions={
            <select
              aria-label="Pilih Semester"
              value={selectedSemester}
              onChange={(e) => onChangeSemester(e.target.value as Semester)}
              className={`${SELECT_CLS} !w-auto min-w-[168px] print:hidden`}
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
            className="inline-flex items-center gap-1 p-1 bg-slate-100 border border-slate-200/80 rounded-xl print:hidden"
          >
            <button
              type="button"
              role="tab"
              aria-selected={teacherTab === 'my_schedule'}
              onClick={() => setTeacherTab('my_schedule')}
              className={`relative inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                teacherTab === 'my_schedule'
                  ? 'text-slate-900'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {teacherTab === 'my_schedule' && (
                <SlidingTabIndicator
                  layoutId="teacher-schedule-tab"
                  className="bg-white rounded-lg shadow-xs border border-slate-200/80"
                />
              )}
              <UserCheck className="relative z-10 w-3.5 h-3.5" aria-hidden="true" />
              <span className="relative z-10">Jadwal Pribadi</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={teacherTab === 'homeroom_class'}
              onClick={() => setTeacherTab('homeroom_class')}
              className={`relative inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                teacherTab === 'homeroom_class'
                  ? 'text-slate-900'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {teacherTab === 'homeroom_class' && (
                <SlidingTabIndicator
                  layoutId="teacher-schedule-tab"
                  className="bg-white rounded-lg shadow-xs border border-slate-200/80"
                />
              )}
              <School className="relative z-10 w-3.5 h-3.5" aria-hidden="true" />
              <span className="relative z-10">
                Kelas Binaan ({homeroomRombels.join(', ')})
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
  // RENDER: OPERATOR / ADMIN (Clean 5-Tab Scheduling Suite)
  // ============================================================
  const pendingRequestsCount = requestsList.filter((r) => r.status === 'pending').length;
  const pubStatus = getEffectiveTimetableStatus(activeConfig);
  const totalIssuesCount = fullValidation.invalidCount + fullValidation.warningCount;

  const primaryTabs: Array<{
    id: AdminPrimaryTab;
    label: string;
    icon: React.FC<{ className?: string }>;
    badge?: string | number;
    badgeTone?: 'rose' | 'amber' | 'neutral';
  }> = [
    { id: 'overview', label: 'Ringkasan', icon: LayoutDashboard },
    { id: 'schedule', label: 'Matriks Jadwal', icon: Grid3X3 },
    {
      id: 'validation',
      label: 'Validasi & Optimasi',
      icon: ShieldCheck,
      badge: totalIssuesCount > 0 ? totalIssuesCount : undefined,
      badgeTone: fullValidation.invalidCount > 0 ? 'rose' : 'amber',
    },
    {
      id: 'operations',
      label: 'Operasional',
      icon: SlidersHorizontal,
      badge: pendingRequestsCount > 0 ? pendingRequestsCount : undefined,
      badgeTone: 'amber',
    },
    { id: 'print_settings', label: 'Cetak & Pengaturan', icon: Printer },
  ];

  return (
    <PageContainer testId="admin-scheduling-page">
      <PageHeader
        title="Penjadwalan Guru"
        description="Kelola jadwal pelajaran sekolah, validasi bentrok, publikasi resmi, dan penyesuaian sesi mengajar."
        meta={
          <>
            <span className="tabular-nums font-medium text-slate-700">TA {academicYear}</span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span>Semester {selectedSemester}</span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="tabular-nums">{rombels.length} Rombel</span>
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
                ? `${fullValidation.invalidCount} Konflik`
                : isDirty
                  ? 'Belum Disimpan'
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
              className={`${SELECT_CLS} !w-auto min-w-[132px]`}
            >
              <option value="1">Semester 1</option>
              <option value="2">Semester 2</option>
            </select>
            <button
              type="button"
              onClick={() => void handleExportExcel()}
              className={BTN_SECONDARY}
              title="Unduh seluruh jadwal sekolah dalam format Excel"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Ekspor Excel</span>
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
              <span>{isSyncingSchedules ? 'Menyinkronkan...' : 'Sinkron Absensi'}</span>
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
        footer={
          <nav
            role="tablist"
            aria-label="Navigasi Modul Penjadwalan"
            className="flex items-center gap-1 overflow-x-auto -mb-px print:hidden"
          >
            {primaryTabs.map((tab) => {
              const Icon = tab.icon;
              const isSelected = primaryTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setPrimaryTab(tab.id)}
                  className={`relative inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isSelected
                      ? 'text-sky-900 bg-sky-50/90'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                  }`}
                >
                  {isSelected && (
                    <SlidingTabIndicator
                      layoutId="admin-scheduling-primary-tab"
                      className="bg-sky-50/90 border border-sky-200/80 rounded-lg"
                    />
                  )}
                  <Icon className="relative z-10 w-3.5 h-3.5 shrink-0" />
                  <span className="relative z-10">{tab.label}</span>
                  {tab.badge !== undefined && (
                    <span
                      className={`relative z-10 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums rounded-md ${
                        tab.badgeTone === 'rose'
                          ? 'bg-rose-600 text-white'
                          : tab.badgeTone === 'amber'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        }
      />

      <AnimatedTabPanel panelKey={primaryTab}>
        {primaryTab === 'overview' && (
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
            onOpenManualModal={() => {
              setPrimaryTab('schedule');
              setScheduleSubTab('tambah_jadwal');
            }}
            onOpenCopyModal={() => setIsCopyModalOpen(true)}
            onJumpToTab={handleJumpToSection}
          />
        )}

        {primaryTab === 'schedule' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 border border-slate-200/80 rounded-xl">
                <button
                  type="button"
                  onClick={() => setScheduleSubTab('matrix')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                    scheduleSubTab === 'matrix'
                      ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Grid3X3 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Matriks Interaktif</span>
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleSubTab('tambah_jadwal')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                    scheduleSubTab === 'tambah_jadwal'
                      ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Tambah Jadwal</span>
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleSubTab('pembagian')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                    scheduleSubTab === 'pembagian'
                      ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Pembagian Jam &amp; Kurikulum</span>
                  {activeConfig.teacherLoads.length > 0 && (
                    <span className="px-1.5 py-0.5 text-[10px] font-mono bg-slate-100 text-slate-600 rounded">
                      {activeConfig.teacherLoads.length}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleSubTab('jam_waktu')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                    scheduleSubTab === 'jam_waktu'
                      ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Jam &amp; Waktu</span>
                  <span className="px-1.5 py-0.5 text-[10px] font-mono bg-slate-100 text-slate-600 rounded">
                    {activeConfig.periods.filter((p) => p.isActive !== false).length}
                  </span>
                </button>
              </div>
            </div>

            {scheduleSubTab === 'matrix' ? (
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
                onGoToPembagian={() => setScheduleSubTab('pembagian')}
                onGoToPeriods={() => setScheduleSubTab('jam_waktu')}
                onOpenManualModal={() => setScheduleSubTab('tambah_jadwal')}
                onOpenCopyModal={() => setIsCopyModalOpen(true)}
              />
            ) : scheduleSubTab === 'tambah_jadwal' ? (
              <ManualSchedulePage
                config={activeConfig}
                rombels={rombels}
                subjects={subjects}
                teachers={teachers}
                assignments={assignmentsList}
                onBack={() => setScheduleSubTab('matrix')}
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
            ) : scheduleSubTab === 'jam_waktu' ? (
              <TimetablePeriodEditor
                config={activeConfig}
                onChangeConfig={handleChangeConfig}
                onBack={() => setScheduleSubTab('matrix')}
              />
            ) : (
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
          </div>
        )}

        {primaryTab === 'validation' && (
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
            onJumpToMatrix={() => {
              setPrimaryTab('schedule');
              setScheduleSubTab('matrix');
            }}
          />
        )}

        {primaryTab === 'operations' && (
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

        {primaryTab === 'print_settings' && (
          <div className="space-y-4">
            <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 border border-slate-200/80 rounded-xl print:hidden">
              {(
                [
                  { id: 'per_guru', label: 'Jadwal per Guru', icon: UserCheck },
                  { id: 'per_kelas', label: 'Jadwal per Kelas', icon: School },
                  { id: 'cetak_induk', label: 'Jadwal Induk Sekolah', icon: Printer },
                  { id: 'alokasi_waktu', label: 'Jam Pelajaran & Kode', icon: Clock },
                ] as const
              ).map((sub) => {
                const Icon = sub.icon;
                const active = printSubTab === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setPrintSubTab(sub.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{sub.label}</span>
                  </button>
                );
              })}
            </div>

            {printSubTab === 'per_guru' && (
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

            {printSubTab === 'per_kelas' && (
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

            {printSubTab === 'cetak_induk' && (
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

            {printSubTab === 'alokasi_waktu' && (
              <TimetableSettingsPanel
                config={activeConfig}
                subjects={subjects}
                teachers={teachers}
                subjectCodeMap={subjectCodeMap}
                onChangeConfig={handleChangeConfig}
              />
            )}
          </div>
        )}
      </AnimatedTabPanel>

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
