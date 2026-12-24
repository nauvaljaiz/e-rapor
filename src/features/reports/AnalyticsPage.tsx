import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  BookOpenCheck,
  ChevronDown,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  Grid3X3,
  Printer,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import {
  AnimatedSection,
  AnimatedTabPanel,
  BTN_PRIMARY,
  BTN_SECONDARY,
  EmptyState,
  PageContainer,
  PageHeader,
  SectionCard,
  SlidingTabIndicator,
  StatStrip,
  StatusBadge,
} from '../../shared/components';
import type {
  AssignmentLearningPlan,
  ClassAttendanceSession,
  GradeLevel,
  GradingConfig,
  RombelId,
  SchoolMemberRecord,
  SchoolProfile,
  Semester,
  Student,
  StudentRaporNote,
  StudentSubjectGrade,
  SubjectAttendanceSession,
  SubjectInfo,
  TeachingAssignment,
  TeachingSchedule,
} from '../../types/rapor';
import {
  buildAnalyticsCsv,
  buildAnalyticsReport,
  downloadAnalyticsXlsx,
  type CompetencyMasteryItem,
} from '../../utils/analytics';
import { notifySuccess } from '../../utils/notifications';
import {
  AnalyticsAttendanceScatterPanel,
  AnalyticsHeatmapAndGradeLevelPanel,
  AnalyticsInsightsAndSemesterPanel,
  RISK_BADGE_MAP,
  StudentAnalyticsDetailModal,
} from './AnalyticsDeepPanels';
import {
  AnalyticsBoxplotAndStatsPanel,
  AnalyticsDailyAttendanceAndEkskulPanel,
  AnalyticsKkmSimulatorPanel,
  AnalyticsRadarAndKktpPanel,
  AnalyticsReadinessAndTeacherPanel,
  AnalyticsSideBySideComparator,
  AnalyticsSubjectGroupPanel,
} from './AnalyticsExtendedPanels';

interface AnalyticsViewProps {
  students: Student[];
  subjects: SubjectInfo[];
  grades: Record<string, StudentSubjectGrade>;
  notes?: Record<string, StudentRaporNote>;
  attendanceLogs?: Record<string, ClassAttendanceSession>;
  subjectAttendanceSessions?: Record<string, SubjectAttendanceSession>;
  teachingAssignments?: Record<string, TeachingAssignment>;
  learningPlans?: Record<string, AssignmentLearningPlan>;
  schedules?: Record<string, TeachingSchedule>;
  config: GradingConfig;
  school: SchoolProfile;
  selectedSemester: Semester;
  onChangeSemester: (semester: Semester) => void;
  isAdmin: boolean;
  isSignedIn: boolean;
  currentMember?: SchoolMemberRecord | null;
  currentUserUid?: string;
  onOpenStudentRapor: (studentId: string) => void;
  onNavigateTab: (tab: 'gradebook' | 'subjects' | 'students') => void;
}

type AnalyticsTabId =
  | 'overview'
  | 'matrix'
  | 'competency'
  | 'attendance'
  | 'readiness'
  | 'students';
type CompetencyFilterMode = 'all' | 'tp' | 'summative';
type CompetencySortMode = 'order' | 'weakest';
type StudentTableMode = 'ranking' | 'risk' | 'remedial' | 'chronic' | 'all';

function formatScore(val: number | null, suffix = ''): string {
  if (val === null || Number.isNaN(val)) return '—';
  return `${val}${suffix}`;
}

function getCorrelationLabel(r: number | null): string {
  if (r === null) return 'Butuh minimal 3 siswa bernilai dengan variasi kehadiran';
  if (r >= 0.6)
    return `Korelasi positif kuat (r = ${r.toFixed(2)}) — kehadiran tinggi berkorelasi erat dengan nilai tinggi`;
  if (r >= 0.3)
    return `Korelasi positif sedang (r = ${r.toFixed(2)}) — kehadiran cenderung mendukung capaian nilai`;
  if (r > -0.3) return `Korelasi lemah / netral (r = ${r.toFixed(2)})`;
  return `Korelasi negatif (r = ${r.toFixed(2)}) — perlu tinjauan faktor belajar lainnya`;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  students,
  subjects,
  grades,
  notes,
  attendanceLogs,
  subjectAttendanceSessions,
  teachingAssignments,
  learningPlans,
  schedules,
  config,
  school,
  selectedSemester,
  onChangeSemester,
  isAdmin,
  isSignedIn,
  currentMember,
  currentUserUid,
  onOpenStudentRapor,
  onNavigateTab,
}) => {
  const [activeTab, setActiveTab] = useState<AnalyticsTabId>('overview');
  const [subjectFilter, setSubjectFilter] = useState<string>('ALL');
  const [gradeLevelFilter, setGradeLevelFilter] = useState<GradeLevel | 'ALL'>('ALL');
  const [rombelFilter, setRombelFilter] = useState<RombelId | 'ALL'>('ALL');
  const [competencyFilter, setCompetencyFilter] = useState<CompetencyFilterMode>('all');
  const [competencySort, setCompetencySort] = useState<CompetencySortMode>('order');
  const [studentMode, setStudentMode] = useState<StudentTableMode>('ranking');
  const [studentSearch, setStudentSearch] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);

  const report = useMemo(
    () =>
      buildAnalyticsReport({
        students,
        subjects,
        grades,
        notes,
        attendanceLogs,
        subjectAttendanceSessions,
        teachingAssignments,
        learningPlans,
        schedules,
        config,
        academicYear: school.academicYear,
        semester: selectedSemester,
        isAdmin,
        isSignedIn,
        currentMember,
        currentUserUid,
        subjectFilter,
        gradeLevelFilter,
        rombelFilter,
      }),
    [
      students,
      subjects,
      grades,
      notes,
      attendanceLogs,
      subjectAttendanceSessions,
      teachingAssignments,
      learningPlans,
      schedules,
      config,
      selectedSemester,
      isAdmin,
      isSignedIn,
      currentMember,
      currentUserUid,
      subjectFilter,
      gradeLevelFilter,
      rombelFilter,
    ],
  );

  useEffect(() => {
    if (
      subjectFilter !== 'ALL' &&
      !report.accessibleSubjects.some((s) => s.id === subjectFilter)
    ) {
      setSubjectFilter('ALL');
    }
  }, [subjectFilter, report.accessibleSubjects]);

  useEffect(() => {
    if (rombelFilter !== 'ALL' && !report.accessibleRombels.includes(rombelFilter)) {
      setRombelFilter('ALL');
    }
  }, [rombelFilter, report.accessibleRombels]);

  const availableGradeLevels = useMemo(() => {
    const set = new Set<GradeLevel>();
    for (const r of report.accessibleRombels) {
      const lvl = Number(r.charAt(0));
      if (lvl >= 1 && lvl <= 6) set.add(lvl as GradeLevel);
    }
    return Array.from(set).sort((a, b) => a - b);
  }, [report.accessibleRombels]);

  const selectableRombels = useMemo(() => {
    if (gradeLevelFilter === 'ALL') return report.accessibleRombels;
    return report.accessibleRombels.filter((r) => Number(r.charAt(0)) === gradeLevelFilter);
  }, [report.accessibleRombels, gradeLevelFilter]);

  const hasActiveFilter =
    subjectFilter !== 'ALL' || gradeLevelFilter !== 'ALL' || rombelFilter !== 'ALL';

  const handleResetFilters = () => {
    setSubjectFilter('ALL');
    setGradeLevelFilter('ALL');
    setRombelFilter('ALL');
  };

  const getScopeSlug = () =>
    subjectFilter !== 'ALL'
      ? report.activeSubjects[0]?.code || 'mapel'
      : report.scopeMode === 'admin'
        ? 'seluruh_sekolah'
        : 'mapel_saya';

  const handleExportCsv = () => {
    if (report.totalGradedEntries === 0) return;
    const csv = buildAnalyticsCsv(
      report,
      school.schoolName,
      school.academicYear,
      selectedSemester,
    );
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Analisis_Nilai_${getScopeSlug()}_Smt${selectedSemester}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    notifySuccess('Laporan analisis CSV berhasil diunduh.');
  };

  const handleExportExcel = () => {
    if (report.totalGradedEntries === 0) return;
    const fname = downloadAnalyticsXlsx(
      report,
      school.schoolName,
      school.academicYear,
      selectedSemester,
      getScopeSlug(),
    );
    notifySuccess(`Laporan analisis lengkap 8 sheet berhasil diunduh (${fname}).`);
  };

  const handlePrintAnalytics = () => {
    window.print();
  };

  const filteredCompetencies = useMemo<CompetencyMasteryItem[]>(() => {
    const base = report.competencyMastery.filter((item) => {
      if (competencyFilter === 'tp') return item.kind === 'tp';
      if (competencyFilter === 'summative') return item.kind === 'slm' || item.kind === 'sas';
      return true;
    });
    if (competencySort === 'weakest') {
      return [...base].sort((a, b) => {
        if (a.average === null && b.average === null) return 0;
        if (a.average === null) return 1;
        if (b.average === null) return -1;
        return a.average - b.average;
      });
    }
    return base;
  }, [report.competencyMastery, competencyFilter, competencySort]);

  const displayedStudents = useMemo(() => {
    const source =
      studentMode === 'remedial'
        ? report.remedialStudents
        : studentMode === 'risk'
          ? report.highRiskStudents
          : studentMode === 'chronic'
            ? report.chronicAbsentStudents
            : studentMode === 'ranking'
              ? report.topStudents
              : report.studentRows;
    const q = studentSearch.trim().toLowerCase();
    if (!q) return source;
    return source.filter(
      (row) =>
        row.student.name.toLowerCase().includes(q) ||
        row.student.nis.toLowerCase().includes(q) ||
        row.student.rombel.toLowerCase().includes(q),
    );
  }, [
    report.remedialStudents,
    report.highRiskStudents,
    report.chronicAbsentStudents,
    report.topStudents,
    report.studentRows,
    studentMode,
    studentSearch,
  ]);

  const selectedStudentRow = useMemo(
    () =>
      selectedStudentId
        ? report.studentRows.find((r) => r.student.id === selectedStudentId) || null
        : null,
    [selectedStudentId, report.studentRows],
  );

  const maxHistogramCount = useMemo(
    () => Math.max(1, ...report.scoreHistogram.map((b) => b.count)),
    [report.scoreHistogram],
  );

  const scopeLabel =
    report.scopeMode === 'admin'
      ? 'Akses Admin: Seluruh Nilai Sekolah'
      : report.scopeMode === 'teacher'
        ? 'Akses Guru: Khusus Mapel Tanggung Jawab'
        : 'Mode Lokal: Seluruh Data Perangkat';

  const iqrValue =
    report.q1Score !== null && report.q3Score !== null
      ? Math.round((report.q3Score - report.q1Score) * 10) / 10
      : null;

  const tabs: Array<{
    id: AnalyticsTabId;
    label: string;
    icon: React.FC<{ className?: string }>;
    badge?: number;
    badgeTone?: 'rose' | 'amber' | 'neutral';
  }> = [
    { id: 'overview', label: 'Ringkasan & Tren', icon: BarChart3 },
    { id: 'matrix', label: 'Matriks & Perbandingan', icon: Grid3X3 },
    { id: 'competency', label: 'Kompetensi & KKTP', icon: BookOpenCheck },
    { id: 'attendance', label: 'Kehadiran & Ekskul', icon: Activity },
    { id: 'readiness', label: 'Kesiapan Rapor & Guru', icon: ClipboardCheck },
    {
      id: 'students',
      label: 'Analisis Siswa & Risiko',
      icon: Users,
      badge: report.highRiskStudents.length > 0 ? report.highRiskStudents.length : undefined,
      badgeTone: report.studentRows.some((r) => r.riskLevel === 'high') ? 'rose' : 'amber',
    },
  ];

  return (
    <PageContainer testId="analytics-view">
      <PageHeader
        title="Analisis Nilai & Capaian Belajar"
        description="Evaluasi menyeluruh statistik nilai, tren lintas semester, peta panas kelas × mapel, kompetensi TP/SLM/SAS, korelasi kehadiran, dan deteksi dini siswa."
        meta={
          <>
            <StatusBadge tone="sky">{scopeLabel}</StatusBadge>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="tabular-nums">{report.accessibleSubjects.length} Mapel</span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="tabular-nums">{report.activeRombels.length} Rombel</span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="tabular-nums">{report.totalStudentsInScope} Siswa</span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="tabular-nums">KKM {report.kkm}</span>
          </>
        }
        actions={
          <>
            {hasActiveFilter && (
              <button type="button" onClick={handleResetFilters} className={BTN_SECONDARY}>
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset Filter</span>
              </button>
            )}
            <button
              type="button"
              onClick={handlePrintAnalytics}
              disabled={report.totalGradedEntries === 0}
              className={`${BTN_SECONDARY} print:hidden`}
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Cetak</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={report.totalGradedEntries === 0}
              className={`${BTN_SECONDARY} print:hidden`}
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={report.totalGradedEntries === 0}
              className={`${BTN_PRIMARY} print:hidden`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Ekspor Excel (8 Sheet)</span>
            </button>
          </>
        }
        footer={
          report.accessibleSubjects.length > 0 && report.totalStudentsInScope > 0 ? (
            <nav
              role="tablist"
              aria-label="Navigasi Halaman Analisis"
              className="flex items-center gap-1 overflow-x-auto -mb-px"
            >
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const isSelected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isSelected
                        ? 'text-sky-900 bg-sky-50/90'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                    }`}
                  >
                    {isSelected && (
                      <SlidingTabIndicator
                        layoutId="analytics-primary-tab"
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
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {tab.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          ) : undefined
        }
      />

      {/* Interactive Filter Toolbar */}
      <AnimatedSection
        delay={0.04}
        className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {/* Filter Mata Pelajaran */}
          <div className="min-w-0">
            <label
              htmlFor="analytics-subject-filter"
              className="block text-xs font-medium text-slate-600 mb-1.5"
            >
              Mata Pelajaran
            </label>
            <div className="relative">
              <select
                id="analytics-subject-filter"
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value)}
                disabled={report.accessibleSubjects.length === 0}
                className="appearance-none w-full h-10 pl-3 pr-9 text-sm font-medium bg-white border border-slate-200 hover:border-slate-300 rounded-lg text-slate-900 truncate focus:outline-none focus:border-sky-700 focus:ring-2 focus:ring-sky-700/20 disabled:bg-slate-50 disabled:text-slate-500"
              >
                {report.accessibleSubjects.length === 0 ? (
                  <option value="ALL">Belum ada mapel tersedia</option>
                ) : (
                  <>
                    <option value="ALL">
                      {report.scopeMode === 'teacher'
                        ? `Semua Mapel Saya (${report.accessibleSubjects.length})`
                        : `Semua Mapel (${report.accessibleSubjects.length})`}
                    </option>
                    {report.accessibleSubjects.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.code} — {sub.name}
                      </option>
                    ))}
                  </>
                )}
              </select>
              <ChevronDown
                className="w-4 h-4 text-slate-500 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
            </div>
          </div>

          {/* Filter Tingkat Kelas */}
          <div className="min-w-0">
            <label
              htmlFor="analytics-grade-filter"
              className="block text-xs font-medium text-slate-600 mb-1.5"
            >
              Tingkat Kelas
            </label>
            <div className="relative">
              <select
                id="analytics-grade-filter"
                value={gradeLevelFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  setGradeLevelFilter(val === 'ALL' ? 'ALL' : (Number(val) as GradeLevel));
                  setRombelFilter('ALL');
                }}
                disabled={availableGradeLevels.length === 0}
                className="appearance-none w-full h-10 pl-3 pr-9 text-sm font-medium bg-white border border-slate-200 hover:border-slate-300 rounded-lg text-slate-900 truncate focus:outline-none focus:border-sky-700 focus:ring-2 focus:ring-sky-700/20 disabled:bg-slate-50 disabled:text-slate-500"
              >
                <option value="ALL">Semua Tingkat</option>
                {availableGradeLevels.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    Kelas {lvl}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="w-4 h-4 text-slate-500 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
            </div>
          </div>

          {/* Filter Rombel */}
          <div className="min-w-0">
            <label
              htmlFor="analytics-rombel-filter"
              className="block text-xs font-medium text-slate-600 mb-1.5"
            >
              Rombongan Belajar
            </label>
            <div className="relative">
              <select
                id="analytics-rombel-filter"
                value={rombelFilter}
                onChange={(e) => setRombelFilter(e.target.value)}
                disabled={selectableRombels.length === 0}
                className="appearance-none w-full h-10 pl-3 pr-9 text-sm font-medium bg-white border border-slate-200 hover:border-slate-300 rounded-lg text-slate-900 truncate focus:outline-none focus:border-sky-700 focus:ring-2 focus:ring-sky-700/20 disabled:bg-slate-50 disabled:text-slate-500"
              >
                <option value="ALL">Semua Rombel ({selectableRombels.length})</option>
                {selectableRombels.map((r) => (
                  <option key={r} value={r}>
                    Kelas {r}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="w-4 h-4 text-slate-500 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
            </div>
          </div>

          {/* Filter Semester */}
          <div className="min-w-0">
            <label
              htmlFor="analytics-semester-filter"
              className="block text-xs font-medium text-slate-600 mb-1.5"
            >
              Semester
            </label>
            <div className="relative">
              <select
                id="analytics-semester-filter"
                value={selectedSemester}
                onChange={(e) => onChangeSemester(e.target.value as Semester)}
                className="appearance-none w-full h-10 pl-3 pr-9 text-sm font-medium bg-white border border-slate-200 hover:border-slate-300 rounded-lg text-slate-900 truncate focus:outline-none focus:border-sky-700 focus:ring-2 focus:ring-sky-700/20"
              >
                <option value="1">Semester 1</option>
                <option value="2">Semester 2</option>
              </select>
              <ChevronDown
                className="w-4 h-4 text-slate-500 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
            </div>
          </div>
        </div>
      </AnimatedSection>

      {/* Empty States */}
      {report.accessibleSubjects.length === 0 ? (
        <EmptyState
          title={
            report.scopeMode === 'teacher'
              ? 'Belum Ada Mata Pelajaran Tanggung Jawab di Akun Anda'
              : 'Belum Ada Mata Pelajaran untuk Dianalisis'
          }
          description={
            report.scopeMode === 'teacher'
              ? 'Halaman analisis hanya menampilkan mata pelajaran yang secara resmi ditugaskan oleh Operator/Admin Sekolah kepada akun Anda.'
              : 'Tambahkan atau muat master mata pelajaran Kurikulum Merdeka SD terlebih dahulu untuk mulai melihat analisis nilai.'
          }
          action={
            <button
              type="button"
              onClick={() => onNavigateTab('subjects')}
              className={BTN_PRIMARY}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {report.scopeMode === 'teacher'
                  ? 'Lihat Mata Pelajaran Saya'
                  : 'Katalog Mapel & Penugasan'}
              </span>
            </button>
          }
        />
      ) : report.totalStudentsInScope === 0 ? (
        <EmptyState
          title="Belum Ada Siswa pada Filter Ini"
          description={
            isAdmin
              ? 'Tambahkan atau impor data siswa di halaman Siswa, atau ubah filter rombel agar analisis nilai dapat ditampilkan.'
              : 'Belum ada data siswa pada filter ini. Ubah filter rombel/mata pelajaran atau hubungi Admin Sekolah.'
          }
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('students')}
                  className={BTN_PRIMARY}
                >
                  Kelola / Impor Siswa
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigateTab('gradebook')}
                className={isAdmin ? BTN_SECONDARY : BTN_PRIMARY}
              >
                Buka Input Nilai
              </button>
            </div>
          }
        />
      ) : (
        <>
          {report.totalGradedEntries === 0 && (
            <div className="bg-sky-50/70 border border-sky-200 rounded-xl px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs sm:text-[13px] text-sky-950 leading-relaxed">
                Belum ada nilai yang diinput untuk Semester {selectedSemester} pada filter ini. Isi nilai di halaman Input Nilai agar seluruh grafik dan statistik terisi otomatis.
              </p>
              <button
                type="button"
                onClick={() => onNavigateTab('gradebook')}
                className={BTN_PRIMARY}
              >
                Mulai Input Nilai
              </button>
            </div>
          )}

          <AnimatedTabPanel panelKey={activeTab}>
            {/* ===================================================== */}
            {/* TAB 1: RINGKASAN & TREN                               */}
            {/* ===================================================== */}
            {activeTab === 'overview' && (
              <div className="space-y-5">
                {/* 8-Metric Statistical KPI Matrix */}
                <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Ringkasan Statistik Utama
                    </h3>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {report.totalGradedEntries} dari {report.totalExpectedEntries} entri nilai terisi
                    </span>
                  </div>

                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200/80">
                    <div className="bg-white p-4 sm:p-5 flex flex-col justify-between gap-1.5">
                      <span className="text-xs font-medium text-slate-500">Rata-rata Nilai Akhir</span>
                      <span className="font-mono tabular-nums text-2xl font-semibold text-slate-900 leading-none">
                        {formatScore(report.meanScore)}
                      </span>
                      <span
                        className={`text-[11px] leading-snug tabular-nums ${
                          report.deltaFromKkm === null
                            ? 'text-slate-400'
                            : report.deltaFromKkm >= 0
                              ? 'text-emerald-700'
                              : 'text-rose-700'
                        }`}
                      >
                        {report.deltaFromKkm === null
                          ? `KKM: ${report.kkm}`
                          : report.deltaFromKkm >= 0
                            ? `+${report.deltaFromKkm} di atas KKM ${report.kkm}`
                            : `${report.deltaFromKkm} di bawah KKM ${report.kkm}`}
                      </span>
                    </div>

                    <div className="bg-white p-4 sm:p-5 flex flex-col justify-between gap-1.5">
                      <span className="text-xs font-medium text-slate-500">Ketuntasan Belajar</span>
                      <span
                        className={`font-mono tabular-nums text-2xl font-semibold leading-none ${
                          report.passRate === null
                            ? 'text-slate-900'
                            : report.passRate >= 80
                              ? 'text-emerald-700'
                              : report.passRate >= 65
                                ? 'text-amber-700'
                                : 'text-rose-700'
                        }`}
                      >
                        {formatScore(report.passRate, '%')}
                      </span>
                      <span className="text-[11px] text-slate-400 leading-snug tabular-nums">
                        {report.passedEntriesCount} tuntas · {report.remedialEntriesCount} belum tuntas
                      </span>
                    </div>

                    <div className="bg-white p-4 sm:p-5 flex flex-col justify-between gap-1.5">
                      <span className="text-xs font-medium text-slate-500">Median &amp; Kuartil</span>
                      <span className="font-mono tabular-nums text-2xl font-semibold text-slate-900 leading-none">
                        {formatScore(report.medianScore)}
                      </span>
                      <span className="text-[11px] text-slate-400 leading-snug tabular-nums">
                        {report.q1Score !== null && report.q3Score !== null
                          ? `Q1 ${report.q1Score} · Q3 ${report.q3Score} · IQR ${iqrValue}`
                          : 'Menunggu data nilai'}
                      </span>
                    </div>

                    <div className="bg-white p-4 sm:p-5 flex flex-col justify-between gap-1.5">
                      <span className="text-xs font-medium text-slate-500">Rentang &amp; Sebaran</span>
                      <span className="font-mono tabular-nums text-2xl font-semibold text-slate-900 leading-none">
                        {report.minScore !== null && report.maxScore !== null
                          ? `${report.minScore}–${report.maxScore}`
                          : '—'}
                      </span>
                      <span className="text-[11px] text-slate-400 leading-snug tabular-nums">
                        Simpangan baku (σ): {formatScore(report.stdDevScore)}
                      </span>
                    </div>

                    <div className="bg-white p-4 sm:p-5 flex flex-col justify-between gap-1.5">
                      <span className="text-xs font-medium text-slate-500">Kelengkapan Penilaian</span>
                      <span className="font-mono tabular-nums text-2xl font-semibold text-sky-900 leading-none">
                        {report.completionRate}%
                      </span>
                      <span className="text-[11px] text-slate-400 leading-snug tabular-nums">
                        {report.gradedStudentsCount}/{report.totalStudentsInScope} siswa dinilai
                      </span>
                    </div>

                    <div className="bg-white p-4 sm:p-5 flex flex-col justify-between gap-1.5">
                      <span className="text-xs font-medium text-slate-500">Rata-rata Kehadiran</span>
                      <span className="font-mono tabular-nums text-2xl font-semibold text-emerald-700 leading-none">
                        {formatScore(report.attendanceRatePct, '%')}
                      </span>
                      <span className="text-[11px] text-slate-400 leading-snug tabular-nums">
                        Sakit {report.totalSakit} · Ijin {report.totalIjin} · Alfa {report.totalAlfa}
                      </span>
                    </div>

                    <div className="bg-white p-4 sm:p-5 flex flex-col justify-between gap-1.5">
                      <span className="text-xs font-medium text-slate-500">Prioritas Remedial</span>
                      <span
                        className={`font-mono tabular-nums text-2xl font-semibold leading-none ${
                          report.remedialStudentsCount > 0 ? 'text-rose-700' : 'text-emerald-700'
                        }`}
                      >
                        {report.remedialStudentsCount}
                      </span>
                      <span className="text-[11px] text-slate-400 leading-snug">
                        Siswa di bawah KKM {report.kkm}
                      </span>
                    </div>

                    <div className="bg-white p-4 sm:p-5 flex flex-col justify-between gap-1.5">
                      <span className="text-xs font-medium text-slate-500">Kategori Pengayaan</span>
                      <span className="font-mono tabular-nums text-2xl font-semibold text-sky-800 leading-none">
                        {report.enrichmentStudentsCount}
                      </span>
                      <span className="text-[11px] text-slate-400 leading-snug">
                        Rata-rata ≥ 90 (Predikat A)
                      </span>
                    </div>
                  </div>
                </div>

                {/* Automated Insights + Cross-Semester Comparison */}
                <AnalyticsInsightsAndSemesterPanel
                  report={report}
                  onSelectStudentId={(sid) => setSelectedStudentId(sid)}
                />

                {/* Histogram + Predikat Breakdown */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                  <SectionCard
                    className="lg:col-span-7"
                    title="Histogram Sebaran Nilai Akhir"
                    description={`Distribusi jumlah nilai per rentang skor terhadap batas KKM ${report.kkm}.`}
                    actions={
                      <div className="flex items-center gap-3 text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-xs bg-rose-500" aria-hidden="true" />
                          &lt; {report.kkm}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-xs bg-sky-700" aria-hidden="true" />
                          Tuntas
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600" aria-hidden="true" />
                          ≥ 90
                        </span>
                      </div>
                    }
                  >
                    <div className="w-full overflow-x-auto">
                      <svg
                        viewBox="0 0 560 228"
                        role="img"
                        aria-label="Grafik histogram distribusi rentang nilai akhir siswa"
                        className="w-full min-w-[320px] h-auto"
                      >
                        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                          const y = 176 - ratio * 136;
                          const labelVal = Math.round(maxHistogramCount * ratio);
                          return (
                            <g key={ratio}>
                              <line
                                x1="36"
                                y1={y}
                                x2="544"
                                y2={y}
                                stroke="#e2e8f0"
                                strokeDasharray={ratio === 0 ? undefined : '3 3'}
                                strokeWidth="1"
                              />
                              <text
                                x="28"
                                y={y + 4}
                                textAnchor="end"
                                fill="#64748b"
                                fontSize="12"
                                fontFamily="JetBrains Mono, monospace"
                              >
                                {labelVal}
                              </text>
                            </g>
                          );
                        })}

                        {report.scoreHistogram.map((bucket, idx) => {
                          const slotWidth = 82;
                          const barWidth = 48;
                          const x = 48 + idx * slotWidth + (slotWidth - barWidth) / 2;
                          const barHeight =
                            bucket.count > 0
                              ? Math.max(6, (bucket.count / maxHistogramCount) * 136)
                              : 2;
                          const y = 176 - barHeight;
                          const fill =
                            bucket.count === 0
                              ? '#e2e8f0'
                              : bucket.isBelowKkm
                                ? '#e11d48'
                                : bucket.min >= 90
                                  ? '#059669'
                                  : '#0369a1';

                          return (
                            <g key={bucket.id}>
                              <title>
                                Rentang {bucket.label}: {bucket.count} nilai ({bucket.percentage}%)
                              </title>
                              <rect
                                x={x}
                                y={y}
                                width={barWidth}
                                height={barHeight}
                                rx="4"
                                fill={fill}
                              />
                              <text
                                x={x + barWidth / 2}
                                y={y - 6}
                                textAnchor="middle"
                                fill="#0f172a"
                                fontSize="12"
                                fontWeight="600"
                                fontFamily="JetBrains Mono, monospace"
                              >
                                {bucket.count}
                              </text>
                              <text
                                x={x + barWidth / 2}
                                y="197"
                                textAnchor="middle"
                                fill="#334155"
                                fontSize="12"
                                fontWeight="500"
                              >
                                {bucket.label}
                              </text>
                              <text
                                x={x + barWidth / 2}
                                y="216"
                                textAnchor="middle"
                                fill="#64748b"
                                fontSize="12"
                                fontFamily="JetBrains Mono, monospace"
                              >
                                {bucket.percentage}%
                              </text>
                            </g>
                          );
                        })}
                      </svg>
                    </div>
                  </SectionCard>

                  <SectionCard
                    className="lg:col-span-5"
                    title="Distribusi Predikat Rapor"
                    description="Proporsi predikat Kurikulum Merdeka pada entri yang sudah dinilai."
                    footer={
                      <div className="w-full flex items-center justify-between text-xs text-slate-600 tabular-nums">
                        <span>Total Nilai Terhitung</span>
                        <span className="font-mono font-semibold text-slate-900">
                          {report.totalGradedEntries} entri
                        </span>
                      </div>
                    }
                  >
                    <div className="space-y-4">
                      {report.predikatDistribution.map((item) => {
                        const barColor =
                          item.kode === 'A'
                            ? 'bg-emerald-600'
                            : item.kode === 'B'
                              ? 'bg-sky-700'
                              : item.kode === 'C'
                                ? 'bg-amber-500'
                                : 'bg-rose-600';
                        const textColor =
                          item.kode === 'A'
                            ? 'text-emerald-800'
                            : item.kode === 'B'
                              ? 'text-sky-900'
                              : item.kode === 'C'
                                ? 'text-amber-800'
                                : 'text-rose-800';
                        return (
                          <div key={item.kode} className="space-y-1.5">
                            <div className="flex items-baseline justify-between gap-2 text-xs sm:text-[13px]">
                              <div className="min-w-0">
                                <span className={`font-bold ${textColor}`}>
                                  Predikat {item.kode}
                                </span>
                                <span className="text-slate-600">
                                  {' '}
                                  · {item.label} ({item.rangeLabel})
                                </span>
                              </div>
                              <span className="font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap shrink-0">
                                {item.count} ({item.percentage}%)
                              </span>
                            </div>
                            <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                                style={{ width: `${Math.min(100, item.percentage)}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </SectionCard>
                </div>
                {/* Boxplot & Advanced Percentiles (P10..P90, Skewness) */}
                <AnalyticsBoxplotAndStatsPanel report={report} />

                {/* Interactive What-If KKM Simulator */}
                <AnalyticsKkmSimulatorPanel report={report} />
              </div>
            )}

            {/* ===================================================== */}
            {/* TAB 2: MATRIKS & PERBANDINGAN                         */}
            {/* ===================================================== */}
            {activeTab === 'matrix' && (
              <div className="space-y-5">
                <AnalyticsHeatmapAndGradeLevelPanel
                  report={report}
                  onSelectCellFilter={(rombel, subId) => {
                    setRombelFilter(rombel);
                    setSubjectFilter(subId);
                    setActiveTab('overview');
                  }}
                />

                {/* Head-to-Head Side-by-Side Comparator */}
                <AnalyticsSideBySideComparator report={report} />

                {/* Subject Group Breakdown (Wajib, Mulok, Pilihan, P5) */}
                <AnalyticsSubjectGroupPanel report={report} />

                {/* Per Subject & Per Rombel Tables */}
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                  <SectionCard
                    className="xl:col-span-7"
                    title={`Perbandingan per Mata Pelajaran (${report.subjectBreakdown.length})`}
                    description="Klik baris untuk memfokuskan metrik ke mata pelajaran tersebut."
                    actions={
                      subjectFilter !== 'ALL' ? (
                        <button
                          type="button"
                          onClick={() => setSubjectFilter('ALL')}
                          className={BTN_SECONDARY}
                        >
                          Tampilkan Semua
                        </button>
                      ) : undefined
                    }
                    noPadding
                  >
                    <div className="overflow-x-auto max-h-[360px] overflow-y-auto">
                      <table className="w-full min-w-[560px] border-collapse text-xs">
                        <thead className="bg-slate-50 border-b border-slate-200/80 sticky top-0 z-10">
                          <tr>
                            <th className="px-3.5 py-2.5 text-left font-semibold text-slate-700">
                              Mata Pelajaran
                            </th>
                            <th className="px-2.5 py-2.5 text-right font-semibold text-slate-700">
                              Dinilai
                            </th>
                            <th className="px-2.5 py-2.5 text-right font-semibold text-slate-700">
                              Rata-rata
                            </th>
                            <th className="px-2.5 py-2.5 text-right font-semibold text-slate-700">
                              Median
                            </th>
                            <th className="px-2.5 py-2.5 text-right font-semibold text-slate-700">
                              Min–Maks
                            </th>
                            <th className="px-2.5 py-2.5 text-right font-semibold text-slate-700">
                              σ
                            </th>
                            <th className="px-3.5 py-2.5 text-right font-semibold text-slate-700">
                              Ketuntasan
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {report.subjectBreakdown.map((row) => {
                            const isFocused = subjectFilter === row.subjectId;
                            return (
                              <tr
                                key={row.subjectId}
                                title={`Guru: ${row.teacherName} · ${row.rombelCount} rombel`}
                                onClick={() =>
                                  setSubjectFilter((prev) =>
                                    prev === row.subjectId ? 'ALL' : row.subjectId,
                                  )
                                }
                                className={`cursor-pointer transition-colors ${
                                  isFocused ? 'bg-sky-50/90' : 'hover:bg-slate-50'
                                }`}
                              >
                                <td className="px-3.5 py-2.5 max-w-[240px]">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span className="font-mono text-[11px] font-bold text-sky-900 shrink-0">
                                      {row.code}
                                    </span>
                                    <span className="font-medium text-slate-900 truncate">
                                      {row.name}
                                    </span>
                                  </div>
                                </td>
                                <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-600">
                                  {row.gradedCount}/{row.totalStudents}
                                </td>
                                <td className="px-2.5 py-2.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                                  {formatScore(row.average)}
                                </td>
                                <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-600">
                                  {formatScore(row.median)}
                                </td>
                                <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-500">
                                  {row.min !== null && row.max !== null
                                    ? `${row.min}–${row.max}`
                                    : '—'}
                                </td>
                                <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-500">
                                  {formatScore(row.stdDev)}
                                </td>
                                <td className="px-3.5 py-2.5 text-right font-mono tabular-nums">
                                  {row.passRate !== null ? (
                                    <span
                                      className={`font-semibold ${
                                        row.passRate >= 80
                                          ? 'text-emerald-700'
                                          : row.passRate >= 65
                                            ? 'text-amber-700'
                                            : 'text-rose-700'
                                      }`}
                                    >
                                      {row.passRate}%
                                    </span>
                                  ) : (
                                    <span className="text-slate-400">—</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </SectionCard>

                  <SectionCard
                    className="xl:col-span-5"
                    title={`Perbandingan per Rombel (${report.rombelBreakdown.length})`}
                    description="Klik rombel untuk menyaring khusus kelas tersebut."
                    noPadding
                  >
                    <div className="overflow-x-auto max-h-[360px] overflow-y-auto">
                      <table className="w-full min-w-[420px] border-collapse text-xs">
                        <thead className="bg-slate-50 border-b border-slate-200/80 sticky top-0 z-10">
                          <tr>
                            <th className="px-3.5 py-2.5 text-left font-semibold text-slate-700">
                              Rombel
                            </th>
                            <th className="px-2.5 py-2.5 text-right font-semibold text-slate-700">
                              Siswa
                            </th>
                            <th className="px-2.5 py-2.5 text-right font-semibold text-slate-700">
                              Rata-rata
                            </th>
                            <th className="px-2.5 py-2.5 text-right font-semibold text-slate-700">
                              Tuntas
                            </th>
                            <th className="px-2.5 py-2.5 text-right font-semibold text-slate-700">
                              Remedial
                            </th>
                            <th className="px-3.5 py-2.5 text-right font-semibold text-slate-700">
                              Hadir
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {report.rombelBreakdown.map((row) => {
                            const isFocused = rombelFilter === row.rombel;
                            return (
                              <tr
                                key={row.rombel}
                                onClick={() =>
                                  setRombelFilter((prev) =>
                                    prev === row.rombel ? 'ALL' : row.rombel,
                                  )
                                }
                                className={`cursor-pointer transition-colors ${
                                  isFocused ? 'bg-sky-50/80' : 'hover:bg-slate-50'
                                }`}
                              >
                                <td className="px-3.5 py-2.5 font-semibold text-slate-900">
                                  Kelas {row.rombel}
                                </td>
                                <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-600">
                                  {row.gradedStudentCount}/{row.totalStudents}
                                </td>
                                <td className="px-2.5 py-2.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                                  {formatScore(row.average)}
                                </td>
                                <td className="px-2.5 py-2.5 text-right font-mono tabular-nums font-semibold text-emerald-700">
                                  {formatScore(row.passRate, '%')}
                                </td>
                                <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-rose-700">
                                  {row.remedialEntries}
                                </td>
                                <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-slate-600">
                                  {formatScore(row.attendancePct, '%')}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </SectionCard>
                </div>
              </div>
            )}

            {/* ===================================================== */}
            {/* TAB 3: KOMPETENSI & KOMPONEN                          */}
            {/* ===================================================== */}
            {activeTab === 'competency' && (
              <div className="space-y-5">
                {/* Assessment Consistency Strip: Formatif vs Sumatif vs SAS */}
                <StatStrip
                  columns={4}
                  items={[
                    {
                      label: 'Rata-rata Formatif (TP)',
                      value: formatScore(report.assessmentConsistency.avgFormatif),
                      hint: 'Asesmen harian berbasis TP/KKTP',
                    },
                    {
                      label: 'Rata-rata Sumatif (SLM)',
                      value: formatScore(report.assessmentConsistency.avgSumatif),
                      hint: 'Sumatif lingkup materi',
                    },
                    {
                      label: 'Rata-rata SAS',
                      value: formatScore(report.assessmentConsistency.avgSas),
                      hint:
                        report.assessmentConsistency.formatifVsSasGap !== null
                          ? `Selisih vs Formatif: ${report.assessmentConsistency.formatifVsSasGap > 0 ? '+' : ''}${report.assessmentConsistency.formatifVsSasGap}`
                          : 'Sumatif Akhir Semester',
                      tone:
                        (report.assessmentConsistency.formatifVsSasGap ?? 0) <= -8
                          ? 'amber'
                          : 'sky',
                    },
                    {
                      label: 'Anjlok di SAS (≥12 poin)',
                      value: report.assessmentConsistency.sasDropStudentsCount,
                      hint: `Konsisten: ${report.assessmentConsistency.consistentStudentsCount} · Naik di SAS: ${report.assessmentConsistency.sasBoostStudentsCount}`,
                      tone:
                        report.assessmentConsistency.sasDropStudentsCount > 0
                          ? 'rose'
                          : 'emerald',
                    },
                  ]}
                />

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                  {/* 6 Komponen Penilaian */}
                  <SectionCard
                    className="lg:col-span-5"
                    title="Analisis 6 Komponen Penilaian"
                    description="Rata-rata skor dan rentang tiap komponen pembentuk nilai akhir rapor."
                  >
                    <div className="space-y-3.5">
                      {report.componentBreakdown.map((comp) => {
                        const pct =
                          comp.average !== null ? Math.min(100, Math.max(0, comp.average)) : 0;
                        const isBelow = comp.average !== null && comp.average < report.kkm;
                        return (
                          <div key={comp.id} className="space-y-1.5">
                            <div className="flex items-baseline justify-between gap-2 text-xs sm:text-[13px]">
                              <div className="min-w-0">
                                <span className="font-medium text-slate-800">{comp.label}</span>
                                <span className="text-slate-500"> · Bobot {comp.weight}%</span>
                              </div>
                              <span
                                className={`font-mono tabular-nums font-semibold shrink-0 ${
                                  comp.average === null
                                    ? 'text-slate-400'
                                    : isBelow
                                      ? 'text-rose-700'
                                      : 'text-slate-900'
                                }`}
                              >
                                {formatScore(comp.average)}
                              </span>
                            </div>
                            <div className="relative w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${
                                  comp.average === null
                                    ? 'bg-slate-200'
                                    : isBelow
                                      ? 'bg-rose-500'
                                      : 'bg-sky-700'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                              <div
                                aria-hidden="true"
                                title={`KKM ${report.kkm}`}
                                className="absolute top-0 bottom-0 w-0.5 bg-slate-900/40"
                                style={{ left: `${Math.min(100, Math.max(0, report.kkm))}%` }}
                              />
                            </div>
                            <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
                              <span>
                                Rentang:{' '}
                                {comp.min !== null && comp.max !== null
                                  ? `${comp.min}–${comp.max}`
                                  : '—'}
                              </span>
                              <span>
                                Terisi: {comp.filledCount}/{comp.totalEntries}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {(report.strongestComponent || report.weakestComponent) && (
                      <div className="pt-4 mt-4 border-t border-slate-100 grid grid-cols-2 gap-3 text-xs">
                        <div>
                          <span className="text-slate-500 block">Komponen Terkuat</span>
                          <span className="font-semibold text-emerald-800 tabular-nums">
                            {report.strongestComponent
                              ? `${report.strongestComponent.label} (${report.strongestComponent.average})`
                              : '—'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Perlu Penguatan</span>
                          <span className="font-semibold text-amber-800 tabular-nums">
                            {report.weakestComponent
                              ? `${report.weakestComponent.label} (${report.weakestComponent.average})`
                              : '—'}
                          </span>
                        </div>
                      </div>
                    )}
                  </SectionCard>

                  {/* Capaian TP, SLM & SAS */}
                  <SectionCard
                    className="lg:col-span-7"
                    title="Capaian per TP, SLM & SAS"
                    description="Deteksi topik yang paling dikuasai dan yang perlu remedial klasikal."
                    actions={
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                          {(
                            [
                              { id: 'all', label: 'Semua' },
                              { id: 'tp', label: 'TP' },
                              { id: 'summative', label: 'SLM & SAS' },
                            ] as const
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setCompetencyFilter(opt.id)}
                              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                                competencyFilter === opt.id
                                  ? 'bg-white text-slate-900 shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setCompetencySort((prev) => (prev === 'order' ? 'weakest' : 'order'))
                          }
                          className={BTN_SECONDARY}
                        >
                          {competencySort === 'weakest' ? 'Terendah Dulu' : 'Urutan Standar'}
                        </button>
                      </div>
                    }
                    noPadding
                  >
                    {filteredCompetencies.length === 0 ? (
                      <div className="p-6">
                        <EmptyState
                          title="Belum Ada Data Kompetensi"
                          description="Belum ada skor TP, SLM, atau SAS untuk filter ini."
                        />
                      </div>
                    ) : (
                      <div className="overflow-x-auto max-h-[440px] overflow-y-auto">
                        <table className="w-full min-w-[520px] border-collapse text-xs">
                          <thead className="bg-slate-50 border-b border-slate-200/80 sticky top-0">
                            <tr>
                              <th className="px-3.5 py-2.5 text-left font-semibold text-slate-700">
                                Kode &amp; Topik
                              </th>
                              <th className="px-2.5 py-2.5 text-right font-semibold text-slate-700">
                                Rata-rata
                              </th>
                              <th className="px-2.5 py-2.5 text-right font-semibold text-slate-700">
                                Min–Maks
                              </th>
                              <th className="px-2.5 py-2.5 text-right font-semibold text-slate-700">
                                Ketuntasan
                              </th>
                              <th className="px-3.5 py-2.5 text-right font-semibold text-slate-700">
                                Status
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {filteredCompetencies.map((item) => {
                              const needsHelp =
                                item.average !== null &&
                                (item.average < report.kkm ||
                                  (item.passRate !== null && item.passRate < 75));
                              return (
                                <tr key={item.key} className="hover:bg-slate-50">
                                  <td className="px-3.5 py-2.5">
                                    <div className="font-semibold text-slate-900">
                                      {item.code}{' '}
                                      {report.activeSubjects.length > 1 && (
                                        <span className="font-normal text-slate-500">
                                          · {item.subjectName}
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-slate-600 mt-0.5 line-clamp-1">
                                      {item.label}
                                    </div>
                                  </td>
                                  <td className="px-2.5 py-2.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                                    {formatScore(item.average)}
                                  </td>
                                  <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-500">
                                    {item.min !== null && item.max !== null
                                      ? `${item.min}–${item.max}`
                                      : '—'}
                                  </td>
                                  <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-700">
                                    {item.passRate !== null
                                      ? `${item.passRate}% (${item.passedCount}/${item.gradedCount})`
                                      : '—'}
                                  </td>
                                  <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                                    {item.average === null ? (
                                      <StatusBadge tone="neutral">Belum</StatusBadge>
                                    ) : needsHelp ? (
                                      <StatusBadge tone="rose">Perlu Penguatan</StatusBadge>
                                    ) : (
                                      <StatusBadge tone="emerald">Tuntas Baik</StatusBadge>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </SectionCard>
                </div>

                {/* 6-Axis Radar Chart + Granular KKTP Indicator Mastery */}
                <AnalyticsRadarAndKktpPanel report={report} />
              </div>
            )}

            {/* ===================================================== */}
            {/* TAB 4: KEHADIRAN, DEMOGRAFI & EKSKUL                  */}
            {/* ===================================================== */}
            {activeTab === 'attendance' && (
              <div className="space-y-5">
                <AnalyticsDailyAttendanceAndEkskulPanel
                  report={report}
                  onSelectStudentId={(sid) => setSelectedStudentId(sid)}
                />

                <AnalyticsAttendanceScatterPanel
                  report={report}
                  onSelectStudentId={(sid) => setSelectedStudentId(sid)}
                />

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                  <SectionCard
                    className="lg:col-span-5"
                    title="Perbandingan Berdasarkan Gender"
                    description="Ringkasan capaian nilai dan kehadiran siswa laki-laki dan perempuan."
                  >
                    <div className="grid grid-cols-2 gap-3">
                      {report.genderBreakdown.map((g) => (
                        <div
                          key={g.gender}
                          className="bg-slate-50/80 border border-slate-200/80 rounded-xl p-4 space-y-2"
                        >
                          <div className="text-xs font-semibold text-slate-700">
                            {g.label} ({g.studentCount})
                          </div>
                          <div className="font-mono tabular-nums text-2xl font-bold text-slate-900">
                            {formatScore(g.average)}
                          </div>
                          <div className="space-y-1 text-xs text-slate-600 tabular-nums">
                            <div className="flex justify-between gap-2">
                              <span>Tuntas</span>
                              <span className="font-mono font-semibold text-slate-800">
                                {formatScore(g.passRate, '%')}
                              </span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span>Kehadiran</span>
                              <span className="font-mono font-semibold text-slate-800">
                                {formatScore(g.attendancePct, '%')}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </SectionCard>

                  <SectionCard
                    className="lg:col-span-7"
                    title="Korelasi Kehadiran terhadap Nilai Akhir"
                    description="Perbandingan rata-rata nilai berdasarkan tingkat kehadiran siswa di semester ini."
                    footer={
                      <div className="text-xs text-slate-600 leading-relaxed">
                        <span className="font-semibold text-slate-800">
                          Indeks Korelasi Pearson:{' '}
                        </span>
                        {getCorrelationLabel(report.attendanceScoreCorrelation)}
                      </div>
                    }
                  >
                    <div className="space-y-3.5">
                      {report.attendanceBrackets.map((b) => {
                        const pct =
                          b.averageScore !== null
                            ? Math.min(100, Math.max(0, b.averageScore))
                            : 0;
                        return (
                          <div key={b.id} className="space-y-1.5">
                            <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs sm:text-[13px]">
                              <div>
                                <span className="font-medium text-slate-800">{b.label}</span>
                                <span className="text-slate-500">
                                  {' '}
                                  ({b.rangeLabel}) · {b.studentCount} siswa
                                </span>
                              </div>
                              <span className="font-mono tabular-nums font-semibold text-slate-900">
                                Rata-rata {formatScore(b.averageScore)} · Tuntas{' '}
                                {formatScore(b.passRate, '%')}
                              </span>
                            </div>
                            <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${
                                  b.id === 'perfect'
                                    ? 'bg-emerald-600'
                                    : b.id === 'high'
                                      ? 'bg-sky-700'
                                      : 'bg-amber-500'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </SectionCard>
                </div>
              </div>
            )}

            {/* ===================================================== */}
            {/* TAB 5: KESIAPAN RAPOR & GURU                          */}
            {/* ===================================================== */}
            {activeTab === 'readiness' && (
              <AnalyticsReadinessAndTeacherPanel report={report} />
            )}

            {/* ===================================================== */}
            {/* TAB 6: ANALISIS SISWA & RISIKO                        */}
            {/* ===================================================== */}
            {activeTab === 'students' && (
              <div className="space-y-5">
                {/* 4-Tier Risk Distribution Strip */}
                <StatStrip
                  columns={4}
                  items={report.riskDistribution.map((r) => ({
                    id: r.level,
                    label: r.label,
                    value: `${r.count} (${r.percentage}%)`,
                    hint: r.description,
                    tone:
                      r.level === 'high'
                        ? 'rose'
                        : r.level === 'medium'
                          ? 'amber'
                          : r.level === 'enrichment'
                            ? 'sky'
                            : 'emerald',
                    onClick: () =>
                      setStudentMode(
                        r.level === 'high' || r.level === 'medium' ? 'risk' : 'ranking',
                      ),
                  }))}
                />

                <SectionCard
                  title="Analisis Capaian Individu Siswa"
                  description="Klik nama siswa untuk membuka profil analitik lengkap per mata pelajaran, tren semester, dan catatan risiko."
                  actions={
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                      <div
                        role="group"
                        aria-label="Mode daftar siswa"
                        className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
                      >
                        {(
                          [
                            { id: 'ranking', label: `Peringkat (${report.topStudents.length})` },
                            { id: 'risk', label: `Berisiko (${report.highRiskStudents.length})` },
                            { id: 'remedial', label: `Remedial (${report.remedialStudents.length})` },
                            { id: 'chronic', label: `Absen Kronis (${report.chronicAbsentStudents.length})` },
                            { id: 'all', label: `Semua (${report.studentRows.length})` },
                          ] as const
                        ).map((mode) => (
                          <button
                            key={mode.id}
                            type="button"
                            onClick={() => setStudentMode(mode.id)}
                            className={`relative px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                              studentMode === mode.id
                                ? 'text-slate-900 font-semibold'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {studentMode === mode.id && (
                              <SlidingTabIndicator layoutId="analytics-student-mode-indicator" />
                            )}
                            <span className="relative z-10">{mode.label}</span>
                          </button>
                        ))}
                      </div>

                      <div className="relative sm:w-52">
                        <Search
                          className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                          aria-hidden="true"
                        />
                        <input
                          type="search"
                          value={studentSearch}
                          onChange={(e) => setStudentSearch(e.target.value)}
                          placeholder="Cari nama / NIS..."
                          aria-label="Cari siswa pada analisis"
                          className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                        />
                      </div>
                    </div>
                  }
                  noPadding
                >
                  <AnimatedTabPanel panelKey={studentMode}>
                    {displayedStudents.length === 0 ? (
                      <div className="p-6">
                        <EmptyState
                          title="Tidak Ada Siswa pada Filter Ini"
                          description={
                            studentMode === 'remedial' || studentMode === 'risk'
                              ? `Tidak ada siswa dalam kategori ini (seluruh siswa bernilai telah tuntas mencapai KKM ${report.kkm}).`
                              : 'Coba ubah kata kunci pencarian atau filter kelas.'
                          }
                        />
                      </div>
                    ) : (
                      <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
                        <table className="w-full min-w-[840px] border-collapse text-xs">
                          <thead className="bg-slate-50 border-b border-slate-200/80 sticky top-0 z-10">
                            <tr>
                              <th className="px-3 py-2.5 text-center w-12 font-semibold text-slate-700">
                                {studentMode === 'ranking' ? 'Rank' : 'No'}
                              </th>
                              <th className="px-3 py-2.5 text-left font-semibold text-slate-700">
                                Nama Siswa
                              </th>
                              <th className="px-2.5 py-2.5 text-center font-semibold text-slate-700">
                                Rombel
                              </th>
                              <th className="px-2.5 py-2.5 text-right font-semibold text-slate-700">
                                Hadir
                              </th>
                              <th className="px-2.5 py-2.5 text-right font-semibold text-slate-700">
                                Formatif
                              </th>
                              <th className="px-2.5 py-2.5 text-right font-semibold text-slate-700">
                                Sumatif
                              </th>
                              <th className="px-2.5 py-2.5 text-right font-semibold text-slate-700">
                                SAS
                              </th>
                              <th className="px-2.5 py-2.5 text-right font-semibold text-slate-700">
                                Nilai Akhir
                              </th>
                              <th className="px-2.5 py-2.5 text-right font-semibold text-slate-700">
                                Tren Sem
                              </th>
                              <th className="px-3 py-2.5 text-left font-semibold text-slate-700">
                                Kategori &amp; Catatan
                              </th>
                              <th className="px-3 py-2.5 text-right font-semibold text-slate-700">
                                Aksi
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {displayedStudents.map((row, idx) => {
                              const riskMeta = RISK_BADGE_MAP[row.riskLevel];
                              return (
                                <tr key={row.student.id} className="hover:bg-slate-50">
                                  <td className="px-3 py-2.5 text-center font-mono tabular-nums font-semibold text-slate-500">
                                    {idx + 1}
                                  </td>
                                  <td className="px-3 py-2.5">
                                    <button
                                      type="button"
                                      onClick={() => setSelectedStudentId(row.student.id)}
                                      className="text-left group cursor-pointer"
                                    >
                                      <div className="font-semibold text-slate-900 group-hover:text-sky-800 group-hover:underline">
                                        {row.student.name}
                                      </div>
                                      <div className="font-mono tabular-nums text-[11px] text-slate-500 mt-0.5">
                                        {row.student.nis} · {row.student.gender} ·{' '}
                                        {row.gradedSubjects}/{row.expectedSubjects} mapel
                                      </div>
                                    </button>
                                  </td>
                                  <td className="px-2.5 py-2.5 text-center font-mono font-medium text-slate-700">
                                    {row.student.rombel}
                                  </td>
                                  <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-600">
                                    {formatScore(row.attendancePct, '%')}
                                  </td>
                                  <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-600">
                                    {formatScore(row.avgFormatif)}
                                  </td>
                                  <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-600">
                                    {formatScore(row.avgSumatif)}
                                  </td>
                                  <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-600">
                                    {formatScore(row.avgSas)}
                                  </td>
                                  <td className="px-2.5 py-2.5 text-right font-mono tabular-nums font-bold text-slate-900">
                                    {formatScore(row.averageScore)}{' '}
                                    <span className="text-[10px] font-semibold text-slate-500">
                                      ({row.predikat.kode})
                                    </span>
                                  </td>
                                  <td className="px-2.5 py-2.5 text-right font-mono tabular-nums">
                                    {row.semesterDelta === null ? (
                                      <span className="text-slate-300">—</span>
                                    ) : (
                                      <span
                                        className={`font-semibold ${
                                          row.semesterDelta > 0
                                            ? 'text-emerald-700'
                                            : row.semesterDelta < 0
                                              ? 'text-rose-700'
                                              : 'text-slate-500'
                                        }`}
                                      >
                                        {row.semesterDelta > 0 ? '+' : ''}
                                        {row.semesterDelta}
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-3 py-2.5">
                                    <StatusBadge tone={riskMeta.tone}>
                                      {riskMeta.label}
                                    </StatusBadge>
                                    {row.riskReasons.length > 0 && (
                                      <div className="text-[11px] text-slate-600 mt-1 line-clamp-1">
                                        {row.riskReasons[0]}
                                      </div>
                                    )}
                                  </td>
                                  <td className="px-3 py-2.5 text-right whitespace-nowrap">
                                    <div className="inline-flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => setSelectedStudentId(row.student.id)}
                                        className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
                                      >
                                        Detail
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => onOpenStudentRapor(row.student.id)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-sky-900 bg-sky-50 border border-sky-200 rounded-md hover:bg-sky-100 cursor-pointer"
                                      >
                                        Rapor
                                        <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </AnimatedTabPanel>
                </SectionCard>
              </div>
            )}
          </AnimatedTabPanel>
        </>
      )}

      {/* Individual Student Analytics Detail Modal */}
      <StudentAnalyticsDetailModal
        row={selectedStudentRow}
        kkm={report.kkm}
        otherSemester={report.semesterComparison.otherSemester}
        onClose={() => setSelectedStudentId(null)}
        onOpenStudentRapor={onOpenStudentRapor}
      />
    </PageContainer>
  );
};
