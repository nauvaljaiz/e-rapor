import type {
  AttendanceStatus,
  ClassAttendanceSession,
  DailyStudentAttendanceEntry,
  GradingConfig,
  RombelId,
  Semester,
  Student,
  StudentSubjectGrade,
  SubjectInfo,
} from '../types/rapor';
import {
  calculateAttendance,
  createEmptyGrade,
  DEFAULT_GRADING_CONFIG,
  findGradeRecordForStudent,
  getSubjectsForRombel,
  isValidRombelId,
  resolveSubjectForRombel,
  sanitizeDocIdSegment,
  sortStudentsAlphabetically,
} from './grading';

export const ATTENDANCE_STATUS_META: Record<
  AttendanceStatus,
  { code: AttendanceStatus; label: string; shortLabel: string }
> = {
  H: { code: 'H', label: 'Hadir', shortLabel: 'Hadir' },
  S: { code: 'S', label: 'Sakit', shortLabel: 'Sakit' },
  I: { code: 'I', label: 'Ijin', shortLabel: 'Ijin' },
  A: { code: 'A', label: 'Alfa', shortLabel: 'Alfa' },
};

export const ATTENDANCE_STATUS_ORDER: AttendanceStatus[] = ['H', 'S', 'I', 'A'];

export function getTodayLocalIsoDate(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isValidAttendanceDate(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return false;
  const [yStr, mStr, dStr] = trimmed.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  if (!Number.isInteger(y) || y < 2000 || y > 2100) return false;
  if (!Number.isInteger(m) || m < 1 || m > 12) return false;
  if (!Number.isInteger(d) || d < 1 || d > 31) return false;
  const check = new Date(Date.UTC(y, m - 1, d));
  return (
    check.getUTCFullYear() === y &&
    check.getUTCMonth() === m - 1 &&
    check.getUTCDate() === d
  );
}

export function formatIndonesianAttendanceDate(dateStr: string): string {
  if (!isValidAttendanceDate(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  try {
    return new Intl.DateTimeFormat('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(dt);
  } catch {
    return dateStr;
  }
}

export function buildAttendanceSessionId(
  semester: Semester,
  rombel: RombelId,
  date: string,
): string {
  const cleanSem: Semester = semester === '2' ? '2' : '1';
  const cleanRombel = sanitizeDocIdSegment(rombel);
  const cleanDate = isValidAttendanceDate(date) ? date.trim() : sanitizeDocIdSegment(date);
  return sanitizeDocIdSegment(`${cleanSem}_${cleanRombel}_${cleanDate}`);
}

export function normalizeAttendanceStatus(raw: unknown): AttendanceStatus {
  if (typeof raw === 'string') {
    const upper = raw.trim().toUpperCase();
    if (upper === 'H' || upper === 'HADIR') return 'H';
    if (upper === 'S' || upper === 'SAKIT') return 'S';
    if (upper === 'I' || upper === 'IJIN' || upper === 'IZIN') return 'I';
    if (upper === 'A' || upper === 'ALFA' || upper === 'ALPHA') return 'A';
  }
  return 'H';
}

export function sanitizeAttendanceEntry(raw: unknown): DailyStudentAttendanceEntry | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    if (typeof raw === 'string') {
      return { status: normalizeAttendanceStatus(raw) };
    }
    return null;
  }
  const obj = raw as { status?: unknown; note?: unknown };
  const status = normalizeAttendanceStatus(obj.status);
  const note = typeof obj.note === 'string' ? obj.note.trim().slice(0, 120) : '';
  return {
    status,
    ...(note ? { note } : {}),
  };
}

export function sanitizeAttendanceRecords(
  raw: unknown,
): Record<string, DailyStudentAttendanceEntry> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, DailyStudentAttendanceEntry> = {};
  let count = 0;
  for (const [studentKey, entryVal] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= 100) break;
    const cleanStudentId = sanitizeDocIdSegment(studentKey.trim());
    if (!cleanStudentId) continue;
    const cleanEntry = sanitizeAttendanceEntry(entryVal);
    if (!cleanEntry) continue;
    out[cleanStudentId] = cleanEntry;
    count++;
  }
  return out;
}

export function normalizeClassAttendanceSession(
  raw: Partial<ClassAttendanceSession> | null | undefined,
  fallbackId?: string,
): ClassAttendanceSession | null {
  if (!raw || typeof raw !== 'object') return null;
  const rombel = typeof raw.rombel === 'string' ? raw.rombel.trim() : '';
  if (!isValidRombelId(rombel)) return null;
  const semester: Semester = raw.semester === '2' ? '2' : '1';
  const date = typeof raw.date === 'string' ? raw.date.trim() : '';
  if (!isValidAttendanceDate(date)) return null;

  const id = sanitizeDocIdSegment(
    (typeof raw.id === 'string' && raw.id.trim()) ||
      fallbackId ||
      buildAttendanceSessionId(semester, rombel, date),
  );
  if (!id) return null;

  const academicYear =
    typeof raw.academicYear === 'string' && raw.academicYear.trim()
      ? raw.academicYear.trim().slice(0, 20)
      : undefined;
  const records = sanitizeAttendanceRecords(raw.records);
  const authorId =
    typeof raw.authorId === 'string' && raw.authorId.trim()
      ? sanitizeDocIdSegment(raw.authorId.trim())
      : undefined;
  const updatedAt = typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined;
  const updatedBy = typeof raw.updatedBy === 'string' ? raw.updatedBy : undefined;
  const referenceCode =
    typeof raw.referenceCode === 'string' && raw.referenceCode.trim()
      ? raw.referenceCode.trim().toUpperCase().slice(0, 40)
      : undefined;

  return {
    id,
    ...(referenceCode ? { referenceCode } : {}),
    rombel,
    semester,
    ...(academicYear ? { academicYear } : {}),
    date,
    records,
    ...(authorId ? { authorId } : {}),
    ...(updatedAt ? { updatedAt } : {}),
    ...(updatedBy ? { updatedBy } : {}),
  };
}

export function sanitizeAttendanceLogsMap(
  raw: unknown,
): Record<string, ClassAttendanceSession> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, ClassAttendanceSession> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    const normalized = normalizeClassAttendanceSession(
      val as Partial<ClassAttendanceSession>,
      key,
    );
    if (normalized) {
      out[normalized.id] = normalized;
    }
  }
  return out;
}

export function buildInitialDailyDraft(
  students: ReadonlyArray<Student>,
  existingSession?: ClassAttendanceSession | null,
): Record<string, DailyStudentAttendanceEntry> {
  const draft: Record<string, DailyStudentAttendanceEntry> = {};
  for (const student of students) {
    const existing =
      existingSession?.records?.[student.id] ||
      existingSession?.records?.[sanitizeDocIdSegment(student.id)];
    if (existing) {
      draft[student.id] = {
        status: normalizeAttendanceStatus(existing.status),
        ...(existing.note?.trim() ? { note: existing.note.trim().slice(0, 120) } : {}),
      };
    } else {
      draft[student.id] = { status: 'H' };
    }
  }
  return draft;
}

export function areDailyDraftsEqual(
  a: Record<string, DailyStudentAttendanceEntry>,
  b: Record<string, DailyStudentAttendanceEntry>,
): boolean {
  const keysA = Object.keys(a).sort();
  const keysB = Object.keys(b).sort();
  if (keysA.length !== keysB.length) return false;
  for (let i = 0; i < keysA.length; i++) {
    const k = keysA[i];
    if (k !== keysB[i]) return false;
    const entryA = a[k];
    const entryB = b[k];
    if (entryA.status !== entryB.status) return false;
    if ((entryA.note || '').trim() !== (entryB.note || '').trim()) return false;
  }
  return true;
}

export interface DailyAttendanceCounts {
  totalStudents: number;
  hadir: number;
  sakit: number;
  ijin: number;
  alfa: number;
  presentPct: number;
}

export function computeDailyAttendanceCounts(
  students: ReadonlyArray<Student>,
  records: Record<string, DailyStudentAttendanceEntry>,
): DailyAttendanceCounts {
  let hadir = 0;
  let sakit = 0;
  let ijin = 0;
  let alfa = 0;

  for (const student of students) {
    const entry =
      records[student.id] || records[sanitizeDocIdSegment(student.id)];
    const status = entry ? normalizeAttendanceStatus(entry.status) : 'H';
    if (status === 'S') sakit++;
    else if (status === 'I') ijin++;
    else if (status === 'A') alfa++;
    else hadir++;
  }

  const totalStudents = students.length;
  const presentPct = totalStudents > 0 ? Math.round((hadir / totalStudents) * 100) : 100;

  return {
    totalStudents,
    hadir,
    sakit,
    ijin,
    alfa,
    presentPct,
  };
}

export function getClassAttendanceSessions(
  attendanceLogs: Record<string, ClassAttendanceSession>,
  rombel: RombelId,
  semester: Semester,
  options?: {
    academicYear?: string;
    monthPrefix?: string; // YYYY-MM
    date?: string; // YYYY-MM-DD
  },
): ClassAttendanceSession[] {
  if (!rombel) return [];
  const targetYear = options?.academicYear?.trim();
  const targetMonth = options?.monthPrefix?.trim();
  const targetDate = options?.date?.trim();
  return Object.values(attendanceLogs)
    .filter((s) => {
      if (s.rombel !== rombel || s.semester !== semester) return false;
      if (targetYear && s.academicYear && s.academicYear.trim() !== targetYear) return false;
      if (targetMonth && !s.date.startsWith(targetMonth)) return false;
      if (targetDate && s.date !== targetDate) return false;
      return true;
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

export interface StudentAttendanceRecapRow {
  student: Student;
  recordedDays: number;
  hadirDays: number;
  sakit: number;
  ijin: number;
  alfa: number;
  presentPct: number;
  effectiveHadir: number;
  nilaiKehadiran: number;
}

export function computeSemesterStudentAttendanceRecap(
  students: ReadonlyArray<Student>,
  sessions: ReadonlyArray<ClassAttendanceSession>,
  config: GradingConfig = DEFAULT_GRADING_CONFIG,
): StudentAttendanceRecapRow[] {
  const sortedStudents = sortStudentsAlphabetically([...students]);
  return sortedStudents.map((student) => {
    const safeId = sanitizeDocIdSegment(student.id);
    let recordedDays = 0;
    let hadirDays = 0;
    let sakit = 0;
    let ijin = 0;
    let alfa = 0;

    for (const session of sessions) {
      const entry = session.records[student.id] || session.records[safeId];
      if (!entry) continue;
      recordedDays++;
      const status = normalizeAttendanceStatus(entry.status);
      if (status === 'H') hadirDays++;
      else if (status === 'S') sakit++;
      else if (status === 'I') ijin++;
      else if (status === 'A') alfa++;
    }

    const presentPct =
      recordedDays > 0 ? Math.round((hadirDays / recordedDays) * 100) : 100;
    const { hadir: effectiveHadir, nilaiKehadiran } = calculateAttendance(
      { sakit, ijin, alfa },
      config,
    );

    return {
      student,
      recordedDays,
      hadirDays,
      sakit,
      ijin,
      alfa,
      presentPct,
      effectiveHadir,
      nilaiKehadiran,
    };
  });
}

export function applyAttendanceRecapToSubjectGrades(params: {
  rombel: RombelId;
  semester: Semester;
  students: ReadonlyArray<Student>;
  subjects: SubjectInfo[];
  existingGrades: Record<string, StudentSubjectGrade>;
  sessions: ReadonlyArray<ClassAttendanceSession>;
}): {
  updatedRecords: StudentSubjectGrade[];
  totalStudentsAffected: number;
  totalSubjectsAffected: number;
} {
  const { rombel, semester, students, subjects, existingGrades, sessions } = params;
  const classStudents = students.filter((s) => s.rombel === rombel);
  const classSubjects = getSubjectsForRombel(rombel, subjects).map((sub) =>
    resolveSubjectForRombel(sub, rombel),
  );

  if (classStudents.length === 0 || classSubjects.length === 0 || sessions.length === 0) {
    return {
      updatedRecords: [],
      totalStudentsAffected: 0,
      totalSubjectsAffected: classSubjects.length,
    };
  }

  const recapRows = computeSemesterStudentAttendanceRecap(classStudents, sessions);
  const updatedRecords: StudentSubjectGrade[] = [];
  const affectedStudentIds = new Set<string>();

  for (const row of recapRows) {
    const nextAttendance = {
      sakit: row.sakit,
      ijin: row.ijin,
      alfa: row.alfa,
    };

    for (const subject of classSubjects) {
      const existing = findGradeRecordForStudent(
        existingGrades,
        row.student.id,
        rombel,
        subject.id,
        semester,
      );

      if (existing) {
        if (
          existing.attendance.sakit === nextAttendance.sakit &&
          existing.attendance.ijin === nextAttendance.ijin &&
          existing.attendance.alfa === nextAttendance.alfa
        ) {
          continue;
        }
        updatedRecords.push({
          ...existing,
          attendance: nextAttendance,
        });
        affectedStudentIds.add(row.student.id);
      } else {
        const fresh = createEmptyGrade(row.student.id, rombel, subject.id, semester);
        updatedRecords.push({
          ...fresh,
          attendance: nextAttendance,
        });
        affectedStudentIds.add(row.student.id);
      }
    }
  }

  return {
    updatedRecords,
    totalStudentsAffected: affectedStudentIds.size,
    totalSubjectsAffected: classSubjects.length,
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

export function buildClassAttendanceCsvExport(params: {
  rombel: RombelId;
  semester: Semester;
  schoolName: string;
  academicYear: string;
  sessions: ReadonlyArray<ClassAttendanceSession>;
  recapRows: ReadonlyArray<StudentAttendanceRecapRow>;
}): string {
  const { rombel, semester, schoolName, academicYear, sessions, recapRows } = params;
  const sortedSessions = [...sessions].sort((a, b) => a.date.localeCompare(b.date));

  const lines: string[] = [];
  lines.push(
    [
      'Rekap Absensi Kelas',
      `Kelas ${rombel}`,
      schoolName || 'Sekolah Dasar',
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
    'L/P',
    'Hari Tercatat',
    'Hadir',
    'Sakit',
    'Ijin',
    'Alfa',
    'Persentase Hadir (%)',
    'Nilai Kehadiran',
    ...sortedSessions.map((s) => s.date),
  ];
  lines.push(headers.map(escapeCsvCell).join(','));

  recapRows.forEach((row, idx) => {
    const safeId = sanitizeDocIdSegment(row.student.id);
    const dayStatuses = sortedSessions.map((session) => {
      const entry = session.records[row.student.id] || session.records[safeId];
      if (!entry) return '-';
      const st = normalizeAttendanceStatus(entry.status);
      return entry.note ? `${st} (${entry.note})` : st;
    });

    lines.push(
      [
        idx + 1,
        row.student.nis,
        row.student.name,
        row.student.gender,
        row.recordedDays,
        row.hadirDays,
        row.sakit,
        row.ijin,
        row.alfa,
        row.presentPct,
        row.nilaiKehadiran,
        ...dayStatuses,
      ]
        .map(escapeCsvCell)
        .join(','),
    );
  });

  return `\uFEFF${lines.join('\r\n')}`;
}

const WEEKDAY_SHORT_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'] as const;

export function parseAttendanceCodeKey(raw: string): AttendanceStatus | null {
  const upper = raw.trim().toUpperCase();
  if (upper === 'H' || upper === 'HADIR') return 'H';
  if (upper === 'S' || upper === 'SAKIT') return 'S';
  if (upper === 'I' || upper === 'IJIN' || upper === 'IZIN') return 'I';
  if (upper === 'A' || upper === 'ALFA' || upper === 'ALPHA') return 'A';
  return null;
}

export function getNextAttendanceStatus(current: AttendanceStatus): AttendanceStatus {
  const idx = ATTENDANCE_STATUS_ORDER.indexOf(current);
  if (idx < 0) return 'H';
  return ATTENDANCE_STATUS_ORDER[(idx + 1) % ATTENDANCE_STATUS_ORDER.length];
}

export function formatShortAttendanceDateParts(dateStr: string): {
  dayMonth: string;
  weekdayShort: string;
} {
  if (!isValidAttendanceDate(dateStr)) {
    return { dayMonth: dateStr, weekdayShort: '' };
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const dayMonth = `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
  const weekdayShort = WEEKDAY_SHORT_ID[dt.getDay()] || '';
  return { dayMonth, weekdayShort };
}

export function getDisplayedAttendanceDates(
  sessions: ReadonlyArray<ClassAttendanceSession>,
  activeDate: string,
): string[] {
  const dateSet = new Set<string>();
  for (const session of sessions) {
    if (isValidAttendanceDate(session.date)) {
      dateSet.add(session.date);
    }
  }
  if (isValidAttendanceDate(activeDate)) {
    dateSet.add(activeDate.trim());
  }
  return Array.from(dateSet).sort((a, b) => a.localeCompare(b));
}

export function buildBaselineDraftByDate(
  students: ReadonlyArray<Student>,
  sessions: ReadonlyArray<ClassAttendanceSession>,
  activeDate: string,
): Record<string, Record<string, DailyStudentAttendanceEntry>> {
  const byDate: Record<string, Record<string, DailyStudentAttendanceEntry>> = {};
  for (const sess of sessions) {
    if (isValidAttendanceDate(sess.date)) {
      byDate[sess.date] = buildInitialDailyDraft(students, sess);
    }
  }
  if (isValidAttendanceDate(activeDate) && !byDate[activeDate]) {
    byDate[activeDate] = buildInitialDailyDraft(students, null);
  }
  return byDate;
}

export function mergeDraftSessionsForRecap(params: {
  rombel: RombelId;
  semester: Semester;
  students: ReadonlyArray<Student>;
  savedSessions: ReadonlyArray<ClassAttendanceSession>;
  draftByDate: Record<string, Record<string, DailyStudentAttendanceEntry>>;
  activeDate?: string;
}): ClassAttendanceSession[] {
  const { rombel, semester, students, savedSessions, draftByDate } = params;
  const savedByDate = new Map<string, ClassAttendanceSession>();
  for (const sess of savedSessions) {
    savedByDate.set(sess.date, sess);
  }

  const datesToInclude = new Set<string>();
  for (const sess of savedSessions) {
    datesToInclude.add(sess.date);
  }
  for (const [dateKey, records] of Object.entries(draftByDate)) {
    if (!isValidAttendanceDate(dateKey)) continue;
    if (savedByDate.has(dateKey)) {
      datesToInclude.add(dateKey);
      continue;
    }
    const hasRecords = students.some((st) => Boolean(records[st.id]));
    if (hasRecords) {
      datesToInclude.add(dateKey);
    }
  }

  return Array.from(datesToInclude)
    .sort((a, b) => a.localeCompare(b))
    .map((date) => {
      const existing = savedByDate.get(date);
      const draft = draftByDate[date];
      if (!draft) {
        return existing!;
      }
      return {
        id: existing?.id || buildAttendanceSessionId(semester, rombel, date),
        rombel,
        semester,
        date,
        records: draft,
      };
    });
}

const MONTH_SHORT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

function parseNoonLocalDate(dateStr: string): Date | null {
  if (!isValidAttendanceDate(dateStr)) return null;
  const [y, m, d] = dateStr.trim().split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

function formatLocalYmd(dt: Date): string {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftIsoDate(dateStr: string, deltaDays: number): string {
  const base = parseNoonLocalDate(dateStr) || parseNoonLocalDate(getTodayLocalIsoDate())!;
  base.setDate(base.getDate() + deltaDays);
  return formatLocalYmd(base);
}

export function getWeekStartMonday(dateStr: string): string {
  const dt = parseNoonLocalDate(dateStr) || parseNoonLocalDate(getTodayLocalIsoDate())!;
  const day = dt.getDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  const offsetToMonday = day === 0 ? -6 : 1 - day;
  dt.setDate(dt.getDate() + offsetToMonday);
  return formatLocalYmd(dt);
}

export function getEffectiveWeekDates(
  weekStartMonday: string,
  sessions: ReadonlyArray<ClassAttendanceSession> = [],
): string[] {
  const cleanMonday = getWeekStartMonday(weekStartMonday);
  const dates: string[] = [];
  for (let i = 0; i < 6; i += 1) {
    dates.push(shiftIsoDate(cleanMonday, i));
  }
  const sunday = shiftIsoDate(cleanMonday, 6);
  if (sessions.some((s) => s.date === sunday)) {
    dates.push(sunday);
  }
  return dates;
}

export function formatWeekRangeLabel(weekStartMonday: string, endDateOverride?: string): string {
  const startDt = parseNoonLocalDate(weekStartMonday);
  const endStr = endDateOverride || shiftIsoDate(weekStartMonday, 5);
  const endDt = parseNoonLocalDate(endStr);
  if (!startDt || !endDt) return weekStartMonday;

  const sDay = startDt.getDate();
  const sMon = MONTH_SHORT_ID[startDt.getMonth()];
  const sYear = startDt.getFullYear();

  const eDay = endDt.getDate();
  const eMon = MONTH_SHORT_ID[endDt.getMonth()];
  const eYear = endDt.getFullYear();

  if (sYear === eYear && startDt.getMonth() === endDt.getMonth()) {
    return `${sDay}–${eDay} ${sMon} ${sYear}`;
  }
  if (sYear === eYear) {
    return `${sDay} ${sMon} – ${eDay} ${eMon} ${eYear}`;
  }
  return `${sDay} ${sMon} ${sYear} – ${eDay} ${eMon} ${eYear}`;
}

export interface WeeklyAttendanceArchiveGroup {
  weekStart: string;
  label: string;
  dates: string[];
  sessions: ClassAttendanceSession[];
  recordedDaysCount: number;
  hadirTotal: number;
  sakitTotal: number;
  ijinTotal: number;
  alfaTotal: number;
}

export function groupSessionsByWeek(
  sessions: ReadonlyArray<ClassAttendanceSession>,
  students: ReadonlyArray<Student>,
): WeeklyAttendanceArchiveGroup[] {
  const grouped = new Map<string, ClassAttendanceSession[]>();
  for (const sess of sessions) {
    if (!isValidAttendanceDate(sess.date)) continue;
    const wk = getWeekStartMonday(sess.date);
    const arr = grouped.get(wk);
    if (arr) arr.push(sess);
    else grouped.set(wk, [sess]);
  }

  return Array.from(grouped.entries())
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([weekStart, weekSessions]) => {
      const sortedSessions = [...weekSessions].sort((a, b) => a.date.localeCompare(b.date));
      const dates = getEffectiveWeekDates(weekStart, sortedSessions);
      let hadirTotal = 0;
      let sakitTotal = 0;
      let ijinTotal = 0;
      let alfaTotal = 0;

      for (const sess of sortedSessions) {
        const counts = computeDailyAttendanceCounts(students, sess.records);
        hadirTotal += counts.hadir;
        sakitTotal += counts.sakit;
        ijinTotal += counts.ijin;
        alfaTotal += counts.alfa;
      }

      return {
        weekStart,
        label: formatWeekRangeLabel(weekStart, dates[dates.length - 1]),
        dates,
        sessions: sortedSessions,
        recordedDaysCount: sortedSessions.length,
        hadirTotal,
        sakitTotal,
        ijinTotal,
        alfaTotal,
      };
    });
}


