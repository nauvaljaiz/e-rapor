import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import type {
  RombelId,
  SchoolTimetableConfig,
  SubjectInfo,
  TeachingAssignment,
  TimetableDay,
  TimetableTeacherLoadRow,
} from '../../types/rapor';
import {
  AnimatedSection,
  BTN_PRIMARY,
  BTN_SECONDARY,
  ConfirmModal,
  FormField,
  INPUT_CLS,
  SELECT_CLS,
  StatusBadge,
} from '../../shared/components';
import {
  computeCurriculumAllocationCheck,
  mergeTeacherLoadsFromAssignments,
  TIMETABLE_DAYS,
  type TimetableTeacherDirectoryItem,
} from '../../utils/timetable';
import { TimetablePeriodEditor } from './TimetablePeriodEditor';

// ============================================================
// 1. PEMBAGIAN JAM & STRUKTUR KURIKULUM (`KURIKULUM` + `PEMBAGIAN JAM`)
// ============================================================

interface TimetableCurriculumLoadPanelProps {
  config: SchoolTimetableConfig;
  subjects: SubjectInfo[];
  rombels: RombelId[];
  teachers: TimetableTeacherDirectoryItem[];
  assignments: TeachingAssignment[];
  subjectCodeMap: Record<string, string>;
  teacherCodeMap: Record<string, number>;
  onChangeConfig: (updater: (prev: SchoolTimetableConfig) => SchoolTimetableConfig) => void;
}

export const TimetableCurriculumLoadPanel: React.FC<TimetableCurriculumLoadPanelProps> = ({
  config,
  subjects,
  rombels,
  teachers,
  assignments,
  subjectCodeMap,
  teacherCodeMap,
  onChangeConfig,
}) => {
  const [subMode, setSubMode] = useState<'pembagian' | 'kurikulum'>('pembagian');
  const [newTeacherUid, setNewTeacherUid] = useState<string>(teachers[0]?.uid || '');
  const [newSubjectId, setNewSubjectId] = useState<string>(
    subjects.find((s) => s.isActive !== false)?.id || '',
  );
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [pendingDeleteRow, setPendingDeleteRow] = useState<{
    rowId: string;
    label: string;
    totalJp: number;
  } | null>(null);

  const activeSubjects = useMemo(
    () => subjects.filter((s) => s.isActive !== false),
    [subjects],
  );
  const subjectMap = useMemo(
    () => new Map(subjects.map((s) => [s.id, s])),
    [subjects],
  );

  const rombelChecks = useMemo(
    () => computeCurriculumAllocationCheck(config, rombels),
    [config, rombels],
  );

  const teacherTotalsByUid = useMemo(() => {
    const totals = new Map<string, number>();
    for (const row of config.teacherLoads) {
      const sum = rombels.reduce((acc, r) => acc + (row.hoursByRombel?.[r] || 0), 0);
      totals.set(row.teacherUid, (totals.get(row.teacherUid) || 0) + sum);
    }
    return totals;
  }, [config.teacherLoads, rombels]);

  const teacherRowCountsByUid = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of config.teacherLoads) {
      counts.set(row.teacherUid, (counts.get(row.teacherUid) || 0) + 1);
    }
    return counts;
  }, [config.teacherLoads]);

  // Overall symmetrical KPI summary
  const summaryStats = useMemo(() => {
    const totalDistributed = rombelChecks.reduce((acc, c) => acc + c.distributedTotal, 0);
    const totalTarget = rombelChecks.reduce((acc, c) => acc + c.curriculumTargetTotal, 0);
    const okRombels = rombelChecks.filter((c) => c.status === 'ok').length;
    const mismatchRombels = rombelChecks.filter(
      (c) => c.status === 'over' || c.status === 'under',
    ).length;
    const overRombels = rombelChecks.filter((c) => c.status === 'over').length;
    const underRombels = rombelChecks.filter((c) => c.status === 'under').length;
    const uniqueTeachers = new Set(config.teacherLoads.map((r) => r.teacherUid)).size;
    return {
      totalDistributed,
      totalTarget,
      okRombels,
      mismatchRombels,
      overRombels,
      underRombels,
      uniqueTeachers,
    };
  }, [rombelChecks, config.teacherLoads]);

  // Filtered & visually grouped teacher loads (same teacher rows grouped cleanly)
  const displayedLoads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = config.teacherLoads.filter((row) => {
      if (!q) return true;
      const sub = subjectMap.get(row.subjectId);
      const subLetter = subjectCodeMap[row.subjectId] || '';
      const tCode = teacherCodeMap[row.teacherUid] || '';
      const compact = `${subLetter}${tCode}`.toLowerCase();
      return (
        row.teacherName.toLowerCase().includes(q) ||
        (sub?.name || '').toLowerCase().includes(q) ||
        (sub?.code || '').toLowerCase().includes(q) ||
        compact.includes(q)
      );
    });
    return [...filtered].sort(
      (a, b) =>
        a.teacherName.localeCompare(b.teacherName, 'id', { sensitivity: 'base' }) ||
        (subjectMap.get(a.subjectId)?.name || '').localeCompare(
          subjectMap.get(b.subjectId)?.name || '',
          'id',
          { sensitivity: 'base' },
        ),
    );
  }, [config.teacherLoads, searchQuery, subjectMap, subjectCodeMap, teacherCodeMap]);

  const displayedSubjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return activeSubjects;
    return activeSubjects.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        (subjectCodeMap[s.id] || '').toLowerCase().includes(q),
    );
  }, [activeSubjects, searchQuery, subjectCodeMap]);

  const isDuplicateSelection = useMemo(
    () =>
      Boolean(newTeacherUid && newSubjectId) &&
      config.teacherLoads.some(
        (r) => r.teacherUid === newTeacherUid && r.subjectId === newSubjectId,
      ),
    [config.teacherLoads, newTeacherUid, newSubjectId],
  );

  const handleImportFromAssignments = () => {
    onChangeConfig((prev) => ({
      ...prev,
      teacherLoads: mergeTeacherLoadsFromAssignments({
        existingLoads: prev.teacherLoads,
        assignments,
        subjects,
        academicYear: prev.academicYear,
        semester: prev.semester,
      }),
    }));
  };

  const handleAddLoadRow = () => {
    if (!newTeacherUid || !newSubjectId || isDuplicateSelection) return;
    const teacher = teachers.find((t) => t.uid === newTeacherUid);
    if (!teacher) return;
    const nextRow: TimetableTeacherLoadRow = {
      id: `load_${newTeacherUid}_${newSubjectId}_${Date.now().toString(36)}`,
      teacherUid: newTeacherUid,
      teacherName: teacher.name,
      subjectId: newSubjectId,
      hoursByRombel: {},
    };
    onChangeConfig((prev) => ({
      ...prev,
      teacherLoads: [...prev.teacherLoads, nextRow],
    }));
  };

  const handleUpdateLoadHours = (rowId: string, rombel: RombelId, rawVal: string) => {
    const parsed = rawVal === '' ? 0 : Math.max(0, Math.min(40, Math.round(Number(rawVal) || 0)));
    onChangeConfig((prev) => ({
      ...prev,
      teacherLoads: prev.teacherLoads.map((row) =>
        row.id === rowId
          ? {
              ...row,
              hoursByRombel: {
                ...row.hoursByRombel,
                [rombel]: parsed,
              },
            }
          : row,
      ),
    }));
  };

  const handleRequestDeleteRow = (row: TimetableTeacherLoadRow, rowSum: number) => {
    if (rowSum > 0) {
      const subName = subjectMap.get(row.subjectId)?.name || row.subjectId;
      setPendingDeleteRow({
        rowId: row.id,
        label: `${row.teacherName} — ${subName}`,
        totalJp: rowSum,
      });
      return;
    }
    onChangeConfig((prev) => ({
      ...prev,
      teacherLoads: prev.teacherLoads.filter((r) => r.id !== row.id),
    }));
  };

  const handleUpdateCurriculumJp = (subjectId: string, rombel: RombelId, rawVal: string) => {
    const parsed = rawVal === '' ? 0 : Math.max(0, Math.min(40, Math.round(Number(rawVal) || 0)));
    onChangeConfig((prev) => ({
      ...prev,
      curriculumTargetJp: {
        ...prev.curriculumTargetJp,
        [subjectId]: {
          ...(prev.curriculumTargetJp[subjectId] || {}),
          [rombel]: parsed,
        },
      },
    }));
  };

  return (
    <AnimatedSection className="space-y-4">
      {/* ============================================================ */}
      {/* 1. BALANCED 4-CARD SYMMETRICAL SUMMARY STRIP                 */}
      {/* ============================================================ */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200/80 rounded-xl px-4 py-3.5 space-y-1">
          <div className="text-[11px] font-medium text-slate-500">Total JP Terbagi</div>
          <div className="font-mono text-xl font-semibold text-slate-900 tabular-nums leading-none">
            {summaryStats.totalDistributed}
            <span className="text-xs font-medium text-slate-400 ml-1">JP</span>
          </div>
          <div className="text-[11px] text-slate-500 tabular-nums">
            Target kurikulum: {summaryStats.totalTarget} JP/pekan
          </div>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-xl px-4 py-3.5 space-y-1">
          <div className="text-[11px] font-medium text-slate-500">Guru &amp; Penugasan</div>
          <div className="font-mono text-xl font-semibold text-sky-900 tabular-nums leading-none">
            {summaryStats.uniqueTeachers}
            <span className="text-xs font-medium text-slate-400 ml-1">Guru</span>
          </div>
          <div className="text-[11px] text-slate-500 tabular-nums">
            {config.teacherLoads.length} baris Guru × Mapel
          </div>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-xl px-4 py-3.5 space-y-1">
          <div className="text-[11px] font-medium text-slate-500">Rombel Seimbang (OK)</div>
          <div className="font-mono text-xl font-semibold text-emerald-700 tabular-nums leading-none flex items-baseline gap-1">
            <span>{summaryStats.okRombels}</span>
            <span className="text-xs font-medium text-slate-400">/ {rombels.length}</span>
          </div>
          <div className="text-[11px] text-slate-500">
            Pas sesuai target kurikulum
          </div>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-xl px-4 py-3.5 space-y-1">
          <div className="text-[11px] font-medium text-slate-500">Perlu Penyesuaian</div>
          <div
            className={`font-mono text-xl font-semibold tabular-nums leading-none flex items-center gap-1.5 ${
              summaryStats.overRombels > 0
                ? 'text-rose-700'
                : summaryStats.underRombels > 0
                  ? 'text-amber-700'
                  : 'text-emerald-700'
            }`}
          >
            {summaryStats.mismatchRombels === 0 ? (
              <>
                <CheckCircle2 className="w-4.5 h-4.5 shrink-0" aria-hidden="true" />
                <span className="font-sans text-base">Lengkap</span>
              </>
            ) : (
              <>
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{summaryStats.mismatchRombels}</span>
                <span className="text-xs font-medium text-slate-400">Rombel</span>
              </>
            )}
          </div>
          <div className="text-[11px] text-slate-500 tabular-nums">
            {summaryStats.mismatchRombels === 0
              ? 'Semua kelas sesuai target'
              : `${summaryStats.underRombels} kurang · ${summaryStats.overRombels} melebihi`}
          </div>
        </div>
      </div>

      {/* ============================================================ */}
      {/* 2. MINIMALIST UNIFIED MODE & SEARCH BAR                      */}
      {/* ============================================================ */}
      <div className="bg-white border border-slate-200/80 rounded-xl p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Mode Pembagian Jam"
          className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl self-start"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subMode === 'pembagian'}
            onClick={() => setSubMode('pembagian')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              subMode === 'pembagian'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Pembagian Jam Guru{' '}
            <span className="ml-1 font-mono text-[11px] text-slate-400">
              ({config.teacherLoads.length})
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subMode === 'kurikulum'}
            onClick={() => setSubMode('kurikulum')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              subMode === 'kurikulum'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Target Kurikulum{' '}
            <span className="ml-1 font-mono text-[11px] text-slate-400">
              ({activeSubjects.length})
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:flex-none sm:w-56">
            <Search
              className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                subMode === 'pembagian' ? 'Cari guru / mapel / kode...' : 'Cari mata pelajaran...'
              }
              aria-label="Cari baris pembagian jam"
              className="w-full h-9 pl-8.5 pr-3 text-xs bg-white border border-slate-200 hover:border-slate-300 rounded-lg text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-sky-700 focus:ring-2 focus:ring-sky-700/15"
            />
          </div>

          {subMode === 'pembagian' && (
            <button
              type="button"
              onClick={handleImportFromAssignments}
              title="Sinkronkan baris otomatis dari data Penugasan Guru aktif"
              className={`${BTN_SECONDARY} !h-9 !text-xs`}
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Tarik dari Penugasan</span>
            </button>
          )}
        </div>
      </div>

      {/* ============================================================ */}
      {/* 3A. PEMBAGIAN JAM MENGAJAR MATRIX (SYMMETRICAL & MINIMAL)    */}
      {/* ============================================================ */}
      {subMode === 'pembagian' ? (
        <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
          {/* Symmetrical Add Row Bar */}
          <div className="px-4 py-3.5 border-b border-slate-100 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-900">
                Pembagian Jam Mengajar Guru × Mapel × Kelas
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Isi jumlah JP/pekan di setiap kelas. Baris status di atas membandingkan otomatis dengan Target Kurikulum.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <select
                aria-label="Pilih guru untuk ditambah ke pembagian jam"
                value={newTeacherUid}
                onChange={(e) => setNewTeacherUid(e.target.value)}
                className={`${SELECT_CLS} !h-9 !text-xs !w-auto min-w-[190px]`}
              >
                {teachers.map((t) => (
                  <option key={t.uid} value={t.uid}>
                    [{t.code}] {t.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Pilih mata pelajaran untuk ditambah ke pembagian jam"
                value={newSubjectId}
                onChange={(e) => setNewSubjectId(e.target.value)}
                className={`${SELECT_CLS} !h-9 !text-xs !w-auto min-w-[190px]`}
              >
                {activeSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    [{subjectCodeMap[s.id] || s.code}] {s.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleAddLoadRow}
                disabled={!newTeacherUid || !newSubjectId || isDuplicateSelection}
                title={
                  isDuplicateSelection
                    ? 'Kombinasi guru dan mata pelajaran ini sudah ada di tabel'
                    : 'Tambahkan baris Guru × Mapel baru'
                }
                className={`${BTN_PRIMARY} !h-9 !text-xs`}
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isDuplicateSelection ? 'Sudah Ada' : 'Tambah Baris'}</span>
              </button>
            </div>
          </div>

          {/* Symmetrical Scrollable Matrix Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                {/* Column Headers */}
                <tr className="bg-slate-50/80 border-b border-slate-200/80 text-slate-600 text-[11px] font-semibold">
                  <th className="sticky left-0 z-10 bg-slate-50 py-2.5 px-4 text-left min-w-[260px] border-r border-slate-200/80">
                    Guru &amp; Mata Pelajaran
                  </th>
                  {rombels.map((r) => (
                    <th
                      key={r}
                      className="py-2.5 px-1.5 text-center font-mono w-[68px] min-w-[68px]"
                    >
                      {r}
                    </th>
                  ))}
                  <th className="py-2.5 px-2.5 text-center w-[72px] min-w-[72px] border-l border-slate-200/80">
                    JP Baris
                  </th>
                  <th className="py-2.5 px-2.5 text-center w-[76px] min-w-[76px]">
                    Total Guru
                  </th>
                  <th className="py-2.5 px-2 text-center w-[52px] min-w-[52px]">
                    Aksi
                  </th>
                </tr>

                {/* Calm Inline Reconciliation Sub-Header */}
                <tr className="bg-white border-b border-slate-200/80 text-[10.5px]">
                  <th className="sticky left-0 z-10 bg-white py-1.5 px-4 text-left font-medium text-slate-400 border-r border-slate-200/80">
                    Selisih vs Target Kurikulum
                  </th>
                  {rombelChecks.map((chk) => {
                    const diff = chk.distributedTotal - chk.curriculumTargetTotal;
                    return (
                      <th key={chk.rombel} className="py-1.5 px-1 text-center font-mono font-semibold">
                        {chk.status === 'ok' ? (
                          <span
                            title={`Pas: ${chk.distributedTotal}/${chk.curriculumTargetTotal} JP`}
                            className="inline-flex items-center justify-center gap-0.5 px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700"
                          >
                            <Check className="w-3 h-3" aria-hidden="true" />
                            <span>OK</span>
                          </span>
                        ) : chk.status === 'over' ? (
                          <span
                            title={`Melebihi target: ${chk.distributedTotal}/${chk.curriculumTargetTotal} JP`}
                            className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-md bg-rose-50 text-rose-700 tabular-nums"
                          >
                            +{diff}
                          </span>
                        ) : chk.status === 'under' ? (
                          <span
                            title={`Kurang: terbagi ${chk.distributedTotal} dari target ${chk.curriculumTargetTotal} JP`}
                            className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-800 tabular-nums"
                          >
                            {diff}
                          </span>
                        ) : (
                          <span className="text-slate-300 font-normal">·</span>
                        )}
                      </th>
                    );
                  })}
                  <th
                    colSpan={3}
                    className="py-1.5 px-2.5 text-center font-normal text-slate-400 border-l border-slate-200/80"
                  >
                    JP / pekan
                  </th>
                </tr>
              </thead>

              <tbody>
                {displayedLoads.length === 0 ? (
                  <tr>
                    <td
                      colSpan={rombels.length + 4}
                      className="py-12 px-4 text-center text-xs text-slate-500"
                    >
                      {searchQuery.trim() ? (
                        <span>
                          Tidak ditemukan baris yang cocok dengan{' '}
                          <strong className="text-slate-800">&ldquo;{searchQuery}&rdquo;</strong>.
                        </span>
                      ) : (
                        <span>
                          Belum ada pembagian jam mengajar. Klik{' '}
                          <strong className="text-slate-800">Tarik dari Penugasan</strong> atau tambahkan baris baru di atas.
                        </span>
                      )}
                    </td>
                  </tr>
                ) : (
                  displayedLoads.map((row, idx) => {
                    const prevRow = idx > 0 ? displayedLoads[idx - 1] : null;
                    const isNewTeacherGroup = !prevRow || prevRow.teacherUid !== row.teacherUid;
                    const sub = subjectMap.get(row.subjectId);
                    const subLetter = subjectCodeMap[row.subjectId] || '?';
                    const tCode = teacherCodeMap[row.teacherUid];
                    const compactCode = tCode ? `${subLetter}${tCode}` : subLetter;
                    const rowSum = rombels.reduce(
                      (acc, r) => acc + (row.hoursByRombel?.[r] || 0),
                      0,
                    );
                    const teacherTotal = teacherTotalsByUid.get(row.teacherUid) || 0;
                    const teacherRowCount = teacherRowCountsByUid.get(row.teacherUid) || 1;

                    return (
                      <tr
                        key={row.id}
                        className={`group/row hover:bg-slate-50/70 transition-colors ${
                          isNewTeacherGroup && idx > 0
                            ? 'border-t border-slate-200'
                            : 'border-t border-slate-100'
                        }`}
                      >
                        {/* Sticky Merged Identity Cell */}
                        <td className="sticky left-0 z-10 bg-white group-hover/row:bg-slate-50/90 py-2.5 px-4 border-r border-slate-200/80 transition-colors">
                          <div className="font-semibold text-slate-900 truncate max-w-[240px]">
                            {isNewTeacherGroup ? row.teacherName : (
                              <span className="text-slate-400 font-normal">{row.teacherName}</span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                            <span className="px-1.5 py-px rounded bg-sky-50 border border-sky-200/80 font-mono text-[10px] font-semibold text-sky-900 shrink-0">
                              {compactCode}
                            </span>
                            <span className="text-[11px] text-slate-500 truncate">
                              {sub?.name || row.subjectId}
                            </span>
                          </div>
                        </td>

                        {/* Symmetrical Rombel Inputs */}
                        {rombels.map((r) => {
                          const val = row.hoursByRombel?.[r] || 0;
                          return (
                            <td key={r} className="py-2 px-1.5 text-center">
                              <input
                                type="number"
                                min={0}
                                max={40}
                                aria-label={`JP ${row.teacherName} ${sub?.name || row.subjectId} kelas ${r}`}
                                value={val > 0 ? val : ''}
                                onChange={(e) => handleUpdateLoadHours(row.id, r, e.target.value)}
                                placeholder="·"
                                className={`w-12 h-8 text-center font-mono tabular-nums text-xs rounded-lg border transition-colors focus:outline-none focus:border-sky-700 focus:ring-2 focus:ring-sky-700/15 ${
                                  val > 0
                                    ? 'bg-sky-50/40 border-sky-200/90 text-slate-900 font-semibold'
                                    : 'bg-white border-slate-200/80 text-slate-400 placeholder:text-slate-300 hover:border-slate-300'
                                }`}
                              />
                            </td>
                          );
                        })}

                        {/* Row JP Sum */}
                        <td className="py-2 px-2.5 text-center font-mono tabular-nums font-semibold text-slate-800 border-l border-slate-200/80">
                          {rowSum > 0 ? rowSum : <span className="text-slate-300 font-normal">0</span>}
                        </td>

                        {/* Teacher Total Workload */}
                        <td
                          title={`${row.teacherName} mengampu ${teacherRowCount} mata pelajaran (${teacherTotal} JP/pekan)`}
                          className="py-2 px-2.5 text-center font-mono tabular-nums font-semibold text-sky-900 bg-sky-50/30"
                        >
                          {isNewTeacherGroup ? teacherTotal : (
                            <span className="text-slate-300 font-normal">″</span>
                          )}
                        </td>

                        {/* Delete Action */}
                        <td className="py-2 px-2 text-center">
                          <button
                            type="button"
                            onClick={() => handleRequestDeleteRow(row, rowSum)}
                            title={rowSum > 0 ? `Hapus baris (${rowSum} JP)` : 'Hapus baris kosong'}
                            aria-label={`Hapus baris ${row.teacherName} ${sub?.name || ''}`}
                            className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-slate-300 hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>

              {/* Symmetrical Grand Total Footer */}
              <tfoot>
                <tr className="bg-slate-50/90 border-t border-slate-200 font-semibold text-slate-800">
                  <td className="sticky left-0 z-10 bg-slate-50 py-2.5 px-4 text-left text-[11px] uppercase tracking-wide text-slate-500 border-r border-slate-200/80">
                    Total JP Terbagi
                  </td>
                  {rombelChecks.map((chk) => (
                    <td
                      key={chk.rombel}
                      title={`Terbagi ${chk.distributedTotal} / Target ${chk.curriculumTargetTotal} JP`}
                      className={`py-2.5 px-1.5 text-center font-mono tabular-nums ${
                        chk.status === 'over'
                          ? 'text-rose-700'
                          : chk.status === 'ok'
                            ? 'text-emerald-700'
                            : 'text-slate-800'
                      }`}
                    >
                      {chk.distributedTotal}
                    </td>
                  ))}
                  <td className="py-2.5 px-2.5 text-center font-mono tabular-nums text-sky-900 border-l border-slate-200/80">
                    {summaryStats.totalDistributed}
                  </td>
                  <td colSpan={2} className="py-2.5 px-2 text-center text-[11px] font-normal text-slate-500">
                    dari {summaryStats.totalTarget} JP
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      ) : (
        /* ============================================================ */
        /* 3B. STRUKTUR KURIKULUM (SYMMETRICAL TARGET JP TABLE)         */
        /* ============================================================ */
        <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-100">
            <h3 className="text-sm font-semibold text-slate-900">
              Struktur Kurikulum — Target JP per Pekan
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Tetapkan target JP/pekan untuk setiap mata pelajaran dan rombel sebagai acuan otomatis rekonsiliasi Pembagian Jam Guru.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200/80 text-slate-600 text-[11px] font-semibold">
                  <th className="sticky left-0 z-10 bg-slate-50 py-2.5 px-4 text-left min-w-[260px] border-r border-slate-200/80">
                    Mata Pelajaran
                  </th>
                  {rombels.map((r) => (
                    <th
                      key={r}
                      className="py-2.5 px-1.5 text-center font-mono w-[68px] min-w-[68px]"
                    >
                      {r}
                    </th>
                  ))}
                  <th className="py-2.5 px-3 text-center w-[84px] min-w-[84px] border-l border-slate-200/80">
                    Total JP
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {displayedSubjects.length === 0 ? (
                  <tr>
                    <td
                      colSpan={rombels.length + 2}
                      className="py-12 px-4 text-center text-xs text-slate-500"
                    >
                      Tidak ditemukan mata pelajaran yang cocok dengan{' '}
                      <strong className="text-slate-800">&ldquo;{searchQuery}&rdquo;</strong>.
                    </td>
                  </tr>
                ) : (
                  displayedSubjects.map((sub) => {
                    const perRombel = config.curriculumTargetJp[sub.id] || {};
                    const rowSum = rombels.reduce((acc, r) => acc + (perRombel[r] || 0), 0);
                    return (
                      <tr key={sub.id} className="group/row hover:bg-slate-50/70 transition-colors">
                        <td className="sticky left-0 z-10 bg-white group-hover/row:bg-slate-50/90 py-2.5 px-4 border-r border-slate-200/80 transition-colors">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="inline-flex items-center justify-center min-w-[28px] px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200/80 font-mono text-[10px] font-semibold text-slate-700 shrink-0">
                              {subjectCodeMap[sub.id] || '-'}
                            </span>
                            <div className="min-w-0">
                              <div className="font-medium text-slate-900 truncate max-w-[220px]">
                                {sub.name}
                              </div>
                              <div className="font-mono text-[10px] text-slate-400">
                                {sub.code}
                              </div>
                            </div>
                          </div>
                        </td>
                        {rombels.map((r) => {
                          const val = perRombel[r] || 0;
                          return (
                            <td key={r} className="py-2 px-1.5 text-center">
                              <input
                                type="number"
                                min={0}
                                max={40}
                                aria-label={`Target JP ${sub.name} kelas ${r}`}
                                value={val > 0 ? val : ''}
                                onChange={(e) => handleUpdateCurriculumJp(sub.id, r, e.target.value)}
                                placeholder="·"
                                className={`w-12 h-8 text-center font-mono tabular-nums text-xs rounded-lg border transition-colors focus:outline-none focus:border-sky-700 focus:ring-2 focus:ring-sky-700/15 ${
                                  val > 0
                                    ? 'bg-sky-50/40 border-sky-200/90 text-slate-900 font-semibold'
                                    : 'bg-white border-slate-200/80 text-slate-400 placeholder:text-slate-300 hover:border-slate-300'
                                }`}
                              />
                            </td>
                          );
                        })}
                        <td className="py-2 px-3 text-center font-mono tabular-nums font-semibold text-slate-900 border-l border-slate-200/80">
                          {rowSum > 0 ? rowSum : <span className="text-slate-300 font-normal">0</span>}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50/90 border-t border-slate-200 font-semibold text-slate-900">
                  <td className="sticky left-0 z-10 bg-slate-50 py-2.5 px-4 text-left text-[11px] uppercase tracking-wide text-slate-500 border-r border-slate-200/80">
                    Jumlah Target JP / Pekan
                  </td>
                  {rombelChecks.map((chk) => (
                    <td
                      key={chk.rombel}
                      className="py-2.5 px-1.5 text-center font-mono tabular-nums text-sky-900"
                    >
                      {chk.curriculumTargetTotal}
                    </td>
                  ))}
                  <td className="py-2.5 px-3 text-center font-mono tabular-nums text-sky-900 border-l border-slate-200/80">
                    {summaryStats.totalTarget}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={pendingDeleteRow !== null}
        title="Hapus Baris Pembagian Jam?"
        description={
          pendingDeleteRow
            ? `Baris "${pendingDeleteRow.label}" memiliki alokasi ${pendingDeleteRow.totalJp} JP/pekan. Menghapusnya akan menghilangkan target kuota pada matriks jadwal.`
            : ''
        }
        variant="danger"
        confirmLabel="Ya, Hapus Baris"
        onCancel={() => setPendingDeleteRow(null)}
        onConfirm={() => {
          if (pendingDeleteRow) {
            const targetId = pendingDeleteRow.rowId;
            onChangeConfig((prev) => ({
              ...prev,
              teacherLoads: prev.teacherLoads.filter((r) => r.id !== targetId),
            }));
          }
          setPendingDeleteRow(null);
        }}
      />
    </AnimatedSection>
  );
};

// ============================================================
// 2. ALOKASI WAKTU, PENGATURAN CETAK & REFERENSI KODE (`ALOKASI WAKTU` + `HOME`)
// ============================================================

interface TimetableSettingsPanelProps {
  config: SchoolTimetableConfig;
  subjects: SubjectInfo[];
  teachers: TimetableTeacherDirectoryItem[];
  subjectCodeMap: Record<string, string>;
  onChangeConfig: (updater: (prev: SchoolTimetableConfig) => SchoolTimetableConfig) => void;
}

export const TimetableSettingsPanel: React.FC<TimetableSettingsPanelProps> = ({
  config,
  subjects,
  teachers,
  subjectCodeMap,
  onChangeConfig,
}) => {
  const handleToggleDay = (day: TimetableDay) => {
    onChangeConfig((prev) => {
      const exists = prev.activeDays.includes(day);
      if (exists && prev.activeDays.length <= 1) return prev;
      const next = exists
        ? prev.activeDays.filter((d) => d !== day)
        : [...prev.activeDays, day].sort((a, b) => a - b);
      return { ...prev, activeDays: next };
    });
  };

  return (
    <AnimatedSection className="space-y-5">
      {/* Full Bell Schedule / Jam / Waktu Editor (Pola Umum + Jam Khusus per Hari + Generator) */}
      <TimetablePeriodEditor config={config} onChangeConfig={onChangeConfig} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Kiri: Pengaturan Detail Cetak & Hari Aktif (HOME sheet) */}
        <div className="lg:col-span-6 bg-white border border-slate-200/80 rounded-xl p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Pengaturan Header &amp; Tanda Tangan Jadwal
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Digunakan pada halaman Cetak Jadwal Induk, Jadwal per Kelas, dan Jadwal per Guru.
            </p>
          </div>

          <div className="space-y-3">
            <FormField label="Nama Waka Kurikulum">
              <input
                id="tt-waka-name"
                type="text"
                value={config.meta.wakaKurikulumName}
                onChange={(e) =>
                  onChangeConfig((prev) => ({
                    ...prev,
                    meta: { ...prev.meta, wakaKurikulumName: e.target.value },
                  }))
                }
                placeholder="Contoh: Dra. Septiana Munawaroh"
                className={INPUT_CLS}
              />
            </FormField>

            <FormField label="NIP Waka Kurikulum (Opsional)">
              <input
                id="tt-waka-nip"
                type="text"
                value={config.meta.wakaKurikulumNip || ''}
                onChange={(e) =>
                  onChangeConfig((prev) => ({
                    ...prev,
                    meta: { ...prev.meta, wakaKurikulumNip: e.target.value },
                  }))
                }
                placeholder="-"
                className={INPUT_CLS}
              />
            </FormField>

            <div className="grid grid-cols-2 gap-3">
              <FormField label="Kecamatan">
                <input
                  id="tt-district"
                  type="text"
                  value={config.meta.district || ''}
                  onChange={(e) =>
                    onChangeConfig((prev) => ({
                      ...prev,
                      meta: { ...prev.meta, district: e.target.value },
                    }))
                  }
                  placeholder="Contoh: Tajurhalang"
                  className={INPUT_CLS}
                />
              </FormField>
              <FormField label="Kabupaten / Kota">
                <input
                  id="tt-regency"
                  type="text"
                  value={config.meta.regency || ''}
                  onChange={(e) =>
                    onChangeConfig((prev) => ({
                      ...prev,
                      meta: { ...prev.meta, regency: e.target.value },
                    }))
                  }
                  placeholder="Contoh: Bogor"
                  className={INPUT_CLS}
                />
              </FormField>
            </div>

            <FormField label="Tanggal Pengesahan Jadwal">
              <input
                id="tt-date"
                type="text"
                value={config.meta.scheduleDate}
                onChange={(e) =>
                  onChangeConfig((prev) => ({
                    ...prev,
                    meta: { ...prev.meta, scheduleDate: e.target.value },
                  }))
                }
                placeholder="Contoh: 21 Desember 2026"
                className={INPUT_CLS}
              />
            </FormField>

            <div className="pt-2 border-t border-slate-200">
              <p className="text-xs font-semibold text-slate-700 mb-2">
                Hari Sekolah Aktif ({config.activeDays.length} hari)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {TIMETABLE_DAYS.map((d) => {
                  const active = config.activeDays.includes(d.day);
                  return (
                    <button
                      key={d.day}
                      type="button"
                      onClick={() => handleToggleDay(d.day)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'bg-sky-800 border-sky-800 text-white'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {d.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Kanan: Referensi Kode Guru & Kode Mata Pelajaran */}
        <div className="lg:col-span-6 space-y-5">
          <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h4 className="text-xs font-semibold text-slate-900">Referensi Kode Guru (Otomatis)</h4>
              <StatusBadge tone="sky">{teachers.length} Guru</StatusBadge>
            </div>
            <div className="p-3.5 max-h-[200px] overflow-y-auto divide-y divide-slate-100 text-xs">
              {teachers.map((t) => (
                <div key={t.uid} className="py-1.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="inline-flex items-center justify-center w-7 h-6 rounded bg-sky-50 border border-sky-200 font-mono font-bold text-sky-900 shrink-0">
                      {t.code}
                    </span>
                    <span className="font-medium text-slate-900 truncate">{t.name}</span>
                  </div>
                  {t.email && <span className="text-slate-400 text-[11px] truncate">{t.email}</span>}
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h4 className="text-xs font-semibold text-slate-900">
                Referensi Kode Mata Pelajaran (Master Mapel)
              </h4>
              <StatusBadge tone="sky">
                {subjects.filter((s) => s.isActive !== false).length} Mapel
              </StatusBadge>
            </div>
            <div className="p-3.5 max-h-[200px] overflow-y-auto divide-y divide-slate-100 text-xs">
              {subjects
                .filter((s) => s.isActive !== false)
                .map((s) => (
                  <div key={s.id} className="py-1.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="inline-flex items-center justify-center w-7 h-6 rounded bg-slate-100 border border-slate-200 font-mono font-bold text-slate-800 shrink-0">
                        {subjectCodeMap[s.id] || '-'}
                      </span>
                      <span className="font-medium text-slate-900 truncate">{s.name}</span>
                    </div>
                    <span className="font-mono text-[11px] text-slate-500 shrink-0">{s.code}</span>
                  </div>
                ))}
            </div>
          </div>
        </div>
      </div>
    </AnimatedSection>
  );
};
