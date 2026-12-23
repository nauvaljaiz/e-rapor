import type {
  AttendanceAuditActorRole,
  IsoWeekday,
  RombelId,
  SchoolMemberRecord,
  SchoolProfile,
  Semester,
  SubjectAttendanceSession,
  TeachingSchedule,
} from '../types/rapor';
import { isValidAttendanceDate } from './attendance';
import { compareRombelIds, isValidRombelId } from './grading';

export const ISO_WEEKDAY_LABELS: Record<IsoWeekday, string> = {
  1: 'Senin',
  2: 'Selasa',
  3: 'Rabu',
  4: 'Kamis',
  5: 'Jumat',
  6: 'Sabtu',
  7: 'Minggu',
};

export interface AttendanceAccessContext {
  isAdmin: boolean;
  currentUserUid?: string | null;
  currentMember?: SchoolMemberRecord | null;
  school?: Pick<SchoolProfile, 'homeroomTeachers' | 'classProfiles' | 'academicYear'> | null;
  schedules?: ReadonlyArray<TeachingSchedule>;
}

/**
 * Returns ISO weekday 1 (Monday) .. 7 (Sunday) matching Firestore Rules Timestamp.dayOfWeek().
 */
export function getIsoWeekdayFromDate(dateStr: string): IsoWeekday | null {
  if (!isValidAttendanceDate(dateStr)) return null;
  const [y, m, d] = dateStr.trim().split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const jsDay = dt.getUTCDay(); // 0=Sun .. 6=Sat
  return (jsDay === 0 ? 7 : jsDay) as IsoWeekday;
}

export function getIsoWeekdayLabel(day: IsoWeekday | number): string {
  return ISO_WEEKDAY_LABELS[(day as IsoWeekday) || 1] || '-';
}

/**
 * Authoritative UID-bound homeroom rombels for a user.
 * Never trusts displayName strings so impersonation/name collisions cannot grant homeroom rights.
 */
export function getHomeroomRombelsForUser(ctx: AttendanceAccessContext): RombelId[] {
  if (ctx.isAdmin) return [];
  const uid = typeof ctx.currentUserUid === 'string' ? ctx.currentUserUid.trim() : '';
  if (!uid) return [];

  const set = new Set<RombelId>();
  if (Array.isArray(ctx.currentMember?.homeroomRombels)) {
    for (const r of ctx.currentMember.homeroomRombels) {
      if (isValidRombelId(r)) set.add(r);
    }
  }
  if (ctx.school?.classProfiles) {
    for (const [rombel, profile] of Object.entries(ctx.school.classProfiles)) {
      if (isValidRombelId(rombel) && profile?.homeroomTeacherUid === uid) {
        set.add(rombel);
      }
    }
  }
  return Array.from(set).sort(compareRombelIds);
}

export function isHomeroomTeacherForRombel(
  ctx: AttendanceAccessContext,
  rombel: RombelId,
): boolean {
  if (!isValidRombelId(rombel)) return false;
  if (ctx.isAdmin) return false;
  return getHomeroomRombelsForUser(ctx).includes(rombel);
}

export function getTeacherSchedulesForUser(
  ctx: AttendanceAccessContext,
  options?: { activeOnly?: boolean; semester?: Semester; academicYear?: string },
): TeachingSchedule[] {
  const uid = typeof ctx.currentUserUid === 'string' ? ctx.currentUserUid.trim() : '';
  const all = ctx.schedules || [];
  const targetYear = options?.academicYear?.trim();

  return all.filter((sch) => {
    if (!ctx.isAdmin && (!uid || sch.teacherUid !== uid)) return false;
    if (options?.activeOnly && !sch.isActive) return false;
    if (options?.semester && sch.semester !== options.semester) return false;
    if (targetYear && sch.academicYear && sch.academicYear.trim() !== targetYear) return false;
    return true;
  });
}

export function isScheduleActiveOnDate(
  schedule: TeachingSchedule,
  dateStr: string,
  semester: Semester,
  academicYear?: string,
): boolean {
  if (!schedule.isActive) return false;
  if (!isValidAttendanceDate(dateStr)) return false;
  if (schedule.semester !== semester) return false;
  const cleanYear = academicYear?.trim();
  if (cleanYear && schedule.academicYear && schedule.academicYear.trim() !== cleanYear) {
    return false;
  }
  const weekday = getIsoWeekdayFromDate(dateStr);
  if (!weekday || schedule.dayOfWeek !== weekday) return false;
  if (schedule.effectiveFrom && isValidAttendanceDate(schedule.effectiveFrom)) {
    if (dateStr < schedule.effectiveFrom) return false;
  }
  if (schedule.effectiveTo && isValidAttendanceDate(schedule.effectiveTo)) {
    if (dateStr > schedule.effectiveTo) return false;
  }
  return true;
}

export function getTeacherSchedulesForDate(
  schedules: ReadonlyArray<TeachingSchedule>,
  params: {
    rombel: RombelId;
    date: string;
    semester: Semester;
    academicYear?: string;
    teacherUid?: string;
    isAdmin?: boolean;
  },
): TeachingSchedule[] {
  const { rombel, date, semester, academicYear, teacherUid, isAdmin } = params;
  return schedules
    .filter((sch) => {
      if (sch.rombel !== rombel) return false;
      if (!isAdmin && (!teacherUid || sch.teacherUid !== teacherUid)) return false;
      return isScheduleActiveOnDate(sch, date, semester, academicYear);
    })
    .sort((a, b) => a.startTime.localeCompare(b.startTime) || a.subjectId.localeCompare(b.subjectId));
}

export function canAccessClassesPage(ctx: AttendanceAccessContext): boolean {
  if (ctx.isAdmin) return true;
  if (!ctx.currentUserUid) return false;
  if (getHomeroomRombelsForUser(ctx).length > 0) return true;
  return getTeacherSchedulesForUser(ctx).length > 0;
}

export function getAccessibleRombelsForClassesPage(
  ctx: AttendanceAccessContext,
  allSchoolRombels: ReadonlyArray<RombelId>,
): RombelId[] {
  if (ctx.isAdmin) {
    return Array.from(new Set(allSchoolRombels.filter(isValidRombelId))).sort(compareRombelIds);
  }
  const set = new Set<RombelId>();
  for (const r of getHomeroomRombelsForUser(ctx)) {
    set.add(r);
  }
  for (const sch of getTeacherSchedulesForUser(ctx)) {
    if (isValidRombelId(sch.rombel)) {
      set.add(sch.rombel);
    }
  }
  return Array.from(set).sort(compareRombelIds);
}

export function canViewClassSettings(ctx: AttendanceAccessContext, rombel: RombelId): boolean {
  if (!isValidRombelId(rombel)) return false;
  if (ctx.isAdmin) return true;
  return isHomeroomTeacherForRombel(ctx, rombel);
}

export function canEditClassSettings(ctx: AttendanceAccessContext, rombel: RombelId): boolean {
  return canViewClassSettings(ctx, rombel);
}

export function canManageClassStructureAndSchedules(ctx: AttendanceAccessContext): boolean {
  return Boolean(ctx.isAdmin);
}

export function canViewClassAttendance(ctx: AttendanceAccessContext, rombel: RombelId): boolean {
  if (!isValidRombelId(rombel)) return false;
  if (ctx.isAdmin) return true;
  return isHomeroomTeacherForRombel(ctx, rombel);
}

export function canEditClassAttendance(ctx: AttendanceAccessContext, rombel: RombelId): boolean {
  return canViewClassAttendance(ctx, rombel);
}

export function canViewSubjectAttendanceForRombel(
  ctx: AttendanceAccessContext,
  rombel: RombelId,
): boolean {
  if (!isValidRombelId(rombel)) return false;
  if (ctx.isAdmin) return true;
  if (isHomeroomTeacherForRombel(ctx, rombel)) return true;
  return getTeacherSchedulesForUser(ctx).some((s) => s.rombel === rombel);
}

export function canViewSubjectScheduleCard(
  ctx: AttendanceAccessContext,
  schedule: TeachingSchedule,
): boolean {
  if (ctx.isAdmin) return true;
  if (isHomeroomTeacherForRombel(ctx, schedule.rombel)) return true;
  return Boolean(ctx.currentUserUid && schedule.teacherUid === ctx.currentUserUid);
}

export function canViewSubjectAttendanceSession(
  ctx: AttendanceAccessContext,
  session: Pick<SubjectAttendanceSession, 'rombel' | 'teacherUid'>,
): boolean {
  if (ctx.isAdmin) return true;
  if (isHomeroomTeacherForRombel(ctx, session.rombel)) return true;
  return Boolean(ctx.currentUserUid && session.teacherUid === ctx.currentUserUid);
}

export function canEditSubjectAttendanceSession(
  ctx: AttendanceAccessContext,
  params: {
    rombel: RombelId;
    subjectId: string;
    schedule?: TeachingSchedule | null;
    date: string;
    semester: Semester;
    academicYear?: string;
    existingSession?: Pick<SubjectAttendanceSession, 'status' | 'teacherUid'> | null;
  },
): { allowed: boolean; reason?: string } {
  const { rombel, subjectId, schedule, date, semester, academicYear, existingSession } = params;

  if (!isValidRombelId(rombel) || !subjectId) {
    return { allowed: false, reason: 'Kelas atau mata pelajaran tidak valid.' };
  }
  if (!isValidAttendanceDate(date)) {
    return { allowed: false, reason: 'Tanggal absensi tidak valid.' };
  }

  if (ctx.isAdmin) {
    if (!schedule) {
      return { allowed: false, reason: 'Pilih jadwal mata pelajaran terlebih dahulu.' };
    }
    return { allowed: true };
  }

  const uid = ctx.currentUserUid?.trim();
  if (!uid) {
    return { allowed: false, reason: 'Akun guru belum terautentikasi.' };
  }

  if (existingSession?.status === 'locked') {
    return {
      allowed: false,
      reason: 'Sesi absensi mata pelajaran ini telah dikunci oleh Admin.',
    };
  }

  if (!schedule) {
    return {
      allowed: false,
      reason: 'Tidak ditemukan jadwal aktif di database untuk sesi mata pelajaran ini.',
    };
  }

  if (schedule.rombel !== rombel || schedule.subjectId !== subjectId) {
    return {
      allowed: false,
      reason: 'Jadwal tidak sesuai dengan kelas atau mata pelajaran yang dipilih.',
    };
  }

  if (schedule.teacherUid !== uid) {
    return {
      allowed: false,
      reason:
        'Akses ditolak: Anda hanya dapat mengisi absensi untuk mata pelajaran yang Anda ampu pada jadwal aktif.',
    };
  }

  if (!schedule.isActive) {
    return {
      allowed: false,
      reason: 'Jadwal mengajar ini sudah dinonaktifkan di database. Riwayat lama tetap tersimpan secara read-only.',
    };
  }

  if (schedule.semester !== semester) {
    return {
      allowed: false,
      reason: `Jadwal ini berlaku untuk Semester ${schedule.semester}, bukan Semester ${semester}.`,
    };
  }

  const cleanYear = academicYear?.trim();
  if (cleanYear && schedule.academicYear && schedule.academicYear.trim() !== cleanYear) {
    return {
      allowed: false,
      reason: `Jadwal ini terdaftar pada Tahun Ajaran ${schedule.academicYear}, bukan ${cleanYear}.`,
    };
  }

  const weekday = getIsoWeekdayFromDate(date);
  if (!weekday || schedule.dayOfWeek !== weekday) {
    return {
      allowed: false,
      reason: `Anda dijadwalkan mengajar pada hari ${getIsoWeekdayLabel(schedule.dayOfWeek)}, bukan ${weekday ? getIsoWeekdayLabel(weekday) : 'tanggal ini'}.`,
    };
  }

  if (schedule.effectiveFrom && isValidAttendanceDate(schedule.effectiveFrom) && date < schedule.effectiveFrom) {
    return {
      allowed: false,
      reason: `Jadwal baru mulai berlaku pada ${schedule.effectiveFrom}.`,
    };
  }

  if (schedule.effectiveTo && isValidAttendanceDate(schedule.effectiveTo) && date > schedule.effectiveTo) {
    return {
      allowed: false,
      reason: `Jadwal ini berakhir pada ${schedule.effectiveTo}.`,
    };
  }

  return { allowed: true };
}

export function resolveAttendanceAuditActorRole(
  ctx: AttendanceAccessContext,
  attendanceType: 'class' | 'subject',
  rombel: RombelId,
): AttendanceAuditActorRole {
  if (ctx.isAdmin) return 'admin';
  if (attendanceType === 'class' || isHomeroomTeacherForRombel(ctx, rombel)) {
    return attendanceType === 'subject' ? 'subject_teacher' : 'homeroom';
  }
  return 'subject_teacher';
}

export function getClassesSubTabsForRole(
  ctx: AttendanceAccessContext,
  rombel: RombelId,
): Array<'info' | 'class_attendance' | 'subject_attendance' | 'settings'> {
  const tabs: Array<'info' | 'class_attendance' | 'subject_attendance' | 'settings'> = [];
  if (!isValidRombelId(rombel)) {
    if (ctx.isAdmin) return ['info', 'class_attendance', 'subject_attendance', 'settings'];
    return tabs;
  }
  if (ctx.isAdmin || isHomeroomTeacherForRombel(ctx, rombel)) {
    tabs.push('info', 'class_attendance', 'subject_attendance', 'settings');
    return tabs;
  }
  if (getTeacherSchedulesForUser(ctx).some((s) => s.rombel === rombel)) {
    tabs.push('info', 'subject_attendance');
  }
  return tabs;
}
