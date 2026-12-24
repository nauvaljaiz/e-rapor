import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  History,
  Pencil,
  Plus,
  Power,
  Search,
  UserCheck,
  Users,
} from 'lucide-react';
import type {
  AdminUserRecord,
  RombelId,
  SchoolMemberRecord,
  Semester,
  SubjectInfo,
  TeachingAssignment,
  TeachingAssignmentHistoryEntry,
  TeachingAssignmentStatus,
} from '../../types/rapor';
import {
  BTN_PRIMARY,
  BTN_SECONDARY,
  ConfirmModal,
  EmptyState,
  FormField,
  INPUT_CLS,
  Modal,
  ReferenceCodeAutoField,
  ReferenceCodeBadge,
  SELECT_CLS,
  StatusBadge,
} from '../../shared/components';
import {
  compareRombelIds,
  getEffectiveRombelsForSubject,
} from '../../utils/grading';
import { validateTeachingAssignmentConflict } from '../../utils/teachingAssignments';
import { formatCloudErrorMessage } from '../../core/errors';
import { notifyError, notifySuccess } from '../../utils/notifications';

interface TeachingAssignmentManagerPanelProps {
  subjects: SubjectInfo[];
  availableRombels: RombelId[];
  schoolMembers: SchoolMemberRecord[];
  adminUsers: AdminUserRecord[];
  academicYear: string;
  defaultSemester: Semester;
  initialSubjectFilter?: string;
  assignments: Record<string, TeachingAssignment>;
  history: TeachingAssignmentHistoryEntry[];
  onSaveAssignment: (
    assignment: Omit<TeachingAssignment, 'id' | 'assignedByUid' | 'assignedByName'> & {
      id?: string;
    },
  ) => Promise<TeachingAssignment>;
  onUpdateStatus: (
    assignmentId: string,
    nextStatus: TeachingAssignmentStatus,
    endDate?: string,
  ) => Promise<void>;
}

const STATUS_BADGE_MAP: Record<
  TeachingAssignmentStatus,
  { label: string; tone: 'emerald' | 'amber' | 'neutral' }
> = {
  active: { label: 'Aktif', tone: 'emerald' },
  inactive: { label: 'Non-Aktif', tone: 'amber' },
  ended: { label: 'Berakhir', tone: 'neutral' },
};

export const TeachingAssignmentManagerPanel: React.FC<
  TeachingAssignmentManagerPanelProps
> = ({
  subjects,
  availableRombels,
  schoolMembers,
  adminUsers,
  academicYear,
  defaultSemester,
  initialSubjectFilter = 'ALL',
  assignments,
  history,
  onSaveAssignment,
  onUpdateStatus,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState<string>(initialSubjectFilter);
  const [statusFilter, setStatusFilter] = useState<'all' | TeachingAssignmentStatus>('active');
  const [semesterFilter, setSemesterFilter] = useState<'all' | Semester>(defaultSemester);
  const [subView, setSubView] = useState<'list' | 'history'>('list');

  useEffect(() => {
    setSubjectFilter(initialSubjectFilter || 'ALL');
  }, [initialSubjectFilter]);

  // Form Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [teacherUid, setTeacherUid] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [rombel, setRombel] = useState<RombelId>('');
  const [selectedRombels, setSelectedRombels] = useState<RombelId[]>([]);
  const [replaceExistingTeacher, setReplaceExistingTeacher] = useState(true);
  const [curriculum, setCurriculum] = useState('Kurikulum Merdeka');
  const [periodYear, setPeriodYear] = useState(academicYear);
  const [semester, setSemester] = useState<Semester>(defaultSemester);
  const [jpPerWeek, setJpPerWeek] = useState<string>('4');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState('');
  const [allowCoTeaching, setAllowCoTeaching] = useState(false);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [pendingStatusAction, setPendingStatusAction] = useState<{
    assignment: TeachingAssignment;
    nextStatus: TeachingAssignmentStatus;
  } | null>(null);
  const [processingStatus, setProcessingStatus] = useState(false);

  const activeSubjects = useMemo(
    () => subjects.filter((s) => s.isActive !== false),
    [subjects],
  );

  const teacherOptions = useMemo(() => {
    const map = new Map<string, { uid: string; name: string; email?: string }>();
    for (const m of schoolMembers) {
      map.set(m.uid, {
        uid: m.uid,
        name: m.displayName || m.email || m.uid,
        email: m.email,
      });
    }
    for (const a of adminUsers) {
      if (!map.has(a.uid)) {
        map.set(a.uid, {
          uid: a.uid,
          name: a.displayName || a.email || a.uid,
          email: a.email,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.name.localeCompare(b.name, 'id', { sensitivity: 'base' }),
    );
  }, [schoolMembers, adminUsers]);

  const subjectById = useMemo(
    () => new Map(subjects.map((s) => [s.id, s])),
    [subjects],
  );

  const allAssignmentsList = useMemo(
    () =>
      Object.values(assignments).sort(
        (a, b) =>
          (b.academicYear || '').localeCompare(a.academicYear || '') ||
          b.semester.localeCompare(a.semester) ||
          compareRombelIds(a.rombel, b.rombel) ||
          a.subjectId.localeCompare(b.subjectId),
      ),
    [assignments],
  );

  const filteredAssignments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allAssignmentsList.filter((a) => {
      if (subjectFilter !== 'ALL' && a.subjectId !== subjectFilter) return false;
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (semesterFilter !== 'all' && a.semester !== semesterFilter) return false;
      if (!q) return true;
      const sub = subjectById.get(a.subjectId);
      const subName = sub?.name || a.subjectId;
      return (
        a.teacherName.toLowerCase().includes(q) ||
        (a.referenceCode && a.referenceCode.toLowerCase().includes(q)) ||
        subName.toLowerCase().includes(q) ||
        (sub?.referenceCode && sub.referenceCode.toLowerCase().includes(q)) ||
        a.rombel.toLowerCase().includes(q) ||
        a.academicYear.toLowerCase().includes(q)
      );
    });
  }, [allAssignmentsList, subjectFilter, statusFilter, semesterFilter, searchQuery, subjectById]);

  const selectableRombelsForSubject = useMemo(() => {
    const sub = subjectById.get(subjectId);
    if (!sub) return availableRombels;
    const effective = getEffectiveRombelsForSubject(sub, availableRombels);
    return effective.length > 0 ? effective : availableRombels;
  }, [subjectId, subjectById, availableRombels]);

  const activeTeacherByRombelForModal = useMemo(() => {
    const map = new Map<RombelId, TeachingAssignment>();
    if (!subjectId) return map;
    for (const a of allAssignmentsList) {
      if (
        a.status === 'active' &&
        a.subjectId === subjectId &&
        a.semester === semester &&
        a.academicYear.trim() === (periodYear.trim() || academicYear.trim())
      ) {
        map.set(a.rombel, a);
      }
    }
    return map;
  }, [allAssignmentsList, subjectId, semester, periodYear, academicYear]);

  const liveConflict = useMemo(() => {
    if (!modalOpen || !teacherUid || !subjectId) {
      return { blocking: false };
    }
    const targetRombels = editingId ? (rombel ? [rombel] : []) : selectedRombels;
    if (targetRombels.length === 0) return { blocking: false };
    if (!editingId && replaceExistingTeacher) return { blocking: false };
    for (const r of targetRombels) {
      const check = validateTeachingAssignmentConflict(allAssignmentsList, {
        id: editingId || '',
        teacherUid,
        subjectId,
        rombel: r,
        academicYear: periodYear,
        semester,
        status: 'active',
        allowCoTeaching,
      });
      if (check.blocking) return check;
    }
    return { blocking: false };
  }, [
    modalOpen,
    allAssignmentsList,
    editingId,
    teacherUid,
    subjectId,
    rombel,
    selectedRombels,
    replaceExistingTeacher,
    periodYear,
    semester,
    allowCoTeaching,
  ]);

  const openCreateModal = () => {
    const preferredSub =
      (subjectFilter !== 'ALL' ? activeSubjects.find((s) => s.id === subjectFilter) : null) ||
      activeSubjects[0];
    const firstRombels = preferredSub
      ? getEffectiveRombelsForSubject(preferredSub, availableRombels)
      : availableRombels;
    setEditingId(null);
    setTeacherUid(teacherOptions[0]?.uid || '');
    setSubjectId(preferredSub?.id || '');
    setRombel(firstRombels[0] || availableRombels[0] || '');
    setSelectedRombels(firstRombels[0] ? [firstRombels[0]] : []);
    setReplaceExistingTeacher(true);
    setCurriculum(preferredSub?.curriculum || 'Kurikulum Merdeka');
    setPeriodYear(academicYear);
    setSemester(defaultSemester);
    setJpPerWeek(String(preferredSub?.jpPerWeek || 4));
    setStartDate(new Date().toISOString().slice(0, 10));
    setEndDate('');
    setAllowCoTeaching(false);
    setNotes('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (asg: TeachingAssignment) => {
    setEditingId(asg.id);
    setTeacherUid(asg.teacherUid);
    setSubjectId(asg.subjectId);
    setRombel(asg.rombel);
    setSelectedRombels([asg.rombel]);
    setReplaceExistingTeacher(false);
    setCurriculum(asg.curriculum || 'Kurikulum Merdeka');
    setPeriodYear(asg.academicYear);
    setSemester(asg.semester);
    setJpPerWeek(asg.jpPerWeek ? String(asg.jpPerWeek) : '4');
    setStartDate(asg.startDate || new Date().toISOString().slice(0, 10));
    setEndDate(asg.endDate || '');
    setAllowCoTeaching(Boolean(asg.allowCoTeaching));
    setNotes(asg.notes || '');
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!teacherUid) {
      setFormError('Pilih guru yang akan ditugaskan terlebih dahulu.');
      return;
    }
    if (!subjectId) {
      setFormError('Pilih master mata pelajaran terlebih dahulu.');
      return;
    }
    const targetRombels = editingId ? (rombel ? [rombel] : []) : selectedRombels;
    if (targetRombels.length === 0) {
      setFormError('Pilih minimal 1 rombongan belajar terlebih dahulu.');
      return;
    }
    if (liveConflict.blocking) {
      setFormError(liveConflict.reason || 'Terjadi bentrok penugasan.');
      return;
    }

    const selectedTeacher = teacherOptions.find((t) => t.uid === teacherUid);
    const parsedJp = Number(jpPerWeek);

    setSaving(true);
    try {
      for (const targetRombel of targetRombels) {
        if (!editingId && replaceExistingTeacher && !allowCoTeaching) {
          const conflicting = activeTeacherByRombelForModal.get(targetRombel);
          if (conflicting && conflicting.teacherUid !== teacherUid) {
            await onUpdateStatus(conflicting.id, 'inactive');
          }
        }
        await onSaveAssignment({
          ...(editingId ? { id: editingId } : {}),
          teacherUid,
          teacherName: selectedTeacher?.name || teacherUid,
          subjectId,
          rombel: targetRombel,
          curriculum: curriculum.trim() || 'Kurikulum Merdeka',
          academicYear: periodYear.trim() || academicYear,
          semester,
          jpPerWeek:
            Number.isFinite(parsedJp) && parsedJp >= 1 ? Math.min(20, Math.round(parsedJp)) : 4,
          status: 'active',
          startDate: startDate || new Date().toISOString().slice(0, 10),
          ...(endDate ? { endDate } : {}),
          allowCoTeaching,
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        });
      }
      notifySuccess(
        editingId
          ? 'Penugasan guru berhasil diperbarui dan riwayat dicatat.'
          : `${targetRombels.length} penugasan guru per rombel berhasil disimpan.`,
      );
      setModalOpen(false);
    } catch (err) {
      const msg = formatCloudErrorMessage(err);
      setFormError(msg);
      notifyError(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmStatusChange = async () => {
    if (!pendingStatusAction) return;
    setProcessingStatus(true);
    try {
      await onUpdateStatus(
        pendingStatusAction.assignment.id,
        pendingStatusAction.nextStatus,
      );
      notifySuccess('Status penugasan berhasil diperbarui. Data akademik historis tetap aman.');
      setPendingStatusAction(null);
    } catch (err) {
      notifyError(formatCloudErrorMessage(err));
    } finally {
      setProcessingStatus(false);
    }
  };

  const activeCount = allAssignmentsList.filter((a) => a.status === 'active').length;
  const distinctTeachers = new Set(
    allAssignmentsList.filter((a) => a.status === 'active').map((a) => a.teacherUid),
  ).size;

  return (
    <div className="space-y-5" data-testid="teaching-assignment-manager">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200/80 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-0.5 rounded-lg bg-slate-100 border border-slate-200/80 text-xs">
            <button
              type="button"
              onClick={() => setSubView('list')}
              className={`px-3 py-1.5 rounded-md font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                subView === 'list'
                  ? 'bg-white text-sky-900 font-semibold shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Daftar Penugasan ({activeCount} aktif)</span>
            </button>
            <button
              type="button"
              onClick={() => setSubView('history')}
              className={`px-3 py-1.5 rounded-md font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                subView === 'history'
                  ? 'bg-white text-sky-900 font-semibold shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <History className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Riwayat Penugasan ({history.length})</span>
            </button>
          </div>
          <StatusBadge tone="neutral">{distinctTeachers} guru aktif ditugaskan</StatusBadge>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          disabled={activeSubjects.length === 0 || teacherOptions.length === 0}
          className={BTN_PRIMARY}
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Tugaskan Guru Mapel</span>
        </button>
      </div>

      {subView === 'list' ? (
        <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="relative flex-1 max-w-sm">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari kode penugasan, guru, mata pelajaran, atau rombel..."
                className={`${INPUT_CLS} pl-9`}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value)}
                aria-label="Filter mata pelajaran penugasan"
                className={`${SELECT_CLS} w-auto min-w-[160px]`}
              >
                <option value="ALL">Semua Mata Pelajaran</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </select>
              <select
                value={semesterFilter}
                onChange={(e) => setSemesterFilter(e.target.value as 'all' | Semester)}
                aria-label="Filter semester penugasan"
                className={`${SELECT_CLS} w-auto min-w-[130px]`}
              >
                <option value="all">Semua Semester</option>
                <option value="1">Semester 1</option>
                <option value="2">Semester 2</option>
              </select>
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'all' | TeachingAssignmentStatus)
                }
                aria-label="Filter status penugasan"
                className={`${SELECT_CLS} w-auto min-w-[130px]`}
              >
                <option value="all">Semua Status</option>
                <option value="active">Aktif</option>
                <option value="inactive">Non-Aktif</option>
                <option value="ended">Berakhir</option>
              </select>
            </div>
          </div>

          {filteredAssignments.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="Belum ada penugasan guru pada filter ini"
                description="Tetapkan guru pengampu untuk setiap kombinasi master mata pelajaran dan rombongan belajar agar guru dapat mengelola TP, KKTP, dan penilaian."
                action={
                  <button
                    type="button"
                    onClick={openCreateModal}
                    disabled={activeSubjects.length === 0 || teacherOptions.length === 0}
                    className={BTN_PRIMARY}
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Buat Penugasan Pertama</span>
                  </button>
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50/90 border-b border-slate-200/80 text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Guru Pengampu</th>
                    <th className="px-4 py-2.5 font-semibold">Master Mata Pelajaran</th>
                    <th className="px-4 py-2.5 font-semibold">Rombel</th>
                    <th className="px-4 py-2.5 font-semibold">Periode &amp; Kurikulum</th>
                    <th className="px-4 py-2.5 font-semibold text-center">JP</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAssignments.map((asg) => {
                    const sub = subjectById.get(asg.subjectId);
                    const badge = STATUS_BADGE_MAP[asg.status];
                    return (
                      <tr key={asg.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-slate-900">{asg.teacherName}</span>
                            {asg.referenceCode && (
                              <ReferenceCodeBadge
                                code={asg.referenceCode}
                                label="Kode Penugasan"
                                size="xs"
                              />
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1.5">
                            <span>Mulai {asg.startDate || '-'}</span>
                            {asg.endDate && <span>· Selesai {asg.endDate}</span>}
                            {asg.allowCoTeaching && (
                              <StatusBadge tone="sky">Co-Teaching</StatusBadge>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">
                            {sub?.name || asg.subjectId}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            {sub?.code || asg.subjectId.toUpperCase()}
                            {sub?.group ? ` · ${sub.group}` : ''}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-sky-50 text-sky-900 font-semibold border border-sky-200/70">
                            Kelas {asg.rombel}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-800 tabular-nums">
                            TA {asg.academicYear} · Sem {asg.semester}
                          </div>
                          <div className="text-[11px] text-slate-500">{asg.curriculum}</div>
                        </td>
                        <td className="px-4 py-3 text-center tabular-nums font-medium text-slate-700">
                          {asg.jpPerWeek ?? sub?.jpPerWeek ?? '—'}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(asg)}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" aria-hidden="true" />
                              <span>Ubah / Ganti</span>
                            </button>
                            {asg.status === 'active' ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingStatusAction({
                                    assignment: asg,
                                    nextStatus: 'ended',
                                  })
                                }
                                className="px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 font-medium inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Power className="w-3 h-3" aria-hidden="true" />
                                <span>Akhiri</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingStatusAction({
                                    assignment: asg,
                                    nextStatus: 'active',
                                  })
                                }
                                className="px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-medium inline-flex items-center gap-1 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                                <span>Aktifkan</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
          {history.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="Belum ada riwayat perubahan penugasan"
                description="Setiap pembuatan, pergantian guru, penonaktifan, atau pengakhiran penugasan tercatat otomatis di sini secara permanen."
              />
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {history.map((entry) => (
                <div
                  key={entry.id}
                  className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge
                        tone={
                          entry.action === 'created' || entry.action === 'reactivated'
                            ? 'emerald'
                            : entry.action === 'reassigned'
                              ? 'sky'
                              : 'amber'
                        }
                      >
                        {entry.action}
                      </StatusBadge>
                      <span className="font-semibold text-slate-900">
                        {entry.subjectName} · Kelas {entry.rombel}
                      </span>
                      <span className="text-slate-400">
                        (TA {entry.academicYear} Sem {entry.semester})
                      </span>
                    </div>
                    <p className="text-slate-600 leading-relaxed">{entry.summary}</p>
                  </div>
                  <div className="text-[11px] text-slate-500 shrink-0 sm:text-right">
                    <div className="font-medium text-slate-700">{entry.actorName}</div>
                    <div className="inline-flex items-center gap-1 tabular-nums">
                      <Clock className="w-3 h-3" aria-hidden="true" />
                      <span>{entry.createdAt.slice(0, 16).replace('T', ' ')}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal Tambah / Ubah Penugasan */}
      <Modal
        open={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        title={editingId ? 'Ubah / Ganti Penugasan Guru' : 'Tugaskan Guru Mata Pelajaran'}
        subtitle="Hubungkan master mata pelajaran dengan guru, rombel, kurikulum, dan periode aktif."
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}

          {liveConflict.blocking && !formError && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" aria-hidden="true" />
              <span>{liveConflict.reason}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Guru Pengampu" required>
              <select
                value={teacherUid}
                onChange={(e) => setTeacherUid(e.target.value)}
                className={SELECT_CLS}
                required
              >
                <option value="">-- Pilih Guru --</option>
                {teacherOptions.map((t) => (
                  <option key={t.uid} value={t.uid}>
                    {t.name}
                    {t.email ? ` (${t.email})` : ''}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Master Mata Pelajaran" required>
              <select
                value={subjectId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setSubjectId(nextId);
                  const sub = subjectById.get(nextId);
                  if (sub) {
                    if (sub.curriculum) setCurriculum(sub.curriculum);
                    if (sub.jpPerWeek) setJpPerWeek(String(sub.jpPerWeek));
                    const nextRombels = getEffectiveRombelsForSubject(sub, availableRombels);
                    if (nextRombels.length > 0 && !nextRombels.includes(rombel)) {
                      setRombel(nextRombels[0]);
                    }
                  }
                }}
                disabled={Boolean(editingId)}
                className={SELECT_CLS}
                required
              >
                <option value="">-- Pilih Mapel --</option>
                {activeSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField
              label={
                editingId
                  ? 'Rombongan Belajar'
                  : `Pilih Rombongan Belajar (${selectedRombels.length} dipilih)`
              }
              required
            >
              {editingId ? (
                <select
                  value={rombel}
                  onChange={(e) => setRombel(e.target.value as RombelId)}
                  disabled
                  className={SELECT_CLS}
                  required
                >
                  <option value={rombel}>Kelas {rombel}</option>
                </select>
              ) : (
                <div className="sm:col-span-2 space-y-2.5">
                  <div className="max-h-44 overflow-y-auto rounded-lg border border-slate-200 p-2.5 bg-slate-50/60 space-y-2">
                    {[1, 2, 3, 4, 5, 6].map((grade) => {
                      const inGrade = selectableRombelsForSubject.filter(
                        (r) => Number(r.charAt(0)) === grade,
                      );
                      if (inGrade.length === 0) return null;
                      const allChecked = inGrade.every((r) => selectedRombels.includes(r));
                      return (
                        <div key={grade} className="space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-semibold text-slate-600">Tingkat {grade}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedRombels((prev) =>
                                  allChecked
                                    ? prev.filter((r) => !inGrade.includes(r))
                                    : Array.from(new Set([...prev, ...inGrade])).sort(
                                        compareRombelIds,
                                      ),
                                )
                              }
                              className="text-sky-800 hover:underline font-medium cursor-pointer"
                            >
                              {allChecked ? 'Batal Tingkat' : 'Pilih Semua'}
                            </button>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {inGrade.map((r) => {
                              const checked = selectedRombels.includes(r);
                              const existingAsg = activeTeacherByRombelForModal.get(r);
                              const occupiedOther =
                                existingAsg && existingAsg.teacherUid !== teacherUid;
                              return (
                                <button
                                  key={r}
                                  type="button"
                                  title={
                                    occupiedOther
                                      ? `Saat ini diajar oleh ${existingAsg.teacherName}`
                                      : undefined
                                  }
                                  onClick={() =>
                                    setSelectedRombels((prev) =>
                                      checked
                                        ? prev.filter((x) => x !== r)
                                        : [...prev, r].sort(compareRombelIds),
                                    )
                                  }
                                  className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
                                    checked
                                      ? 'bg-sky-800 text-white border-sky-800'
                                      : occupiedOther
                                        ? 'bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100'
                                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                                  }`}
                                >
                                  <span>{r}</span>
                                  {occupiedOther && (
                                    <span className="ml-1 opacity-75 text-[10px]">
                                      ({existingAsg.teacherName.split(' ')[0]})
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <label className="flex items-center gap-2 text-[11px] text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={replaceExistingTeacher}
                      onChange={(e) => setReplaceExistingTeacher(e.target.checked)}
                      className="accent-sky-800"
                    />
                    <span>
                      Ganti otomatis guru sebelumnya jika rombel terpilih sudah memiliki penugasan
                    </span>
                  </label>
                </div>
              )}
            </FormField>

            <FormField label="Kurikulum Berlaku" required>
              <input
                type="text"
                value={curriculum}
                onChange={(e) => setCurriculum(e.target.value)}
                placeholder="Kurikulum Merdeka"
                className={INPUT_CLS}
                required
              />
            </FormField>

            <FormField label="Tahun Ajaran" required>
              <input
                type="text"
                value={periodYear}
                onChange={(e) => setPeriodYear(e.target.value)}
                placeholder="2026/2027"
                disabled={Boolean(editingId)}
                className={INPUT_CLS}
                required
              />
            </FormField>

            <FormField label="Semester" required>
              <select
                value={semester}
                onChange={(e) => setSemester(e.target.value as Semester)}
                disabled={Boolean(editingId)}
                className={SELECT_CLS}
              >
                <option value="1">Semester 1 (Ganjil)</option>
                <option value="2">Semester 2 (Genap)</option>
              </select>
            </FormField>

            <FormField label="Alokasi Jam (JP / Minggu)">
              <input
                type="number"
                min={1}
                max={20}
                value={jpPerWeek}
                onChange={(e) => setJpPerWeek(e.target.value)}
                className={INPUT_CLS}
              />
            </FormField>

            <FormField label="Tanggal Mulai" required>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className={INPUT_CLS}
                required
              />
            </FormField>

            <FormField label="Tanggal Berakhir (Opsional)">
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className={INPUT_CLS}
              />
            </FormField>

            <FormField label="Catatan Penugasan">
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Mis. SK Pembagian Tugas No. ..."
                className={INPUT_CLS}
              />
            </FormField>
            {!editingId && (
              <div className="sm:col-span-2">
                <ReferenceCodeAutoField
                  label="Kode Penugasan Guru"
                  helperText="Kode unik (mis. TGS-2026-001) dibuat otomatis saat penugasan disimpan."
                />
              </div>
            )}
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-lg bg-slate-50 border border-slate-200/80 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={allowCoTeaching}
              onChange={(e) => setAllowCoTeaching(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-sky-800 focus:ring-sky-700"
            />
            <span>
              <strong className="text-slate-900">Izinkan Tim Pengajar (Co-Teaching)</strong> —
              aktifkan apabila dua guru diperbolehkan mengampu mata pelajaran dan rombel yang sama
              dalam periode ini.
            </span>
          </label>

          <div className="pt-3 border-t border-slate-200/80 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              disabled={saving}
              className={BTN_SECONDARY}
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving || liveConflict.blocking}
              className={BTN_PRIMARY}
            >
              <CalendarDays className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {saving
                  ? 'Menyimpan...'
                  : editingId
                    ? 'Simpan Perubahan Penugasan'
                    : 'Simpan Penugasan'}
              </span>
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        isOpen={Boolean(pendingStatusAction)}
        variant={pendingStatusAction?.nextStatus === 'active' ? 'success' : 'danger'}
        title={
          pendingStatusAction?.nextStatus === 'active'
            ? 'Aktifkan Kembali Penugasan?'
            : 'Akhiri Penugasan Guru?'
        }
        description={
          pendingStatusAction
            ? pendingStatusAction.nextStatus === 'active'
              ? `Penugasan ${pendingStatusAction.assignment.teacherName} pada Kelas ${pendingStatusAction.assignment.rombel} akan diaktifkan kembali.`
              : `Penugasan ${pendingStatusAction.assignment.teacherName} pada Kelas ${pendingStatusAction.assignment.rombel} akan diakhiri. Seluruh data nilai dan perangkat TP/KKTP historis tetap tersimpan dengan aman.`
            : ''
        }
        confirmLabel={
          pendingStatusAction?.nextStatus === 'active' ? 'Ya, Aktifkan' : 'Ya, Akhiri Penugasan'
        }
        isProcessing={processingStatus}
        onCancel={() => !processingStatus && setPendingStatusAction(null)}
        onConfirm={handleConfirmStatusChange}
      />
    </div>
  );
};
