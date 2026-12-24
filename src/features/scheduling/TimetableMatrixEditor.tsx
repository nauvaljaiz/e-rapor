import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  Eraser,
  Eye,
  Paintbrush,
  Plus,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import type {
  RombelId,
  SchoolTimetableConfig,
  SubjectInfo,
  TimetableCellEntry,
  TimetableDay,
} from '../../types/rapor';
import {
  AnimatedSection,
  BTN_SECONDARY,
  ConfirmModal,
  EASE_SMOOTH,
  EmptyState,
  Modal,
  SELECT_CLS,
} from '../../shared/components';
import {
  buildTimetableCellKey,
  computeTeacherQuotaRows,
  formatCompactTimetableCode,
  getTimetableDayLabel,
  SPECIAL_TIMETABLE_ACTIVITIES,
  type TimetableConflictItem,
  type TimetableTeacherDirectoryItem,
} from '../../utils/timetable';
import { getEffectiveTimetablePeriods } from '../../utils/timetablePeriods';
import { TimetablePeriodEditor } from './TimetablePeriodEditor';

type ActiveBrush =
  | {
      mode: 'lesson';
      teacherUid: string;
      teacherName: string;
      subjectId: string;
      compactCode: string;
      subjectName: string;
    }
  | { mode: 'activity'; activityLabel: string }
  | { mode: 'eraser' }
  | null;

type CellDisplayMode = 'label' | 'code';

interface TimetableMatrixEditorProps {
  config: SchoolTimetableConfig;
  subjects: SubjectInfo[];
  rombels: RombelId[];
  teachers: TimetableTeacherDirectoryItem[];
  subjectCodeMap: Record<string, string>;
  teacherCodeMap: Record<string, number>;
  conflicts: TimetableConflictItem[];
  conflictCellKeys: Set<string>;
  onChangeConfig: (updater: (prev: SchoolTimetableConfig) => SchoolTimetableConfig) => void;
  onGoToPembagian: () => void;
  onOpenManualModal?: () => void;
  onOpenCopyModal?: () => void;
}

function getShortTeacherName(fullName?: string): string {
  const cleaned = (fullName || '').trim();
  if (!cleaned) return '';
  // Remove common Indonesian honorific prefixes for compact cell legibility
  const withoutTitle = cleaned.replace(/^(Bapak|Ibu|Pak|Bu|Ust\.|Ustadz|Ustadzah|Drs\.|Dra\.|Dr\.)\s+/i, '');
  const firstToken = withoutTitle.split(/[\s,]+/)[0] || cleaned;
  return firstToken.length > 14 ? `${firstToken.slice(0, 13)}…` : firstToken;
}

export const TimetableMatrixEditor: React.FC<TimetableMatrixEditorProps> = ({
  config,
  subjects,
  rombels,
  teachers,
  subjectCodeMap,
  teacherCodeMap,
  conflicts,
  conflictCellKeys,
  onChangeConfig,
  onGoToPembagian,
  onOpenManualModal,
  onOpenCopyModal,
}) => {
  const teachersWithLoad = useMemo(() => {
    const uidsInLoad = new Set(config.teacherLoads.map((r) => r.teacherUid));
    const ordered = teachers.filter((t) => uidsInLoad.has(t.uid));
    return ordered.length > 0 ? ordered : teachers;
  }, [teachers, config.teacherLoads]);

  const [selectedTeacherUid, setSelectedTeacherUid] = useState<string>(
    teachersWithLoad[0]?.uid || '',
  );
  const effectiveTeacherUid = teachers.some((t) => t.uid === selectedTeacherUid)
    ? selectedTeacherUid
    : teachersWithLoad[0]?.uid || '';

  const [activeBrush, setActiveBrush] = useState<ActiveBrush>(null);
  const [selectedDayFilter, setSelectedDayFilter] = useState<TimetableDay | 'ALL'>(
    config.activeDays[0] || 'ALL',
  );
  const [displayMode, setDisplayMode] = useState<CellDisplayMode>('label');
  const [focusTeacherOnly, setFocusTeacherOnly] = useState<boolean>(false);
  const [showQuotaDetails, setShowQuotaDetails] = useState<boolean>(false);
  const [showConflictsPanel, setShowConflictsPanel] = useState<boolean>(false);
  const [showActivityMenu, setShowActivityMenu] = useState<boolean>(false);
  const [confirmClearDay, setConfirmClearDay] = useState<TimetableDay | null>(null);
  const [showPeriodEditorModal, setShowPeriodEditorModal] = useState<boolean>(false);

  const activityMenuRef = useRef<HTMLDivElement | null>(null);

  // Close activity popover on outside click & clear active brush on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showActivityMenu) {
          setShowActivityMenu(false);
        } else if (activeBrush) {
          setActiveBrush(null);
        }
      }
    };
    const onMouseDown = (e: MouseEvent) => {
      if (
        showActivityMenu &&
        activityMenuRef.current &&
        !activityMenuRef.current.contains(e.target as Node)
      ) {
        setShowActivityMenu(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onMouseDown);
    };
  }, [showActivityMenu, activeBrush]);

  // Ensure selectedDayFilter stays valid when activeDays changes
  useEffect(() => {
    if (
      selectedDayFilter !== 'ALL' &&
      !config.activeDays.includes(selectedDayFilter)
    ) {
      setSelectedDayFilter(config.activeDays[0] || 'ALL');
    }
  }, [config.activeDays, selectedDayFilter]);

  const selectedTeacher = teachers.find((t) => t.uid === effectiveTeacherUid);
  const subjectMap = useMemo(
    () => new Map(subjects.map((s) => [s.id, s])),
    [subjects],
  );

  const teacherQuotaRows = useMemo(
    () =>
      effectiveTeacherUid
        ? computeTeacherQuotaRows({
            config,
            teacherUid: effectiveTeacherUid,
            subjects,
            rombels,
            subjectCodeMap,
            teacherCodeMap,
          })
        : [],
    [config, effectiveTeacherUid, subjects, rombels, subjectCodeMap, teacherCodeMap],
  );

  // Active lesson quota row — used to show smart inline per-rombel remaining badges directly on column headers!
  const activeLessonQuota = useMemo(() => {
    if (activeBrush?.mode !== 'lesson') return null;
    return (
      teacherQuotaRows.find(
        (r) =>
          r.teacherUid === activeBrush.teacherUid &&
          r.subjectId === activeBrush.subjectId,
      ) || null
    );
  }, [activeBrush, teacherQuotaRows]);

  // Conflict count grouped per day (for clean dots on day tabs)
  const conflictsByDay = useMemo(() => {
    const map = new Map<TimetableDay, number>();
    for (const c of conflicts) {
      map.set(c.day, (map.get(c.day) || 0) + 1);
    }
    return map;
  }, [conflicts]);

  // Index of where the active brush teacher is ALREADY teaching in each (day, periodNo)
  // Enables proactive busy indicators BEFORE the user clicks and causes a conflict!
  const activeTeacherBusyMap = useMemo(() => {
    const map = new Map<string, RombelId[]>();
    const targetTeacherUid =
      activeBrush?.mode === 'lesson' ? activeBrush.teacherUid : '';
    if (!targetTeacherUid) return map;

    for (const [key, entry] of Object.entries(config.cells)) {
      if (entry.kind !== 'lesson' || entry.teacherUid !== targetTeacherUid) continue;
      const parts = key.split('_');
      if (parts.length < 3) continue;
      const dpKey = `${parts[0]}_${parts[1]}`;
      const rombel = parts.slice(2).join('_');
      const arr = map.get(dpKey) || [];
      arr.push(rombel);
      map.set(dpKey, arr);
    }
    return map;
  }, [config.cells, activeBrush]);

  const handleCellClick = (day: TimetableDay, periodNo: number, rombel: RombelId) => {
    const cellKey = buildTimetableCellKey(day, periodNo, rombel);

    if (!activeBrush) {
      if (teacherQuotaRows.length > 0) {
        const first = teacherQuotaRows[0];
        const nextEntry: TimetableCellEntry = {
          kind: 'lesson',
          subjectId: first.subjectId,
          teacherUid: first.teacherUid,
          teacherName: first.teacherName,
        };
        onChangeConfig((prev) => {
          const nextCells = { ...prev.cells };
          const cur = nextCells[cellKey];
          if (
            cur?.kind === 'lesson' &&
            cur.subjectId === nextEntry.subjectId &&
            cur.teacherUid === nextEntry.teacherUid
          ) {
            delete nextCells[cellKey];
          } else {
            nextCells[cellKey] = nextEntry;
          }
          return { ...prev, cells: nextCells };
        });
      }
      return;
    }

    onChangeConfig((prev) => {
      const nextCells = { ...prev.cells };
      if (activeBrush.mode === 'eraser') {
        delete nextCells[cellKey];
      } else if (activeBrush.mode === 'activity') {
        const cur = nextCells[cellKey];
        if (cur?.kind === 'activity' && cur.activityLabel === activeBrush.activityLabel) {
          delete nextCells[cellKey];
        } else {
          nextCells[cellKey] = {
            kind: 'activity',
            activityLabel: activeBrush.activityLabel,
          };
        }
      } else if (activeBrush.mode === 'lesson') {
        const cur = nextCells[cellKey];
        if (
          cur?.kind === 'lesson' &&
          cur.teacherUid === activeBrush.teacherUid &&
          cur.subjectId === activeBrush.subjectId
        ) {
          delete nextCells[cellKey];
        } else {
          nextCells[cellKey] = {
            kind: 'lesson',
            subjectId: activeBrush.subjectId,
            teacherUid: activeBrush.teacherUid,
            teacherName: activeBrush.teacherName,
          };
        }
      }
      return { ...prev, cells: nextCells };
    });
  };

  const handleConfirmClearDay = () => {
    if (!confirmClearDay) return;
    const day = confirmClearDay;
    onChangeConfig((prev) => {
      const nextCells = { ...prev.cells };
      for (const k of Object.keys(nextCells)) {
        if (k.startsWith(`${day}_`)) {
          delete nextCells[k];
        }
      }
      return { ...prev, cells: nextCells };
    });
    setConfirmClearDay(null);
  };

  const visibleDays =
    selectedDayFilter === 'ALL'
      ? config.activeDays
      : config.activeDays.filter((d) => d === selectedDayFilter);

  if (rombels.length === 0) {
    return (
      <EmptyState
        title="Belum Ada Rombel Aktif"
        description="Impor atau tambahkan data siswa terlebih dahulu agar kolom kelas/rombel tersedia pada matriks jadwal."
      />
    );
  }

  return (
    <AnimatedSection className="space-y-4">
      {/* ============================================================ */}
      {/* MINIMALIST UNIFIED STUDIO TOOLBAR                            */}
      {/* ============================================================ */}
      <div className="bg-white border border-slate-200/80 rounded-xl divide-y divide-slate-100">
        {/* ROW 1: Teacher Selector + Subject Brush Pills + Compact Tools */}
        <div className="px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
            {/* Teacher Picker */}
            <div className="flex items-center gap-2 shrink-0">
              <label htmlFor="matrix-teacher-select" className="sr-only">
                Pilih Guru
              </label>
              <select
                id="matrix-teacher-select"
                value={effectiveTeacherUid}
                onChange={(e) => {
                  setSelectedTeacherUid(e.target.value);
                  setActiveBrush(null);
                }}
                className={`${SELECT_CLS} h-9 text-xs font-medium min-w-[196px] max-w-[240px]`}
              >
                {teachers.map((t) => (
                  <option key={t.uid} value={t.uid}>
                    {t.name} ({t.code})
                  </option>
                ))}
              </select>
            </div>

            <span className="hidden sm:inline-block h-5 w-px bg-slate-200" aria-hidden="true" />

            {/* Subject Brush Pills (Clean inline replacement for heavy nested table) */}
            {teacherQuotaRows.length === 0 ? (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span>Belum ada jatah jam untuk guru ini.</span>
                <button
                  type="button"
                  onClick={onGoToPembagian}
                  className="font-medium text-sky-700 hover:text-sky-900 underline underline-offset-2 cursor-pointer"
                >
                  Atur Pembagian Jam
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                {teacherQuotaRows.map((qRow) => {
                  const isActive =
                    activeBrush?.mode === 'lesson' &&
                    activeBrush.teacherUid === qRow.teacherUid &&
                    activeBrush.subjectId === qRow.subjectId;
                  const sub = subjectMap.get(qRow.subjectId);
                  const shortLabel = sub?.shortName || qRow.subjectName;
                  const isComplete = qRow.totalRemainingJp === 0 && qRow.totalTargetJp > 0;
                  const isOver = qRow.totalRemainingJp < 0;

                  return (
                    <button
                      key={qRow.loadRowId}
                      type="button"
                      onClick={() =>
                        setActiveBrush(
                          isActive
                            ? null
                            : {
                                mode: 'lesson',
                                teacherUid: qRow.teacherUid,
                                teacherName: qRow.teacherName,
                                subjectId: qRow.subjectId,
                                compactCode: qRow.compactCode,
                                subjectName: qRow.subjectName,
                              },
                        )
                      }
                      title={`${qRow.subjectName} · Kode ${qRow.compactCode} · Target ${qRow.totalTargetJp} JP (Sisa ${qRow.totalRemainingJp} JP)`}
                      className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-medium transition-all cursor-pointer ${
                        isActive
                          ? 'bg-sky-700 border-sky-700 text-white shadow-xs'
                          : 'bg-slate-50/80 border-slate-200/90 text-slate-800 hover:bg-white hover:border-sky-300'
                      }`}
                    >
                      <Paintbrush
                        className={`w-3 h-3 shrink-0 ${isActive ? 'text-sky-200' : 'text-slate-400'}`}
                        aria-hidden="true"
                      />
                      <span className="truncate max-w-[130px]">{shortLabel}</span>
                      <span
                        className={`font-mono text-[10px] px-1 py-0.5 rounded ${
                          isActive
                            ? 'bg-sky-800/80 text-sky-100'
                            : 'bg-white text-slate-500 border border-slate-200/80'
                        }`}
                      >
                        {qRow.compactCode}
                      </span>
                      <span
                        className={`font-mono text-[10px] font-semibold tabular-nums ${
                          isActive
                            ? 'text-sky-100'
                            : isComplete
                              ? 'text-emerald-700'
                              : isOver
                                ? 'text-rose-700'
                                : 'text-amber-700'
                        }`}
                      >
                        {isComplete ? (
                          <Check className="w-3 h-3 inline" aria-label="Lengkap" />
                        ) : isOver ? (
                          `${qRow.totalRemainingJp}`
                        ) : (
                          `Sisa ${qRow.totalRemainingJp}`
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Compact Tools */}
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {/* Activity Brush Popover */}
            <div className="relative" ref={activityMenuRef}>
              <button
                type="button"
                onClick={() => setShowActivityMenu((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                  activeBrush?.mode === 'activity'
                    ? 'bg-amber-600 border-amber-600 text-white'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <CalendarDays className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {activeBrush?.mode === 'activity' ? activeBrush.activityLabel : 'Kegiatan'}
                </span>
                <ChevronDown className="w-3 h-3 opacity-70" aria-hidden="true" />
              </button>

              <AnimatePresence>
                {showActivityMenu && (
                  <motion.div
                    key="activity-brush-menu"
                    initial={{ opacity: 0, y: -4, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -3, scale: 0.98 }}
                    transition={{ duration: 0.14, ease: EASE_SMOOTH }}
                    className="absolute right-0 mt-1.5 w-48 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-30"
                  >
                    <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Kuas Kegiatan Sekolah
                    </div>
                    {SPECIAL_TIMETABLE_ACTIVITIES.map((act) => {
                      const selected =
                        activeBrush?.mode === 'activity' &&
                        activeBrush.activityLabel === act.label;
                      return (
                        <button
                          key={act.code}
                          type="button"
                          onClick={() => {
                            setActiveBrush(
                              selected
                                ? null
                                : { mode: 'activity', activityLabel: act.label },
                            );
                            setShowActivityMenu(false);
                          }}
                          className={`w-full text-left px-3 py-1.5 text-xs flex items-center justify-between transition-colors cursor-pointer ${
                            selected
                              ? 'bg-amber-50 text-amber-900 font-semibold'
                              : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span>{act.label}</span>
                          {selected && <Check className="w-3.5 h-3.5 text-amber-700" />}
                        </button>
                      );
                    })}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Eraser Toggle */}
            <button
              type="button"
              onClick={() =>
                setActiveBrush(activeBrush?.mode === 'eraser' ? null : { mode: 'eraser' })
              }
              title="Mode Hapus Sel (klik sel untuk mengosongkan)"
              className={`inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                activeBrush?.mode === 'eraser'
                  ? 'bg-rose-700 border-rose-700 text-white'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Eraser className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Hapus</span>
            </button>

            {/* Collapsible Quota Table Toggle */}
            {teacherQuotaRows.length > 0 && (
              <button
                type="button"
                onClick={() => setShowQuotaDetails((v) => !v)}
                aria-expanded={showQuotaDetails}
                title="Tampilkan / sembunyikan rincian sisa jatah jam per rombel"
                className={`inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                  showQuotaDetails
                    ? 'bg-sky-50 border-sky-300 text-sky-900'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Kuota</span>
              </button>
            )}

            {(onOpenManualModal || onOpenCopyModal) && (
              <span className="hidden sm:inline-block h-5 w-px bg-slate-200 mx-0.5" aria-hidden="true" />
            )}

            <button
              type="button"
              onClick={() => setShowPeriodEditorModal(true)}
              className={`${BTN_SECONDARY} !h-8 !px-2.5 !text-xs`}
              title="Atur lengkap jam pelajaran, durasi, jenis sesi, dan jam khusus per hari"
            >
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden xl:inline">Atur Jam</span>
            </button>

            {onOpenManualModal && (
              <button
                type="button"
                onClick={onOpenManualModal}
                className={`${BTN_SECONDARY} !h-8 !px-2.5 !text-xs`}
                title="Tambah jadwal lewat formulir manual"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden xl:inline">Manual</span>
              </button>
            )}
            {onOpenCopyModal && (
              <button
                type="button"
                onClick={onOpenCopyModal}
                className={`${BTN_SECONDARY} !h-8 !px-2.5 !text-xs`}
                title="Salin pola jadwal antar rombel atau periode"
              >
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden xl:inline">Salin</span>
              </button>
            )}
          </div>
        </div>

        {/* COLLAPSIBLE PER-ROMBEL QUOTA DRAWER (hidden by default for minimalism!) */}
        {showQuotaDetails && teacherQuotaRows.length > 0 && (
          <div className="px-4 py-3 bg-slate-50/50">
            <div className="flex items-center justify-between mb-2 text-[11px] text-slate-500">
              <span>
                Rincian jatah jam <strong className="text-slate-800">{selectedTeacher?.name}</strong> per rombel (angka = sisa JP yang belum ditempatkan)
              </span>
              <button
                type="button"
                onClick={() => setShowQuotaDetails(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Tutup rincian kuota"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="overflow-x-auto bg-white border border-slate-200/80 rounded-lg">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-medium text-slate-500">
                    <th className="py-1.5 px-2.5 text-left">Mata Pelajaran</th>
                    <th className="py-1.5 px-2 text-center w-14">Target</th>
                    <th className="py-1.5 px-2 text-center w-14">Sisa</th>
                    {rombels.map((r) => (
                      <th key={r} className="py-1.5 px-1.5 text-center font-mono min-w-[42px]">
                        {r}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {teacherQuotaRows.map((qRow) => {
                    const isActive =
                      activeBrush?.mode === 'lesson' &&
                      activeBrush.teacherUid === qRow.teacherUid &&
                      activeBrush.subjectId === qRow.subjectId;
                    return (
                      <tr
                        key={qRow.loadRowId}
                        onClick={() =>
                          setActiveBrush(
                            isActive
                              ? null
                              : {
                                  mode: 'lesson',
                                  teacherUid: qRow.teacherUid,
                                  teacherName: qRow.teacherName,
                                  subjectId: qRow.subjectId,
                                  compactCode: qRow.compactCode,
                                  subjectName: qRow.subjectName,
                                },
                          )
                        }
                        className={`cursor-pointer transition-colors ${
                          isActive ? 'bg-sky-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-1.5 px-2.5 font-medium text-slate-800 whitespace-nowrap">
                          {qRow.subjectName}{' '}
                          <span className="font-mono text-[10px] text-slate-400">
                            ({qRow.compactCode})
                          </span>
                        </td>
                        <td className="py-1.5 px-2 text-center font-mono text-slate-600 tabular-nums">
                          {qRow.totalTargetJp}
                        </td>
                        <td className="py-1.5 px-2 text-center font-mono font-semibold tabular-nums">
                          {qRow.totalRemainingJp === 0 && qRow.totalTargetJp > 0 ? (
                            <span className="text-emerald-700">✓</span>
                          ) : qRow.totalRemainingJp < 0 ? (
                            <span className="text-rose-700">{qRow.totalRemainingJp}</span>
                          ) : (
                            <span className="text-amber-700">{qRow.totalRemainingJp}</span>
                          )}
                        </td>
                        {rombels.map((r) => {
                          const cell = qRow.byRombel[r];
                          return (
                            <td key={r} className="py-1 px-1 text-center font-mono text-[11px] tabular-nums">
                              {cell.status === 'ok' ? (
                                <span className="text-emerald-700 font-semibold">✓</span>
                              ) : cell.status === 'over' ? (
                                <span
                                  title={`Melebihi jatah (${cell.scheduledJp}/${cell.targetJp})`}
                                  className="text-rose-700 font-bold"
                                >
                                  +{Math.abs(cell.remainingJp)}
                                </span>
                              ) : cell.status === 'under' ? (
                                <span
                                  title={`Tersisa ${cell.remainingJp} dari ${cell.targetJp} JP`}
                                  className="inline-flex min-w-[20px] justify-center px-1 rounded bg-amber-50 text-amber-800 font-semibold"
                                >
                                  {cell.remainingJp}
                                </span>
                              ) : (
                                <span className="text-slate-200">—</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ROW 2: Day Tabs + Display Mode (Nama / Kode) + Focus Toggle + Conflict Pill */}
        <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 bg-slate-50/40">
          {/* Day Segmented Switcher */}
          <div
            role="tablist"
            aria-label="Pilih Hari Jadwal"
            className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-lg overflow-x-auto max-w-full"
          >
            {config.activeDays.map((d) => {
              const isSelected = selectedDayFilter === d;
              const dayConflicts = conflictsByDay.get(d) || 0;
              return (
                <button
                  key={d}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedDayFilter(d)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    isSelected
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>{getTimetableDayLabel(d)}</span>
                  {dayConflicts > 0 && (
                    <span
                      title={`${dayConflicts} bentrok di hari ${getTimetableDayLabel(d)}`}
                      className="w-1.5 h-1.5 rounded-full bg-rose-600"
                    />
                  )}
                </button>
              );
            })}
            <button
              type="button"
              role="tab"
              aria-selected={selectedDayFilter === 'ALL'}
              onClick={() => setSelectedDayFilter('ALL')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                selectedDayFilter === 'ALL'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Semua ({config.activeDays.length})
            </button>
          </div>

          {/* Right View Controls + Status Pill */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Label vs Code Display Switch */}
            <div
              role="group"
              aria-label="Mode Tampilan Sel"
              className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg text-[11px]"
            >
              <button
                type="button"
                onClick={() => setDisplayMode('label')}
                className={`px-2 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  displayMode === 'label'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Nama
              </button>
              <button
                type="button"
                onClick={() => setDisplayMode('code')}
                className={`px-2 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  displayMode === 'code'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Kode
              </button>
            </div>

            {/* Focus Selected Teacher Toggle */}
            <button
              type="button"
              onClick={() => setFocusTeacherOnly((v) => !v)}
              aria-pressed={focusTeacherOnly}
              title="Sorot jadwal guru terpilih dan redupkan jadwal guru lain"
              className={`inline-flex items-center gap-1.5 h-7 px-2.5 text-[11px] font-medium rounded-lg border transition-colors cursor-pointer ${
                focusTeacherOnly
                  ? 'bg-sky-50 border-sky-300 text-sky-900'
                  : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900'
              }`}
            >
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Fokus Guru</span>
            </button>

            {/* Minimalist Conflict Status Pill */}
            {conflicts.length > 0 ? (
              <button
                type="button"
                onClick={() => setShowConflictsPanel((v) => !v)}
                className="inline-flex items-center gap-1.5 h-7 px-2.5 text-[11px] font-semibold rounded-lg bg-rose-50 border border-rose-200 text-rose-800 hover:bg-rose-100 transition-colors cursor-pointer"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-rose-600" aria-hidden="true" />
                <span>{conflicts.length} Bentrok</span>
              </button>
            ) : (
              <span className="inline-flex items-center gap-1 h-7 px-2.5 text-[11px] font-medium rounded-lg bg-emerald-50/70 border border-emerald-200/80 text-emerald-800">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                <span>Aman</span>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* ============================================================ */}
      {/* ACTIVE BRUSH BANNER (ONLY SHOWN WHEN A BRUSH IS ACTIVE)      */}
      {/* ============================================================ */}
      {activeBrush && (
        <div
          className={`rounded-xl border px-4 py-2 text-xs flex flex-wrap items-center justify-between gap-2 ${
            activeBrush.mode === 'eraser'
              ? 'bg-rose-50/70 border-rose-200 text-rose-900'
              : activeBrush.mode === 'activity'
                ? 'bg-amber-50/70 border-amber-200 text-amber-950'
                : 'bg-sky-50/80 border-sky-200 text-sky-950'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {activeBrush.mode === 'eraser' ? (
              <>
                <Eraser className="w-3.5 h-3.5 text-rose-600 shrink-0" aria-hidden="true" />
                <span>
                  <strong>Mode Hapus Aktif</strong> — Klik sel mana pun pada tabel untuk mengosongkan jadwal.
                </span>
              </>
            ) : activeBrush.mode === 'activity' ? (
              <>
                <CalendarDays className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
                <span>
                  Kuas Kegiatan: <strong>{activeBrush.activityLabel}</strong> — Klik sel untuk menempatkan atau menghapus.
                </span>
              </>
            ) : (
              <>
                <Paintbrush className="w-3.5 h-3.5 text-sky-700 shrink-0" aria-hidden="true" />
                <span>
                  Kuas Aktif: <strong>{activeBrush.subjectName}</strong> ({activeBrush.teacherName}) ·{' '}
                  <span className="text-sky-800">
                    Sisa kuota per kelas tampil otomatis di header kolom.
                  </span>
                </span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={() => setActiveBrush(null)}
            className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-md bg-white/80 hover:bg-white border border-current/15 cursor-pointer shrink-0"
          >
            <X className="w-3 h-3" aria-hidden="true" />
            <span>Matikan (Esc)</span>
          </button>
        </div>
      )}

      {/* ============================================================ */}
      {/* EXPANDABLE CONFLICT LIST (ONLY WHEN CONFLICTS EXIST & OPEN)  */}
      {/* ============================================================ */}
      {conflicts.length > 0 && showConflictsPanel && (
        <div
          role="alert"
          className="bg-white border border-rose-200 rounded-xl p-4 space-y-2.5 text-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold text-rose-900">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" aria-hidden="true" />
              <span>Daftar Bentrok Jadwal Guru ({conflicts.length})</span>
            </div>
            <button
              type="button"
              onClick={() => setShowConflictsPanel(false)}
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
              aria-label="Tutup daftar bentrok"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="divide-y divide-rose-100">
            {conflicts.slice(0, 10).map((c, idx) => (
              <div
                key={idx}
                className="py-2 flex flex-wrap items-center justify-between gap-2 text-slate-700"
              >
                <div>
                  <strong className="text-slate-900">{c.dayLabel}</strong> · Jam {c.periodNo} ({c.timeRange}) —{' '}
                  <strong className="text-rose-800">{c.teacherName}</strong> mengajar bersamaan di{' '}
                  <span className="font-mono font-semibold text-rose-900">
                    {c.rombels.join(' & ')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedDayFilter(c.day)}
                  className="px-2 py-1 text-[11px] font-medium text-rose-800 bg-rose-50 hover:bg-rose-100 rounded-md cursor-pointer"
                >
                  Buka {c.dayLabel}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* FULL-WIDTH, AIRY, MINIMALIST DAY SCHEDULE MATRICES           */}
      {/* ============================================================ */}
      <div className="space-y-4">
        {visibleDays.map((day) => {
          const dayPeriods = getEffectiveTimetablePeriods(config, day);
          const hasDayCustomPeriods = Boolean(
            config.dayPeriodOverrides?.[day] && config.dayPeriodOverrides[day]!.length > 0,
          );
          const dayConflictCount = conflictsByDay.get(day) || 0;

          // Count filled cells for this day for a subtle completion pill
          let dayFilledCount = 0;
          const dayPrefix = `${day}_`;
          for (const k of Object.keys(config.cells)) {
            if (k.startsWith(dayPrefix)) dayFilledCount++;
          }

          return (
            <div
              key={day}
              className="bg-white border border-slate-200/80 rounded-xl overflow-hidden"
            >
              {/* Minimal Day Card Header */}
              <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <h3 className="text-sm font-semibold text-slate-900">
                    {getTimetableDayLabel(day)}
                  </h3>
                  {hasDayCustomPeriods && (
                    <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-sky-50 border border-sky-200 text-sky-800">
                      Jam Khusus
                    </span>
                  )}
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    {dayFilledCount} sesi terisi
                  </span>
                  {dayConflictCount > 0 && (
                    <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-rose-100 text-rose-800">
                      {dayConflictCount} bentrok
                    </span>
                  )}
                </div>

                {dayFilledCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setConfirmClearDay(day)}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" aria-hidden="true" />
                    <span>Kosongkan</span>
                  </button>
                )}
              </div>

              {/* Clean Full-Width Scrollable Table */}
              <div className="overflow-x-auto">
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="bg-slate-50/70 border-b border-slate-200/80 text-[11px] font-semibold text-slate-600">
                      <th className="sticky left-0 z-10 bg-slate-50 py-2.5 px-3 text-left w-[124px] border-r border-slate-200/80">
                        <button
                          type="button"
                          onClick={() => setShowPeriodEditorModal(true)}
                          title="Klik untuk mengatur jam / waktu pelajaran secara lengkap"
                          className="inline-flex items-center gap-1.5 text-slate-700 hover:text-sky-800 transition-colors cursor-pointer"
                        >
                          <span>Jam / Waktu</span>
                          <Clock className="w-3 h-3 text-sky-700/80" aria-hidden="true" />
                        </button>
                      </th>
                      {rombels.map((r) => {
                        const rombelQuota = activeLessonQuota?.byRombel[r];
                        const isNotTargeted = Boolean(
                          activeLessonQuota && rombelQuota && rombelQuota.targetJp === 0,
                        );
                        return (
                          <th
                            key={r}
                            className={`py-2 px-2 text-center border-r last:border-r-0 border-slate-100 ${
                              displayMode === 'label' ? 'min-w-[106px]' : 'min-w-[66px]'
                            } ${isNotTargeted ? 'opacity-50' : ''}`}
                          >
                            <div className="font-mono text-xs font-semibold text-slate-900">
                              Kelas {r}
                            </div>
                            {activeLessonQuota && rombelQuota && rombelQuota.targetJp > 0 && (
                              <div className="mt-0.5 font-mono text-[10px] font-semibold tabular-nums">
                                {rombelQuota.status === 'ok' ? (
                                  <span className="text-emerald-700">✓ Lengkap</span>
                                ) : rombelQuota.status === 'over' ? (
                                  <span className="text-rose-700">
                                    Lebih +{Math.abs(rombelQuota.remainingJp)}
                                  </span>
                                ) : (
                                  <span className="text-amber-700">
                                    Sisa {rombelQuota.remainingJp} JP
                                  </span>
                                )}
                              </div>
                            )}
                          </th>
                        );
                      })}
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {dayPeriods.map((p) => {
                      const timeRange = `${p.startTime}–${p.endTime}`;

                      if (p.isBreak) {
                        return (
                          <tr key={p.periodNo} className="bg-slate-50/80">
                            <td className="sticky left-0 z-10 bg-slate-50/95 py-2 px-3 border-r border-slate-200/80">
                              <div className="font-mono text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
                                {timeRange}
                              </div>
                            </td>
                            <td
                              colSpan={rombels.length}
                              className="py-2 px-3 text-center text-[11px] font-medium tracking-wide uppercase text-slate-500"
                            >
                              {p.label || 'Istirahat'}
                            </td>
                          </tr>
                        );
                      }

                      const dpKey = `${day}_${p.periodNo}`;
                      const busyRombels = activeTeacherBusyMap.get(dpKey) || [];

                      return (
                        <tr key={p.periodNo} className="group/row">
                          {/* Sticky Time Cell */}
                          <td className="sticky left-0 z-10 bg-white group-hover/row:bg-slate-50/60 py-2 px-3 border-r border-slate-200/80 transition-colors">
                            <div className="flex items-baseline gap-1.5">
                              <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                                {p.periodNo}
                              </span>
                              <span className="font-mono text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
                                {timeRange}
                              </span>
                            </div>
                          </td>

                          {/* Rombel Interactive Cells */}
                          {rombels.map((r) => {
                            const key = buildTimetableCellKey(day, p.periodNo, r);
                            const entry = config.cells[key];
                            const code = formatCompactTimetableCode(
                              entry,
                              subjectCodeMap,
                              teacherCodeMap,
                            );
                            const sub = entry?.subjectId
                              ? subjectMap.get(entry.subjectId)
                              : undefined;
                            const isConflict = conflictCellKeys.has(key);
                            const isSelectedTeacherCell = Boolean(
                              effectiveTeacherUid &&
                                entry?.kind === 'lesson' &&
                                entry.teacherUid === effectiveTeacherUid,
                            );
                            const isDimmedByFocus =
                              focusTeacherOnly &&
                              Boolean(entry) &&
                              !isSelectedTeacherCell &&
                              !isConflict;

                            // Proactive warning: active brush teacher already busy in another rombel at this exact slot
                            const busyElsewhere = busyRombels.filter((br) => br !== r);
                            const wouldConflict =
                              activeBrush?.mode === 'lesson' &&
                              busyElsewhere.length > 0 &&
                              !isSelectedTeacherCell;

                            const tooltipText = isConflict
                              ? `BENTROK GURU: ${sub?.name || entry?.subjectId || ''} — ${entry?.teacherName || ''} (${getTimetableDayLabel(day)} Jam ${p.periodNo})`
                              : entry?.kind === 'lesson'
                                ? `${sub?.name || entry.subjectId} (${code}) · ${entry.teacherName || ''}${entry.roomName ? ` · ${entry.roomName}` : ''}`
                                : entry?.kind === 'activity'
                                  ? `${entry.activityLabel} · ${getTimetableDayLabel(day)} Jam ${p.periodNo}`
                                  : wouldConflict
                                    ? `${activeBrush?.mode === 'lesson' ? activeBrush.teacherName : 'Guru'} sudah mengajar di Kelas ${busyElsewhere.join(', ')} pada jam ini`
                                    : `Klik untuk isi ${getTimetableDayLabel(day)} Jam ${p.periodNo} Kelas ${r}`;

                            return (
                              <td
                                key={r}
                                className="p-1 border-r last:border-r-0 border-slate-100 align-middle"
                              >
                                <button
                                  type="button"
                                  onClick={() => handleCellClick(day, p.periodNo, r)}
                                  title={tooltipText}
                                  className={`group/cell relative w-full rounded-lg border transition-all cursor-pointer text-left flex flex-col justify-center ${
                                    displayMode === 'label'
                                      ? 'min-h-[46px] px-2 py-1.5'
                                      : 'min-h-[34px] px-1.5 py-1 items-center text-center'
                                  } ${
                                    isConflict
                                      ? 'bg-rose-50 border-rose-300 text-rose-900 hover:bg-rose-100/80'
                                      : isSelectedTeacherCell
                                        ? 'bg-sky-50 border-sky-300 text-sky-950 hover:bg-sky-100/70'
                                        : entry?.kind === 'activity'
                                          ? 'bg-amber-50/70 border-amber-200/80 text-amber-950 hover:bg-amber-100/60'
                                          : entry?.kind === 'lesson'
                                            ? 'bg-slate-50/80 border-slate-200/70 text-slate-800 hover:border-sky-300 hover:bg-white'
                                            : wouldConflict
                                              ? 'bg-white border-dashed border-rose-200/80 text-rose-400 hover:bg-rose-50/40'
                                              : 'bg-white border-transparent hover:border-sky-200 hover:bg-sky-50/50'
                                  } ${isDimmedByFocus ? 'opacity-30 hover:opacity-80' : ''}`}
                                >
                                  {entry?.kind === 'lesson' ? (
                                    displayMode === 'label' ? (
                                      <>
                                        <div className="flex items-center justify-between gap-1 w-full">
                                          <span className="text-[11px] font-semibold leading-tight truncate">
                                            {sub?.shortName || sub?.code || entry.subjectId}
                                          </span>
                                          {isConflict && (
                                            <AlertTriangle
                                              className="w-3 h-3 text-rose-600 shrink-0"
                                              aria-label="Bentrok"
                                            />
                                          )}
                                        </div>
                                        <div className="text-[10px] text-slate-500 leading-tight truncate mt-0.5">
                                          {getShortTeacherName(entry.teacherName)}
                                          {entry.roomName ? ` · ${entry.roomName}` : ''}
                                        </div>
                                      </>
                                    ) : (
                                      <span className="font-mono text-xs font-semibold tabular-nums">
                                        {isConflict ? `${code}!` : code}
                                      </span>
                                    )
                                  ) : entry?.kind === 'activity' ? (
                                    <span className="text-[10px] font-semibold uppercase tracking-wide text-center w-full truncate">
                                      {entry.activityLabel}
                                    </span>
                                  ) : (
                                    <span className="w-full flex items-center justify-center">
                                      {wouldConflict ? (
                                        <span className="text-[10px] font-medium text-rose-400/90 opacity-0 group-hover/cell:opacity-100 transition-opacity">
                                          Sibuk ({busyElsewhere[0]})
                                        </span>
                                      ) : (
                                        <Plus
                                          className="w-3.5 h-3.5 text-sky-500 opacity-0 group-hover/cell:opacity-100 transition-opacity"
                                          aria-hidden="true"
                                        />
                                      )}
                                    </span>
                                  )}
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}
      </div>

      {/* ============================================================ */}
      {/* CALM MINIMALIST LEGEND FOOTER                                */}
      {/* ============================================================ */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-slate-500">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-sky-100 border border-sky-300" />
            Jadwal Guru Terpilih
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-slate-100 border border-slate-200" />
            Jadwal Guru Lain
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-amber-50 border border-amber-200" />
            Kegiatan Sekolah
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-rose-50 border border-rose-300" />
            Bentrok Guru
          </span>
        </div>
        <span>
          Tips: Pilih mata pelajaran di atas lalu klik sel untuk menempatkan atau menghapus.
        </span>
      </div>

      {/* Safe Confirmation Modal for Clearing an Entire Day */}
      <ConfirmModal
        isOpen={confirmClearDay !== null}
        title={
          confirmClearDay
            ? `Kosongkan Jadwal Hari ${getTimetableDayLabel(confirmClearDay)}?`
            : 'Kosongkan Jadwal?'
        }
        description="Seluruh sesi pelajaran dan kegiatan pada hari tersebut akan dihapus dari draf matriks. Anda masih dapat membatalkan sebelum menekan Simpan Draf."
        variant="danger"
        confirmLabel="Ya, Kosongkan Hari"
        cancelLabel="Batal"
        onCancel={() => setConfirmClearDay(null)}
        onConfirm={handleConfirmClearDay}
      />

      {/* Full Bell Schedule / Jam / Waktu Editor Modal */}
      <Modal
        open={showPeriodEditorModal}
        onClose={() => setShowPeriodEditorModal(false)}
        size="xl"
        title="Atur Lengkap Jam / Waktu Pelajaran"
        subtitle="Perubahan langsung diterapkan ke draf matriks jadwal. Tekan Simpan Draf pada halaman utama untuk menyimpan ke cloud."
      >
        <TimetablePeriodEditor config={config} onChangeConfig={onChangeConfig} />
      </Modal>
    </AnimatedSection>
  );
};
