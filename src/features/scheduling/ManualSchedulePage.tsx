import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarPlus,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  MapPin,
  Plus,
  ShieldAlert,
  User,
} from 'lucide-react';
import type {
  RombelId,
  SchoolTimetableConfig,
  SubjectInfo,
  TeachingAssignment,
  TimetableCellEntry,
  TimetableDay,
} from '../../types/rapor';
import {
  AnimatedSection,
  BTN_PRIMARY,
  BTN_SECONDARY,
  FormField,
  INPUT_CLS,
  SELECT_CLS,
  StatusBadge,
} from '../../shared/components';
import {
  buildTimetableCellKey,
  getTimetableDayLabel,
  type TimetableTeacherDirectoryItem,
} from '../../utils/timetable';
import {
  getEffectivePeriodsForDay,
  getEffectiveRooms,
  validateCandidatePlacement,
} from '../../utils/timetableValidation';
import { getSlotDurationMinutes } from '../../utils/timetablePeriods';
import { notifyError } from '../../utils/notifications';

interface ManualSchedulePageProps {
  config: SchoolTimetableConfig;
  rombels: RombelId[];
  subjects: SubjectInfo[];
  teachers: TimetableTeacherDirectoryItem[];
  assignments: TeachingAssignment[];
  onBack: () => void;
  onApplyPlacement: (params: {
    day: TimetableDay;
    periodNos: number[];
    rombel: RombelId;
    entry: TimetableCellEntry;
  }) => void;
}

export const ManualSchedulePage: React.FC<ManualSchedulePageProps> = ({
  config,
  rombels,
  subjects,
  teachers,
  assignments,
  onBack,
  onApplyPlacement,
}) => {
  const [day, setDay] = useState<TimetableDay>(config.activeDays[0] || 1);
  const [rombel, setRombel] = useState<RombelId>(rombels[0] || '1A');
  const [teacherUid, setTeacherUid] = useState<string>(teachers[0]?.uid || '');
  const [subjectId, setSubjectId] = useState<string>(subjects[0]?.id || '');
  const [selectedPeriods, setSelectedPeriods] = useState<number[]>([]);
  const [roomId, setRoomId] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [customStartTime, setCustomStartTime] = useState<string>('');
  const [customEndTime, setCustomEndTime] = useState<string>('');
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);
  const [keepOpenAfterSave, setKeepOpenAfterSave] = useState<boolean>(false);

  const subjectMap = useMemo(
    () => new Map(subjects.map((s) => [s.id, s])),
    [subjects],
  );
  const rooms = useMemo(() => getEffectiveRooms(config, rombels), [config, rombels]);
  const allDayPeriods = useMemo(
    () => getEffectivePeriodsForDay(config, day).filter((p) => p.isActive !== false),
    [config, day],
  );
  const lessonPeriods = useMemo(
    () => allDayPeriods.filter((p) => !p.isBreak),
    [allDayPeriods],
  );
  const hasDayCustomPeriods = Boolean(
    config.dayPeriodOverrides?.[day] && config.dayPeriodOverrides[day]!.length > 0,
  );

  // Keep selected periods valid when switching day
  useEffect(() => {
    const validSet = new Set(lessonPeriods.map((p) => p.periodNo));
    setSelectedPeriods((prev) => {
      const kept = prev.filter((no) => validSet.has(no));
      if (kept.length > 0) return kept;
      // Default to first 2 free lesson periods if available
      const firstTwo = lessonPeriods.slice(0, 2).map((p) => p.periodNo);
      return firstTwo;
    });
  }, [day, lessonPeriods]);

  // Keep teacher/subject/rombel valid
  useEffect(() => {
    if (teachers.length > 0 && !teachers.some((t) => t.uid === teacherUid)) {
      setTeacherUid(teachers[0].uid);
    }
  }, [teachers, teacherUid]);

  useEffect(() => {
    if (subjects.length > 0 && !subjects.some((s) => s.id === subjectId)) {
      setSubjectId(subjects[0].id);
    }
  }, [subjects, subjectId]);

  const selectedPeriodNos = useMemo(
    () => [...selectedPeriods].sort((a, b) => a - b),
    [selectedPeriods],
  );

  const selectedTeacher = teachers.find((t) => t.uid === teacherUid);
  const selectedSubject = subjectMap.get(subjectId);
  const selectedRoom = rooms.find((r) => r.id === roomId);

  // Index busy status for every slot on this day
  const slotStatusMap = useMemo(() => {
    const map = new Map<
      number,
      {
        teacherBusyRombels: RombelId[];
        existingInRombel: TimetableCellEntry | null;
      }
    >();
    for (const p of lessonPeriods) {
      const teacherBusyRombels: RombelId[] = [];
      let existingInRombel: TimetableCellEntry | null = null;
      for (const r of rombels) {
        const entry = config.cells[buildTimetableCellKey(day, p.periodNo, r)];
        if (!entry) continue;
        if (r === rombel) existingInRombel = entry;
        if (entry.kind === 'lesson' && entry.teacherUid === teacherUid && r !== rombel) {
          teacherBusyRombels.push(r);
        }
      }
      map.set(p.periodNo, { teacherBusyRombels, existingInRombel });
    }
    return map;
  }, [lessonPeriods, rombels, config.cells, day, rombel, teacherUid]);

  const candidateEntry = useMemo<TimetableCellEntry>(
    () => ({
      kind: 'lesson',
      subjectId,
      teacherUid,
      teacherName: selectedTeacher?.name || teacherUid,
      ...(selectedRoom ? { roomId: selectedRoom.id, roomName: selectedRoom.name } : {}),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
      ...(customStartTime.trim() ? { startTimeOverride: customStartTime.trim() } : {}),
      ...(customEndTime.trim() ? { endTimeOverride: customEndTime.trim() } : {}),
    }),
    [subjectId, teacherUid, selectedTeacher, selectedRoom, notes, customStartTime, customEndTime],
  );

  const validation = useMemo(() => {
    if (!teacherUid || !subjectId || !rombel || selectedPeriodNos.length === 0) {
      return null;
    }
    return validateCandidatePlacement({
      config,
      rombels,
      subjects,
      assignments,
      day,
      periodNos: selectedPeriodNos,
      rombel,
      entry: candidateEntry,
    });
  }, [config, rombels, subjects, assignments, day, selectedPeriodNos, rombel, candidateEntry, teacherUid, subjectId]);

  const totalSelectedMinutes = useMemo(() => {
    const selectedSet = new Set(selectedPeriodNos);
    return lessonPeriods
      .filter((p) => selectedSet.has(p.periodNo))
      .reduce((acc, p) => acc + Math.max(0, getSlotDurationMinutes(p) ?? 0), 0);
  }, [lessonPeriods, selectedPeriodNos]);

  const selectedTimeRangeLabel = useMemo(() => {
    if (selectedPeriodNos.length === 0) return '—';
    const selectedObjs = lessonPeriods.filter((p) => selectedPeriodNos.includes(p.periodNo));
    if (selectedObjs.length === 0) return '—';
    const start = customStartTime.trim() || selectedObjs[0].startTime;
    const end = customEndTime.trim() || selectedObjs[selectedObjs.length - 1].endTime;
    return `${start}–${end}`;
  }, [lessonPeriods, selectedPeriodNos, customStartTime, customEndTime]);

  const togglePeriod = (periodNo: number) => {
    setSelectedPeriods((prev) =>
      prev.includes(periodNo) ? prev.filter((p) => p !== periodNo) : [...prev, periodNo],
    );
  };

  const handleQuickBlock = (blockSize: number) => {
    const anchor = selectedPeriodNos[0] ?? lessonPeriods[0]?.periodNo;
    if (anchor === undefined) return;
    const anchorIdx = lessonPeriods.findIndex((p) => p.periodNo === anchor);
    if (anchorIdx < 0) return;
    const slice = lessonPeriods.slice(anchorIdx, anchorIdx + blockSize).map((p) => p.periodNo);
    setSelectedPeriods(slice);
  };

  const handlePickFirstAvailable = (blockSize: number) => {
    for (let i = 0; i <= lessonPeriods.length - blockSize; i++) {
      const candidate = lessonPeriods.slice(i, i + blockSize);
      const allFree = candidate.every((p) => {
        const st = slotStatusMap.get(p.periodNo);
        return st && !st.existingInRombel && st.teacherBusyRombels.length === 0;
      });
      if (allFree) {
        setSelectedPeriods(candidate.map((p) => p.periodNo));
        return;
      }
    }
    notifyError(`Tidak ditemukan ${blockSize} slot kosong berurutan pada hari ${getTimetableDayLabel(day)}.`);
  };

  const handleConfirm = () => {
    if (!teacherUid || !subjectId || !rombel || selectedPeriodNos.length === 0) {
      notifyError('Lengkapi guru, mata pelajaran, rombel, dan pilih minimal 1 jam pelajaran.');
      return;
    }
    if (validation && validation.status === 'invalid') {
      notifyError('Jadwal memiliki konflik keras (Invalid). Perbaiki bentrok terlebih dahulu.');
      return;
    }
    onApplyPlacement({
      day,
      periodNos: selectedPeriodNos,
      rombel,
      entry: candidateEntry,
    });
    if (keepOpenAfterSave) {
      setNotes('');
      setCustomStartTime('');
      setCustomEndTime('');
      setSelectedPeriods([]);
    } else {
      onBack();
    }
  };

  const canSubmit =
    Boolean(teacherUid && subjectId && rombel && selectedPeriodNos.length > 0) &&
    validation?.status !== 'invalid';

  return (
    <AnimatedSection className="space-y-5">
      {/* ============================================================ */}
      {/* 1. CLEAN FULL-PAGE HEADER                                    */}
      {/* ============================================================ */}
      <div className="bg-white border border-slate-200/80 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-700 hover:text-sky-900 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Kembali ke Matriks Jadwal</span>
          </button>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-base sm:text-lg font-semibold text-slate-900 flex items-center gap-2">
              <CalendarPlus className="w-4.5 h-4.5 text-sky-700 shrink-0" aria-hidden="true" />
              <span>Tambah Jadwal Pelajaran</span>
            </h2>
            <StatusBadge tone="sky">
              {selectedPeriodNos.length > 0
                ? `${selectedPeriodNos.length} JP · ${getTimetableDayLabel(day)} · Kelas ${rombel}`
                : 'Belum memilih jam'}
            </StatusBadge>
          </div>
          <p className="text-xs text-slate-500 max-w-2xl leading-relaxed">
            Susun sesi tunggal maupun blok jam pelajaran secara presisi dengan deteksi bentrok guru, rombel, ruangan, dan ketersediaan secara real-time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button type="button" onClick={onBack} className={BTN_SECONDARY}>
            Batal
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!canSubmit}
            className={BTN_PRIMARY}
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Tambahkan ke Draf ({selectedPeriodNos.length} JP)</span>
          </button>
        </div>
      </div>

      {/* ============================================================ */}
      {/* 2. BALANCED TWO-COLUMN SCHEDULING STUDIO                     */}
      {/* ============================================================ */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN (7/12): Structured Minimalist Form */}
        <div className="lg:col-span-7 space-y-4">
          {/* Card 1: Informasi Pembelajaran */}
          <div className="bg-white border border-slate-200/80 rounded-xl p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">1. Informasi Pembelajaran</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Pilih guru pengampu, mata pelajaran, rombongan belajar, dan ruangan.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Guru Pengampu" required>
                <select
                  value={teacherUid}
                  onChange={(e) => setTeacherUid(e.target.value)}
                  className={SELECT_CLS}
                >
                  {teachers.map((t) => (
                    <option key={t.uid} value={t.uid}>
                      [{t.code}] {t.name}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField label="Mata Pelajaran" required>
                <select
                  value={subjectId}
                  onChange={(e) => setSubjectId(e.target.value)}
                  className={SELECT_CLS}
                >
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField label="Rombongan Belajar" required>
                <select
                  value={rombel}
                  onChange={(e) => setRombel(e.target.value as RombelId)}
                  className={SELECT_CLS}
                >
                  {rombels.map((r) => (
                    <option key={r} value={r}>
                      Kelas {r}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField label="Ruangan" hint="Kosongkan untuk memakai ruang default kelas.">
                <select
                  value={roomId}
                  onChange={(e) => setRoomId(e.target.value)}
                  className={SELECT_CLS}
                >
                  <option value="">Default Ruangan Kelas ({rombel})</option>
                  {rooms
                    .filter((r) => r.isActive)
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        [{r.code}] {r.name} {r.allowConcurrentUse ? '(Bersama)' : ''}
                      </option>
                    ))}
                </select>
              </FormField>
            </div>
          </div>

          {/* Card 2: Hari & Interactive Slot Picker */}
          <div className="bg-white border border-slate-200/80 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <span>2. Pilih Hari &amp; Slot Jam Pelajaran</span>
                  {hasDayCustomPeriods && <StatusBadge tone="sky">Jam Khusus</StatusBadge>}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Klik satu atau beberapa slot jam di bawah. Slot berwarna menunjukkan status guru &amp; kelas.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => handlePickFirstAvailable(1)}
                  className="px-2 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-medium cursor-pointer"
                >
                  Auto 1 JP
                </button>
                <button
                  type="button"
                  onClick={() => handlePickFirstAvailable(2)}
                  className="px-2 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-medium cursor-pointer"
                >
                  Auto 2 JP
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickBlock(3)}
                  className="px-2 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-medium cursor-pointer"
                >
                  Blok 3 JP
                </button>
              </div>
            </div>

            {/* Day Pill Switcher */}
            <div
              role="tablist"
              aria-label="Pilih Hari Sekolah"
              className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto max-w-full"
            >
              {config.activeDays.map((d) => {
                const active = day === d;
                return (
                  <button
                    key={d}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setDay(d)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {getTimetableDayLabel(d)}
                  </button>
                );
              })}
            </div>

            {/* Interactive Slot Grid */}
            {lessonPeriods.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                Tidak ada slot jam pelajaran aktif pada hari {getTimetableDayLabel(day)}.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                {lessonPeriods.map((p) => {
                  const isSelected = selectedPeriods.includes(p.periodNo);
                  const status = slotStatusMap.get(p.periodNo);
                  const teacherBusy = (status?.teacherBusyRombels.length || 0) > 0;
                  const classOccupied = Boolean(status?.existingInRombel);
                  const existingSub =
                    status?.existingInRombel?.kind === 'lesson' &&
                    status.existingInRombel.subjectId
                      ? subjectMap.get(status.existingInRombel.subjectId)?.shortName ||
                        status.existingInRombel.subjectId
                      : status?.existingInRombel?.activityLabel;

                  const tooltip = teacherBusy
                    ? `Guru sedang mengajar di Kelas ${status!.teacherBusyRombels.join(', ')} pada jam ini`
                    : classOccupied
                      ? `Kelas ${rombel} sudah terisi: ${existingSub || 'Sesi lain'} (akan menimpa jika dipilih)`
                      : `Jam ${p.periodNo} · ${p.startTime}–${p.endTime} · Kosong`;

                  return (
                    <button
                      key={p.periodNo}
                      type="button"
                      onClick={() => togglePeriod(p.periodNo)}
                      aria-pressed={isSelected}
                      title={tooltip}
                      className={`text-left rounded-xl border px-3 py-2.5 transition-all cursor-pointer space-y-1 ${
                        isSelected
                          ? teacherBusy
                            ? 'bg-rose-600 border-rose-600 text-white shadow-xs'
                            : 'bg-sky-700 border-sky-700 text-white shadow-xs'
                          : teacherBusy
                            ? 'bg-rose-50/60 border-rose-200 text-rose-900 hover:border-rose-300'
                            : classOccupied
                              ? 'bg-amber-50/50 border-amber-200/80 text-amber-950 hover:border-amber-300'
                              : 'bg-white border-slate-200 text-slate-800 hover:border-sky-300 hover:bg-sky-50/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono text-xs font-semibold">
                          Jam {p.periodNo}
                        </span>
                        {isSelected && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                      </div>
                      <div
                        className={`font-mono text-[11px] tabular-nums ${
                          isSelected ? 'text-white/85' : 'text-slate-500'
                        }`}
                      >
                        {p.startTime}–{p.endTime}
                      </div>
                      <div
                        className={`text-[10px] font-medium truncate ${
                          isSelected
                            ? 'text-white/90'
                            : teacherBusy
                              ? 'text-rose-700'
                              : classOccupied
                                ? 'text-amber-800'
                                : 'text-emerald-700'
                        }`}
                      >
                        {teacherBusy
                          ? `Sibuk (${status!.teacherBusyRombels[0]})`
                          : classOccupied
                            ? `Terisi: ${existingSub || 'Sesi'}`
                            : 'Tersedia'}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Slot Legend */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-500">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-sky-700" />
                  Dipilih
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-emerald-100 border border-emerald-300" />
                  Tersedia
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-amber-100 border border-amber-300" />
                  Kelas Terisi
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-rose-100 border border-rose-300" />
                  Guru Sibuk
                </span>
              </div>
              {selectedPeriods.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedPeriods([])}
                  className="text-slate-500 hover:text-rose-700 font-medium cursor-pointer"
                >
                  Bersihkan Pilihan
                </button>
              )}
            </div>
          </div>

          {/* Card 3: Collapsible Optional Overrides & Notes */}
          <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              aria-expanded={showAdvanced}
              className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-slate-50/70 transition-colors cursor-pointer"
            >
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  3. Catatan &amp; Override Waktu{' '}
                  <span className="text-xs font-normal text-slate-400">(Opsional)</span>
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Sesuaikan jam mulai/selesai khusus atau tambahkan keterangan sesi (mis. Praktikum).
                </div>
              </div>
              {showAdvanced ? (
                <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
              )}
            </button>
            {showAdvanced && (
              <div className="px-5 pb-5 pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <FormField label="Override Jam Mulai">
                  <input
                    type="time"
                    value={customStartTime}
                    onChange={(e) => setCustomStartTime(e.target.value)}
                    className={`${INPUT_CLS} font-mono`}
                  />
                </FormField>
                <FormField label="Override Jam Selesai">
                  <input
                    type="time"
                    value={customEndTime}
                    onChange={(e) => setCustomEndTime(e.target.value)}
                    className={`${INPUT_CLS} font-mono`}
                  />
                </FormField>
                <FormField label="Keterangan Sesi">
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Mis. Praktikum, Lapangan..."
                    className={INPUT_CLS}
                  />
                </FormField>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN (5/12): Sticky Live Summary, Validation & Day Preview */}
        <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-4">
          {/* Placement Summary Card */}
          <div className="bg-white border border-slate-200/80 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">Ringkasan Penempatan</h3>
              <StatusBadge tone="sky">Kelas {rombel}</StatusBadge>
            </div>

            <div className="rounded-xl bg-slate-50/70 border border-slate-200/80 p-3.5 space-y-2 text-xs">
              <div className="text-sm font-semibold text-slate-900">
                {selectedSubject?.name || 'Pilih mata pelajaran'}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-600">
                <span className="inline-flex items-center gap-1">
                  <User className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                  {selectedTeacher?.name || 'Belum dipilih'}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                  {selectedRoom ? selectedRoom.name : `Ruang Default ${rombel}`}
                </span>
              </div>
              <div className="pt-2 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                <span className="inline-flex items-center gap-1 text-slate-700 font-medium">
                  <Clock className="w-3.5 h-3.5 text-sky-700" aria-hidden="true" />
                  {getTimetableDayLabel(day)} · {selectedTimeRangeLabel}
                </span>
                <span className="text-slate-500">
                  {selectedPeriodNos.length} JP ({totalSelectedMinutes} mnt)
                </span>
              </div>
            </div>

            {/* Real-Time Validation Feedback */}
            {validation ? (
              <div
                className={`rounded-xl border p-3.5 text-xs space-y-2 ${
                  validation.status === 'invalid'
                    ? 'bg-rose-50/70 border-rose-200 text-rose-900'
                    : validation.status === 'warning'
                      ? 'bg-amber-50/70 border-amber-200 text-amber-900'
                      : 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                }`}
              >
                <div className="flex items-center justify-between gap-2 font-semibold">
                  <span className="inline-flex items-center gap-1.5">
                    {validation.status === 'invalid' ? (
                      <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                    ) : validation.status === 'warning' ? (
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    )}
                    {validation.status === 'invalid'
                      ? `${validation.invalidCount} Konflik Keras`
                      : validation.status === 'warning'
                        ? `${validation.warningCount} Peringatan`
                        : 'Valid & Bebas Bentrok'}
                  </span>
                  <StatusBadge
                    tone={
                      validation.status === 'invalid'
                        ? 'rose'
                        : validation.status === 'warning'
                          ? 'amber'
                          : 'emerald'
                    }
                  >
                    {validation.status === 'invalid'
                      ? 'Invalid'
                      : validation.status === 'warning'
                        ? 'Periksa'
                        : 'Siap'}
                  </StatusBadge>
                </div>
                {validation.issues.length > 0 && (
                  <ul className="space-y-1 list-disc list-inside text-[11px] leading-relaxed">
                    {validation.issues.map((issue) => (
                      <li key={issue.id}>
                        <strong>{issue.title}:</strong> {issue.detail}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-200 p-3.5 text-xs text-slate-500 text-center">
                Pilih minimal 1 slot jam pelajaran untuk menjalankan validasi otomatis.
              </div>
            )}

            {/* Quick Repeat Option + Primary Submit */}
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={keepOpenAfterSave}
                  onChange={(e) => setKeepOpenAfterSave(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-sky-700 focus:ring-sky-700"
                />
                <span>Tetap di halaman ini setelah menambahkan (input cepat)</span>
              </label>

              <div className="flex items-center gap-2">
                <button type="button" onClick={onBack} className={`${BTN_SECONDARY} flex-1 justify-center`}>
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleConfirm}
                  disabled={!canSubmit}
                  className={`${BTN_PRIMARY} flex-1 justify-center`}
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Tambahkan ({selectedPeriodNos.length} JP)</span>
                </button>
              </div>
            </div>
          </div>

          {/* Mini Timeline Context of Selected Rombel on Selected Day */}
          <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-900">
                Jadwal Kelas {rombel} — {getTimetableDayLabel(day)}
              </span>
              <span className="text-[11px] text-slate-400">Pratinjau</span>
            </div>
            <div className="divide-y divide-slate-100 max-h-[320px] overflow-y-auto text-xs">
              {allDayPeriods.map((p) => {
                if (p.isBreak) {
                  return (
                    <div
                      key={p.periodNo}
                      className="px-4 py-1.5 bg-slate-50/70 flex items-center justify-between text-[11px] text-slate-500"
                    >
                      <span className="font-mono tabular-nums">
                        {p.startTime}–{p.endTime}
                      </span>
                      <span className="uppercase tracking-wide font-medium">
                        {p.label || 'Istirahat'}
                      </span>
                    </div>
                  );
                }
                const isSelected = selectedPeriods.includes(p.periodNo);
                const existing = config.cells[buildTimetableCellKey(day, p.periodNo, rombel)];
                const existingLabel =
                  existing?.kind === 'lesson' && existing.subjectId
                    ? subjectMap.get(existing.subjectId)?.shortName || existing.subjectId
                    : existing?.activityLabel || '';

                return (
                  <div
                    key={p.periodNo}
                    className={`px-4 py-2 flex items-center justify-between gap-2 transition-colors ${
                      isSelected ? 'bg-sky-50/90' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono text-[11px] font-semibold text-slate-500 w-5 shrink-0">
                        {p.periodNo}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                        {p.startTime}–{p.endTime}
                      </span>
                    </div>
                    <div className="text-right min-w-0 truncate">
                      {isSelected ? (
                        <span className="font-semibold text-sky-900">
                          {selectedSubject?.shortName || selectedSubject?.name || 'Baru'} (Baru)
                        </span>
                      ) : existingLabel ? (
                        <span className="text-slate-700 font-medium">{existingLabel}</span>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </AnimatedSection>
  );
};
