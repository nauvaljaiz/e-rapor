import React, { useMemo, useState } from 'react';
import {
  Bell,
  BookOpen,
  Calendar,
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
  X,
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
  INPUT_CLS,
  StatStrip,
  StatusBadge,
} from '../../shared/components';
import {
  buildTeacherPersonalScheduleView,
  buildTimetableCellKey,
  getTimetableDayLabel,
  type TimetableTeacherDirectoryItem,
} from '../../utils/timetable';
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
  const jsDay = dt.getDay(); // 0=Sun..6=Sat
  const isoDay = jsDay === 0 ? 7 : jsDay;
  return addDaysToIso(anchorIso, targetDay - isoDay);
}

function getWeekdayFromIso(iso: string): TimetableDay {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const jsDay = dt.getDay();
  if (jsDay === 0) return 1; // Sunday defaults to Monday view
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
  const [viewMode, setViewMode] = useState<'weekly' | 'daily' | 'requests'>('weekly');
  const [selectedDetail, setSelectedDetail] = useState<SelectedSlotDetail | null>(null);

  // Change request form state inside detail modal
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

  // If unpublished, pass empty cells to view builder so unpublished drafts never leak as official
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

  // Extended teacher summary KPIs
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

  // Resolve matching assignment + TP/KKTP learning plan for clicked slot detail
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
      notifySuccess('Permintaan perubahan jadwal berhasil dikirim ke Operator/Admin Sekolah.');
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
          roomName: cell?.roomName || room?.name || `Ruang Kelas ${r.rombel}`,
          substitution: adjustments.substitution,
          cancellation: adjustments.cancellation,
        };
      });
  }, [personal.byDay, selectedDay, teacherVisibleConfig.cells, rooms, config, selectedDateIso]);

  return (
    <AnimatedSection className="space-y-4">
      {/* Publication Status & Quick Toolbar */}
      <div className="bg-white border border-slate-200/80 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode('weekly')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
              viewMode === 'weekly'
                ? 'bg-sky-800 border-sky-800 text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Jadwal Mingguan
          </button>
          <button
            type="button"
            onClick={() => setViewMode('daily')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
              viewMode === 'daily'
                ? 'bg-sky-800 border-sky-800 text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Agenda Harian
          </button>
          <button
            type="button"
            onClick={() => setViewMode('requests')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
              viewMode === 'requests'
                ? 'bg-sky-800 border-sky-800 text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            <span>Notifikasi &amp; Usulan</span>
            {(unreadNotifCount > 0 || myRequests.some((r) => r.status === 'pending')) && (
              <span className="px-1.5 py-0.5 rounded bg-amber-500 text-white text-[10px]">
                {unreadNotifCount + myRequests.filter((r) => r.status === 'pending').length}
              </span>
            )}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge tone={isPublished ? 'emerald' : 'amber'}>
            {TIMETABLE_STATUS_LABELS[pubStatus]}
            {config.version ? ` · v${config.version}` : ''}
          </StatusBadge>
          <button type="button" onClick={handleDownloadMyCsv} className={BTN_SECONDARY}>
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
          <button type="button" onClick={onExportExcel} className={BTN_SECONDARY}>
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Excel</span>
          </button>
          <button type="button" onClick={onPrint} className={BTN_PRIMARY}>
            <Printer className="w-3.5 h-3.5" />
            <span>Cetak Jadwal</span>
          </button>
        </div>
      </div>

      {!isPublished && (
        <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200/80 text-xs text-amber-900 print:hidden">
          <strong>Status Jadwal: {TIMETABLE_STATUS_LABELS[pubStatus]}.</strong> Matriks jadwal resmi untuk TA{' '}
          {config.academicYear} Semester {config.semester} belum dipublikasikan oleh Operator/Admin Sekolah.
          {personal.totalScheduledJp > 0
            ? ' Menampilkan jadwal mengajar tersinkron yang sudah aktif.'
            : ''}
        </div>
      )}

      {/* Teacher Summary KPIs */}
      <StatStrip
        columns={4}
        items={[
          {
            label: 'Total Jam Mengajar',
            value: `${summaryStats.totalJp} JP / pekan`,
            hint: `${summaryStats.totalSessions} sesi pembelajaran terjadwal`,
          },
          {
            label: 'Mapel & Rombel',
            value: `${summaryStats.subjectCount} Mapel · ${summaryStats.rombelCount} Kelas`,
            hint: `TA ${config.academicYear} · Sem ${config.semester}`,
          },
          {
            label: 'Hari Aktif Mengajar',
            value: summaryStats.activeDayLabels,
            hint: 'Klik blok jadwal untuk detail & TP/KKTP',
          },
          {
            label: 'Rentang Jam Mengajar',
            value: summaryStats.timeWindow,
            hint: config.publishedAt
              ? `Diperbarui ${new Date(config.publishedAt).toLocaleDateString('id-ID')}`
              : 'Menunggu publikasi terbaru',
          },
        ]}
      />

      {/* VIEW 1: WEEKLY TIMETABLE GRID */}
      {viewMode === 'weekly' && (
        <div className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Jadwal Mingguan · {currentUserName}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Klik blok mata pelajaran untuk melihat detail sesi, TP/KKTP, absensi mapel, atau mengajukan perubahan jadwal.
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => setSelectedDateIso((prev) => addDaysToIso(prev, -7))}
                className={BTN_SECONDARY}
                title="Minggu Sebelumnya"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Minggu Lalu</span>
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
                <span>Minggu Depan</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {personal.totalScheduledJp === 0 ? (
            <EmptyState
              title="Belum Ada Jadwal Mengajar Diterbitkan"
              description={
                isPublished
                  ? 'Belum ada sesi pembelajaran yang ditetapkan untuk akun Anda pada periode ini. Hubungi Operator/Admin Sekolah.'
                  : 'Jadwal sekolah untuk periode ini masih berstatus draft dan belum dipublikasikan oleh Operator/Admin Sekolah.'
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
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-xs border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
                  <tr>
                    <th className="px-3 py-2.5 text-left font-semibold w-28 border-r border-slate-200">
                      Jam / Waktu
                    </th>
                    {config.activeDays.map((day) => {
                      const colDate = getIsoDateForWeekdayInWeek(selectedDateIso, day);
                      const isToday = colDate === todayIso;
                      return (
                        <th
                          key={day}
                          className={`px-2.5 py-2.5 text-left font-semibold border-r last:border-r-0 border-slate-200 min-w-[140px] ${
                            isToday ? 'bg-sky-50/80 text-sky-900' : ''
                          }`}
                        >
                          <div>{getTimetableDayLabel(day)}</div>
                          <div className="text-[10px] font-mono font-normal text-slate-500">
                            {colDate}
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {config.periods.map((period) => {
                    if (period.isBreak) {
                      return (
                        <tr key={`break_${period.periodNo}`} className="bg-amber-50/50">
                          <td className="px-3 py-1.5 font-mono text-[11px] text-amber-900 border-r border-slate-200 whitespace-nowrap">
                            {period.startTime}–{period.endTime}
                          </td>
                          <td
                            colSpan={config.activeDays.length}
                            className="px-3 py-1.5 text-center text-[11px] font-semibold text-amber-800 tracking-wide"
                          >
                            {period.label || 'ISTIRAHAT'}
                          </td>
                        </tr>
                      );
                    }
                    return (
                      <tr key={period.periodNo} className="hover:bg-slate-50/40">
                        <td className="px-3 py-2 font-mono text-[11px] text-slate-600 border-r border-slate-200 whitespace-nowrap align-top">
                          <div className="font-semibold text-slate-800">Jam {period.periodNo}</div>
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
                                className="px-2 py-2 text-center text-slate-300 border-r last:border-r-0 border-slate-100"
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
                                className={`w-full text-left p-2 rounded-lg border transition-colors cursor-pointer ${
                                  adj.cancellation
                                    ? 'bg-rose-50 border-rose-200 text-rose-900 line-through'
                                    : adj.substitution
                                      ? 'bg-amber-50 border-amber-300 text-amber-950'
                                      : 'bg-sky-50/70 border-sky-200/90 hover:bg-sky-100/70 text-slate-900'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span className="font-semibold text-sky-900 text-[11px]">
                                    Kelas {slot.rombel}
                                  </span>
                                  {adj.cancellation ? (
                                    <span className="text-[9px] font-bold px-1 rounded bg-rose-600 text-white">
                                      BATAL
                                    </span>
                                  ) : adj.substitution ? (
                                    <span className="text-[9px] font-bold px-1 rounded bg-amber-600 text-white">
                                      PENGGANTI
                                    </span>
                                  ) : null}
                                </div>
                                <div className="text-xs font-medium text-slate-900 truncate mt-0.5">
                                  {slot.subjectName}
                                </div>
                                <div className="text-[10px] text-slate-500 truncate mt-0.5">
                                  {cell?.roomName || room?.code || `R-${slot.rombel}`}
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
          <div className="hidden print:flex justify-end pt-6 text-xs text-slate-800">
            <div className="w-64 space-y-12">
              <div>
                <p>
                  {config.meta.regency || 'Kabupaten/Kota'},{' '}
                  {config.meta.scheduleDate || school.reportDate || '....................'}
                </p>
                <p className="font-medium">Kepala {school.schoolName}</p>
              </div>
              <div>
                <p className="font-semibold underline">{school.headmasterName || '................'}</p>
                <p className="font-mono text-[11px]">NIP. {school.headmasterNip || '-'}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: DAILY AGENDA VIEW (Ideal for Mobile & Daily Teaching Flow) */}
      {viewMode === 'daily' && (
        <div className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-sky-800" />
                <span>
                  Agenda Harian · {getTimetableDayLabel(selectedDay)} ({selectedDateIso})
                </span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Urutan pembelajaran harian beserta ruangan, status pengganti/pembatalan, dan akses cepat absensi.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedDateIso((p) => addDaysToIso(p, -1))}
                className={BTN_SECONDARY}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Kemarin</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedDateIso(todayIso)}
                className={BTN_PRIMARY}
              >
                Hari Ini
              </button>
              <button
                type="button"
                onClick={() => setSelectedDateIso((p) => addDaysToIso(p, 1))}
                className={BTN_SECONDARY}
              >
                <span>Besok</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <input
                type="date"
                aria-label="Pilih Tanggal Agenda"
                value={selectedDateIso}
                onChange={(e) => e.target.value && setSelectedDateIso(e.target.value)}
                className="h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700"
              />
            </div>
          </div>

          {dailyAgendaRows.length === 0 ? (
            <EmptyState
              title={`Tidak Ada Jadwal Mengajar pada ${getTimetableDayLabel(selectedDay)}`}
              description="Pilih hari atau tanggal lain untuk melihat agenda mengajar Anda."
            />
          ) : (
            <div className="space-y-2.5">
              {dailyAgendaRows.map((row) => (
                <div
                  key={row.cellKey}
                  className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    row.cancellation
                      ? 'bg-rose-50/60 border-rose-200'
                      : row.substitution
                        ? 'bg-amber-50/60 border-amber-200'
                        : 'bg-slate-50/50 border-slate-200/80'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-sky-900 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded">
                        Jam {row.periodNo} · {row.timeRange}
                      </span>
                      <StatusBadge tone="sky">Kelas {row.rombel}</StatusBadge>
                      <span className="inline-flex items-center gap-1 text-slate-600">
                        <MapPin className="w-3 h-3" />
                        {row.roomName}
                      </span>
                      {row.cancellation && <StatusBadge tone="rose">Dibatalkan</StatusBadge>}
                      {row.substitution && (
                        <StatusBadge tone="amber">
                          Digantikan: {row.substitution.substituteTeacherName}
                        </StatusBadge>
                      )}
                    </div>
                    <div className="text-sm font-semibold text-slate-900">{row.subjectName}</div>
                    {row.cancellation && (
                      <p className="text-xs text-rose-800">Alasan: {row.cancellation.reason}</p>
                    )}
                    {row.substitution && (
                      <p className="text-xs text-amber-900">
                        Catatan Pengganti: {row.substitution.reason}
                      </p>
                    )}
                  </div>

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
                      Detail &amp; TP/KKTP
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenClassAttendance(row.rombel!)}
                      className={BTN_PRIMARY}
                    >
                      Absensi Mapel
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* VIEW 3: NOTIFICATIONS, MY REQUESTS & SUBSTITUTION HISTORY */}
      {viewMode === 'requests' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Personal Notifications */}
          <div className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <Bell className="w-4 h-4 text-sky-800" />
                <span>Notifikasi Jadwal Saya</span>
              </h3>
              <StatusBadge tone={unreadNotifCount > 0 ? 'amber' : 'neutral'}>
                {unreadNotifCount} Belum Dibaca
              </StatusBadge>
            </div>
            {myNotifications.length === 0 ? (
              <EmptyState
                title="Belum Ada Notifikasi Jadwal"
                description="Pemberitahuan publikasi jadwal, perubahan jam/ruangan, guru pengganti, dan keputusan permintaan Anda akan tampil di sini."
              />
            ) : (
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {myNotifications.map((n) => {
                  const isRead = n.readByUids.includes(currentUserUid);
                  return (
                    <div
                      key={n.id}
                      className={`p-3 rounded-lg border text-xs space-y-1 ${
                        isRead
                          ? 'bg-white border-slate-200/70'
                          : 'bg-sky-50/70 border-sky-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold text-slate-900">{n.title}</span>
                        {!isRead && (
                          <button
                            type="button"
                            onClick={() => void onMarkNotificationRead(n)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-800 hover:underline shrink-0"
                          >
                            <Check className="w-3 h-3" />
                            Tandai dibaca
                          </button>
                        )}
                      </div>
                      <p className="text-slate-700 leading-relaxed">{n.message}</p>
                      <div className="text-[10px] font-mono text-slate-400">
                        {new Date(n.createdAt).toLocaleString('id-ID')}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* My Change Requests & Substitution History */}
          <div className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-4">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">
                  Permintaan Perubahan Jadwal Saya
                </h3>
                <span className="text-[11px] text-slate-500">
                  Klik sesi di Jadwal Mingguan untuk mengajukan
                </span>
              </div>
              {myRequests.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center border border-dashed border-slate-200 rounded-lg">
                  Anda belum mengajukan permintaan perubahan jadwal.
                </p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {myRequests.map((req) => (
                    <div
                      key={req.id}
                      className="p-3 rounded-lg border border-slate-200 text-xs space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">
                          {subjectMap.get(req.subjectId)?.name || req.subjectId} · Kelas{' '}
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
                          ? ` → Usulan ${getTimetableDayLabel(req.proposedDay)} Jam ${req.proposedPeriodNo || req.sourcePeriodNo}`
                          : ''}
                        {req.proposedRoomName ? ` · Ruang ${req.proposedRoomName}` : ''}
                      </p>
                      <p className="text-slate-700">Alasan: {req.reason}</p>
                      {req.reviewNote && (
                        <p className="text-[11px] text-sky-900 bg-sky-50 rounded px-2 py-1">
                          Keputusan ({req.reviewedByName || 'Admin'}): {req.reviewNote}
                        </p>
                      )}
                      {req.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => void onCancelChangeRequest(req)}
                          className="text-[11px] font-semibold text-rose-700 hover:underline"
                        >
                          Batalkan Permintaan
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {mySubstitutions.length > 0 && (
              <div className="space-y-2 pt-3 border-t border-slate-100">
                <h4 className="text-xs font-semibold text-slate-800">
                  Riwayat Guru Pengganti Terkait Saya
                </h4>
                {mySubstitutions.map((s) => (
                  <div
                    key={s.id}
                    className="p-2.5 rounded-lg bg-amber-50/60 border border-amber-200/80 text-xs"
                  >
                    <div className="font-semibold text-slate-900">
                      {s.date} · Jam {s.periodNo} · Kelas {s.rombel} (
                      {subjectMap.get(s.subjectId)?.name || s.subjectId})
                    </div>
                    <p className="text-slate-700 mt-0.5">
                      {s.substituteTeacherUid === currentUserUid
                        ? `Anda bertugas menggantikan ${s.originalTeacherName}`
                        : `Digantikan oleh ${s.substituteTeacherName}`}{' '}
                      — {s.reason}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SESSION DETAIL MODAL (TP/KKTP + Quick Actions + Request Change) */}
      {selectedDetail && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4 print:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Detail Sesi Pembelajaran"
        >
          <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {selectedDetail.subjectName} · Kelas {selectedDetail.rombel}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {getTimetableDayLabel(selectedDetail.day)} · Jam ke-{selectedDetail.periodNo} (
                  {selectedDetail.startTime}–{selectedDetail.endTime})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDetail(null)}
                aria-label="Tutup detail jadwal"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/80">
                  <div className="text-[11px] text-slate-500">Waktu &amp; Durasi</div>
                  <div className="font-semibold text-slate-900 mt-0.5 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-sky-800" />
                    {selectedDetail.startTime}–{selectedDetail.endTime} ({selectedDetail.durationMinutes} mnt)
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/80">
                  <div className="text-[11px] text-slate-500">Ruangan</div>
                  <div className="font-semibold text-slate-900 mt-0.5 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-sky-800" />
                    {selectedDetail.roomName}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/80">
                  <div className="text-[11px] text-slate-500">Periode &amp; Kurikulum</div>
                  <div className="font-semibold text-slate-900 mt-0.5">
                    TA {config.academicYear} Sem {config.semester} ·{' '}
                    {detailAssignment?.curriculum || 'Kurikulum Merdeka'}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/80">
                  <div className="text-[11px] text-slate-500">Status Penugasan</div>
                  <div className="mt-0.5">
                    <StatusBadge tone={detailAssignment ? 'emerald' : 'sky'}>
                      {detailAssignment ? 'Penugasan Resmi Aktif' : 'Terjadwal di Matriks'}
                    </StatusBadge>
                  </div>
                </div>
              </div>

              {/* Connected TP & KKTP Summary */}
              <div className="p-3.5 rounded-lg bg-sky-50/60 border border-sky-200/80 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sky-900 flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5" />
                    Perangkat Pembelajaran (TP &amp; KKTP)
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
                    Kelola TP, KKTP, dan materi pembelajaran untuk sesi ini melalui halaman Mata Pelajaran Saya.
                  </p>
                )}
              </div>

              {/* Quick Actions */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDetail(null);
                    onOpenMySubjects(detailAssignment?.id);
                  }}
                  className={BTN_PRIMARY}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Buka Perangkat Pembelajaran</span>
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
                  <CalendarDays className="w-3.5 h-3.5" />
                  <span>Absensi Mapel</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowRequestForm((v) => !v)}
                  className={BTN_SECONDARY}
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Ajukan Perubahan Jadwal</span>
                </button>
              </div>

              {/* Inline Change Request Form */}
              {showRequestForm && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="font-semibold text-slate-900">
                    Formulir Permintaan Perubahan Jadwal (Menunggu Persetujuan Operator)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <FormField label="Jenis Permintaan">
                      <select
                        value={reqType}
                        onChange={(e) => setReqType(e.target.value as ScheduleRequestType)}
                        className={INPUT_CLS}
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
                          className={INPUT_CLS}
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
                            className={INPUT_CLS}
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
                            className={INPUT_CLS}
                          >
                            {config.periods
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
                  <FormField label="Alasan Pengajuan">
                    <textarea
                      rows={2}
                      value={reqReason}
                      onChange={(e) => setReqReason(e.target.value)}
                      placeholder="Jelaskan alasan perubahan jadwal agar Operator dapat meninjau..."
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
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
                      <Send className="w-3.5 h-3.5" />
                      <span>{isSubmittingReq ? 'Mengirim...' : 'Kirim Permintaan'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </AnimatedSection>
  );
};
