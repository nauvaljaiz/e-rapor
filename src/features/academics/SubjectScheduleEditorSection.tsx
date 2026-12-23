import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  PauseCircle,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { ConfirmModal } from '../../shared/components/ConfirmModal';
import { AnimatedBanner, AnimatedCollapse } from '../../shared/components/MotionPrimitives';
import { formatCloudErrorMessage } from '../../services/raporStorage';
import type {
  AdminUserRecord,
  IsoWeekday,
  RombelId,
  SchoolMemberRecord,
  Semester,
  SubjectInfo,
  TeachingSchedule,
} from '../../types/rapor';
import { getIsoWeekdayLabel, ISO_WEEKDAY_LABELS } from '../../utils/attendanceAccess';
import { compareRombelIds } from '../../utils/grading';
import {
  buildTeachingScheduleId,
  findScheduleTimeConflict,
  isValidScheduleTime,
  resolveDefaultScheduleTeacher,
  suggestNextAvailableTimeSlot,
} from '../../utils/subjectAttendance';
import { notifyError, notifySuccess } from '../../utils/notifications';

interface SubjectScheduleEditorSectionProps {
  subject: SubjectInfo;
  allSubjects: SubjectInfo[];
  isSubjectPersisted: boolean;
  activeRombels: RombelId[];
  schedules: Record<string, TeachingSchedule>;
  schoolMembers: SchoolMemberRecord[];
  adminUsers: AdminUserRecord[];
  defaultSemester: Semester;
  academicYear: string;
  isAdmin: boolean;
  currentUserUid?: string;
  onSaveSchedule?: (schedule: Omit<TeachingSchedule, 'id'> & { id?: string }) => Promise<void>;
  onDeleteSchedule?: (scheduleId: string) => Promise<void>;
}

const WEEKDAYS: IsoWeekday[] = [1, 2, 3, 4, 5, 6, 7];

interface InlineSlotForm {
  id?: string;
  rombel: RombelId;
  teacherUid: string;
  dayOfWeek: IsoWeekday;
  startTime: string;
  endTime: string;
  isActive: boolean;
  notes: string;
}

export const SubjectScheduleEditorSection: React.FC<SubjectScheduleEditorSectionProps> = ({
  subject,
  allSubjects,
  isSubjectPersisted,
  activeRombels,
  schedules,
  schoolMembers,
  adminUsers,
  defaultSemester,
  academicYear,
  isAdmin,
  currentUserUid,
  onSaveSchedule,
  onDeleteSchedule,
}) => {
  const [selectedSemester, setSelectedSemester] = useState<Semester>(defaultSemester);
  const [selectedYear, setSelectedYear] = useState<string>(academicYear || '2025/2026');
  const [slotForm, setSlotForm] = useState<InlineSlotForm | null>(null);
  const [slotError, setSlotError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isSavingSlot, setIsSavingSlot] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<TeachingSchedule | null>(null);
  const [isDeletingSlot, setIsDeletingSlot] = useState(false);

  useEffect(() => {
    setSelectedSemester(defaultSemester);
  }, [defaultSemester]);

  useEffect(() => {
    setSelectedYear(academicYear || '2025/2026');
  }, [academicYear]);

  useEffect(() => {
    setSlotForm(null);
    setSlotError(null);
    setStatusMessage(null);
  }, [subject.id]);

  const canEditSchedules = isAdmin && Boolean(onSaveSchedule);
  const cleanYear = selectedYear.trim() || academicYear || '2025/2026';

  const teacherOptions = useMemo(() => {
    const byUid = new Map<string, { uid: string; label: string; email?: string; isAdmin?: boolean }>();
    for (const m of schoolMembers) {
      byUid.set(m.uid, {
        uid: m.uid,
        label: m.displayName || m.email || m.uid,
        email: m.email,
        isAdmin: m.role === 'admin',
      });
    }
    for (const a of adminUsers) {
      if (!byUid.has(a.uid)) {
        byUid.set(a.uid, {
          uid: a.uid,
          label: a.displayName || a.email || a.uid,
          email: a.email,
          isAdmin: true,
        });
      }
    }
    return Array.from(byUid.values()).sort((a, b) =>
      a.label.localeCompare(b.label, 'id', { sensitivity: 'base' }),
    );
  }, [schoolMembers, adminUsers]);

  const subjectNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of allSubjects) {
      map.set(s.id, s.shortName || s.name || s.code);
    }
    map.set(subject.id, subject.shortName || subject.name || subject.code);
    return map;
  }, [allSubjects, subject]);

  const sortedRombels = useMemo(
    () => Array.from(new Set(activeRombels)).sort(compareRombelIds),
    [activeRombels],
  );

  const periodSchedules = useMemo(() => {
    return Object.values(schedules).filter(
      (sch) =>
        sch.semester === selectedSemester &&
        sch.academicYear.trim() === cleanYear,
    );
  }, [schedules, selectedSemester, cleanYear]);

  const slotsByRombel = useMemo(() => {
    const grouped = new Map<RombelId, TeachingSchedule[]>();
    for (const sch of periodSchedules) {
      if (sch.subjectId !== subject.id) continue;
      if (!isAdmin && currentUserUid && sch.teacherUid !== currentUserUid) continue;
      const arr = grouped.get(sch.rombel) || [];
      arr.push(sch);
      grouped.set(sch.rombel, arr);
    }
    for (const arr of grouped.values()) {
      arr.sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime));
    }
    return grouped;
  }, [periodSchedules, subject.id, isAdmin, currentUserUid]);

  const scheduledRombelCount = useMemo(() => {
    let count = 0;
    for (const rombel of sortedRombels) {
      const list = slotsByRombel.get(rombel) || [];
      if (list.some((s) => s.isActive)) count++;
    }
    return count;
  }, [sortedRombels, slotsByRombel]);

  const resolveTeacherForRombel = (rombel: RombelId) =>
    resolveDefaultScheduleTeacher({
      subject,
      rombel,
      teacherOptions,
      currentUserUid,
    });

  const activeResolvedTeacher = useMemo(
    () =>
      slotForm
        ? resolveDefaultScheduleTeacher({
            subject,
            rombel: slotForm.rombel,
            teacherOptions,
            currentUserUid,
          })
        : null,
    [slotForm, subject, teacherOptions, currentUserUid],
  );

  const liveConflict = useMemo(() => {
    if (!slotForm || !slotForm.isActive) return null;
    if (!isValidScheduleTime(slotForm.startTime) || !isValidScheduleTime(slotForm.endTime)) {
      return null;
    }
    return findScheduleTimeConflict(
      periodSchedules,
      {
        id: slotForm.id,
        rombel: slotForm.rombel,
        subjectId: subject.id,
        teacherUid: slotForm.teacherUid,
        dayOfWeek: slotForm.dayOfWeek,
        startTime: slotForm.startTime,
        endTime: slotForm.endTime,
        semester: selectedSemester,
        academicYear: cleanYear,
        isActive: slotForm.isActive,
      },
      { subjectNameById },
    );
  }, [slotForm, periodSchedules, subject.id, selectedSemester, cleanYear, subjectNameById]);

  const timeOrderError = useMemo(() => {
    if (!slotForm) return null;
    if (!isValidScheduleTime(slotForm.startTime) || !isValidScheduleTime(slotForm.endTime)) {
      return 'Format jam mengajar harus HH:mm (contoh 07:30).';
    }
    if (slotForm.endTime <= slotForm.startTime) {
      return 'Jam selesai harus lebih besar dari jam mulai.';
    }
    return null;
  }, [slotForm]);

  const handleOpenAddSlot = (rombel: RombelId) => {
    const resolvedTeacher = resolveTeacherForRombel(rombel);
    const teacherUid = resolvedTeacher.teacherUid;
    const existingForRombel = slotsByRombel.get(rombel) || [];
    const usedDays = new Set(existingForRombel.map((s) => s.dayOfWeek));
    const defaultDay: IsoWeekday = ([1, 2, 3, 4, 5] as IsoWeekday[]).find((d) => !usedDays.has(d)) || 1;
    const suggested = suggestNextAvailableTimeSlot(periodSchedules, {
      rombel,
      subjectId: subject.id,
      teacherUid,
      dayOfWeek: defaultDay,
      semester: selectedSemester,
      academicYear: cleanYear,
    });
    setSlotError(null);
    setStatusMessage(null);
    setSlotForm({
      rombel,
      teacherUid,
      dayOfWeek: defaultDay,
      startTime: suggested.startTime,
      endTime: suggested.endTime,
      isActive: true,
      notes: '',
    });
  };

  const handleOpenEditSlot = (sch: TeachingSchedule) => {
    setSlotError(null);
    setStatusMessage(null);
    setSlotForm({
      id: sch.id,
      rombel: sch.rombel,
      teacherUid: sch.teacherUid,
      dayOfWeek: sch.dayOfWeek,
      startTime: sch.startTime,
      endTime: sch.endTime,
      isActive: sch.isActive,
      notes: sch.notes || '',
    });
  };

  const handleSuggestNextTime = () => {
    if (!slotForm) return;
    const suggested = suggestNextAvailableTimeSlot(
      periodSchedules.filter((s) => s.id !== slotForm.id),
      {
        rombel: slotForm.rombel,
        subjectId: subject.id,
        teacherUid: slotForm.teacherUid,
        dayOfWeek: slotForm.dayOfWeek,
        semester: selectedSemester,
        academicYear: cleanYear,
      },
    );
    setSlotForm((prev) =>
      prev ? { ...prev, startTime: suggested.startTime, endTime: suggested.endTime } : null,
    );
    setSlotError(null);
  };

  const handleSaveSlot = async () => {
    if (!slotForm || !onSaveSchedule) return;
    setSlotError(null);
    setStatusMessage(null);

    if (!isSubjectPersisted) {
      setSlotError('Simpan mata pelajaran terlebih dahulu sebelum menambahkan jam mengajar.');
      return;
    }
    if (!slotForm.teacherUid) {
      setSlotError('Pilih akun guru pengajar terlebih dahulu.');
      return;
    }
    if (!isValidScheduleTime(slotForm.startTime) || !isValidScheduleTime(slotForm.endTime)) {
      setSlotError('Format jam mengajar harus HH:mm (contoh 07:30).');
      return;
    }
    if (slotForm.endTime <= slotForm.startTime) {
      setSlotError('Jam selesai harus lebih besar dari jam mulai.');
      return;
    }

    const activeConflict = findScheduleTimeConflict(
      periodSchedules,
      {
        id: slotForm.id,
        rombel: slotForm.rombel,
        subjectId: subject.id,
        teacherUid: slotForm.teacherUid,
        dayOfWeek: slotForm.dayOfWeek,
        startTime: slotForm.startTime,
        endTime: slotForm.endTime,
        semester: selectedSemester,
        academicYear: cleanYear,
        isActive: slotForm.isActive,
      },
      { subjectNameById },
    );
    if (activeConflict?.blocking) {
      setSlotError(activeConflict.message);
      return;
    }

    const resolvedDefault = resolveTeacherForRombel(slotForm.rombel);
    const teacher = teacherOptions.find((t) => t.uid === slotForm.teacherUid);
    const teacherName =
      resolvedDefault.teacherUid === slotForm.teacherUid &&
      resolvedDefault.source !== 'fallback' &&
      resolvedDefault.teacherName
        ? resolvedDefault.teacherName
        : teacher?.label || slotForm.teacherUid;
    const scheduleId =
      slotForm.id ||
      buildTeachingScheduleId({
        semester: selectedSemester,
        academicYear: cleanYear,
        rombel: slotForm.rombel,
        subjectId: subject.id,
        dayOfWeek: slotForm.dayOfWeek,
        startTime: slotForm.startTime,
      });

    setIsSavingSlot(true);
    try {
      await onSaveSchedule({
        id: scheduleId,
        rombel: slotForm.rombel,
        subjectId: subject.id,
        teacherUid: slotForm.teacherUid,
        teacherName,
        dayOfWeek: slotForm.dayOfWeek,
        startTime: slotForm.startTime,
        endTime: slotForm.endTime,
        semester: selectedSemester,
        academicYear: cleanYear,
        isActive: slotForm.isActive,
        ...(slotForm.notes.trim() ? { notes: slotForm.notes.trim().slice(0, 200) } : {}),
      });
      const msg = `Jam ${subject.shortName || subject.name} Kelas ${slotForm.rombel} (${getIsoWeekdayLabel(slotForm.dayOfWeek)} ${slotForm.startTime}–${slotForm.endTime}) berhasil disimpan.`;
      setStatusMessage(msg);
      notifySuccess(msg);
      setSlotForm(null);
    } catch (err) {
      const msg = `Gagal menyimpan jam mengajar: ${formatCloudErrorMessage(err)}`;
      setSlotError(msg);
      notifyError(msg);
    } finally {
      setIsSavingSlot(false);
    }
  };

  const handleToggleSlotActive = async (sch: TeachingSchedule) => {
    if (!onSaveSchedule) return;
    setSlotError(null);
    setStatusMessage(null);
    const nextActive = !sch.isActive;
    if (nextActive) {
      const conflict = findScheduleTimeConflict(
        periodSchedules,
        {
          id: sch.id,
          rombel: sch.rombel,
          subjectId: sch.subjectId,
          teacherUid: sch.teacherUid,
          dayOfWeek: sch.dayOfWeek,
          startTime: sch.startTime,
          endTime: sch.endTime,
          semester: sch.semester,
          academicYear: sch.academicYear,
          isActive: true,
        },
        { subjectNameById },
      );
      if (conflict?.blocking) {
        setSlotError(`Tidak dapat mengaktifkan jadwal ini. ${conflict.message}`);
        notifyError(conflict.message);
        return;
      }
    }
    try {
      await onSaveSchedule({ ...sch, isActive: nextActive });
      const msg = nextActive
        ? `Jadwal Kelas ${sch.rombel} (${getIsoWeekdayLabel(sch.dayOfWeek)} ${sch.startTime}) diaktifkan.`
        : `Jadwal Kelas ${sch.rombel} (${getIsoWeekdayLabel(sch.dayOfWeek)} ${sch.startTime}) dinonaktifkan.`;
      setStatusMessage(msg);
      notifySuccess(msg);
    } catch (err) {
      const msg = `Gagal mengubah status jam: ${formatCloudErrorMessage(err)}`;
      setSlotError(msg);
      notifyError(msg);
    }
  };

  const handleConfirmDeleteSlot = async () => {
    if (!pendingDelete || !onDeleteSchedule) return;
    setIsDeletingSlot(true);
    setSlotError(null);
    try {
      await onDeleteSchedule(pendingDelete.id);
      const msg = `Jam mengajar Kelas ${pendingDelete.rombel} (${getIsoWeekdayLabel(pendingDelete.dayOfWeek)} ${pendingDelete.startTime}) dihapus.`;
      setPendingDelete(null);
      setStatusMessage(msg);
      notifySuccess(msg);
    } catch (err) {
      const msg = `Gagal menghapus jam mengajar: ${formatCloudErrorMessage(err)}`;
      setSlotError(msg);
      notifyError(msg);
    } finally {
      setIsDeletingSlot(false);
    }
  };

  const extraRombelsWithSchedules = useMemo(() => {
    const activeSet = new Set(sortedRombels);
    return Array.from(slotsByRombel.keys())
      .filter((r) => !activeSet.has(r))
      .sort(compareRombelIds);
  }, [sortedRombels, slotsByRombel]);

  const displayedRombels = useMemo(
    () => [...sortedRombels, ...extraRombelsWithSchedules],
    [sortedRombels, extraRombelsWithSchedules],
  );

  return (
    <div
      data-testid="subject-schedule-section"
      className="space-y-4 pt-5 border-t border-slate-200"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-sky-800 text-white flex items-center justify-center shrink-0 mt-0.5">
            <CalendarClock className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                5. Atur Jam Mengajar per Rombel
              </h3>
              <span className="text-[11px] font-medium tabular-nums text-sky-900 bg-sky-50 border border-sky-200 rounded px-2 py-0.5">
                {scheduledRombelCount}/{sortedRombels.length} rombel terjadwal
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
              Setiap rombel memiliki jamnya masing-masing dan tidak boleh bentrok di kelas atau guru yang sama.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <select
            aria-label="Semester jadwal mapel"
            value={selectedSemester}
            onChange={(e) => {
              setSelectedSemester(e.target.value === '2' ? '2' : '1');
              setSlotForm(null);
            }}
            className="h-9 px-2.5 text-xs bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
          >
            <option value="1">Semester 1</option>
            <option value="2">Semester 2</option>
          </select>
          <input
            type="text"
            aria-label="Tahun ajaran jadwal mapel"
            maxLength={20}
            value={selectedYear}
            onChange={(e) => {
              setSelectedYear(e.target.value);
              setSlotForm(null);
            }}
            placeholder="2025/2026"
            className="w-28 h-9 px-2.5 text-xs font-mono bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
          />
        </div>
      </div>

      {!isAdmin && (
        <div className="bg-slate-50 border border-slate-200 text-slate-700 px-3.5 py-2.5 rounded-lg text-xs">
          Jam mengajar per rombel diatur oleh Admin Sekolah. Anda melihat jadwal yang ditugaskan kepada akun Anda.
        </div>
      )}

      {isAdmin && !isSubjectPersisted && (
        <div className="bg-amber-50 border border-amber-200 text-amber-900 px-3.5 py-2.5 rounded-lg text-xs font-medium">
          Mata pelajaran baru ini belum tersimpan. Klik <strong>Simpan &amp; Sinkronkan ke Input Nilai</strong> terlebih dahulu sebelum mengatur jam mengajar per rombel.
        </div>
      )}

      <AnimatedBanner show={Boolean(slotError)} bannerKey="subject-slot-error">
        <div
          role="alert"
          className="bg-rose-50 border border-rose-200 text-rose-900 px-3.5 py-2.5 rounded-lg text-xs font-medium"
        >
          {slotError}
        </div>
      </AnimatedBanner>

      <AnimatedBanner show={Boolean(statusMessage)} bannerKey="subject-slot-status">
        <div
          role="status"
          className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-3.5 py-2.5 rounded-lg text-xs font-medium"
        >
          {statusMessage}
        </div>
      </AnimatedBanner>

      {displayedRombels.length === 0 ? (
        <div className="py-6 px-4 text-center border border-dashed border-slate-300 rounded-xl bg-slate-50/50 text-xs text-slate-500">
          Pilih minimal satu kelas / rombel pada bagian <strong>3. Kelas / Rombel yang Diajar</strong> untuk mulai mengatur jam.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {displayedRombels.map((rombel) => {
            const rombelSlots = slotsByRombel.get(rombel) || [];
            const isEditingThisRombel = slotForm?.rombel === rombel;
            const activeCount = rombelSlots.filter((s) => s.isActive).length;
            const isUnselectedRombel = !sortedRombels.includes(rombel);

            return (
              <div
                key={rombel}
                data-testid={`rombel-schedule-card-${rombel}`}
                className="border border-slate-200 rounded-xl bg-slate-50/40 overflow-hidden"
              >
                <div className="px-3.5 py-2.5 bg-white border-b border-slate-200/80 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-xs font-bold text-slate-900 bg-slate-100 border border-slate-200 rounded px-2 py-0.5 shrink-0">
                      Kelas {rombel}
                    </span>
                    <span className="text-[11px] text-slate-500 tabular-nums truncate">
                      {activeCount > 0 ? `${activeCount} jam aktif` : 'Belum ada jam'}
                      {isUnselectedRombel ? ' · di luar pilihan rombel' : ''}
                    </span>
                  </div>

                  {canEditSchedules && !isEditingThisRombel && (
                    <button
                      type="button"
                      disabled={!isSubjectPersisted}
                      data-testid={`add-slot-btn-${rombel}`}
                      onClick={() => handleOpenAddSlot(rombel)}
                      className="inline-flex items-center gap-1 h-8 px-2.5 text-[11px] font-medium text-sky-900 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      Tambah Jam
                    </button>
                  )}
                </div>

                <div className="p-3 space-y-2">
                  {rombelSlots.length === 0 && !isEditingThisRombel ? (
                    <p className="text-xs text-slate-400 italic px-1 py-1">
                      Belum ada jam mengajar untuk Kelas {rombel} pada Semester {selectedSemester} ({cleanYear}).
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-200/80 border border-slate-200 rounded-lg bg-white overflow-hidden">
                      {rombelSlots.map((sch) => {
                        const existingConflict = sch.isActive
                          ? findScheduleTimeConflict(
                              periodSchedules,
                              {
                                id: sch.id,
                                rombel: sch.rombel,
                                subjectId: sch.subjectId,
                                teacherUid: sch.teacherUid,
                                dayOfWeek: sch.dayOfWeek,
                                startTime: sch.startTime,
                                endTime: sch.endTime,
                                semester: sch.semester,
                                academicYear: sch.academicYear,
                                isActive: true,
                              },
                              { subjectNameById },
                            )
                          : null;

                        return (
                          <div
                            key={sch.id}
                            className={`px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                              sch.isActive ? 'bg-white' : 'bg-slate-50 text-slate-500'
                            }`}
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                                <span className="font-semibold text-slate-900">
                                  {getIsoWeekdayLabel(sch.dayOfWeek)}
                                </span>
                                <span className="inline-flex items-center gap-1 font-mono font-semibold tabular-nums text-sky-900 bg-sky-50 border border-sky-200 rounded px-1.5 py-0.5 text-[11px]">
                                  <Clock className="w-3 h-3" aria-hidden="true" />
                                  {sch.startTime}–{sch.endTime}
                                </span>
                                <span className="text-slate-600 truncate">
                                  {sch.teacherName}
                                </span>
                                {sch.isActive ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                                    <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                                    Aktif
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                                    <PauseCircle className="w-3 h-3" aria-hidden="true" />
                                    Nonaktif
                                  </span>
                                )}
                              </div>
                              {sch.notes && (
                                <p className="text-[11px] text-slate-500 truncate">{sch.notes}</p>
                              )}
                              {existingConflict && (
                                <p
                                  className={`inline-flex items-start gap-1 text-[11px] font-medium ${
                                    existingConflict.blocking ? 'text-rose-700' : 'text-amber-700'
                                  }`}
                                >
                                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                                  <span>{existingConflict.message}</span>
                                </p>
                              )}
                            </div>

                            {canEditSchedules && (
                              <div className="flex items-center gap-1 shrink-0 self-end sm:self-center">
                                <button
                                  type="button"
                                  onClick={() => void handleToggleSlotActive(sch)}
                                  className="px-2 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50"
                                >
                                  {sch.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Ubah jam ${rombel} ${getIsoWeekdayLabel(sch.dayOfWeek)} ${sch.startTime}`}
                                  onClick={() => handleOpenEditSlot(sch)}
                                  className="p-1.5 text-sky-800 hover:bg-sky-50 rounded border border-transparent hover:border-sky-200"
                                >
                                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Hapus jam ${rombel} ${getIsoWeekdayLabel(sch.dayOfWeek)} ${sch.startTime}`}
                                  onClick={() => setPendingDelete(sch)}
                                  className="p-1.5 text-rose-700 hover:bg-rose-50 rounded border border-transparent hover:border-rose-200"
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <AnimatedCollapse
                    show={Boolean(isEditingThisRombel && slotForm)}
                    collapseKey={`slot-editor-${rombel}-${slotForm?.id || 'new'}`}
                  >
                    {slotForm && (
                    <div
                      data-testid="subject-schedule-editor"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && (e.target as HTMLElement).tagName !== 'BUTTON') {
                          e.preventDefault();
                          if (
                            !isSavingSlot &&
                            !timeOrderError &&
                            !liveConflict?.blocking &&
                            slotForm.teacherUid
                          ) {
                            void handleSaveSlot();
                          }
                        }
                      }}
                      className="border border-sky-300 bg-white rounded-lg p-3.5 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200">
                        <h4 className="text-xs font-semibold text-sky-950">
                          {slotForm.id ? `Ubah Jam Kelas ${rombel}` : `Tambah Jam Kelas ${rombel}`}
                        </h4>
                        <button
                          type="button"
                          aria-label="Tutup form jam"
                          onClick={() => {
                            setSlotForm(null);
                            setSlotError(null);
                          }}
                          className="p-1 text-slate-500 hover:text-slate-900 rounded"
                        >
                          <X className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>

                      {timeOrderError && (
                        <div
                          role="alert"
                          className="bg-rose-50 border border-rose-200 text-rose-900 px-3 py-2 rounded-lg text-[11px] font-medium"
                        >
                          {timeOrderError}
                        </div>
                      )}

                      {!timeOrderError && liveConflict && (
                        <div
                          role={liveConflict.blocking ? 'alert' : 'status'}
                          className={
                            liveConflict.blocking
                              ? 'bg-rose-50 border border-rose-200 text-rose-900 px-3 py-2 rounded-lg text-[11px] font-medium'
                              : 'bg-amber-50 border border-amber-200 text-amber-900 px-3 py-2 rounded-lg text-[11px] font-medium'
                          }
                        >
                          {liveConflict.message}
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-700 mb-1">
                            Hari
                          </label>
                          <select
                            data-testid="slot-day-select"
                            value={slotForm.dayOfWeek}
                            onChange={(e) =>
                              setSlotForm((prev) =>
                                prev
                                  ? { ...prev, dayOfWeek: Number(e.target.value) as IsoWeekday }
                                  : null,
                              )
                            }
                            className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                          >
                            {WEEKDAYS.map((d) => (
                              <option key={d} value={d}>
                                {ISO_WEEKDAY_LABELS[d]}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-slate-700 mb-1">
                            Jam Mulai
                          </label>
                          <input
                            type="time"
                            data-testid="slot-start-time"
                            value={slotForm.startTime}
                            onChange={(e) =>
                              setSlotForm((prev) =>
                                prev ? { ...prev, startTime: e.target.value } : null,
                              )
                            }
                            className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-slate-700 mb-1">
                            Jam Selesai
                          </label>
                          <input
                            type="time"
                            data-testid="slot-end-time"
                            value={slotForm.endTime}
                            onChange={(e) =>
                              setSlotForm((prev) =>
                                prev ? { ...prev, endTime: e.target.value } : null,
                              )
                            }
                            className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                          />
                        </div>

                        <div className="flex items-end">
                          <button
                            type="button"
                            onClick={handleSuggestNextTime}
                            className="w-full h-9 px-2.5 text-[11px] font-medium text-sky-900 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 whitespace-nowrap"
                          >
                            Cari Jam Kosong
                          </button>
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-medium text-slate-700 mb-1">
                            Guru Pengajar
                          </label>
                          <select
                            data-testid="slot-teacher-select"
                            value={slotForm.teacherUid}
                            onChange={(e) =>
                              setSlotForm((prev) =>
                                prev ? { ...prev, teacherUid: e.target.value } : null,
                              )
                            }
                            className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                          >
                            {teacherOptions.length === 0 && (
                              <option value="">Belum ada akun guru terdaftar</option>
                            )}
                            {teacherOptions.map((t) => (
                              <option key={t.uid} value={t.uid}>
                                {t.label}
                                {t.email ? ` (${t.email})` : ''}
                                {t.isAdmin ? ' [Admin]' : ''}
                              </option>
                            ))}
                          </select>
                          {activeResolvedTeacher &&
                            activeResolvedTeacher.source !== 'fallback' &&
                            activeResolvedTeacher.source !== 'none' &&
                            slotForm.teacherUid === activeResolvedTeacher.teacherUid && (
                              <p className="mt-1 text-[11px] text-slate-500">
                                Otomatis dari{' '}
                                {activeResolvedTeacher.source === 'grade_teacher'
                                  ? 'guru pengampu tingkat kelas'
                                  : 'guru pembuat mapel'}
                                : <span className="font-medium text-slate-700">{activeResolvedTeacher.teacherName}</span>
                              </p>
                            )}
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-medium text-slate-700 mb-1">
                            Catatan (Opsional)
                          </label>
                          <input
                            type="text"
                            maxLength={200}
                            value={slotForm.notes}
                            onChange={(e) =>
                              setSlotForm((prev) =>
                                prev ? { ...prev, notes: e.target.value } : null,
                              )
                            }
                            placeholder="Contoh: Jam ke-1 s.d. 2 / Ruang Lab"
                            className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={slotForm.isActive}
                            onChange={(e) =>
                              setSlotForm((prev) =>
                                prev ? { ...prev, isActive: e.target.checked } : null,
                              )
                            }
                            className="w-4 h-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                          />
                          <span>Jadwal aktif</span>
                        </label>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setSlotForm(null);
                              setSlotError(null);
                            }}
                            className="h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded-lg hover:bg-slate-50"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            data-testid="save-slot-btn"
                            disabled={
                              isSavingSlot ||
                              Boolean(timeOrderError) ||
                              Boolean(liveConflict?.blocking) ||
                              !slotForm.teacherUid
                            }
                            onClick={() => void handleSaveSlot()}
                            className="h-9 px-4 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60 disabled:cursor-not-allowed"
                          >
                            {isSavingSlot ? 'Menyimpan...' : 'Simpan Jam'}
                          </button>
                        </div>
                      </div>
                    </div>
                    )}
                  </AnimatedCollapse>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(pendingDelete)}
        title="Hapus Jam Mengajar?"
        description={
          pendingDelete ? (
            <span>
              Jadwal <strong>{subject.name}</strong> untuk{' '}
              <strong>Kelas {pendingDelete.rombel}</strong> (
              {getIsoWeekdayLabel(pendingDelete.dayOfWeek)} {pendingDelete.startTime}–
              {pendingDelete.endTime}) akan dihapus. Pertimbangkan memilih{' '}
              <strong>Nonaktifkan</strong> jika ingin tetap menjaga riwayat absensi.
            </span>
          ) : null
        }
        variant="danger"
        confirmLabel="Ya, Hapus Jam"
        cancelLabel="Batal"
        isProcessing={isDeletingSlot}
        onCancel={() => {
          if (!isDeletingSlot) setPendingDelete(null);
        }}
        onConfirm={handleConfirmDeleteSlot}
      />
    </div>
  );
};
