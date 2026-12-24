import React, { useMemo, useState } from 'react';
import {
  Bell,
  BookOpen,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileSpreadsheet,
  MapPin,
  Printer,
  Send,
} from 'lucide-react';
import type {
  AssignmentLearningPlan,
  RombelId,
  ScheduleChangeRequest,
  ScheduleNotificationItem,
  ScheduleRequestType,
  SchoolProfile,
  SchoolTimetableConfig,
  SubjectInfo,
  TeachingAssignment,
  TeachingSchedule,
  TimetableDay,
} from '../../types/rapor';
import {
  AnimatedSection,
  BTN_PRIMARY,
  BTN_SECONDARY,
  EmptyState,
  FormField,
  Modal,
  SectionCard,
  SELECT_CLS,
  StatStrip,
  StatusBadge,
  TEXTAREA_CLS,
  ToolbarBar,
} from '../../shared/components';
import {
  buildTeacherPersonalScheduleView,
  buildTimetableCellKey,
  getTimetableDayLabel,
  type TimetableTeacherDirectoryItem,
} from '../../utils/timetable';
import { getEffectiveTimetablePeriods } from '../../utils/timetablePeriods';
import {
  buildScheduleCsvContent,
  findDateSlotAdjustments,
  getEffectiveRooms,
  getEffectiveTimetableStatus,
  isTimetablePublishedForTeachers,
  resolveCellRoom,
  resolveCellTimeRange,
  TIMETABLE_STATUS_LABELS,
} from '../../utils/timetableValidation';
import { getTodayLocalIsoDate } from '../../utils/attendance';
import { notifyError, notifySuccess } from '../../utils/notifications';

interface TeacherScheduleWorkspaceProps {
  config: SchoolTimetableConfig;
  school: SchoolProfile;
  subjects: SubjectInfo[];
  rombels: RombelId[];
  teachers: TimetableTeacherDirectoryItem[];
  subjectCodeMap: Record<string, string>;
  currentUserUid: string;
  currentUserName: string;
  assignments: Record<string, TeachingAssignment>;
  learningPlans: Record<string, AssignmentLearningPlan>;
  fallbackSchedules: TeachingSchedule[];
  changeRequests: ScheduleChangeRequest[];
  notifications: ScheduleNotificationItem[];
  onSubmitChangeRequest: (
    req: Omit<ScheduleChangeRequest, 'id' | 'requesterUid' | 'status' | 'createdAt' | 'updatedAt'>,
  ) => Promise<ScheduleChangeRequest>;
  onCancelChangeRequest: (req: ScheduleChangeRequest) => Promise<void>;
  onMarkNotificationRead: (notif: ScheduleNotificationItem) => Promise<void>;
  onPrint: () => void;
  onExportExcel: () => void;
  onOpenMySubjects: (assignmentId?: string) => void;
  onOpenClassAttendance: (rombel: RombelId) => void;
}

interface SelectedSlotDetail {
  day: TimetableDay;
  periodNo: number;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  rombel: RombelId;
  subjectId: string;
  subjectName: string;
  roomName: string;
  cellKey: string;
  isoDate?: string;
}

function addDaysToIso(iso: string, delta: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + delta);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function getIsoDateForWeekdayInWeek(anchorIso: string, targetDay: TimetableDay): string {
  const [y, m, d] = anchorIso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const jsDay = dt.getDay();
  const isoDay = jsDay === 0 ? 7 : jsDay;
  return addDaysToIso(anchorIso, targetDay - isoDay);
}

function getWeekdayFromIso(iso: string): TimetableDay {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const jsDay = dt.getDay();
  if (jsDay === 0) return 1;
  return jsDay as TimetableDay;
}

export const TeacherScheduleWorkspace: React.FC<TeacherScheduleWorkspaceProps> = ({
  config,
  school,
  subjects,
  rombels,
  teachers,
  subjectCodeMap,
  currentUserUid,
  currentUserName,
  assignments,
  learningPlans,
  fallbackSchedules,
  changeRequests,
  notifications,
  onSubmitChangeRequest,
  onCancelChangeRequest,
  onMarkNotificationRead,
  onPrint,
  onExportExcel,
  onOpenMySubjects,
  onOpenClassAttendance,
}) => {
  const todayIso = getTodayLocalIsoDate();
  const [selectedDateIso, setSelectedDateIso] = useState<string>(todayIso);
  // Default to Daily Agenda on mobile viewports, Weekly Grid on desktop/tablet
  const [viewMode, setViewMode] = useState<'weekly' | 'daily' | 'requests'>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'daily' : 'weekly',
  );
  const [selectedDetail, setSelectedDetail] = useState<SelectedSlotDetail | null>(null);

  const [showRequestForm, setShowRequestForm] = useState(false);
  const [reqType, setReqType] = useState<ScheduleRequestType>('reschedule');
  const [reqProposedDay, setReqProposedDay] = useState<TimetableDay>(1);
  const [reqProposedPeriod, setReqProposedPeriod] = useState<number>(1);
  const [reqProposedRoomId, setReqProposedRoomId] = useState<string>('');
  const [reqReason, setReqReason] = useState<string>('');
  const [isSubmittingReq, setIsSubmittingReq] = useState(false);

  const isPublished = isTimetablePublishedForTeachers(config);
  const pubStatus = getEffectiveTimetableStatus(config);
  const rooms = useMemo(() => getEffectiveRooms(config, rombels), [config, rombels]);
  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const teacherVisibleConfig = useMemo<SchoolTimetableConfig>(
    () => (isPublished ? config : { ...config, cells: {} }),
    [config, isPublished],
  );

  const personal = useMemo(() => {
    const teacherEntry = teachers.find((t) => t.uid === currentUserUid);
    return buildTeacherPersonalScheduleView({
      config: teacherVisibleConfig,
      teacherUid: currentUserUid,
      teacherName: teacherEntry?.name || currentUserName,
      teacherCode: teacherEntry?.code,
      subjects,
      rombels,
      subjectCodeMap,
      fallbackSchedules,
    });
  }, [
    teacherVisibleConfig,
    currentUserUid,
    currentUserName,
    teachers,
    subjects,
    rombels,
    subjectCodeMap,
    fallbackSchedules,
  ]);

  const summaryStats = useMemo(() => {
    const activeDaysSet = new Set<TimetableDay>();
    const rombelSet = new Set<RombelId>();
    let firstTime = '';
    let lastTime = '';
    let totalSessions = 0;

    for (const day of config.activeDays) {
      const rows = (personal.byDay[day] || []).filter((r) => !r.isBreak && r.subjectId);
      if (rows.length > 0) activeDaysSet.add(day);
      for (const r of rows) {
        totalSessions++;
        if (r.rombel) rombelSet.add(r.rombel);
        const [sTime, eTime] = r.timeRange.split(/[–-]/).map((t) => t.trim());
        if (sTime && (!firstTime || sTime < firstTime)) firstTime = sTime;
        if (eTime && (!lastTime || eTime > lastTime)) lastTime = eTime;
      }
    }

    const activeDayLabels = Array.from(activeDaysSet)
      .sort((a, b) => a - b)
      .map((d) => getTimetableDayLabel(d).slice(0, 3))
      .join(', ');

    return {
      totalJp: personal.totalScheduledJp,
      totalSessions,
      subjectCount: personal.subjectSummary.length,
      rombelCount: rombelSet.size,
      activeDayLabels: activeDayLabels || '-',
      timeWindow: firstTime && lastTime ? `${firstTime}–${lastTime}` : '-',
    };
  }, [config.activeDays, personal]);

  const selectedDay = getWeekdayFromIso(selectedDateIso);

  const myNotifications = useMemo(
    () =>
      notifications.filter(
        (n) => n.recipientUid === 'all' || n.recipientUid === currentUserUid,
      ),
    [notifications, currentUserUid],
  );
  const unreadNotifCount = useMemo(
    () => myNotifications.filter((n) => !n.readByUids.includes(currentUserUid)).length,
    [myNotifications, currentUserUid],
  );
  const myRequests = useMemo(
    () =>
      changeRequests
        .filter((r) => r.requesterUid === currentUserUid)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [changeRequests, currentUserUid],
  );
  const mySubstitutions = useMemo(
    () =>
      (config.substitutions || []).filter(
        (s) =>
          s.originalTeacherUid === currentUserUid || s.substituteTeacherUid === currentUserUid,
      ),
    [config.substitutions, currentUserUid],
  );

  const detailAssignment = useMemo(() => {
    if (!selectedDetail) return null;
    return (
      Object.values(assignments).find(
        (a) =>
          a.status === 'active' &&
          a.teacherUid === currentUserUid &&
          a.subjectId === selectedDetail.subjectId &&
          a.rombel === selectedDetail.rombel &&
          a.semester === config.semester,
      ) || null
    );
  }, [selectedDetail, assignments, currentUserUid, config.semester]);

  const detailLearningPlan = detailAssignment ? learningPlans[detailAssignment.id] || null : null;

  const openSlotDetail = (params: {
    day: TimetableDay;
    periodNo: number;
    rombel: RombelId;
    subjectId: string;
    subjectName: string;
    isoDate?: string;
  }) => {
    const cellKey = buildTimetableCellKey(params.day, params.periodNo, params.rombel);
    const cell = teacherVisibleConfig.cells[cellKey];
    const time = resolveCellTimeRange(teacherVisibleConfig, params.day, params.periodNo, cell);
    const room = cell ? resolveCellRoom(cell, params.rombel, rooms) : null;
    setSelectedDetail({
      day: params.day,
      periodNo: params.periodNo,
      startTime: time.startTime,
      endTime: time.endTime,
      durationMinutes: time.durationMinutes,
      rombel: params.rombel,
      subjectId: params.subjectId,
      subjectName: params.subjectName,
      roomName: cell?.roomName || room?.name || `Ruang Kelas ${params.rombel}`,
      cellKey,
      isoDate: params.isoDate,
    });
    setReqProposedDay(params.day);
    setReqProposedPeriod(params.periodNo);
    setShowRequestForm(false);
    setReqReason('');
  };

  const handleSubmitRequest = async () => {
    if (!selectedDetail) return;
    if (reqReason.trim().length < 3) {
      notifyError('Tuliskan alasan pengajuan perubahan jadwal minimal 3 karakter.');
      return;
    }
    setIsSubmittingReq(true);
    try {
      const targetRoom = rooms.find((r) => r.id === reqProposedRoomId);
      await onSubmitChangeRequest({
        timetableId: config.id,
        academicYear: config.academicYear,
        semester: config.semester,
        requesterName: currentUserName,
        requestType: reqType,
        sourceCellKey: selectedDetail.cellKey,
        sourceDay: selectedDetail.day,
        sourcePeriodNo: selectedDetail.periodNo,
        sourceRombel: selectedDetail.rombel,
        subjectId: selectedDetail.subjectId,
        ...(reqType !== 'room_change'
          ? { proposedDay: reqProposedDay, proposedPeriodNo: reqProposedPeriod }
          : {}),
        ...(targetRoom
          ? { proposedRoomId: targetRoom.id, proposedRoomName: targetRoom.name }
          : {}),
        reason: reqReason.trim(),
      });
      notifySuccess('Permintaan perubahan jadwal berhasil dikirim ke Operator/Admin.');
      setShowRequestForm(false);
      setSelectedDetail(null);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Gagal mengirim permintaan.');
    } finally {
      setIsSubmittingReq(false);
    }
  };

  const handleDownloadMyCsv = () => {
    const csv = buildScheduleCsvContent({
      config: teacherVisibleConfig,
      subjects,
      rombels,
      filterTeacherUid: currentUserUid,
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Jadwal_Mengajar_${currentUserName.replace(/\s+/g, '_')}_Sem${config.semester}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notifySuccess('Jadwal mengajar pribadi (CSV) berhasil diunduh.');
  };

  const dailyAgendaRows = useMemo(() => {
    const dayRows = personal.byDay[selectedDay] || [];
    return dayRows
      .filter((r) => !r.isBreak && r.subjectId && r.rombel)
      .map((r) => {
        const cellKey = buildTimetableCellKey(selectedDay, r.periodNo, r.rombel!);
        const cell = teacherVisibleConfig.cells[cellKey];
        const room = cell ? resolveCellRoom(cell, r.rombel!, rooms) : null;
        const time = resolveCellTimeRange(teacherVisibleConfig, selectedDay, r.periodNo, cell);
        const adjustments = findDateSlotAdjustments({
          config,
          isoDate: selectedDateIso,
          day: selectedDay,
          periodNo: r.periodNo,
          rombel: r.rombel!,
        });
        return {
          ...r,
          cellKey,
          durationMinutes: time.durationMinutes,
          roomName: cell?.roomName || room?.name || `Ruang Kelas ${r.rombel}`,
          substitution: adjustments.substitution,
          cancellation: adjustments.cancellation,
        };
      });
  }, [personal.byDay, selectedDay, teacherVisibleConfig, rooms, config, selectedDateIso]);

  const badgeAlertCount =
    unreadNotifCount + myRequests.filter((r) => r.status === 'pending').length;

  return (
    <AnimatedSection className="space-y-5">
      {/* Clean Notice when Draft / Unpublished */}
      {!isPublished && (
        <div className="rounded-xl bg-amber-50/70 border border-amber-200/80 px-4 py-3 text-xs text-amber-900 print:hidden">
          Jadwal resmi TA {config.academicYear} Semester {config.semester} masih berstatus{' '}
          <strong>{TIMETABLE_STATUS_LABELS[pubStatus]}</strong>.
          {personal.totalScheduledJp > 0
            ? ' Menampilkan jadwal tersinkron yang sudah aktif.'
            : ' Anda akan menerima notifikasi begitu Operator mempublikasikan jadwal.'}
        </div>
      )}

      {/* Simple Summary Strip */}
      <StatStrip
        columns={4}
        items={[
          {
            label: 'Total Jam Mengajar',
            value: `${summaryStats.totalJp} JP`,
            hint: `${summaryStats.totalSessions} sesi per pekan`,
            tone: 'sky',
          },
          {
            label: 'Mapel & Rombel',
            value: `${summaryStats.subjectCount} Mapel · ${summaryStats.rombelCount} Kelas`,
            hint: `TA ${config.academicYear} · Sem ${config.semester}`,
          },
          {
            label: 'Hari Mengajar',
            value: summaryStats.activeDayLabels,
            hint: 'Hari aktif pekan ini',
          },
          {
            label: 'Rentang Waktu',
            value: summaryStats.timeWindow,
            hint: config.publishedAt
              ? `Terbit ${new Date(config.publishedAt).toLocaleDateString('id-ID')}`
              : TIMETABLE_STATUS_LABELS[pubStatus],
          },
        ]}
      />

      {/* Unified Toolbar */}
      <ToolbarBar className="print:hidden">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 border border-slate-200/80 rounded-lg">
          <button
            type="button"
            onClick={() => setViewMode('weekly')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              viewMode === 'weekly'
                ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Mingguan
          </button>
          <button
            type="button"
            onClick={() => setViewMode('daily')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              viewMode === 'daily'
                ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Agenda Harian
          </button>
          <button
            type="button"
            onClick={() => setViewMode('requests')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              viewMode === 'requests'
                ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Bell className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Notifikasi &amp; Usulan</span>
            {badgeAlertCount > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-semibold tabular-nums">
                {badgeAlertCount}
              </span>
            )}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={handleDownloadMyCsv} className={BTN_SECONDARY}>
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>CSV</span>
          </button>
          <button type="button" onClick={onExportExcel} className={BTN_SECONDARY}>
            <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Excel</span>
          </button>
          <button type="button" onClick={onPrint} className={BTN_PRIMARY}>
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Cetak</span>
          </button>
        </div>
      </ToolbarBar>

      {/* VIEW 1: WEEKLY TIMETABLE GRID */}
      {viewMode === 'weekly' && (
        <SectionCard
          title="Jadwal Mingguan"
          description="Klik blok pembelajaran untuk membuka detail sesi, TP/KKTP, absensi, atau mengajukan perubahan."
          actions={
            <div className="flex items-center gap-1.5 print:hidden">
              <button
                type="button"
                onClick={() => setSelectedDateIso((prev) => addDaysToIso(prev, -7))}
                className={BTN_SECONDARY}
                title="Minggu Sebelumnya"
              >
                <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Lalu</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedDateIso(todayIso)}
                className={BTN_SECONDARY}
              >
                Minggu Ini
              </button>
              <button
                type="button"
                onClick={() => setSelectedDateIso((prev) => addDaysToIso(prev, 7))}
                className={BTN_SECONDARY}
                title="Minggu Berikutnya"
              >
                <span className="hidden sm:inline">Depan</span>
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          }
          noPadding
        >
          {personal.totalScheduledJp === 0 ? (
            <div className="p-6">
              <EmptyState
                title="Belum Ada Jadwal Mengajar"
                description={
                  isPublished
                    ? 'Belum ada sesi pembelajaran yang diterbitkan untuk akun Anda pada periode ini.'
                    : 'Jadwal sekolah untuk periode ini belum dipublikasikan oleh Operator/Admin.'
                }
                action={
                  <button
                    type="button"
                    onClick={() => onOpenMySubjects()}
                    className={BTN_SECONDARY}
                  >
                    Buka Mata Pelajaran Saya
                  </button>
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200/80 text-slate-600">
                  <tr>
                    <th className="px-3.5 py-2.5 text-left font-medium w-28 border-r border-slate-200/80">
                      Waktu
                    </th>
                    {config.activeDays.map((day) => {
                      const colDate = getIsoDateForWeekdayInWeek(selectedDateIso, day);
                      const isToday = colDate === todayIso;
                      return (
                        <th
                          key={day}
                          className={`px-3 py-2.5 text-left font-medium border-r last:border-r-0 border-slate-200/80 min-w-[144px] ${
                            isToday ? 'bg-sky-50/90 text-sky-900' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span>{getTimetableDayLabel(day)}</span>
                            {isToday && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-sky-100 text-sky-800">
                                Hari Ini
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] font-mono font-normal text-slate-400 mt-0.5 tabular-nums">
                            {colDate}
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {config.periods.filter((p) => p.isActive !== false).map((period) => {
                    if (period.isBreak) {
                      return (
                        <tr key={`break_${period.periodNo}`} className="bg-slate-50/80">
                          <td className="px-3.5 py-1.5 font-mono text-[11px] text-slate-500 border-r border-slate-200/80 whitespace-nowrap tabular-nums">
                            {period.startTime}–{period.endTime}
                          </td>
                          <td
                            colSpan={config.activeDays.length}
                            className="px-3 py-1.5 text-center text-[10px] font-semibold uppercase tracking-wider text-slate-500"
                          >
                            {period.label || 'Istirahat'}
                          </td>
                        </tr>
                      );
                    }
                    return (
                      <tr key={period.periodNo}>
                        <td className="px-3.5 py-2.5 font-mono text-[11px] text-slate-500 border-r border-slate-200/80 whitespace-nowrap align-top tabular-nums">
                          <div className="font-semibold text-slate-700">Jam {period.periodNo}</div>
                          <div>
                            {period.startTime}–{period.endTime}
                          </div>
                        </td>
                        {config.activeDays.map((day) => {
                          const slot = (personal.byDay[day] || []).find(
                            (r) => r.periodNo === period.periodNo,
                          );
                          const colDate = getIsoDateForWeekdayInWeek(selectedDateIso, day);
                          if (!slot || !slot.subjectId || !slot.rombel) {
                            return (
                              <td
                                key={`${day}_${period.periodNo}`}
                                className="px-2 py-2 text-center text-slate-200 border-r last:border-r-0 border-slate-100"
                              >
                                —
                              </td>
                            );
                          }
                          const cellKey = buildTimetableCellKey(day, period.periodNo, slot.rombel);
                          const cell = teacherVisibleConfig.cells[cellKey];
                          const room = cell ? resolveCellRoom(cell, slot.rombel, rooms) : null;
                          const adj = findDateSlotAdjustments({
                            config,
                            isoDate: colDate,
                            day,
                            periodNo: period.periodNo,
                            rombel: slot.rombel,
                          });
                          return (
                            <td
                              key={`${day}_${period.periodNo}`}
                              className="p-1.5 border-r last:border-r-0 border-slate-100 align-top"
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  openSlotDetail({
                                    day,
                                    periodNo: period.periodNo,
                                    rombel: slot.rombel!,
                                    subjectId: slot.subjectId!,
                                    subjectName: slot.subjectName || slot.subjectId!,
                                    isoDate: colDate,
                                  })
                                }
                                className={`w-full text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                                  adj.cancellation
                                    ? 'bg-rose-50/80 border-rose-200 text-rose-900 line-through'
                                    : adj.substitution
                                      ? 'bg-amber-50/80 border-amber-200 text-amber-950'
                                      : 'bg-sky-50/60 border-sky-200/80 hover:bg-sky-100/70 hover:border-sky-300 text-slate-900'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1.5">
                                  <span className="text-[11px] font-semibold text-sky-900">
                                    Kelas {slot.rombel}
                                  </span>
                                  {adj.cancellation ? (
                                    <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-rose-100 text-rose-800">
                                      Batal
                                    </span>
                                  ) : adj.substitution ? (
                                    <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                                      Pengganti
                                    </span>
                                  ) : null}
                                </div>
                                <div className="text-xs font-medium text-slate-900 truncate mt-1">
                                  {slot.subjectName}
                                </div>
                                <div className="text-[10px] text-slate-500 truncate mt-0.5">
                                  {cell?.roomName || room?.code || `Ruang ${slot.rombel}`}
                                </div>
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
          )}

          {/* Print Signature Block */}
          <div className="hidden print:flex justify-end p-6 text-xs text-slate-800">
            <div className="w-64 space-y-12">
              <div>
                <p>
                  {config.meta.regency || 'Kabupaten/Kota'},{' '}
                  {config.meta.scheduleDate || school.reportDate || '....................'}
                </p>
                <p className="font-medium">Kepala {school.schoolName}</p>
              </div>
              <div>
                <p className="font-semibold underline">
                  {school.headmasterName || '................'}
                </p>
                <p className="font-mono text-[11px]">NIP. {school.headmasterNip || '-'}</p>
              </div>
            </div>
          </div>
        </SectionCard>
      )}

      {/* VIEW 2: DAILY AGENDA (Timeline Layout — Ideal for Mobile) */}
      {viewMode === 'daily' && (
        <SectionCard
          title={`Agenda ${getTimetableDayLabel(selectedDay)}`}
          description={`Tanggal ${selectedDateIso} — tersusun sesuai urutan jam pelajaran.`}
          actions={
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedDateIso((p) => addDaysToIso(p, -1))}
                className={BTN_SECONDARY}
                aria-label="Hari sebelumnya"
              >
                <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setSelectedDateIso(todayIso)}
                className={BTN_SECONDARY}
              >
                Hari Ini
              </button>
              <button
                type="button"
                onClick={() => setSelectedDateIso((p) => addDaysToIso(p, 1))}
                className={BTN_SECONDARY}
                aria-label="Hari berikutnya"
              >
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <input
                type="date"
                aria-label="Pilih Tanggal Agenda"
                value={selectedDateIso}
                onChange={(e) => e.target.value && setSelectedDateIso(e.target.value)}
                className="h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700"
              />
            </div>
          }
        >
          {dailyAgendaRows.length === 0 ? (
            <EmptyState
              title={`Tidak Ada Jadwal ${getTimetableDayLabel(selectedDay)}`}
              description="Pilih tanggal atau hari lain untuk melihat agenda mengajar Anda."
            />
          ) : (
            <div className="divide-y divide-slate-100 -my-1">
              {dailyAgendaRows.map((row) => (
                <div
                  key={row.cellKey}
                  className="py-3.5 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5"
                >
                  {/* Time Column */}
                  <div className="sm:w-28 shrink-0 flex sm:flex-col items-baseline sm:items-start gap-2 sm:gap-0.5">
                    <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {row.timeRange}
                    </span>
                    <span className="text-[11px] text-slate-500 font-mono">
                      Jam {row.periodNo} · {row.durationMinutes} mnt
                    </span>
                  </div>

                  {/* Detail Block */}
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-sm font-semibold ${
                          row.cancellation
                            ? 'text-rose-800 line-through'
                            : 'text-slate-900'
                        }`}
                      >
                        {row.subjectName}
                      </span>
                      <StatusBadge tone="sky">Kelas {row.rombel}</StatusBadge>
                      {row.cancellation && <StatusBadge tone="rose">Dibatalkan</StatusBadge>}
                      {row.substitution && (
                        <StatusBadge tone="amber">
                          Pengganti: {row.substitution.substituteTeacherName}
                        </StatusBadge>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3" aria-hidden="true" />
                        {row.roomName}
                      </span>
                      {row.cancellation && (
                        <span className="text-rose-700">Alasan: {row.cancellation.reason}</span>
                      )}
                      {row.substitution && (
                        <span className="text-amber-800">Alasan: {row.substitution.reason}</span>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        openSlotDetail({
                          day: selectedDay,
                          periodNo: row.periodNo,
                          rombel: row.rombel!,
                          subjectId: row.subjectId!,
                          subjectName: row.subjectName || row.subjectId!,
                          isoDate: selectedDateIso,
                        })
                      }
                      className={BTN_SECONDARY}
                    >
                      Detail
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenClassAttendance(row.rombel!)}
                      className={BTN_PRIMARY}
                    >
                      Absensi
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      )}

      {/* VIEW 3: NOTIFICATIONS & REQUESTS */}
      {viewMode === 'requests' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <SectionCard
            title="Notifikasi Jadwal"
            description="Pemberitahuan publikasi, perubahan jam/ruangan, dan keputusan usulan."
            actions={
              <StatusBadge tone={unreadNotifCount > 0 ? 'amber' : 'neutral'}>
                {unreadNotifCount} Belum Dibaca
              </StatusBadge>
            }
          >
            {myNotifications.length === 0 ? (
              <EmptyState
                title="Belum Ada Notifikasi"
                description="Semua pemberitahuan jadwal Anda akan muncul di sini."
              />
            ) : (
              <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                {myNotifications.map((n) => {
                  const isRead = n.readByUids.includes(currentUserUid);
                  return (
                    <div
                      key={n.id}
                      className={`p-3.5 rounded-xl border text-xs space-y-1 ${
                        isRead
                          ? 'bg-white border-slate-200/70'
                          : 'bg-sky-50/60 border-sky-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold text-slate-900">{n.title}</span>
                        {!isRead && (
                          <button
                            type="button"
                            onClick={() => void onMarkNotificationRead(n)}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-800 hover:underline shrink-0 cursor-pointer"
                          >
                            <Check className="w-3 h-3" aria-hidden="true" />
                            Dibaca
                          </button>
                        )}
                      </div>
                      <p className="text-slate-600 leading-relaxed">{n.message}</p>
                      <div className="text-[10px] font-mono text-slate-400 tabular-nums">
                        {new Date(n.createdAt).toLocaleString('id-ID')}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </SectionCard>

          <SectionCard
            title="Permintaan Perubahan Saya"
            description="Klik blok pembelajaran pada tab Mingguan untuk mengajukan perubahan."
          >
            <div className="space-y-3">
              {myRequests.length === 0 ? (
                <EmptyState
                  title="Belum Ada Permintaan"
                  description="Anda belum mengajukan perubahan, tukar jadwal, atau ganti ruangan."
                />
              ) : (
                <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                  {myRequests.map((req) => (
                    <div
                      key={req.id}
                      className="p-3.5 rounded-xl border border-slate-200/80 text-xs space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">
                          {subjectMap.get(req.subjectId)?.name || req.subjectId} ·{' '}
                          {req.sourceRombel}
                        </span>
                        <StatusBadge
                          tone={
                            req.status === 'approved'
                              ? 'emerald'
                              : req.status === 'rejected'
                                ? 'rose'
                                : req.status === 'cancelled'
                                  ? 'neutral'
                                  : 'amber'
                          }
                        >
                          {req.status === 'pending'
                            ? 'Menunggu'
                            : req.status === 'approved'
                              ? 'Disetujui'
                              : req.status === 'rejected'
                                ? 'Ditolak'
                                : 'Dibatalkan'}
                        </StatusBadge>
                      </div>
                      <p className="text-slate-600">
                        {getTimetableDayLabel(req.sourceDay)} Jam {req.sourcePeriodNo}
                        {req.proposedDay
                          ? ` → ${getTimetableDayLabel(req.proposedDay)} Jam ${req.proposedPeriodNo || req.sourcePeriodNo}`
                          : ''}
                        {req.proposedRoomName ? ` · Ruang ${req.proposedRoomName}` : ''}
                      </p>
                      <p className="text-slate-700">{req.reason}</p>
                      {req.reviewNote && (
                        <p className="text-[11px] text-sky-900 bg-sky-50 rounded-lg px-2.5 py-1.5">
                          Catatan ({req.reviewedByName || 'Admin'}): {req.reviewNote}
                        </p>
                      )}
                      {req.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => void onCancelChangeRequest(req)}
                          className="text-[11px] font-medium text-rose-700 hover:underline cursor-pointer"
                        >
                          Batalkan Permintaan
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {mySubstitutions.length > 0 && (
                <div className="space-y-2 pt-3 border-t border-slate-100">
                  <h4 className="text-xs font-semibold text-slate-800">
                    Riwayat Guru Pengganti
                  </h4>
                  {mySubstitutions.map((s) => (
                    <div
                      key={s.id}
                      className="p-3 rounded-xl bg-amber-50/50 border border-amber-200/80 text-xs"
                    >
                      <div className="font-semibold text-slate-900">
                        {s.date} · Jam {s.periodNo} · Kelas {s.rombel} (
                        {subjectMap.get(s.subjectId)?.name || s.subjectId})
                      </div>
                      <p className="text-slate-700 mt-0.5">
                        {s.substituteTeacherUid === currentUserUid
                          ? `Menggantikan ${s.originalTeacherName}`
                          : `Digantikan oleh ${s.substituteTeacherName}`}{' '}
                        — {s.reason}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </SectionCard>
        </div>
      )}

      {/* SESSION DETAIL MODAL (Uses Global Shared Modal Component) */}
      <Modal
        open={Boolean(selectedDetail)}
        onClose={() => setSelectedDetail(null)}
        size="md"
        title={
          selectedDetail
            ? `${selectedDetail.subjectName} · Kelas ${selectedDetail.rombel}`
            : 'Detail Sesi'
        }
        subtitle={
          selectedDetail
            ? `${getTimetableDayLabel(selectedDetail.day)} · Jam ke-${selectedDetail.periodNo} (${selectedDetail.startTime}–${selectedDetail.endTime})`
            : undefined
        }
      >
        {selectedDetail && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                <div className="text-[11px] text-slate-500">Waktu &amp; Durasi</div>
                <div className="font-medium text-slate-900 mt-1 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-sky-800" aria-hidden="true" />
                  {selectedDetail.startTime}–{selectedDetail.endTime} ({selectedDetail.durationMinutes} mnt)
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                <div className="text-[11px] text-slate-500">Ruangan</div>
                <div className="font-medium text-slate-900 mt-1 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-sky-800" aria-hidden="true" />
                  {selectedDetail.roomName}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                <div className="text-[11px] text-slate-500">Periode &amp; Kurikulum</div>
                <div className="font-medium text-slate-900 mt-1">
                  TA {config.academicYear} Sem {config.semester} ·{' '}
                  {detailAssignment?.curriculum || 'Kurikulum Merdeka'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                <div className="text-[11px] text-slate-500">Status Penugasan</div>
                <div className="mt-1">
                  <StatusBadge tone={detailAssignment ? 'emerald' : 'sky'}>
                    {detailAssignment ? 'Penugasan Aktif' : 'Terjadwal'}
                  </StatusBadge>
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-sky-50/50 border border-sky-200/70 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sky-900 flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                  TP &amp; KKTP Terhubung
                </span>
                <StatusBadge tone="sky">
                  {detailLearningPlan?.learningTargets.length || 0} TP
                </StatusBadge>
              </div>
              {detailLearningPlan && detailLearningPlan.learningTargets.length > 0 ? (
                <ul className="space-y-1 text-[11px] text-slate-700 list-disc list-inside">
                  {detailLearningPlan.learningTargets.slice(0, 3).map((tp) => (
                    <li key={tp.id} className="truncate">
                      <strong>{tp.code}:</strong> {tp.description} ({tp.kktpItems.length} kriteria KKTP)
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[11px] text-slate-600">
                  Buka Perangkat Pembelajaran untuk mengelola TP, KKTP, dan materi sesi ini.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setSelectedDetail(null);
                  onOpenMySubjects(detailAssignment?.id);
                }}
                className={BTN_PRIMARY}
              >
                <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Perangkat Pembelajaran</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetRombel = selectedDetail.rombel;
                  setSelectedDetail(null);
                  onOpenClassAttendance(targetRombel);
                }}
                className={BTN_SECONDARY}
              >
                <CalendarDays className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Absensi Mapel</span>
              </button>
              <button
                type="button"
                onClick={() => setShowRequestForm((v) => !v)}
                className={BTN_SECONDARY}
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Ajukan Perubahan</span>
              </button>
            </div>

            {showRequestForm && (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
                <div className="font-semibold text-slate-900">
                  Ajukan Perubahan Jadwal
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <FormField label="Jenis Permintaan">
                    <select
                      value={reqType}
                      onChange={(e) => setReqType(e.target.value as ScheduleRequestType)}
                      className={SELECT_CLS}
                    >
                      <option value="reschedule">Pindah Hari / Jam</option>
                      <option value="swap">Tukar Jadwal</option>
                      <option value="session_change">Pergantian Sesi</option>
                      <option value="room_change">Ganti Ruangan</option>
                    </select>
                  </FormField>

                  {reqType === 'room_change' ? (
                    <FormField label="Usulan Ruangan">
                      <select
                        value={reqProposedRoomId}
                        onChange={(e) => setReqProposedRoomId(e.target.value)}
                        className={SELECT_CLS}
                      >
                        <option value="">Pilih ruangan...</option>
                        {rooms
                          .filter((r) => r.isActive)
                          .map((r) => (
                            <option key={r.id} value={r.id}>
                              [{r.code}] {r.name}
                            </option>
                          ))}
                      </select>
                    </FormField>
                  ) : (
                    <>
                      <FormField label="Usulan Hari">
                        <select
                          value={reqProposedDay}
                          onChange={(e) =>
                            setReqProposedDay(Number(e.target.value) as TimetableDay)
                          }
                          className={SELECT_CLS}
                        >
                          {config.activeDays.map((d) => (
                            <option key={d} value={d}>
                              {getTimetableDayLabel(d)}
                            </option>
                          ))}
                        </select>
                      </FormField>
                      <FormField label="Usulan Jam Ke-">
                        <select
                          value={reqProposedPeriod}
                          onChange={(e) => setReqProposedPeriod(Number(e.target.value))}
                          className={SELECT_CLS}
                        >
                          {getEffectiveTimetablePeriods(config, reqProposedDay)
                            .filter((p) => !p.isBreak)
                            .map((p) => (
                              <option key={p.periodNo} value={p.periodNo}>
                                Jam {p.periodNo} ({p.startTime}–{p.endTime})
                              </option>
                            ))}
                        </select>
                      </FormField>
                    </>
                  )}
                </div>
                <FormField label="Alasan Pengajuan" required>
                  <textarea
                    rows={2}
                    value={reqReason}
                    onChange={(e) => setReqReason(e.target.value)}
                    placeholder="Jelaskan alasan perubahan agar Operator dapat meninjau..."
                    className={TEXTAREA_CLS}
                  />
                </FormField>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowRequestForm(false)}
                    className={BTN_SECONDARY}
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={isSubmittingReq}
                    onClick={() => void handleSubmitRequest()}
                    className={BTN_PRIMARY}
                  >
                    <Send className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{isSubmittingReq ? 'Mengirim...' : 'Kirim'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </AnimatedSection>
  );
};
