import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Filter,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { ConfirmModal } from '../../shared/components/ConfirmModal';
import {
  AnimatedBanner,
  AnimatedSection,
  BTN_SECONDARY,
  PageHeader,
  StatusBadge,
} from '../../shared/components';
import type {
  AdminUserRecord,
  AssignmentLearningPlan,
  GradingConfig,
  RombelId,
  SchoolProfile,
  Semester,
  Student,
  StudentSubjectGrade,
  SubjectInfo,
  TeachingAssignment,
} from '../../types/rapor';
import {
  applyKktpScoreUpdate,
  buildAdminLedgerRows,
  calculateAverage,
  clampAttendanceCount,
  clampScore,
  computeGradeSummary,
  getEffectiveAdminRombels,
  getKktpLabelForTp,
  getKktpScoresForTp,
  getSlmKeys,
  getSubjectsForRombel,
  getTpKeys,
  normalizeTpKktpCounts,
  resolveSubjectForRombel,
  type AdminLedgerCell,
} from '../../utils/grading';
import { notifyError, notifySuccess } from '../../utils/notifications';
import { resolveSubjectsForRombelWithPlans } from '../../utils/teachingAssignments';

interface AdminGradesPanelProps {
  currentUserUid: string;
  currentUserEmail: string;
  schoolName: string;
  school?: SchoolProfile;
  students: Student[];
  subjects: SubjectInfo[];
  grades: Record<string, StudentSubjectGrade>;
  config: GradingConfig;
  teachingAssignments?: Record<string, TeachingAssignment>;
  learningPlans?: Record<string, AssignmentLearningPlan>;
  selectedSemester: Semester;
  onChangeSemester: (semester: Semester) => void;
  onUpdateGrade: (updated: StudentSubjectGrade) => void;
  onOpenInGradebook: (rombel: RombelId, subjectId: string) => void;
  onOpenSubjectModal: () => void;
  onOpenSettings: () => void;
  onOpenTeacherManagement: () => void;
  adminUsers: AdminUserRecord[];
  onAddAdminUser: (uid: string, email: string, displayName: string) => Promise<void>;
  onRemoveAdminUser: (uid: string) => Promise<void>;
}

export const AdminGradesPanel: React.FC<AdminGradesPanelProps> = ({
  currentUserUid,
  currentUserEmail,
  schoolName,
  school,
  students,
  subjects,
  grades,
  config,
  teachingAssignments,
  learningPlans,
  selectedSemester,
  onChangeSemester,
  onUpdateGrade,
  onOpenInGradebook,
  onOpenSubjectModal,
  onOpenSettings,
  onOpenTeacherManagement,
  adminUsers,
  onAddAdminUser,
  onRemoveAdminUser,
}) => {
  const [rombelFilter, setRombelFilter] = useState<RombelId | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingTarget, setEditingTarget] = useState<{
    studentId: string;
    subjectId: string;
  } | null>(null);

  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [adminFormStatus, setAdminFormStatus] = useState<string | null>(null);
  const [adminFormError, setAdminFormError] = useState<string | null>(null);
  const [isSavingAdmin, setIsSavingAdmin] = useState(false);

  const [pendingDeleteAdmin, setPendingDeleteAdmin] = useState<AdminUserRecord | null>(null);
  const rombelScrollRef = useRef<HTMLDivElement | null>(null);
  const [rombelScrollState, setRombelScrollState] = useState({
    canLeft: false,
    canRight: false,
  });

  const allRombels = useMemo(
    () => getEffectiveAdminRombels(students, subjects, school),
    [students, subjects, school],
  );

  const updateRombelScrollIndicators = useCallback(() => {
    const el = rombelScrollRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    const nextLeft = el.scrollLeft > 2;
    const nextRight = maxScroll - el.scrollLeft > 2;
    setRombelScrollState((prev) =>
      prev.canLeft === nextLeft && prev.canRight === nextRight
        ? prev
        : { canLeft: nextLeft, canRight: nextRight },
    );
  }, []);

  useEffect(() => {
    updateRombelScrollIndicators();
    const el = rombelScrollRef.current;
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' && el
        ? new ResizeObserver(() => updateRombelScrollIndicators())
        : null;
    if (resizeObserver && el) {
      resizeObserver.observe(el);
    }
    window.addEventListener('resize', updateRombelScrollIndicators);
    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener('resize', updateRombelScrollIndicators);
    };
  }, [allRombels, updateRombelScrollIndicators]);

  const scrollRombelChips = (direction: 'left' | 'right') => {
    const el = rombelScrollRef.current;
    if (!el) return;
    const step = Math.max(140, Math.round(el.clientWidth * 0.65));
    el.scrollBy({
      left: direction === 'left' ? -step : step,
      behavior: 'smooth',
    });
  };

  const displayedSubjects = useMemo(
    () => (rombelFilter === 'ALL' ? subjects : getSubjectsForRombel(rombelFilter, subjects)),
    [rombelFilter, subjects],
  );

  const ledgerRows = useMemo(() => {
    const hasPlans =
      Boolean(teachingAssignments && Object.keys(teachingAssignments).length > 0) &&
      Boolean(learningPlans && Object.keys(learningPlans).length > 0);
    const cache = new Map<RombelId, Map<string, SubjectInfo>>();
    const resolveOverride = hasPlans
      ? (subject: SubjectInfo, rombel: RombelId): SubjectInfo => {
          let rombelMap = cache.get(rombel);
          if (!rombelMap) {
            const list = resolveSubjectsForRombelWithPlans({
              subjects: displayedSubjects,
              rombel,
              semester: selectedSemester,
              assignments: teachingAssignments,
              learningPlans,
              academicYear: school?.academicYear || '',
            });
            rombelMap = new Map(list.map((s) => [s.id, s]));
            cache.set(rombel, rombelMap);
          }
          return rombelMap.get(subject.id) || resolveSubjectForRombel(subject, rombel);
        }
      : undefined;

    return buildAdminLedgerRows(
      students,
      displayedSubjects,
      grades,
      config,
      rombelFilter,
      selectedSemester,
      searchQuery,
      resolveOverride,
    );
  }, [
    students,
    displayedSubjects,
    grades,
    config,
    rombelFilter,
    selectedSemester,
    searchQuery,
    teachingAssignments,
    learningPlans,
    school?.academicYear,
  ]);

  const activeEditBundle = useMemo(() => {
    if (!editingTarget) return null;
    const row = ledgerRows.find((r) => r.student.id === editingTarget.studentId);
    if (!row) return null;
    const cell = row.cells.find((c) => c.subject.id === editingTarget.subjectId);
    if (!cell || !cell.isAssignedToRombel) return null;
    return { student: row.student, cell };
  }, [editingTarget, ledgerRows]);

  const ledgerStats = useMemo(() => {
    const totalStudents = ledgerRows.length;
    let totalCells = 0;
    let gradedCells = 0;
    let scoreSum = 0;
    for (const row of ledgerRows) {
      for (const cell of row.cells) {
        if (cell.isAssignedToRombel) {
          totalCells++;
        }
        if (cell.summary.nilaiRapor !== null) {
          gradedCells++;
          scoreSum += cell.summary.nilaiRapor;
        }
      }
    }
    const completionPct = totalCells > 0 ? Math.round((gradedCells / totalCells) * 100) : 0;
    return {
      totalStudents,
      totalCells,
      gradedCells,
      completionPct,
      avgAll: gradedCells > 0 ? Math.round(scoreSum / gradedCells) : null,
    };
  }, [ledgerRows]);

  const handleOpenCellEditor = (student: Student, cell: AdminLedgerCell) => {
    if (!cell.isAssignedToRombel) return;
    setEditingTarget({ studentId: student.id, subjectId: cell.subject.id });
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUid = newAdminUid.trim();
    const cleanEmail = newAdminEmail.trim();
    if (!cleanUid || !/^[a-zA-Z0-9_\-]+$/.test(cleanUid)) {
      const msg = 'UID Firebase wajib diisi (hanya huruf, angka, garis bawah, atau hubung).';
      setAdminFormError(msg);
      notifyError(msg);
      return;
    }
    if (!cleanEmail || !cleanEmail.includes('@')) {
      const msg = 'Email akun Google Admin wajib diisi dengan benar.';
      setAdminFormError(msg);
      notifyError(msg);
      return;
    }
    setAdminFormError(null);
    setAdminFormStatus(null);
    setIsSavingAdmin(true);
    try {
      await onAddAdminUser(cleanUid, cleanEmail, newAdminName.trim() || cleanEmail);
      setNewAdminUid('');
      setNewAdminEmail('');
      setNewAdminName('');
      const msg = `Akses Admin untuk ${cleanEmail} berhasil disimpan.`;
      setAdminFormStatus(msg);
      notifySuccess(msg);
    } catch {
      const msg = 'Gagal menyimpan akses Admin ke Firestore.';
      setAdminFormError(msg);
      notifyError(msg);
    } finally {
      setIsSavingAdmin(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Bagian 1: Leger & Editor Semua Nilai (Lintas Mapel) */}
      <AnimatedSection delay={0.02} className="space-y-6">
        <PageHeader
          title="Leger Semua Nilai Lintas Mata Pelajaran"
          description="Pantau kelengkapan penilaian seluruh rombel, edit cepat nilai lintas mapel, dan kelola akun administrator."
          meta={
            <>
              <StatusBadge tone="sky">Admin Sekolah</StatusBadge>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span>{schoolName}</span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span>{currentUserEmail}</span>
            </>
          }
          actions={
            <>
              <div
                className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs"
                role="group"
                aria-label="Pilih Semester Leger"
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

              <button
                type="button"
                onClick={onOpenTeacherManagement}
                className={BTN_SECONDARY}
              >
                <Users className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Kelola Guru &amp; Mapel</span>
              </button>
            </>
          }
        />

        {/* Unified Hairline KPI Matrix */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200/80 border border-slate-200/80 rounded-xl overflow-hidden">
          <div className="bg-white p-4 sm:p-5">
            <div className="text-xs font-medium text-slate-500">Siswa Ditampilkan</div>
            <div className="text-2xl font-semibold text-slate-900 tabular-nums mt-2 leading-none">
              {ledgerStats.totalStudents}
            </div>
            <div className="text-[11px] text-slate-400 mt-1.5">Peserta didik</div>
          </div>

          <div className="bg-white p-4 sm:p-5">
            <div className="text-xs font-medium text-slate-500 truncate">
              {rombelFilter === 'ALL' ? 'Total Mapel Sekolah' : `Mapel Kelas ${rombelFilter}`}
            </div>
            <div className="text-2xl font-semibold text-slate-900 tabular-nums mt-2 leading-none">
              {displayedSubjects.length}
            </div>
            <div className="text-[11px] text-slate-400 mt-1.5">Mata pelajaran</div>
          </div>

          <div className="bg-white p-4 sm:p-5">
            <div className="text-xs font-medium text-slate-500">Kelengkapan Nilai</div>
            <div className="flex items-baseline justify-between gap-2 mt-2">
              <span className="text-2xl font-semibold text-sky-900 tabular-nums leading-none">
                {ledgerStats.completionPct}%
              </span>
              <span className="text-[11px] text-slate-400 tabular-nums">
                {ledgerStats.gradedCells}/{ledgerStats.totalCells}
              </span>
            </div>
            <div className="w-full h-1 bg-slate-100 rounded-full overflow-hidden mt-2">
              <div
                className="h-full bg-sky-800 rounded-full transition-all"
                style={{ width: `${ledgerStats.completionPct}%` }}
              />
            </div>
          </div>

          <div className="bg-white p-4 sm:p-5">
            <div className="text-xs font-medium text-slate-500">Rata-rata Nilai Akhir</div>
            <div className="text-2xl font-semibold text-emerald-700 tabular-nums mt-2 leading-none">
              {ledgerStats.avgAll !== null ? ledgerStats.avgAll : '—'}
            </div>
            <div className="text-[11px] text-slate-400 mt-1.5">Seluruh sel terisi</div>
          </div>
        </div>

        {/* Filter Bar: Chip Rombel + Pencarian */}
        <div className="bg-white border border-slate-200/80 rounded-xl p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 shrink-0">
              <Filter className="w-3.5 h-3.5" aria-hidden="true" />
              Kelas:
            </span>

            {(rombelScrollState.canLeft || rombelScrollState.canRight) && (
              <button
                type="button"
                onClick={() => scrollRombelChips('left')}
                disabled={!rombelScrollState.canLeft}
                aria-label="Geser daftar kelas ke kiri"
                className="w-7 h-7 inline-flex items-center justify-center rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-35 disabled:cursor-default disabled:hover:bg-white transition-colors shrink-0"
              >
                <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}

            <div className="relative flex-1 min-w-0">
              <div
                ref={rombelScrollRef}
                onScroll={updateRombelScrollIndicators}
                className="flex items-center gap-1.5 overflow-x-auto no-scrollbar scroll-smooth py-0.5"
              >
                <button
                  type="button"
                  onClick={() => setRombelFilter('ALL')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors shrink-0 ${
                    rombelFilter === 'ALL'
                      ? 'bg-sky-800 text-white shadow-xs'
                      : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  Semua ({allRombels.length})
                </button>
                {allRombels.map((r) => {
                  const active = rombelFilter === r;
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRombelFilter(r)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-mono font-semibold whitespace-nowrap transition-colors shrink-0 ${
                        active
                          ? 'bg-sky-800 text-white shadow-xs'
                          : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {r}
                    </button>
                  );
                })}
              </div>

              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-y-0 left-0 w-7 bg-gradient-to-r from-slate-50 via-slate-50/85 to-transparent transition-opacity duration-150 ${
                  rombelScrollState.canLeft ? 'opacity-100' : 'opacity-0'
                }`}
              />
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-y-0 right-0 w-7 bg-gradient-to-l from-slate-50 via-slate-50/85 to-transparent transition-opacity duration-150 ${
                  rombelScrollState.canRight ? 'opacity-100' : 'opacity-0'
                }`}
              />
            </div>

            {(rombelScrollState.canLeft || rombelScrollState.canRight) && (
              <button
                type="button"
                onClick={() => scrollRombelChips('right')}
                disabled={!rombelScrollState.canRight}
                aria-label="Geser daftar kelas ke kanan"
                className="w-7 h-7 inline-flex items-center justify-center rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-35 disabled:cursor-default disabled:hover:bg-white transition-colors shrink-0"
              >
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="relative w-full lg:w-64 shrink-0">
            <Search
              className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama siswa / NIS / kelas..."
              aria-label="Cari murid di panel admin"
              className="w-full h-9 pl-8 pr-3 text-xs bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
            />
          </div>
        </div>

        {/* Inline Quick Grade Editor */}
        <AnimatedBanner
          show={Boolean(activeEditBundle)}
          bannerKey={`inline-editor-${activeEditBundle?.student.id || 'none'}-${activeEditBundle?.cell.subject.id || 'none'}`}
        >
          {activeEditBundle && (
            <AdminInlineGradeEditor
              student={activeEditBundle.student}
              cell={activeEditBundle.cell}
              config={config}
              onChange={onUpdateGrade}
              onClose={() => setEditingTarget(null)}
              onOpenFullSheet={() =>
                onOpenInGradebook(activeEditBundle.student.rombel, activeEditBundle.cell.subject.id)
              }
            />
          )}
        </AnimatedBanner>

        {students.length === 0 || subjects.length === 0 ? (
          <div className="py-10 px-6 text-center border border-dashed border-slate-300 rounded-xl bg-slate-50/50 space-y-3">
            <p className="text-sm font-semibold text-slate-800">
              {students.length === 0
                ? 'Ruang Kerja Ini Belum Memiliki Data Siswa'
                : 'Ruang Kerja Ini Belum Memiliki Mata Pelajaran'}
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Tambahkan atau impor data siswa serta atur daftar mata pelajaran untuk mulai mengelola nilai pada ruang kerja ini.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={onOpenSettings}
                className="px-3.5 py-2 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900"
              >
                Kelola Data Siswa
              </button>
              <button
                type="button"
                onClick={onOpenSubjectModal}
                className="px-3.5 py-2 text-xs font-medium text-sky-900 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100"
              >
                Atur Mata Pelajaran
              </button>
            </div>
          </div>
        ) : displayedSubjects.length === 0 ? (
          <div className="py-10 px-6 text-center border border-dashed border-slate-300 rounded-xl bg-slate-50/50 space-y-2.5">
            <p className="text-sm font-semibold text-slate-800">
              Belum ada mata pelajaran untuk Kelas {rombelFilter}
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Tambahkan Kelas {rombelFilter} pada pengaturan mata pelajaran terlebih dahulu sebelum melihat atau mengisi nilainya.
            </p>
            <button
              type="button"
              onClick={onOpenSubjectModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900"
            >
              Atur Mapel Kelas {rombelFilter}
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 px-0.5">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded bg-emerald-100 border border-emerald-300 inline-block" />
                  Terisi (klik untuk edit)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded bg-white border border-slate-300 inline-block" />
                  Belum diisi (klik untuk isi)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded bg-slate-100 border border-dashed border-slate-300 inline-block" />
                  Mapel tidak ada di kelas ini
                </span>
              </div>
              <span className="font-mono">Semester {selectedSemester}</span>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-x-auto max-h-[540px] overflow-y-auto shadow-2xs">
              <table className="w-full border-collapse text-xs">
                <thead className="bg-slate-50/90 border-b border-slate-200/80 text-slate-700 sticky top-0 z-20">
                  <tr>
                    <th className="sticky left-0 z-30 bg-slate-100 px-2.5 py-2.5 text-center w-10 border-r border-slate-200 font-semibold">
                      No
                    </th>
                    <th className="sticky left-[40px] z-30 bg-slate-100 px-2.5 py-2.5 text-left border-r border-slate-200 whitespace-nowrap font-semibold w-16">
                      Kelas
                    </th>
                    <th className="sticky left-[104px] z-30 bg-slate-100 px-3 py-2.5 text-left border-r border-slate-200 min-w-[180px] font-semibold">
                      Nama Siswa
                    </th>
                    {displayedSubjects.map((sub) => (
                      <th
                        key={sub.id}
                        className="px-2 py-2 text-center border-r border-slate-200 min-w-[84px]"
                        title={`${sub.code} — ${sub.name}`}
                      >
                        <div className="font-bold text-slate-900">{sub.code}</div>
                        <div className="text-[10px] font-normal text-slate-500 truncate max-w-[80px] mx-auto">
                          {sub.shortName}
                        </div>
                      </th>
                    ))}
                    <th className="px-3 py-2 text-center font-bold bg-slate-200/70 text-slate-900 whitespace-nowrap min-w-[82px]">
                      Rata-rata
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {ledgerRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={displayedSubjects.length + 4}
                        className="px-4 py-10 text-center text-slate-500"
                      >
                        Tidak ada siswa yang sesuai dengan filter atau pencarian saat ini.
                      </td>
                    </tr>
                  ) : (
                    ledgerRows.map((row, idx) => (
                      <tr key={row.student.id} className="group hover:bg-sky-50/40 transition-colors">
                        <td className="sticky left-0 z-10 bg-white group-hover:bg-sky-50/90 px-2.5 py-2 text-center font-mono tabular-nums text-slate-500 border-r border-slate-200 w-10">
                          {idx + 1}
                        </td>
                        <td className="sticky left-[40px] z-10 bg-white group-hover:bg-sky-50/90 px-2.5 py-2 font-mono font-semibold text-slate-700 border-r border-slate-200 whitespace-nowrap w-16">
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 text-[11px]">
                            {row.student.rombel}
                          </span>
                        </td>
                        <td className="sticky left-[104px] z-10 bg-white group-hover:bg-sky-50/90 px-3 py-2 border-r border-slate-200 min-w-[180px]">
                          <div className="font-semibold text-slate-900 truncate max-w-[200px]">
                            {row.student.name}
                          </div>
                          <div className="text-[10px] font-mono text-slate-500">{row.student.nis}</div>
                        </td>
                        {row.cells.map((cell) => {
                          const isEditing =
                            editingTarget?.studentId === row.student.id &&
                            editingTarget?.subjectId === cell.subject.id;
                          const score = cell.summary.nilaiRapor;
                          const kode = cell.summary.predikat.kode;
                          const pillColor =
                            kode === 'A'
                              ? 'bg-emerald-50 text-emerald-950 border-emerald-200/90 hover:border-sky-600'
                              : kode === 'B'
                                ? 'bg-sky-50 text-sky-950 border-sky-200/90 hover:border-sky-600'
                                : kode === 'C'
                                  ? 'bg-amber-50 text-amber-950 border-amber-200/90 hover:border-sky-600'
                                  : 'bg-rose-50 text-rose-950 border-rose-200/90 hover:border-sky-600';

                          return (
                            <td
                              key={cell.subject.id}
                              className="p-1.5 text-center border-r border-slate-200"
                            >
                              {!cell.isAssignedToRombel && score === null ? (
                                <span
                                  title={`Mapel ${cell.subject.name} belum ditambahkan ke Kelas ${row.student.rombel}`}
                                  aria-label={`Mapel ${cell.subject.name} tidak tersedia di Kelas ${row.student.rombel}`}
                                  className="inline-flex items-center justify-center w-full h-7 rounded-md bg-slate-100/70 text-slate-300 border border-dashed border-slate-200 cursor-not-allowed font-mono"
                                >
                                  ·
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  disabled={!cell.isAssignedToRombel}
                                  onClick={() => handleOpenCellEditor(row.student, cell)}
                                  aria-label={
                                    cell.isAssignedToRombel
                                      ? `Edit nilai ${cell.subject.name} untuk ${row.student.name}`
                                      : `Mapel ${cell.subject.name} tidak tersedia di Kelas ${row.student.rombel}`
                                  }
                                  className={`w-full h-7 px-1.5 rounded-md font-mono tabular-nums border transition-all inline-flex items-center justify-center gap-1 ${
                                    !cell.isAssignedToRombel
                                      ? 'bg-slate-100/80 text-slate-400 border-dashed border-slate-200 cursor-not-allowed'
                                      : isEditing
                                        ? 'bg-sky-800 text-white border-sky-900 font-bold shadow-xs cursor-pointer'
                                        : score !== null
                                          ? `${pillColor} cursor-pointer`
                                          : 'bg-white text-slate-400 border-slate-200 hover:bg-sky-50 hover:text-sky-900 hover:border-sky-300 cursor-pointer'
                                  }`}
                                  title={
                                    cell.isAssignedToRombel
                                      ? `Klik untuk edit nilai ${cell.subject.name}`
                                      : `Mapel ${cell.subject.name} belum ditambahkan ke Kelas ${row.student.rombel}`
                                  }
                                >
                                  {score !== null ? (
                                    <>
                                      <span className="font-semibold">{score}</span>
                                      <span
                                        className={`text-[10px] font-bold ${
                                          !cell.isAssignedToRombel
                                            ? 'text-slate-400'
                                            : isEditing
                                              ? 'text-sky-100'
                                              : 'opacity-75'
                                        }`}
                                      >
                                        {kode}
                                      </span>
                                    </>
                                  ) : (
                                    '—'
                                  )}
                                </button>
                              )}
                            </td>
                          );
                        })}
                        <td className="px-3 py-2 text-center font-mono tabular-nums font-bold text-slate-900 bg-slate-50/80">
                          {row.averageFinal !== null ? (
                            <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-900">
                              {row.averageFinal}
                            </span>
                          ) : (
                            <span className="text-slate-400 font-normal">—</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </AnimatedSection>

      {/* Bagian 3: Daftar & Pengaturan Akses Admin Tambahan */}
      <AnimatedSection delay={0.14} className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
            <Users className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-[17px] font-semibold text-slate-900 leading-snug">
              Kelola Akun Admin
            </h2>
            <p className="text-xs sm:text-[13px] text-slate-500 mt-0.5 leading-relaxed">
              Akun Admin dapat melihat dan mengedit seluruh nilai pada semua ruang kerja sekolah yang tersinkron di Firestore.
            </p>
          </div>
        </div>

        {adminFormStatus && (
          <div
            role="status"
            className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-3.5 py-2 rounded-lg text-xs font-medium"
          >
            {adminFormStatus}
          </div>
        )}
        {adminFormError && (
          <div
            role="alert"
            className="bg-rose-50 border border-rose-200 text-rose-900 px-3.5 py-2 rounded-lg text-xs font-medium"
          >
            {adminFormError}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-6 border border-slate-200 rounded-lg divide-y divide-slate-200 text-xs">
            <div className="px-3.5 py-2.5 bg-slate-50 flex items-center justify-between">
              <div>
                <div className="font-semibold text-slate-900">Admin Utama (Terverifikasi)</div>
                <div className="text-slate-600">{currentUserEmail}</div>
              </div>
              <span className="font-mono text-[11px] text-emerald-700 font-semibold">Aktif</span>
            </div>
            {adminUsers.map((adm) => (
              <div key={adm.uid} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 truncate">{adm.displayName}</div>
                  <div className="text-slate-600 truncate">{adm.email}</div>
                  <div className="text-[11px] font-mono text-slate-400 truncate">UID: {adm.uid}</div>
                </div>
                {adm.uid !== currentUserUid && (
                  <button
                    type="button"
                    onClick={() => setPendingDeleteAdmin(adm)}
                    aria-label={`Cabut akses admin ${adm.email}`}
                    className="p-1.5 text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded transition-colors shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <ConfirmModal
            isOpen={Boolean(pendingDeleteAdmin)}
            title="Konfirmasi Cabut Akses Admin"
            description={
              pendingDeleteAdmin ? (
                <>
                  Yakin ingin mencabut akses Admin untuk{' '}
                  <span className="font-semibold text-slate-900">{pendingDeleteAdmin.email}</span>?
                </>
              ) : null
            }
            variant="danger"
            confirmLabel="Ya, Cabut Akses"
            cancelLabel="Batal"
            onCancel={() => setPendingDeleteAdmin(null)}
            onConfirm={async () => {
              if (!pendingDeleteAdmin) return;
              const target = pendingDeleteAdmin;
              setPendingDeleteAdmin(null);
              try {
                await onRemoveAdminUser(target.uid);
                const msg = `Akses Admin ${target.email} telah dicabut.`;
                setAdminFormStatus(msg);
                notifySuccess(msg);
              } catch {
                const msg = `Gagal mencabut akses Admin ${target.email}.`;
                setAdminFormError(msg);
                notifyError(msg);
              }
            }}
          />

          <form
            onSubmit={handleAdminSubmit}
            className="lg:col-span-6 bg-slate-50/70 border border-slate-200 rounded-lg p-4 space-y-3 text-xs"
          >
            <div className="font-semibold text-slate-800">Tambah Admin Tambahan (via UID Firebase)</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="admin-uid-input" className="block text-slate-600 mb-1">
                  UID Pengguna Firebase
                </label>
                <input
                  id="admin-uid-input"
                  type="text"
                  value={newAdminUid}
                  onChange={(e) => setNewAdminUid(e.target.value)}
                  placeholder="Salin UID akun guru..."
                  className="w-full h-9 px-3 font-mono bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                />
              </div>
              <div>
                <label htmlFor="admin-email-input" className="block text-slate-600 mb-1">
                  Email Google
                </label>
                <input
                  id="admin-email-input"
                  type="email"
                  value={newAdminEmail}
                  onChange={(e) => setNewAdminEmail(e.target.value)}
                  placeholder="admin@sekolah.sch.id"
                  className="w-full h-9 px-3 bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                />
              </div>
            </div>
            <div>
              <label htmlFor="admin-name-input" className="block text-slate-600 mb-1">
                Nama Lengkap Admin
              </label>
              <input
                id="admin-name-input"
                type="text"
                value={newAdminName}
                onChange={(e) => setNewAdminName(e.target.value)}
                placeholder="Nama pengelola / kepala sekolah"
                className="w-full h-9 px-3 bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
              />
            </div>
            <button
              type="submit"
              disabled={isSavingAdmin}
              className="w-full sm:w-auto min-h-[40px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900 disabled:opacity-50"
            >
              <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
              {isSavingAdmin ? 'Menyimpan...' : 'Simpan Akses Admin'}
            </button>
          </form>
        </div>
      </AnimatedSection>
    </div>
  );
};

interface AdminInlineGradeEditorProps {
  student: Student;
  cell: AdminLedgerCell;
  config: GradingConfig;
  onChange: (updated: StudentSubjectGrade) => void;
  onClose: () => void;
  onOpenFullSheet: () => void;
}

const AdminInlineGradeEditor: React.FC<AdminInlineGradeEditorProps> = ({
  student,
  cell,
  config,
  onChange,
  onClose,
  onOpenFullSheet,
}) => {
  const resolved = resolveSubjectForRombel(cell.subject, student.rombel);
  const tpKeys = getTpKeys(resolved.tpCount);
  const tpKktpCounts = normalizeTpKktpCounts(resolved.tpKktpCounts, tpKeys.length);
  const slmKeys = getSlmKeys(resolved.slmCount);
  const [draftRecord, setDraftRecord] = useState<StudentSubjectGrade>(cell.record);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [editorSaved, setEditorSaved] = useState<string | null>(null);
  const [confirmSaveInline, setConfirmSaveInline] = useState(false);

  useEffect(() => {
    setDraftRecord(cell.record);
    setEditorError(null);
    setEditorSaved(null);
    setConfirmSaveInline(false);
  }, [cell.record]);

  const record = draftRecord;
  const summary = computeGradeSummary(student.name, resolved, record, config);

  const showInlineEditorError = (msg: string) => {
    setEditorError(msg);
    notifyError(msg);
  };

  const updateAtt = (field: 'sakit' | 'ijin' | 'alfa', raw: string) => {
    if (raw !== '') {
      const n = Number(raw);
      if (Number.isNaN(n) || n < 0 || n > 365 || !Number.isInteger(n)) {
        showInlineEditorError(`Absensi ${field} harus bilangan bulat 0–365.`);
        return;
      }
    }
    setEditorError(null);
    setEditorSaved(null);
    const val = raw === '' ? 0 : clampAttendanceCount(Number(raw));
    setDraftRecord({
      ...record,
      attendance: { ...record.attendance, [field]: val },
    });
  };

  const updatePart = (field: 'keaktifan' | 'sikap', raw: string) => {
    if (raw !== '') {
      const n = Number(raw);
      if (Number.isNaN(n) || n < 0 || n > 100 || !Number.isInteger(n)) {
        showInlineEditorError(`Nilai ${field} harus bilangan bulat 0–100.`);
        return;
      }
    }
    setEditorError(null);
    setEditorSaved(null);
    const val = raw === '' ? null : clampScore(Number(raw));
    setDraftRecord({
      ...record,
      participation: {
        ...(record.participation || { keaktifan: null, sikap: null }),
        [field]: val,
      },
    });
  };

  const updateKktp = (field: `tp${number}`, kktpIdx: number, kktpCount: number, raw: string) => {
    if (raw !== '') {
      const n = Number(raw);
      if (Number.isNaN(n) || n < 0 || n > 100 || !Number.isInteger(n)) {
        showInlineEditorError(
          `Nilai ${field.toUpperCase()} KKTP ${kktpIdx + 1} harus bilangan bulat 0–100.`,
        );
        return;
      }
    }
    setEditorError(null);
    setEditorSaved(null);
    const val = raw === '' ? null : clampScore(Number(raw));
    const next = applyKktpScoreUpdate(record, field, kktpIdx, kktpCount, val);
    setDraftRecord({
      ...record,
      formative: next.formative,
      kktpScores: next.kktpScores,
    });
  };

  const updateSlm = (field: `slm${number}` | 'sas', raw: string) => {
    if (raw !== '') {
      const n = Number(raw);
      if (Number.isNaN(n) || n < 0 || n > 100 || !Number.isInteger(n)) {
        showInlineEditorError(`Nilai ${field.toUpperCase()} harus bilangan bulat 0–100.`);
        return;
      }
    }
    setEditorError(null);
    setEditorSaved(null);
    const val = raw === '' ? null : clampScore(Number(raw));
    setDraftRecord({
      ...record,
      summative: { ...record.summative, [field]: val },
    });
  };

  const handleSaveInline = () => {
    if ((record.customDescription || '').length > 500) {
      showInlineEditorError('Deskripsi kustom maksimal 500 karakter.');
      return;
    }
    setEditorError(null);
    setConfirmSaveInline(true);
  };

  const handleConfirmSaveInline = () => {
    setConfirmSaveInline(false);
    onChange(record);
    const msg = `Nilai ${student.name} (${cell.subject.code}) berhasil divalidasi & disimpan.`;
    setEditorSaved(msg);
    notifySuccess(msg);
  };

  return (
    <div
      data-testid="admin-inline-grade-editor"
      className="bg-sky-50/60 border border-sky-300 rounded-xl p-4 sm:p-5 space-y-4 shadow-xs"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-sky-200/80">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-sky-900">
            <span className="px-1.5 py-0.5 rounded bg-sky-800 text-white font-mono">
              {student.rombel}
            </span>
            <span>{cell.subject.code} — {cell.subject.name}</span>
          </div>
          <div className="text-base font-bold text-slate-900 mt-1">
            {student.name}{' '}
            <span className="font-mono font-normal text-xs text-slate-500">({student.nis})</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="px-3 py-1.5 bg-white border border-sky-200 rounded-lg text-xs font-mono tabular-nums shadow-2xs">
            Nilai Akhir: <span className="font-bold text-sky-900">{summary.nilaiRapor ?? '—'}</span>{' '}
            <span className="font-semibold text-emerald-700">({summary.predikat.kode})</span>
          </div>
          <button
            type="button"
            onClick={onOpenFullSheet}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-sky-900 bg-white border border-sky-300 rounded-lg hover:bg-sky-50"
          >
            Buka di Input Nilai
            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded-lg hover:bg-slate-50"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
            Tutup
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        {/* Absensi & Sikap */}
        <div className="bg-white border border-slate-200/80 rounded-xl p-3 space-y-2.5">
          <div className="font-semibold text-slate-800">Kehadiran, Keaktifan &amp; Sikap</div>
          <div className="grid grid-cols-3 gap-2">
            {(['sakit', 'ijin', 'alfa'] as const).map((field) => (
              <div key={field}>
                <label className="block text-[11px] text-slate-500 capitalize mb-1">{field}</label>
                <input
                  type="number"
                  min={0}
                  max={365}
                  value={record.attendance[field]}
                  onChange={(e) => updateAtt(field, e.target.value)}
                  className="w-full h-8 px-2 text-center font-mono tabular-nums bg-white border border-slate-300 rounded"
                />
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Keaktifan</label>
              <input
                type="number"
                min={0}
                max={100}
                placeholder="-"
                value={record.participation?.keaktifan ?? ''}
                onChange={(e) => updatePart('keaktifan', e.target.value)}
                className="w-full h-8 px-2 text-center font-mono tabular-nums bg-white border border-slate-300 rounded"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Sikap</label>
              <input
                type="number"
                min={0}
                max={100}
                placeholder="-"
                value={record.participation?.sikap ?? ''}
                onChange={(e) => updatePart('sikap', e.target.value)}
                className="w-full h-8 px-2 text-center font-mono tabular-nums bg-white border border-slate-300 rounded"
              />
            </div>
          </div>
        </div>

        {/* Asesmen Formatif (TP & KKTP) */}
        <div className="bg-white border border-slate-200/80 rounded-xl p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-800">Asesmen Formatif ({resolved.tpCount} TP)</span>
            <span className="font-mono text-sky-800 font-semibold">Rata: {summary.rataFormatif ?? '—'}</span>
          </div>
          <div className="space-y-2">
            {tpKeys.map((field, idx) => {
              const count = tpKktpCounts[idx] ?? 1;
              const kktpVals = getKktpScoresForTp(record, field, count);
              const tpAvg = calculateAverage(kktpVals);
              return (
                <div key={field} className="bg-slate-50/70 border border-slate-200/80 rounded p-2">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[11px] font-semibold text-slate-700">
                      TP {idx + 1} ({count} KKTP)
                    </span>
                    {count > 1 && (
                      <span className="text-[11px] font-mono text-sky-800 font-semibold">
                        Rata TP: {tpAvg ?? '—'}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {kktpVals.map((val, kIdx) => {
                      const kktpDesc = getKktpLabelForTp(resolved, idx, kIdx);
                      return (
                        <div key={kIdx}>
                          <label
                            title={kktpDesc || undefined}
                            className="block text-[10px] text-slate-500 mb-0.5 truncate"
                          >
                            {kktpDesc ? `K${kIdx + 1}: ${kktpDesc}` : `KKTP ${kIdx + 1}`}
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            placeholder="-"
                            value={val ?? ''}
                            title={kktpDesc || undefined}
                            aria-label={
                              kktpDesc
                                ? `TP ${idx + 1} KKTP ${kIdx + 1} (${kktpDesc}) - ${student.name}`
                                : `TP ${idx + 1} KKTP ${kIdx + 1} - ${student.name}`
                            }
                            onChange={(e) => updateKktp(field, kIdx, count, e.target.value)}
                            className="w-full h-7 px-1 text-center font-mono tabular-nums text-xs bg-white border border-slate-300 rounded"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Asesmen Sumatif & SAS */}
        <div className="bg-white border border-slate-200/80 rounded-xl p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-800">Sumatif ({resolved.slmCount} SLM) &amp; SAS</span>
            <span className="font-mono text-teal-800 font-semibold">Rata: {summary.rataSumatif ?? '—'}</span>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {slmKeys.map((field, idx) => (
              <div key={field}>
                <label className="block text-[11px] text-slate-500 mb-1">SLM {idx + 1}</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  placeholder="-"
                  value={record.summative[field] ?? ''}
                  onChange={(e) => updateSlm(field, e.target.value)}
                  className="w-full h-8 px-1.5 text-center font-mono tabular-nums bg-white border border-slate-300 rounded"
                />
              </div>
            ))}
            <div>
              <label className="block text-[11px] font-semibold text-indigo-800 mb-1">SAS</label>
              <input
                type="number"
                min={0}
                max={100}
                placeholder="-"
                value={record.summative.sas ?? ''}
                onChange={(e) => updateSlm('sas', e.target.value)}
                className="w-full h-8 px-1.5 text-center font-mono tabular-nums bg-indigo-50/40 border border-indigo-300 rounded"
              />
            </div>
          </div>
        </div>
      </div>

      <div>
        <label htmlFor="admin-custom-desc" className="block text-[11px] font-medium text-slate-600 mb-1">
          Deskripsi Capaian Kompetensi Kustom (Opsional)
        </label>
        <input
          id="admin-custom-desc"
          type="text"
          maxLength={500}
          value={record.customDescription || ''}
          placeholder={summary.deskripsi}
          onChange={(e) => {
            setEditorSaved(null);
            setDraftRecord({
              ...record,
              customDescription: e.target.value,
            });
          }}
          className="w-full h-9 px-3 text-xs bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
        />
      </div>
      {editorError && (
        <div role="alert" className="text-xs font-medium text-rose-800 bg-rose-50 border border-rose-200 px-3 py-2 rounded-lg">
          {editorError}
        </div>
      )}
      {editorSaved && (
        <div role="status" className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-lg">
          {editorSaved}
        </div>
      )}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={handleSaveInline}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
        >
          <Save className="w-3.5 h-3.5" aria-hidden="true" />
          Simpan Nilai
        </button>
      </div>

      <ConfirmModal
        isOpen={confirmSaveInline}
        title="Konfirmasi Simpan Perubahan Nilai"
        description={
          <>
            Validasi berhasil. Yakin ingin menyimpan perubahan nilai{' '}
            <span className="font-semibold text-slate-900">{cell.subject.name}</span> untuk{' '}
            <span className="font-semibold text-slate-900">{student.name}</span> (Kelas{' '}
            {student.rombel})?
          </>
        }
        variant="success"
        confirmLabel="Ya, Simpan Nilai"
        cancelLabel="Batal"
        onCancel={() => setConfirmSaveInline(false)}
        onConfirm={handleConfirmSaveInline}
      />
    </div>
  );
};
