import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CalendarCog,
  Clock,
  Copy,
  Info,
  ListOrdered,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import type {
  SchoolTimetableConfig,
  TimetableDay,
  TimetablePeriodSlot,
  TimetableSessionType,
} from '../../types/rapor';
import {
  BTN_PRIMARY,
  BTN_SECONDARY,
  ConfirmModal,
  INPUT_CLS,
  Modal,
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

const CELL_INPUT =
  'h-8 px-2 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-sky-700 focus:ring-2 focus:ring-sky-700/20 disabled:bg-slate-50 disabled:text-slate-400';

export const TimetablePeriodEditor: React.FC<TimetablePeriodEditorProps> = ({
  config,
  onChangeConfig,
}) => {
  const [scope, setScope] = useState<Scope>('default');
  const [shiftMinutes, setShiftMinutes] = useState<number>(5);
  const [pendingDelete, setPendingDelete] = useState<{ periodNo: number; cellCount: number } | null>(null);
  const [confirmRevertDay, setConfirmRevertDay] = useState<TimetableDay | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [generatorOpen, setGeneratorOpen] = useState(false);
  const [copyTargetDay, setCopyTargetDay] = useState<TimetableDay | ''>('');

  // Generator form state
  const [genStart, setGenStart] = useState('07:00');
  const [genLessonMinutes, setGenLessonMinutes] = useState(35);
  const [genLessonCount, setGenLessonCount] = useState(8);
  const [genOpening, setGenOpening] = useState<{ enabled: boolean; minutes: number; label: string; type: TimetableSessionType }>({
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
  const summary = useMemo(() => summarizePeriods(periods), [periods]);
  const affectedDays = getDaysForScope(config, effectiveScope);

  // Lesson ordinal (Jam ke-1, 2, ...) per periodNo — breaks/activities are not counted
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

  const handleGenerate = () => {
    const generated = generatePeriods({
      startTime: genStart,
      lessonMinutes: genLessonMinutes,
      lessonCount: genLessonCount,
      breaks: genBreaks,
      opening: genOpening.enabled
        ? { minutes: genOpening.minutes, label: genOpening.label, sessionType: genOpening.type }
        : null,
    });
    // Generated list uses sequential periodNo 1..N; keep existing cells aligned by periodNo
    commit(() => generated);
    setGeneratorOpen(false);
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

  const handleCopyToDay = () => {
    if (!copyTargetDay) return;
    const source = periods.map((p) => ({ ...p }));
    onChangeConfig((prev) => {
      const withOverride = hasOverride(prev, copyTargetDay) ? prev : enableDayOverride(prev, copyTargetDay);
      return applyPeriodsToScope(withOverride, copyTargetDay, source);
    });
    setCopyTargetDay('');
  };

  const scopeLabel = isDayScope
    ? `Hari ${getTimetableDayLabel(effectiveScope as TimetableDay)}`
    : 'Pola Umum';

  return (
    <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-slate-100 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-sky-700" aria-hidden="true" />
            Pengaturan Jam / Waktu Pelajaran
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Atur slot jam, durasi, jenis sesi, dan jam khusus per hari. Perubahan langsung dipakai matriks, validasi bentrok, dan cetak jadwal.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setGeneratorOpen(true)}
            disabled={!isEditable}
            className={BTN_PRIMARY}
          >
            <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Buat Otomatis</span>
          </button>
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            disabled={!isEditable}
            className={BTN_SECONDARY}
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset Bawaan</span>
          </button>
        </div>
      </div>

      {/* Scope Tabs: Pola Umum + Per Day */}
      <div className="px-4 py-2.5 border-b border-slate-100 bg-slate-50/40 flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Cakupan pengaturan jam"
          className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-lg overflow-x-auto max-w-full"
        >
          <button
            type="button"
            role="tab"
            aria-selected={effectiveScope === 'default'}
            onClick={() => setScope('default')}
            className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer transition-colors ${
              effectiveScope === 'default' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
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
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer transition-colors ${
                  selected ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {getTimetableDayLabel(d)}
                {custom && (
                  <span className="px-1 py-px text-[9px] font-semibold rounded bg-sky-100 text-sky-800">
                    Khusus
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <div className="text-[11px] text-slate-500">
          Berlaku untuk:{' '}
          <strong className="text-slate-700">
            {affectedDays.filter((d) => config.activeDays.includes(d)).map(getTimetableDayLabel).join(', ') || '—'}
          </strong>
        </div>
      </div>

      {/* Day scope without override → follows default */}
      {isDayScope && !dayHasOverride ? (
        <div className="px-4 py-8 flex flex-col items-center text-center gap-3">
          <CalendarCog className="w-8 h-8 text-slate-300" aria-hidden="true" />
          <div>
            <div className="text-sm font-semibold text-slate-900">
              {scopeLabel} mengikuti Pola Umum
            </div>
            <p className="text-xs text-slate-500 mt-1 max-w-md">
              Buat jam khusus bila hari ini berbeda, misalnya Senin dengan upacara, Jumat lebih pendek, atau Sabtu kegiatan ekstrakurikuler.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onChangeConfig((prev) => enableDayOverride(prev, effectiveScope as TimetableDay))}
            className={BTN_PRIMARY}
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Buat Jam Khusus {scopeLabel}</span>
          </button>
        </div>
      ) : (
        <>
          {/* Summary */}
          <div className="px-4 py-3 border-b border-slate-100 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2 text-xs">
            {[
              { label: 'Mulai – Selesai', value: summary.dayStart ? `${summary.dayStart}–${summary.dayEnd}` : '—' },
              { label: 'Jam Pelajaran', value: `${summary.lessonCount} JP` },
              { label: 'Total Menit Belajar', value: `${summary.lessonMinutes} mnt` },
              { label: 'Istirahat', value: `${summary.breakCount}× · ${summary.breakMinutes} mnt` },
              { label: 'Kegiatan Lain', value: `${summary.otherCount} slot` },
              {
                label: 'Status',
                value: errorCount > 0 ? `${errorCount} masalah` : 'Valid',
                tone: errorCount > 0 ? 'text-rose-700' : 'text-emerald-700',
              },
            ].map((s) => (
              <div key={s.label} className="rounded-lg border border-slate-200/80 bg-slate-50/50 px-2.5 py-2">
                <div className="text-[10px] text-slate-500">{s.label}</div>
                <div className={`font-mono font-semibold tabular-nums mt-0.5 ${s.tone || 'text-slate-900'}`}>
                  {s.value}
                </div>
              </div>
            ))}
          </div>

          {/* Tools */}
          <div className="px-4 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white pl-2 pr-1 h-8">
                <span className="text-slate-500">Geser</span>
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={shiftMinutes}
                  onChange={(e) => setShiftMinutes(Math.max(1, Math.min(120, Number(e.target.value) || 1)))}
                  aria-label="Menit pergeseran"
                  className="w-12 h-6 px-1 text-center font-mono text-xs border border-slate-200 rounded focus:outline-none focus:border-sky-700"
                />
                <span className="text-slate-500">mnt</span>
                <button
                  type="button"
                  onClick={() => commit((list) => shiftPeriods(list, -shiftMinutes))}
                  className="px-1.5 h-6 rounded hover:bg-slate-100 font-medium text-slate-700 cursor-pointer"
                  title="Majukan semua jam"
                >
                  −
                </button>
                <button
                  type="button"
                  onClick={() => commit((list) => shiftPeriods(list, shiftMinutes))}
                  className="px-1.5 h-6 rounded hover:bg-slate-100 font-medium text-slate-700 cursor-pointer"
                  title="Mundurkan semua jam"
                >
                  +
                </button>
              </div>
              <button
                type="button"
                onClick={() => commit(chainPeriodsSequentially)}
                className={`${BTN_SECONDARY} !h-8 !text-xs`}
                title="Jam mulai setiap slot = jam selesai slot sebelumnya (durasi tetap)"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Rapikan Berurutan</span>
              </button>
              <button
                type="button"
                onClick={() => commit((list) => sortPeriodsByTime(list), true)}
                className={`${BTN_SECONDARY} !h-8 !text-xs`}
                title="Urutkan berdasarkan jam mulai dan nomori ulang. Isi matriks ikut dipindahkan dengan aman."
              >
                <ListOrdered className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Urutkan & Nomori Ulang</span>
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <select
                value={copyTargetDay}
                onChange={(e) => setCopyTargetDay(e.target.value ? (Number(e.target.value) as TimetableDay) : '')}
                aria-label="Salin pola ke hari"
                className={`${SELECT_CLS} !h-8 !text-xs !w-auto min-w-[150px]`}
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
                className={`${BTN_SECONDARY} !h-8 !text-xs`}
              >
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Salin</span>
              </button>
              {isDayScope && dayHasOverride && (
                <button
                  type="button"
                  onClick={() => setConfirmRevertDay(effectiveScope as TimetableDay)}
                  className="h-8 px-2.5 text-xs font-medium text-rose-700 hover:bg-rose-50 rounded-lg cursor-pointer"
                >
                  Kembali ke Pola Umum
                </button>
              )}
            </div>
          </div>

          {/* Period Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse min-w-[860px]">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                <tr>
                  <th className="py-2 px-2 w-14 text-center">Urut</th>
                  <th className="py-2 px-2 w-20 text-left">Jam Ke</th>
                  <th className="py-2 px-2 text-left">Mulai</th>
                  <th className="py-2 px-2 text-left">Selesai</th>
                  <th className="py-2 px-2 text-left w-24">Durasi</th>
                  <th className="py-2 px-2 text-left">Jenis Sesi</th>
                  <th className="py-2 px-2 text-left">Keterangan</th>
                  <th className="py-2 px-2 text-center w-14">Aktif</th>
                  <th className="py-2 px-2 text-right w-20">Aksi</th>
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
                  return (
                    <React.Fragment key={p.periodNo}>
                      <tr
                        className={`${
                          hasError
                            ? 'bg-rose-50/40'
                            : type === 'lesson'
                              ? 'hover:bg-slate-50/60'
                              : 'bg-amber-50/30'
                        } ${inactive ? 'opacity-50' : ''}`}
                      >
                        <td className="py-1.5 px-2">
                          <div className="flex items-center justify-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => commit((list) => movePeriod(list, p.periodNo, -1))}
                              disabled={idx === 0}
                              aria-label={`Naikkan slot ${p.periodNo}`}
                              className="p-1 rounded text-slate-400 hover:text-slate-800 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => commit((list) => movePeriod(list, p.periodNo, 1))}
                              disabled={idx === periods.length - 1}
                              aria-label={`Turunkan slot ${p.periodNo}`}
                              className="p-1 rounded text-slate-400 hover:text-slate-800 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                          </div>
                        </td>
                        <td className="py-1.5 px-2">
                          <div className="font-mono font-semibold text-slate-800">
                            {ordinal ? `JP ${ordinal}` : '—'}
                          </div>
                          <div className="font-mono text-[10px] text-slate-400">Slot #{p.periodNo}</div>
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="time"
                            value={p.startTime}
                            onChange={(e) => updateSlot(p.periodNo, { startTime: e.target.value })}
                            aria-label={`Jam mulai slot ${p.periodNo}`}
                            className={`${CELL_INPUT} font-mono w-[104px]`}
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="time"
                            value={p.endTime}
                            onChange={(e) => updateSlot(p.periodNo, { endTime: e.target.value })}
                            aria-label={`Jam selesai slot ${p.periodNo}`}
                            className={`${CELL_INPUT} font-mono w-[104px]`}
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min={5}
                              max={240}
                              step={5}
                              value={dur !== null && dur > 0 ? dur : ''}
                              onChange={(e) => handleDurationChange(p, Number(e.target.value))}
                              aria-label={`Durasi slot ${p.periodNo} (menit)`}
                              className={`${CELL_INPUT} font-mono w-14 text-right`}
                            />
                            <span className="text-[10px] text-slate-400">mnt</span>
                          </div>
                        </td>
                        <td className="py-1.5 px-2">
                          <select
                            value={type}
                            onChange={(e) => handleTypeChange(p, e.target.value as TimetableSessionType)}
                            aria-label={`Jenis sesi slot ${p.periodNo}`}
                            className={`${CELL_INPUT} w-[140px]`}
                          >
                            {SESSION_TYPE_OPTIONS.map((o) => (
                              <option key={o.value} value={o.value}>
                                {o.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="text"
                            value={p.label || ''}
                            onChange={(e) => updateSlot(p.periodNo, { label: e.target.value })}
                            placeholder={type === 'lesson' ? 'Opsional' : 'Contoh: ISTIRAHAT 1'}
                            aria-label={`Keterangan slot ${p.periodNo}`}
                            className={`${CELL_INPUT} w-full min-w-[140px]`}
                          />
                        </td>
                        <td className="py-1.5 px-2 text-center">
                          <input
                            type="checkbox"
                            checked={!inactive}
                            onChange={(e) => updateSlot(p.periodNo, { isActive: e.target.checked })}
                            aria-label={`Slot ${p.periodNo} aktif`}
                            className="w-4 h-4 rounded border-slate-300 text-sky-700 focus:ring-sky-700 cursor-pointer"
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <div className="flex items-center justify-end gap-0.5">
                            <button
                              type="button"
                              onClick={() => commit((list) => insertPeriodAfter(list, p.periodNo, 'lesson', dur && dur > 0 ? dur : 35))}
                              title="Sisipkan slot di bawah"
                              aria-label={`Sisipkan slot setelah ${p.periodNo}`}
                              className="p-1.5 rounded text-slate-400 hover:text-sky-700 hover:bg-sky-50 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => requestDelete(p.periodNo)}
                              disabled={periods.length <= 1}
                              title="Hapus slot"
                              aria-label={`Hapus slot ${p.periodNo}`}
                              className="p-1.5 rounded text-slate-400 hover:text-rose-700 hover:bg-rose-50 disabled:opacity-30 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                      {rowIssues.length > 0 && (
                        <tr className={hasError ? 'bg-rose-50/40' : 'bg-white'}>
                          <td />
                          <td colSpan={8} className="pb-1.5 px-2">
                            {rowIssues.map((i, k) => (
                              <div
                                key={k}
                                className={`inline-flex items-center gap-1 mr-3 text-[11px] ${
                                  i.severity === 'error' ? 'text-rose-700' : 'text-slate-500'
                                }`}
                              >
                                {i.severity === 'error' ? (
                                  <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                                ) : (
                                  <Info className="w-3 h-3" aria-hidden="true" />
                                )}
                                {i.message}
                              </div>
                            ))}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Footer */}
          <div className="px-4 py-2.5 border-t border-slate-100 bg-slate-50/40 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              {SESSION_TYPE_OPTIONS.slice(0, 3).map((o) => (
                <button
                  key={o.value}
                  type="button"
                  onClick={() => commit((list) => insertPeriodAfter(list, null, o.value, o.value === 'lesson' ? 35 : 15))}
                  className={`${BTN_SECONDARY} !h-8 !text-xs`}
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{o.label}</span>
                </button>
              ))}
            </div>
            <span className="text-slate-500">
              {summary.totalSlots} slot · {scopeLabel}
              {errorCount > 0 && (
                <span className="ml-2 inline-flex">
                  <StatusBadge tone="rose">
                    {errorCount} perlu diperbaiki
                  </StatusBadge>
                </span>
              )}
            </span>
          </div>
        </>
      )}

      {/* Generator Modal */}
      <Modal
        open={generatorOpen}
        onClose={() => setGeneratorOpen(false)}
        size="lg"
        title="Buat Jam Pelajaran Otomatis"
        subtitle={`Menimpa slot pada ${scopeLabel}. Isi matriks dengan nomor slot yang sama tetap dipertahankan.`}
      >
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-3 gap-3">
            <label className="space-y-1">
              <span className="font-medium text-slate-700">Jam Masuk</span>
              <input type="time" value={genStart} onChange={(e) => setGenStart(e.target.value)} className={`${INPUT_CLS} font-mono`} />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">Durasi 1 JP (menit)</span>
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

          <div className="rounded-lg border border-slate-200 p-3 space-y-2">
            <label className="flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={genOpening.enabled}
                onChange={(e) => setGenOpening((g) => ({ ...g, enabled: e.target.checked }))}
                className="w-4 h-4 rounded border-slate-300 text-sky-700"
              />
              Sesi pembuka sebelum JP 1 (upacara / literasi / pembiasaan)
            </label>
            {genOpening.enabled && (
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  value={genOpening.label}
                  onChange={(e) => setGenOpening((g) => ({ ...g, label: e.target.value }))}
                  className={INPUT_CLS}
                  aria-label="Nama sesi pembuka"
                />
                <select
                  value={genOpening.type}
                  onChange={(e) => setGenOpening((g) => ({ ...g, type: e.target.value as TimetableSessionType }))}
                  className={SELECT_CLS}
                  aria-label="Jenis sesi pembuka"
                >
                  {SESSION_TYPE_OPTIONS.filter((o) => o.value !== 'lesson').map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={5}
                  max={120}
                  value={genOpening.minutes}
                  onChange={(e) => setGenOpening((g) => ({ ...g, minutes: Number(e.target.value) || 15 }))}
                  className={`${INPUT_CLS} font-mono`}
                  aria-label="Durasi sesi pembuka (menit)"
                />
              </div>
            )}
          </div>

          <div className="rounded-lg border border-slate-200 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-medium text-slate-700">Istirahat</span>
              <button
                type="button"
                onClick={() =>
                  setGenBreaks((b) => [...b, { afterLesson: Math.min(genLessonCount - 1, 4), minutes: 15, label: `ISTIRAHAT ${b.length + 1}` }])
                }
                className="text-sky-700 font-medium hover:underline cursor-pointer"
              >
                + Tambah Istirahat
              </button>
            </div>
            {genBreaks.length === 0 && <div className="text-slate-400">Tanpa istirahat.</div>}
            {genBreaks.map((b, i) => (
              <div key={i} className="grid grid-cols-[1fr_1fr_2fr_auto] gap-2 items-center">
                <label className="flex items-center gap-1">
                  <span className="text-slate-500 whitespace-nowrap">Setelah JP</span>
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, genLessonCount - 1)}
                    value={b.afterLesson}
                    onChange={(e) =>
                      setGenBreaks((arr) => arr.map((x, k) => (k === i ? { ...x, afterLesson: Number(e.target.value) || 1 } : x)))
                    }
                    className={`${CELL_INPUT} font-mono w-14`}
                  />
                </label>
                <label className="flex items-center gap-1">
                  <input
                    type="number"
                    min={5}
                    max={120}
                    value={b.minutes}
                    onChange={(e) =>
                      setGenBreaks((arr) => arr.map((x, k) => (k === i ? { ...x, minutes: Number(e.target.value) || 5 } : x)))
                    }
                    className={`${CELL_INPUT} font-mono w-14`}
                  />
                  <span className="text-slate-500">mnt</span>
                </label>
                <input
                  type="text"
                  value={b.label}
                  onChange={(e) => setGenBreaks((arr) => arr.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)))}
                  className={CELL_INPUT}
                  aria-label="Nama istirahat"
                />
                <button
                  type="button"
                  onClick={() => setGenBreaks((arr) => arr.filter((_, k) => k !== i))}
                  className="p-1.5 rounded text-slate-400 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                  aria-label="Hapus istirahat"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-3">
            <div className="font-medium text-slate-700 mb-1.5">
              Pratinjau: {generatorSummary.dayStart}–{generatorSummary.dayEnd} · {generatorSummary.lessonCount} JP ·{' '}
              {generatorPreview.length} slot
            </div>
            <div className="flex flex-wrap gap-1">
              {generatorPreview.map((p) => (
                <span
                  key={p.periodNo}
                  className={`px-1.5 py-0.5 rounded font-mono text-[10px] ${
                    p.isBreak ? 'bg-amber-100 text-amber-900' : 'bg-white border border-slate-200 text-slate-700'
                  }`}
                >
                  {p.startTime}–{p.endTime}
                  {p.isBreak ? ` ${p.label}` : ''}
                </span>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={() => setGeneratorOpen(false)} className={BTN_SECONDARY}>
              Batal
            </button>
            <button type="button" onClick={handleGenerate} className={BTN_PRIMARY}>
              <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Terapkan ke {scopeLabel}</span>
            </button>
          </div>
        </div>
      </Modal>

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
    </div>
  );
};
