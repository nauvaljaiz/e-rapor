import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  CheckCheck,
  Download,
  History,
  Lock,
  LockOpen,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Users,
  WifiOff,
} from 'lucide-react';
import { ConfirmModal } from '../../shared/components/ConfirmModal';
import { AnimatedBanner, AnimatedTabPanel, SlidingTabIndicator } from '../../shared/components/MotionPrimitives';
import { formatCloudErrorMessage } from '../../services/raporStorage';
import type {
  AttendanceAuditLog,
  AttendanceStatus,
  DailyStudentAttendanceEntry,
  OfflineAttendanceQueueItem,
  RombelId,
  Semester,
  Student,
  SubjectAttendanceSession,
  SubjectInfo,
  TeachingSchedule,
} from '../../types/rapor';
import {
  ATTENDANCE_STATUS_META,
  ATTENDANCE_STATUS_ORDER,
  formatIndonesianAttendanceDate,
  getTodayLocalIsoDate,
  isValidAttendanceDate,
  parseAttendanceCodeKey,
} from '../../utils/attendance';
import {
  canEditSubjectAttendanceSession,
  canViewSubjectAttendanceSession,
  canViewSubjectScheduleCard,
  getIsoWeekdayFromDate,
  getIsoWeekdayLabel,
  isHomeroomTeacherForRombel,
  isScheduleActiveOnDate,
  type AttendanceAccessContext,
} from '../../utils/attendanceAccess';
import {
  buildSubjectAttendanceCsvExport,
  buildSubjectAttendanceSessionId,
  computeSubjectAttendanceRecapByStudent,
  computeSubjectAttendanceRecapBySubject,
  filterAndNormalizeRecordsForClassStudents,
  filterSubjectAttendanceSessions,
  hasDuplicateSubjectAttendanceSession,
} from '../../utils/subjectAttendance';
import { notifyError, notifySuccess } from '../../utils/notifications';

type SubjectAttendanceSubTab = 'input' | 'recap' | 'audit';

interface SubjectAttendancePanelProps {
  rombel: RombelId;
  allAccessibleRombels: RombelId[];
  semester: Semester;
  academicYear: string;
  schoolName: string;
  students: Student[];
  allStudents: Student[];
  subjects: SubjectInfo[];
  schedules: Record<string, TeachingSchedule>;
  subjectAttendanceSessions: Record<string, SubjectAttendanceSession>;
  attendanceAuditLogs: AttendanceAuditLog[];
  offlineQueue: OfflineAttendanceQueueItem[];
  accessCtx: AttendanceAccessContext;
  onChangeSemester?: (semester: Semester) => void;
  onSaveSubjectAttendanceSession: (
    session: Omit<SubjectAttendanceSession, 'dayOfWeek'> & {
      dayOfWeek?: SubjectAttendanceSession['dayOfWeek'];
    },
    meta?: { baseUpdatedAt?: string },
  ) => Promise<{ savedOffline?: boolean } | void>;
  onSetSubjectAttendanceLock?: (
    session: SubjectAttendanceSession,
    locked: boolean,
  ) => Promise<void>;
  onDeleteSubjectAttendanceSession?: (
    session: SubjectAttendanceSession,
  ) => Promise<void>;
  onLoadAuditLogs?: () => Promise<void>;
}

const STATUS_ACTIVE_BTN: Record<AttendanceStatus, string> = {
  H: 'bg-emerald-700 text-white border-emerald-700',
  S: 'bg-sky-700 text-white border-sky-700',
  I: 'bg-amber-600 text-white border-amber-600',
  A: 'bg-rose-700 text-white border-rose-700',
};

const ROLE_LABEL: Record<AttendanceAuditLog['actorRole'], string> = {
  admin: 'Admin',
  homeroom: 'Wali Kelas',
  subject_teacher: 'Guru Mapel',
};

const ACTION_LABEL: Record<AttendanceAuditLog['action'], string> = {
  create: 'Buat Sesi',
  update: 'Perbarui',
  delete: 'Hapus',
  lock: 'Kunci',
  unlock: 'Buka Kunci',
};

export const SubjectAttendancePanel: React.FC<SubjectAttendancePanelProps> = ({
  rombel,
  allAccessibleRombels,
  semester,
  academicYear,
  schoolName,
  students,
  allStudents,
  subjects,
  schedules,
  subjectAttendanceSessions,
  attendanceAuditLogs,
  offlineQueue,
  accessCtx,
  onChangeSemester,
  onSaveSubjectAttendanceSession,
  onSetSubjectAttendanceLock,
  onDeleteSubjectAttendanceSession,
  onLoadAuditLogs,
}) => {
  const [subTab, setSubTab] = useState<SubjectAttendanceSubTab>('input');
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayLocalIsoDate());
  const [selectedScheduleId, setSelectedScheduleId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [draftRecords, setDraftRecords] = useState<Record<string, DailyStudentAttendanceEntry>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmDeleteSession, setConfirmDeleteSession] =
    useState<SubjectAttendanceSession | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isLocking, setIsLocking] = useState(false);

  // Recap Filters
  const [recapRombel, setRecapRombel] = useState<RombelId | 'ALL'>(rombel);
  const [recapSubjectId, setRecapSubjectId] = useState<string | 'ALL'>('ALL');
  const [recapTeacherUid, setRecapTeacherUid] = useState<string | 'ALL'>('ALL');
  const [recapSemester, setRecapSemester] = useState<Semester | 'ALL'>(semester);
  const [recapAcademicYear, setRecapAcademicYear] = useState<string>(academicYear || 'ALL');
  const [recapMonth, setRecapMonth] = useState<string>('');
  const [recapStudentSearch, setRecapStudentSearch] = useState<string>('');

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);
  const isHomeroomOfActive = isHomeroomTeacherForRombel(accessCtx, rombel);

  useEffect(() => {
    setRecapRombel(rombel);
  }, [rombel]);

  useEffect(() => {
    setRecapSemester(semester);
  }, [semester]);

  const selectedWeekday = useMemo(
    () => getIsoWeekdayFromDate(selectedDate),
    [selectedDate],
  );

  // Schedules visible in this rombel for this user role (strict RBAC/ABAC)
  const visibleRombelSchedules = useMemo(() => {
    return Object.values(schedules)
      .filter((sch) => sch.rombel === rombel && canViewSubjectScheduleCard(accessCtx, sch))
      .sort(
        (a, b) =>
          Number(b.isActive) - Number(a.isActive) ||
          a.dayOfWeek - b.dayOfWeek ||
          a.startTime.localeCompare(b.startTime),
      );
  }, [schedules, rombel, accessCtx]);

  // Schedules matching the chosen date (active on selected ISO weekday & effective range)
  const schedulesForSelectedDate = useMemo(() => {
    return visibleRombelSchedules.filter((sch) =>
      isScheduleActiveOnDate(sch, selectedDate, semester, academicYear),
    );
  }, [visibleRombelSchedules, selectedDate, semester, academicYear]);

  // Also include schedules that already have a saved historical session on selectedDate
  // (e.g. if schedule was deactivated later, Admin/Wali/Owner can still view read-only history)
  const historicalSessionsOnDate = useMemo(() => {
    return Object.values(subjectAttendanceSessions).filter(
      (s) =>
        s.rombel === rombel &&
        s.date === selectedDate &&
        s.semester === semester &&
        canViewSubjectAttendanceSession(accessCtx, s),
    );
  }, [subjectAttendanceSessions, rombel, selectedDate, semester, accessCtx]);

  const sessionOptionsForDate = useMemo(() => {
    const byScheduleId = new Map<
      string,
      {
        scheduleId: string;
        schedule: TeachingSchedule | null;
        existingSession: SubjectAttendanceSession | null;
        subjectId: string;
        teacherUid: string;
        teacherName: string;
        startTime?: string;
        endTime?: string;
        isScheduledToday: boolean;
      }
    >();

    for (const sch of schedulesForSelectedDate) {
      const candidateId = buildSubjectAttendanceSessionId({
        semester,
        rombel,
        subjectId: sch.subjectId,
        scheduleId: sch.id,
        date: selectedDate,
        academicYear,
      });
      const existing =
        subjectAttendanceSessions[candidateId] ||
        Object.values(subjectAttendanceSessions).find(
          (sess) =>
            sess.rombel === rombel &&
            sess.subjectId === sch.subjectId &&
            sess.scheduleId === sch.id &&
            sess.date === selectedDate &&
            sess.semester === semester,
        ) ||
        null;
      byScheduleId.set(sch.id, {
        scheduleId: sch.id,
        schedule: sch,
        existingSession: existing,
        subjectId: sch.subjectId,
        teacherUid: sch.teacherUid,
        teacherName: sch.teacherName,
        startTime: sch.startTime,
        endTime: sch.endTime,
        isScheduledToday: true,
      });
    }

    for (const sess of historicalSessionsOnDate) {
      if (byScheduleId.has(sess.scheduleId)) continue;
      const sch = schedules[sess.scheduleId] || null;
      byScheduleId.set(sess.scheduleId, {
        scheduleId: sess.scheduleId,
        schedule: sch,
        existingSession: sess,
        subjectId: sess.subjectId,
        teacherUid: sess.teacherUid,
        teacherName: sess.teacherName,
        startTime: sess.startTime || sch?.startTime,
        endTime: sess.endTime || sch?.endTime,
        isScheduledToday: false,
      });
    }

    return Array.from(byScheduleId.values()).sort((a, b) =>
      (a.startTime || '').localeCompare(b.startTime || ''),
    );
  }, [
    schedulesForSelectedDate,
    historicalSessionsOnDate,
    subjectAttendanceSessions,
    schedules,
    semester,
    rombel,
    selectedDate,
    academicYear,
  ]);

  useEffect(() => {
    if (sessionOptionsForDate.length === 0) {
      if (selectedScheduleId !== '') setSelectedScheduleId('');
      return;
    }
    if (!sessionOptionsForDate.some((o) => o.scheduleId === selectedScheduleId)) {
      setSelectedScheduleId(sessionOptionsForDate[0].scheduleId);
    }
  }, [sessionOptionsForDate, selectedScheduleId]);

  const activeOption = useMemo(
    () => sessionOptionsForDate.find((o) => o.scheduleId === selectedScheduleId) || null,
    [sessionOptionsForDate, selectedScheduleId],
  );

  const activeSessionId = useMemo(() => {
    if (!activeOption) return '';
    return (
      activeOption.existingSession?.id ||
      buildSubjectAttendanceSessionId({
        semester,
        rombel,
        subjectId: activeOption.subjectId,
        scheduleId: activeOption.scheduleId,
        date: selectedDate,
        academicYear,
      })
    );
  }, [activeOption, semester, rombel, selectedDate, academicYear]);

  const pendingOfflineForActive = useMemo(
    () =>
      offlineQueue.find(
        (item) => item.kind === 'subject' && item.sessionId === activeSessionId,
      ) || null,
    [offlineQueue, activeSessionId],
  );

  const editPermission = useMemo(() => {
    if (!activeOption) {
      return { allowed: false, reason: 'Tidak ada sesi mata pelajaran pada tanggal ini.' };
    }
    return canEditSubjectAttendanceSession(accessCtx, {
      rombel,
      subjectId: activeOption.subjectId,
      schedule: activeOption.schedule,
      date: selectedDate,
      semester,
      academicYear,
      existingSession: activeOption.existingSession,
    });
  }, [activeOption, accessCtx, rombel, selectedDate, semester, academicYear]);

  const canEdit = editPermission.allowed;

  // Build initial draft from existing session (or pending offline draft)
  const baselineRecords = useMemo(() => {
    const out: Record<string, DailyStudentAttendanceEntry> = {};
    const source =
      pendingOfflineForActive?.records || activeOption?.existingSession?.records || {};
    for (const st of students) {
      const existing = source[st.id];
      out[st.id] = existing
        ? { status: existing.status, ...(existing.note ? { note: existing.note } : {}) }
        : { status: 'H' };
    }
    return out;
  }, [students, activeOption?.existingSession, pendingOfflineForActive?.records]);

  useEffect(() => {
    setDraftRecords(baselineRecords);
    setFormError(null);
    setConfirmSaveOpen(false);
  }, [baselineRecords, activeSessionId]);

  const isDirty = useMemo(() => {
    if (!activeOption) return false;
    const savedRecords = activeOption.existingSession?.records;
    if (!savedRecords) return true; // brand new unrecorded session
    for (const st of students) {
      const a = draftRecords[st.id];
      const b = savedRecords[st.id];
      if (!a || !b) return true;
      if (a.status !== b.status) return true;
      if ((a.note || '').trim() !== (b.note || '').trim()) return true;
    }
    return false;
  }, [activeOption, students, draftRecords]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) => s.name.toLowerCase().includes(q) || s.nis.toLowerCase().includes(q),
    );
  }, [students, searchQuery]);

  const draftCounts = useMemo(() => {
    let h = 0;
    let s = 0;
    let i = 0;
    let a = 0;
    for (const st of students) {
      const status = draftRecords[st.id]?.status || 'H';
      if (status === 'S') s++;
      else if (status === 'I') i++;
      else if (status === 'A') a++;
      else h++;
    }
    return { total: students.length, h, s, i, a };
  }, [students, draftRecords]);

  // Recap Data (strictly isolated from Class Attendance and scoped by role)
  const visibleAllSubjectSessions = useMemo(() => {
    return Object.values(subjectAttendanceSessions).filter((s) =>
      canViewSubjectAttendanceSession(accessCtx, s),
    );
  }, [subjectAttendanceSessions, accessCtx]);

  const availableTeachersInRecap = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of visibleAllSubjectSessions) {
      map.set(s.teacherUid, s.teacherName);
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1], 'id'));
  }, [visibleAllSubjectSessions]);

  const availableYearsInRecap = useMemo(() => {
    const set = new Set<string>();
    if (academicYear) set.add(academicYear);
    for (const s of visibleAllSubjectSessions) {
      if (s.academicYear) set.add(s.academicYear);
    }
    return Array.from(set).sort().reverse();
  }, [visibleAllSubjectSessions, academicYear]);

  const filteredRecapSessions = useMemo(
    () =>
      filterSubjectAttendanceSessions(visibleAllSubjectSessions, {
        rombel: recapRombel,
        subjectId: recapSubjectId,
        teacherUid: recapTeacherUid,
        semester: recapSemester,
        academicYear: recapAcademicYear || 'ALL',
        monthPrefix: recapMonth || undefined,
      }),
    [
      visibleAllSubjectSessions,
      recapRombel,
      recapSubjectId,
      recapTeacherUid,
      recapSemester,
      recapAcademicYear,
      recapMonth,
    ],
  );

  const recapTargetStudents = useMemo(() => {
    const q = recapStudentSearch.trim().toLowerCase();
    const base =
      recapRombel === 'ALL'
        ? allStudents.filter((st) => allAccessibleRombels.includes(st.rombel))
        : allStudents.filter((st) => st.rombel === recapRombel);
    if (!q) return base;
    return base.filter(
      (st) => st.name.toLowerCase().includes(q) || st.nis.toLowerCase().includes(q),
    );
  }, [allStudents, allAccessibleRombels, recapRombel, recapStudentSearch]);

  const recapStudentRows = useMemo(
    () => computeSubjectAttendanceRecapByStudent(recapTargetStudents, filteredRecapSessions),
    [recapTargetStudents, filteredRecapSessions],
  );

  const recapSubjectRows = useMemo(
    () => computeSubjectAttendanceRecapBySubject(filteredRecapSessions, subjects),
    [filteredRecapSessions, subjects],
  );

  const scopedAuditLogs = useMemo(() => {
    return attendanceAuditLogs
      .filter((log) => {
        if (log.rombel !== rombel) return false;
        if (accessCtx.isAdmin || isHomeroomOfActive) return true;
        return log.actorUid === accessCtx.currentUserUid;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [attendanceAuditLogs, rombel, accessCtx, isHomeroomOfActive]);

  const handleSetStatus = (studentId: string, status: AttendanceStatus) => {
    if (!canEdit) return;
    setFormError(null);
    setStatusMessage(null);
    setDraftRecords((prev) => ({
      ...prev,
      [studentId]: {
        status,
        ...(prev[studentId]?.note ? { note: prev[studentId].note } : {}),
      },
    }));
  };

  const handleSetNote = (studentId: string, noteRaw: string) => {
    if (!canEdit) return;
    setFormError(null);
    setStatusMessage(null);
    const note = noteRaw.slice(0, 120);
    setDraftRecords((prev) => ({
      ...prev,
      [studentId]: {
        status: prev[studentId]?.status || 'H',
        ...(note ? { note } : {}),
      },
    }));
  };

  const handleMarkAllPresent = () => {
    if (!canEdit) return;
    const next: Record<string, DailyStudentAttendanceEntry> = {};
    for (const st of students) {
      next[st.id] = {
        status: 'H',
        ...(draftRecords[st.id]?.note ? { note: draftRecords[st.id].note } : {}),
      };
    }
    setDraftRecords(next);
    setStatusMessage(null);
  };

  const handleResetDraft = () => {
    setDraftRecords(baselineRecords);
    setFormError(null);
    setStatusMessage('Draf absensi mapel dikembalikan ke data tersimpan.');
  };

  const handleRequestSave = () => {
    if (!activeOption || !canEdit) return;
    if (!isValidAttendanceDate(selectedDate)) {
      setFormError('Tanggal absensi tidak valid.');
      return;
    }
    if (students.length === 0) {
      setFormError(`Kelas ${rombel} belum memiliki siswa terdaftar.`);
      return;
    }
    const dup = hasDuplicateSubjectAttendanceSession(
      Object.values(subjectAttendanceSessions),
      {
        id: activeSessionId,
        rombel,
        subjectId: activeOption.subjectId,
        scheduleId: activeOption.scheduleId,
        semester,
        academicYear,
        date: selectedDate,
      },
    );
    if (dup) {
      setFormError(
        `Terdeteksi sesi duplikat untuk mata pelajaran dan jadwal ini pada ${selectedDate}. Muat ulang halaman sebelum menyimpan.`,
      );
      return;
    }
    setConfirmSaveOpen(true);
  };

  const handleConfirmSave = async () => {
    if (!activeOption || !canEdit) return;
    setIsSaving(true);
    setFormError(null);
    try {
      // Strictly strip any student record not belonging to this rombel
      const cleanRecords = filterAndNormalizeRecordsForClassStudents(
        draftRecords,
        students,
        rombel,
      );
      const res = await onSaveSubjectAttendanceSession(
        {
          id: activeSessionId,
          rombel,
          subjectId: activeOption.subjectId,
          scheduleId: activeOption.scheduleId,
          teacherUid: activeOption.teacherUid,
          teacherName: activeOption.teacherName,
          semester,
          academicYear: academicYear || '2025/2026',
          date: selectedDate,
          startTime: activeOption.startTime,
          endTime: activeOption.endTime,
          status:
            activeOption.existingSession?.status === 'locked' && !accessCtx.isAdmin
              ? 'locked'
              : 'submitted',
          records: cleanRecords,
        },
        { baseUpdatedAt: activeOption.existingSession?.updatedAt },
      );
      setConfirmSaveOpen(false);
      const subName = subjectMap.get(activeOption.subjectId)?.name || activeOption.subjectId;
      const msg =
        res && res.savedOffline
          ? `Anda sedang offline. Absensi ${subName} Kelas ${rombel} disimpan sementara ke antrean lokal dan akan disinkronkan saat online.`
          : `Absensi mata pelajaran ${subName} Kelas ${rombel} tanggal ${formatIndonesianAttendanceDate(selectedDate)} berhasil disimpan.`;
      setStatusMessage(msg);
      notifySuccess(msg);
    } catch (err) {
      const msg = `Gagal menyimpan absensi mata pelajaran: ${formatCloudErrorMessage(err)}`;
      setFormError(msg);
      notifyError(msg);
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleLock = async () => {
    if (!activeOption?.existingSession || !onSetSubjectAttendanceLock || !accessCtx.isAdmin) {
      return;
    }
    setIsLocking(true);
    setFormError(null);
    try {
      const nextLocked = activeOption.existingSession.status !== 'locked';
      await onSetSubjectAttendanceLock(activeOption.existingSession, nextLocked);
      const msg = nextLocked
        ? 'Sesi absensi mapel berhasil dikunci. Guru tidak dapat mengubah sampai dibuka kembali.'
        : 'Kunci sesi absensi mapel berhasil dibuka.';
      setStatusMessage(msg);
      notifySuccess(msg);
    } catch (err) {
      const msg = `Gagal mengubah status kunci sesi: ${formatCloudErrorMessage(err)}`;
      setFormError(msg);
      notifyError(msg);
    } finally {
      setIsLocking(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteSession || !onDeleteSubjectAttendanceSession) return;
    setIsDeleting(true);
    setFormError(null);
    try {
      await onDeleteSubjectAttendanceSession(confirmDeleteSession);
      setConfirmDeleteSession(null);
      const msg = `Sesi absensi mapel tanggal ${confirmDeleteSession.date} telah dihapus.`;
      setStatusMessage(msg);
      notifySuccess(msg);
    } catch (err) {
      const msg = `Gagal menghapus sesi absensi mapel: ${formatCloudErrorMessage(err)}`;
      setFormError(msg);
      notifyError(msg);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDownloadRecapCsv = () => {
    const subjectLabel =
      recapSubjectId === 'ALL'
        ? 'Semua Mapel'
        : subjectMap.get(recapSubjectId)?.name || recapSubjectId;
    const csv = buildSubjectAttendanceCsvExport({
      schoolName,
      rombelLabel: recapRombel === 'ALL' ? 'Semua Kelas' : recapRombel,
      subjectLabel,
      semester: recapSemester === 'ALL' ? 'Semua' : recapSemester,
      academicYear: recapAcademicYear || 'Semua',
      sessions: filteredRecapSessions,
      studentRows: recapStudentRows,
      subjects,
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Rekap_Absensi_Mapel_${recapRombel}_${recapSubjectId}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    notifySuccess('File CSV rekap absensi mata pelajaran berhasil diunduh.');
  };

  const activeSubjectInfo = activeOption ? subjectMap.get(activeOption.subjectId) : undefined;

  return (
    <div className="space-y-4" data-testid="subject-attendance-panel">
      {/* Sub-navigation bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Navigasi Absensi Mata Pelajaran"
            className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
          >
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'input'}
              data-testid="subatt-tab-input"
              onClick={() => setSubTab('input')}
              className={`relative min-h-[38px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                subTab === 'input'
                  ? 'text-slate-900 font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {subTab === 'input' && (
                <SlidingTabIndicator layoutId="subject-attendance-tab-indicator" />
              )}
              <span className="relative z-10">Sesi Mengajar</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'recap'}
              data-testid="subatt-tab-recap"
              onClick={() => setSubTab('recap')}
              className={`relative min-h-[38px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap tabular-nums ${
                subTab === 'recap'
                  ? 'text-slate-900 font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {subTab === 'recap' && (
                <SlidingTabIndicator layoutId="subject-attendance-tab-indicator" />
              )}
              <span className="relative z-10">
                Rekap Mapel ({visibleAllSubjectSessions.filter((s) => s.rombel === rombel).length})
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'audit'}
              data-testid="subatt-tab-audit"
              onClick={() => {
                setSubTab('audit');
                if (onLoadAuditLogs) void onLoadAuditLogs();
              }}
              className={`relative min-h-[38px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap inline-flex items-center gap-1.5 ${
                subTab === 'audit'
                  ? 'text-slate-900 font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {subTab === 'audit' && (
                <SlidingTabIndicator layoutId="subject-attendance-tab-indicator" />
              )}
              <span className="relative z-10 inline-flex items-center gap-1.5">
                <History className="w-3.5 h-3.5" aria-hidden="true" />
                Log Audit
              </span>
            </button>
          </div>

          {onChangeSemester && (
            <select
              aria-label="Pilih Semester Absensi Mapel"
              value={semester}
              onChange={(e) => onChangeSemester(e.target.value === '2' ? '2' : '1')}
              className="h-9 px-3 text-xs bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
            >
              <option value="1">Semester 1</option>
              <option value="2">Semester 2</option>
            </select>
          )}
        </div>

        <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
          <BookOpen className="w-3.5 h-3.5 text-sky-800 shrink-0" aria-hidden="true" />
          <span>
            Terpisah dari Absensi Kelas · TA <strong>{academicYear}</strong>
          </span>
        </div>
      </div>

      <AnimatedBanner show={Boolean(formError)} bannerKey="subatt-error">
        <div
          role="alert"
          className="bg-rose-50 border border-rose-200 text-rose-900 px-3.5 py-2.5 rounded-lg text-xs font-medium"
        >
          {formError}
        </div>
      </AnimatedBanner>

      <AnimatedBanner show={Boolean(statusMessage)} bannerKey="subatt-status">
        <div
          role="status"
          className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-3.5 py-2.5 rounded-lg text-xs font-medium"
        >
          {statusMessage}
        </div>
      </AnimatedBanner>

      {/* ================================================================= */}
      {/* SUB-TAB 1: INPUT SESI MATA PELAJARAN                              */}
      {/* ================================================================= */}
      <AnimatedTabPanel panelKey={subTab}>
      {subTab === 'input' && (
        <div className="space-y-4">
          {/* Date Picker + Matching Schedule Summary */}
          <div className="bg-slate-50/80 border border-slate-200 rounded-xl p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <div>
                <label
                  htmlFor="subatt-date-picker"
                  className="block text-[11px] font-medium text-slate-600 mb-1"
                >
                  Tanggal Pertemuan
                </label>
                <input
                  id="subatt-date-picker"
                  data-testid="subatt-date-picker"
                  type="date"
                  value={selectedDate}
                  onChange={(e) => {
                    if (isValidAttendanceDate(e.target.value)) {
                      setSelectedDate(e.target.value);
                      setStatusMessage(null);
                    }
                  }}
                  className="h-9 px-3 text-xs font-mono tabular-nums bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                />
              </div>

              <div className="pt-4">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-800">
                  <CalendarClock className="w-3.5 h-3.5 text-sky-800" aria-hidden="true" />
                  {selectedWeekday ? getIsoWeekdayLabel(selectedWeekday) : '-'} ·{' '}
                  {sessionOptionsForDate.length} sesi tersedia
                </span>
              </div>
            </div>

            <div className="text-[11px] text-slate-600 leading-relaxed md:text-right max-w-md">
              {accessCtx.isAdmin
                ? 'Mode Admin: dapat membuka, mengisi, mengunci, dan memperbaiki seluruh sesi mata pelajaran.'
                : isHomeroomOfActive
                  ? 'Mode Wali Kelas: Anda dapat melihat seluruh absensi mapel di kelas ini. Anda hanya dapat mengisi mapel yang sesuai jadwal Anda sendiri.'
                  : 'Mode Guru Mapel: menampilkan sesi yang terjadwal untuk akun Anda pada tanggal yang dipilih.'}
            </div>
          </div>

          {/* Schedule Session Cards */}
          {sessionOptionsForDate.length === 0 ? (
            <div className="border border-dashed border-slate-300 rounded-xl bg-white py-10 px-4 text-center space-y-2">
              <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
                <CalendarClock className="w-5 h-5" aria-hidden="true" />
              </div>
              <h3 className="text-sm font-semibold text-slate-900">
                Tidak Ada Jadwal Mata Pelajaran pada {formatIndonesianAttendanceDate(selectedDate)}
              </h3>
              <p className="text-xs text-slate-500 max-w-lg mx-auto leading-relaxed">
                {visibleRombelSchedules.length === 0
                  ? accessCtx.isAdmin
                    ? 'Belum ada jadwal mengajar untuk kelas ini. Tambahkan jadwal di tab Pengaturan Kelas.'
                    : 'Anda belum memiliki jadwal mengajar aktif di kelas ini.'
                  : `Jadwal aktif ${accessCtx.isAdmin || isHomeroomOfActive ? 'kelas ini' : 'Anda di kelas ini'} terdaftar pada hari: ${Array.from(
                      new Set(
                        visibleRombelSchedules
                          .filter((s) => s.isActive && s.semester === semester)
                          .map((s) => getIsoWeekdayLabel(s.dayOfWeek)),
                      ),
                    ).join(', ') || '-'}. Pilih tanggal yang sesuai jadwal.`}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
              {sessionOptionsForDate.map((opt) => {
                const sub = subjectMap.get(opt.subjectId);
                const isSelected = opt.scheduleId === activeOption?.scheduleId;
                const statusBadge = opt.existingSession
                  ? opt.existingSession.status === 'locked'
                    ? { label: 'Terkunci', cls: 'bg-slate-800 text-white' }
                    : { label: 'Tercatat', cls: 'bg-emerald-50 text-emerald-800 border border-emerald-200' }
                  : { label: 'Belum Diisi', cls: 'bg-amber-50 text-amber-900 border border-amber-200' };
                const perm = canEditSubjectAttendanceSession(accessCtx, {
                  rombel,
                  subjectId: opt.subjectId,
                  schedule: opt.schedule,
                  date: selectedDate,
                  semester,
                  academicYear,
                  existingSession: opt.existingSession,
                });

                return (
                  <button
                    key={opt.scheduleId}
                    type="button"
                    data-testid={`subatt-session-card-${opt.subjectId}-${opt.scheduleId}`}
                    onClick={() => {
                      setSelectedScheduleId(opt.scheduleId);
                      setStatusMessage(null);
                    }}
                    className={`text-left p-3.5 rounded-xl border transition-all space-y-2 ${
                      isSelected
                        ? 'bg-sky-50/90 border-sky-700 ring-1 ring-sky-700/20'
                        : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/70'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">
                          {sub ? `${sub.code} — ${sub.name}` : opt.subjectId.toUpperCase()}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                          Guru: {opt.teacherName}
                        </div>
                      </div>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-semibold shrink-0 ${statusBadge.cls}`}>
                        {statusBadge.label}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-600 tabular-nums pt-1 border-t border-slate-200/70">
                      <span className="font-mono">
                        {opt.startTime && opt.endTime
                          ? `${opt.startTime}–${opt.endTime}`
                          : 'Riwayat'}
                        {!opt.isScheduledToday ? ' · Arsip' : ''}
                      </span>
                      <span className={perm.allowed ? 'text-emerald-800 font-medium' : 'text-slate-500'}>
                        {perm.allowed ? 'Dapat Diisi' : 'Lihat Saja'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Active Session Attendance Table */}
          {activeOption && (
            <div className="border border-slate-200 rounded-xl bg-white overflow-hidden">
              <div className="px-4 py-3 bg-slate-50/70 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-bold text-slate-900 truncate">
                      {activeSubjectInfo
                        ? `${activeSubjectInfo.code} — ${activeSubjectInfo.name}`
                        : activeOption.subjectId.toUpperCase()}
                    </h4>
                    <span className="text-xs font-mono text-slate-500">
                      Kelas {rombel} · {activeOption.startTime || '-'}–{activeOption.endTime || '-'}
                    </span>
                    {activeOption.existingSession?.status === 'locked' && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 text-white text-[10px] font-semibold">
                        <Lock className="w-3 h-3" aria-hidden="true" />
                        Dikunci Admin
                      </span>
                    )}
                    {pendingOfflineForActive && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-semibold">
                        <WifiOff className="w-3 h-3" aria-hidden="true" />
                        {pendingOfflineForActive.status === 'conflict'
                          ? 'Konflik Sinkronisasi'
                          : 'Draf Offline'}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-600 tabular-nums">
                    Pengajar: <strong>{activeOption.teacherName}</strong> ·{' '}
                    {formatIndonesianAttendanceDate(selectedDate)} ·{' '}
                    <span className="text-emerald-800 font-semibold">H: {draftCounts.h}</span>{' '}
                    <span className="text-sky-800 font-semibold">S: {draftCounts.s}</span>{' '}
                    <span className="text-amber-800 font-semibold">I: {draftCounts.i}</span>{' '}
                    <span className="text-rose-800 font-semibold">A: {draftCounts.a}</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {accessCtx.isAdmin && activeOption.existingSession && onSetSubjectAttendanceLock && (
                    <button
                      type="button"
                      disabled={isLocking}
                      onClick={() => void handleToggleLock()}
                      className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded-lg hover:bg-slate-50"
                    >
                      {activeOption.existingSession.status === 'locked' ? (
                        <>
                          <LockOpen className="w-3.5 h-3.5" aria-hidden="true" />
                          Buka Kunci
                        </>
                      ) : (
                        <>
                          <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                          Kunci Sesi
                        </>
                      )}
                    </button>
                  )}

                  {accessCtx.isAdmin &&
                    activeOption.existingSession &&
                    onDeleteSubjectAttendanceSession && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteSession(activeOption.existingSession)}
                        className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Hapus
                      </button>
                    )}

                  {canEdit && (
                    <>
                      <button
                        type="button"
                        onClick={handleMarkAllPresent}
                        className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100"
                      >
                        <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        Semua Hadir
                      </button>
                      {isDirty && activeOption.existingSession && (
                        <button
                          type="button"
                          onClick={handleResetDraft}
                          className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded-lg hover:bg-slate-50"
                        >
                          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                          Reset
                        </button>
                      )}
                      <button
                        type="button"
                        data-testid="save-subatt-btn"
                        disabled={!isDirty || isSaving || students.length === 0}
                        onClick={handleRequestSave}
                        className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:bg-slate-200 disabled:text-slate-500"
                      >
                        <Save className="w-3.5 h-3.5" aria-hidden="true" />
                        {isSaving ? 'Menyimpan...' : 'Simpan Absensi Mapel'}
                      </button>
                    </>
                  )}
                </div>
              </div>

              {!canEdit && (
                <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-200 text-xs text-amber-900 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{editPermission.reason || 'Mode lihat saja (read-only).'}</span>
                </div>
              )}

              {/* Student Search */}
              <div className="px-4 py-2.5 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2">
                <div className="relative w-full sm:w-64">
                  <Search
                    className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari nama atau NIS siswa..."
                    className="w-full h-8 pl-8 pr-2.5 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-700"
                  />
                </div>
                <span className="text-[11px] text-slate-500 tabular-nums">
                  {filteredStudents.length} dari {students.length} siswa Kelas {rombel}
                </span>
              </div>

              {students.length === 0 ? (
                <div className="py-10 text-center space-y-1.5 text-xs text-slate-500">
                  <Users className="w-5 h-5 mx-auto text-slate-400" aria-hidden="true" />
                  <p>Belum ada siswa terdaftar di Kelas {rombel}.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-200 text-[11px] font-semibold text-slate-700">
                        <th className="py-2 px-2 w-10 text-center border-r border-slate-200">No</th>
                        <th className="py-2 px-2.5 w-[90px] border-r border-slate-200">NIS</th>
                        <th className="py-2 px-3 min-w-[180px] border-r border-slate-200">
                          Nama Siswa
                        </th>
                        <th className="py-2 px-2 w-10 text-center border-r border-slate-200">JK</th>
                        <th className="py-2 px-3 min-w-[230px] border-r border-slate-200">
                          Status Kehadiran
                        </th>
                        <th className="py-2 px-3 min-w-[180px]">Keterangan Tambahan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {filteredStudents.map((st, idx) => {
                        const entry = draftRecords[st.id] || { status: 'H' as AttendanceStatus };
                        return (
                          <tr
                            key={st.id}
                            className="hover:bg-sky-50/35"
                            onKeyDown={(e) => {
                              if (!canEdit || e.target instanceof HTMLInputElement) return;
                              const parsed = parseAttendanceCodeKey(e.key);
                              if (parsed) {
                                e.preventDefault();
                                handleSetStatus(st.id, parsed);
                              }
                            }}
                          >
                            <td className="py-2 px-2 text-center font-mono text-slate-400 tabular-nums border-r border-slate-200">
                              {idx + 1}
                            </td>
                            <td className="py-2 px-2.5 font-mono tabular-nums text-slate-600 border-r border-slate-200">
                              {st.nis}
                            </td>
                            <td className="py-2 px-3 font-medium text-slate-900 border-r border-slate-200">
                              {st.name}
                            </td>
                            <td className="py-2 px-2 text-center text-slate-600 border-r border-slate-200">
                              {st.gender}
                            </td>
                            <td className="py-1.5 px-2.5 border-r border-slate-200">
                              <div className="grid grid-cols-4 gap-1">
                                {ATTENDANCE_STATUS_ORDER.map((code) => {
                                  const isActive = entry.status === code;
                                  return (
                                    <button
                                      key={code}
                                      type="button"
                                      disabled={!canEdit}
                                      data-testid={`subatt-${st.id}-${code}`}
                                      onClick={() => handleSetStatus(st.id, code)}
                                      className={`min-h-[34px] sm:min-h-[30px] px-1.5 text-[11px] font-semibold rounded border transition-colors whitespace-nowrap disabled:cursor-not-allowed ${
                                        isActive
                                          ? STATUS_ACTIVE_BTN[code]
                                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 disabled:opacity-60'
                                      }`}
                                    >
                                      {code}
                                      <span className="hidden lg:inline ml-1 font-normal">
                                        {ATTENDANCE_STATUS_META[code].shortLabel}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            </td>
                            <td className="py-1.5 px-2.5">
                              <input
                                type="text"
                                disabled={!canEdit}
                                maxLength={120}
                                value={entry.note || ''}
                                onChange={(e) => handleSetNote(st.id, e.target.value)}
                                placeholder={canEdit ? 'Catatan opsional...' : '-'}
                                aria-label={`Keterangan ${st.name}`}
                                className="w-full h-8 px-2 text-xs bg-slate-50 border border-slate-200 rounded focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-700 disabled:bg-transparent disabled:border-transparent"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-TAB 2: REKAP ABSENSI MATA PELAJARAN (TERPISAH)                */}
      {/* ================================================================= */}
      {subTab === 'recap' && (
        <div className="space-y-4" data-testid="subatt-recap-section">
          {/* Recap Filter Toolbar */}
          <div className="bg-slate-50/80 border border-slate-200 rounded-xl p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-900">
                Filter Rekap Absensi Mata Pelajaran
              </div>
              <button
                type="button"
                onClick={handleDownloadRecapCsv}
                disabled={filteredRecapSessions.length === 0}
                className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Unduh CSV Rekap Mapel
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
              <select
                aria-label="Filter Kelas Rekap Mapel"
                value={recapRombel}
                onChange={(e) => setRecapRombel(e.target.value)}
                className="h-9 px-2.5 text-xs bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
              >
                <option value="ALL">Semua Kelas ({allAccessibleRombels.length})</option>
                {allAccessibleRombels.map((r) => (
                  <option key={r} value={r}>
                    Kelas {r}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter Mapel Rekap"
                value={recapSubjectId}
                onChange={(e) => setRecapSubjectId(e.target.value)}
                className="h-9 px-2.5 text-xs bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
              >
                <option value="ALL">Semua Mapel</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter Guru Rekap"
                value={recapTeacherUid}
                onChange={(e) => setRecapTeacherUid(e.target.value)}
                className="h-9 px-2.5 text-xs bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
              >
                <option value="ALL">Semua Guru</option>
                {availableTeachersInRecap.map(([uid, name]) => (
                  <option key={uid} value={uid}>
                    {name}
                  </option>
                ))}
              </select>

              <input
                type="month"
                aria-label="Filter Bulan Rekap Mapel"
                value={recapMonth}
                onChange={(e) => setRecapMonth(e.target.value)}
                className="h-9 px-2.5 text-xs font-mono bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
              />

              <select
                aria-label="Filter Semester Rekap Mapel"
                value={recapSemester}
                onChange={(e) =>
                  setRecapSemester(
                    e.target.value === 'ALL' ? 'ALL' : e.target.value === '2' ? '2' : '1',
                  )
                }
                className="h-9 px-2.5 text-xs bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
              >
                <option value="ALL">Semua Semester</option>
                <option value="1">Semester 1</option>
                <option value="2">Semester 2</option>
              </select>

              <select
                aria-label="Filter Tahun Ajaran Rekap Mapel"
                value={recapAcademicYear}
                onChange={(e) => setRecapAcademicYear(e.target.value)}
                className="h-9 px-2.5 text-xs font-mono bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
              >
                <option value="ALL">Semua TA</option>
                {availableYearsInRecap.map((yr) => (
                  <option key={yr} value={yr}>
                    TA {yr}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Summary per Subject / Teacher */}
          <div className="border border-slate-200 rounded-xl bg-white overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-200 text-xs font-semibold text-slate-900">
              Ringkasan Per Mata Pelajaran &amp; Guru ({filteredRecapSessions.length} sesi tercatat)
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-200 text-[11px] font-semibold text-slate-700">
                    <th className="py-2 px-3">Kelas</th>
                    <th className="py-2 px-3">Mata Pelajaran</th>
                    <th className="py-2 px-3">Guru Pengajar</th>
                    <th className="py-2 px-3 text-right">Sesi</th>
                    <th className="py-2 px-3 text-right text-emerald-800">H</th>
                    <th className="py-2 px-3 text-right text-sky-800">S</th>
                    <th className="py-2 px-3 text-right text-amber-800">I</th>
                    <th className="py-2 px-3 text-right text-rose-800">A</th>
                    <th className="py-2 px-3 text-right">% Hadir</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {recapSubjectRows.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-slate-500">
                        Belum ada data sesi absensi mata pelajaran yang sesuai dengan filter.
                      </td>
                    </tr>
                  ) : (
                    recapSubjectRows.map((row) => (
                      <tr key={`${row.rombel}_${row.subjectId}_${row.teacherUid}`} className="hover:bg-slate-50">
                        <td className="py-2 px-3 font-mono font-semibold">{row.rombel}</td>
                        <td className="py-2 px-3 font-medium text-slate-900">{row.subjectName}</td>
                        <td className="py-2 px-3 text-slate-700">{row.teacherName}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">{row.sessionCount}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-emerald-800 font-medium">
                          {row.hadirCount}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-sky-800">
                          {row.sakitCount}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-amber-800">
                          {row.ijinCount}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-rose-800">
                          {row.alfaCount}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-bold">
                          {row.presentPct}%
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Recap per Student */}
          <div className="border border-slate-200 rounded-xl bg-white overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-900">
                Rekap Kehadiran Siswa (Menghitung Sesi Tercatat Saja)
              </span>
              <div className="relative w-full sm:w-56">
                <Search
                  className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={recapStudentSearch}
                  onChange={(e) => setRecapStudentSearch(e.target.value)}
                  placeholder="Cari nama / NIS siswa..."
                  className="w-full h-8 pl-8 pr-2.5 text-xs bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-200 text-[11px] font-semibold text-slate-700">
                    <th className="py-2 px-2 w-10 text-center">No</th>
                    <th className="py-2 px-2.5">NIS</th>
                    <th className="py-2 px-3">Nama Siswa</th>
                    <th className="py-2 px-2.5">Kelas</th>
                    <th className="py-2 px-2.5 text-right">Sesi</th>
                    <th className="py-2 px-2.5 text-right text-emerald-800">Hadir</th>
                    <th className="py-2 px-2.5 text-right text-sky-800">Sakit</th>
                    <th className="py-2 px-2.5 text-right text-amber-800">Ijin</th>
                    <th className="py-2 px-2.5 text-right text-rose-800">Alfa</th>
                    <th className="py-2 px-2.5 text-right">% Hadir</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {recapStudentRows.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-8 text-center text-slate-500">
                        Tidak ada siswa yang sesuai dengan filter saat ini.
                      </td>
                    </tr>
                  ) : (
                    recapStudentRows.map((row, idx) => (
                      <tr key={row.student.id} className="hover:bg-slate-50">
                        <td className="py-2 px-2 text-center font-mono text-slate-400 tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="py-2 px-2.5 font-mono tabular-nums text-slate-600">
                          {row.student.nis}
                        </td>
                        <td className="py-2 px-3 font-medium text-slate-900">{row.student.name}</td>
                        <td className="py-2 px-2.5 font-mono text-slate-600">{row.student.rombel}</td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums">
                          {row.recordedSessions}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums text-emerald-800 font-medium">
                          {row.hadir}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums text-sky-800">
                          {row.sakit}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums text-amber-800">
                          {row.ijin}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums text-rose-800">
                          {row.alfa}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums font-bold">
                          {row.presentPct}%
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-TAB 3: LOG AUDIT ABSENSI (IMMUTABLE)                          */}
      {/* ================================================================= */}
      {subTab === 'audit' && (
        <div className="border border-slate-200 rounded-xl bg-white overflow-hidden">
          <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-200 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-900">
              Log Audit Aktivitas Absensi — Kelas {rombel} ({scopedAuditLogs.length} catatan)
            </span>
            {onLoadAuditLogs && (
              <button
                type="button"
                onClick={() => void onLoadAuditLogs()}
                className="text-xs font-medium text-sky-800 hover:underline"
              >
                Muat Ulang
              </button>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-200 text-[11px] font-semibold text-slate-700">
                  <th className="py-2 px-3 whitespace-nowrap">Waktu</th>
                  <th className="py-2 px-3 whitespace-nowrap">Jenis</th>
                  <th className="py-2 px-3 whitespace-nowrap">Aksi</th>
                  <th className="py-2 px-3 whitespace-nowrap">Asal</th>
                  <th className="py-2 px-3 whitespace-nowrap">Pengguna</th>
                  <th className="py-2 px-3 min-w-[220px]">Ringkasan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {scopedAuditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">
                      Belum ada catatan audit absensi untuk Kelas {rombel}.
                    </td>
                  </tr>
                ) : (
                  scopedAuditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="py-2 px-3 font-mono text-[11px] text-slate-500 whitespace-nowrap tabular-nums">
                        {log.createdAt ? log.createdAt.replace('T', ' ').slice(0, 16) : log.date}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                            log.attendanceType === 'subject'
                              ? 'bg-sky-50 text-sky-900 border border-sky-200'
                              : 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                          }`}
                        >
                          {log.attendanceType === 'subject' ? 'Mapel' : 'Kelas'}
                        </span>
                      </td>
                      <td className="py-2 px-3 font-medium text-slate-800 whitespace-nowrap">
                        {ACTION_LABEL[log.action]}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                            log.origin === 'offline_sync'
                              ? 'bg-amber-50 text-amber-900 border border-amber-200'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {log.origin === 'offline_sync' ? 'Sinkron Offline' : 'Online'}
                        </span>
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <div className="font-medium text-slate-800">{log.actorName}</div>
                        <div className="text-[10px] text-slate-500">
                          {ROLE_LABEL[log.actorRole]}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-slate-700">{log.summary}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
      </AnimatedTabPanel>

      {/* Confirm Save Subject Attendance */}
      <ConfirmModal
        isOpen={confirmSaveOpen}
        title="Simpan Absensi Mata Pelajaran?"
        description={
          activeOption ? (
            <span>
              Absensi sesi{' '}
              <strong>
                {activeSubjectInfo?.name || activeOption.subjectId.toUpperCase()}
              </strong>{' '}
              Kelas <strong>{rombel}</strong> tanggal{' '}
              <strong>{formatIndonesianAttendanceDate(selectedDate)}</strong> (H: {draftCounts.h},
              S: {draftCounts.s}, I: {draftCounts.i}, A: {draftCounts.a}) akan disimpan secara
              terpisah dari absensi kelas.
            </span>
          ) : null
        }
        variant="success"
        confirmLabel="Ya, Simpan Absensi Mapel"
        isProcessing={isSaving}
        onCancel={() => {
          if (!isSaving) setConfirmSaveOpen(false);
        }}
        onConfirm={handleConfirmSave}
      />

      {/* Confirm Delete Subject Attendance */}
      <ConfirmModal
        isOpen={Boolean(confirmDeleteSession)}
        title="Hapus Sesi Absensi Mata Pelajaran?"
        description={
          confirmDeleteSession ? (
            <span>
              Catatan absensi mata pelajaran{' '}
              <strong>
                {subjectMap.get(confirmDeleteSession.subjectId)?.name ||
                  confirmDeleteSession.subjectId}
              </strong>{' '}
              tanggal <strong>{confirmDeleteSession.date}</strong> akan dihapus permanen. Tindakan
              ini tercatat di Log Audit.
            </span>
          ) : null
        }
        variant="danger"
        confirmLabel="Ya, Hapus Sesi"
        isProcessing={isDeleting}
        onCancel={() => {
          if (!isDeleting) setConfirmDeleteSession(null);
        }}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
};
