import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  CheckCircle2,
  Copy,
  Download,
  History,
  Inbox,
  Plus,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  RombelId,
  ScheduleCancellation,
  ScheduleChangeRequest,
  ScheduleNotificationItem,
  ScheduleSubstitution,
  SchoolTimetableConfig,
  SubjectInfo,
  TeacherAvailabilityProfile,
  TeacherTimePreference,
  TeachingAssignment,
  TimetableCellEntry,
  TimetableDay,
  TimetablePublicationStatus,
  TimetableRoom,
  TimetableRoomType,
} from '../../types/rapor';
import {
  AnimatedSection,
  BTN_DANGER,
  BTN_PRIMARY,
  BTN_SECONDARY,
  EmptyState,
  FormField,
  INPUT_CLS,
  StatStrip,
  StatusBadge,
} from '../../shared/components';
import {
  buildTimetableCellKey,
  getTimetableDayLabel,
  parseTimetableCellKey,
  TIMETABLE_DAYS,
  type TimetableTeacherDirectoryItem,
} from '../../utils/timetable';
import {
  applyCopySchedulePreview,
  buildScheduleCsvContent,
  computeSchedulingDashboardStats,
  generateScheduleOptimizationRecommendations,
  getEffectivePeriodsForDay,
  getEffectiveRooms,
  getEffectiveTimetableStatus,
  previewCopySchedule,
  resolveCellRoom,
  resolveCellTimeRange,
  TIMETABLE_STATUS_LABELS,
  validateCandidatePlacement,
  type ScheduleValidationResult,
} from '../../utils/timetableValidation';
import { getTodayLocalIsoDate } from '../../utils/attendance';
import { notifyError, notifySuccess } from '../../utils/notifications';

// ============================================================
// 1. MANUAL / BLOCK SCHEDULING MODAL (with live Validation Engine)
// ============================================================

interface ManualScheduleModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: SchoolTimetableConfig;
  rombels: RombelId[];
  subjects: SubjectInfo[];
  teachers: TimetableTeacherDirectoryItem[];
  assignments: TeachingAssignment[];
  onApplyPlacement: (params: {
    day: TimetableDay;
    periodNos: number[];
    rombel: RombelId;
    entry: TimetableCellEntry;
  }) => void;
}

export const ManualScheduleModal: React.FC<ManualScheduleModalProps> = ({
  isOpen,
  onClose,
  config,
  rombels,
  subjects,
  teachers,
  assignments,
  onApplyPlacement,
}) => {
  const [day, setDay] = useState<TimetableDay>(config.activeDays[0] || 1);
  const [rombel, setRombel] = useState<RombelId>(rombels[0] || '1A');
  const [teacherUid, setTeacherUid] = useState<string>(teachers[0]?.uid || '');
  const [subjectId, setSubjectId] = useState<string>(subjects[0]?.id || '');
  const [startPeriod, setStartPeriod] = useState<number>(1);
  const [endPeriod, setEndPeriod] = useState<number>(2);
  const [roomId, setRoomId] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [customStartTime, setCustomStartTime] = useState<string>('');
  const [customEndTime, setCustomEndTime] = useState<string>('');

  const rooms = useMemo(() => getEffectiveRooms(config, rombels), [config, rombels]);
  const dayPeriods = useMemo(
    () => getEffectivePeriodsForDay(config, day).filter((p) => !p.isBreak && p.isActive !== false),
    [config, day],
  );

  const selectedPeriodNos = useMemo(() => {
    const low = Math.min(startPeriod, endPeriod);
    const high = Math.max(startPeriod, endPeriod);
    return dayPeriods
      .filter((p) => p.periodNo >= low && p.periodNo <= high)
      .map((p) => p.periodNo);
  }, [dayPeriods, startPeriod, endPeriod]);

  const selectedTeacher = teachers.find((t) => t.uid === teacherUid);
  const selectedRoom = rooms.find((r) => r.id === roomId);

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
    if (!isOpen || !teacherUid || !subjectId || !rombel || selectedPeriodNos.length === 0) {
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
  }, [isOpen, config, rombels, subjects, assignments, day, selectedPeriodNos, rombel, candidateEntry, teacherUid, subjectId]);

  if (!isOpen) return null;

  const handleConfirm = () => {
    if (!teacherUid || !subjectId || !rombel || selectedPeriodNos.length === 0) {
      notifyError('Lengkapi guru, mata pelajaran, rombel, dan rentang jam pelajaran.');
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
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Tambah Jadwal Manual"
    >
      <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Tambah Jadwal Pelajaran (Manual / Blok Jam)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Sistem memvalidasi bentrok guru, rombel, ruangan, ketersediaan, dan penugasan secara langsung.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FormField label="Guru Pengampu">
              <select
                value={teacherUid}
                onChange={(e) => setTeacherUid(e.target.value)}
                className={INPUT_CLS}
              >
                {teachers.map((t) => (
                  <option key={t.uid} value={t.uid}>
                    [{t.code}] {t.name}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Mata Pelajaran (Master)">
              <select
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                className={INPUT_CLS}
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Rombongan Belajar">
              <select
                value={rombel}
                onChange={(e) => setRombel(e.target.value as RombelId)}
                className={INPUT_CLS}
              >
                {rombels.map((r) => (
                  <option key={r} value={r}>
                    Kelas {r}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Hari Sekolah">
              <select
                value={day}
                onChange={(e) => setDay(Number(e.target.value) as TimetableDay)}
                className={INPUT_CLS}
              >
                {config.activeDays.map((d) => (
                  <option key={d} value={d}>
                    {getTimetableDayLabel(d)}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Mulai Jam Ke-">
              <select
                value={startPeriod}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setStartPeriod(val);
                  if (endPeriod < val) setEndPeriod(val);
                }}
                className={INPUT_CLS}
              >
                {dayPeriods.map((p) => (
                  <option key={p.periodNo} value={p.periodNo}>
                    Jam {p.periodNo} ({p.startTime}–{p.endTime})
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Sampai Jam Ke- (Blok)">
              <select
                value={endPeriod}
                onChange={(e) => setEndPeriod(Number(e.target.value))}
                className={INPUT_CLS}
              >
                {dayPeriods
                  .filter((p) => p.periodNo >= startPeriod)
                  .map((p) => (
                    <option key={p.periodNo} value={p.periodNo}>
                      Jam {p.periodNo} ({p.startTime}–{p.endTime})
                    </option>
                  ))}
              </select>
            </FormField>

            <FormField label="Ruangan">
              <select
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                className={INPUT_CLS}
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

            <FormField label="Catatan Sesi (Opsional)">
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Mis. Praktikum, PJOK Lapangan..."
                className={INPUT_CLS}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1 border-t border-slate-100">
            <FormField label="Override Jam Mulai (Opsional, HH:mm)">
              <input
                type="time"
                value={customStartTime}
                onChange={(e) => setCustomStartTime(e.target.value)}
                className={INPUT_CLS}
              />
            </FormField>
            <FormField label="Override Jam Selesai (Opsional, HH:mm)">
              <input
                type="time"
                value={customEndTime}
                onChange={(e) => setCustomEndTime(e.target.value)}
                className={INPUT_CLS}
              />
            </FormField>
          </div>

          {/* Live Schedule Validation Feedback */}
          {validation && (
            <div
              className={`rounded-lg border p-3.5 text-xs space-y-2 ${
                validation.status === 'invalid'
                  ? 'bg-rose-50 border-rose-200 text-rose-900'
                  : validation.status === 'warning'
                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-900'
              }`}
            >
              <div className="flex items-center justify-between gap-2 font-semibold">
                <span className="inline-flex items-center gap-1.5">
                  {validation.status === 'invalid' ? (
                    <ShieldAlert className="w-4 h-4 text-rose-700" />
                  ) : validation.status === 'warning' ? (
                    <AlertTriangle className="w-4 h-4 text-amber-700" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                  )}
                  {validation.status === 'invalid'
                    ? `Invalid — Ditemukan ${validation.invalidCount} konflik keras`
                    : validation.status === 'warning'
                      ? `Warning — ${validation.warningCount} catatan perlu diperhatikan`
                      : `Valid — ${selectedPeriodNos.length} jam pelajaran siap ditempatkan`}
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
                  {validation.status.toUpperCase()}
                </StatusBadge>
              </div>
              {validation.issues.length > 0 && (
                <ul className="space-y-1.5 list-disc list-inside">
                  {validation.issues.map((issue) => (
                    <li key={issue.id} className="leading-relaxed">
                      <strong>{issue.title}:</strong> {issue.detail}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
          <button type="button" onClick={onClose} className={BTN_SECONDARY}>
            Batal
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={validation?.status === 'invalid'}
            className={BTN_PRIMARY}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Simpan ke Matriks ({selectedPeriodNos.length} JP)</span>
          </button>
        </div>
      </div>
    </div>
  );
};

// ============================================================
// 2. COPY SCHEDULE MODAL WITH CONFLICT PREVIEW
// ============================================================

interface CopyScheduleModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: SchoolTimetableConfig;
  allTimetables: Record<string, SchoolTimetableConfig>;
  rombels: RombelId[];
  subjects: SubjectInfo[];
  assignments: TeachingAssignment[];
  onApplyConfig: (nextConfig: SchoolTimetableConfig, summary: string) => void;
}

export const CopyScheduleModal: React.FC<CopyScheduleModalProps> = ({
  isOpen,
  onClose,
  config,
  allTimetables,
  rombels,
  subjects,
  assignments,
  onApplyConfig,
}) => {
  const [mode, setMode] = useState<'rombel_to_rombel' | 'period_to_period'>('rombel_to_rombel');
  const [sourceRombel, setSourceRombel] = useState<RombelId>(rombels[0] || '1A');
  const [targetRombel, setTargetRombel] = useState<RombelId>(rombels[1] || rombels[0] || '1A');
  const otherPeriods = useMemo(
    () => Object.values(allTimetables).filter((t) => t.id !== config.id),
    [allTimetables, config.id],
  );
  const [sourcePeriodId, setSourcePeriodId] = useState<string>(otherPeriods[0]?.id || '');

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const preview = useMemo(() => {
    if (!isOpen) return null;
    if (mode === 'rombel_to_rombel') {
      if (!sourceRombel || !targetRombel || sourceRombel === targetRombel) return null;
      return previewCopySchedule({
        sourceConfig: config,
        targetConfig: config,
        mode,
        sourceRombel,
        targetRombel,
        rombels,
        subjects,
        assignments,
      });
    }
    const src = allTimetables[sourcePeriodId];
    if (!src) return null;
    return previewCopySchedule({
      sourceConfig: src,
      targetConfig: config,
      mode,
      rombels,
      subjects,
      assignments,
    });
  }, [isOpen, mode, sourceRombel, targetRombel, sourcePeriodId, config, allTimetables, rombels, subjects, assignments]);

  if (!isOpen) return null;

  const handleApply = (strategy: 'valid_only' | 'overwrite_all') => {
    if (!preview || preview.items.length === 0) return;
    const { nextConfig, appliedCount } = applyCopySchedulePreview(config, preview, strategy);
    if (appliedCount === 0) {
      notifyError('Tidak ada slot valid yang dapat disalin.');
      return;
    }
    const summary =
      mode === 'rombel_to_rombel'
        ? `Menyalin ${appliedCount} slot jadwal dari Kelas ${sourceRombel} ke Kelas ${targetRombel}`
        : `Menyalin ${appliedCount} slot jadwal dari periode ${sourcePeriodId}`;
    onApplyConfig(nextConfig, summary);
    notifySuccess(`${appliedCount} slot jadwal berhasil disalin ke draf matriks.`);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Salin Pola Jadwal"
    >
      <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Salin Pola Jadwal (Pratinjau &amp; Cek Bentrok)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Periksa konflik terlebih dahulu sebelum menerapkan salinan ke jadwal tujuan.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog salin jadwal"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMode('rombel_to_rombel')}
              className={mode === 'rombel_to_rombel' ? BTN_PRIMARY : BTN_SECONDARY}
            >
              Salin Antar Rombel
            </button>
            <button
              type="button"
              onClick={() => setMode('period_to_period')}
              className={mode === 'period_to_period' ? BTN_PRIMARY : BTN_SECONDARY}
            >
              Salin dari Periode Lain ({otherPeriods.length})
            </button>
          </div>

          {mode === 'rombel_to_rombel' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField label="Rombel Sumber">
                <select
                  value={sourceRombel}
                  onChange={(e) => setSourceRombel(e.target.value as RombelId)}
                  className={INPUT_CLS}
                >
                  {rombels.map((r) => (
                    <option key={r} value={r}>
                      Kelas {r}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Rombel Tujuan">
                <select
                  value={targetRombel}
                  onChange={(e) => setTargetRombel(e.target.value as RombelId)}
                  className={INPUT_CLS}
                >
                  {rombels.map((r) => (
                    <option key={r} value={r}>
                      Kelas {r}
                    </option>
                  ))}
                </select>
              </FormField>
            </div>
          ) : otherPeriods.length === 0 ? (
            <EmptyState
              title="Belum Ada Periode Jadwal Lain"
              description="Simpan jadwal pada semester atau tahun ajaran lain terlebih dahulu agar dapat disalin."
            />
          ) : (
            <FormField label="Pilih Periode Sumber">
              <select
                value={sourcePeriodId}
                onChange={(e) => setSourcePeriodId(e.target.value)}
                className={INPUT_CLS}
              >
                {otherPeriods.map((t) => (
                  <option key={t.id} value={t.id}>
                    TA {t.academicYear} · Semester {t.semester} ({Object.keys(t.cells || {}).length} sel)
                  </option>
                ))}
              </select>
            </FormField>
          )}

          {preview && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <StatusBadge tone="emerald">{preview.validCount} Slot Aman</StatusBadge>
                <StatusBadge tone={preview.conflictCount > 0 ? 'rose' : 'neutral'}>
                  {preview.conflictCount} Slot Bentrok
                </StatusBadge>
                <StatusBadge tone={preview.overwriteCount > 0 ? 'amber' : 'neutral'}>
                  {preview.overwriteCount} Menimpa Slot Lama
                </StatusBadge>
              </div>

              <div className="border border-slate-200 rounded-lg max-h-60 overflow-y-auto divide-y divide-slate-100 text-xs">
                {preview.items.slice(0, 60).map((item) => (
                  <div
                    key={item.cellKey}
                    className={`px-3 py-2 flex items-center justify-between gap-2 ${
                      item.conflicts.length > 0 ? 'bg-rose-50/70' : 'bg-white'
                    }`}
                  >
                    <div>
                      <span className="font-semibold text-slate-800">
                        {getTimetableDayLabel(item.day)} Jam {item.periodNo} · Kelas {item.rombel}
                      </span>
                      <span className="text-slate-600 ml-2">
                        {item.entry.kind === 'activity'
                          ? item.entry.activityLabel
                          : `${subjectMap.get(item.entry.subjectId || '')?.name || item.entry.subjectId} (${item.entry.teacherName || '-'})`}
                      </span>
                      {item.conflicts.length > 0 && (
                        <p className="text-[11px] text-rose-700 mt-0.5">
                          {item.conflicts[0].detail}
                        </p>
                      )}
                    </div>
                    <StatusBadge tone={item.conflicts.length > 0 ? 'rose' : 'emerald'}>
                      {item.conflicts.length > 0 ? 'Bentrok' : 'Aman'}
                    </StatusBadge>
                  </div>
                ))}
                {preview.items.length === 0 && (
                  <div className="p-4 text-center text-slate-500">
                    Sumber yang dipilih belum memiliki slot jadwal.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-end gap-2">
          <button type="button" onClick={onClose} className={BTN_SECONDARY}>
            Batal
          </button>
          <button
            type="button"
            disabled={!preview || preview.validCount === 0}
            onClick={() => handleApply('valid_only')}
            className={BTN_PRIMARY}
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Salin Hanya Slot Aman ({preview?.validCount || 0})</span>
          </button>
        </div>
      </div>
    </div>
  );
};

// ============================================================
// 3. OPERATOR DASHBOARD, CALENDAR MODES & PUBLICATION WORKFLOW
// ============================================================

interface TimetableDashboardPanelProps {
  config: SchoolTimetableConfig;
  rombels: RombelId[];
  subjects: SubjectInfo[];
  teachers: TimetableTeacherDirectoryItem[];
  assignments: TeachingAssignment[];
  validation: ScheduleValidationResult;
  pendingRequestsCount: number;
  onChangeConfig: (updater: (prev: SchoolTimetableConfig) => SchoolTimetableConfig) => void;
  onPublishSchedule: (notes: string) => Promise<void>;
  onChangePublicationStatus: (status: TimetablePublicationStatus) => Promise<void>;
  onOpenManualModal: () => void;
  onOpenCopyModal: () => void;
  onJumpToTab: (tab: string) => void;
}

export const TimetableDashboardPanel: React.FC<TimetableDashboardPanelProps> = ({
  config,
  rombels,
  subjects,
  teachers,
  assignments,
  validation,
  pendingRequestsCount,
  onPublishSchedule,
  onChangePublicationStatus,
  onOpenManualModal,
  onOpenCopyModal,
  onJumpToTab,
}) => {
  const [viewMode, setViewMode] = useState<'daily' | 'room' | 'subject'>('daily');
  const [filterDay, setFilterDay] = useState<TimetableDay>(config.activeDays[0] || 1);
  const [filterRombel, setFilterRombel] = useState<string>('ALL');
  const [filterTeacherUid, setFilterTeacherUid] = useState<string>('ALL');
  const [filterSubjectId, setFilterSubjectId] = useState<string>('ALL');
  const [filterRoomId, setFilterRoomId] = useState<string>('ALL');
  const [pubNotes, setPubNotes] = useState<string>('');
  const [isPublishing, setIsPublishing] = useState(false);

  const stats = useMemo(
    () =>
      computeSchedulingDashboardStats({
        config,
        rombels,
        subjects,
        teachers,
        assignments,
      }),
    [config, rombels, subjects, teachers, assignments],
  );

  const rooms = useMemo(() => getEffectiveRooms(config, rombels), [config, rombels]);
  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const filteredCells = useMemo(() => {
    const out: Array<{
      cellKey: string;
      day: TimetableDay;
      periodNo: number;
      timeRange: string;
      rombel: RombelId;
      subjectId: string;
      subjectName: string;
      teacherUid: string;
      teacherName: string;
      roomId: string;
      roomName: string;
      hasError: boolean;
      hasWarning: boolean;
    }> = [];

    for (const [key, cell] of Object.entries(config.cells || {})) {
      if (cell.kind !== 'lesson' || !cell.subjectId || !cell.teacherUid) continue;
      const parsed = parseTimetableCellKey(key);
      if (!parsed) continue;
      if (filterRombel !== 'ALL' && parsed.rombel !== filterRombel) continue;
      if (filterTeacherUid !== 'ALL' && cell.teacherUid !== filterTeacherUid) continue;
      if (filterSubjectId !== 'ALL' && cell.subjectId !== filterSubjectId) continue;

      const room = resolveCellRoom(cell, parsed.rombel, rooms);
      const rId = room?.id || cell.roomId || '';
      const rName = cell.roomName || room?.name || `Ruang ${parsed.rombel}`;
      if (filterRoomId !== 'ALL' && rId !== filterRoomId) continue;

      const time = resolveCellTimeRange(config, parsed.day, parsed.periodNo, cell);
      out.push({
        cellKey: key,
        day: parsed.day,
        periodNo: parsed.periodNo,
        timeRange: `${time.startTime}–${time.endTime}`,
        rombel: parsed.rombel,
        subjectId: cell.subjectId,
        subjectName: subjectMap.get(cell.subjectId)?.name || cell.subjectId,
        teacherUid: cell.teacherUid,
        teacherName: cell.teacherName || cell.teacherUid,
        roomId: rId,
        roomName: rName,
        hasError: validation.invalidCellKeys.has(key),
        hasWarning: validation.warningCellKeys.has(key),
      });
    }

    out.sort((a, b) => a.day - b.day || a.periodNo - b.periodNo || a.rombel.localeCompare(b.rombel));
    return out;
  }, [config, filterRombel, filterTeacherUid, filterSubjectId, filterRoomId, rooms, subjectMap, validation]);

  const handleDownloadCsv = () => {
    const csv = buildScheduleCsvContent({ config, subjects, rombels });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Jadwal_Sekolah_${config.academicYear.replace(/\//g, '-')}_Sem${config.semester}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notifySuccess('Laporan CSV jadwal sekolah berhasil diunduh.');
  };

  const handleTriggerPublish = async () => {
    if (validation.invalidCount > 0) {
      notifyError(
        `Tidak dapat mempublikasikan: masih ada ${validation.invalidCount} konflik keras (Invalid).`,
      );
      return;
    }
    setIsPublishing(true);
    try {
      await onPublishSchedule(pubNotes);
      setPubNotes('');
    } finally {
      setIsPublishing(false);
    }
  };

  const pubStatus = getEffectiveTimetableStatus(config);

  return (
    <AnimatedSection className="space-y-4">
      <StatStrip
        columns={4}
        items={[
          {
            label: 'Sesi Terjadwal / Target',
            value: `${stats.totalScheduledSessions} / ${stats.totalTargetJp || stats.totalScheduledSessions}`,
            hint:
              stats.incompleteSlots > 0
                ? `${stats.incompleteSlots} JP belum ditempatkan`
                : 'Seluruh target JP telah terisi',
          },
          {
            label: 'Validasi Bentrok',
            value: `${stats.invalidConflictsCount} Invalid · ${stats.warningCount} Peringatan`,
            hint:
              stats.invalidConflictsCount === 0
                ? 'Bebas bentrok guru, rombel & ruangan'
                : 'Perbaiki konflik sebelum publikasi',
          },
          {
            label: 'Guru & Ruangan',
            value: `${stats.totalTeachers} Guru · ${stats.totalRooms} Ruang`,
            hint:
              stats.unscheduledTeachers.length > 0
                ? `${stats.unscheduledTeachers.length} guru belum terjadwal`
                : `${stats.totalRombels} rombel · ${stats.totalSubjects} mapel`,
          },
          {
            label: 'Status Publikasi',
            value: TIMETABLE_STATUS_LABELS[pubStatus],
            hint: `Versi v${stats.version}${pendingRequestsCount > 0 ? ` · ${pendingRequestsCount} usulan guru` : ''}`,
          },
        ]}
      />

      {/* Publication Lifecycle & Quick Actions */}
      <div className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Alur Publikasi &amp; Aksi Cepat Penjadwalan
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Guru hanya melihat jadwal resmi setelah status <strong>Dipublikasikan</strong> atau <strong>Direvisi</strong>.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={onOpenManualModal} className={BTN_PRIMARY}>
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Manual / Blok</span>
            </button>
            <button type="button" onClick={onOpenCopyModal} className={BTN_SECONDARY}>
              <Copy className="w-3.5 h-3.5" />
              <span>Salin Pola Jadwal</span>
            </button>
            <button type="button" onClick={handleDownloadCsv} className={BTN_SECONDARY}>
              <Download className="w-3.5 h-3.5" />
              <span>Ekspor CSV</span>
            </button>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-500 font-medium">Ubah Status:</span>
            {(['draft', 'review', 'valid', 'archived'] as TimetablePublicationStatus[]).map(
              (st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => void onChangePublicationStatus(st)}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors ${
                    pubStatus === st
                      ? 'bg-sky-50 border-sky-300 text-sky-900'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {TIMETABLE_STATUS_LABELS[st]}
                </button>
              ),
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={pubNotes}
              onChange={(e) => setPubNotes(e.target.value)}
              placeholder="Catatan versi publikasi (opsional)..."
              className="h-9 px-3 text-xs bg-white border border-slate-200 rounded-lg text-slate-800 w-60 focus:outline-none focus:ring-2 focus:ring-sky-700"
            />
            <button
              type="button"
              disabled={isPublishing || validation.invalidCount > 0}
              onClick={() => void handleTriggerPublish()}
              className={BTN_PRIMARY}
              title={
                validation.invalidCount > 0
                  ? 'Selesaikan konflik keras sebelum publikasi'
                  : 'Publikasikan jadwal ke seluruh guru dan kirim notifikasi'
              }
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {isPublishing
                  ? 'Mempublikasikan...'
                  : pubStatus === 'published' || pubStatus === 'revised'
                    ? 'Publikasikan Revisi'
                    : 'Publikasikan Jadwal'}
              </span>
            </button>
          </div>
        </div>

        {stats.unscheduledTeachers.length > 0 && (
          <div className="p-3 rounded-lg bg-amber-50/70 border border-amber-200/80 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>{stats.unscheduledTeachers.length} guru</strong> belum memiliki sesi terjadwal:{' '}
              {stats.unscheduledTeachers
                .slice(0, 6)
                .map((t) => t.name)
                .join(', ')}
              {stats.unscheduledTeachers.length > 6 ? '...' : ''}
            </span>
            <button
              type="button"
              onClick={() => onJumpToTab('validasi')}
              className="font-semibold underline underline-offset-2 text-amber-900"
            >
              Buka Asisten Optimasi
            </button>
          </div>
        )}
      </div>

      {/* Multi-Mode Filtered View (Daily / Room / Subject) */}
      <div className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            {(
              [
                { id: 'daily', label: 'Tampilan Harian (Daily View)' },
                { id: 'room', label: 'Jadwal per Ruangan (Room View)' },
                { id: 'subject', label: 'Jadwal per Mata Pelajaran' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setViewMode(m.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                  viewMode === m.id
                    ? 'bg-sky-800 border-sky-800 text-white'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter Rombel"
              value={filterRombel}
              onChange={(e) => setFilterRombel(e.target.value)}
              className="h-8 px-2.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700"
            >
              <option value="ALL">Semua Rombel</option>
              {rombels.map((r) => (
                <option key={r} value={r}>
                  Kelas {r}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter Guru"
              value={filterTeacherUid}
              onChange={(e) => setFilterTeacherUid(e.target.value)}
              className="h-8 px-2.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700"
            >
              <option value="ALL">Semua Guru</option>
              {teachers.map((t) => (
                <option key={t.uid} value={t.uid}>
                  {t.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter Mata Pelajaran"
              value={filterSubjectId}
              onChange={(e) => setFilterSubjectId(e.target.value)}
              className="h-8 px-2.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700"
            >
              <option value="ALL">Semua Mapel</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter Ruangan"
              value={filterRoomId}
              onChange={(e) => setFilterRoomId(e.target.value)}
              className="h-8 px-2.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700"
            >
              <option value="ALL">Semua Ruangan</option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {viewMode === 'daily' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {config.activeDays.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setFilterDay(d)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                    filterDay === d
                      ? 'bg-sky-50 border-sky-300 text-sky-900'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {getTimetableDayLabel(d)}
                </button>
              ))}
            </div>
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 text-left font-semibold">Jam</th>
                    <th className="px-3 py-2 text-left font-semibold">Waktu</th>
                    <th className="px-3 py-2 text-left font-semibold">Rombel</th>
                    <th className="px-3 py-2 text-left font-semibold">Mata Pelajaran</th>
                    <th className="px-3 py-2 text-left font-semibold">Guru</th>
                    <th className="px-3 py-2 text-left font-semibold">Ruangan</th>
                    <th className="px-3 py-2 text-right font-semibold">Validasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredCells
                    .filter((c) => c.day === filterDay)
                    .map((row) => (
                      <tr key={row.cellKey} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2 font-mono text-slate-600">Jam {row.periodNo}</td>
                        <td className="px-3 py-2 font-mono text-slate-600 tabular-nums">
                          {row.timeRange}
                        </td>
                        <td className="px-3 py-2 font-semibold text-sky-900">{row.rombel}</td>
                        <td className="px-3 py-2 font-medium text-slate-900">{row.subjectName}</td>
                        <td className="px-3 py-2 text-slate-700">{row.teacherName}</td>
                        <td className="px-3 py-2 text-slate-600">{row.roomName}</td>
                        <td className="px-3 py-2 text-right">
                          <StatusBadge
                            tone={row.hasError ? 'rose' : row.hasWarning ? 'amber' : 'emerald'}
                          >
                            {row.hasError ? 'Konflik' : row.hasWarning ? 'Peringatan' : 'Valid'}
                          </StatusBadge>
                        </td>
                      </tr>
                    ))}
                  {filteredCells.filter((c) => c.day === filterDay).length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                        Tidak ada sesi pelajaran yang cocok dengan filter pada hari{' '}
                        {getTimetableDayLabel(filterDay)}.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {viewMode === 'room' && (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {stats.roomUsage.map((ru) => {
              const roomSessions = filteredCells.filter((c) => c.roomId === ru.room.id);
              return (
                <div
                  key={ru.room.id}
                  className="border border-slate-200 rounded-xl p-3.5 bg-slate-50/40 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-slate-900">
                        [{ru.room.code}] {ru.room.name}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Kapasitas {ru.room.capacity || 32} ·{' '}
                        {ru.room.allowConcurrentUse ? 'Dapat dipakai bersama' : 'Eksklusif 1 kelas'}
                      </div>
                    </div>
                    <StatusBadge tone={ru.usedSlots > 0 ? 'sky' : 'neutral'}>
                      {ru.usedSlots} JP/pekan
                    </StatusBadge>
                  </div>
                  {roomSessions.length > 0 ? (
                    <div className="space-y-1 max-h-40 overflow-y-auto pt-1 border-t border-slate-200/70">
                      {roomSessions.slice(0, 8).map((s) => (
                        <div
                          key={s.cellKey}
                          className="text-[11px] flex items-center justify-between gap-2 text-slate-700"
                        >
                          <span className="truncate">
                            <strong>{getTimetableDayLabel(s.day).slice(0, 3)}</strong> J{s.periodNo}{' '}
                            · {s.rombel} · {s.subjectName}
                          </span>
                          <span className="font-mono text-[10px] text-slate-500 shrink-0">
                            {s.timeRange}
                          </span>
                        </div>
                      ))}
                      {roomSessions.length > 8 && (
                        <div className="text-[10px] text-slate-500">
                          +{roomSessions.length - 8} sesi lainnya
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-400 pt-1 border-t border-slate-200/70">
                      Belum ada sesi terjadwal di ruangan ini.
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {viewMode === 'subject' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {subjects
              .filter((s) => filterSubjectId === 'ALL' || s.id === filterSubjectId)
              .map((sub) => {
                const subSessions = filteredCells.filter((c) => c.subjectId === sub.id);
                return (
                  <div
                    key={sub.id}
                    className="border border-slate-200 rounded-xl p-3.5 bg-white space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-semibold text-slate-900">{sub.name}</div>
                      <StatusBadge tone={subSessions.length > 0 ? 'sky' : 'neutral'}>
                        {subSessions.length} JP terjadwal
                      </StatusBadge>
                    </div>
                    {subSessions.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {subSessions.slice(0, 14).map((s) => (
                          <span
                            key={s.cellKey}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-[11px] text-slate-700"
                          >
                            <strong>{s.rombel}</strong> {getTimetableDayLabel(s.day).slice(0, 3)} J
                            {s.periodNo} ({s.teacherName.split(' ')[0]})
                          </span>
                        ))}
                        {subSessions.length > 14 && (
                          <span className="text-[11px] text-slate-500">
                            +{subSessions.length - 14} lagi
                          </span>
                        )}
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-400">Belum terjadwal pada matriks.</p>
                    )}
                  </div>
                );
              })}
          </div>
        )}
      </div>
    </AnimatedSection>
  );
};

// ============================================================
// 4. VALIDATION ENGINE REPORT & SCHEDULE OPTIMIZATION ASSISTANT
// ============================================================

interface TimetableValidationAssistantPanelProps {
  config: SchoolTimetableConfig;
  rombels: RombelId[];
  subjects: SubjectInfo[];
  validation: ScheduleValidationResult;
  onApplyRecommendations: (nextConfig: SchoolTimetableConfig, appliedCount: number) => void;
  onJumpToMatrix: () => void;
}

export const TimetableValidationAssistantPanel: React.FC<
  TimetableValidationAssistantPanelProps
> = ({ config, rombels, subjects, validation, onApplyRecommendations, onJumpToMatrix }) => {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [hasAnalyzed, setHasAnalyzed] = useState(false);

  const report = useMemo(() => {
    if (!hasAnalyzed) return null;
    return generateScheduleOptimizationRecommendations({
      config,
      rombels,
      subjects,
      maxRecommendations: 50,
    });
  }, [hasAnalyzed, config, rombels, subjects]);

  const handleRunOptimizer = () => {
    const nextReport = generateScheduleOptimizationRecommendations({
      config,
      rombels,
      subjects,
      maxRecommendations: 50,
    });
    setHasAnalyzed(true);
    setSelectedIds(new Set(nextReport.recommendations.map((r) => r.id)));
  };

  const handleApplySelected = () => {
    if (!report) return;
    const chosen = report.recommendations.filter((r) => selectedIds.has(r.id));
    if (chosen.length === 0) {
      notifyError('Pilih minimal satu rekomendasi untuk diterapkan.');
      return;
    }
    const nextCells = { ...config.cells };
    for (const rec of chosen) {
      nextCells[rec.cellKey] = {
        kind: 'lesson',
        subjectId: rec.subjectId,
        teacherUid: rec.teacherUid,
        teacherName: rec.teacherName,
        ...(rec.roomId ? { roomId: rec.roomId, roomName: rec.roomName } : {}),
      };
    }
    onApplyRecommendations({ ...config, cells: nextCells }, chosen.length);
    setHasAnalyzed(false);
    setSelectedIds(new Set());
  };

  return (
    <AnimatedSection className="space-y-4">
      {/* Validation Engine Panel */}
      <div className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Schedule Validation Engine (Pemeriksaan Bentrok &amp; Kepatuhan)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Memeriksa tumpukan interval waktu guru, rombel, ruangan, penugasan aktif, ketersediaan guru, dan alokasi JP.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <StatusBadge
              tone={
                validation.status === 'invalid'
                  ? 'rose'
                  : validation.status === 'warning'
                    ? 'amber'
                    : 'emerald'
              }
            >
              {validation.invalidCount} Invalid · {validation.warningCount} Warning
            </StatusBadge>
            <button type="button" onClick={onJumpToMatrix} className={BTN_SECONDARY}>
              Perbaiki di Matriks
            </button>
          </div>
        </div>

        {validation.issues.length === 0 ? (
          <div className="p-4 rounded-lg bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>
              <strong>Seluruh jadwal valid!</strong> Tidak ditemukan bentrok guru, bentrok rombel, bentrok ruangan, maupun pelanggaran ketersediaan.
            </span>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
            {validation.issues.map((issue) => (
              <div
                key={issue.id}
                className={`p-3.5 text-xs space-y-1.5 ${
                  issue.severity === 'invalid' ? 'bg-rose-50/40' : 'bg-amber-50/30'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">{issue.title}</span>
                  <StatusBadge tone={issue.severity === 'invalid' ? 'rose' : 'amber'}>
                    {issue.severity === 'invalid' ? 'Invalid (Blokir)' : 'Warning'}
                  </StatusBadge>
                </div>
                <p className="text-slate-700 leading-relaxed">{issue.detail}</p>
                {issue.records.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {issue.records.map((rec) => (
                      <span
                        key={rec.cellKey}
                        className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px] text-slate-700"
                      >
                        {getTimetableDayLabel(rec.day)} J{rec.periodNo} ({rec.timeRange}) ·{' '}
                        <strong>{rec.rombel}</strong> · {rec.subjectName} · {rec.teacherName}
                        {rec.roomName ? ` · ${rec.roomName}` : ''}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Schedule Optimization Assistant */}
      <div className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-sky-700" />
              <span>Schedule Optimization Assistant</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Menghasilkan rekomendasi penempatan JP yang belum terjadwal dengan meminimalkan jam kosong guru, bentrok, dan penumpukan harian.
            </p>
          </div>
          <button type="button" onClick={handleRunOptimizer} className={BTN_PRIMARY}>
            <Sparkles className="w-3.5 h-3.5" />
            <span>Analisis &amp; Buat Rekomendasi</span>
          </button>
        </div>

        {report && (
          <div className="space-y-3.5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-slate-500">Skor Saat Ini</div>
                <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                  {report.currentScore}/100
                </div>
              </div>
              <div className="p-3 rounded-lg bg-sky-50 border border-sky-200">
                <div className="text-sky-800">Proyeksi Skor</div>
                <div className="text-lg font-bold text-sky-900 tabular-nums mt-0.5">
                  {report.projectedScore}/100
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-slate-500">Belum Terjadwal</div>
                <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                  {report.unscheduledBefore} JP → {report.unscheduledAfter} JP
                </div>
              </div>
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
                <div className="text-emerald-800">Rekomendasi Siap</div>
                <div className="text-lg font-bold text-emerald-900 tabular-nums mt-0.5">
                  {report.recommendations.length} Slot
                </div>
              </div>
            </div>

            {report.recommendations.length === 0 ? (
              <EmptyState
                title="Tidak Ada Slot Baru untuk Dioptimalkan"
                description="Seluruh alokasi pembagian jam guru sudah terjadwal, atau belum ada data Pembagian Jam di tab Pembagian Jam & Kurikulum."
              />
            ) : (
              <>
                <div className="border border-slate-200 rounded-lg max-h-72 overflow-y-auto divide-y divide-slate-100 text-xs">
                  {report.recommendations.map((rec) => {
                    const checked = selectedIds.has(rec.id);
                    return (
                      <label
                        key={rec.id}
                        className="px-3.5 py-2.5 flex items-start justify-between gap-3 hover:bg-slate-50 cursor-pointer"
                      >
                        <div className="flex items-start gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              setSelectedIds((prev) => {
                                const next = new Set(prev);
                                if (next.has(rec.id)) next.delete(rec.id);
                                else next.add(rec.id);
                                return next;
                              });
                            }}
                            className="mt-0.5 rounded border-slate-300 text-sky-800"
                          />
                          <div>
                            <div className="font-semibold text-slate-900">
                              {getTimetableDayLabel(rec.day)} Jam {rec.periodNo} ({rec.timeRange}) ·
                              Kelas {rec.rombel} · {rec.subjectName}
                            </div>
                            <div className="text-[11px] text-slate-600 mt-0.5">
                              Guru: <strong>{rec.teacherName}</strong>
                              {rec.roomName ? ` · Ruang: ${rec.roomName}` : ''} — {rec.reason}
                            </div>
                          </div>
                        </div>
                        <StatusBadge tone="sky">Skor {rec.score}</StatusBadge>
                      </label>
                    );
                  })}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-slate-500">
                    {selectedIds.size} dari {report.recommendations.length} rekomendasi dipilih.
                  </span>
                  <button
                    type="button"
                    onClick={handleApplySelected}
                    disabled={selectedIds.size === 0}
                    className={BTN_PRIMARY}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Terapkan Rekomendasi Terpilih ke Draf</span>
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </AnimatedSection>
  );
};

// ============================================================
// 5. RESOURCES, AVAILABILITY, SUBSTITUTIONS & CHANGE REQUESTS
// ============================================================

interface TimetableOperationsSuiteProps {
  config: SchoolTimetableConfig;
  rombels: RombelId[];
  subjects: SubjectInfo[];
  teachers: TimetableTeacherDirectoryItem[];
  changeRequests: ScheduleChangeRequest[];
  currentUserUid: string;
  currentUserName: string;
  onChangeConfig: (updater: (prev: SchoolTimetableConfig) => SchoolTimetableConfig) => void;
  onReviewRequest: (
    req: ScheduleChangeRequest,
    nextStatus: 'approved' | 'rejected',
    note: string,
  ) => Promise<void>;
  onSendNotification: (
    payload: Omit<ScheduleNotificationItem, 'id' | 'createdBy' | 'createdAt' | 'readByUids'>,
  ) => Promise<void>;
}

export const TimetableOperationsSuite: React.FC<TimetableOperationsSuiteProps> = ({
  config,
  rombels,
  subjects,
  teachers,
  changeRequests,
  currentUserUid,
  currentUserName,
  onChangeConfig,
  onReviewRequest,
  onSendNotification,
}) => {
  const [subTab, setSubTab] = useState<'rooms' | 'availability' | 'substitutions' | 'requests'>(
    'requests',
  );

  // Room state
  const rooms = useMemo(() => getEffectiveRooms(config, rombels), [config, rombels]);
  const [newRoomCode, setNewRoomCode] = useState('');
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomType, setNewRoomType] = useState<TimetableRoomType>('classroom');
  const [newRoomCapacity, setNewRoomCapacity] = useState(32);
  const [newRoomConcurrent, setNewRoomConcurrent] = useState(false);

  // Availability state
  const [availTeacherUid, setAvailTeacherUid] = useState(teachers[0]?.uid || '');
  const currentAvail: TeacherAvailabilityProfile = config.teacherAvailability?.[
    availTeacherUid
  ] || {
    teacherUid: availTeacherUid,
    availableDays: [...config.activeDays],
    unavailableSlots: [],
    preferredTimeOfDay: 'any',
    maxDailyJp: 8,
  };

  // Substitution & Cancellation state
  const [subDate, setSubDate] = useState(getTodayLocalIsoDate());
  const [subDay, setSubDay] = useState<TimetableDay>(1);
  const [subPeriod, setSubPeriod] = useState(1);
  const [subRombel, setSubRombel] = useState<RombelId>(rombels[0] || '1A');
  const [substituteTeacherUid, setSubstituteTeacherUid] = useState(teachers[1]?.uid || teachers[0]?.uid || '');
  const [subReason, setSubReason] = useState('');
  const [opMode, setOpMode] = useState<'substitution' | 'cancellation'>('substitution');

  // Review request notes
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);
  const pendingCount = changeRequests.filter((r) => r.status === 'pending').length;

  const handleAddRoom = () => {
    if (!newRoomCode.trim() || !newRoomName.trim()) {
      notifyError('Kode dan nama ruangan wajib diisi.');
      return;
    }
    const newRoom: TimetableRoom = {
      id: `room_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      code: newRoomCode.trim().toUpperCase(),
      name: newRoomName.trim(),
      type: newRoomType,
      capacity: Math.max(1, Number(newRoomCapacity) || 32),
      allowConcurrentUse: newRoomConcurrent,
      isActive: true,
    };
    onChangeConfig((prev) => ({
      ...prev,
      rooms: [...getEffectiveRooms(prev, rombels), newRoom],
    }));
    setNewRoomCode('');
    setNewRoomName('');
    notifySuccess(`Ruangan ${newRoom.name} ditambahkan ke draf.`);
  };

  const handleDeleteRoom = (roomId: string) => {
    onChangeConfig((prev) => ({
      ...prev,
      rooms: getEffectiveRooms(prev, rombels).filter((r) => r.id !== roomId),
    }));
  };

  const updateTeacherAvailability = (patch: Partial<TeacherAvailabilityProfile>) => {
    if (!availTeacherUid) return;
    onChangeConfig((prev) => {
      const existing = prev.teacherAvailability?.[availTeacherUid] || currentAvail;
      return {
        ...prev,
        teacherAvailability: {
          ...(prev.teacherAvailability || {}),
          [availTeacherUid]: { ...existing, ...patch, teacherUid: availTeacherUid },
        },
      };
    });
  };

  const handleRecordSubstitutionOrCancel = async () => {
    const cellKey = buildTimetableCellKey(subDay, subPeriod, subRombel);
    const cell = config.cells[cellKey];
    if (!cell || cell.kind !== 'lesson' || !cell.subjectId || !cell.teacherUid) {
      notifyError(
        `Tidak ada sesi pelajaran terjadwal pada ${getTimetableDayLabel(subDay)} Jam ${subPeriod} di Kelas ${subRombel}.`,
      );
      return;
    }
    if (!subReason.trim()) {
      notifyError('Masukkan alasan penggantian atau pembatalan pembelajaran.');
      return;
    }

    const nowIso = new Date().toISOString();
    const subjectName = subjectMap.get(cell.subjectId)?.name || cell.subjectId;

    if (opMode === 'substitution') {
      const subTeacher = teachers.find((t) => t.uid === substituteTeacherUid);
      if (!subTeacher || subTeacher.uid === cell.teacherUid) {
        notifyError('Pilih guru pengganti yang berbeda dari guru utama.');
        return;
      }
      const record: ScheduleSubstitution = {
        id: `sub_${Date.now()}`,
        timetableId: config.id,
        date: subDate,
        day: subDay,
        periodNo: subPeriod,
        rombel: subRombel,
        subjectId: cell.subjectId,
        originalTeacherUid: cell.teacherUid,
        originalTeacherName: cell.teacherName || cell.teacherUid,
        substituteTeacherUid: subTeacher.uid,
        substituteTeacherName: subTeacher.name,
        reason: subReason.trim(),
        status: 'approved',
        createdBy: currentUserUid,
        createdByName: currentUserName,
        approvedBy: currentUserUid,
        createdAt: nowIso,
      };
      onChangeConfig((prev) => ({
        ...prev,
        substitutions: [record, ...(prev.substitutions || [])].slice(0, 200),
        changeLogs: [
          {
            id: `log_${Date.now()}`,
            timestamp: nowIso,
            actorUid: currentUserUid,
            actorName: currentUserName,
            action: 'substitution' as const,
            summary: `Guru pengganti ${subTeacher.name} menggantikan ${record.originalTeacherName} (${subjectName} ${subRombel}, ${subDate} Jam ${subPeriod})`,
          },
          ...(prev.changeLogs || []),
        ].slice(0, 100),
      }));
      await onSendNotification({
        timetableId: config.id,
        academicYear: config.academicYear,
        semester: config.semester,
        recipientUid: subTeacher.uid,
        type: 'substitution',
        title: `Penugasan Guru Pengganti · Kelas ${subRombel}`,
        message: `Anda ditetapkan sebagai guru pengganti ${subjectName} di Kelas ${subRombel} pada ${subDate} Jam ke-${subPeriod} menggantikan ${record.originalTeacherName}. Alasan: ${record.reason}`,
        relatedCellKey: cellKey,
      });
      notifySuccess('Guru pengganti tercatat (penugasan utama tetap terjaga) & notifikasi dikirim.');
    } else {
      const cancel: ScheduleCancellation = {
        id: `canc_${Date.now()}`,
        timetableId: config.id,
        date: subDate,
        day: subDay,
        periodNo: subPeriod,
        rombel: subRombel,
        subjectId: cell.subjectId,
        teacherUid: cell.teacherUid,
        teacherName: cell.teacherName || cell.teacherUid,
        reason: subReason.trim(),
        status: 'approved',
        requestedBy: currentUserUid,
        approvedBy: currentUserUid,
        createdAt: nowIso,
      };
      onChangeConfig((prev) => ({
        ...prev,
        cancellations: [cancel, ...(prev.cancellations || [])].slice(0, 200),
        changeLogs: [
          {
            id: `log_${Date.now()}`,
            timestamp: nowIso,
            actorUid: currentUserUid,
            actorName: currentUserName,
            action: 'cancellation' as const,
            summary: `Pembatalan sesi ${subjectName} Kelas ${subRombel} (${subDate} Jam ${subPeriod}): ${cancel.reason}`,
          },
          ...(prev.changeLogs || []),
        ].slice(0, 100),
      }));
      await onSendNotification({
        timetableId: config.id,
        academicYear: config.academicYear,
        semester: config.semester,
        recipientUid: cell.teacherUid,
        type: 'cancellation',
        title: `Pembatalan Sesi · ${subjectName} (${subRombel})`,
        message: `Sesi ${subjectName} Kelas ${subRombel} pada ${subDate} Jam ke-${subPeriod} ditandai dibatalkan/ditunda. Alasan: ${cancel.reason}`,
        relatedCellKey: cellKey,
      });
      notifySuccess('Pembatalan sesi tercatat dalam riwayat & notifikasi dikirim.');
    }
    setSubReason('');
  };

  return (
    <AnimatedSection className="space-y-4">
      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            {
              id: 'requests',
              label: 'Permintaan Guru & Riwayat',
              icon: Inbox,
              badge: pendingCount > 0 ? pendingCount : undefined,
            },
            { id: 'substitutions', label: 'Guru Pengganti & Pembatalan', icon: UserPlus },
            { id: 'rooms', label: 'Manajemen Ruangan', icon: Building2 },
            { id: 'availability', label: 'Ketersediaan Guru', icon: CalendarClock },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = subTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubTab(item.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                active
                  ? 'bg-sky-800 border-sky-800 text-white'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
              {'badge' in item && item.badge !== undefined && (
                <span className="px-1.5 py-0.5 rounded bg-amber-500 text-white text-[10px]">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* SUBTAB 1: CHANGE REQUESTS & CHANGELOG */}
      {subTab === 'requests' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <div className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Permintaan Perubahan Jadwal dari Guru
              </h3>
              <StatusBadge tone={pendingCount > 0 ? 'amber' : 'neutral'}>
                {pendingCount} Menunggu
              </StatusBadge>
            </div>

            {changeRequests.length === 0 ? (
              <EmptyState
                title="Belum Ada Permintaan Perubahan"
                description="Usulan pindah jam, tukar jadwal, atau ganti ruangan yang diajukan guru akan muncul di sini."
              />
            ) : (
              <div className="space-y-2.5 max-h-[460px] overflow-y-auto">
                {changeRequests.map((req) => {
                  const subName = subjectMap.get(req.subjectId)?.name || req.subjectId;
                  return (
                    <div
                      key={req.id}
                      className="border border-slate-200 rounded-lg p-3.5 text-xs space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold text-slate-900">
                            {req.requesterName} · {subName} (Kelas {req.sourceRombel})
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Asal: {getTimetableDayLabel(req.sourceDay)} Jam {req.sourcePeriodNo}
                            {req.proposedDay
                              ? ` → Usulan: ${getTimetableDayLabel(req.proposedDay)} Jam ${req.proposedPeriodNo || req.sourcePeriodNo}`
                              : ''}
                            {req.proposedRoomName ? ` · Ruang: ${req.proposedRoomName}` : ''}
                          </div>
                        </div>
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
                      <p className="text-slate-700 bg-slate-50 rounded p-2">{req.reason}</p>
                      {req.status === 'pending' ? (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <input
                            type="text"
                            value={reviewNotes[req.id] || ''}
                            onChange={(e) =>
                              setReviewNotes((prev) => ({ ...prev, [req.id]: e.target.value }))
                            }
                            placeholder="Catatan keputusan operator..."
                            className="flex-1 min-w-[160px] h-8 px-2.5 text-xs border border-slate-200 rounded-lg"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              void onReviewRequest(req, 'approved', reviewNotes[req.id] || '')
                            }
                            className={BTN_PRIMARY}
                          >
                            Setujui
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void onReviewRequest(req, 'rejected', reviewNotes[req.id] || '')
                            }
                            className={BTN_DANGER}
                          >
                            Tolak
                          </button>
                        </div>
                      ) : (
                        req.reviewNote && (
                          <p className="text-[11px] text-slate-500">
                            Catatan ({req.reviewedByName || 'Admin'}): {req.reviewNote}
                          </p>
                        )
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
              <History className="w-4 h-4 text-slate-600" />
              <span>Riwayat Publikasi &amp; Perubahan Jadwal</span>
            </h3>
            <div className="space-y-2 max-h-[460px] overflow-y-auto">
              {(config.publications || []).map((pub) => (
                <div
                  key={`pub_${pub.version}_${pub.publishedAt}`}
                  className="p-3 rounded-lg bg-sky-50/60 border border-sky-200/80 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sky-900">
                      Versi v{pub.version} · {TIMETABLE_STATUS_LABELS[pub.status]}
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">
                      {new Date(pub.publishedAt).toLocaleString('id-ID')}
                    </span>
                  </div>
                  <p className="text-slate-700 mt-0.5">
                    Oleh {pub.publishedByName}
                    {pub.notes ? ` — ${pub.notes}` : ''}
                  </p>
                </div>
              ))}
              {(config.changeLogs || []).map((log) => (
                <div
                  key={log.id}
                  className="p-3 rounded-lg bg-slate-50 border border-slate-200/80 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800">{log.actorName}</span>
                    <span className="font-mono text-[10px] text-slate-500">
                      {new Date(log.timestamp).toLocaleString('id-ID')}
                    </span>
                  </div>
                  <p className="text-slate-600 mt-0.5">{log.summary}</p>
                </div>
              ))}
              {(config.publications || []).length === 0 && (config.changeLogs || []).length === 0 && (
                <p className="text-xs text-slate-500 py-6 text-center">
                  Belum ada riwayat perubahan atau publikasi tercatat pada periode ini.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 2: SUBSTITUTIONS & CANCELLATIONS */}
      {subTab === 'substitutions' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setOpMode('substitution')}
                className={opMode === 'substitution' ? BTN_PRIMARY : BTN_SECONDARY}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Tetapkan Guru Pengganti</span>
              </button>
              <button
                type="button"
                onClick={() => setOpMode('cancellation')}
                className={opMode === 'cancellation' ? BTN_DANGER : BTN_SECONDARY}
              >
                <UserMinus className="w-3.5 h-3.5" />
                <span>Catat Pembatalan Sesi</span>
              </button>
            </div>
            <p className="text-xs text-slate-500">
              {opMode === 'substitution'
                ? 'Menetapkan guru pengganti sementara pada tanggal tertentu tanpa mengubah penugasan utama.'
                : 'Mencatat pembatalan atau penundaan sesi pada tanggal tertentu tanpa menghapus jadwal asli.'}
            </p>

            <div className="grid grid-cols-2 gap-3">
              <FormField label="Tanggal Pelaksanaan">
                <input
                  type="date"
                  value={subDate}
                  onChange={(e) => setSubDate(e.target.value)}
                  className={INPUT_CLS}
                />
              </FormField>
              <FormField label="Hari Jadwal">
                <select
                  value={subDay}
                  onChange={(e) => setSubDay(Number(e.target.value) as TimetableDay)}
                  className={INPUT_CLS}
                >
                  {config.activeDays.map((d) => (
                    <option key={d} value={d}>
                      {getTimetableDayLabel(d)}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Jam Pelajaran Ke-">
                <select
                  value={subPeriod}
                  onChange={(e) => setSubPeriod(Number(e.target.value))}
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
              <FormField label="Rombel">
                <select
                  value={subRombel}
                  onChange={(e) => setSubRombel(e.target.value as RombelId)}
                  className={INPUT_CLS}
                >
                  {rombels.map((r) => (
                    <option key={r} value={r}>
                      Kelas {r}
                    </option>
                  ))}
                </select>
              </FormField>
            </div>

            {opMode === 'substitution' && (
              <FormField label="Guru Pengganti Sementara">
                <select
                  value={substituteTeacherUid}
                  onChange={(e) => setSubstituteTeacherUid(e.target.value)}
                  className={INPUT_CLS}
                >
                  {teachers.map((t) => (
                    <option key={t.uid} value={t.uid}>
                      [{t.code}] {t.name}
                    </option>
                  ))}
                </select>
              </FormField>
            )}

            <FormField label="Alasan">
              <input
                type="text"
                value={subReason}
                onChange={(e) => setSubReason(e.target.value)}
                placeholder="Mis. Guru utama dinas luar / izin sakit / kegiatan sekolah..."
                className={INPUT_CLS}
              />
            </FormField>

            <button
              type="button"
              onClick={() => void handleRecordSubstitutionOrCancel()}
              className={opMode === 'substitution' ? BTN_PRIMARY : BTN_DANGER}
            >
              <span>
                {opMode === 'substitution'
                  ? 'Simpan Guru Pengganti & Kirim Notifikasi'
                  : 'Simpan Pembatalan Sesi & Kirim Notifikasi'}
              </span>
            </button>
          </div>

          <div className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Daftar Guru Pengganti &amp; Pembatalan Aktif
            </h3>
            <div className="space-y-2 max-h-96 overflow-y-auto text-xs">
              {(config.substitutions || []).map((s) => (
                <div
                  key={s.id}
                  className="p-3 rounded-lg bg-sky-50/50 border border-sky-200/80 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">
                      {s.date} · {getTimetableDayLabel(s.day)} J{s.periodNo} · Kelas {s.rombel}
                    </span>
                    <StatusBadge tone="sky">Guru Pengganti</StatusBadge>
                  </div>
                  <p className="text-slate-700">
                    <strong>{s.substituteTeacherName}</strong> menggantikan {s.originalTeacherName} (
                    {subjectMap.get(s.subjectId)?.name || s.subjectId})
                  </p>
                  <p className="text-[11px] text-slate-500">Alasan: {s.reason}</p>
                </div>
              ))}
              {(config.cancellations || []).map((c) => (
                <div
                  key={c.id}
                  className="p-3 rounded-lg bg-rose-50/50 border border-rose-200/80 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">
                      {c.date} · {getTimetableDayLabel(c.day)} J{c.periodNo} · Kelas {c.rombel}
                    </span>
                    <StatusBadge tone="rose">Dibatalkan</StatusBadge>
                  </div>
                  <p className="text-slate-700">
                    {subjectMap.get(c.subjectId)?.name || c.subjectId} ({c.teacherName})
                  </p>
                  <p className="text-[11px] text-slate-500">Alasan: {c.reason}</p>
                </div>
              ))}
              {(config.substitutions || []).length === 0 &&
                (config.cancellations || []).length === 0 && (
                  <p className="text-slate-500 text-center py-6">
                    Belum ada catatan guru pengganti atau pembatalan sesi.
                  </p>
                )}
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 3: ROOM MANAGEMENT */}
      {subTab === 'rooms' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">Tambah Ruangan Sekolah</h3>
            <FormField label="Kode Ruangan">
              <input
                type="text"
                value={newRoomCode}
                onChange={(e) => setNewRoomCode(e.target.value)}
                placeholder="Contoh: LAB-IPA"
                className={INPUT_CLS}
              />
            </FormField>
            <FormField label="Nama Ruangan">
              <input
                type="text"
                value={newRoomName}
                onChange={(e) => setNewRoomName(e.target.value)}
                placeholder="Contoh: Laboratorium IPA"
                className={INPUT_CLS}
              />
            </FormField>
            <div className="grid grid-cols-2 gap-2.5">
              <FormField label="Jenis">
                <select
                  value={newRoomType}
                  onChange={(e) => setNewRoomType(e.target.value as TimetableRoomType)}
                  className={INPUT_CLS}
                >
                  <option value="classroom">Ruang Kelas</option>
                  <option value="lab">Laboratorium</option>
                  <option value="library">Perpustakaan</option>
                  <option value="hall">Aula / Mushola</option>
                  <option value="field">Lapangan</option>
                  <option value="other">Lainnya</option>
                </select>
              </FormField>
              <FormField label="Kapasitas">
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={newRoomCapacity}
                  onChange={(e) => setNewRoomCapacity(Number(e.target.value))}
                  className={INPUT_CLS}
                />
              </FormField>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={newRoomConcurrent}
                onChange={(e) => setNewRoomConcurrent(e.target.checked)}
                className="rounded border-slate-300 text-sky-800"
              />
              <span>Izinkan dipakai bersamaan oleh &gt;1 rombel (mis. Lapangan)</span>
            </label>
            <button type="button" onClick={handleAddRoom} className={BTN_PRIMARY}>
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Ruangan</span>
            </button>
          </div>

          <div className="lg:col-span-2 bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Daftar Ruangan Terdaftar ({rooms.length})
            </h3>
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 text-left font-semibold">Kode</th>
                    <th className="px-3 py-2 text-left font-semibold">Nama Ruangan</th>
                    <th className="px-3 py-2 text-left font-semibold">Rombel Default</th>
                    <th className="px-3 py-2 text-right font-semibold">Kapasitas</th>
                    <th className="px-3 py-2 text-left font-semibold">Mode Pakai</th>
                    <th className="px-3 py-2 text-right font-semibold">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rooms.map((r) => (
                    <tr key={r.id}>
                      <td className="px-3 py-2 font-mono font-semibold text-sky-900">{r.code}</td>
                      <td className="px-3 py-2 font-medium text-slate-900">{r.name}</td>
                      <td className="px-3 py-2 text-slate-600">{r.defaultRombel || '-'}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{r.capacity || 32}</td>
                      <td className="px-3 py-2">
                        <StatusBadge tone={r.allowConcurrentUse ? 'emerald' : 'neutral'}>
                          {r.allowConcurrentUse ? 'Bersama' : 'Eksklusif'}
                        </StatusBadge>
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteRoom(r.id)}
                          aria-label={`Hapus ${r.name}`}
                          className="p-1 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 4: TEACHER AVAILABILITY */}
      {subTab === 'availability' && (
        <div className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-sky-800" />
                <span>Pengaturan Ketersediaan &amp; Preferensi Guru</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                <strong>Hard constraint</strong> (hari/slot tidak tersedia) memblokir penempatan;{' '}
                <strong>Soft constraint</strong> (preferensi waktu &amp; batas JP harian) memberi peringatan &amp; memandu Asisten Optimasi.
              </p>
            </div>
            <select
              aria-label="Pilih Guru untuk Pengaturan Ketersediaan"
              value={availTeacherUid}
              onChange={(e) => setAvailTeacherUid(e.target.value)}
              className="h-9 px-3 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-800"
            >
              {teachers.map((t) => (
                <option key={t.uid} value={t.uid}>
                  [{t.code}] {t.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-800">
                Hari Tersedia Mengajar (Hard Constraint)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {TIMETABLE_DAYS.map((d) => {
                  const allowed = currentAvail.availableDays.includes(d.day);
                  return (
                    <button
                      key={d.day}
                      type="button"
                      onClick={() => {
                        const nextDays = allowed
                          ? currentAvail.availableDays.filter((x) => x !== d.day)
                          : [...currentAvail.availableDays, d.day].sort((a, b) => a - b);
                        updateTeacherAvailability({ availableDays: nextDays });
                      }}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border ${
                        allowed
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                          : 'bg-rose-50 border-rose-200 text-rose-800 line-through'
                      }`}
                    >
                      {d.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <FormField label="Preferensi Waktu (Soft Constraint)">
              <select
                value={currentAvail.preferredTimeOfDay || 'any'}
                onChange={(e) =>
                  updateTeacherAvailability({
                    preferredTimeOfDay: e.target.value as TeacherTimePreference,
                  })
                }
                className={INPUT_CLS}
              >
                <option value="any">Fleksibel (Semua Waktu)</option>
                <option value="morning">Pagi (&lt; 10:00)</option>
                <option value="midday">Siang (10:00–13:00)</option>
                <option value="afternoon">Sore (&gt;= 13:00)</option>
              </select>
            </FormField>

            <FormField label="Batas Maks. JP per Hari (Soft)">
              <input
                type="number"
                min={1}
                max={14}
                value={currentAvail.maxDailyJp ?? 8}
                onChange={(e) =>
                  updateTeacherAvailability({ maxDailyJp: Math.max(1, Number(e.target.value) || 8) })
                }
                className={INPUT_CLS}
              />
            </FormField>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-800">
              Blokir Slot Jam Tertentu (Klik untuk menandai Tidak Tersedia — Hard Constraint)
            </div>
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-[11px]">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-2.5 py-2 text-left">Jam</th>
                    {config.activeDays.map((d) => (
                      <th key={d} className="px-2 py-2 text-center">
                        {getTimetableDayLabel(d)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {config.periods
                    .filter((p) => !p.isBreak)
                    .map((p) => (
                      <tr key={p.periodNo}>
                        <td className="px-2.5 py-1.5 font-mono text-slate-600 whitespace-nowrap">
                          J{p.periodNo} ({p.startTime})
                        </td>
                        {config.activeDays.map((d) => {
                          const slotKey = `${d}_${p.periodNo}`;
                          const blocked = (currentAvail.unavailableSlots || []).includes(slotKey);
                          const dayOff = !currentAvail.availableDays.includes(d);
                          return (
                            <td key={slotKey} className="p-1 text-center">
                              <button
                                type="button"
                                disabled={dayOff}
                                onClick={() => {
                                  const next = blocked
                                    ? currentAvail.unavailableSlots.filter((x) => x !== slotKey)
                                    : [...(currentAvail.unavailableSlots || []), slotKey];
                                  updateTeacherAvailability({ unavailableSlots: next });
                                }}
                                className={`w-full py-1 rounded text-[10px] font-medium transition-colors ${
                                  dayOff
                                    ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                    : blocked
                                      ? 'bg-rose-100 text-rose-800 border border-rose-300'
                                      : 'bg-emerald-50/70 text-emerald-800 hover:bg-rose-50'
                                }`}
                              >
                                {dayOff ? 'Libur' : blocked ? 'Blokir' : 'Tersedia'}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </AnimatedSection>
  );
};
