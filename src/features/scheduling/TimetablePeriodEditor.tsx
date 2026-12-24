import React, { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CalendarCog,
  CheckCircle2,
  Clock,
  Copy,
  Info,
  ListOrdered,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import type {
  SchoolTimetableConfig,
  TimetableDay,
  TimetablePeriodSlot,
  TimetableSessionType,
} from '../../types/rapor';
import {
  AnimatedSection,
  BTN_PRIMARY,
  BTN_SECONDARY,
  ConfirmModal,
  EASE_SMOOTH,
  INPUT_CLS,
  SELECT_CLS,
  StatusBadge,
} from '../../shared/components';
import { DEFAULT_TIMETABLE_PERIODS, getTimetableDayLabel } from '../../utils/timetable';
import {
  applyPeriodsToScope,
  chainPeriodsSequentially,
  countCellsForPeriod,
  disableDayOverride,
  enableDayOverride,
  generatePeriods,
  getDaysForScope,
  getSlotDurationMinutes,
  insertPeriodAfter,
  minutesToTime,
  movePeriod,
  renumberPeriods,
  resolveSessionType,
  SESSION_TYPE_OPTIONS,
  shiftPeriods,
  sortPeriodsByTime,
  summarizePeriods,
  timeToMinutes,
  validatePeriodList,
  type GeneratePeriodsBreak,
} from '../../utils/timetablePeriods';

type Scope = 'default' | TimetableDay;

interface TimetablePeriodEditorProps {
  config: SchoolTimetableConfig;
  onChangeConfig: (updater: (prev: SchoolTimetableConfig) => SchoolTimetableConfig) => void;
  onBack?: () => void;
  backLabel?: string;
}

function getScopeList(cfg: SchoolTimetableConfig, scope: Scope): TimetablePeriodSlot[] {
  if (scope === 'default') return cfg.periods;
  const ov = cfg.dayPeriodOverrides?.[scope];
  return Array.isArray(ov) && ov.length > 0 ? ov : cfg.periods;
}

function hasOverride(cfg: SchoolTimetableConfig, day: TimetableDay): boolean {
  const ov = cfg.dayPeriodOverrides?.[day];
  return Array.isArray(ov) && ov.length > 0;
}

function formatTotalHours(minutes: number): string {
  if (minutes <= 0) return '0 mnt';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} mnt`;
  if (m === 0) return `${h} jam`;
  return `${h} jam ${m} mnt`;
}

const CELL_INPUT =
  'h-8.5 px-2.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-800 hover:border-slate-300 focus:outline-none focus:border-sky-700 focus:ring-2 focus:ring-sky-700/15 disabled:bg-slate-50 disabled:text-slate-400';

const SESSION_BADGE_TONE: Record<TimetableSessionType, { dot: string; bar: string; chip: string }> = {
  lesson: {
    dot: 'bg-sky-600',
    bar: 'bg-sky-600/85 hover:bg-sky-700',
    chip: 'bg-sky-50 text-sky-900 border-sky-200/80',
  },
  break: {
    dot: 'bg-amber-400',
    bar: 'bg-amber-400/90 hover:bg-amber-500',
    chip: 'bg-amber-50 text-amber-900 border-amber-200/80',
  },
  ceremony: {
    dot: 'bg-violet-500',
    bar: 'bg-violet-500/85 hover:bg-violet-600',
    chip: 'bg-violet-50 text-violet-900 border-violet-200/80',
  },
  school_activity: {
    dot: 'bg-emerald-500',
    bar: 'bg-emerald-500/85 hover:bg-emerald-600',
    chip: 'bg-emerald-50 text-emerald-900 border-emerald-200/80',
  },
  special: {
    dot: 'bg-indigo-500',
    bar: 'bg-indigo-500/85 hover:bg-indigo-600',
    chip: 'bg-indigo-50 text-indigo-900 border-indigo-200/80',
  },
  other: {
    dot: 'bg-slate-400',
    bar: 'bg-slate-400 hover:bg-slate-500',
    chip: 'bg-slate-100 text-slate-700 border-slate-200',
  },
};

export const TimetablePeriodEditor: React.FC<TimetablePeriodEditorProps> = ({
  config,
  onChangeConfig,
  onBack,
  backLabel = 'Kembali ke Matriks Jadwal',
}) => {
  const [scope, setScope] = useState<Scope>('default');
  const [shiftMinutes, setShiftMinutes] = useState<number>(5);
  const [pendingDelete, setPendingDelete] = useState<{ periodNo: number; cellCount: number } | null>(null);
  const [confirmRevertDay, setConfirmRevertDay] = useState<TimetableDay | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [generatorOpen, setGeneratorOpen] = useState(false);
  const [copyTargetDay, setCopyTargetDay] = useState<TimetableDay | ''>('');
  const [highlightedPeriodNo, setHighlightedPeriodNo] = useState<number | null>(null);
  const rowRefs = useRef<Map<number, HTMLTableRowElement>>(new Map());

  // Generator form state
  const [genStart, setGenStart] = useState('07:00');
  const [genLessonMinutes, setGenLessonMinutes] = useState(35);
  const [genLessonCount, setGenLessonCount] = useState(8);
  const [genOpening, setGenOpening] = useState<{
    enabled: boolean;
    minutes: number;
    label: string;
    type: TimetableSessionType;
  }>({
    enabled: false,
    minutes: 30,
    label: 'UPACARA / LITERASI',
    type: 'ceremony',
  });
  const [genBreaks, setGenBreaks] = useState<GeneratePeriodsBreak[]>([
    { afterLesson: 3, minutes: 15, label: 'ISTIRAHAT 1' },
    { afterLesson: 6, minutes: 30, label: 'ISTIRAHAT 2 / SHOLAT' },
  ]);

  const effectiveScope: Scope =
    scope !== 'default' && !config.activeDays.includes(scope) ? 'default' : scope;
  const isDayScope = effectiveScope !== 'default';
  const dayHasOverride = isDayScope && hasOverride(config, effectiveScope as TimetableDay);
  const isEditable = !isDayScope || dayHasOverride;

  const periods = getScopeList(config, effectiveScope);
  const issues = useMemo(() => validatePeriodList(periods), [periods]);
  const issuesByNo = useMemo(() => {
    const m = new Map<number, typeof issues>();
    for (const i of issues) {
      const arr = m.get(i.periodNo) || [];
      arr.push(i);
      m.set(i.periodNo, arr);
    }
    return m;
  }, [issues]);
  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const gapCount = issues.filter((i) => i.kind === 'gap').length;
  const summary = useMemo(() => summarizePeriods(periods), [periods]);
  const affectedDays = getDaysForScope(config, effectiveScope);

  // Lesson ordinal (JP 1, JP 2, ...) per periodNo — breaks/activities are excluded
  const lessonOrdinal = useMemo(() => {
    const m = new Map<number, number>();
    let n = 0;
    for (const p of periods) {
      if (p.isActive !== false && resolveSessionType(p) === 'lesson') {
        n++;
        m.set(p.periodNo, n);
      }
    }
    return m;
  }, [periods]);

  // Proportional visual timeline segments
  const timelineData = useMemo(() => {
    const startMin = summary.dayStart ? timeToMinutes(summary.dayStart) : null;
    const endMin = summary.dayEnd ? timeToMinutes(summary.dayEnd) : null;
    if (startMin === null || endMin === null || endMin <= startMin) {
      return { span: 0, startMin: 0, endMin: 0, segments: [] as Array<{
        period: TimetablePeriodSlot;
        leftPct: number;
        widthPct: number;
        duration: number;
        type: TimetableSessionType;
        hasError: boolean;
        label: string;
      }> };
    }
    const span = endMin - startMin;
    const segments = periods
      .filter((p) => p.isActive !== false)
      .map((period) => {
        const s = timeToMinutes(period.startTime);
        const e = timeToMinutes(period.endTime);
        if (s === null || e === null || e <= s) return null;
        const leftPct = Math.max(0, ((s - startMin) / span) * 100);
        const widthPct = Math.max(1.2, ((e - s) / span) * 100);
        const type = resolveSessionType(period);
        const hasError = (issuesByNo.get(period.periodNo) || []).some((i) => i.severity === 'error');
        const ordinal = lessonOrdinal.get(period.periodNo);
        const typeLabel = SESSION_TYPE_OPTIONS.find((o) => o.value === type)?.label || 'Sesi';
        const label = ordinal
          ? `JP ${ordinal}`
          : (period.label || '').trim() || typeLabel;
        return { period, leftPct, widthPct, duration: e - s, type, hasError, label };
      })
      .filter((s): s is NonNullable<typeof s> => s !== null);
    return { span, startMin, endMin, segments };
  }, [periods, summary.dayStart, summary.dayEnd, issuesByNo, lessonOrdinal]);

  const commit = (
    transform: (list: TimetablePeriodSlot[]) => TimetablePeriodSlot[],
    withRenumber = false,
  ) => {
    if (!isEditable) return;
    onChangeConfig((prev) => {
      const list = transform(getScopeList(prev, effectiveScope));
      if (withRenumber) {
        const { periods: renum, mapping } = renumberPeriods(list);
        return applyPeriodsToScope(prev, effectiveScope, renum, mapping);
      }
      return applyPeriodsToScope(prev, effectiveScope, list);
    });
  };

  const updateSlot = (periodNo: number, patch: Partial<TimetablePeriodSlot>) =>
    commit((list) => list.map((p) => (p.periodNo === periodNo ? { ...p, ...patch } : p)));

  const handleDurationChange = (slot: TimetablePeriodSlot, minutes: number) => {
    const s = timeToMinutes(slot.startTime);
    if (s === null || !Number.isFinite(minutes) || minutes <= 0) return;
    updateSlot(slot.periodNo, { endTime: minutesToTime(s + Math.min(240, minutes)) });
  };

  const handleTypeChange = (slot: TimetablePeriodSlot, type: TimetableSessionType) => {
    const meta = SESSION_TYPE_OPTIONS.find((o) => o.value === type);
    const currentLabel = (slot.label || '').trim();
    const isDefaultLabel =
      !currentLabel || SESSION_TYPE_OPTIONS.some((o) => o.defaultLabel === currentLabel);
    updateSlot(slot.periodNo, {
      sessionType: type,
      isBreak: type !== 'lesson',
      label: isDefaultLabel ? meta?.defaultLabel || '' : slot.label,
    });
  };

  const requestDelete = (periodNo: number) => {
    if (periods.length <= 1) return;
    const cellCount = countCellsForPeriod(config, affectedDays, periodNo);
    if (cellCount > 0) {
      setPendingDelete({ periodNo, cellCount });
    } else {
      commit((list) => list.filter((p) => p.periodNo !== periodNo));
    }
  };

  const generatorPreview = useMemo(
    () =>
      generatePeriods({
        startTime: genStart,
        lessonMinutes: genLessonMinutes,
        lessonCount: genLessonCount,
        breaks: genBreaks,
        opening: genOpening.enabled
          ? { minutes: genOpening.minutes, label: genOpening.label, sessionType: genOpening.type }
          : null,
      }),
    [genStart, genLessonMinutes, genLessonCount, genBreaks, genOpening],
  );
  const generatorSummary = summarizePeriods(generatorPreview);

  const handleGenerate = () => {
    commit(() => generatorPreview);
    setGeneratorOpen(false);
  };

  const handleCopyToDay = () => {
    if (!copyTargetDay) return;
    const source = periods.map((p) => ({ ...p }));
    onChangeConfig((prev) => {
      const withOverride = hasOverride(prev, copyTargetDay)
        ? prev
        : enableDayOverride(prev, copyTargetDay);
      return applyPeriodsToScope(withOverride, copyTargetDay, source);
    });
    setCopyTargetDay('');
  };

  const handleFocusSlot = (periodNo: number) => {
    setHighlightedPeriodNo(periodNo);
    const el = rowRefs.current.get(periodNo);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    window.setTimeout(() => {
      setHighlightedPeriodNo((prev) => (prev === periodNo ? null : prev));
    }, 1800);
  };

  const scopeLabel = isDayScope
    ? `Hari ${getTimetableDayLabel(effectiveScope as TimetableDay)}`
    : 'Pola Umum';

  const activeScopeDaysLabel =
    affectedDays
      .filter((d) => config.activeDays.includes(d))
      .map(getTimetableDayLabel)
      .join(', ') || '—';

  return (
    <AnimatedSection className="space-y-5">
      {/* ============================================================ */}
      {/* 1. CLEAN FULL-PAGE HEADER BAR                                */}
      {/* ============================================================ */}
      <div className="bg-white border border-slate-200/80 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-700 hover:text-sky-900 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{backLabel}</span>
            </button>
          )}
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-base sm:text-lg font-semibold text-slate-900 flex items-center gap-2">
              <Clock className="w-4.5 h-4.5 text-sky-700 shrink-0" aria-hidden="true" />
              <span>Pengaturan Jam &amp; Waktu Pelajaran</span>
            </h2>
            <StatusBadge tone={isDayScope && dayHasOverride ? 'sky' : 'neutral'}>
              {scopeLabel}
            </StatusBadge>
          </div>
          <p className="text-xs text-slate-500 max-w-2xl leading-relaxed">
            Kelola rentang jam pelajaran, durasi per JP, jeda istirahat, kegiatan sekolah, dan jam khusus per hari. Perubahan otomatis tersinkron ke matriks, validasi bentrok, jadwal guru, dan cetak.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            disabled={!isEditable}
            className={BTN_SECONDARY}
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset Bawaan</span>
          </button>
          <button
            type="button"
            onClick={() => setGeneratorOpen((v) => !v)}
            disabled={!isEditable}
            aria-expanded={generatorOpen}
            className={BTN_PRIMARY}
          >
            <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{generatorOpen ? 'Tutup Generator' : 'Buat Otomatis'}</span>
          </button>
        </div>
      </div>

      {/* ============================================================ */}
      {/* 2. SCOPE TABS (POLA UMUM + PER HARI)                         */}
      {/* ============================================================ */}
      <div className="bg-white border border-slate-200/80 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Cakupan pengaturan jam"
          className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto max-w-full"
        >
          <button
            type="button"
            role="tab"
            aria-selected={effectiveScope === 'default'}
            onClick={() => setScope('default')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap cursor-pointer transition-colors ${
              effectiveScope === 'default'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Pola Umum
          </button>
          {config.activeDays.map((d) => {
            const selected = effectiveScope === d;
            const custom = hasOverride(config, d);
            return (
              <button
                key={d}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setScope(d)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap cursor-pointer transition-colors ${
                  selected
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>{getTimetableDayLabel(d)}</span>
                {custom && (
                  <span className="w-1.5 h-1.5 rounded-full bg-sky-600" title="Menggunakan jam khusus" />
                )}
              </button>
            );
          })}
        </div>

        <div className="text-xs text-slate-500">
          Berlaku untuk:{' '}
          <strong className="font-medium text-slate-800">{activeScopeDaysLabel}</strong>
        </div>
      </div>

      {/* ============================================================ */}
      {/* 3. DAY WITHOUT OVERRIDE EMPTY STATE                          */}
      {/* ============================================================ */}
      {isDayScope && !dayHasOverride ? (
        <div className="bg-white border border-slate-200/80 rounded-xl px-6 py-14 flex flex-col items-center text-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center">
            <CalendarCog className="w-6 h-6 text-slate-400" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-slate-900">
              {scopeLabel} saat ini mengikuti Pola Umum
            </h3>
            <p className="text-xs text-slate-500 max-w-md leading-relaxed">
              Aktifkan jam khusus jika {scopeLabel.toLowerCase()} memiliki susunan berbeda — misalnya upacara di hari Senin, jam pulang lebih awal di hari Jumat, atau kegiatan ekstrakurikuler di hari Sabtu.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              onChangeConfig((prev) => enableDayOverride(prev, effectiveScope as TimetableDay))
            }
            className={BTN_PRIMARY}
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Buat Jam Khusus {scopeLabel}</span>
          </button>
        </div>
      ) : (
        <>
          {/* ============================================================ */}
          {/* 4. INLINE COLLAPSIBLE GENERATOR CARD (NO NESTED MODAL)       */}
          {/* ============================================================ */}
          <AnimatePresence initial={false}>
            {generatorOpen && (
              <motion.div
                key="inline-period-generator"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18, ease: EASE_SMOOTH }}
                className="bg-white border border-sky-200 rounded-xl p-5 space-y-4 shadow-xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                      <Wand2 className="w-4 h-4 text-sky-700" aria-hidden="true" />
                      <span>Generator Otomatis — {scopeLabel}</span>
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Susun seluruh slot waktu secara berurutan. Isi matriks dengan nomor slot yang sama tetap aman.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setGeneratorOpen(false)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                    aria-label="Tutup generator otomatis"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
                  {/* Left Parameters */}
                  <div className="lg:col-span-5 space-y-3">
                    <div className="grid grid-cols-3 gap-2.5">
                      <label className="space-y-1">
                        <span className="font-medium text-slate-700">Jam Masuk</span>
                        <input
                          type="time"
                          value={genStart}
                          onChange={(e) => setGenStart(e.target.value)}
                          className={`${INPUT_CLS} font-mono`}
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-medium text-slate-700">Menit / JP</span>
                        <input
                          type="number"
                          min={5}
                          max={180}
                          value={genLessonMinutes}
                          onChange={(e) => setGenLessonMinutes(Number(e.target.value) || 35)}
                          className={`${INPUT_CLS} font-mono`}
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-medium text-slate-700">Jumlah JP</span>
                        <input
                          type="number"
                          min={1}
                          max={20}
                          value={genLessonCount}
                          onChange={(e) => setGenLessonCount(Number(e.target.value) || 1)}
                          className={`${INPUT_CLS} font-mono`}
                        />
                      </label>
                    </div>

                    <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3 space-y-2.5">
                      <label className="flex items-center gap-2 font-medium text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={genOpening.enabled}
                          onChange={(e) =>
                            setGenOpening((g) => ({ ...g, enabled: e.target.checked }))
                          }
                          className="w-4 h-4 rounded border-slate-300 text-sky-700 focus:ring-sky-700"
                        />
                        <span>Sesi pembuka sebelum JP 1</span>
                      </label>
                      {genOpening.enabled && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            value={genOpening.label}
                            onChange={(e) =>
                              setGenOpening((g) => ({ ...g, label: e.target.value }))
                            }
                            placeholder="Nama sesi"
                            aria-label="Nama sesi pembuka"
                            className={`${CELL_INPUT} sm:col-span-1`}
                          />
                          <select
                            value={genOpening.type}
                            onChange={(e) =>
                              setGenOpening((g) => ({
                                ...g,
                                type: e.target.value as TimetableSessionType,
                              }))
                            }
                            aria-label="Jenis sesi pembuka"
                            className={CELL_INPUT}
                          >
                            {SESSION_TYPE_OPTIONS.filter((o) => o.value !== 'lesson').map((o) => (
                              <option key={o.value} value={o.value}>
                                {o.label}
                              </option>
                            ))}
                          </select>
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min={5}
                              max={120}
                              value={genOpening.minutes}
                              onChange={(e) =>
                                setGenOpening((g) => ({
                                  ...g,
                                  minutes: Number(e.target.value) || 15,
                                }))
                              }
                              aria-label="Durasi sesi pembuka (menit)"
                              className={`${CELL_INPUT} font-mono w-full`}
                            />
                            <span className="text-[11px] text-slate-500">mnt</span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right Breaks & Preview */}
                  <div className="lg:col-span-7 space-y-3">
                    <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-slate-800">Daftar Istirahat</span>
                        <button
                          type="button"
                          onClick={() =>
                            setGenBreaks((b) => [
                              ...b,
                              {
                                afterLesson: Math.min(Math.max(1, genLessonCount - 1), 4),
                                minutes: 15,
                                label: `ISTIRAHAT ${b.length + 1}`,
                              },
                            ])
                          }
                          className="text-sky-700 font-medium hover:text-sky-900 hover:underline cursor-pointer"
                        >
                          + Tambah Istirahat
                        </button>
                      </div>
                      {genBreaks.length === 0 ? (
                        <p className="text-slate-400">Tanpa istirahat.</p>
                      ) : (
                        <div className="space-y-1.5">
                          {genBreaks.map((b, i) => (
                            <div
                              key={i}
                              className="grid grid-cols-[auto_auto_1fr_auto] gap-2 items-center"
                            >
                              <label className="flex items-center gap-1">
                                <span className="text-slate-500 whitespace-nowrap">Stlh JP</span>
                                <input
                                  type="number"
                                  min={1}
                                  max={Math.max(1, genLessonCount - 1)}
                                  value={b.afterLesson}
                                  onChange={(e) =>
                                    setGenBreaks((arr) =>
                                      arr.map((x, k) =>
                                        k === i
                                          ? { ...x, afterLesson: Number(e.target.value) || 1 }
                                          : x,
                                      ),
                                    )
                                  }
                                  className={`${CELL_INPUT} font-mono w-14 text-center`}
                                />
                              </label>
                              <label className="flex items-center gap-1">
                                <input
                                  type="number"
                                  min={5}
                                  max={120}
                                  value={b.minutes}
                                  onChange={(e) =>
                                    setGenBreaks((arr) =>
                                      arr.map((x, k) =>
                                        k === i
                                          ? { ...x, minutes: Number(e.target.value) || 5 }
                                          : x,
                                      ),
                                    )
                                  }
                                  className={`${CELL_INPUT} font-mono w-14 text-center`}
                                />
                                <span className="text-slate-500">mnt</span>
                              </label>
                              <input
                                type="text"
                                value={b.label}
                                onChange={(e) =>
                                  setGenBreaks((arr) =>
                                    arr.map((x, k) =>
                                      k === i ? { ...x, label: e.target.value } : x,
                                    ),
                                  )
                                }
                                aria-label="Nama istirahat"
                                className={CELL_INPUT}
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setGenBreaks((arr) => arr.filter((_, k) => k !== i))
                                }
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                                aria-label="Hapus istirahat"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Preview Pills */}
                    <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-slate-700">
                          Pratinjau: {generatorSummary.dayStart}–{generatorSummary.dayEnd}
                        </span>
                        <span className="font-mono text-slate-500">
                          {generatorSummary.lessonCount} JP · {generatorSummary.breakCount} istirahat · {generatorPreview.length} slot
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {generatorPreview.map((p) => (
                          <span
                            key={p.periodNo}
                            className={`px-2 py-0.5 rounded-md font-mono text-[10px] border ${
                              p.isBreak
                                ? 'bg-amber-50 border-amber-200 text-amber-900 font-medium'
                                : 'bg-white border-slate-200 text-slate-700'
                            }`}
                          >
                            {p.startTime}–{p.endTime}
                            {p.isBreak ? ` · ${p.label}` : ''}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setGeneratorOpen(false)}
                    className={BTN_SECONDARY}
                  >
                    Batal
                  </button>
                  <button type="button" onClick={handleGenerate} className={BTN_PRIMARY}>
                    <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Terapkan ke {scopeLabel}</span>
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* ============================================================ */}
          {/* 5. BALANCED 4-CARD SUMMARY STRIP                             */}
          {/* ============================================================ */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white border border-slate-200/80 rounded-xl p-4 space-y-1">
              <div className="text-[11px] font-medium text-slate-500">Rentang Operasional</div>
              <div className="font-mono text-lg font-semibold text-slate-900 tabular-nums">
                {summary.dayStart ? `${summary.dayStart}–${summary.dayEnd}` : '—'}
              </div>
              <div className="text-[11px] text-slate-500">
                Total durasi {formatTotalHours(summary.totalSpanMinutes)}
              </div>
            </div>

            <div className="bg-white border border-slate-200/80 rounded-xl p-4 space-y-1">
              <div className="text-[11px] font-medium text-slate-500">Jam Pelajaran Efektif</div>
              <div className="font-mono text-lg font-semibold text-sky-900 tabular-nums">
                {summary.lessonCount} JP
              </div>
              <div className="text-[11px] text-slate-500">
                {summary.lessonMinutes} mnt ({formatTotalHours(summary.lessonMinutes)})
              </div>
            </div>

            <div className="bg-white border border-slate-200/80 rounded-xl p-4 space-y-1">
              <div className="text-[11px] font-medium text-slate-500">Istirahat &amp; Kegiatan</div>
              <div className="font-mono text-lg font-semibold text-amber-800 tabular-nums">
                {summary.breakCount}× · {summary.breakMinutes} mnt
              </div>
              <div className="text-[11px] text-slate-500">
                {summary.otherCount > 0
                  ? `+ ${summary.otherCount} slot kegiatan lainnya`
                  : `${summary.activeSlots}/${summary.totalSlots} slot aktif`}
              </div>
            </div>

            <div className="bg-white border border-slate-200/80 rounded-xl p-4 space-y-1">
              <div className="text-[11px] font-medium text-slate-500">Status Susunan Waktu</div>
              <div
                className={`text-lg font-semibold flex items-center gap-1.5 ${
                  errorCount > 0 ? 'text-rose-700' : 'text-emerald-700'
                }`}
              >
                {errorCount > 0 ? (
                  <>
                    <AlertTriangle className="w-4.5 h-4.5 shrink-0" aria-hidden="true" />
                    <span>{errorCount} Masalah</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4.5 h-4.5 shrink-0" aria-hidden="true" />
                    <span>Valid</span>
                  </>
                )}
              </div>
              <div className="text-[11px] text-slate-500">
                {errorCount > 0
                  ? 'Periksa baris bertanda merah'
                  : gapCount > 0
                    ? `${gapCount} jeda kosong terdeteksi`
                    : 'Semua slot berurutan rapi'}
              </div>
            </div>
          </div>

          {/* ============================================================ */}
          {/* 6. VISUAL PROPORTIONAL DAY TIMELINE BAR                      */}
          {/* ============================================================ */}
          {timelineData.segments.length > 0 && (
            <div className="bg-white border border-slate-200/80 rounded-xl p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-800">
                  Visualisasi Lini Masa — {scopeLabel}
                </span>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-sky-600/85" />
                    Pelajaran
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-amber-400/90" />
                    Istirahat
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-violet-500/85" />
                    Upacara/Kegiatan
                  </span>
                  {errorCount > 0 && (
                    <span className="inline-flex items-center gap-1.5 text-rose-700 font-medium">
                      <span className="w-2.5 h-2.5 rounded-xs bg-rose-500" />
                      Bentrok
                    </span>
                  )}
                </div>
              </div>

              <div className="relative h-9 w-full rounded-lg bg-slate-100 overflow-hidden border border-slate-200/80">
                {timelineData.segments.map((seg) => {
                  const styleCls = seg.hasError
                    ? 'bg-rose-500 hover:bg-rose-600'
                    : SESSION_BADGE_TONE[seg.type].bar;
                  return (
                    <button
                      key={seg.period.periodNo}
                      type="button"
                      onClick={() => handleFocusSlot(seg.period.periodNo)}
                      title={`${seg.label} · ${seg.period.startTime}–${seg.period.endTime} · ${seg.duration} mnt`}
                      style={{
                        left: `${seg.leftPct}%`,
                        width: `${seg.widthPct}%`,
                      }}
                      className={`absolute top-0 bottom-0 border-r border-white/80 text-white text-[10px] font-mono font-semibold flex items-center justify-center overflow-hidden px-0.5 transition-colors cursor-pointer ${styleCls}`}
                    >
                      {seg.widthPct >= 6 ? (
                        <span className="truncate">{seg.type === 'lesson' ? seg.label.replace('JP ', '') : '●'}</span>
                      ) : null}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 tabular-nums">
                <span>{summary.dayStart}</span>
                <span>Klik segmen untuk melompat ke baris slot</span>
                <span>{summary.dayEnd}</span>
              </div>
            </div>
          )}

          {/* ============================================================ */}
          {/* 7. SLOT EDITOR TABLE & UTILITY TOOLBAR                       */}
          {/* ============================================================ */}
          <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
            {/* Utility Toolbar */}
            <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/40 flex flex-wrap items-center justify-between gap-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white pl-2.5 pr-1 h-8.5">
                  <span className="text-slate-500">Geser</span>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={shiftMinutes}
                    onChange={(e) =>
                      setShiftMinutes(Math.max(1, Math.min(120, Number(e.target.value) || 1)))
                    }
                    aria-label="Menit pergeseran"
                    className="w-12 h-6 px-1 text-center font-mono text-xs border border-slate-200 rounded focus:outline-none focus:border-sky-700"
                  />
                  <span className="text-slate-500">mnt</span>
                  <button
                    type="button"
                    onClick={() => commit((list) => shiftPeriods(list, -shiftMinutes))}
                    className="w-6 h-6 rounded hover:bg-slate-100 font-semibold text-slate-700 cursor-pointer"
                    title="Majukan semua jam"
                  >
                    −
                  </button>
                  <button
                    type="button"
                    onClick={() => commit((list) => shiftPeriods(list, shiftMinutes))}
                    className="w-6 h-6 rounded hover:bg-slate-100 font-semibold text-slate-700 cursor-pointer"
                    title="Mundurkan semua jam"
                  >
                    +
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => commit(chainPeriodsSequentially)}
                  className={`${BTN_SECONDARY} !h-8.5 !text-xs`}
                  title="Jam mulai setiap slot otomatis menyambung jam selesai sebelumnya"
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Rapikan Berurutan</span>
                </button>

                <button
                  type="button"
                  onClick={() => commit((list) => sortPeriodsByTime(list), true)}
                  className={`${BTN_SECONDARY} !h-8.5 !text-xs`}
                  title="Urutkan berdasarkan jam mulai dan nomori ulang dengan pemetaan aman"
                >
                  <ListOrdered className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Urutkan &amp; Nomori Ulang</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={copyTargetDay}
                  onChange={(e) =>
                    setCopyTargetDay(e.target.value ? (Number(e.target.value) as TimetableDay) : '')
                  }
                  aria-label="Salin pola ke hari"
                  className={`${SELECT_CLS} !h-8.5 !text-xs !w-auto min-w-[164px]`}
                >
                  <option value="">Salin pola ke hari…</option>
                  {config.activeDays
                    .filter((d) => d !== effectiveScope)
                    .map((d) => (
                      <option key={d} value={d}>
                        {getTimetableDayLabel(d)}
                      </option>
                    ))}
                </select>
                <button
                  type="button"
                  onClick={handleCopyToDay}
                  disabled={!copyTargetDay}
                  className={`${BTN_SECONDARY} !h-8.5 !text-xs`}
                >
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Salin</span>
                </button>
                {isDayScope && dayHasOverride && (
                  <button
                    type="button"
                    onClick={() => setConfirmRevertDay(effectiveScope as TimetableDay)}
                    className="h-8.5 px-2.5 text-xs font-medium text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                  >
                    Pakai Pola Umum
                  </button>
                )}
              </div>
            </div>

            {/* Clean Spacious Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse min-w-[900px]">
                <thead className="bg-slate-50/70 border-b border-slate-200/80 text-[11px] font-semibold text-slate-500">
                  <tr>
                    <th className="py-2.5 px-2.5 w-16 text-center">Urut</th>
                    <th className="py-2.5 px-3 w-32 text-left">Sesi / Jam Ke</th>
                    <th className="py-2.5 px-3 w-64 text-left">Rentang Waktu</th>
                    <th className="py-2.5 px-2.5 w-24 text-left">Durasi</th>
                    <th className="py-2.5 px-2.5 w-44 text-left">Jenis Sesi</th>
                    <th className="py-2.5 px-3 text-left">Keterangan</th>
                    <th className="py-2.5 px-2.5 w-16 text-center">Aktif</th>
                    <th className="py-2.5 px-3 w-22 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {periods.map((p, idx) => {
                    const type = resolveSessionType(p);
                    const dur = getSlotDurationMinutes(p);
                    const rowIssues = issuesByNo.get(p.periodNo) || [];
                    const hasError = rowIssues.some((i) => i.severity === 'error');
                    const ordinal = lessonOrdinal.get(p.periodNo);
                    const inactive = p.isActive === false;
                    const tone = SESSION_BADGE_TONE[type];
                    const typeLabel =
                      SESSION_TYPE_OPTIONS.find((o) => o.value === type)?.label || 'Sesi';
                    const isHighlighted = highlightedPeriodNo === p.periodNo;

                    return (
                      <React.Fragment key={p.periodNo}>
                        <tr
                          ref={(el) => {
                            if (el) rowRefs.current.set(p.periodNo, el);
                            else rowRefs.current.delete(p.periodNo);
                          }}
                          className={`transition-colors ${
                            isHighlighted
                              ? 'bg-sky-50 ring-1 ring-inset ring-sky-300'
                              : hasError
                                ? 'bg-rose-50/40'
                                : type === 'lesson'
                                  ? 'hover:bg-slate-50/60'
                                  : 'bg-slate-50/35 hover:bg-slate-50/80'
                          } ${inactive ? 'opacity-50' : ''}`}
                        >
                          {/* Reorder */}
                          <td className="py-2.5 px-2">
                            <div className="flex items-center justify-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => commit((list) => movePeriod(list, p.periodNo, -1))}
                                disabled={idx === 0}
                                title="Naikkan urutan"
                                aria-label={`Naikkan slot ${p.periodNo}`}
                                className="p-1 rounded-md text-slate-400 hover:text-slate-800 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => commit((list) => movePeriod(list, p.periodNo, 1))}
                                disabled={idx === periods.length - 1}
                                title="Turunkan urutan"
                                aria-label={`Turunkan slot ${p.periodNo}`}
                                className="p-1 rounded-md text-slate-400 hover:text-slate-800 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>

                          {/* Session / JP Badge */}
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-2">
                              <span
                                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] font-semibold whitespace-nowrap ${tone.chip}`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full ${tone.dot}`} />
                                {ordinal ? `JP ${ordinal}` : typeLabel}
                              </span>
                            </div>
                            <div className="font-mono text-[10px] text-slate-400 mt-0.5">
                              Slot #{p.periodNo}
                            </div>
                          </td>

                          {/* Grouped Start – End Time */}
                          <td className="py-2.5 px-3">
                            <div className="inline-flex items-center gap-1.5">
                              <input
                                type="time"
                                value={p.startTime}
                                onChange={(e) =>
                                  updateSlot(p.periodNo, { startTime: e.target.value })
                                }
                                aria-label={`Jam mulai slot ${p.periodNo}`}
                                className={`${CELL_INPUT} font-mono w-[108px]`}
                              />
                              <span className="text-slate-300 font-medium">–</span>
                              <input
                                type="time"
                                value={p.endTime}
                                onChange={(e) =>
                                  updateSlot(p.periodNo, { endTime: e.target.value })
                                }
                                aria-label={`Jam selesai slot ${p.periodNo}`}
                                className={`${CELL_INPUT} font-mono w-[108px]`}
                              />
                            </div>
                          </td>

                          {/* Duration */}
                          <td className="py-2.5 px-2.5">
                            <div className="inline-flex items-center gap-1">
                              <input
                                type="number"
                                min={5}
                                max={240}
                                step={5}
                                value={dur !== null && dur > 0 ? dur : ''}
                                onChange={(e) =>
                                  handleDurationChange(p, Number(e.target.value))
                                }
                                aria-label={`Durasi slot ${p.periodNo} (menit)`}
                                className={`${CELL_INPUT} font-mono w-14 text-right`}
                              />
                              <span className="text-[11px] text-slate-400">mnt</span>
                            </div>
                          </td>

                          {/* Session Type (uses unified global dropdown!) */}
                          <td className="py-2.5 px-2.5">
                            <select
                              value={type}
                              onChange={(e) =>
                                handleTypeChange(p, e.target.value as TimetableSessionType)
                              }
                              aria-label={`Jenis sesi slot ${p.periodNo}`}
                              className={`${CELL_INPUT} w-full`}
                            >
                              {SESSION_TYPE_OPTIONS.map((o) => (
                                <option key={o.value} value={o.value}>
                                  {o.label}
                                </option>
                              ))}
                            </select>
                          </td>

                          {/* Label / Note */}
                          <td className="py-2.5 px-3">
                            <input
                              type="text"
                              value={p.label || ''}
                              onChange={(e) =>
                                updateSlot(p.periodNo, { label: e.target.value })
                              }
                              placeholder={type === 'lesson' ? 'Keterangan opsional…' : 'Contoh: ISTIRAHAT 1'}
                              aria-label={`Keterangan slot ${p.periodNo}`}
                              className={`${CELL_INPUT} w-full min-w-[160px]`}
                            />
                          </td>

                          {/* Active Switch */}
                          <td className="py-2.5 px-2.5 text-center">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={!inactive}
                              aria-label={`Slot ${p.periodNo} aktif`}
                              title={inactive ? 'Aktifkan slot ini' : 'Nonaktifkan slot sementara'}
                              onClick={() => updateSlot(p.periodNo, { isActive: inactive })}
                              className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer ${
                                !inactive ? 'bg-sky-700' : 'bg-slate-200'
                              }`}
                            >
                              <span
                                className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                                  !inactive ? 'translate-x-4' : 'translate-x-0'
                                }`}
                              />
                            </button>
                          </td>

                          {/* Actions */}
                          <td className="py-2.5 px-3">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  commit((list) =>
                                    insertPeriodAfter(
                                      list,
                                      p.periodNo,
                                      'lesson',
                                      dur && dur > 0 ? dur : 35,
                                    ),
                                  )
                                }
                                title="Sisipkan slot baru di bawah"
                                aria-label={`Sisipkan slot setelah ${p.periodNo}`}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-sky-700 hover:bg-sky-50 cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => requestDelete(p.periodNo)}
                                disabled={periods.length <= 1}
                                title="Hapus slot"
                                aria-label={`Hapus slot ${p.periodNo}`}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50 disabled:opacity-30 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>

                        {rowIssues.length > 0 && (
                          <tr className={hasError ? 'bg-rose-50/40' : 'bg-white'}>
                            <td />
                            <td colSpan={7} className="pb-2 px-3">
                              <div className="flex flex-wrap items-center gap-3">
                                {rowIssues.map((i, k) => (
                                  <span
                                    key={k}
                                    className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                                      i.severity === 'error' ? 'text-rose-700' : 'text-slate-500'
                                    }`}
                                  >
                                    {i.severity === 'error' ? (
                                      <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                                    ) : (
                                      <Info className="w-3 h-3" aria-hidden="true" />
                                    )}
                                    {i.message}
                                  </span>
                                ))}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Quick-Add Footer Bar */}
            <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/40 flex flex-wrap items-center justify-between gap-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                {SESSION_TYPE_OPTIONS.slice(0, 4).map((o) => (
                  <button
                    key={o.value}
                    type="button"
                    onClick={() =>
                      commit((list) =>
                        insertPeriodAfter(list, null, o.value, o.value === 'lesson' ? 35 : 15),
                      )
                    }
                    className={`${BTN_SECONDARY} !h-8 !text-xs`}
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{o.label}</span>
                  </button>
                ))}
              </div>
              <div className="text-slate-500 flex items-center gap-2">
                <span>
                  {summary.totalSlots} slot · {scopeLabel}
                </span>
                {errorCount > 0 && (
                  <StatusBadge tone="rose">{errorCount} perlu diperbaiki</StatusBadge>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Safe Confirmation Modals (Destructive actions only) */}
      <ConfirmModal
        isOpen={pendingDelete !== null}
        title="Hapus Slot Jam?"
        description={
          pendingDelete
            ? `Slot #${pendingDelete.periodNo} sudah dipakai ${pendingDelete.cellCount} sel jadwal pada matriks. Sel tersebut ikut dihapus dari draf.`
            : ''
        }
        variant="danger"
        confirmLabel="Ya, Hapus Slot"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) {
            const no = pendingDelete.periodNo;
            commit((list) => list.filter((p) => p.periodNo !== no));
          }
          setPendingDelete(null);
        }}
      />

      <ConfirmModal
        isOpen={confirmRevertDay !== null}
        title="Kembali ke Pola Umum?"
        description="Jam khusus hari ini dihapus dan hari ini akan memakai Pola Umum. Sel jadwal pada slot yang tidak ada di Pola Umum ikut dihapus."
        variant="danger"
        confirmLabel="Ya, Pakai Pola Umum"
        onCancel={() => setConfirmRevertDay(null)}
        onConfirm={() => {
          if (confirmRevertDay) {
            const d = confirmRevertDay;
            onChangeConfig((prev) => disableDayOverride(prev, d));
          }
          setConfirmRevertDay(null);
        }}
      />

      <ConfirmModal
        isOpen={confirmReset}
        title={`Reset Jam ${scopeLabel} ke Bawaan?`}
        description="Slot jam dikembalikan ke 14 slot bawaan aplikasi. Sel jadwal pada slot yang tidak ada di bawaan ikut dihapus."
        variant="danger"
        confirmLabel="Ya, Reset"
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          commit(() => DEFAULT_TIMETABLE_PERIODS.map((p) => ({ ...p })));
          setConfirmReset(false);
        }}
      />
    </AnimatedSection>
  );
};
