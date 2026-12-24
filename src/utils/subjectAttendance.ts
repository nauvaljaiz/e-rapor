import type {
  AttendanceAuditLog,
  DailyStudentAttendanceEntry,
  IsoWeekday,
  RombelId,
  Semester,
  Student,
  SubjectAttendanceSession,
  SubjectAttendanceSessionStatus,
  SubjectInfo,
  TeachingSchedule,
} from '../types/rapor';
import {
  isValidAttendanceDate,
  normalizeAttendanceStatus,
  sanitizeAttendanceRecords,
} from './attendance';
import { getIsoWeekdayFromDate, getIsoWeekdayLabel } from './attendanceAccess';
import {
  getGradeLevelFromRombel,
  isValidRombelId,
  sanitizeDocIdSegment,
  sanitizeSubjectId,
  sortStudentsAlphabetically,
} from './grading';

export function isValidScheduleTime(raw: unknown): raw is string {
  return typeof raw === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(raw.trim());
}

export function normalizeIsoWeekday(raw: unknown): IsoWeekday | null {
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isInteger(num) || num < 1 || num > 7) return null;
  return num as IsoWeekday;
}

export function buildTeachingScheduleId(params: {
  semester: Semester;
  academicYear: string;
  rombel: RombelId;
  subjectId: string;
  dayOfWeek: IsoWeekday;
  startTime: string;
}): string {
  const yearSeg = sanitizeDocIdSegment(params.academicYear.trim() || 'TA');
  const semSeg: Semester = params.semester === '2' ? '2' : '1';
  const rombelSeg = sanitizeDocIdSegment(params.rombel);
  const subjSeg = sanitizeSubjectId(params.subjectId);
  const timeSeg = params.startTime.replace(/[^0-9]/g, '');
  return sanitizeDocIdSegment(
    `sch_${yearSeg}_${semSeg}_${rombelSeg}_${subjSeg}_d${params.dayOfWeek}_${timeSeg}`,
  );
}

export function buildSubjectAttendanceSessionId(params: {
  semester: Semester;
  rombel: RombelId;
  subjectId: string;
  scheduleId: string;
  date: string;
  academicYear?: string;
}): string {
  const semSeg: Semester = params.semester === '2' ? '2' : '1';
  const rombelSeg = sanitizeDocIdSegment(params.rombel);
  const subjSeg = sanitizeSubjectId(params.subjectId);
  const schSeg = sanitizeDocIdSegment(params.scheduleId).slice(0, 48);
  const dateSeg = isValidAttendanceDate(params.date)
    ? params.date.trim()
    : sanitizeDocIdSegment(params.date);
  return sanitizeDocIdSegment(`subatt_${semSeg}_${rombelSeg}_${subjSeg}_${schSeg}_${dateSeg}`);
}

export function normalizeTeachingSchedule(
  raw: Partial<TeachingSchedule> | null | undefined,
  fallbackId?: string,
): TeachingSchedule | null {
  if (!raw || typeof raw !== 'object') return null;
  const rombel = typeof raw.rombel === 'string' ? raw.rombel.trim() : '';
  if (!isValidRombelId(rombel)) return null;
  const subjectId =
    typeof raw.subjectId === 'string' && raw.subjectId.trim()
      ? sanitizeSubjectId(raw.subjectId)
      : '';
  if (!subjectId) return null;
  const teacherUid =
    typeof raw.teacherUid === 'string' && raw.teacherUid.trim()
      ? sanitizeDocIdSegment(raw.teacherUid.trim())
      : '';
  if (!teacherUid) return null;
  const dayOfWeek = normalizeIsoWeekday(raw.dayOfWeek);
  if (!dayOfWeek) return null;

  const startTime = isValidScheduleTime(raw.startTime) ? raw.startTime.trim() : '07:30';
  const endTime = isValidScheduleTime(raw.endTime) ? raw.endTime.trim() : '08:40';
  const semester: Semester = raw.semester === '2' ? '2' : '1';
  const academicYear =
    typeof raw.academicYear === 'string' && raw.academicYear.trim()
      ? raw.academicYear.trim().slice(0, 20)
      : '2025/2026';

  const id = sanitizeDocIdSegment(
    (typeof raw.id === 'string' && raw.id.trim()) ||
      fallbackId ||
      buildTeachingScheduleId({
        semester,
        academicYear,
        rombel,
        subjectId,
        dayOfWeek,
        startTime,
      }),
  );
  if (!id) return null;

  const effectiveFrom = isValidAttendanceDate(raw.effectiveFrom)
    ? raw.effectiveFrom.trim()
    : undefined;
  const effectiveTo = isValidAttendanceDate(raw.effectiveTo)
    ? raw.effectiveTo.trim()
    : undefined;

  const referenceCode =
    typeof raw.referenceCode === 'string' && raw.referenceCode.trim()
      ? raw.referenceCode.trim().toUpperCase().slice(0, 40)
      : undefined;

  return {
    id,
    ...(referenceCode ? { referenceCode } : {}),
    rombel,
    subjectId,
    teacherUid,
    teacherName:
      typeof raw.teacherName === 'string' && raw.teacherName.trim()
        ? raw.teacherName.trim().slice(0, 100)
        : teacherUid,
    dayOfWeek,
    startTime,
    endTime,
    semester,
    academicYear,
    ...(effectiveFrom ? { effectiveFrom } : {}),
    ...(effectiveTo ? { effectiveTo } : {}),
    isActive: raw.isActive !== false,
    ...(typeof raw.notes === 'string' && raw.notes.trim()
      ? { notes: raw.notes.trim().slice(0, 200) }
      : {}),
    ...(typeof raw.authorId === 'string' && raw.authorId.trim()
      ? { authorId: sanitizeDocIdSegment(raw.authorId.trim()) }
      : {}),
    ...(typeof raw.updatedBy === 'string' && raw.updatedBy.trim()
      ? { updatedBy: sanitizeDocIdSegment(raw.updatedBy.trim()) }
      : {}),
    ...(typeof raw.createdAt === 'string' ? { createdAt: raw.createdAt } : {}),
    ...(typeof raw.updatedAt === 'string' ? { updatedAt: raw.updatedAt } : {}),
  };
}

export function normalizeSubjectAttendanceSession(
  raw: Partial<SubjectAttendanceSession> | null | undefined,
  fallbackId?: string,
): SubjectAttendanceSession | null {
  if (!raw || typeof raw !== 'object') return null;
  const rombel = typeof raw.rombel === 'string' ? raw.rombel.trim() : '';
  if (!isValidRombelId(rombel)) return null;
  const subjectId =
    typeof raw.subjectId === 'string' && raw.subjectId.trim()
      ? sanitizeSubjectId(raw.subjectId)
      : '';
  const scheduleId =
    typeof raw.scheduleId === 'string' && raw.scheduleId.trim()
      ? sanitizeDocIdSegment(raw.scheduleId.trim())
      : '';
  const teacherUid =
    typeof raw.teacherUid === 'string' && raw.teacherUid.trim()
      ? sanitizeDocIdSegment(raw.teacherUid.trim())
      : '';
  if (!subjectId || !scheduleId || !teacherUid) return null;

  const semester: Semester = raw.semester === '2' ? '2' : '1';
  const date = typeof raw.date === 'string' ? raw.date.trim() : '';
  if (!isValidAttendanceDate(date)) return null;

  const weekday = normalizeIsoWeekday(raw.dayOfWeek) || getIsoWeekdayFromDate(date);
  if (!weekday) return null;

  const academicYear =
    typeof raw.academicYear === 'string' && raw.academicYear.trim()
      ? raw.academicYear.trim().slice(0, 20)
      : '2025/2026';

  const id = sanitizeDocIdSegment(
    (typeof raw.id === 'string' && raw.id.trim()) ||
      fallbackId ||
      buildSubjectAttendanceSessionId({
        semester,
        rombel,
        subjectId,
        scheduleId,
        date,
        academicYear,
      }),
  );
  if (!id) return null;

  const statusRaw = raw.status;
  const status: SubjectAttendanceSessionStatus =
    statusRaw === 'locked' ? 'locked' : statusRaw === 'draft' ? 'draft' : 'submitted';
  const referenceCode =
    typeof raw.referenceCode === 'string' && raw.referenceCode.trim()
      ? raw.referenceCode.trim().toUpperCase().slice(0, 40)
      : undefined;

  return {
    id,
    ...(referenceCode ? { referenceCode } : {}),
    rombel,
    subjectId,
    scheduleId,
    teacherUid,
    teacherName:
      typeof raw.teacherName === 'string' && raw.teacherName.trim()
        ? raw.teacherName.trim().slice(0, 100)
        : teacherUid,
    semester,
    academicYear,
    date,
    dayOfWeek: weekday,
    ...(isValidScheduleTime(raw.startTime) ? { startTime: raw.startTime.trim() } : {}),
    ...(isValidScheduleTime(raw.endTime) ? { endTime: raw.endTime.trim() } : {}),
    status,
    records: sanitizeAttendanceRecords(raw.records),
    ...(typeof raw.authorId === 'string' && raw.authorId.trim()
      ? { authorId: sanitizeDocIdSegment(raw.authorId.trim()) }
      : {}),
    ...(typeof raw.updatedAt === 'string' ? { updatedAt: raw.updatedAt } : {}),
    ...(typeof raw.updatedBy === 'string' && raw.updatedBy.trim()
      ? { updatedBy: sanitizeDocIdSegment(raw.updatedBy.trim()) }
      : {}),
  };
}

export function sanitizeTeachingSchedulesMap(raw: unknown): Record<string, TeachingSchedule> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, TeachingSchedule> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const norm = normalizeTeachingSchedule(v as Partial<TeachingSchedule>, k);
    if (norm) out[norm.id] = norm;
  }
  return out;
}

export function sanitizeSubjectAttendanceSessionsMap(
  raw: unknown,
): Record<string, SubjectAttendanceSession> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, SubjectAttendanceSession> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const norm = normalizeSubjectAttendanceSession(v as Partial<SubjectAttendanceSession>, k);
    if (norm) out[norm.id] = norm;
  }
  return out;
}

/**
 * Ensures records only contain active students belonging to the session's target rombel,
 * preventing wrong-class student records or duplicate student entries.
 */
export function filterAndNormalizeRecordsForClassStudents(
  records: Record<string, DailyStudentAttendanceEntry>,
  classStudents: ReadonlyArray<Student>,
  rombel: RombelId,
): Record<string, DailyStudentAttendanceEntry> {
  const allowedStudentIds = new Set(
    classStudents.filter((s) => s.rombel === rombel).map((s) => s.id),
  );
  const out: Record<string, DailyStudentAttendanceEntry> = {};
  for (const student of classStudents) {
    if (student.rombel !== rombel) continue;
    const rawEntry = records[student.id] || records[sanitizeDocIdSegment(student.id)];
    if (!rawEntry || !allowedStudentIds.has(student.id)) continue;
    const note = rawEntry.note?.trim().slice(0, 120) || '';
    out[student.id] = {
      status: normalizeAttendanceStatus(rawEntry.status),
      ...(note ? { note } : {}),
    };
  }
  return out;
}

export function hasDuplicateSubjectAttendanceSession(
  sessions: ReadonlyArray<SubjectAttendanceSession>,
  candidate: Pick<
    SubjectAttendanceSession,
    'id' | 'rombel' | 'subjectId' | 'scheduleId' | 'semester' | 'academicYear' | 'date'
  >,
): SubjectAttendanceSession | null {
  for (const existing of sessions) {
    if (existing.id === candidate.id) continue;
    if (
      existing.rombel === candidate.rombel &&
      existing.subjectId === candidate.subjectId &&
      existing.scheduleId === candidate.scheduleId &&
      existing.semester === candidate.semester &&
      existing.academicYear.trim() === candidate.academicYear.trim() &&
      existing.date === candidate.date
    ) {
      return existing;
    }
  }
  return null;
}

export function filterSubjectAttendanceSessions(
  sessions: ReadonlyArray<SubjectAttendanceSession>,
  filters: {
    rombel?: RombelId | 'ALL';
    subjectId?: string | 'ALL';
    teacherUid?: string | 'ALL';
    semester?: Semester | 'ALL';
    academicYear?: string | 'ALL';
    monthPrefix?: string; // YYYY-MM
    date?: string; // YYYY-MM-DD
  },
): SubjectAttendanceSession[] {
  const cleanYear = filters.academicYear && filters.academicYear !== 'ALL'
    ? filters.academicYear.trim()
    : '';
  const cleanMonth = filters.monthPrefix?.trim() || '';
  const cleanDate = filters.date?.trim() || '';

  return sessions
    .filter((s) => {
      if (filters.rombel && filters.rombel !== 'ALL' && s.rombel !== filters.rombel) return false;
      if (filters.subjectId && filters.subjectId !== 'ALL' && s.subjectId !== filters.subjectId) {
        return false;
      }
      if (filters.teacherUid && filters.teacherUid !== 'ALL' && s.teacherUid !== filters.teacherUid) {
        return false;
      }
      if (filters.semester && filters.semester !== 'ALL' && s.semester !== filters.semester) {
        return false;
      }
      if (cleanYear && s.academicYear.trim() !== cleanYear) return false;
      if (cleanMonth && !s.date.startsWith(cleanMonth)) return false;
      if (cleanDate && s.date !== cleanDate) return false;
      return true;
    })
    .sort((a, b) => b.date.localeCompare(a.date) || (a.startTime || '').localeCompare(b.startTime || ''));
}

export interface SubjectStudentRecapRow {
  student: Student;
  recordedSessions: number;
  hadir: number;
  sakit: number;
  ijin: number;
  alfa: number;
  presentPct: number;
}

/**
 * Computes subject-level student attendance recap using ONLY the filtered subject sessions
 * where the student has a record — never counting unscheduled days as absences.
 */
export function computeSubjectAttendanceRecapByStudent(
  students: ReadonlyArray<Student>,
  sessions: ReadonlyArray<SubjectAttendanceSession>,
): SubjectStudentRecapRow[] {
  const sortedStudents = sortStudentsAlphabetically([...students]);
  return sortedStudents.map((student) => {
    const safeId = sanitizeDocIdSegment(student.id);
    let recordedSessions = 0;
    let hadir = 0;
    let sakit = 0;
    let ijin = 0;
    let alfa = 0;

    for (const sess of sessions) {
      if (sess.rombel !== student.rombel) continue;
      const entry = sess.records[student.id] || sess.records[safeId];
      if (!entry) continue;
      recordedSessions++;
      const status = normalizeAttendanceStatus(entry.status);
      if (status === 'H') hadir++;
      else if (status === 'S') sakit++;
      else if (status === 'I') ijin++;
      else if (status === 'A') alfa++;
    }

    const presentPct =
      recordedSessions > 0 ? Math.round((hadir / recordedSessions) * 100) : 100;

    return {
      student,
      recordedSessions,
      hadir,
      sakit,
      ijin,
      alfa,
      presentPct,
    };
  });
}

export interface SubjectBreakdownRecapRow {
  subjectId: string;
  subjectName: string;
  rombel: RombelId;
  teacherUid: string;
  teacherName: string;
  sessionCount: number;
  hadirCount: number;
  sakitCount: number;
  ijinCount: number;
  alfaCount: number;
  presentPct: number;
}

export function computeSubjectAttendanceRecapBySubject(
  sessions: ReadonlyArray<SubjectAttendanceSession>,
  subjects: ReadonlyArray<SubjectInfo>,
): SubjectBreakdownRecapRow[] {
  const subjectNameMap = new Map(subjects.map((s) => [s.id, s.name]));
  const grouped = new Map<string, SubjectBreakdownRecapRow>();

  for (const sess of sessions) {
    const key = `${sess.rombel}__${sess.subjectId}__${sess.teacherUid}`;
    let row = grouped.get(key);
    if (!row) {
      row = {
        subjectId: sess.subjectId,
        subjectName: subjectNameMap.get(sess.subjectId) || sess.subjectId.toUpperCase(),
        rombel: sess.rombel,
        teacherUid: sess.teacherUid,
        teacherName: sess.teacherName,
        sessionCount: 0,
        hadirCount: 0,
        sakitCount: 0,
        ijinCount: 0,
        alfaCount: 0,
        presentPct: 100,
      };
      grouped.set(key, row);
    }
    row.sessionCount += 1;
    for (const entry of Object.values(sess.records)) {
      const st = normalizeAttendanceStatus(entry.status);
      if (st === 'H') row.hadirCount += 1;
      else if (st === 'S') row.sakitCount += 1;
      else if (st === 'I') row.ijinCount += 1;
      else if (st === 'A') row.alfaCount += 1;
    }
  }

  return Array.from(grouped.values())
    .map((row) => {
      const totalMarks = row.hadirCount + row.sakitCount + row.ijinCount + row.alfaCount;
      return {
        ...row,
        presentPct: totalMarks > 0 ? Math.round((row.hadirCount / totalMarks) * 100) : 100,
      };
    })
    .sort((a, b) => a.rombel.localeCompare(b.rombel) || a.subjectName.localeCompare(b.subjectName));
}

export function summarizeAttendanceCountsForAudit(
  records: Record<string, DailyStudentAttendanceEntry>,
): string {
  let h = 0;
  let s = 0;
  let i = 0;
  let a = 0;
  for (const entry of Object.values(records)) {
    const st = normalizeAttendanceStatus(entry.status);
    if (st === 'S') s++;
    else if (st === 'I') i++;
    else if (st === 'A') a++;
    else h++;
  }
  return `Total ${h + s + i + a} siswa (H:${h}, S:${s}, I:${i}, A:${a})`;
}

export function normalizeAttendanceAuditLog(
  raw: Partial<AttendanceAuditLog> | null | undefined,
  fallbackId?: string,
): AttendanceAuditLog | null {
  if (!raw || typeof raw !== 'object') return null;
  const id = sanitizeDocIdSegment((raw.id || fallbackId || '').trim());
  const sessionId = sanitizeDocIdSegment((raw.sessionId || '').trim());
  const rombel = typeof raw.rombel === 'string' ? raw.rombel.trim() : '';
  const actorUid = sanitizeDocIdSegment((raw.actorUid || '').trim());
  if (!id || !sessionId || !isValidRombelId(rombel) || !actorUid) return null;

  return {
    id,
    attendanceType: raw.attendanceType === 'subject' ? 'subject' : 'class',
    sessionId,
    rombel,
    ...(typeof raw.subjectId === 'string' && raw.subjectId.trim()
      ? { subjectId: sanitizeSubjectId(raw.subjectId) }
      : {}),
    ...(typeof raw.scheduleId === 'string' && raw.scheduleId.trim()
      ? { scheduleId: sanitizeDocIdSegment(raw.scheduleId) }
      : {}),
    semester: raw.semester === '2' ? '2' : '1',
    academicYear:
      typeof raw.academicYear === 'string' && raw.academicYear.trim()
        ? raw.academicYear.trim().slice(0, 20)
        : '2025/2026',
    date: isValidAttendanceDate(raw.date) ? raw.date.trim() : '',
    action:
      raw.action === 'create' ||
      raw.action === 'update' ||
      raw.action === 'delete' ||
      raw.action === 'lock' ||
      raw.action === 'unlock'
        ? raw.action
        : 'update',
    origin: raw.origin === 'offline_sync' ? 'offline_sync' : 'online',
    actorUid,
    actorName: (raw.actorName || actorUid).toString().trim().slice(0, 100),
    actorRole:
      raw.actorRole === 'admin' || raw.actorRole === 'homeroom' ? raw.actorRole : 'subject_teacher',
    summary: (raw.summary || '').toString().trim().slice(0, 300),
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : '',
  };
}

function escapeCsvCell(raw: string | number): string {
  const str = String(raw ?? '');
  const formulaSafe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(formulaSafe)) {
    return `"${formulaSafe.replace(/"/g, '""')}"`;
  }
  return formulaSafe;
}

export function buildSubjectAttendanceCsvExport(params: {
  schoolName: string;
  rombelLabel: string;
  subjectLabel: string;
  semester: string;
  academicYear: string;
  sessions: ReadonlyArray<SubjectAttendanceSession>;
  studentRows: ReadonlyArray<SubjectStudentRecapRow>;
  subjects: ReadonlyArray<SubjectInfo>;
}): string {
  const { schoolName, rombelLabel, subjectLabel, semester, academicYear, sessions, studentRows, subjects } = params;
  const subNameMap = new Map(subjects.map((s) => [s.id, s.shortName || s.name]));
  const sortedSessions = [...sessions].sort(
    (a, b) => a.date.localeCompare(b.date) || (a.startTime || '').localeCompare(b.startTime || ''),
  );

  const lines: string[] = [];
  lines.push(
    [
      'Rekap Absensi Mata Pelajaran',
      schoolName || 'Sekolah Dasar',
      `Kelas ${rombelLabel}`,
      subjectLabel,
      `TA ${academicYear || '-'}`,
      `Semester ${semester}`,
    ]
      .map(escapeCsvCell)
      .join(','),
  );
  lines.push('');

  const headers = [
    'No',
    'NIS',
    'Nama Siswa',
    'Kelas',
    'Sesi Tercatat',
    'Hadir',
    'Sakit',
    'Ijin',
    'Alfa',
    'Persentase Hadir (%)',
    ...sortedSessions.map(
      (s) => `${s.date} ${subNameMap.get(s.subjectId) || s.subjectId}${s.startTime ? ` (${s.startTime})` : ''}`,
    ),
  ];
  lines.push(headers.map(escapeCsvCell).join(','));

  studentRows.forEach((row, idx) => {
    const safeId = sanitizeDocIdSegment(row.student.id);
    const sessionStatuses = sortedSessions.map((sess) => {
      if (sess.rombel !== row.student.rombel) return '-';
      const entry = sess.records[row.student.id] || sess.records[safeId];
      if (!entry) return '-';
      const st = normalizeAttendanceStatus(entry.status);
      return entry.note ? `${st} (${entry.note})` : st;
    });
    lines.push(
      [
        idx + 1,
        row.student.nis,
        row.student.name,
        row.student.rombel,
        row.recordedSessions,
        row.hadir,
        row.sakit,
        row.ijin,
        row.alfa,
        row.presentPct,
        ...sessionStatuses,
      ]
        .map(escapeCsvCell)
        .join(','),
    );
  });

  return `\uFEFF${lines.join('\r\n')}`;
}

export type ScheduleTimeConflictKind =
  | 'rombel_overlap'
  | 'teacher_overlap'
  | 'subject_same_time';

export interface ScheduleTimeConflict {
  kind: ScheduleTimeConflictKind;
  conflictingSchedule: TeachingSchedule;
  message: string;
  blocking: boolean;
}

export const DEFAULT_SD_LESSON_SLOTS: ReadonlyArray<{ startTime: string; endTime: string }> = [
  { startTime: '07:30', endTime: '08:40' },
  { startTime: '08:40', endTime: '09:50' },
  { startTime: '09:50', endTime: '11:00' },
  { startTime: '11:00', endTime: '12:10' },
  { startTime: '12:30', endTime: '13:40' },
  { startTime: '13:40', endTime: '14:50' },
  { startTime: '14:50', endTime: '16:00' },
];

function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, totalMinutes));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Checks whether a candidate teaching schedule overlaps with any existing active schedule
 * in the same semester, academic year, and ISO weekday.
 *
 * Priority:
 * 1. `rombel_overlap` (blocking): same rombel already has any active subject at overlapping hours.
 * 2. `teacher_overlap` (blocking): same teacher is already scheduled in another rombel at overlapping hours.
 * 3. `subject_same_time` (warning only): different rombel & different teacher share the same subject and overlapping hours.
 */
export function findScheduleTimeConflict(
  schedules: ReadonlyArray<TeachingSchedule> | Record<string, TeachingSchedule>,
  candidate: {
    id?: string;
    rombel: RombelId;
    subjectId: string;
    teacherUid?: string;
    dayOfWeek: IsoWeekday;
    startTime: string;
    endTime: string;
    semester: Semester;
    academicYear: string;
    isActive?: boolean;
  },
  options?: {
    subjectNameById?: Map<string, string>;
  },
): ScheduleTimeConflict | null {
  if (candidate.isActive === false) return null;
  if (!candidate.rombel || !isValidScheduleTime(candidate.startTime) || !isValidScheduleTime(candidate.endTime)) {
    return null;
  }
  const start = candidate.startTime.trim();
  const end = candidate.endTime.trim();
  if (end <= start) return null;

  const targetYear = candidate.academicYear.trim();
  const list = Array.isArray(schedules) ? schedules : Object.values(schedules);
  const subjectNameById = options?.subjectNameById;
  const dayLabel = getIsoWeekdayLabel(candidate.dayOfWeek);

  let teacherConflict: ScheduleTimeConflict | null = null;
  let subjectSameTimeWarning: ScheduleTimeConflict | null = null;

  for (const existing of list) {
    if (!existing.isActive) continue;
    if (candidate.id && existing.id === candidate.id) continue;
    if (
      existing.semester !== candidate.semester ||
      existing.academicYear.trim() !== targetYear ||
      existing.dayOfWeek !== candidate.dayOfWeek
    ) {
      continue;
    }

    const overlaps = start < existing.endTime && end > existing.startTime;
    if (!overlaps) continue;

    if (existing.rombel === candidate.rombel) {
      const subName = subjectNameById?.get(existing.subjectId) || existing.subjectId.toUpperCase();
      return {
        kind: 'rombel_overlap',
        conflictingSchedule: existing,
        message: `Jam bentrok: Kelas ${candidate.rombel} sudah memiliki jadwal ${subName} pada hari ${dayLabel} jam ${existing.startTime}–${existing.endTime}. Setiap kelas harus memiliki jam yang berbeda.`,
        blocking: true,
      };
    }

    if (candidate.teacherUid && existing.teacherUid === candidate.teacherUid && !teacherConflict) {
      const subName = subjectNameById?.get(existing.subjectId) || existing.subjectId.toUpperCase();
      teacherConflict = {
        kind: 'teacher_overlap',
        conflictingSchedule: existing,
        message: `Jam bentrok: Guru tersebut sudah mengajar ${subName} di Kelas ${existing.rombel} pada hari ${dayLabel} jam ${existing.startTime}–${existing.endTime}.`,
        blocking: true,
      };
      continue;
    }

    if (candidate.subjectId && existing.subjectId === candidate.subjectId && !subjectSameTimeWarning) {
      const subName = subjectNameById?.get(existing.subjectId) || existing.subjectId.toUpperCase();
      subjectSameTimeWarning = {
        kind: 'subject_same_time',
        conflictingSchedule: existing,
        message: `Perhatian: ${subName} di Kelas ${existing.rombel} (${existing.teacherName}) juga berlangsung pada hari ${dayLabel} jam ${existing.startTime}–${existing.endTime}. Pertimbangkan jam berbeda agar tiap rombel terpisah.`,
        blocking: false,
      };
    }
  }

  return teacherConflict || subjectSameTimeWarning;
}

/**
 * Suggests the first non-overlapping standard SD lesson time slot for a rombel/day/semester/year.
 * First attempts to avoid both blocking conflicts and same-subject overlaps; falls back to
 * avoiding blocking conflicts only when all standard slots already host the same subject.
 */
export function suggestNextAvailableTimeSlot(
  schedules: ReadonlyArray<TeachingSchedule> | Record<string, TeachingSchedule>,
  params: {
    rombel: RombelId;
    subjectId: string;
    teacherUid?: string;
    dayOfWeek: IsoWeekday;
    semester: Semester;
    academicYear: string;
    durationMinutes?: number;
  },
): { startTime: string; endTime: string } {
  const list = Array.isArray(schedules) ? schedules : Object.values(schedules);
  const duration = Math.max(30, Math.min(180, params.durationMinutes || 70));

  const tryFind = (allowSameSubjectWarning: boolean): { startTime: string; endTime: string } | null => {
    for (const slot of DEFAULT_SD_LESSON_SLOTS) {
      const conflict = findScheduleTimeConflict(list, {
        rombel: params.rombel,
        subjectId: params.subjectId,
        teacherUid: params.teacherUid,
        dayOfWeek: params.dayOfWeek,
        startTime: slot.startTime,
        endTime: slot.endTime,
        semester: params.semester,
        academicYear: params.academicYear,
        isActive: true,
      });
      if (!conflict || (allowSameSubjectWarning && !conflict.blocking)) {
        return { startTime: slot.startTime, endTime: slot.endTime };
      }
    }
    return null;
  };

  const preferred = tryFind(false);
  if (preferred) return preferred;

  const nonBlocking = tryFind(true);
  if (nonBlocking) return nonBlocking;

  // Fallback: advance after the latest slot ending on that day/rombel/teacher
  let cursor = timeToMinutes('16:00');
  const targetYear = params.academicYear.trim();
  for (const existing of list) {
    if (!existing.isActive) continue;
    if (
      existing.semester !== params.semester ||
      existing.academicYear.trim() !== targetYear ||
      existing.dayOfWeek !== params.dayOfWeek
    ) {
      continue;
    }
    if (
      existing.rombel === params.rombel ||
      (params.teacherUid && existing.teacherUid === params.teacherUid)
    ) {
      const endMin = timeToMinutes(existing.endTime);
      if (endMin > cursor) cursor = endMin;
    }
  }
  const endCursor = Math.min(23 * 60 + 55, cursor + duration);
  const startCursor = Math.max(0, endCursor - duration);
  return {
    startTime: minutesToTime(startCursor),
    endTime: minutesToTime(endCursor),
  };
}

export interface ScheduleTeacherOption {
  uid: string;
  label: string;
  email?: string;
  isAdmin?: boolean;
}

export interface ResolvedDefaultScheduleTeacher {
  teacherUid: string;
  teacherName: string;
  source: 'grade_teacher' | 'author' | 'subject_teacher' | 'fallback' | 'none';
}

const COMMON_TITLE_TOKENS = new Set([
  's', 'pd', 'sd', 'mi', 'pai', 'kom', 'si', 'se', 'sh', 'sn', 'sos', 'psi', 'mat', 'ag', 'or',
  'm', 'hum', 'mpd', 'spd', 'dr', 'drs', 'dra', 'prof', 'ir', 'h', 'hj', 'gr', 'ust', 'ustz',
  'kh', 'k', 'amd', 'st', 'mt',
]);

function normalizeTeacherNameForMatch(raw: string): string {
  const lowered = raw
    .toLowerCase()
    .replace(/[.,()[\]/\-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!lowered) return '';
  const tokens = lowered.split(' ').filter((tok) => tok && !COMMON_TITLE_TOKENS.has(tok));
  return tokens.join(' ') || lowered;
}

function findMatchingTeacherOption(
  options: ReadonlyArray<ScheduleTeacherOption>,
  rawName: string,
): ScheduleTeacherOption | null {
  const cleanRaw = rawName.trim().toLowerCase();
  if (!cleanRaw) return null;

  // 1. Exact case-insensitive label or email match
  const exact = options.find(
    (t) =>
      t.label.trim().toLowerCase() === cleanRaw ||
      (t.email && t.email.trim().toLowerCase() === cleanRaw),
  );
  if (exact) return exact;

  // 2. Normalized name match (ignoring academic titles & punctuation)
  const targetNorm = normalizeTeacherNameForMatch(rawName);
  if (!targetNorm) return null;

  const exactNorm = options.find(
    (t) => normalizeTeacherNameForMatch(t.label) === targetNorm,
  );
  if (exactNorm) return exactNorm;

  // 3. Containment match (guard against very short strings < 3 chars)
  if (targetNorm.length >= 3) {
    const partial = options.find((t) => {
      const optNorm = normalizeTeacherNameForMatch(t.label);
      return (
        optNorm.length >= 3 &&
        (optNorm.includes(targetNorm) || targetNorm.includes(optNorm))
      );
    });
    if (partial) return partial;
  }

  return null;
}

/**
 * Resolves the default teaching schedule teacher (`teacherUid` + display `teacherName`)
 * for a given subject and rombel, prioritizing the subject creator (`authorId`) and the
 * subject's configured teacher name (including grade-level override).
 */
export function resolveDefaultScheduleTeacher(params: {
  subject: Pick<SubjectInfo, 'authorId' | 'teacherName' | 'gradeConfigs'> | null | undefined;
  rombel?: RombelId;
  teacherOptions: ReadonlyArray<ScheduleTeacherOption>;
  currentUserUid?: string;
}): ResolvedDefaultScheduleTeacher {
  const { subject, rombel, teacherOptions, currentUserUid } = params;

  if (!subject) {
    const fallback =
      (currentUserUid && teacherOptions.find((t) => t.uid === currentUserUid)) ||
      teacherOptions[0];
    return fallback
      ? { teacherUid: fallback.uid, teacherName: fallback.label, source: 'fallback' }
      : { teacherUid: '', teacherName: '', source: 'none' };
  }

  const grade = rombel && isValidRombelId(rombel) ? getGradeLevelFromRombel(rombel) : null;
  const gradeTeacherName =
    (grade !== null ? subject.gradeConfigs?.[grade]?.teacherName?.trim() : '') || '';
  const subjectTeacherName = subject.teacherName?.trim() || '';
  const authorOption = subject.authorId
    ? teacherOptions.find((t) => t.uid === subject.authorId) || null
    : null;

  // 1. Explicit grade-level teacher override (if different from subject creator's name)
  if (gradeTeacherName) {
    const gradeMatch = findMatchingTeacherOption(teacherOptions, gradeTeacherName);
    if (gradeMatch && (!authorOption || gradeMatch.uid !== authorOption.uid)) {
      return {
        teacherUid: gradeMatch.uid,
        teacherName: gradeTeacherName,
        source: 'grade_teacher',
      };
    }
    if (gradeMatch && authorOption && gradeMatch.uid === authorOption.uid) {
      return {
        teacherUid: authorOption.uid,
        teacherName: gradeTeacherName,
        source: 'author',
      };
    }
  }

  // 2. Subject creator (`authorId`) — preserve their configured subject/grade teacherName if present
  if (authorOption) {
    const preferredDisplayName = gradeTeacherName || subjectTeacherName || authorOption.label;
    return {
      teacherUid: authorOption.uid,
      teacherName: preferredDisplayName,
      source: 'author',
    };
  }

  // 3. Fallback matching by configured teacherName (legacy subjects without authorId)
  const fallbackName = gradeTeacherName || subjectTeacherName;
  if (fallbackName) {
    const nameMatch = findMatchingTeacherOption(teacherOptions, fallbackName);
    if (nameMatch) {
      return {
        teacherUid: nameMatch.uid,
        teacherName: fallbackName,
        source: gradeTeacherName ? 'grade_teacher' : 'subject_teacher',
      };
    }
  }

  // 4. Final fallback: current signed-in user or first available teacher option
  const fallback =
    (currentUserUid && teacherOptions.find((t) => t.uid === currentUserUid)) ||
    teacherOptions[0];
  if (fallback) {
    return {
      teacherUid: fallback.uid,
      teacherName: fallbackName || fallback.label,
      source: 'fallback',
    };
  }

  return { teacherUid: '', teacherName: fallbackName, source: 'none' };
}


