import type {
  RombelId,
  ScheduleCancellation,
  ScheduleSubstitution,
  SchoolTimetableConfig,
  SubjectInfo,
  TeacherAvailabilityProfile,
  TeachingAssignment,
  TimetableCellEntry,
  TimetableDay,
  TimetablePeriodSlot,
  TimetablePublicationStatus,
  TimetableRoom,
} from '../types/rapor';
import {
  buildTimetableCellKey,
  getTimetableDayLabel,
  parseTimetableCellKey,
  type TimetableTeacherDirectoryItem,
} from './timetable';

// ============================================================
// 1. TIME INTERVAL & PERIOD HELPERS
// ============================================================

export function parseTimeToMinutes(hhmm?: string): number | null {
  if (!hhmm || typeof hhmm !== 'string') return null;
  const match = hhmm.trim().match(/^(\d{1,2})[:.](\d{2})$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return null;
  }
  return hours * 60 + minutes;
}

/**
 * Returns true when half-open intervals [aStart, aEnd) and [bStart, bEnd) overlap.
 * Adjacent intervals (e.g., 07:00-07:35 and 07:35-08:10) do NOT overlap.
 */
export function intervalsOverlap(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number,
): boolean {
  if (aEnd <= aStart || bEnd <= bStart) return false;
  return aStart < bEnd && bStart < aEnd;
}

export function getEffectivePeriodsForDay(
  config: SchoolTimetableConfig,
  day: TimetableDay,
): TimetablePeriodSlot[] {
  const override = config.dayPeriodOverrides?.[day];
  if (Array.isArray(override) && override.length > 0) {
    return override;
  }
  return config.periods;
}

export function resolveCellTimeRange(
  config: SchoolTimetableConfig,
  day: TimetableDay,
  periodNo: number,
  cell?: TimetableCellEntry | null,
): {
  startTime: string;
  endTime: string;
  startMinutes: number;
  endMinutes: number;
  durationMinutes: number;
} {
  const periods = getEffectivePeriodsForDay(config, day);
  const slot = periods.find((p) => p.periodNo === periodNo);
  const startTime = cell?.startTimeOverride?.trim() || slot?.startTime || '07:00';
  const endTime = cell?.endTimeOverride?.trim() || slot?.endTime || '07:35';
  const startMin = parseTimeToMinutes(startTime) ?? 420;
  const endMin = parseTimeToMinutes(endTime) ?? startMin + 35;
  return {
    startTime,
    endTime,
    startMinutes: startMin,
    endMinutes: endMin,
    durationMinutes: Math.max(0, endMin - startMin),
  };
}

export function getDefaultSchoolRooms(rombels: ReadonlyArray<RombelId>): TimetableRoom[] {
  const rooms: TimetableRoom[] = rombels.map((r) => ({
    id: `room_${r.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
    code: `R-${r}`,
    name: `Ruang Kelas ${r}`,
    type: 'classroom',
    capacity: 32,
    defaultRombel: r,
    allowConcurrentUse: false,
    isActive: true,
  }));

  rooms.push(
    {
      id: 'room_lab_komputer',
      code: 'LAB-KOM',
      name: 'Lab Komputer / Multimedia',
      type: 'lab',
      capacity: 32,
      allowConcurrentUse: false,
      isActive: true,
    },
    {
      id: 'room_perpustakaan',
      code: 'PERPUS',
      name: 'Perpustakaan Sekolah',
      type: 'library',
      capacity: 36,
      allowConcurrentUse: false,
      isActive: true,
    },
    {
      id: 'room_lapangan',
      code: 'LAP-OR',
      name: 'Lapangan Olahraga',
      type: 'field',
      capacity: 80,
      allowConcurrentUse: true,
      isActive: true,
    },
  );
  return rooms;
}

export function getEffectiveRooms(
  config: SchoolTimetableConfig,
  rombels: ReadonlyArray<RombelId>,
): TimetableRoom[] {
  if (config.rooms && config.rooms.length > 0) return config.rooms;
  return getDefaultSchoolRooms(rombels);
}

export function resolveCellRoom(
  cell: TimetableCellEntry,
  rombel: RombelId,
  rooms: ReadonlyArray<TimetableRoom>,
): TimetableRoom | null {
  if (cell.roomId) {
    return rooms.find((r) => r.id === cell.roomId) || null;
  }
  return rooms.find((r) => r.defaultRombel === rombel && r.isActive) || null;
}

// ============================================================
// 2. PUBLICATION STATUS HELPERS
// ============================================================

export const TIMETABLE_STATUS_LABELS: Record<TimetablePublicationStatus, string> = {
  draft: 'Draft',
  review: 'Dalam Pemeriksaan',
  valid: 'Tervalidasi',
  published: 'Dipublikasikan',
  revised: 'Direvisi (Aktif)',
  archived: 'Diarsipkan',
};

export function getEffectiveTimetableStatus(
  config: SchoolTimetableConfig,
): TimetablePublicationStatus {
  if (config.status) return config.status;
  // Backward compatibility: existing timetables saved before status field exist
  return Object.keys(config.cells || {}).length > 0 ? 'published' : 'draft';
}

export function isTimetablePublishedForTeachers(config: SchoolTimetableConfig): boolean {
  const status = getEffectiveTimetableStatus(config);
  return status === 'published' || status === 'revised';
}

// ============================================================
// 3. SCHEDULE VALIDATION ENGINE
// ============================================================

export type ValidationSeverity = 'invalid' | 'warning';

export type ValidationIssueCode =
  | 'teacher_conflict'
  | 'rombel_conflict'
  | 'room_conflict'
  | 'assignment_mismatch'
  | 'teacher_unavailable'
  | 'teacher_preference'
  | 'allocation_mismatch'
  | 'invalid_time_range';

export interface ConflictingScheduleRecord {
  cellKey: string;
  day: TimetableDay;
  periodNo: number;
  timeRange: string;
  rombel: RombelId;
  subjectId: string;
  subjectName: string;
  teacherUid: string;
  teacherName: string;
  roomName?: string;
}

export interface ScheduleValidationIssue {
  id: string;
  code: ValidationIssueCode;
  severity: ValidationSeverity;
  title: string;
  detail: string;
  day?: TimetableDay;
  timeRange?: string;
  cellKeys: string[];
  records: ConflictingScheduleRecord[];
}

export interface ScheduleValidationResult {
  status: 'valid' | 'warning' | 'invalid';
  issues: ScheduleValidationIssue[];
  invalidCount: number;
  warningCount: number;
  invalidCellKeys: Set<string>;
  warningCellKeys: Set<string>;
}

interface IndexedLessonSlot {
  cellKey: string;
  day: TimetableDay;
  periodNo: number;
  rombel: RombelId;
  cell: TimetableCellEntry;
  subjectId: string;
  subjectName: string;
  teacherUid: string;
  teacherName: string;
  roomId?: string;
  roomName?: string;
  allowConcurrentRoom: boolean;
  startTime: string;
  endTime: string;
  startMinutes: number;
  endMinutes: number;
}

function classifyTimeOfDay(startMinutes: number): 'morning' | 'midday' | 'afternoon' {
  if (startMinutes < 10 * 60) return 'morning'; // < 10:00
  if (startMinutes < 13 * 60) return 'midday'; // 10:00 - 12:59
  return 'afternoon'; // >= 13:00
}

export function validateTimetableSchedule(params: {
  config: SchoolTimetableConfig;
  rombels: ReadonlyArray<RombelId>;
  subjects: ReadonlyArray<SubjectInfo>;
  assignments?: ReadonlyArray<TeachingAssignment>;
  strictAssignmentValidation?: boolean;
}): ScheduleValidationResult {
  const { config, rombels, subjects, assignments = [], strictAssignmentValidation = false } =
    params;

  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const rooms = getEffectiveRooms(config, rombels);
  const rombelSet = new Set(rombels);
  const activeAssignments = assignments.filter(
    (a) =>
      a.status === 'active' &&
      a.academicYear === config.academicYear &&
      a.semester === config.semester,
  );
  const hasActiveAssignments = activeAssignments.length > 0;

  const issues: ScheduleValidationIssue[] = [];
  const invalidCellKeys = new Set<string>();
  const warningCellKeys = new Set<string>();

  const slots: IndexedLessonSlot[] = [];

  for (const [cellKey, cell] of Object.entries(config.cells || {})) {
    if (!cell || cell.kind !== 'lesson' || !cell.teacherUid || !cell.subjectId) continue;
    const parsed = parseTimetableCellKey(cellKey);
    if (!parsed) continue;
    if (rombels.length > 0 && !rombelSet.has(parsed.rombel)) continue;

    const time = resolveCellTimeRange(config, parsed.day, parsed.periodNo, cell);
    const subjectName = subjectMap.get(cell.subjectId)?.name || cell.subjectId;
    const room = resolveCellRoom(cell, parsed.rombel, rooms);
    const roomName = cell.roomName || room?.name;

    if (time.endMinutes <= time.startMinutes) {
      issues.push({
        id: `time_${cellKey}`,
        code: 'invalid_time_range',
        severity: 'invalid',
        title: `Rentang waktu tidak valid (${parsed.rombel})`,
        detail: `${getTimetableDayLabel(parsed.day)} Jam ke-${parsed.periodNo}: jam selesai (${time.endTime}) harus lebih besar dari jam mulai (${time.startTime}).`,
        day: parsed.day,
        timeRange: `${time.startTime}–${time.endTime}`,
        cellKeys: [cellKey],
        records: [
          {
            cellKey,
            day: parsed.day,
            periodNo: parsed.periodNo,
            timeRange: `${time.startTime}–${time.endTime}`,
            rombel: parsed.rombel,
            subjectId: cell.subjectId,
            subjectName,
            teacherUid: cell.teacherUid,
            teacherName: cell.teacherName || cell.teacherUid,
            roomName,
          },
        ],
      });
      invalidCellKeys.add(cellKey);
    }

    slots.push({
      cellKey,
      day: parsed.day,
      periodNo: parsed.periodNo,
      rombel: parsed.rombel,
      cell,
      subjectId: cell.subjectId,
      subjectName,
      teacherUid: cell.teacherUid,
      teacherName: cell.teacherName || cell.teacherUid,
      roomId: room?.id || cell.roomId,
      roomName,
      allowConcurrentRoom: Boolean(room?.allowConcurrentUse),
      startTime: time.startTime,
      endTime: time.endTime,
      startMinutes: time.startMinutes,
      endMinutes: time.endMinutes,
    });
  }

  const toRecord = (s: IndexedLessonSlot): ConflictingScheduleRecord => ({
    cellKey: s.cellKey,
    day: s.day,
    periodNo: s.periodNo,
    timeRange: `${s.startTime}–${s.endTime}`,
    rombel: s.rombel,
    subjectId: s.subjectId,
    subjectName: s.subjectName,
    teacherUid: s.teacherUid,
    teacherName: s.teacherName,
    roomName: s.roomName,
  });

  // Group slots by day for O(n^2 per day) exact interval overlap checks
  const slotsByDay = new Map<TimetableDay, IndexedLessonSlot[]>();
  for (const s of slots) {
    const arr = slotsByDay.get(s.day) || [];
    arr.push(s);
    slotsByDay.set(s.day, arr);
  }

  const seenTeacherPairs = new Set<string>();
  const seenRombelPairs = new Set<string>();
  const seenRoomPairs = new Set<string>();

  for (const [day, daySlots] of slotsByDay.entries()) {
    const dayLabel = getTimetableDayLabel(day);
    for (let i = 0; i < daySlots.length; i++) {
      for (let j = i + 1; j < daySlots.length; j++) {
        const a = daySlots[i];
        const b = daySlots[j];
        if (!intervalsOverlap(a.startMinutes, a.endMinutes, b.startMinutes, b.endMinutes)) {
          continue;
        }
        const pairKey = [a.cellKey, b.cellKey].sort().join('|');

        // A. Teacher conflict
        if (a.teacherUid === b.teacherUid && !seenTeacherPairs.has(pairKey)) {
          seenTeacherPairs.add(pairKey);
          const timeRange =
            a.startTime === b.startTime && a.endTime === b.endTime
              ? `${a.startTime}–${a.endTime}`
              : `${a.startTime}–${a.endTime} vs ${b.startTime}–${b.endTime}`;
          issues.push({
            id: `teacher_${pairKey}`,
            code: 'teacher_conflict',
            severity: 'invalid',
            title: `Bentrok Guru: ${a.teacherName}`,
            detail: `${a.teacherName} dijadwalkan bersamaan pada ${dayLabel} (${timeRange}) di Kelas ${a.rombel} (${a.subjectName}) dan Kelas ${b.rombel} (${b.subjectName}).`,
            day,
            timeRange,
            cellKeys: [a.cellKey, b.cellKey],
            records: [toRecord(a), toRecord(b)],
          });
          invalidCellKeys.add(a.cellKey);
          invalidCellKeys.add(b.cellKey);
        }

        // B. Rombel conflict (different period keys whose time intervals overlap)
        if (a.rombel === b.rombel && !seenRombelPairs.has(pairKey)) {
          seenRombelPairs.add(pairKey);
          const timeRange = `${a.startTime}–${a.endTime} vs ${b.startTime}–${b.endTime}`;
          issues.push({
            id: `rombel_${pairKey}`,
            code: 'rombel_conflict',
            severity: 'invalid',
            title: `Bentrok Rombel: Kelas ${a.rombel}`,
            detail: `Kelas ${a.rombel} memiliki dua pembelajaran bertumpuk pada ${dayLabel} (${timeRange}): ${a.subjectName} (${a.teacherName}) dan ${b.subjectName} (${b.teacherName}).`,
            day,
            timeRange,
            cellKeys: [a.cellKey, b.cellKey],
            records: [toRecord(a), toRecord(b)],
          });
          invalidCellKeys.add(a.cellKey);
          invalidCellKeys.add(b.cellKey);
        }

        // C. Room conflict
        if (
          a.roomId &&
          b.roomId &&
          a.roomId === b.roomId &&
          !a.allowConcurrentRoom &&
          !b.allowConcurrentRoom &&
          a.rombel !== b.rombel &&
          !seenRoomPairs.has(pairKey)
        ) {
          seenRoomPairs.add(pairKey);
          const timeRange =
            a.startTime === b.startTime && a.endTime === b.endTime
              ? `${a.startTime}–${a.endTime}`
              : `${a.startTime}–${a.endTime} vs ${b.startTime}–${b.endTime}`;
          issues.push({
            id: `room_${pairKey}`,
            code: 'room_conflict',
            severity: 'invalid',
            title: `Bentrok Ruangan: ${a.roomName || a.roomId}`,
            detail: `Ruangan ${a.roomName || a.roomId} dipakai bersamaan pada ${dayLabel} (${timeRange}) oleh Kelas ${a.rombel} (${a.subjectName}) dan Kelas ${b.rombel} (${b.subjectName}).`,
            day,
            timeRange,
            cellKeys: [a.cellKey, b.cellKey],
            records: [toRecord(a), toRecord(b)],
          });
          invalidCellKeys.add(a.cellKey);
          invalidCellKeys.add(b.cellKey);
        }
      }
    }
  }

  // D. Assignment validation & Teacher availability (hard + soft)
  const teacherDailyCounts = new Map<string, IndexedLessonSlot[]>();

  for (const s of slots) {
    const dailyKey = `${s.teacherUid}_${s.day}`;
    const dailyArr = teacherDailyCounts.get(dailyKey) || [];
    dailyArr.push(s);
    teacherDailyCounts.set(dailyKey, dailyArr);

    // Assignment check (when active assignments exist in the school)
    if (hasActiveAssignments) {
      const matchedAssignment = activeAssignments.find(
        (a) =>
          a.teacherUid === s.teacherUid &&
          a.subjectId === s.subjectId &&
          a.rombel === s.rombel,
      );
      if (!matchedAssignment) {
        const sev: ValidationSeverity = strictAssignmentValidation ? 'invalid' : 'warning';
        issues.push({
          id: `assign_${s.cellKey}`,
          code: 'assignment_mismatch',
          severity: sev,
          title: `Penugasan Belum Cocok: ${s.teacherName} · ${s.subjectName} (${s.rombel})`,
          detail: `${s.teacherName} belum memiliki Penugasan Guru aktif untuk ${s.subjectName} di Kelas ${s.rombel} pada TA ${config.academicYear} Semester ${config.semester}.`,
          day: s.day,
          timeRange: `${s.startTime}–${s.endTime}`,
          cellKeys: [s.cellKey],
          records: [toRecord(s)],
        });
        if (sev === 'invalid') invalidCellKeys.add(s.cellKey);
        else warningCellKeys.add(s.cellKey);
      }
    }

    // Teacher availability check
    const avail: TeacherAvailabilityProfile | undefined =
      config.teacherAvailability?.[s.teacherUid];
    if (avail) {
      const dayAllowed =
        !avail.availableDays ||
        avail.availableDays.length === 0 ||
        avail.availableDays.includes(s.day);
      const slotBlocked = (avail.unavailableSlots || []).includes(`${s.day}_${s.periodNo}`);

      if (!dayAllowed || slotBlocked) {
        issues.push({
          id: `unavail_${s.cellKey}`,
          code: 'teacher_unavailable',
          severity: 'invalid',
          title: `Guru Tidak Tersedia: ${s.teacherName}`,
          detail: `${s.teacherName} ditandai tidak tersedia mengajar pada ${getTimetableDayLabel(s.day)} Jam ke-${s.periodNo} (${s.startTime}–${s.endTime}) di Kelas ${s.rombel}.`,
          day: s.day,
          timeRange: `${s.startTime}–${s.endTime}`,
          cellKeys: [s.cellKey],
          records: [toRecord(s)],
        });
        invalidCellKeys.add(s.cellKey);
      } else if (
        avail.preferredTimeOfDay &&
        avail.preferredTimeOfDay !== 'any' &&
        classifyTimeOfDay(s.startMinutes) !== avail.preferredTimeOfDay
      ) {
        const prefLabel =
          avail.preferredTimeOfDay === 'morning'
            ? 'Pagi (< 10:00)'
            : avail.preferredTimeOfDay === 'midday'
              ? 'Siang (10:00–13:00)'
              : 'Sore (>= 13:00)';
        issues.push({
          id: `pref_time_${s.cellKey}`,
          code: 'teacher_preference',
          severity: 'warning',
          title: `Preferensi Waktu Guru: ${s.teacherName}`,
          detail: `${s.teacherName} memilih preferensi ${prefLabel}, tetapi dijadwalkan pukul ${s.startTime}–${s.endTime} (${getTimetableDayLabel(s.day)}, Kelas ${s.rombel}).`,
          day: s.day,
          timeRange: `${s.startTime}–${s.endTime}`,
          cellKeys: [s.cellKey],
          records: [toRecord(s)],
        });
        warningCellKeys.add(s.cellKey);
      }
    }
  }

  // Soft constraint: maxDailyJp per teacher
  for (const [, dailySlots] of teacherDailyCounts.entries()) {
    const first = dailySlots[0];
    if (!first) continue;
    const avail = config.teacherAvailability?.[first.teacherUid];
    if (avail?.maxDailyJp && avail.maxDailyJp > 0 && dailySlots.length > avail.maxDailyJp) {
      const keys = dailySlots.map((d) => d.cellKey);
      issues.push({
        id: `max_daily_${first.teacherUid}_${first.day}`,
        code: 'teacher_preference',
        severity: 'warning',
        title: `Batas JP Harian Terlampaui: ${first.teacherName}`,
        detail: `${first.teacherName} dijadwalkan ${dailySlots.length} JP pada ${getTimetableDayLabel(first.day)} (melebihi batas harian ${avail.maxDailyJp} JP).`,
        day: first.day,
        cellKeys: keys,
        records: dailySlots.map(toRecord),
      });
      keys.forEach((k) => warningCellKeys.add(k));
    }
  }

  // E. Allocation mismatch warnings (Teacher Load vs Scheduled)
  const scheduledByLoad = new Map<string, number>();
  for (const s of slots) {
    const key = `${s.teacherUid}__${s.subjectId}__${s.rombel}`;
    scheduledByLoad.set(key, (scheduledByLoad.get(key) || 0) + 1);
  }
  for (const load of config.teacherLoads || []) {
    const subName = subjectMap.get(load.subjectId)?.name || load.subjectId;
    for (const r of rombels) {
      const target = load.hoursByRombel[r] || 0;
      if (target <= 0) continue;
      const actual = scheduledByLoad.get(`${load.teacherUid}__${load.subjectId}__${r}`) || 0;
      if (actual > target) {
        issues.push({
          id: `alloc_over_${load.id}_${r}`,
          code: 'allocation_mismatch',
          severity: 'warning',
          title: `Kelebihan Alokasi JP: ${load.teacherName} (${subName} · ${r})`,
          detail: `Terjadwal ${actual} JP di Kelas ${r}, melebihi alokasi pembagian jam (${target} JP/pekan).`,
          cellKeys: [],
          records: [],
        });
      }
    }
  }

  const invalidCount = issues.filter((i) => i.severity === 'invalid').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const status: ScheduleValidationResult['status'] =
    invalidCount > 0 ? 'invalid' : warningCount > 0 ? 'warning' : 'valid';

  return {
    status,
    issues,
    invalidCount,
    warningCount,
    invalidCellKeys,
    warningCellKeys,
  };
}

/**
 * Simulates placing one or more consecutive period slots and validates them BEFORE saving.
 */
export function validateCandidatePlacement(params: {
  config: SchoolTimetableConfig;
  rombels: ReadonlyArray<RombelId>;
  subjects: ReadonlyArray<SubjectInfo>;
  assignments?: ReadonlyArray<TeachingAssignment>;
  day: TimetableDay;
  periodNos: number[];
  rombel: RombelId;
  entry: TimetableCellEntry;
  strictAssignmentValidation?: boolean;
}): ScheduleValidationResult {
  const nextCells: Record<string, TimetableCellEntry> = { ...params.config.cells };
  const candidateKeys = new Set<string>();
  for (const pNo of params.periodNos) {
    const k = buildTimetableCellKey(params.day, pNo, params.rombel);
    nextCells[k] = params.entry;
    candidateKeys.add(k);
  }

  const full = validateTimetableSchedule({
    config: { ...params.config, cells: nextCells },
    rombels: params.rombels,
    subjects: params.subjects,
    assignments: params.assignments,
    strictAssignmentValidation: params.strictAssignmentValidation,
  });

  // Return issues specifically touching any of the candidate keys (plus global allocation warnings for that pair)
  const relevantIssues = full.issues.filter(
    (issue) =>
      issue.cellKeys.some((k) => candidateKeys.has(k)) ||
      (issue.code === 'allocation_mismatch' &&
        params.entry.teacherUid &&
        params.entry.subjectId &&
        issue.detail.includes(`Kelas ${params.rombel}`)),
  );
  const invalidCount = relevantIssues.filter((i) => i.severity === 'invalid').length;
  const warningCount = relevantIssues.filter((i) => i.severity === 'warning').length;

  return {
    status: invalidCount > 0 ? 'invalid' : warningCount > 0 ? 'warning' : 'valid',
    issues: relevantIssues,
    invalidCount,
    warningCount,
    invalidCellKeys: new Set(
      relevantIssues.filter((i) => i.severity === 'invalid').flatMap((i) => i.cellKeys),
    ),
    warningCellKeys: new Set(
      relevantIssues.filter((i) => i.severity === 'warning').flatMap((i) => i.cellKeys),
    ),
  };
}

// ============================================================
// 4. COPY SCHEDULE WITH CONFLICT PREVIEW
// ============================================================

export interface CopySchedulePreviewItem {
  cellKey: string;
  day: TimetableDay;
  periodNo: number;
  rombel: RombelId;
  entry: TimetableCellEntry;
  willOverwriteExisting: boolean;
  conflicts: ScheduleValidationIssue[];
}

export interface CopySchedulePreview {
  items: CopySchedulePreviewItem[];
  validCount: number;
  conflictCount: number;
  overwriteCount: number;
}

export function previewCopySchedule(params: {
  sourceConfig: SchoolTimetableConfig;
  targetConfig: SchoolTimetableConfig;
  mode: 'rombel_to_rombel' | 'period_to_period';
  sourceRombel?: RombelId;
  targetRombel?: RombelId;
  rombels: ReadonlyArray<RombelId>;
  subjects: ReadonlyArray<SubjectInfo>;
  assignments?: ReadonlyArray<TeachingAssignment>;
}): CopySchedulePreview {
  const { sourceConfig, targetConfig, mode, sourceRombel, targetRombel, rombels, subjects, assignments } =
    params;

  const candidateMap = new Map<string, { day: TimetableDay; periodNo: number; rombel: RombelId; entry: TimetableCellEntry }>();

  for (const [key, cell] of Object.entries(sourceConfig.cells || {})) {
    const parsed = parseTimetableCellKey(key);
    if (!parsed) continue;
    if (mode === 'rombel_to_rombel') {
      if (!sourceRombel || !targetRombel || parsed.rombel !== sourceRombel) continue;
      const destKey = buildTimetableCellKey(parsed.day, parsed.periodNo, targetRombel);
      candidateMap.set(destKey, {
        day: parsed.day,
        periodNo: parsed.periodNo,
        rombel: targetRombel,
        entry: { ...cell, roomId: undefined, roomName: undefined },
      });
    } else {
      if (rombels.length > 0 && !rombels.includes(parsed.rombel)) continue;
      candidateMap.set(key, {
        day: parsed.day,
        periodNo: parsed.periodNo,
        rombel: parsed.rombel,
        entry: { ...cell },
      });
    }
  }

  // Merge all candidates into a temporary target config to check conflicts globally
  const simulatedCells: Record<string, TimetableCellEntry> = { ...targetConfig.cells };
  for (const [destKey, item] of candidateMap.entries()) {
    simulatedCells[destKey] = item.entry;
  }

  const validation = validateTimetableSchedule({
    config: { ...targetConfig, cells: simulatedCells },
    rombels,
    subjects,
    assignments,
  });

  const items: CopySchedulePreviewItem[] = [];
  let validCount = 0;
  let conflictCount = 0;
  let overwriteCount = 0;

  for (const [destKey, item] of candidateMap.entries()) {
    const willOverwriteExisting = Boolean(targetConfig.cells[destKey]);
    const itemConflicts = validation.issues.filter(
      (issue) => issue.severity === 'invalid' && issue.cellKeys.includes(destKey),
    );
    if (willOverwriteExisting) overwriteCount++;
    if (itemConflicts.length > 0) conflictCount++;
    else validCount++;

    items.push({
      cellKey: destKey,
      day: item.day,
      periodNo: item.periodNo,
      rombel: item.rombel,
      entry: item.entry,
      willOverwriteExisting,
      conflicts: itemConflicts,
    });
  }

  items.sort((a, b) => a.day - b.day || a.periodNo - b.periodNo || a.rombel.localeCompare(b.rombel));

  return { items, validCount, conflictCount, overwriteCount };
}

export function applyCopySchedulePreview(
  targetConfig: SchoolTimetableConfig,
  preview: CopySchedulePreview,
  strategy: 'valid_only' | 'overwrite_all',
): { nextConfig: SchoolTimetableConfig; appliedCount: number } {
  const nextCells = { ...targetConfig.cells };
  let appliedCount = 0;
  for (const item of preview.items) {
    if (strategy === 'valid_only' && item.conflicts.length > 0) continue;
    nextCells[item.cellKey] = item.entry;
    appliedCount++;
  }
  return {
    nextConfig: { ...targetConfig, cells: nextCells },
    appliedCount,
  };
}

// ============================================================
// 5. SCHEDULE OPTIMIZATION ASSISTANT
// ============================================================

export interface ScheduleOptimizationRecommendation {
  id: string;
  cellKey: string;
  day: TimetableDay;
  periodNo: number;
  timeRange: string;
  rombel: RombelId;
  subjectId: string;
  subjectName: string;
  teacherUid: string;
  teacherName: string;
  roomId?: string;
  roomName?: string;
  score: number;
  reason: string;
}

export interface ScheduleOptimizationReport {
  currentScore: number;
  projectedScore: number;
  unscheduledBefore: number;
  unscheduledAfter: number;
  recommendations: ScheduleOptimizationRecommendation[];
}

function computeScheduleQualityScore(params: {
  config: SchoolTimetableConfig;
  rombels: ReadonlyArray<RombelId>;
  subjects: ReadonlyArray<SubjectInfo>;
  unscheduledJp: number;
  totalTargetJp: number;
}): number {
  const { config, rombels, subjects, unscheduledJp, totalTargetJp } = params;
  const validation = validateTimetableSchedule({ config, rombels, subjects });

  // Count teacher idle gaps across days
  let gapCount = 0;
  const teacherDayPeriods = new Map<string, number[]>();
  for (const [key, cell] of Object.entries(config.cells || {})) {
    if (cell.kind !== 'lesson' || !cell.teacherUid) continue;
    const parsed = parseTimetableCellKey(key);
    if (!parsed) continue;
    const mapKey = `${cell.teacherUid}_${parsed.day}`;
    const arr = teacherDayPeriods.get(mapKey) || [];
    arr.push(parsed.periodNo);
    teacherDayPeriods.set(mapKey, arr);
  }
  const lessonPeriodOrder = config.periods
    .filter((p) => !p.isBreak)
    .map((p) => p.periodNo);
  for (const pList of teacherDayPeriods.values()) {
    const indices = pList
      .map((p) => lessonPeriodOrder.indexOf(p))
      .filter((idx) => idx >= 0)
      .sort((a, b) => a - b);
    for (let i = 1; i < indices.length; i++) {
      const diff = indices[i] - indices[i - 1] - 1;
      if (diff > 0) gapCount += diff;
    }
  }

  const coverageScore =
    totalTargetJp > 0
      ? Math.round(((totalTargetJp - unscheduledJp) / totalTargetJp) * 60)
      : 60;
  const conflictPenalty = Math.min(35, validation.invalidCount * 10);
  const warningPenalty = Math.min(15, validation.warningCount * 2);
  const gapPenalty = Math.min(15, gapCount);

  return Math.max(0, Math.min(100, coverageScore + 40 - conflictPenalty - warningPenalty - gapPenalty));
}

export function generateScheduleOptimizationRecommendations(params: {
  config: SchoolTimetableConfig;
  rombels: ReadonlyArray<RombelId>;
  subjects: ReadonlyArray<SubjectInfo>;
  maxRecommendations?: number;
}): ScheduleOptimizationReport {
  const { config, rombels, subjects, maxRecommendations = 40 } = params;
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const rooms = getEffectiveRooms(config, rombels);
  const lessonPeriods = config.periods.filter((p) => !p.isBreak && p.isActive !== false);

  // Determine unscheduled JP tasks from teacherLoads
  const scheduledMap = new Map<string, number>();
  for (const [key, cell] of Object.entries(config.cells || {})) {
    if (cell.kind !== 'lesson' || !cell.teacherUid || !cell.subjectId) continue;
    const parsed = parseTimetableCellKey(key);
    if (!parsed) continue;
    const k = `${cell.teacherUid}__${cell.subjectId}__${parsed.rombel}`;
    scheduledMap.set(k, (scheduledMap.get(k) || 0) + 1);
  }

  interface PendingTask {
    teacherUid: string;
    teacherName: string;
    subjectId: string;
    subjectName: string;
    rombel: RombelId;
    remaining: number;
  }

  const tasks: PendingTask[] = [];
  let totalTargetJp = 0;
  let unscheduledBefore = 0;

  for (const load of config.teacherLoads || []) {
    for (const r of rombels) {
      const target = load.hoursByRombel[r] || 0;
      if (target <= 0) continue;
      totalTargetJp += target;
      const done = scheduledMap.get(`${load.teacherUid}__${load.subjectId}__${r}`) || 0;
      const remaining = Math.max(0, target - done);
      if (remaining > 0) {
        unscheduledBefore += remaining;
        tasks.push({
          teacherUid: load.teacherUid,
          teacherName: load.teacherName,
          subjectId: load.subjectId,
          subjectName: subjectMap.get(load.subjectId)?.name || load.subjectId,
          rombel: r,
          remaining,
        });
      }
    }
  }

  // Sort hardest tasks first (most remaining JP first)
  tasks.sort((a, b) => b.remaining - a.remaining);

  const currentScore = computeScheduleQualityScore({
    config,
    rombels,
    subjects,
    unscheduledJp: unscheduledBefore,
    totalTargetJp,
  });

  const workingCells: Record<string, TimetableCellEntry> = { ...config.cells };
  const recommendations: ScheduleOptimizationRecommendation[] = [];

  for (const task of tasks) {
    let left = task.remaining;
    const avail = config.teacherAvailability?.[task.teacherUid];
    const defaultRoom = rooms.find((r) => r.defaultRombel === task.rombel && r.isActive);

    while (left > 0 && recommendations.length < maxRecommendations) {
      let bestCandidate: {
        day: TimetableDay;
        period: TimetablePeriodSlot;
        cellKey: string;
        score: number;
        reasons: string[];
      } | null = null;

      for (const day of config.activeDays) {
        if (avail?.availableDays && avail.availableDays.length > 0 && !avail.availableDays.includes(day)) {
          continue;
        }
        const dayPeriods = getEffectivePeriodsForDay(config, day).filter(
          (p) => !p.isBreak && p.isActive !== false,
        );
        const periodsToScan = dayPeriods.length > 0 ? dayPeriods : lessonPeriods;

        // Track teacher's daily load & same-subject count in this rombel on this day
        let teacherDailyJp = 0;
        let sameSubjectInClassToday = 0;
        const teacherPeriodsToday = new Set<number>();

        for (const [k, c] of Object.entries(workingCells)) {
          if (c.kind !== 'lesson') continue;
          const p = parseTimetableCellKey(k);
          if (!p || p.day !== day) continue;
          if (c.teacherUid === task.teacherUid) {
            teacherDailyJp++;
            teacherPeriodsToday.add(p.periodNo);
          }
          if (p.rombel === task.rombel && c.subjectId === task.subjectId) {
            sameSubjectInClassToday++;
          }
        }

        for (const period of periodsToScan) {
          const cellKey = buildTimetableCellKey(day, period.periodNo, task.rombel);
          if (workingCells[cellKey]) continue; // Rombel already occupied
          if (avail?.unavailableSlots?.includes(`${day}_${period.periodNo}`)) continue;

          // Hard check: teacher not busy in any overlapping period on this day
          const candStart = parseTimeToMinutes(period.startTime) ?? 420;
          const candEnd = parseTimeToMinutes(period.endTime) ?? candStart + 35;

          let hasHardConflict = false;
          for (const [k, c] of Object.entries(workingCells)) {
            if (c.kind !== 'lesson') continue;
            const p = parseTimetableCellKey(k);
            if (!p || p.day !== day) continue;
            const t = resolveCellTimeRange(config, day, p.periodNo, c);
            if (!intervalsOverlap(candStart, candEnd, t.startMinutes, t.endMinutes)) continue;
            if (c.teacherUid === task.teacherUid) {
              hasHardConflict = true;
              break;
            }
            if (
              defaultRoom &&
              !defaultRoom.allowConcurrentUse &&
              (c.roomId === defaultRoom.id ||
                (!c.roomId && rooms.find((rm) => rm.defaultRombel === p.rombel)?.id === defaultRoom.id))
            ) {
              hasHardConflict = true;
              break;
            }
          }
          if (hasHardConflict) continue;

          // Score soft constraints
          let score = 70;
          const reasons: string[] = ['Slot bebas bentrok'];

          // Prefer adjacent to same teacher's existing lesson today (reduces idle gaps)
          if (teacherPeriodsToday.has(period.periodNo - 1) || teacherPeriodsToday.has(period.periodNo + 1)) {
            score += 14;
            reasons.push('berdekatan dengan jam guru (minim jeda kosong)');
          }

          // Balance daily load
          if (avail?.maxDailyJp && teacherDailyJp >= avail.maxDailyJp) {
            score -= 22;
          } else if (teacherDailyJp <= 4) {
            score += 8;
            reasons.push('beban harian seimbang');
          }

          // Prefer <= 2 JP same subject per class per day
          if (sameSubjectInClassToday === 0) {
            score += 6;
          } else if (sameSubjectInClassToday === 1) {
            score += 4;
            reasons.push('blok 2 JP seimbang');
          } else {
            score -= 18;
          }

          // Time-of-day preference
          if (avail?.preferredTimeOfDay && avail.preferredTimeOfDay !== 'any') {
            if (classifyTimeOfDay(candStart) === avail.preferredTimeOfDay) {
              score += 10;
              reasons.push('sesuai preferensi waktu guru');
            } else {
              score -= 10;
            }
          }

          // Preferred day
          if (avail?.preferredDays && avail.preferredDays.includes(day)) {
            score += 8;
            reasons.push('hari pilihan guru');
          }

          if (!bestCandidate || score > bestCandidate.score) {
            bestCandidate = { day, period, cellKey, score, reasons };
          }
        }
      }

      if (!bestCandidate) break;

      workingCells[bestCandidate.cellKey] = {
        kind: 'lesson',
        subjectId: task.subjectId,
        teacherUid: task.teacherUid,
        teacherName: task.teacherName,
        roomId: defaultRoom?.id,
        roomName: defaultRoom?.name,
      };
      recommendations.push({
        id: `opt_${bestCandidate.cellKey}_${task.teacherUid}`,
        cellKey: bestCandidate.cellKey,
        day: bestCandidate.day,
        periodNo: bestCandidate.period.periodNo,
        timeRange: `${bestCandidate.period.startTime}–${bestCandidate.period.endTime}`,
        rombel: task.rombel,
        subjectId: task.subjectId,
        subjectName: task.subjectName,
        teacherUid: task.teacherUid,
        teacherName: task.teacherName,
        roomId: defaultRoom?.id,
        roomName: defaultRoom?.name,
        score: Math.min(100, Math.max(0, bestCandidate.score)),
        reason: bestCandidate.reasons.join(', '),
      });
      left--;
    }
  }

  const unscheduledAfter = Math.max(0, unscheduledBefore - recommendations.length);
  const projectedScore = computeScheduleQualityScore({
    config: { ...config, cells: workingCells },
    rombels,
    subjects,
    unscheduledJp: unscheduledAfter,
    totalTargetJp,
  });

  return {
    currentScore,
    projectedScore,
    unscheduledBefore,
    unscheduledAfter,
    recommendations,
  };
}

// ============================================================
// 6. SCHEDULING DASHBOARD ANALYTICS & REPORTS
// ============================================================

export interface RoomUsageSummary {
  room: TimetableRoom;
  usedSlots: number;
  usedByRombels: RombelId[];
}

export interface SchedulingDashboardStats {
  totalTeachers: number;
  totalRombels: number;
  totalSubjects: number;
  totalRooms: number;
  totalScheduledSessions: number;
  totalTargetJp: number;
  incompleteSlots: number;
  invalidConflictsCount: number;
  warningCount: number;
  unscheduledTeachers: TimetableTeacherDirectoryItem[];
  publicationStatus: TimetablePublicationStatus;
  version: number;
  roomUsage: RoomUsageSummary[];
}

export function computeSchedulingDashboardStats(params: {
  config: SchoolTimetableConfig;
  rombels: ReadonlyArray<RombelId>;
  subjects: ReadonlyArray<SubjectInfo>;
  teachers: ReadonlyArray<TimetableTeacherDirectoryItem>;
  assignments?: ReadonlyArray<TeachingAssignment>;
}): SchedulingDashboardStats {
  const { config, rombels, subjects, teachers, assignments } = params;
  const rooms = getEffectiveRooms(config, rombels);
  const validation = validateTimetableSchedule({ config, rombels, subjects, assignments });

  let totalScheduledSessions = 0;
  const scheduledTeacherUids = new Set<string>();
  const roomUsageMap = new Map<string, { count: number; rombels: Set<RombelId> }>();

  for (const [key, cell] of Object.entries(config.cells || {})) {
    if (cell.kind !== 'lesson' || !cell.teacherUid || !cell.subjectId) continue;
    const parsed = parseTimetableCellKey(key);
    if (!parsed) continue;
    if (rombels.length > 0 && !rombels.includes(parsed.rombel)) continue;
    totalScheduledSessions++;
    scheduledTeacherUids.add(cell.teacherUid);

    const room = resolveCellRoom(cell, parsed.rombel, rooms);
    if (room) {
      const entry = roomUsageMap.get(room.id) || { count: 0, rombels: new Set<RombelId>() };
      entry.count++;
      entry.rombels.add(parsed.rombel);
      roomUsageMap.set(room.id, entry);
    }
  }

  let totalTargetJp = 0;
  for (const load of config.teacherLoads || []) {
    for (const r of rombels) {
      totalTargetJp += load.hoursByRombel[r] || 0;
    }
  }

  const unscheduledTeachers = teachers.filter((t) => !scheduledTeacherUids.has(t.uid));
  const roomUsage: RoomUsageSummary[] = rooms.map((room) => {
    const u = roomUsageMap.get(room.id);
    return {
      room,
      usedSlots: u?.count || 0,
      usedByRombels: Array.from(u?.rombels || []).sort(),
    };
  });

  return {
    totalTeachers: teachers.length,
    totalRombels: rombels.length,
    totalSubjects: subjects.length,
    totalRooms: rooms.filter((r) => r.isActive).length,
    totalScheduledSessions,
    totalTargetJp,
    incompleteSlots: Math.max(0, totalTargetJp - totalScheduledSessions),
    invalidConflictsCount: validation.invalidCount,
    warningCount: validation.warningCount,
    unscheduledTeachers,
    publicationStatus: getEffectiveTimetableStatus(config),
    version: config.version || 1,
    roomUsage,
  };
}

// ============================================================
// 7. SUBSTITUTION & CANCELLATION LOOKUP FOR SPECIFIC DATE
// ============================================================

export function findDateSlotAdjustments(params: {
  config: SchoolTimetableConfig;
  isoDate: string;
  day: TimetableDay;
  periodNo: number;
  rombel: RombelId;
}): {
  substitution?: ScheduleSubstitution;
  cancellation?: ScheduleCancellation;
} {
  const substitution = (params.config.substitutions || []).find(
    (s) =>
      s.status === 'approved' &&
      s.date === params.isoDate &&
      s.day === params.day &&
      s.periodNo === params.periodNo &&
      s.rombel === params.rombel,
  );
  const cancellation = (params.config.cancellations || []).find(
    (c) =>
      c.status === 'approved' &&
      c.date === params.isoDate &&
      c.day === params.day &&
      c.periodNo === params.periodNo &&
      c.rombel === params.rombel,
  );
  return { substitution, cancellation };
}

// ============================================================
// 8. SAFE CSV EXPORT (ROLE-SCOPED)
// ============================================================

function escapeCsvCell(value: string | number | undefined): string {
  const raw = String(value ?? '');
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildScheduleCsvContent(params: {
  config: SchoolTimetableConfig;
  subjects: ReadonlyArray<SubjectInfo>;
  rombels: ReadonlyArray<RombelId>;
  filterTeacherUid?: string;
}): string {
  const { config, subjects, rombels, filterTeacherUid } = params;
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const rooms = getEffectiveRooms(config, rombels);
  const lines: string[] = [
    ['Hari', 'Jam Ke', 'Waktu', 'Rombel', 'Mata Pelajaran', 'Guru Pengampu', 'Ruangan', 'Status'].map(
      escapeCsvCell,
    ).join(','),
  ];

  for (const day of config.activeDays) {
    const periods = getEffectivePeriodsForDay(config, day);
    for (const p of periods) {
      if (p.isBreak) continue;
      for (const r of rombels) {
        const key = buildTimetableCellKey(day, p.periodNo, r);
        const cell = config.cells[key];
        if (!cell || cell.kind !== 'lesson' || !cell.subjectId || !cell.teacherUid) continue;
        if (filterTeacherUid && cell.teacherUid !== filterTeacherUid) continue;
        const time = resolveCellTimeRange(config, day, p.periodNo, cell);
        const room = resolveCellRoom(cell, r, rooms);
        lines.push(
          [
            getTimetableDayLabel(day),
            p.periodNo,
            `${time.startTime}-${time.endTime}`,
            r,
            subjectMap.get(cell.subjectId)?.name || cell.subjectId,
            cell.teacherName || cell.teacherUid,
            cell.roomName || room?.name || '-',
            TIMETABLE_STATUS_LABELS[getEffectiveTimetableStatus(config)],
          ]
            .map(escapeCsvCell)
            .join(','),
        );
      }
    }
  }

  return `\uFEFF${lines.join('\r\n')}`;
}
