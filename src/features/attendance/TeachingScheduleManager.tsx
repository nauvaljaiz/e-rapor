import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  PauseCircle,
  Pencil,
  Plus,
  Search,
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

interface TeachingScheduleManagerProps {
  rombels: RombelId[];
  subjects: SubjectInfo[];
  schoolMembers: SchoolMemberRecord[];
  adminUsers?: AdminUserRecord[];
  schedules: Record<string, TeachingSchedule>;
  defaultRombel: RombelId;
  defaultSemester: Semester;
  academicYear: string;
  onSaveSchedule: (
    schedule: Omit<TeachingSchedule, 'id'> & { id?: string },
  ) => Promise<void>;
  onDeleteSchedule: (scheduleId: string) => Promise<void>;
}

const WEEKDAYS: IsoWeekday[] = [1, 2, 3, 4, 5, 6, 7];

interface ScheduleFormState {
  id?: string;
  rombel: RombelId;
  subjectId: string;
  teacherUid: string;
  dayOfWeek: IsoWeekday;
  startTime: string;
  endTime: string;
  semester: Semester;
  academicYear: string;
  effectiveFrom: string;
  effectiveTo: string;
  isActive: boolean;
  notes: string;
}

export const TeachingScheduleManager: React.FC<TeachingScheduleManagerProps> = ({
  rombels,
  subjects,
  schoolMembers,
  adminUsers = [],
  schedules,
  defaultRombel,
  defaultSemester,
  academicYear,
  onSaveSchedule,
  onDeleteSchedule,
}) => {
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

  const sortedRombels = useMemo(
    () => Array.from(new Set(rombels)).sort(compareRombelIds),
    [rombels],
  );

  const createEmptyForm = (rombelOverride?: RombelId): ScheduleFormState => ({
    rombel: rombelOverride || defaultRombel || sortedRombels[0] || '',
    subjectId: subjects[0]?.id || '',
    teacherUid: teacherOptions[0]?.uid || '',
    dayOfWeek: 1,
    startTime: '07:30',
    endTime: '08:40',
    semester: defaultSemester,
    academicYear: academicYear || '2025/2026',
    effectiveFrom: '',
    effectiveTo: '',
    isActive: true,
    notes: '',
  });

  const [form, setForm] = useState<ScheduleFormState>(() => createEmptyForm());
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [filterRombel, setFilterRombel] = useState<RombelId | 'ALL'>(defaultRombel || 'ALL');
  const [filterTeacher, setFilterTeacher] = useState<string | 'ALL'>('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<TeachingSchedule | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const scheduleList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return Object.values(schedules)
      .filter((sch) => {
        if (filterRombel !== 'ALL' && sch.rombel !== filterRombel) return false;
        if (filterTeacher !== 'ALL' && sch.teacherUid !== filterTeacher) return false;
        if (filterStatus === 'ACTIVE' && !sch.isActive) return false;
        if (filterStatus === 'INACTIVE' && sch.isActive) return false;
        if (!q) return true;
        const sub = subjectMap.get(sch.subjectId);
        const haystack = [
          sch.rombel,
          sub?.name || sch.subjectId,
          sub?.code || '',
          sch.teacherName,
          getIsoWeekdayLabel(sch.dayOfWeek),
          sch.startTime,
          sch.notes || '',
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort(
        (a, b) =>
          a.dayOfWeek - b.dayOfWeek ||
          a.startTime.localeCompare(b.startTime) ||
          compareRombelIds(a.rombel, b.rombel),
      );
  }, [schedules, filterRombel, filterTeacher, filterStatus, searchQuery, subjectMap]);

  const subjectNameById = useMemo(
    () => new Map(subjects.map((s) => [s.id, s.shortName || s.name])),
    [subjects],
  );

  const scheduleConflict = useMemo(() => {
    if (!isFormOpen || !form.isActive) return null;
    if (!isValidScheduleTime(form.startTime) || !isValidScheduleTime(form.endTime)) return null;
    return findScheduleTimeConflict(
      schedules,
      {
        id: form.id,
        rombel: form.rombel,
        subjectId: form.subjectId,
        teacherUid: form.teacherUid,
        dayOfWeek: form.dayOfWeek,
        startTime: form.startTime,
        endTime: form.endTime,
        semester: form.semester,
        academicYear: form.academicYear,
        isActive: form.isActive,
      },
      { subjectNameById },
    );
  }, [isFormOpen, form, schedules, subjectNameById]);

  const activeResolvedTeacher = useMemo(() => {
    if (!isFormOpen) return null;
    const sub = subjectMap.get(form.subjectId);
    if (!sub) return null;
    return resolveDefaultScheduleTeacher({
      subject: sub,
      rombel: form.rombel,
      teacherOptions,
    });
  }, [isFormOpen, form.subjectId, form.rombel, subjectMap, teacherOptions]);

  const handleOpenCreate = () => {
    const base = createEmptyForm(filterRombel !== 'ALL' ? filterRombel : defaultRombel);
    const sub = subjectMap.get(base.subjectId);
    const resolvedTeacher = resolveDefaultScheduleTeacher({
      subject: sub,
      rombel: base.rombel,
      teacherOptions,
    });
    const teacherUid = resolvedTeacher.teacherUid || base.teacherUid;
    const suggested = suggestNextAvailableTimeSlot(schedules, {
      rombel: base.rombel,
      subjectId: base.subjectId,
      teacherUid,
      dayOfWeek: base.dayOfWeek,
      semester: base.semester,
      academicYear: base.academicYear,
    });
    setForm({
      ...base,
      teacherUid,
      startTime: suggested.startTime,
      endTime: suggested.endTime,
    });
    setFormError(null);
    setStatusMessage(null);
    setIsFormOpen(true);
  };

  const handleOpenEdit = (sch: TeachingSchedule) => {
    setForm({
      id: sch.id,
      rombel: sch.rombel,
      subjectId: sch.subjectId,
      teacherUid: sch.teacherUid,
      dayOfWeek: sch.dayOfWeek,
      startTime: sch.startTime,
      endTime: sch.endTime,
      semester: sch.semester,
      academicYear: sch.academicYear,
      effectiveFrom: sch.effectiveFrom || '',
      effectiveTo: sch.effectiveTo || '',
      isActive: sch.isActive,
      notes: sch.notes || '',
    });
    setFormError(null);
    setStatusMessage(null);
    setIsFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setStatusMessage(null);

    if (!form.rombel) {
      setFormError('Pilih kelas (rombel) terlebih dahulu.');
      return;
    }
    if (!form.subjectId) {
      setFormError('Pilih mata pelajaran terlebih dahulu.');
      return;
    }
    if (!form.teacherUid) {
      setFormError('Pilih akun guru pengajar terlebih dahulu.');
      return;
    }
    if (!isValidScheduleTime(form.startTime) || !isValidScheduleTime(form.endTime)) {
      setFormError('Format jam mengajar harus HH:mm (contoh 07:30).');
      return;
    }
    if (form.endTime <= form.startTime) {
      setFormError('Jam selesai harus lebih besar dari jam mulai.');
      return;
    }
    if (form.effectiveFrom && form.effectiveTo && form.effectiveTo < form.effectiveFrom) {
      setFormError('Tanggal berakhir jadwal tidak boleh lebih awal dari tanggal mulai berlaku.');
      return;
    }

    const activeConflict = findScheduleTimeConflict(
      schedules,
      {
        id: form.id,
        rombel: form.rombel,
        subjectId: form.subjectId,
        teacherUid: form.teacherUid,
        dayOfWeek: form.dayOfWeek,
        startTime: form.startTime,
        endTime: form.endTime,
        semester: form.semester,
        academicYear: form.academicYear,
        isActive: form.isActive,
      },
      { subjectNameById },
    );
    if (activeConflict?.blocking) {
      setFormError(activeConflict.message);
      return;
    }

    const resolvedDefault = resolveDefaultScheduleTeacher({
      subject: subjectMap.get(form.subjectId),
      rombel: form.rombel,
      teacherOptions,
    });
    const teacher = teacherOptions.find((t) => t.uid === form.teacherUid);
    const teacherName =
      resolvedDefault.teacherUid === form.teacherUid &&
      resolvedDefault.source !== 'fallback' &&
      resolvedDefault.teacherName
        ? resolvedDefault.teacherName
        : teacher?.label || form.teacherUid;
    const scheduleId =
      form.id ||
      buildTeachingScheduleId({
        semester: form.semester,
        academicYear: form.academicYear,
        rombel: form.rombel,
        subjectId: form.subjectId,
        dayOfWeek: form.dayOfWeek,
        startTime: form.startTime,
      });

    setIsSaving(true);
    try {
      await onSaveSchedule({
        id: scheduleId,
        rombel: form.rombel,
        subjectId: form.subjectId,
        teacherUid: form.teacherUid,
        teacherName,
        dayOfWeek: form.dayOfWeek,
        startTime: form.startTime,
        endTime: form.endTime,
        semester: form.semester,
        academicYear: form.academicYear.trim() || '2025/2026',
        ...(form.effectiveFrom ? { effectiveFrom: form.effectiveFrom } : {}),
        ...(form.effectiveTo ? { effectiveTo: form.effectiveTo } : {}),
        isActive: form.isActive,
        ...(form.notes.trim() ? { notes: form.notes.trim().slice(0, 200) } : {}),
      });
      setIsFormOpen(false);
      const subName = subjectMap.get(form.subjectId)?.shortName || form.subjectId;
      const msg = `Jadwal ${subName} Kelas ${form.rombel} (${getIsoWeekdayLabel(form.dayOfWeek)} ${form.startTime}–${form.endTime}) berhasil disimpan.`;
      setStatusMessage(msg);
      notifySuccess(msg);
    } catch (err) {
      const msg = `Gagal menyimpan jadwal mengajar: ${formatCloudErrorMessage(err)}`;
      setFormError(msg);
      notifyError(msg);
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleActive = async (sch: TeachingSchedule) => {
    const nextActive = !sch.isActive;
    if (nextActive) {
      const conflict = findScheduleTimeConflict(
        schedules,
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
        setFormError(`Tidak dapat mengaktifkan jadwal ini. ${conflict.message}`);
        notifyError(conflict.message);
        return;
      }
    }
    try {
      await onSaveSchedule({
        ...sch,
        isActive: nextActive,
      });
      const msg = nextActive
        ? `Jadwal ${sch.rombel} (${getIsoWeekdayLabel(sch.dayOfWeek)} ${sch.startTime}) diaktifkan.`
        : `Jadwal ${sch.rombel} (${getIsoWeekdayLabel(sch.dayOfWeek)} ${sch.startTime}) dinonaktifkan. Riwayat absensi lama tetap tersimpan.`;
      setStatusMessage(msg);
      notifySuccess(msg);
    } catch (err) {
      const msg = `Gagal mengubah status jadwal: ${formatCloudErrorMessage(err)}`;
      setFormError(msg);
      notifyError(msg);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setIsDeleting(true);
    try {
      await onDeleteSchedule(pendingDelete.id);
      setPendingDelete(null);
      const msg = `Jadwal mengajar Kelas ${pendingDelete.rombel} (${getIsoWeekdayLabel(pendingDelete.dayOfWeek)} ${pendingDelete.startTime}) dihapus.`;
      setStatusMessage(msg);
      notifySuccess(msg);
    } catch (err) {
      const msg = `Gagal menghapus jadwal: ${formatCloudErrorMessage(err)}`;
      setFormError(msg);
      notifyError(msg);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div
      data-testid="teaching-schedule-manager"
      className="border border-slate-200 rounded-xl bg-white overflow-hidden"
    >
      <div className="px-4 py-3 bg-slate-50/80 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-sky-800 text-white flex items-center justify-center shrink-0">
            <CalendarClock className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-slate-900">
              Jadwal Mengajar Guru (Otoritatif Absensi Mapel)
            </h3>
            <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
              Guru mata pelajaran hanya dapat mengisi absensi pada hari dan kelas yang aktif di jadwal ini.
            </p>
          </div>
        </div>

        <button
          type="button"
          data-testid="add-schedule-btn"
          onClick={handleOpenCreate}
          className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900 whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          Tambah Jadwal
        </button>
      </div>

      <div className="p-4 space-y-3.5">
        <AnimatedBanner show={Boolean(formError)} bannerKey="schedule-error">
          <div
            role="alert"
            className="bg-rose-50 border border-rose-200 text-rose-900 px-3 py-2 rounded-lg text-xs font-medium"
          >
            {formError}
          </div>
        </AnimatedBanner>

        <AnimatedBanner show={Boolean(statusMessage)} bannerKey="schedule-status">
          <div
            role="status"
            className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-3 py-2 rounded-lg text-xs font-medium"
          >
            {statusMessage}
          </div>
        </AnimatedBanner>

        <AnimatedCollapse
          show={isFormOpen}
          collapseKey={`schedule-form-${form.id || 'new'}`}
        >
          <form
            onSubmit={handleSubmit}
            data-testid="schedule-form"
            className="border border-sky-200 bg-sky-50/40 rounded-xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-sky-200/70">
              <h4 className="text-xs font-semibold text-sky-950">
                {form.id ? 'Ubah Jadwal Mengajar' : 'Tambah Jadwal Mengajar Baru'}
              </h4>
              <button
                type="button"
                aria-label="Tutup form jadwal"
                onClick={() => setIsFormOpen(false)}
                className="p-1 text-slate-500 hover:text-slate-900 rounded"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {scheduleConflict && (
              <div
                role={scheduleConflict.blocking ? 'alert' : 'status'}
                className={
                  scheduleConflict.blocking
                    ? 'bg-rose-50 border border-rose-200 text-rose-900 px-3 py-2 rounded-lg text-[11px] font-medium'
                    : 'bg-amber-50 border border-amber-200 text-amber-900 px-3 py-2 rounded-lg text-[11px] font-medium'
                }
              >
                {scheduleConflict.message}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">Kelas</label>
                <select
                  value={form.rombel}
                  onChange={(e) => {
                    const nextRombel = e.target.value;
                    setForm((p) => {
                      if (p.id) return { ...p, rombel: nextRombel };
                      const resolved = resolveDefaultScheduleTeacher({
                        subject: subjectMap.get(p.subjectId),
                        rombel: nextRombel,
                        teacherOptions,
                      });
                      return {
                        ...p,
                        rombel: nextRombel,
                        teacherUid:
                          resolved.source !== 'fallback' && resolved.teacherUid
                            ? resolved.teacherUid
                            : p.teacherUid,
                      };
                    });
                  }}
                  className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                >
                  {sortedRombels.map((r) => (
                    <option key={r} value={r}>
                      Kelas {r}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Mata Pelajaran
                </label>
                <select
                  value={form.subjectId}
                  onChange={(e) => {
                    const nextSubjectId = e.target.value;
                    setForm((p) => {
                      if (p.id) return { ...p, subjectId: nextSubjectId };
                      const resolved = resolveDefaultScheduleTeacher({
                        subject: subjectMap.get(nextSubjectId),
                        rombel: p.rombel,
                        teacherOptions,
                      });
                      return {
                        ...p,
                        subjectId: nextSubjectId,
                        teacherUid: resolved.teacherUid || p.teacherUid,
                      };
                    });
                  }}
                  className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                >
                  {subjects.length === 0 && <option value="">Belum ada mapel</option>}
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} — {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Guru Pengajar (Akun Terverifikasi)
                </label>
                <select
                  value={form.teacherUid}
                  onChange={(e) => setForm((p) => ({ ...p, teacherUid: e.target.value }))}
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
                  form.teacherUid === activeResolvedTeacher.teacherUid && (
                    <p className="mt-1 text-[11px] text-slate-500">
                      Otomatis dari{' '}
                      {activeResolvedTeacher.source === 'grade_teacher'
                        ? 'guru pengampu tingkat kelas'
                        : 'guru pembuat mapel'}
                      : <span className="font-medium text-slate-700">{activeResolvedTeacher.teacherName}</span>
                    </p>
                  )}
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">Hari</label>
                <select
                  value={form.dayOfWeek}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, dayOfWeek: Number(e.target.value) as IsoWeekday }))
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
                  value={form.startTime}
                  onChange={(e) => setForm((p) => ({ ...p, startTime: e.target.value }))}
                  className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Jam Selesai
                </label>
                <input
                  type="time"
                  value={form.endTime}
                  onChange={(e) => setForm((p) => ({ ...p, endTime: e.target.value }))}
                  className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Semester
                  </label>
                  <select
                    value={form.semester}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, semester: e.target.value === '2' ? '2' : '1' }))
                    }
                    className="w-full h-9 px-2 text-xs bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                  >
                    <option value="1">Sem 1</option>
                    <option value="2">Sem 2</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Tahun Ajaran
                  </label>
                  <input
                    type="text"
                    maxLength={20}
                    value={form.academicYear}
                    onChange={(e) => setForm((p) => ({ ...p, academicYear: e.target.value }))}
                    placeholder="2025/2026"
                    className="w-full h-9 px-2 text-xs font-mono bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Berlaku Mulai (Opsional)
                </label>
                <input
                  type="date"
                  value={form.effectiveFrom}
                  onChange={(e) => setForm((p) => ({ ...p, effectiveFrom: e.target.value }))}
                  className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Berlaku Sampai (Opsional)
                </label>
                <input
                  type="date"
                  value={form.effectiveTo}
                  onChange={(e) => setForm((p) => ({ ...p, effectiveTo: e.target.value }))}
                  className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Catatan Jadwal (Opsional)
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={form.notes}
                  onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="Contoh: Ruang Lab / Jam ke-1 s.d. 2"
                  className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.checked }))}
                  className="w-4 h-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                />
                <span>Jadwal aktif (izinkan guru mengisi absensi pada hari mengajar)</span>
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSaving || Boolean(scheduleConflict?.blocking)}
                  data-testid="save-schedule-btn"
                  className="h-9 px-4 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isSaving ? 'Menyimpan...' : 'Simpan Jadwal'}
                </button>
              </div>
            </div>
          </form>
        </AnimatedCollapse>

        {/* Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <div className="sm:col-span-4 relative">
            <Search
              className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari mapel, guru, hari..."
              className="w-full h-9 pl-8 pr-3 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-700"
            />
          </div>
          <select
            aria-label="Filter kelas jadwal"
            value={filterRombel}
            onChange={(e) => setFilterRombel(e.target.value)}
            className="sm:col-span-3 h-9 px-2.5 text-xs bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
          >
            <option value="ALL">Semua Kelas</option>
            {sortedRombels.map((r) => (
              <option key={r} value={r}>
                Kelas {r}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter guru jadwal"
            value={filterTeacher}
            onChange={(e) => setFilterTeacher(e.target.value)}
            className="sm:col-span-3 h-9 px-2.5 text-xs bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
          >
            <option value="ALL">Semua Guru</option>
            {teacherOptions.map((t) => (
              <option key={t.uid} value={t.uid}>
                {t.label}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter status jadwal"
            value={filterStatus}
            onChange={(e) =>
              setFilterStatus(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE')
            }
            className="sm:col-span-2 h-9 px-2.5 text-xs bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
          >
            <option value="ALL">Semua</option>
            <option value="ACTIVE">Aktif</option>
            <option value="INACTIVE">Nonaktif</option>
          </select>
        </div>

        {/* Schedule List Table */}
        <div className="border border-slate-200 rounded-lg overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-200 text-[11px] font-semibold text-slate-700">
                <th className="py-2 px-3 whitespace-nowrap">Hari &amp; Jam</th>
                <th className="py-2 px-3 whitespace-nowrap">Kelas</th>
                <th className="py-2 px-3 min-w-[140px]">Mata Pelajaran</th>
                <th className="py-2 px-3 min-w-[140px]">Guru Pengajar</th>
                <th className="py-2 px-3 whitespace-nowrap">Periode</th>
                <th className="py-2 px-3 whitespace-nowrap">Status</th>
                <th className="py-2 px-3 text-right whitespace-nowrap">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {scheduleList.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 px-4 text-center text-xs text-slate-500">
                    Belum ada jadwal mengajar yang cocok dengan filter. Klik <strong>Tambah Jadwal</strong> untuk menetapkan hari mengajar guru.
                  </td>
                </tr>
              ) : (
                scheduleList.map((sch) => {
                  const sub = subjectMap.get(sch.subjectId);
                  return (
                    <tr key={sch.id} className={sch.isActive ? 'hover:bg-sky-50/40' : 'bg-slate-50/70 text-slate-500'}>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="font-semibold text-slate-900">
                          {getIsoWeekdayLabel(sch.dayOfWeek)}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-slate-500">
                          {sch.startTime}–{sch.endTime}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono font-semibold text-slate-800 whitespace-nowrap">
                        {sch.rombel}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-slate-900">
                          {sub ? `${sub.code} — ${sub.name}` : sch.subjectId.toUpperCase()}
                        </div>
                        {sch.notes && (
                          <div className="text-[11px] text-slate-500 truncate max-w-[200px]">
                            {sch.notes}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-slate-800">{sch.teacherName}</div>
                      </td>
                      <td className="py-2.5 px-3 text-[11px] text-slate-600 whitespace-nowrap tabular-nums">
                        <div>
                          Sem {sch.semester} · {sch.academicYear}
                        </div>
                        {(sch.effectiveFrom || sch.effectiveTo) && (
                          <div className="font-mono text-slate-400">
                            {sch.effectiveFrom || '…'} s.d. {sch.effectiveTo || '…'}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {sch.isActive ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                            Aktif
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-600 border border-slate-200">
                            <PauseCircle className="w-3 h-3" aria-hidden="true" />
                            Nonaktif
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleToggleActive(sch)}
                            title={sch.isActive ? 'Nonaktifkan jadwal' : 'Aktifkan jadwal'}
                            className="px-2 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50"
                          >
                            {sch.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                          </button>
                          <button
                            type="button"
                            aria-label={`Ubah jadwal ${sch.rombel} ${getIsoWeekdayLabel(sch.dayOfWeek)}`}
                            onClick={() => handleOpenEdit(sch)}
                            className="p-1.5 text-sky-800 hover:bg-sky-50 rounded border border-transparent hover:border-sky-200"
                          >
                            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Hapus jadwal ${sch.rombel} ${getIsoWeekdayLabel(sch.dayOfWeek)}`}
                            onClick={() => setPendingDelete(sch)}
                            className="p-1.5 text-rose-700 hover:bg-rose-50 rounded border border-transparent hover:border-rose-200"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmModal
        isOpen={Boolean(pendingDelete)}
        title="Hapus Jadwal Mengajar?"
        description={
          pendingDelete ? (
            <span>
              Jadwal <strong>{subjectMap.get(pendingDelete.subjectId)?.name || pendingDelete.subjectId}</strong>{' '}
              untuk <strong>Kelas {pendingDelete.rombel}</strong> ({getIsoWeekdayLabel(pendingDelete.dayOfWeek)}{' '}
              {pendingDelete.startTime}–{pendingDelete.endTime}) akan dihapus. Jika ingin tetap
              menyimpan riwayat absensi tanpa menghapus jadwal, pertimbangkan memilih{' '}
              <strong>Nonaktifkan</strong>.
            </span>
          ) : null
        }
        variant="danger"
        confirmLabel="Ya, Hapus Jadwal"
        isProcessing={isDeleting}
        onCancel={() => {
          if (!isDeleting) setPendingDelete(null);
        }}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
};
