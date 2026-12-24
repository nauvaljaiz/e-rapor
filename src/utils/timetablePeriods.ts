import type {
  SchoolTimetableConfig,
  TimetableDay,
  TimetablePeriodSlot,
  TimetableSessionType,
} from '../types/rapor';

/**
 * Pure helpers for complete bell-schedule (Jam / Waktu) management:
 * per-day overrides, session types, durations, validation, auto-generation,
 * shifting, chaining, renumbering with safe cell remapping.
 */

export const SESSION_TYPE_OPTIONS: ReadonlyArray<{
  value: TimetableSessionType;
  label: string;
  defaultLabel: string;
}> = [
  { value: 'lesson', label: 'Pelajaran', defaultLabel: '' },
  { value: 'break', label: 'Istirahat', defaultLabel: 'ISTIRAHAT' },
  { value: 'ceremony', label: 'Upacara', defaultLabel: 'UPACARA' },
  { value: 'school_activity', label: 'Kegiatan Sekolah', defaultLabel: 'KEGIATAN SEKOLAH' },
  { value: 'special', label: 'Kegiatan Khusus', defaultLabel: 'KEGIATAN KHUSUS' },
  { value: 'other', label: 'Lainnya', defaultLabel: 'LAINNYA' },
];

export const ALL_TIMETABLE_DAYS: TimetableDay[] = [1, 2, 3, 4, 5, 6];

/** Returns effective period slots for a given day (using per-day override if configured). */
export function getEffectiveTimetablePeriods(
  config: Pick<SchoolTimetableConfig, 'periods' | 'dayPeriodOverrides'>,
  day: TimetableDay,
  includeInactive = false,
): TimetablePeriodSlot[] {
  const override = config.dayPeriodOverrides?.[day];
  const list = Array.isArray(override) && override.length > 0 ? override : config.periods;
  return includeInactive ? list : list.filter((p) => p.isActive !== false);
}

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidTimeString(value: string): boolean {
  return TIME_RE.test((value || '').trim());
}

export function timeToMinutes(value: string): number | null {
  const m = TIME_RE.exec((value || '').trim());
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

export function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const mm = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function getSlotDurationMinutes(slot: Pick<TimetablePeriodSlot, 'startTime' | 'endTime'>): number | null {
  const s = timeToMinutes(slot.startTime);
  const e = timeToMinutes(slot.endTime);
  if (s === null || e === null) return null;
  return e - s;
}

export function resolveSessionType(slot: TimetablePeriodSlot): TimetableSessionType {
  if (slot.sessionType) return slot.sessionType;
  return slot.isBreak ? 'break' : 'lesson';
}

/** Keeps `isBreak` & `durationMinutes` consistent with `sessionType` and times. */
export function normalizePeriodSlot(slot: TimetablePeriodSlot): TimetablePeriodSlot {
  const sessionType = resolveSessionType(slot);
  const duration = getSlotDurationMinutes(slot);
  return {
    ...slot,
    sessionType,
    isBreak: sessionType !== 'lesson',
    isActive: slot.isActive !== false,
    ...(duration !== null && duration > 0 ? { durationMinutes: duration } : {}),
  };
}

export function sortPeriodsByTime(periods: TimetablePeriodSlot[]): TimetablePeriodSlot[] {
  return [...periods].sort((a, b) => {
    const sa = timeToMinutes(a.startTime) ?? 0;
    const sb = timeToMinutes(b.startTime) ?? 0;
    if (sa !== sb) return sa - sb;
    return a.periodNo - b.periodNo;
  });
}

export type PeriodIssueKind = 'invalid_time' | 'invalid_range' | 'overlap' | 'gap';

export interface PeriodIssue {
  periodNo: number;
  kind: PeriodIssueKind;
  severity: 'error' | 'info';
  message: string;
}

/** Validates the ordered list (array order = display order). */
export function validatePeriodList(periods: TimetablePeriodSlot[]): PeriodIssue[] {
  const issues: PeriodIssue[] = [];
  let prevEnd: number | null = null;
  let prevNo: number | null = null;
  for (const p of periods) {
    if (p.isActive === false) continue;
    const s = timeToMinutes(p.startTime);
    const e = timeToMinutes(p.endTime);
    if (s === null || e === null) {
      issues.push({
        periodNo: p.periodNo,
        kind: 'invalid_time',
        severity: 'error',
        message: 'Format jam tidak valid (gunakan HH:MM).',
      });
      continue;
    }
    if (e <= s) {
      issues.push({
        periodNo: p.periodNo,
        kind: 'invalid_range',
        severity: 'error',
        message: 'Jam selesai harus setelah jam mulai.',
      });
    }
    if (prevEnd !== null) {
      if (s < prevEnd) {
        issues.push({
          periodNo: p.periodNo,
          kind: 'overlap',
          severity: 'error',
          message: `Bertumpuk ${prevEnd - s} menit dengan slot sebelumnya (Jam ${prevNo}).`,
        });
      } else if (s > prevEnd) {
        issues.push({
          periodNo: p.periodNo,
          kind: 'gap',
          severity: 'info',
          message: `Jeda ${s - prevEnd} menit dari slot sebelumnya.`,
        });
      }
    }
    prevEnd = Math.max(prevEnd ?? 0, e);
    prevNo = p.periodNo;
  }
  return issues;
}

export interface PeriodSummary {
  totalSlots: number;
  activeSlots: number;
  lessonCount: number;
  breakCount: number;
  otherCount: number;
  lessonMinutes: number;
  breakMinutes: number;
  dayStart: string | null;
  dayEnd: string | null;
  totalSpanMinutes: number;
}

export function summarizePeriods(periods: TimetablePeriodSlot[]): PeriodSummary {
  let lessonCount = 0;
  let breakCount = 0;
  let otherCount = 0;
  let lessonMinutes = 0;
  let breakMinutes = 0;
  let minStart: number | null = null;
  let maxEnd: number | null = null;
  const active = periods.filter((p) => p.isActive !== false);
  for (const p of active) {
    const type = resolveSessionType(p);
    const dur = Math.max(0, getSlotDurationMinutes(p) ?? 0);
    if (type === 'lesson') {
      lessonCount++;
      lessonMinutes += dur;
    } else if (type === 'break') {
      breakCount++;
      breakMinutes += dur;
    } else {
      otherCount++;
    }
    const s = timeToMinutes(p.startTime);
    const e = timeToMinutes(p.endTime);
    if (s !== null) minStart = minStart === null ? s : Math.min(minStart, s);
    if (e !== null) maxEnd = maxEnd === null ? e : Math.max(maxEnd, e);
  }
  return {
    totalSlots: periods.length,
    activeSlots: active.length,
    lessonCount,
    breakCount,
    otherCount,
    lessonMinutes,
    breakMinutes,
    dayStart: minStart !== null ? minutesToTime(minStart) : null,
    dayEnd: maxEnd !== null ? minutesToTime(maxEnd) : null,
    totalSpanMinutes: minStart !== null && maxEnd !== null ? maxEnd - minStart : 0,
  };
}

/** Shifts every slot by `deltaMinutes` (can be negative). */
export function shiftPeriods(periods: TimetablePeriodSlot[], deltaMinutes: number): TimetablePeriodSlot[] {
  return periods.map((p) => {
    const s = timeToMinutes(p.startTime);
    const e = timeToMinutes(p.endTime);
    if (s === null || e === null) return p;
    return normalizePeriodSlot({
      ...p,
      startTime: minutesToTime(s + deltaMinutes),
      endTime: minutesToTime(e + deltaMinutes),
    });
  });
}

/**
 * Chains slots sequentially (array order): each start = previous end, preserving each duration.
 * The first slot keeps its own start time.
 */
export function chainPeriodsSequentially(periods: TimetablePeriodSlot[]): TimetablePeriodSlot[] {
  let cursor: number | null = null;
  return periods.map((p) => {
    const s = timeToMinutes(p.startTime);
    const dur = Math.max(5, getSlotDurationMinutes(p) ?? 35);
    const start: number = cursor === null ? (s ?? 7 * 60) : cursor;
    const end: number = start + dur;
    cursor = end;
    return normalizePeriodSlot({
      ...p,
      startTime: minutesToTime(start),
      endTime: minutesToTime(end),
    });
  });
}

export interface GeneratePeriodsBreak {
  afterLesson: number; // insert after N-th lesson
  minutes: number;
  label: string;
}

export interface GeneratePeriodsInput {
  startTime: string;
  lessonMinutes: number;
  lessonCount: number;
  breaks: GeneratePeriodsBreak[];
  opening?: { minutes: number; label: string; sessionType: TimetableSessionType } | null;
}

export function generatePeriods(input: GeneratePeriodsInput): TimetablePeriodSlot[] {
  const startMin = timeToMinutes(input.startTime) ?? 7 * 60;
  const lessonMinutes = Math.max(5, Math.min(180, Math.round(input.lessonMinutes)));
  const lessonCount = Math.max(1, Math.min(20, Math.round(input.lessonCount)));
  const breaksByLesson = new Map<number, GeneratePeriodsBreak[]>();
  for (const b of input.breaks) {
    if (b.minutes <= 0 || b.afterLesson < 1 || b.afterLesson >= lessonCount) continue;
    const arr = breaksByLesson.get(b.afterLesson) || [];
    arr.push(b);
    breaksByLesson.set(b.afterLesson, arr);
  }

  const out: TimetablePeriodSlot[] = [];
  let cursor = startMin;
  let periodNo = 1;
  const push = (minutes: number, sessionType: TimetableSessionType, label: string) => {
    out.push(
      normalizePeriodSlot({
        periodNo: periodNo++,
        startTime: minutesToTime(cursor),
        endTime: minutesToTime(cursor + minutes),
        sessionType,
        isBreak: sessionType !== 'lesson',
        isActive: true,
        label,
      }),
    );
    cursor += minutes;
  };

  if (input.opening && input.opening.minutes > 0) {
    push(input.opening.minutes, input.opening.sessionType, input.opening.label);
  }
  for (let i = 1; i <= lessonCount; i++) {
    push(lessonMinutes, 'lesson', '');
    for (const b of breaksByLesson.get(i) || []) {
      push(Math.round(b.minutes), 'break', b.label.trim() || 'ISTIRAHAT');
    }
  }
  return out;
}

/** Inserts a new slot directly after `afterPeriodNo` with a unique periodNo, starting at that slot's end. */
export function insertPeriodAfter(
  periods: TimetablePeriodSlot[],
  afterPeriodNo: number | null,
  sessionType: TimetableSessionType = 'lesson',
  durationMinutes = 35,
): TimetablePeriodSlot[] {
  const nextNo = periods.reduce((m, p) => Math.max(m, p.periodNo), 0) + 1;
  const idx = afterPeriodNo === null ? periods.length - 1 : periods.findIndex((p) => p.periodNo === afterPeriodNo);
  const anchor = idx >= 0 ? periods[idx] : undefined;
  const startMin = anchor ? (timeToMinutes(anchor.endTime) ?? 7 * 60) : 7 * 60;
  const meta = SESSION_TYPE_OPTIONS.find((o) => o.value === sessionType);
  const slot = normalizePeriodSlot({
    periodNo: nextNo,
    startTime: minutesToTime(startMin),
    endTime: minutesToTime(startMin + durationMinutes),
    sessionType,
    isBreak: sessionType !== 'lesson',
    isActive: true,
    label: meta?.defaultLabel || '',
  });
  const copy = [...periods];
  copy.splice(idx + 1, 0, slot);
  return copy;
}

export function movePeriod(periods: TimetablePeriodSlot[], periodNo: number, direction: -1 | 1): TimetablePeriodSlot[] {
  const idx = periods.findIndex((p) => p.periodNo === periodNo);
  const target = idx + direction;
  if (idx < 0 || target < 0 || target >= periods.length) return periods;
  const copy = [...periods];
  [copy[idx], copy[target]] = [copy[target], copy[idx]];
  return copy;
}

/** Renumbers periodNo 1..N following array order; returns old->new mapping. */
export function renumberPeriods(periods: TimetablePeriodSlot[]): {
  periods: TimetablePeriodSlot[];
  mapping: Map<number, number>;
} {
  const mapping = new Map<number, number>();
  const next = periods.map((p, i) => {
    mapping.set(p.periodNo, i + 1);
    return { ...p, periodNo: i + 1 };
  });
  return { periods: next, mapping };
}

/** Days whose effective periods come from the given scope. */
export function getDaysForScope(config: SchoolTimetableConfig, scope: 'default' | TimetableDay): TimetableDay[] {
  if (scope !== 'default') return [scope];
  return ALL_TIMETABLE_DAYS.filter((d) => {
    const ov = config.dayPeriodOverrides?.[d];
    return !(Array.isArray(ov) && ov.length > 0);
  });
}

/** Counts filled cells that reference a periodNo on the given days. */
export function countCellsForPeriod(
  config: SchoolTimetableConfig,
  days: TimetableDay[],
  periodNo: number,
): number {
  const prefixes = days.map((d) => `${d}_${periodNo}_`);
  return Object.keys(config.cells).filter((k) => prefixes.some((pre) => k.startsWith(pre))).length;
}

/**
 * Applies a new period list to a scope (default or a specific day override) and safely:
 * - remaps cell keys + teacher unavailable slots when periodNo values were renumbered,
 * - removes cells & unavailable slots that reference deleted periods.
 */
export function applyPeriodsToScope(
  config: SchoolTimetableConfig,
  scope: 'default' | TimetableDay,
  nextPeriodsRaw: TimetablePeriodSlot[],
  mapping?: Map<number, number>,
): SchoolTimetableConfig {
  const nextPeriods = nextPeriodsRaw.map(normalizePeriodSlot);
  const days = getDaysForScope(config, scope);
  const daySet = new Set<number>(days);
  const validNos = new Set(nextPeriods.map((p) => p.periodNo));

  const remapNo = (oldNo: number): number | null => {
    const mapped = mapping ? mapping.get(oldNo) : oldNo;
    if (mapped === undefined) return validNos.has(oldNo) ? oldNo : null;
    return validNos.has(mapped) ? mapped : null;
  };

  const nextCells: SchoolTimetableConfig['cells'] = {};
  for (const [key, entry] of Object.entries(config.cells)) {
    const parts = key.split('_');
    const day = Number(parts[0]);
    const pNo = Number(parts[1]);
    if (!daySet.has(day) || parts.length < 3 || Number.isNaN(pNo)) {
      nextCells[key] = entry;
      continue;
    }
    const newNo = remapNo(pNo);
    if (newNo === null) continue;
    const rombel = parts.slice(2).join('_');
    nextCells[`${day}_${newNo}_${rombel}`] = entry;
  }

  let nextAvailability = config.teacherAvailability;
  if (config.teacherAvailability) {
    nextAvailability = {};
    for (const [uid, prof] of Object.entries(config.teacherAvailability)) {
      const slots: string[] = [];
      for (const slotKey of prof.unavailableSlots || []) {
        const [dStr, pStr] = slotKey.split('_');
        const d = Number(dStr);
        const pNo = Number(pStr);
        if (!daySet.has(d)) {
          slots.push(slotKey);
          continue;
        }
        const newNo = remapNo(pNo);
        if (newNo !== null) slots.push(`${d}_${newNo}`);
      }
      nextAvailability[uid] = { ...prof, unavailableSlots: Array.from(new Set(slots)) };
    }
  }

  if (scope === 'default') {
    return {
      ...config,
      periods: nextPeriods,
      cells: nextCells,
      ...(nextAvailability ? { teacherAvailability: nextAvailability } : {}),
    };
  }
  return {
    ...config,
    dayPeriodOverrides: { ...(config.dayPeriodOverrides || {}), [scope]: nextPeriods },
    cells: nextCells,
    ...(nextAvailability ? { teacherAvailability: nextAvailability } : {}),
  };
}

/** Enables a per-day custom bell schedule by copying the default periods. */
export function enableDayOverride(config: SchoolTimetableConfig, day: TimetableDay): SchoolTimetableConfig {
  return {
    ...config,
    dayPeriodOverrides: {
      ...(config.dayPeriodOverrides || {}),
      [day]: config.periods.map((p) => ({ ...p })),
    },
  };
}

/**
 * Removes a per-day override; cells of that day referencing periodNos absent from
 * the default list are dropped.
 */
export function disableDayOverride(config: SchoolTimetableConfig, day: TimetableDay): SchoolTimetableConfig {
  const nextOverrides = { ...(config.dayPeriodOverrides || {}) };
  delete nextOverrides[day];
  const validNos = new Set(config.periods.map((p) => p.periodNo));
  const nextCells: SchoolTimetableConfig['cells'] = {};
  for (const [key, entry] of Object.entries(config.cells)) {
    const parts = key.split('_');
    if (Number(parts[0]) === day && !validNos.has(Number(parts[1]))) continue;
    nextCells[key] = entry;
  }
  return { ...config, dayPeriodOverrides: nextOverrides, cells: nextCells };
}
