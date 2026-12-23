import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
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
  BTN_ICON,
  BTN_PRIMARY,
  BTN_SECONDARY,
  BTN_SUBTLE,
  ConfirmModal,
  EmptyState,
  FormField,
  INPUT_CLS,
  Modal,
  SectionCard,
  SELECT_CLS,
  StatStrip,
  StatusBadge,
  ToolbarBar,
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
  type ScheduleValidationIssue,
  type ScheduleValidationResult,
} from '../../utils/timetableValidation';
import { getTodayLocalIsoDate } from '../../utils/attendance';
import { notifyError, notifySuccess } from '../../utils/notifications';

const ISSUE_CODE_LABELS: Record<ScheduleValidationIssue['code'], string> = {
  teacher_conflict: 'Bentrok Guru',
  rombel_conflict: 'Bentrok Rombel',
  room_conflict: 'Bentrok Ruangan',
  assignment_mismatch: 'Penugasan Tidak Sesuai',
  teacher_unavailable: 'Guru Tidak Tersedia',
  teacher_preference: 'Preferensi Guru',
  allocation_mismatch: 'Alokasi JP',
  invalid_time_range: 'Rentang Waktu Invalid',
};

// ============================================================
// 1. MANUAL / BLOCK SCHEDULING MODAL (Grouped Sections + Live Validation)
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
    <Modal
      open={isOpen}
      onClose={onClose}
      size="lg"
      title="Tambah Jadwal Pelajaran"
      subtitle="Penempatan manual atau blok jam berurutan dengan pemeriksaan bentrok otomatis."
    >
      <div className="space-y-5">
        {/* Section 1: Informasi Pembelajaran */}
        <div className="space-y-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-1.5">
            Informasi Pembelajaran
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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

            <FormField label="Ruangan" hint="Kosongkan untuk memakai ruang default rombel.">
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

        {/* Section 2: Waktu */}
        <div className="space-y-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-1.5">
            Waktu &amp; Durasi
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <FormField label="Hari Sekolah" required>
              <select
                value={day}
                onChange={(e) => setDay(Number(e.target.value) as TimetableDay)}
                className={SELECT_CLS}
              >
                {config.activeDays.map((d) => (
                  <option key={d} value={d}>
                    {getTimetableDayLabel(d)}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Mulai Jam Ke-" required>
              <select
                value={startPeriod}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setStartPeriod(val);
                  if (endPeriod < val) setEndPeriod(val);
                }}
                className={SELECT_CLS}
              >
                {dayPeriods.map((p) => (
                  <option key={p.periodNo} value={p.periodNo}>
                    Jam {p.periodNo} ({p.startTime}–{p.endTime})
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Sampai Jam Ke-" required>
              <select
                value={endPeriod}
                onChange={(e) => setEndPeriod(Number(e.target.value))}
                className={SELECT_CLS}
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
          </div>
        </div>

        {/* Section 3: Informasi Tambahan */}
        <div className="space-y-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-1.5">
            Informasi Tambahan (Opsional)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <FormField label="Override Jam Mulai">
              <input
                type="time"
                value={customStartTime}
                onChange={(e) => setCustomStartTime(e.target.value)}
                className={INPUT_CLS}
              />
            </FormField>
            <FormField label="Override Jam Selesai">
              <input
                type="time"
                value={customEndTime}
                onChange={(e) => setCustomEndTime(e.target.value)}
                className={INPUT_CLS}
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
        </div>

        {/* Live Validation Feedback */}
        {validation && (
          <div
            className={`rounded-xl border p-3.5 text-xs space-y-2 ${
              validation.status === 'invalid'
                ? 'bg-rose-50/70 border-rose-200 text-rose-900'
                : validation.status === 'warning'
                  ? 'bg-amber-50/70 border-amber-200 text-amber-900'
                  : 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
            }`}
          >
            <div className="flex items-center justify-between gap-2 font-medium">
              <span className="inline-flex items-center gap-1.5">
                {validation.status === 'invalid' ? (
                  <ShieldAlert className="w-4 h-4 text-rose-600" />
                ) : validation.status === 'warning' ? (
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                )}
                {validation.status === 'invalid'
                  ? `Ditemukan ${validation.invalidCount} konflik keras — tidak dapat disimpan`
                  : validation.status === 'warning'
                    ? `${validation.warningCount} catatan perlu diperhatikan`
                    : `${selectedPeriodNos.length} jam pelajaran valid dan bebas bentrok`}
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
                  ? 'Konflik'
                  : validation.status === 'warning'
                    ? 'Peringatan'
                    : 'Valid'}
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
        )}

        {/* Footer Actions */}
        <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-2">
          <button type="button" onClick={onClose} className={BTN_SECONDARY}>
            Batal
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={validation?.status === 'invalid'}
            className={BTN_PRIMARY}
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Simpan ({selectedPeriodNos.length} JP)</span>
          </button>
        </div>
      </div>
    </Modal>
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
    <Modal
      open={isOpen}
      onClose={onClose}
      size="lg"
      title="Salin Pola Jadwal"
      subtitle="Pratinjau konflik terlebih dahulu sebelum menyalin jadwal ke tujuan."
    >
      <div className="space-y-4">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 border border-slate-200/80 rounded-xl">
          <button
            type="button"
            onClick={() => setMode('rombel_to_rombel')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
              mode === 'rombel_to_rombel'
                ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Antar Rombel
          </button>
          <button
            type="button"
            onClick={() => setMode('period_to_period')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
              mode === 'period_to_period'
                ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Dari Periode Lain ({otherPeriods.length})
          </button>
        </div>

        {mode === 'rombel_to_rombel' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FormField label="Rombel Sumber">
              <select
                value={sourceRombel}
                onChange={(e) => setSourceRombel(e.target.value as RombelId)}
                className={SELECT_CLS}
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
                className={SELECT_CLS}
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
          <FormField label="Periode Sumber">
            <select
              value={sourcePeriodId}
              onChange={(e) => setSourcePeriodId(e.target.value)}
              className={SELECT_CLS}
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

            <div className="border border-slate-200/80 rounded-xl max-h-64 overflow-y-auto divide-y divide-slate-100 text-xs">
              {preview.items.slice(0, 60).map((item) => (
                <div
                  key={item.cellKey}
                  className={`px-3.5 py-2.5 flex items-center justify-between gap-3 ${
                    item.conflicts.length > 0 ? 'bg-rose-50/50' : 'bg-white'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 truncate">
                      {getTimetableDayLabel(item.day)} Jam {item.periodNo} · Kelas {item.rombel} —{' '}
                      {item.entry.kind === 'activity'
                        ? item.entry.activityLabel
                        : `${subjectMap.get(item.entry.subjectId || '')?.name || item.entry.subjectId} (${item.entry.teacherName || '-'})`}
                    </div>
                    {item.conflicts.length > 0 && (
                      <p className="text-[11px] text-rose-700 mt-0.5 leading-snug">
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
                <div className="p-6 text-center text-slate-500">
                  Sumber yang dipilih belum memiliki slot jadwal.
                </div>
              )}
            </div>
          </div>
        )}

        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-end gap-2">
          <button type="button" onClick={onClose} className={BTN_SECONDARY}>
            Batal
          </button>
          <button
            type="button"
            disabled={!preview || preview.validCount === 0}
            onClick={() => handleApply('valid_only')}
            className={BTN_PRIMARY}
          >
            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Salin Slot Aman ({preview?.validCount || 0})</span>
          </button>
        </div>
      </div>
    </Modal>
  );
};

// ============================================================
// 3. OPERATOR DASHBOARD, FILTERED VIEWS & PUBLICATION CONFIRM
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
  const [isPublishConfirmOpen, setIsPublishConfirmOpen] = useState(false);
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

  const handleConfirmPublish = async () => {
    setIsPublishing(true);
    try {
      await onPublishSchedule(pubNotes);
      setPubNotes('');
      setIsPublishConfirmOpen(false);
    } finally {
      setIsPublishing(false);
    }
  };

  const pubStatus = getEffectiveTimetableStatus(config);
  const dailyRows = filteredCells.filter((c) => c.day === filterDay);

  return (
    <AnimatedSection className="space-y-5">
      {/* Unified Hairline KPI Strip */}
      <StatStrip
        columns={4}
        items={[
          {
            label: 'Sesi Terjadwal',
            value: `${stats.totalScheduledSessions} / ${stats.totalTargetJp || stats.totalScheduledSessions}`,
            hint:
              stats.incompleteSlots > 0
                ? `${stats.incompleteSlots} JP belum ditempatkan`
                : 'Seluruh target JP telah terisi',
            tone: stats.incompleteSlots > 0 ? 'amber' : 'default',
            onClick: () => onJumpToTab('matrix'),
          },
          {
            label: 'Status Validasi',
            value:
              stats.invalidConflictsCount > 0
                ? `${stats.invalidConflictsCount} Konflik`
                : stats.warningCount > 0
                  ? `${stats.warningCount} Peringatan`
                  : 'Valid',
            hint:
              stats.invalidConflictsCount > 0
                ? 'Klik untuk meninjau & memperbaiki'
                : 'Bebas bentrok guru, rombel & ruangan',
            tone:
              stats.invalidConflictsCount > 0
                ? 'rose'
                : stats.warningCount > 0
                  ? 'amber'
                  : 'emerald',
            onClick: () => onJumpToTab('validasi'),
          },
          {
            label: 'Cakupan Guru & Rombel',
            value: `${stats.totalTeachers - stats.unscheduledTeachers.length} / ${stats.totalTeachers} Guru`,
            hint: `${stats.totalRombels} rombel · ${stats.totalRooms} ruangan aktif`,
            tone: 'sky',
          },
          {
            label: 'Status Publikasi',
            value: TIMETABLE_STATUS_LABELS[pubStatus],
            hint: `Versi v${stats.version}${pendingRequestsCount > 0 ? ` · ${pendingRequestsCount} usulan guru` : ''}`,
            tone: pubStatus === 'published' || pubStatus === 'revised' ? 'emerald' : 'amber',
            onClick: pendingRequestsCount > 0 ? () => onJumpToTab('operasional') : undefined,
          },
        ]}
      />

      {/* Contextual Alert (Only shown when actionable) */}
      {(stats.invalidConflictsCount > 0 || stats.unscheduledTeachers.length > 0 || pendingRequestsCount > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {stats.invalidConflictsCount > 0 && (
            <div className="rounded-xl bg-rose-50/70 border border-rose-200/80 px-4 py-3 text-xs text-rose-900 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  <strong>{stats.invalidConflictsCount} konflik keras</strong> menghambat publikasi jadwal.
                </span>
              </div>
              <button
                type="button"
                onClick={() => onJumpToTab('validasi')}
                className="font-semibold text-rose-800 hover:underline whitespace-nowrap cursor-pointer"
              >
                Tinjau Konflik
              </button>
            </div>
          )}

          {stats.unscheduledTeachers.length > 0 && (
            <div className="rounded-xl bg-amber-50/70 border border-amber-200/80 px-4 py-3 text-xs text-amber-900 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  <strong>{stats.unscheduledTeachers.length} guru</strong> belum memiliki sesi terjadwal.
                </span>
              </div>
              <button
                type="button"
                onClick={() => onJumpToTab('validasi')}
                className="font-semibold text-amber-900 hover:underline whitespace-nowrap cursor-pointer"
              >
                Asisten Optimasi
              </button>
            </div>
          )}

          {pendingRequestsCount > 0 && (
            <div className="rounded-xl bg-sky-50/70 border border-sky-200/80 px-4 py-3 text-xs text-sky-900 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <Inbox className="w-4 h-4 text-sky-700 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  <strong>{pendingRequestsCount} permintaan perubahan</strong> menunggu persetujuan.
                </span>
              </div>
              <button
                type="button"
                onClick={() => onJumpToTab('operasional')}
                className="font-semibold text-sky-900 hover:underline whitespace-nowrap cursor-pointer"
              >
                Proses Usulan
              </button>
            </div>
          )}
        </div>
      )}

      {/* Publication Lifecycle Card */}
      <SectionCard
        title="Publikasi & Aksi Cepat"
        description="Guru hanya melihat jadwal resmi setelah status Dipublikasikan atau Direvisi."
        actions={
          <>
            <button type="button" onClick={onOpenManualModal} className={BTN_PRIMARY}>
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Tambah Jadwal</span>
            </button>
            <button type="button" onClick={onOpenCopyModal} className={BTN_SECONDARY}>
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Salin Pola</span>
            </button>
            <button type="button" onClick={handleDownloadCsv} className={BTN_SECONDARY}>
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>CSV</span>
            </button>
          </>
        }
        footer={
          <div className="w-full flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-slate-500 mr-1">Tahap:</span>
              {(['draft', 'review', 'valid', 'archived'] as TimetablePublicationStatus[]).map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => void onChangePublicationStatus(st)}
                    className={`px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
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
                placeholder="Catatan rilis publikasi (opsional)..."
                className={`${INPUT_CLS} !h-9 !text-xs !w-full sm:!w-64`}
              />
              <button
                type="button"
                disabled={validation.invalidCount > 0}
                onClick={() => setIsPublishConfirmOpen(true)}
                className={BTN_SUBTLE}
                title={
                  validation.invalidCount > 0
                    ? 'Selesaikan konflik keras sebelum publikasi'
                    : 'Tinjau dan publikasikan jadwal ke seluruh guru'
                }
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {pubStatus === 'published' || pubStatus === 'revised'
                    ? 'Publikasikan Revisi'
                    : 'Publikasikan Jadwal'}
                </span>
              </button>
            </div>
          </div>
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="rounded-lg bg-slate-50/80 border border-slate-200/70 p-3.5 space-y-1">
            <div className="text-slate-500">Versi Aktif</div>
            <div className="text-sm font-semibold text-slate-900">
              v{stats.version} · {TIMETABLE_STATUS_LABELS[pubStatus]}
            </div>
            <div className="text-[11px] text-slate-500">
              {config.publishedAt
                ? `Terbit ${new Date(config.publishedAt).toLocaleDateString('id-ID')}`
                : 'Belum pernah dipublikasikan'}
            </div>
          </div>
          <div className="rounded-lg bg-slate-50/80 border border-slate-200/70 p-3.5 space-y-1">
            <div className="text-slate-500">Kelengkapan Jadwal</div>
            <div className="text-sm font-semibold text-slate-900 tabular-nums">
              {stats.totalTargetJp > 0
                ? `${Math.min(100, Math.round((stats.totalScheduledSessions / stats.totalTargetJp) * 100))}% Terpenuhi`
                : `${stats.totalScheduledSessions} Sesi Tercatat`}
            </div>
            <div className="text-[11px] text-slate-500">
              {stats.incompleteSlots > 0
                ? `${stats.incompleteSlots} JP belum dialokasikan ke matriks`
                : 'Alokasi jam sudah terpenuhi'}
            </div>
          </div>
          <div className="rounded-lg bg-slate-50/80 border border-slate-200/70 p-3.5 space-y-1">
            <div className="text-slate-500">Pemeriksaan Bentrok</div>
            <div className="text-sm font-semibold text-slate-900 tabular-nums">
              {stats.invalidConflictsCount} Invalid · {stats.warningCount} Peringatan
            </div>
            <div className="text-[11px] text-slate-500">
              {stats.invalidConflictsCount === 0
                ? 'Siap dipublikasikan ke guru'
                : 'Harus 0 Invalid sebelum publikasi'}
            </div>
          </div>
        </div>
      </SectionCard>

      {/* Filtered School Schedule Explorer (Daily / Room / Subject) */}
      <SectionCard
        title="Ringkasan Jadwal Sekolah"
        description="Tinjau distribusi sesi berdasarkan hari, penggunaan ruangan, atau mata pelajaran."
        noPadding
      >
        <div className="px-4 sm:px-5 py-3 border-b border-slate-100 flex flex-col xl:flex-row xl:items-center justify-between gap-3 bg-slate-50/40">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 border border-slate-200/80 rounded-lg self-start">
            {(
              [
                { id: 'daily', label: 'Harian' },
                { id: 'room', label: 'Per Ruangan' },
                { id: 'subject', label: 'Per Mapel' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setViewMode(m.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  viewMode === m.id
                    ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <select
              aria-label="Filter Rombel"
              value={filterRombel}
              onChange={(e) => setFilterRombel(e.target.value)}
              className={`${SELECT_CLS} !h-9 !text-xs`}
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
              className={`${SELECT_CLS} !h-9 !text-xs`}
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
              className={`${SELECT_CLS} !h-9 !text-xs`}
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
              className={`${SELECT_CLS} !h-9 !text-xs`}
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

        <div className="p-4 sm:p-5">
          {viewMode === 'daily' && (
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {config.activeDays.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setFilterDay(d)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                      filterDay === d
                        ? 'bg-sky-800 border-sky-800 text-white'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {getTimetableDayLabel(d)}
                  </button>
                ))}
              </div>

              <div className="overflow-x-auto border border-slate-200/80 rounded-xl">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200/80 text-slate-600">
                    <tr>
                      <th className="px-3.5 py-2.5 text-left font-medium w-20">Jam</th>
                      <th className="px-3.5 py-2.5 text-left font-medium w-28">Waktu</th>
                      <th className="px-3.5 py-2.5 text-left font-medium w-24">Rombel</th>
                      <th className="px-3.5 py-2.5 text-left font-medium">Mata Pelajaran</th>
                      <th className="px-3.5 py-2.5 text-left font-medium">Guru</th>
                      <th className="px-3.5 py-2.5 text-left font-medium">Ruangan</th>
                      <th className="px-3.5 py-2.5 text-right font-medium w-28">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {dailyRows.map((row) => (
                      <tr key={row.cellKey} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-3.5 py-2.5 font-mono text-slate-600 tabular-nums">
                          Jam {row.periodNo}
                        </td>
                        <td className="px-3.5 py-2.5 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                          {row.timeRange}
                        </td>
                        <td className="px-3.5 py-2.5 font-semibold text-sky-900">
                          {row.rombel}
                        </td>
                        <td className="px-3.5 py-2.5 font-medium text-slate-900">
                          {row.subjectName}
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-700">{row.teacherName}</td>
                        <td className="px-3.5 py-2.5 text-slate-500">{row.roomName}</td>
                        <td className="px-3.5 py-2.5 text-right">
                          <StatusBadge
                            tone={row.hasError ? 'rose' : row.hasWarning ? 'amber' : 'emerald'}
                          >
                            {row.hasError ? 'Konflik' : row.hasWarning ? 'Peringatan' : 'Valid'}
                          </StatusBadge>
                        </td>
                      </tr>
                    ))}
                    {dailyRows.length === 0 && (
                      <tr>
                        <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                          Belum ada sesi pelajaran yang cocok pada hari {getTimetableDayLabel(filterDay)}.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {viewMode === 'room' && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {stats.roomUsage.map((ru) => {
                const roomSessions = filteredCells.filter((c) => c.roomId === ru.room.id);
                return (
                  <div
                    key={ru.room.id}
                    className="border border-slate-200/80 rounded-xl p-4 bg-white space-y-2.5 flex flex-col"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 truncate">
                          {ru.room.name}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
                          {ru.room.code} · Kap. {ru.room.capacity || 32} ·{' '}
                          {ru.room.allowConcurrentUse ? 'Bersama' : 'Eksklusif'}
                        </div>
                      </div>
                      <StatusBadge tone={ru.usedSlots > 0 ? 'sky' : 'neutral'}>
                        {ru.usedSlots} JP
                      </StatusBadge>
                    </div>
                    <div className="pt-2 border-t border-slate-100 space-y-1 flex-1">
                      {roomSessions.length > 0 ? (
                        roomSessions.slice(0, 6).map((s) => (
                          <div
                            key={s.cellKey}
                            className="text-[11px] flex items-center justify-between gap-2 text-slate-600"
                          >
                            <span className="truncate">
                              <strong className="text-slate-800">
                                {getTimetableDayLabel(s.day).slice(0, 3)}
                              </strong>{' '}
                              J{s.periodNo} · {s.rombel} · {s.subjectName}
                            </span>
                            <span className="font-mono text-[10px] text-slate-400 shrink-0 tabular-nums">
                              {s.timeRange}
                            </span>
                          </div>
                        ))
                      ) : (
                        <p className="text-[11px] text-slate-400">Belum ada sesi terjadwal.</p>
                      )}
                      {roomSessions.length > 6 && (
                        <div className="text-[10px] text-slate-400 pt-0.5">
                          +{roomSessions.length - 6} sesi lainnya
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {viewMode === 'subject' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {subjects
                .filter((s) => filterSubjectId === 'ALL' || s.id === filterSubjectId)
                .map((sub) => {
                  const subSessions = filteredCells.filter((c) => c.subjectId === sub.id);
                  return (
                    <div
                      key={sub.id}
                      className="border border-slate-200/80 rounded-xl p-4 bg-white space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs font-semibold text-slate-900">{sub.name}</div>
                        <StatusBadge tone={subSessions.length > 0 ? 'sky' : 'neutral'}>
                          {subSessions.length} JP
                        </StatusBadge>
                      </div>
                      {subSessions.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {subSessions.slice(0, 12).map((s) => (
                            <span
                              key={s.cellKey}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-[11px] text-slate-700"
                            >
                              <strong className="text-slate-900">{s.rombel}</strong>{' '}
                              {getTimetableDayLabel(s.day).slice(0, 3)} J{s.periodNo}
                            </span>
                          ))}
                          {subSessions.length > 12 && (
                            <span className="text-[11px] text-slate-400 self-center">
                              +{subSessions.length - 12} lagi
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
      </SectionCard>

      {/* Publish Confirmation Dialog */}
      <ConfirmModal
        isOpen={isPublishConfirmOpen}
        isProcessing={isPublishing}
        onCancel={() => setIsPublishConfirmOpen(false)}
        onConfirm={() => void handleConfirmPublish()}
        confirmLabel={
          pubStatus === 'published' || pubStatus === 'revised'
            ? 'Publikasikan Revisi'
            : 'Publikasikan Jadwal'
        }
        title="Publikasikan Jadwal Resmi Sekolah?"
        description={`Jadwal v${(config.version || 0) + 1} (${stats.totalScheduledSessions} sesi, ${stats.incompleteSlots} JP belum terisi, 0 konflik keras) akan diterbitkan ke seluruh guru, disinkronkan ke Absensi Mapel, dan mengirim notifikasi.${pubNotes.trim() ? ` Catatan: "${pubNotes.trim()}"` : ''}`}
        variant="primary"
      />
    </AnimatedSection>
  );
};

// ============================================================
// 4. VALIDATION ENGINE (SIDE-BY-SIDE CONFLICT COMPARISON) & OPTIMIZER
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
  const [severityFilter, setSeverityFilter] = useState<'all' | 'invalid' | 'warning'>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [hasAnalyzed, setHasAnalyzed] = useState(false);

  const visibleIssues = useMemo(() => {
    if (severityFilter === 'all') return validation.issues;
    return validation.issues.filter((i) => i.severity === severityFilter);
  }, [validation.issues, severityFilter]);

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
    <AnimatedSection className="space-y-5">
      <StatStrip
        columns={3}
        items={[
          {
            label: 'Konflik Keras (Invalid)',
            value: validation.invalidCount,
            hint: 'Harus diselesaikan sebelum publikasi',
            tone: validation.invalidCount > 0 ? 'rose' : 'emerald',
            active: severityFilter === 'invalid',
            onClick: () =>
              setSeverityFilter((p) => (p === 'invalid' ? 'all' : 'invalid')),
          },
          {
            label: 'Peringatan (Warning)',
            value: validation.warningCount,
            hint: 'Penugasan, preferensi, atau alokasi JP',
            tone: validation.warningCount > 0 ? 'amber' : 'emerald',
            active: severityFilter === 'warning',
            onClick: () =>
              setSeverityFilter((p) => (p === 'warning' ? 'all' : 'warning')),
          },
          {
            label: 'Total Temuan',
            value: validation.issues.length,
            hint:
              validation.issues.length === 0
                ? 'Seluruh jadwal lulus validasi'
                : 'Klik kartu di kiri untuk menyaring',
            tone: 'sky',
            active: severityFilter === 'all',
            onClick: () => setSeverityFilter('all'),
          },
        ]}
      />

      {/* Conflict Comparison Cards */}
      <SectionCard
        title="Daftar Validasi & Perbandingan Bentrok"
        description="Memeriksa tumpukan interval waktu guru, rombel, ruangan, penugasan aktif, dan ketersediaan."
        actions={
          <button type="button" onClick={onJumpToMatrix} className={BTN_SECONDARY}>
            Buka Matriks Jadwal
          </button>
        }
      >
        {visibleIssues.length === 0 ? (
          <EmptyState
            title={
              validation.issues.length === 0
                ? 'Tidak Ada Konflik Jadwal'
                : 'Tidak Ada Temuan untuk Filter Ini'
            }
            description={
              validation.issues.length === 0
                ? 'Seluruh jadwal pada periode ini valid dan siap dipublikasikan.'
                : 'Pilih filter lain untuk meninjau sisa catatan validasi.'
            }
          />
        ) : (
          <div className="space-y-3">
            {visibleIssues.map((issue) => {
              const isPair = issue.records.length === 2;
              return (
                <div
                  key={issue.id}
                  className={`rounded-xl border p-4 space-y-3 text-xs ${
                    issue.severity === 'invalid'
                      ? 'bg-rose-50/40 border-rose-200/80'
                      : 'bg-amber-50/30 border-amber-200/80'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge tone={issue.severity === 'invalid' ? 'rose' : 'amber'}>
                          {ISSUE_CODE_LABELS[issue.code]}
                        </StatusBadge>
                        <span className="font-semibold text-slate-900">{issue.title}</span>
                      </div>
                      <p className="text-slate-600 leading-relaxed">{issue.detail}</p>
                    </div>
                    <button
                      type="button"
                      onClick={onJumpToMatrix}
                      className={BTN_SECONDARY}
                    >
                      Perbaiki
                    </button>
                  </div>

                  {/* Side-by-Side Comparison when 2 records conflict */}
                  {isPair ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                      {issue.records.map((rec, idx) => (
                        <div
                          key={rec.cellKey}
                          className="rounded-lg bg-white border border-slate-200/80 p-3 space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                              Jadwal {idx === 0 ? 'A' : 'B'}
                            </span>
                            <span className="font-mono text-[11px] font-semibold text-rose-700 bg-rose-50 px-2 py-0.5 rounded">
                              {rec.timeRange}
                            </span>
                          </div>
                          <div className="text-xs font-semibold text-slate-900">
                            {rec.subjectName} · Kelas {rec.rombel}
                          </div>
                          <div className="text-[11px] text-slate-600">
                            {rec.teacherName}
                            {rec.roomName ? ` · ${rec.roomName}` : ''} ·{' '}
                            {getTimetableDayLabel(rec.day)} Jam {rec.periodNo}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    issue.records.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {issue.records.map((rec) => (
                          <span
                            key={rec.cellKey}
                            className="px-2.5 py-1 rounded-lg bg-white border border-slate-200/80 text-[11px] text-slate-700"
                          >
                            {getTimetableDayLabel(rec.day)} J{rec.periodNo} ({rec.timeRange}) ·{' '}
                            <strong>{rec.rombel}</strong> · {rec.subjectName} · {rec.teacherName}
                          </span>
                        ))}
                      </div>
                    )
                  )}
                </div>
              );
            })}
          </div>
        )}
      </SectionCard>

      {/* Schedule Optimization Assistant */}
      <SectionCard
        title="Asisten Optimasi Distribusi Jadwal"
        description="Rekomendasikan penempatan JP yang belum terjadwal secara bebas bentrok dan seimbang."
        actions={
          <button type="button" onClick={handleRunOptimizer} className={BTN_PRIMARY}>
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Buat Rekomendasi</span>
          </button>
        }
      >
        {!report ? (
          <EmptyState
            title="Siap Menganalisis Alokasi Jam"
            description="Klik Buat Rekomendasi untuk menyusun usulan penempatan otomatis berdasarkan pembagian jam dan ketersediaan guru."
          />
        ) : (
          <div className="space-y-4">
            <StatStrip
              columns={4}
              delay={0}
              items={[
                { label: 'Skor Saat Ini', value: `${report.currentScore}/100` },
                {
                  label: 'Proyeksi Skor',
                  value: `${report.projectedScore}/100`,
                  tone: 'sky',
                },
                {
                  label: 'JP Belum Terjadwal',
                  value: `${report.unscheduledBefore} → ${report.unscheduledAfter}`,
                },
                {
                  label: 'Slot Rekomendasi',
                  value: report.recommendations.length,
                  tone: 'emerald',
                },
              ]}
            />

            {report.recommendations.length === 0 ? (
              <EmptyState
                title="Tidak Ada Slot Baru untuk Dioptimalkan"
                description="Seluruh alokasi pembagian jam guru sudah terjadwal, atau belum ada data pada tab Pembagian Jam."
              />
            ) : (
              <>
                <div className="border border-slate-200/80 rounded-xl max-h-72 overflow-y-auto divide-y divide-slate-100 text-xs">
                  {report.recommendations.map((rec) => {
                    const checked = selectedIds.has(rec.id);
                    return (
                      <label
                        key={rec.id}
                        className="px-4 py-3 flex items-start justify-between gap-3 hover:bg-slate-50 cursor-pointer"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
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
                          <div className="min-w-0">
                            <div className="font-medium text-slate-900">
                              {getTimetableDayLabel(rec.day)} Jam {rec.periodNo} ({rec.timeRange}) ·{' '}
                              <strong>Kelas {rec.rombel}</strong> · {rec.subjectName}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {rec.teacherName}
                              {rec.roomName ? ` · ${rec.roomName}` : ''} — {rec.reason}
                            </div>
                          </div>
                        </div>
                        <StatusBadge tone="sky">Skor {rec.score}</StatusBadge>
                      </label>
                    );
                  })}
                </div>
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-xs text-slate-500">
                    {selectedIds.size} dari {report.recommendations.length} rekomendasi dipilih.
                  </span>
                  <button
                    type="button"
                    onClick={handleApplySelected}
                    disabled={selectedIds.size === 0}
                    className={BTN_PRIMARY}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Terapkan ke Draf</span>
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </SectionCard>
    </AnimatedSection>
  );
};

// ============================================================
// 5. OPERATIONS SUITE (REQUESTS, SUBSTITUTIONS, ROOMS, AVAILABILITY)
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
  const [subTab, setSubTab] = useState<'requests' | 'substitutions' | 'rooms' | 'availability'>(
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
  const [substituteTeacherUid, setSubstituteTeacherUid] = useState(
    teachers[1]?.uid || teachers[0]?.uid || '',
  );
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
      notifySuccess('Guru pengganti tercatat & notifikasi dikirim.');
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
        message: `Sesi ${subjectName} Kelas ${subRombel} pada ${subDate} Jam ke-${subPeriod} dibatalkan/ditunda. Alasan: ${cancel.reason}`,
        relatedCellKey: cellKey,
      });
      notifySuccess('Pembatalan sesi tercatat & notifikasi dikirim.');
    }
    setSubReason('');
  };

  return (
    <AnimatedSection className="space-y-4">
      <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 border border-slate-200/80 rounded-xl">
        {(
          [
            {
              id: 'requests',
              label: 'Usulan & Riwayat',
              icon: Inbox,
              badge: pendingCount > 0 ? pendingCount : undefined,
            },
            { id: 'substitutions', label: 'Guru Pengganti', icon: UserPlus },
            { id: 'rooms', label: 'Ruangan', icon: Building2 },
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
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                active
                  ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{item.label}</span>
              {'badge' in item && item.badge !== undefined && (
                <span className="px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[10px] font-semibold">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* SUBTAB 1: CHANGE REQUESTS (Before -> After) & CHANGELOG */}
      {subTab === 'requests' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          <SectionCard
            title="Permintaan Perubahan Jadwal"
            description="Usulan pindah hari, tukar sesi, atau ganti ruangan dari guru."
            actions={
              <StatusBadge tone={pendingCount > 0 ? 'amber' : 'neutral'}>
                {pendingCount} Menunggu
              </StatusBadge>
            }
          >
            {changeRequests.length === 0 ? (
              <EmptyState
                title="Belum Ada Permintaan"
                description="Permintaan penyesuaian jadwal yang diajukan guru akan tampil di sini."
              />
            ) : (
              <div className="space-y-3 max-h-[480px] overflow-y-auto pr-1">
                {changeRequests.map((req) => {
                  const subName = subjectMap.get(req.subjectId)?.name || req.subjectId;
                  return (
                    <div
                      key={req.id}
                      className="border border-slate-200/80 rounded-xl p-3.5 text-xs space-y-2.5 bg-white"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-semibold text-slate-900">
                          {req.requesterName} · {subName} (Kelas {req.sourceRombel})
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

                      {/* Before -> After comparison strip */}
                      <div className="flex flex-wrap items-center gap-2 text-[11px] bg-slate-50 border border-slate-200/70 rounded-lg px-3 py-2">
                        <span className="text-slate-600">
                          Semula:{' '}
                          <strong className="text-slate-900">
                            {getTimetableDayLabel(req.sourceDay)} J{req.sourcePeriodNo}
                          </strong>
                        </span>
                        {(req.proposedDay || req.proposedRoomName) && (
                          <>
                            <ArrowRight className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                            <span className="text-sky-900">
                              Usulan:{' '}
                              <strong>
                                {req.proposedDay
                                  ? `${getTimetableDayLabel(req.proposedDay)} J${req.proposedPeriodNo || req.sourcePeriodNo}`
                                  : `Ruang ${req.proposedRoomName}`}
                              </strong>
                            </span>
                          </>
                        )}
                      </div>

                      <p className="text-slate-700 leading-relaxed">
                        <span className="text-slate-500">Alasan:</span> {req.reason}
                      </p>

                      {req.status === 'pending' ? (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <input
                            type="text"
                            value={reviewNotes[req.id] || ''}
                            onChange={(e) =>
                              setReviewNotes((prev) => ({ ...prev, [req.id]: e.target.value }))
                            }
                            placeholder="Catatan keputusan..."
                            className={`${INPUT_CLS} !h-9 !text-xs flex-1 min-w-[160px]`}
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
                          <p className="text-[11px] text-slate-500 bg-slate-50 px-2.5 py-1.5 rounded-lg">
                            Keputusan ({req.reviewedByName || 'Admin'}): {req.reviewNote}
                          </p>
                        )
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </SectionCard>

          <SectionCard
            title="Riwayat Publikasi & Perubahan"
            description="Jejak audit versi publikasi dan modifikasi jadwal periode aktif."
            actions={<History className="w-4 h-4 text-slate-400" aria-hidden="true" />}
          >
            <div className="space-y-2.5 max-h-[480px] overflow-y-auto pr-1">
              {(config.publications || []).map((pub) => (
                <div
                  key={`pub_${pub.version}_${pub.publishedAt}`}
                  className="p-3 rounded-xl bg-sky-50/50 border border-sky-200/70 text-xs space-y-0.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sky-900">
                      Versi v{pub.version} · {TIMETABLE_STATUS_LABELS[pub.status]}
                    </span>
                    <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                      {new Date(pub.publishedAt).toLocaleString('id-ID')}
                    </span>
                  </div>
                  <p className="text-slate-700">
                    {pub.publishedByName}
                    {pub.notes ? ` — ${pub.notes}` : ''}
                  </p>
                </div>
              ))}
              {(config.changeLogs || []).map((log) => (
                <div
                  key={log.id}
                  className="p-3 rounded-xl bg-slate-50/80 border border-slate-200/70 text-xs space-y-0.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-800">{log.actorName}</span>
                    <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                      {new Date(log.timestamp).toLocaleString('id-ID')}
                    </span>
                  </div>
                  <p className="text-slate-600">{log.summary}</p>
                </div>
              ))}
              {(config.publications || []).length === 0 && (config.changeLogs || []).length === 0 && (
                <EmptyState
                  title="Belum Ada Riwayat"
                  description="Perubahan dan publikasi jadwal akan tercatat otomatis di sini."
                />
              )}
            </div>
          </SectionCard>
        </div>
      )}

      {/* SUBTAB 2: SUBSTITUTIONS & CANCELLATIONS */}
      {subTab === 'substitutions' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <SectionCard
            title={
              opMode === 'substitution'
                ? 'Tetapkan Guru Pengganti'
                : 'Catat Pembatalan Sesi'
            }
            description={
              opMode === 'substitution'
                ? 'Penggantian sementara pada tanggal tertentu tanpa mengubah penugasan utama.'
                : 'Menandai sesi batal/tunda tanpa menghapus jadwal asli dari riwayat.'
            }
          >
            <div className="space-y-4">
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 border border-slate-200/80 rounded-lg">
                <button
                  type="button"
                  onClick={() => setOpMode('substitution')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    opMode === 'substitution'
                      ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                      : 'text-slate-600'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Guru Pengganti</span>
                </button>
                <button
                  type="button"
                  onClick={() => setOpMode('cancellation')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    opMode === 'cancellation'
                      ? 'bg-white text-rose-700 shadow-xs border border-rose-200/80'
                      : 'text-slate-600'
                  }`}
                >
                  <UserMinus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Pembatalan Sesi</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <FormField label="Tanggal Pelaksanaan" required>
                  <input
                    type="date"
                    value={subDate}
                    onChange={(e) => setSubDate(e.target.value)}
                    className={INPUT_CLS}
                  />
                </FormField>
                <FormField label="Hari Jadwal" required>
                  <select
                    value={subDay}
                    onChange={(e) => setSubDay(Number(e.target.value) as TimetableDay)}
                    className={SELECT_CLS}
                  >
                    {config.activeDays.map((d) => (
                      <option key={d} value={d}>
                        {getTimetableDayLabel(d)}
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField label="Jam Pelajaran" required>
                  <select
                    value={subPeriod}
                    onChange={(e) => setSubPeriod(Number(e.target.value))}
                    className={SELECT_CLS}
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
                <FormField label="Rombongan Belajar" required>
                  <select
                    value={subRombel}
                    onChange={(e) => setSubRombel(e.target.value as RombelId)}
                    className={SELECT_CLS}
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
                <FormField label="Guru Pengganti Sementara" required>
                  <select
                    value={substituteTeacherUid}
                    onChange={(e) => setSubstituteTeacherUid(e.target.value)}
                    className={SELECT_CLS}
                  >
                    {teachers.map((t) => (
                      <option key={t.uid} value={t.uid}>
                        [{t.code}] {t.name}
                      </option>
                    ))}
                  </select>
                </FormField>
              )}

              <FormField label="Alasan" required>
                <input
                  type="text"
                  value={subReason}
                  onChange={(e) => setSubReason(e.target.value)}
                  placeholder="Mis. Dinas luar, izin sakit, atau kegiatan sekolah..."
                  className={INPUT_CLS}
                />
              </FormField>

              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => void handleRecordSubstitutionOrCancel()}
                  className={opMode === 'substitution' ? BTN_PRIMARY : BTN_DANGER}
                >
                  <span>
                    {opMode === 'substitution'
                      ? 'Simpan & Kirim Notifikasi'
                      : 'Catat Pembatalan'}
                  </span>
                </button>
              </div>
            </div>
          </SectionCard>

          <SectionCard
            title="Catatan Penggantian & Pembatalan"
            description="Daftar aktif guru pengganti sementara dan sesi yang dibatalkan."
          >
            <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1 text-xs">
              {(config.substitutions || []).map((s) => (
                <div
                  key={s.id}
                  className="p-3.5 rounded-xl bg-amber-50/40 border border-amber-200/80 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">
                      {s.date} · {getTimetableDayLabel(s.day)} J{s.periodNo} · {s.rombel}
                    </span>
                    <StatusBadge tone="amber">Pengganti</StatusBadge>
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
                  className="p-3.5 rounded-xl bg-rose-50/40 border border-rose-200/80 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">
                      {c.date} · {getTimetableDayLabel(c.day)} J{c.periodNo} · {c.rombel}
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
                  <EmptyState
                    title="Belum Ada Catatan"
                    description="Belum ada guru pengganti maupun pembatalan sesi pada periode ini."
                  />
                )}
            </div>
          </SectionCard>
        </div>
      )}

      {/* SUBTAB 3: ROOM MANAGEMENT */}
      {subTab === 'rooms' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4">
            <SectionCard title="Tambah Ruangan" description="Daftarkan ruang kelas, lab, atau lapangan.">
              <div className="space-y-3.5">
                <FormField label="Kode Ruangan" required>
                  <input
                    type="text"
                    value={newRoomCode}
                    onChange={(e) => setNewRoomCode(e.target.value)}
                    placeholder="Contoh: LAB-IPA"
                    className={INPUT_CLS}
                  />
                </FormField>
                <FormField label="Nama Ruangan" required>
                  <input
                    type="text"
                    value={newRoomName}
                    onChange={(e) => setNewRoomName(e.target.value)}
                    placeholder="Contoh: Laboratorium IPA"
                    className={INPUT_CLS}
                  />
                </FormField>
                <div className="grid grid-cols-2 gap-3">
                  <FormField label="Jenis">
                    <select
                      value={newRoomType}
                      onChange={(e) => setNewRoomType(e.target.value as TimetableRoomType)}
                      className={SELECT_CLS}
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
                <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={newRoomConcurrent}
                    onChange={(e) => setNewRoomConcurrent(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-sky-800"
                  />
                  <span>Izinkan dipakai bersamaan oleh beberapa rombel</span>
                </label>
                <button type="button" onClick={handleAddRoom} className={`${BTN_PRIMARY} w-full`}>
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Tambah Ruangan</span>
                </button>
              </div>
            </SectionCard>
          </div>

          <div className="lg:col-span-8">
            <SectionCard
              title={`Daftar Ruangan (${rooms.length})`}
              description="Ruangan eksklusif otomatis dicek bentroknya oleh Schedule Validation Engine."
              noPadding
            >
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200/80 text-slate-600">
                    <tr>
                      <th className="px-4 py-2.5 text-left font-medium">Kode</th>
                      <th className="px-4 py-2.5 text-left font-medium">Nama Ruangan</th>
                      <th className="px-4 py-2.5 text-left font-medium">Rombel Default</th>
                      <th className="px-4 py-2.5 text-right font-medium">Kapasitas</th>
                      <th className="px-4 py-2.5 text-left font-medium">Mode Pakai</th>
                      <th className="px-4 py-2.5 text-right font-medium w-16">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rooms.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 font-mono font-semibold text-sky-900">
                          {r.code}
                        </td>
                        <td className="px-4 py-2.5 font-medium text-slate-900">{r.name}</td>
                        <td className="px-4 py-2.5 text-slate-600">{r.defaultRombel || '—'}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-slate-700">
                          {r.capacity || 32}
                        </td>
                        <td className="px-4 py-2.5">
                          <StatusBadge tone={r.allowConcurrentUse ? 'emerald' : 'neutral'}>
                            {r.allowConcurrentUse ? 'Bersama' : 'Eksklusif'}
                          </StatusBadge>
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteRoom(r.id)}
                            aria-label={`Hapus ${r.name}`}
                            className={`${BTN_ICON} hover:text-rose-600 hover:bg-rose-50`}
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </SectionCard>
          </div>
        </div>
      )}

      {/* SUBTAB 4: TEACHER AVAILABILITY */}
      {subTab === 'availability' && (
        <SectionCard
          title="Ketersediaan & Preferensi Guru"
          description="Hard constraint (hari/slot terblokir) memblokir penempatan; soft constraint memandu Asisten Optimasi."
          actions={
            <select
              aria-label="Pilih Guru untuk Pengaturan Ketersediaan"
              value={availTeacherUid}
              onChange={(e) => setAvailTeacherUid(e.target.value)}
              className={`${SELECT_CLS} !w-auto min-w-[230px]`}
            >
              {teachers.map((t) => (
                <option key={t.uid} value={t.uid}>
                  [{t.code}] {t.name}
                </option>
              ))}
            </select>
          }
        >
          <div className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-2">
                <span className="block text-xs font-medium text-slate-700">
                  Hari Tersedia (Hard Constraint)
                </span>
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
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                          allowed
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : 'bg-rose-50 border-rose-200 text-rose-700 line-through'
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
                  className={SELECT_CLS}
                >
                  <option value="any">Fleksibel (Semua Waktu)</option>
                  <option value="morning">Pagi (&lt; 10:00)</option>
                  <option value="midday">Siang (10:00–13:00)</option>
                  <option value="afternoon">Sore (&gt;= 13:00)</option>
                </select>
              </FormField>

              <FormField label="Batas Maks. JP Harian (Soft)">
                <input
                  type="number"
                  min={1}
                  max={14}
                  value={currentAvail.maxDailyJp ?? 8}
                  onChange={(e) =>
                    updateTeacherAvailability({
                      maxDailyJp: Math.max(1, Number(e.target.value) || 8),
                    })
                  }
                  className={INPUT_CLS}
                />
              </FormField>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
                <UserCheck className="w-3.5 h-3.5 text-sky-800" aria-hidden="true" />
                <span>Klik sel untuk menandai slot Tidak Tersedia (Blokir)</span>
              </div>
              <div className="overflow-x-auto border border-slate-200/80 rounded-xl">
                <table className="w-full text-[11px]">
                  <thead className="bg-slate-50 border-b border-slate-200/80 text-slate-600">
                    <tr>
                      <th className="px-3 py-2 text-left font-medium w-28">Jam</th>
                      {config.activeDays.map((d) => (
                        <th key={d} className="px-2 py-2 text-center font-medium">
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
                          <td className="px-3 py-1.5 font-mono text-slate-600 whitespace-nowrap tabular-nums">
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
                                  className={`w-full py-1.5 rounded-md text-[10px] font-medium transition-colors cursor-pointer ${
                                    dayOff
                                      ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                      : blocked
                                        ? 'bg-rose-100 text-rose-800 border border-rose-200'
                                        : 'bg-emerald-50/60 text-emerald-800 hover:bg-rose-50/80'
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
        </SectionCard>
      )}
    </AnimatedSection>
  );
};
