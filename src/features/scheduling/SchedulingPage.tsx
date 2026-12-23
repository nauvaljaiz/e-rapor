import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Clock,
  FileSpreadsheet,
  Grid3X3,
  Layers,
  Printer,
  RefreshCw,
  Save,
  School,
  UserCheck,
} from 'lucide-react';
import type {
  AdminUserRecord,
  RombelId,
  SchoolMemberRecord,
  SchoolProfile,
  SchoolTimetableConfig,
  Semester,
  SubjectInfo,
  TeachingAssignment,
  TeachingSchedule,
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
  buildTimetableConfigId,
  createInitialTimetableConfig,
  detectTimetableConflicts,
  exportTimetableToExcelFile,
} from '../../utils/timetable';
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
  schedules: Record<string, TeachingSchedule>;
  timetables: Record<string, SchoolTimetableConfig>;
  onSaveTimetable: (config: SchoolTimetableConfig) => Promise<SchoolTimetableConfig>;
  onSyncTimetableToTeachingSchedules: (config: SchoolTimetableConfig) => Promise<number>;
  onOpenMySubjects: () => void;
  onOpenClassAttendance: (rombel: RombelId) => void;
}

type AdminSchedulingTab =
  | 'matrix'
  | 'pembagian'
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
  schedules,
  timetables,
  onSaveTimetable,
  onSyncTimetableToTeachingSchedules,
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

  const [adminTab, setAdminTab] = useState<AdminSchedulingTab>('matrix');
  const [teacherTab, setTeacherTab] = useState<TeacherSchedulingTab>('my_schedule');

  // Re-hydrate when period changes or incoming cloud update arrives (while clean)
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

  const handleChangeConfig = (
    updater: (prev: SchoolTimetableConfig) => SchoolTimetableConfig,
  ) => {
    if (!isAdmin) return;
    setDraftConfig((prev) => updater(prev));
    setIsDirty(true);
  };

  const handleSave = async () => {
    if (!isAdmin || isSaving) return;
    setIsSaving(true);
    try {
      const payload: SchoolTimetableConfig = {
        ...draftConfig,
        id: periodId,
        academicYear,
        semester: selectedSemester,
        teacherCodeMap,
        subjectCodeMap,
      };
      const saved = await onSaveTimetable(payload);
      setDraftConfig(saved);
      setIsDirty(false);
      notifySuccess(
        conflicts.length > 0
          ? `Jadwal tersimpan (catatan: masih ada ${conflicts.length} bentrok guru yang perlu diselesaikan).`
          : 'Matriks penjadwalan guru berhasil disimpan ke cloud.',
      );
    } catch (error) {
      notifyError(formatCloudErrorMessage(error));
    } finally {
      setIsSaving(false);
    }
  };

  const handleSyncToAttendanceSchedules = async () => {
    if (!isAdmin || isSyncingSchedules) return;
    if (conflicts.length > 0) {
      notifyError(
        `Selesaikan ${conflicts.length} bentrok jadwal guru terlebih dahulu sebelum menyinkronkan ke Absensi Mapel.`,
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
  // RENDER: GURU BIASA / WALI KELAS (Read-Only Personal Schedule)
  // ============================================================
  if (!isAdmin) {
    return (
      <PageContainer testId="teacher-scheduling-page">
        <PageHeader
          title="Jadwal Mengajar Saya"
          description="Lihat jadwal mengajar pribadi per hari dan jam pelajaran, cetak jadwal resmi, atau buka Absensi Mata Pelajaran langsung."
          meta={
            <>
              <span className="tabular-nums font-medium text-slate-700">
                TA {academicYear}
              </span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span>Semester {selectedSemester}</span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <StatusBadge tone="sky">Dikelola Operator/Admin</StatusBadge>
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
            <TeacherPersonalSchedulePanel
              config={activeConfig}
              school={school}
              subjects={subjects}
              rombels={rombels}
              teachers={teachers}
              subjectCodeMap={subjectCodeMap}
              selectedTeacherUid={currentUserUid}
              canSelectOtherTeachers={false}
              fallbackSchedules={schedulesList}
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
  // RENDER: OPERATOR / ADMIN (Full 6-Tab Scheduling Suite)
  // ============================================================
  const adminTabs: Array<{
    id: AdminSchedulingTab;
    label: string;
    icon: React.FC<{ className?: string }>;
    badge?: string | number;
  }> = [
    {
      id: 'matrix',
      label: 'Matriks Jadwal (Edit)',
      icon: Grid3X3,
      badge: conflicts.length > 0 ? `${conflicts.length}!` : undefined,
    },
    {
      id: 'pembagian',
      label: 'Pembagian Jam & Kurikulum',
      icon: Layers,
      badge: activeConfig.teacherLoads.length || undefined,
    },
    { id: 'per_guru', label: 'Jadwal per Guru', icon: UserCheck },
    { id: 'per_kelas', label: 'Jadwal per Kelas', icon: School },
    { id: 'cetak_induk', label: 'Cetak Jadwal Induk', icon: Printer },
    { id: 'alokasi_waktu', label: 'Alokasi Waktu & Kode', icon: Clock },
  ];

  return (
    <PageContainer testId="admin-scheduling-page">
      <PageHeader
        title="Penjadwalan Guru & Matriks Jadwal Sekolah"
        description="Susun struktur kurikulum, pembagian jam guru, dan matriks jadwal anti-bentrok, lalu cetak per sekolah, per kelas, maupun per guru."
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
            <StatusBadge tone={conflicts.length > 0 ? 'rose' : isDirty ? 'amber' : 'emerald'}>
              {conflicts.length > 0
                ? `${conflicts.length} Bentrok Guru`
                : isDirty
                  ? 'Perubahan belum disimpan'
                  : 'Jadwal Tersinkron'}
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
              onClick={() => void handleExportExcel()}
              className={BTN_SECONDARY}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Ekspor Excel</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSyncToAttendanceSchedules()}
              disabled={isSyncingSchedules || conflicts.length > 0}
              className={BTN_SECONDARY}
              title="Publikasikan jadwal matriks ke Absensi Mata Pelajaran & Dashboard Guru"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isSyncingSchedules ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{isSyncingSchedules ? 'Menyinkronkan...' : 'Sinkron Absensi Mapel'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={isSaving}
              className={BTN_PRIMARY}
            >
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isSaving ? 'Menyimpan...' : 'Simpan Jadwal'}</span>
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
    </PageContainer>
  );
};
