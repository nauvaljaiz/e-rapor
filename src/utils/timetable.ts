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
  TimetableCellEntry,
  TimetableDay,
  TimetablePeriodSlot,
  TimetableTeacherLoadRow,
} from '../types/rapor';
import { compareRombelIds } from './grading';
import { getEffectiveTimetablePeriods } from './timetablePeriods';

export const TIMETABLE_DAYS: ReadonlyArray<{
  day: TimetableDay;
  label: string;
  shortLabel: string;
}> = [
  { day: 1, label: 'Senin', shortLabel: 'Sen' },
  { day: 2, label: 'Selasa', shortLabel: 'Sel' },
  { day: 3, label: 'Rabu', shortLabel: 'Rab' },
  { day: 4, label: 'Kamis', shortLabel: 'Kam' },
  { day: 5, label: 'Jumat', shortLabel: 'Jum' },
  { day: 6, label: 'Sabtu', shortLabel: 'Sab' },
];

export const SPECIAL_TIMETABLE_ACTIVITIES: ReadonlyArray<{
  code: string;
  label: string;
}> = [
  { code: 'ISTIRAHAT', label: 'ISTIRAHAT' },
  { code: 'UPACARA', label: 'UPACARA' },
  { code: 'SHOLAT JUMAT', label: 'SHOLAT JUMAT' },
  { code: 'PEMBIASAAN', label: 'PEMBIASAAN PAGI' },
  { code: 'CIRCLE TIME', label: 'CIRCLE TIME' },
];

/**
 * Default 14-slot bell schedule aligned with the school timetable reference workbook (`ALOKASI WAKTU`).
 */
export const DEFAULT_TIMETABLE_PERIODS: TimetablePeriodSlot[] = [
  { periodNo: 1, startTime: '06:30', endTime: '07:00', isBreak: false, label: '' },
  { periodNo: 2, startTime: '07:00', endTime: '07:45', isBreak: false, label: '' },
  { periodNo: 3, startTime: '07:45', endTime: '08:30', isBreak: false, label: '' },
  { periodNo: 4, startTime: '08:30', endTime: '09:15', isBreak: false, label: '' },
  { periodNo: 5, startTime: '09:15', endTime: '09:30', isBreak: true, label: 'ISTIRAHAT 1' },
  { periodNo: 6, startTime: '09:30', endTime: '10:15', isBreak: false, label: '' },
  { periodNo: 7, startTime: '10:15', endTime: '11:00', isBreak: false, label: '' },
  { periodNo: 8, startTime: '11:00', endTime: '11:45', isBreak: false, label: '' },
  { periodNo: 9, startTime: '11:45', endTime: '12:00', isBreak: true, label: 'ISTIRAHAT - SHOLAT' },
  { periodNo: 10, startTime: '12:00', endTime: '12:45', isBreak: false, label: '' },
  { periodNo: 11, startTime: '12:45', endTime: '13:30', isBreak: false, label: '' },
  { periodNo: 12, startTime: '13:30', endTime: '14:15', isBreak: false, label: '' },
  { periodNo: 13, startTime: '14:15', endTime: '15:00', isBreak: false, label: '' },
  { periodNo: 14, startTime: '15:00', endTime: '15:40', isBreak: false, label: '' },
];

export function buildTimetableConfigId(academicYear: string, semester: Semester): string {
  const cleanYear = (academicYear || '2025/2026')
    .trim()
    .replace(/[^a-zA-Z0-9]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 32);
  const cleanSem: Semester = semester === '2' ? '2' : '1';
  return `${cleanYear}_sem${cleanSem}`;
}

export function buildTimetableCellKey(
  day: TimetableDay,
  periodNo: number,
  rombel: RombelId,
): string {
  return `${day}_${periodNo}_${rombel}`;
}

export function parseTimetableCellKey(key: string): {
  day: TimetableDay;
  periodNo: number;
  rombel: RombelId;
} | null {
  const parts = key.split('_');
  if (parts.length < 3) return null;
  const dayNum = Number(parts[0]);
  const periodNo = Number(parts[1]);
  const rombel = parts.slice(2).join('_');
  if (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > 6) return null;
  if (!Number.isInteger(periodNo) || periodNo < 1 || periodNo > 30) return null;
  if (!rombel) return null;
  return {
    day: dayNum as TimetableDay,
    periodNo,
    rombel,
  };
}

export function getTimetableDayLabel(day: TimetableDay): string {
  return TIMETABLE_DAYS.find((d) => d.day === day)?.label || `Hari ${day}`;
}

/**
 * Converts 0-based index into Excel-style alphabetic column code: 0 -> A, 25 -> Z, 26 -> AA, 27 -> AB.
 */
export function indexToExcelLetterCode(index: number): string {
  let n = Math.max(0, Math.floor(index));
  let result = '';
  do {
    result = String.fromCharCode(65 + (n % 26)) + result;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return result;
}

export interface TimetableTeacherDirectoryItem {
  uid: string;
  name: string;
  code: number; // 1, 2, 3...
  email?: string;
}

/**
 * Builds deterministic teacher directory + numeric code map (`KODE GURU`: 1, 2, 3...)
 * merging school members, admin users, active assignments, and existing load rows.
 */
export function buildTeacherCodeDirectory(params: {
  schoolMembers: ReadonlyArray<SchoolMemberRecord>;
  adminUsers?: ReadonlyArray<AdminUserRecord>;
  assignments?: ReadonlyArray<TeachingAssignment>;
  existingLoads?: ReadonlyArray<TimetableTeacherLoadRow>;
  existingCodeMap?: Record<string, number>;
}): {
  teachers: TimetableTeacherDirectoryItem[];
  codeByUid: Record<string, number>;
  teacherByUid: Record<string, TimetableTeacherDirectoryItem>;
} {
  const map = new Map<string, { uid: string; name: string; email?: string }>();

  for (const m of params.schoolMembers) {
    if (!m.uid) continue;
    map.set(m.uid, {
      uid: m.uid,
      name: m.displayName?.trim() || m.email || m.uid,
      email: m.email,
    });
  }
  for (const a of params.adminUsers || []) {
    if (!a.uid || map.has(a.uid)) continue;
    map.set(a.uid, {
      uid: a.uid,
      name: a.displayName?.trim() || a.email || a.uid,
      email: a.email,
    });
  }
  for (const asg of params.assignments || []) {
    if (!asg.teacherUid || map.has(asg.teacherUid)) continue;
    map.set(asg.teacherUid, {
      uid: asg.teacherUid,
      name: asg.teacherName?.trim() || asg.teacherUid,
    });
  }
  for (const load of params.existingLoads || []) {
    if (!load.teacherUid || map.has(load.teacherUid)) continue;
    map.set(load.teacherUid, {
      uid: load.teacherUid,
      name: load.teacherName?.trim() || load.teacherUid,
    });
  }

  const codeByUid: Record<string, number> = {};
  const usedCodes = new Set<number>();

  // Preserve previously assigned stable codes first
  if (params.existingCodeMap) {
    for (const [uid, code] of Object.entries(params.existingCodeMap)) {
      if (map.has(uid) && Number.isInteger(code) && code > 0 && !usedCodes.has(code)) {
        codeByUid[uid] = code;
        usedCodes.add(code);
      }
    }
  }

  const sortedEntries = Array.from(map.values()).sort((a, b) =>
    a.name.localeCompare(b.name, 'id', { sensitivity: 'base' }),
  );

  let nextCode = 1;
  for (const entry of sortedEntries) {
    if (!codeByUid[entry.uid]) {
      while (usedCodes.has(nextCode)) nextCode++;
      codeByUid[entry.uid] = nextCode;
      usedCodes.add(nextCode);
    }
  }

  const teachers: TimetableTeacherDirectoryItem[] = sortedEntries
    .map((e) => ({
      uid: e.uid,
      name: e.name,
      email: e.email,
      code: codeByUid[e.uid],
    }))
    .sort((a, b) => a.code - b.code);

  const teacherByUid: Record<string, TimetableTeacherDirectoryItem> = {};
  for (const t of teachers) {
    teacherByUid[t.uid] = t;
  }

  return { teachers, codeByUid, teacherByUid };
}

/**
 * Builds deterministic Excel-style letter codes (`A`, `B`, `C`...) for master subjects (`KODE MATA PELAJARAN`).
 */
export function buildSubjectLetterCodeMap(
  subjects: ReadonlyArray<SubjectInfo>,
  existingCodeMap?: Record<string, string>,
): Record<string, string> {
  const codeBySubjectId: Record<string, string> = {};
  const used = new Set<string>();

  if (existingCodeMap) {
    for (const sub of subjects) {
      const prev = existingCodeMap[sub.id];
      if (prev && /^[A-Z]{1,3}$/.test(prev) && !used.has(prev)) {
        codeBySubjectId[sub.id] = prev;
        used.add(prev);
      }
    }
  }

  let idx = 0;
  for (const sub of subjects) {
    if (!codeBySubjectId[sub.id]) {
      let candidate = indexToExcelLetterCode(idx);
      while (used.has(candidate)) {
        idx++;
        candidate = indexToExcelLetterCode(idx);
      }
      codeBySubjectId[sub.id] = candidate;
      used.add(candidate);
      idx++;
    }
  }
  return codeBySubjectId;
}

/**
 * Formats compact cell code exactly like the reference sheet (`A1`, `E1`, `F3`).
 */
export function formatCompactTimetableCode(
  entry: TimetableCellEntry | undefined,
  subjectCodeMap: Record<string, string>,
  teacherCodeMap: Record<string, number>,
): string {
  if (!entry) return '';
  if (entry.kind === 'activity') {
    return (entry.activityLabel || 'KEGIATAN').trim().toUpperCase();
  }
  const subLetter = entry.subjectId ? subjectCodeMap[entry.subjectId] || '?' : '?';
  const teacherNo = entry.teacherUid ? teacherCodeMap[entry.teacherUid] : undefined;
  return teacherNo ? `${subLetter}${teacherNo}` : subLetter;
}

export function createInitialTimetableConfig(params: {
  academicYear: string;
  semester: Semester;
  school?: Pick<SchoolProfile, 'reportDate'>;
  subjects?: ReadonlyArray<SubjectInfo>;
  rombels?: ReadonlyArray<RombelId>;
}): SchoolTimetableConfig {
  const id = buildTimetableConfigId(params.academicYear, params.semester);
  const curriculumTargetJp: Record<string, Record<RombelId, number>> = {};

  if (params.subjects && params.rombels) {
    for (const sub of params.subjects) {
      if (sub.isActive === false) continue;
      if (typeof sub.jpPerWeek === 'number' && sub.jpPerWeek > 0) {
        const perRombel: Record<RombelId, number> = {};
        for (const r of params.rombels) {
          if (!sub.rombels || sub.rombels.length === 0 || sub.rombels.includes(r)) {
            perRombel[r] = sub.jpPerWeek;
          }
        }
        if (Object.keys(perRombel).length > 0) {
          curriculumTargetJp[sub.id] = perRombel;
        }
      }
    }
  }

  return {
    id,
    academicYear: params.academicYear || '2025/2026',
    semester: params.semester === '2' ? '2' : '1',
    meta: {
      wakaKurikulumName: '',
      wakaKurikulumNip: '',
      scheduleDate: params.school?.reportDate || '',
      district: '',
      regency: '',
    },
    activeDays: [1, 2, 3, 4, 5, 6],
    periods: DEFAULT_TIMETABLE_PERIODS.map((p) => ({ ...p })),
    curriculumTargetJp,
    teacherLoads: [],
    cells: {},
  };
}

/**
 * Seeds `PEMBAGIAN JAM` rows automatically from active `TeachingAssignment` records,
 * preserving any existing manual JP numbers when already configured.
 */
export function mergeTeacherLoadsFromAssignments(params: {
  existingLoads: ReadonlyArray<TimetableTeacherLoadRow>;
  assignments: ReadonlyArray<TeachingAssignment>;
  subjects: ReadonlyArray<SubjectInfo>;
  academicYear: string;
  semester: Semester;
}): TimetableTeacherLoadRow[] {
  const subjectMap = new Map(params.subjects.map((s) => [s.id, s]));
  const rowMap = new Map<string, TimetableTeacherLoadRow>();

  for (const row of params.existingLoads) {
    const key = `${row.teacherUid}__${row.subjectId}`;
    rowMap.set(key, {
      ...row,
      hoursByRombel: { ...row.hoursByRombel },
    });
  }

  const targetYear = params.academicYear.trim();
  for (const asg of params.assignments) {
    if (asg.status !== 'active') continue;
    if (asg.academicYear.trim() !== targetYear || asg.semester !== params.semester) continue;
    const key = `${asg.teacherUid}__${asg.subjectId}`;
    const sub = subjectMap.get(asg.subjectId);
    const defaultJp = asg.jpPerWeek ?? sub?.jpPerWeek ?? 2;

    const existing = rowMap.get(key);
    if (existing) {
      if (!(asg.rombel in existing.hoursByRombel) || existing.hoursByRombel[asg.rombel] === 0) {
        existing.hoursByRombel[asg.rombel] = defaultJp;
      }
      if (!existing.teacherName && asg.teacherName) {
        existing.teacherName = asg.teacherName;
      }
    } else {
      rowMap.set(key, {
        id: `load_${asg.teacherUid}_${asg.subjectId}`,
        teacherUid: asg.teacherUid,
        teacherName: asg.teacherName,
        subjectId: asg.subjectId,
        hoursByRombel: {
          [asg.rombel]: defaultJp,
        },
      });
    }
  }

  return Array.from(rowMap.values()).sort((a, b) => {
    const nameCmp = a.teacherName.localeCompare(b.teacherName, 'id', { sensitivity: 'base' });
    if (nameCmp !== 0) return nameCmp;
    return a.subjectId.localeCompare(b.subjectId);
  });
}

// ============================================================
// Real-Time Conflict Detection (`EDIT JADWAL` COUNTIF engine)
// ============================================================

export interface TimetableConflictItem {
  day: TimetableDay;
  dayLabel: string;
  periodNo: number;
  timeRange: string;
  teacherUid: string;
  teacherName: string;
  rombels: RombelId[];
  cellKeys: string[];
}

export function detectTimetableConflicts(
  config: Pick<SchoolTimetableConfig, 'cells' | 'activeDays' | 'periods' | 'dayPeriodOverrides'>,
  rombels: ReadonlyArray<RombelId>,
): {
  conflicts: TimetableConflictItem[];
  conflictCellKeys: Set<string>;
} {
  const conflicts: TimetableConflictItem[] = [];
  const conflictCellKeys = new Set<string>();

  for (const day of config.activeDays) {
    const dayPeriods = getEffectiveTimetablePeriods(config, day);
    const periodMap = new Map(dayPeriods.map((p) => [p.periodNo, p]));
    for (const period of dayPeriods) {
      if (period.isBreak) continue;
      // Map teacherUid -> list of { rombel, cellKey, teacherName }
      const byTeacher = new Map<
        string,
        Array<{ rombel: RombelId; cellKey: string; teacherName: string }>
      >();

      for (const rombel of rombels) {
        const cellKey = buildTimetableCellKey(day, period.periodNo, rombel);
        const entry = config.cells[cellKey];
        if (!entry || entry.kind !== 'lesson' || !entry.teacherUid) continue;
        const list = byTeacher.get(entry.teacherUid) || [];
        list.push({
          rombel,
          cellKey,
          teacherName: entry.teacherName || entry.teacherUid,
        });
        byTeacher.set(entry.teacherUid, list);
      }

      for (const [teacherUid, usages] of byTeacher.entries()) {
        if (usages.length > 1) {
          const p = periodMap.get(period.periodNo);
          const keys = usages.map((u) => u.cellKey);
          keys.forEach((k) => conflictCellKeys.add(k));
          conflicts.push({
            day,
            dayLabel: getTimetableDayLabel(day),
            periodNo: period.periodNo,
            timeRange: p ? `${p.startTime}–${p.endTime}` : `Jam ${period.periodNo}`,
            teacherUid,
            teacherName: usages[0].teacherName,
            rombels: usages.map((u) => u.rombel),
            cellKeys: keys,
          });
        }
      }
    }
  }

  return { conflicts, conflictCellKeys };
}

// ============================================================
// Curriculum vs Pembagian Jam Reconciliation (`PEMBAGIAN JAM` Row 3)
// ============================================================

export type AllocationStatus = 'ok' | 'over' | 'under' | 'none';

export interface RombelCurriculumCheck {
  rombel: RombelId;
  curriculumTargetTotal: number;
  distributedTotal: number;
  diff: number; // curriculumTargetTotal - distributedTotal
  status: AllocationStatus;
}

export function computeCurriculumAllocationCheck(
  config: Pick<SchoolTimetableConfig, 'curriculumTargetJp' | 'teacherLoads'>,
  rombels: ReadonlyArray<RombelId>,
): RombelCurriculumCheck[] {
  return rombels.map((rombel) => {
    let curriculumTargetTotal = 0;
    for (const perRombel of Object.values(config.curriculumTargetJp || {})) {
      const val = perRombel?.[rombel];
      if (typeof val === 'number' && val > 0) {
        curriculumTargetTotal += val;
      }
    }

    let distributedTotal = 0;
    for (const row of config.teacherLoads || []) {
      const val = row.hoursByRombel?.[rombel];
      if (typeof val === 'number' && val > 0) {
        distributedTotal += val;
      }
    }

    const diff = curriculumTargetTotal - distributedTotal;
    let status: AllocationStatus = 'none';
    if (curriculumTargetTotal === 0 && distributedTotal === 0) {
      status = 'none';
    } else if (diff === 0) {
      status = 'ok';
    } else if (distributedTotal > curriculumTargetTotal) {
      status = 'over';
    } else {
      status = 'under';
    }

    return {
      rombel,
      curriculumTargetTotal,
      distributedTotal,
      diff,
      status,
    };
  });
}

// ============================================================
// Per-Teacher Subject Quota Tracking (`EDIT JADWAL` Top Bar)
// ============================================================

export interface TeacherRombelQuotaCell {
  rombel: RombelId;
  targetJp: number;
  scheduledJp: number;
  remainingJp: number;
  status: AllocationStatus;
}

export interface TeacherSubjectQuotaRow {
  loadRowId: string;
  teacherUid: string;
  teacherName: string;
  subjectId: string;
  subjectName: string;
  compactCode: string;
  totalTargetJp: number;
  totalScheduledJp: number;
  totalRemainingJp: number;
  byRombel: Record<RombelId, TeacherRombelQuotaCell>;
}

export function computeTeacherQuotaRows(params: {
  config: Pick<SchoolTimetableConfig, 'teacherLoads' | 'cells' | 'activeDays' | 'periods' | 'dayPeriodOverrides'>;
  teacherUid: string;
  subjects: ReadonlyArray<SubjectInfo>;
  rombels: ReadonlyArray<RombelId>;
  subjectCodeMap: Record<string, string>;
  teacherCodeMap: Record<string, number>;
}): TeacherSubjectQuotaRow[] {
  const subjectMap = new Map(params.subjects.map((s) => [s.id, s]));
  const teacherRows = (params.config.teacherLoads || []).filter(
    (r) => r.teacherUid === params.teacherUid,
  );

  // Count scheduled occurrences per (subjectId, rombel) for this teacher
  const scheduledCounts = new Map<string, number>();
  const validLessonPeriodsByDay = new Map<TimetableDay, Set<number>>();
  for (const day of params.config.activeDays) {
    validLessonPeriodsByDay.set(
      day,
      new Set(
        getEffectiveTimetablePeriods(params.config, day)
          .filter((p) => !p.isBreak)
          .map((p) => p.periodNo),
      ),
    );
  }

  for (const [key, entry] of Object.entries(params.config.cells || {})) {
    if (!entry || entry.kind !== 'lesson') continue;
    if (entry.teacherUid !== params.teacherUid || !entry.subjectId) continue;
    const parsed = parseTimetableCellKey(key);
    if (!parsed) continue;
    const dayValid = validLessonPeriodsByDay.get(parsed.day);
    if (!dayValid || !dayValid.has(parsed.periodNo)) continue;
    const countKey = `${entry.subjectId}__${parsed.rombel}`;
    scheduledCounts.set(countKey, (scheduledCounts.get(countKey) || 0) + 1);
  }

  return teacherRows.map((row) => {
    const sub = subjectMap.get(row.subjectId);
    const subLetter = params.subjectCodeMap[row.subjectId] || '?';
    const tCode = params.teacherCodeMap[row.teacherUid];
    const compactCode = tCode ? `${subLetter}${tCode}` : subLetter;

    const byRombel: Record<RombelId, TeacherRombelQuotaCell> = {};
    let totalTargetJp = 0;
    let totalScheduledJp = 0;

    for (const rombel of params.rombels) {
      const targetJp = Math.max(0, Math.round(row.hoursByRombel?.[rombel] || 0));
      const scheduledJp = scheduledCounts.get(`${row.subjectId}__${rombel}`) || 0;
      const remainingJp = targetJp - scheduledJp;

      let status: AllocationStatus = 'none';
      if (targetJp === 0 && scheduledJp === 0) {
        status = 'none';
      } else if (scheduledJp === targetJp) {
        status = 'ok';
      } else if (scheduledJp > targetJp) {
        status = 'over';
      } else {
        status = 'under';
      }

      byRombel[rombel] = {
        rombel,
        targetJp,
        scheduledJp,
        remainingJp,
        status,
      };
      totalTargetJp += targetJp;
      totalScheduledJp += scheduledJp;
    }

    return {
      loadRowId: row.id,
      teacherUid: row.teacherUid,
      teacherName: row.teacherName,
      subjectId: row.subjectId,
      subjectName: sub?.name || row.subjectId,
      compactCode,
      totalTargetJp,
      totalScheduledJp,
      totalRemainingJp: totalTargetJp - totalScheduledJp,
      byRombel,
    };
  });
}

// ============================================================
// Personal Teacher Schedule View (`JADWAL PER GURU`)
// ============================================================

export interface TeacherScheduleSlotRow {
  periodNo: number;
  timeRange: string;
  isBreak: boolean;
  breakLabel?: string;
  subjectId?: string;
  subjectName: string;
  subjectShortName?: string;
  rombel: string;
  compactCode?: string;
  isConflict?: boolean;
}

export interface TeacherPersonalScheduleView {
  teacherUid: string;
  teacherName: string;
  teacherCode?: number;
  subjectSummary: Array<{
    subjectId: string;
    subjectName: string;
    compactCode: string;
    allocatedJp: number;
    scheduledJp: number;
  }>;
  totalAllocatedJp: number;
  totalScheduledJp: number;
  activeDaysCount: number;
  byDay: Record<TimetableDay, TeacherScheduleSlotRow[]>;
  source: 'timetable' | 'teaching_schedules_fallback';
}

export function buildTeacherPersonalScheduleView(params: {
  config: SchoolTimetableConfig;
  teacherUid: string;
  teacherName: string;
  teacherCode?: number;
  subjects: ReadonlyArray<SubjectInfo>;
  rombels: ReadonlyArray<RombelId>;
  subjectCodeMap: Record<string, string>;
  fallbackSchedules?: ReadonlyArray<TeachingSchedule>;
}): TeacherPersonalScheduleView {
  const subjectMap = new Map(params.subjects.map((s) => [s.id, s]));
  const byDay = {} as Record<TimetableDay, TeacherScheduleSlotRow[]>;
  const scheduledBySubject = new Map<string, number>();
  const allocatedBySubject = new Map<string, number>();
  const activeDayHits = new Set<TimetableDay>();
  let totalScheduledFromMatrix = 0;

  for (const row of params.config.teacherLoads || []) {
    if (row.teacherUid !== params.teacherUid) continue;
    const sum = Object.values(row.hoursByRombel || {}).reduce(
      (acc, n) => acc + (typeof n === 'number' && n > 0 ? n : 0),
      0,
    );
    allocatedBySubject.set(row.subjectId, (allocatedBySubject.get(row.subjectId) || 0) + sum);
  }

  for (const dayInfo of TIMETABLE_DAYS) {
    const day = dayInfo.day;
    const dayPeriods = getEffectiveTimetablePeriods(params.config, day);
    const rows: TeacherScheduleSlotRow[] = [];
    for (const period of dayPeriods) {
      const timeRange = `${period.startTime}–${period.endTime}`;
      if (period.isBreak) {
        rows.push({
          periodNo: period.periodNo,
          timeRange,
          isBreak: true,
          breakLabel: period.label || 'ISTIRAHAT',
          subjectName: period.label || 'ISTIRAHAT',
          rombel: '-',
        });
        continue;
      }

      const matches: Array<{ rombel: RombelId; entry: TimetableCellEntry }> = [];
      for (const rombel of params.rombels) {
        const key = buildTimetableCellKey(day, period.periodNo, rombel);
        const entry = params.config.cells[key];
        if (entry?.kind === 'lesson' && entry.teacherUid === params.teacherUid) {
          matches.push({ rombel, entry });
        }
      }

      if (matches.length === 0) {
        rows.push({
          periodNo: period.periodNo,
          timeRange,
          isBreak: false,
          subjectName: '-',
          rombel: '-',
        });
      } else {
        const primary = matches[0];
        const sub = primary.entry.subjectId ? subjectMap.get(primary.entry.subjectId) : undefined;
        const subId = primary.entry.subjectId || '';
        const rombelLabel = matches.map((m) => m.rombel).join(', ');
        if (subId) {
          scheduledBySubject.set(subId, (scheduledBySubject.get(subId) || 0) + matches.length);
        }
        totalScheduledFromMatrix += matches.length;
        activeDayHits.add(day);
        const subLetter = subId ? params.subjectCodeMap[subId] || '' : '';
        rows.push({
          periodNo: period.periodNo,
          timeRange,
          isBreak: false,
          subjectId: subId,
          subjectName: sub?.name || subId || '-',
          subjectShortName: sub?.shortName || sub?.code,
          rombel: rombelLabel,
          compactCode:
            subLetter && params.teacherCode ? `${subLetter}${params.teacherCode}` : subLetter,
          isConflict: matches.length > 1,
        });
      }
    }
    byDay[day] = rows;
  }

  // Fallback to TeachingSchedule entries if matrix has no lessons yet for this teacher
  let source: 'timetable' | 'teaching_schedules_fallback' = 'timetable';
  if (totalScheduledFromMatrix === 0 && params.fallbackSchedules && params.fallbackSchedules.length > 0) {
    const teacherFallbacks = params.fallbackSchedules.filter(
      (s) =>
        s.isActive &&
        s.teacherUid === params.teacherUid &&
        s.academicYear.trim() === params.config.academicYear.trim() &&
        s.semester === params.config.semester &&
        s.dayOfWeek >= 1 &&
        s.dayOfWeek <= 6,
    );

    if (teacherFallbacks.length > 0) {
      source = 'teaching_schedules_fallback';
      for (const sch of teacherFallbacks) {
        const day = sch.dayOfWeek as TimetableDay;
        const sub = subjectMap.get(sch.subjectId);
        // Find overlapping periods in bell schedule
        let matchedAny = false;
        for (const row of byDay[day]) {
          if (row.isBreak) continue;
          const period = getEffectiveTimetablePeriods(params.config, day).find((p) => p.periodNo === row.periodNo);
          if (!period) continue;
          if (period.startTime >= sch.startTime && period.endTime <= sch.endTime) {
            row.subjectId = sch.subjectId;
            row.subjectName = sub?.name || sch.subjectId;
            row.subjectShortName = sub?.shortName || sub?.code;
            row.rombel = sch.rombel;
            scheduledBySubject.set(
              sch.subjectId,
              (scheduledBySubject.get(sch.subjectId) || 0) + 1,
            );
            activeDayHits.add(day);
            matchedAny = true;
          }
        }
        // If custom time doesn't align with bell slots, append a slot row
        if (!matchedAny) {
          byDay[day].push({
            periodNo: byDay[day].length + 1,
            timeRange: `${sch.startTime}–${sch.endTime}`,
            isBreak: false,
            subjectId: sch.subjectId,
            subjectName: sub?.name || sch.subjectId,
            subjectShortName: sub?.shortName || sub?.code,
            rombel: sch.rombel,
          });
          scheduledBySubject.set(
            sch.subjectId,
            (scheduledBySubject.get(sch.subjectId) || 0) + 1,
          );
          activeDayHits.add(day);
        }
      }
    }
  }

  const allSubIds = new Set<string>([
    ...Array.from(allocatedBySubject.keys()),
    ...Array.from(scheduledBySubject.keys()),
  ]);

  const subjectSummary = Array.from(allSubIds).map((subId) => {
    const sub = subjectMap.get(subId);
    const subLetter = params.subjectCodeMap[subId] || '?';
    return {
      subjectId: subId,
      subjectName: sub?.name || subId,
      compactCode: params.teacherCode ? `${subLetter}${params.teacherCode}` : subLetter,
      allocatedJp: allocatedBySubject.get(subId) || 0,
      scheduledJp: scheduledBySubject.get(subId) || 0,
    };
  });

  const totalAllocatedJp = subjectSummary.reduce((acc, s) => acc + s.allocatedJp, 0);
  const totalScheduledJp = subjectSummary.reduce((acc, s) => acc + s.scheduledJp, 0);

  return {
    teacherUid: params.teacherUid,
    teacherName: params.teacherName,
    teacherCode: params.teacherCode,
    subjectSummary,
    totalAllocatedJp,
    totalScheduledJp,
    activeDaysCount: activeDayHits.size,
    byDay,
    source,
  };
}

// ============================================================
// Class Schedule View (`JADWAL PER KELAS`)
// ============================================================

export interface ClassScheduleSlotRow {
  periodNo: number;
  timeRange: string;
  isBreak: boolean;
  breakLabel?: string;
  kind: 'lesson' | 'activity' | 'empty';
  subjectName: string;
  teacherName: string;
  compactCode?: string;
}

export function buildClassScheduleView(params: {
  config: SchoolTimetableConfig;
  rombel: RombelId;
  subjects: ReadonlyArray<SubjectInfo>;
  subjectCodeMap: Record<string, string>;
  teacherCodeMap: Record<string, number>;
}): Record<TimetableDay, ClassScheduleSlotRow[]> {
  const subjectMap = new Map(params.subjects.map((s) => [s.id, s]));
  const byDay = {} as Record<TimetableDay, ClassScheduleSlotRow[]>;

  for (const dayInfo of TIMETABLE_DAYS) {
    const day = dayInfo.day;
    byDay[day] = getEffectiveTimetablePeriods(params.config, day).map((period) => {
      const timeRange = `${period.startTime}–${period.endTime}`;
      if (period.isBreak) {
        return {
          periodNo: period.periodNo,
          timeRange,
          isBreak: true,
          breakLabel: period.label || 'ISTIRAHAT',
          kind: 'activity',
          subjectName: period.label || 'ISTIRAHAT',
          teacherName: '-',
        };
      }
      const key = buildTimetableCellKey(day, period.periodNo, params.rombel);
      const entry = params.config.cells[key];
      if (!entry) {
        return {
          periodNo: period.periodNo,
          timeRange,
          isBreak: false,
          kind: 'empty',
          subjectName: '-',
          teacherName: '-',
        };
      }
      if (entry.kind === 'activity') {
        return {
          periodNo: period.periodNo,
          timeRange,
          isBreak: false,
          kind: 'activity',
          subjectName: entry.activityLabel || 'KEGIATAN',
          teacherName: '-',
        };
      }
      const sub = entry.subjectId ? subjectMap.get(entry.subjectId) : undefined;
      return {
        periodNo: period.periodNo,
        timeRange,
        isBreak: false,
        kind: 'lesson',
        subjectName: sub?.name || entry.subjectId || '-',
        teacherName: entry.teacherName || '-',
        compactCode: formatCompactTimetableCode(entry, params.subjectCodeMap, params.teacherCodeMap),
      };
    });
  }

  return byDay;
}

// ============================================================
// Convert Master Timetable -> `TeachingSchedule` (Absensi Mapel sync)
// ============================================================

export function convertTimetableToTeachingSchedules(params: {
  config: SchoolTimetableConfig;
  rombels: ReadonlyArray<RombelId>;
}): Array<Omit<TeachingSchedule, 'id'>> {
  const results: Array<Omit<TeachingSchedule, 'id'>> = [];
  const sortedRombels = [...params.rombels].sort(compareRombelIds);

  for (const day of params.config.activeDays) {
    const dayPeriods = getEffectiveTimetablePeriods(params.config, day);
    for (const rombel of sortedRombels) {
      let currentBlock: {
        subjectId: string;
        teacherUid: string;
        teacherName: string;
        startTime: string;
        endTime: string;
        lastPeriodNo: number;
      } | null = null;

      const flushBlock = () => {
        if (!currentBlock) return;
        results.push({
          rombel,
          subjectId: currentBlock.subjectId,
          teacherUid: currentBlock.teacherUid,
          teacherName: currentBlock.teacherName,
          dayOfWeek: day,
          startTime: currentBlock.startTime,
          endTime: currentBlock.endTime,
          semester: params.config.semester,
          academicYear: params.config.academicYear,
          isActive: true,
          notes: 'Disinkronkan dari Matriks Penjadwalan Sekolah',
        });
        currentBlock = null;
      };

      for (const period of dayPeriods) {
        if (period.isBreak) {
          flushBlock();
          continue;
        }
        const entry = params.config.cells[buildTimetableCellKey(day, period.periodNo, rombel)];
        if (!entry || entry.kind !== 'lesson' || !entry.subjectId || !entry.teacherUid) {
          flushBlock();
          continue;
        }

        if (
          currentBlock &&
          currentBlock.subjectId === entry.subjectId &&
          currentBlock.teacherUid === entry.teacherUid &&
          currentBlock.endTime === period.startTime
        ) {
          currentBlock.endTime = period.endTime;
          currentBlock.lastPeriodNo = period.periodNo;
        } else {
          flushBlock();
          currentBlock = {
            subjectId: entry.subjectId,
            teacherUid: entry.teacherUid,
            teacherName: entry.teacherName || entry.teacherUid,
            startTime: period.startTime,
            endTime: period.endTime,
            lastPeriodNo: period.periodNo,
          };
        }
      }
      flushBlock();
    }
  }

  return results;
}

// ============================================================
// Multi-Sheet Excel Export (matches Reference Workbook structure)
// ============================================================

export async function exportTimetableToExcelFile(params: {
  config: SchoolTimetableConfig;
  school: SchoolProfile;
  subjects: ReadonlyArray<SubjectInfo>;
  rombels: ReadonlyArray<RombelId>;
  teachers: ReadonlyArray<TimetableTeacherDirectoryItem>;
  subjectCodeMap: Record<string, string>;
  teacherCodeMap: Record<string, number>;
  focusTeacherUid?: string;
}): Promise<void> {
  const { XLSX } = await import('./xlsxLibrary');
  const wb = XLSX.utils.book_new();
  const subjectMap = new Map(params.subjects.map((s) => [s.id, s]));

  // Sheet 1: Jadwal Induk (all classes × 6 days)
  const indukRows: Array<Array<string | number>> = [
    [`JADWAL PELAJARAN ${params.school.schoolName.toUpperCase()}`],
    [`TAHUN PELAJARAN ${params.config.academicYear} — SEMESTER ${params.config.semester}`],
    [],
  ];
  for (const day of params.config.activeDays) {
    indukRows.push([getTimetableDayLabel(day).toUpperCase()]);
    indukRows.push(['No', 'Waktu', ...params.rombels]);
    for (const p of getEffectiveTimetablePeriods(params.config, day)) {
      const timeRange = `${p.startTime}-${p.endTime}`;
      if (p.isBreak) {
        indukRows.push([p.periodNo, timeRange, ...params.rombels.map(() => p.label || 'ISTIRAHAT')]);
      } else {
        indukRows.push([
          p.periodNo,
          timeRange,
          ...params.rombels.map((r) =>
            formatCompactTimetableCode(
              params.config.cells[buildTimetableCellKey(day, p.periodNo, r)],
              params.subjectCodeMap,
              params.teacherCodeMap,
            ),
          ),
        ]);
      }
    }
    indukRows.push([]);
  }
  const wsInduk = XLSX.utils.aoa_to_sheet(indukRows);
  XLSX.utils.book_append_sheet(wb, wsInduk, 'JADWAL INDUK');

  // Sheet 2: Pembagian Jam
  const pembagianRows: Array<Array<string | number>> = [
    [`PEMBAGIAN JAM MENGAJAR — ${params.school.schoolName.toUpperCase()}`],
    [`TAHUN PELAJARAN ${params.config.academicYear} — SEMESTER ${params.config.semester}`],
    [],
    ['Kode Guru', 'Nama Guru', 'Mata Pelajaran', ...params.rombels, 'Jumlah JP'],
  ];
  for (const row of params.config.teacherLoads) {
    const sub = subjectMap.get(row.subjectId);
    const total = params.rombels.reduce((acc, r) => acc + (row.hoursByRombel?.[r] || 0), 0);
    pembagianRows.push([
      params.teacherCodeMap[row.teacherUid] || '-',
      row.teacherName,
      sub?.name || row.subjectId,
      ...params.rombels.map((r) => row.hoursByRombel?.[r] || ''),
      total,
    ]);
  }
  const wsPembagian = XLSX.utils.aoa_to_sheet(pembagianRows);
  XLSX.utils.book_append_sheet(wb, wsPembagian, 'PEMBAGIAN JAM');

  // Sheet 3: Jadwal Per Guru (either focused teacher or all teachers with scheduled hours)
  const targetTeachers = params.focusTeacherUid
    ? params.teachers.filter((t) => t.uid === params.focusTeacherUid)
    : params.teachers;
  const guruRows: Array<Array<string | number>> = [
    [`JADWAL MENGAJAR GURU — ${params.school.schoolName.toUpperCase()}`],
    [`TAHUN PELAJARAN ${params.config.academicYear} — SEMESTER ${params.config.semester}`],
    [],
  ];
  for (const t of targetTeachers) {
    const view = buildTeacherPersonalScheduleView({
      config: params.config,
      teacherUid: t.uid,
      teacherName: t.name,
      teacherCode: t.code,
      subjects: params.subjects,
      rombels: params.rombels,
      subjectCodeMap: params.subjectCodeMap,
    });
    if (!params.focusTeacherUid && view.totalScheduledJp === 0 && view.totalAllocatedJp === 0) {
      continue;
    }
    guruRows.push([`Kode ${t.code} — ${t.name}`, `Total JP Terjadwal: ${view.totalScheduledJp}`]);
    guruRows.push(['Hari', 'Jam Ke', 'Waktu', 'Mata Pelajaran', 'Kelas']);
    for (const day of params.config.activeDays) {
      for (const slot of view.byDay[day]) {
        if (!slot.isBreak && slot.subjectName === '-') continue;
        guruRows.push([
          getTimetableDayLabel(day),
          slot.periodNo,
          slot.timeRange,
          slot.isBreak ? slot.breakLabel || 'ISTIRAHAT' : slot.subjectName,
          slot.rombel,
        ]);
      }
    }
    guruRows.push([]);
  }
  const wsGuru = XLSX.utils.aoa_to_sheet(guruRows);
  XLSX.utils.book_append_sheet(wb, wsGuru, 'JADWAL PER GURU');

  // Sheet 4: Kode Guru & Kode Mapel
  const legendRows: Array<Array<string | number>> = [
    ['KODE GURU', 'NAMA GURU', '', 'KODE MAPEL', 'MATA PELAJARAN', 'KODE SINGKAT'],
  ];
  const maxLen = Math.max(params.teachers.length, params.subjects.length);
  for (let i = 0; i < maxLen; i++) {
    const t = params.teachers[i];
    const s = params.subjects[i];
    legendRows.push([
      t ? t.code : '',
      t ? t.name : '',
      '',
      s ? params.subjectCodeMap[s.id] || '' : '',
      s ? s.name : '',
      s ? s.code : '',
    ]);
  }
  const wsLegend = XLSX.utils.aoa_to_sheet(legendRows);
  XLSX.utils.book_append_sheet(wb, wsLegend, 'KODE GURU & MAPEL');

  const safeYear = params.config.academicYear.replace(/[^a-zA-Z0-9]/g, '-');
  const suffix = params.focusTeacherUid ? '_Guru' : '_Sekolah';
  const filename = `Jadwal_Pelajaran${suffix}_${safeYear}_Sem${params.config.semester}.xlsx`;
  XLSX.writeFile(wb, filename);
}
