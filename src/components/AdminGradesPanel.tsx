import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  Check,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { AnimatedBanner, AnimatedSection } from './MotionPrimitives';
import type {
  AdminUserRecord,
  GradingConfig,
  RombelId,
  SchoolMemberRecord,
  Semester,
  Student,
  StudentSubjectGrade,
  SubjectInfo,
} from '../types/rapor';
import {
  applyKktpScoreUpdate,
  buildAdminLedgerRows,
  calculateAverage,
  clampAttendanceCount,
  clampScore,
  computeGradeSummary,
  getEffectiveAdminRombels,
  getKktpScoresForTp,
  getSlmKeys,
  getTpKeys,
  normalizeTpKktpCounts,
  resolveSubjectForRombel,
  type AdminLedgerCell,
} from '../utils/grading';

interface AdminGradesPanelProps {
  currentUserUid: string;
  currentUserEmail: string;
  schoolName: string;
  schoolRombels: RombelId[];
  isRefreshingMembers: boolean;
  adminUsers: AdminUserRecord[];
  schoolMembers: SchoolMemberRecord[];
  students: Student[];
  subjects: SubjectInfo[];
  grades: Record<string, StudentSubjectGrade>;
  config: GradingConfig;
  selectedSemester: Semester;
  onChangeSemester: (semester: Semester) => void;
  onRefreshMembers: () => void;
  onUpdateGrade: (updated: StudentSubjectGrade) => void;
  onOpenInGradebook: (rombel: RombelId, subjectId: string) => void;
  onOpenSubjectModal: () => void;
  onOpenSettings: () => void;
  onAddAdminUser: (uid: string, email: string, displayName: string) => Promise<void>;
  onRemoveAdminUser: (uid: string) => Promise<void>;
  onUpdateTeacherAssignment: (
    memberUid: string,
    assignedSubjectIds: string[],
    assignedRombels: RombelId[],
  ) => Promise<void>;
  onRemoveSchoolMember: (uid: string) => Promise<void>;
}

export const AdminGradesPanel: React.FC<AdminGradesPanelProps> = ({
  currentUserUid,
  currentUserEmail,
  schoolName,
  schoolRombels,
  isRefreshingMembers,
  adminUsers,
  schoolMembers,
  students,
  subjects,
  grades,
  config,
  selectedSemester,
  onChangeSemester,
  onRefreshMembers,
  onUpdateGrade,
  onOpenInGradebook,
  onOpenSubjectModal,
  onOpenSettings,
  onAddAdminUser,
  onRemoveAdminUser,
  onUpdateTeacherAssignment,
  onRemoveSchoolMember,
}) => {
  const [rombelFilter, setRombelFilter] = useState<RombelId | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingTarget, setEditingTarget] = useState<{
    studentId: string;
    subjectId: string;
  } | null>(null);

  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [adminFormStatus, setAdminFormStatus] = useState<string | null>(null);
  const [adminFormError, setAdminFormError] = useState<string | null>(null);
  const [isSavingAdmin, setIsSavingAdmin] = useState(false);

  const [memberDrafts, setMemberDrafts] = useState<
    Record<string, { subjects: string[]; rombels: RombelId[] }>
  >({});
  const [savingMemberUid, setSavingMemberUid] = useState<string | null>(null);
  const [memberStatus, setMemberStatus] = useState<string | null>(null);
  const [memberError, setMemberError] = useState<string | null>(null);
  const [pendingDeleteMember, setPendingDeleteMember] = useState<SchoolMemberRecord | null>(null);
  const [pendingDeleteAdmin, setPendingDeleteAdmin] = useState<AdminUserRecord | null>(null);

  const allRombels = useMemo(
    () => getEffectiveAdminRombels(students, subjects),
    [students, subjects],
  );

  const ledgerRows = useMemo(
    () =>
      buildAdminLedgerRows(
        students,
        subjects,
        grades,
        config,
        rombelFilter,
        selectedSemester,
        searchQuery,
      ),
    [students, subjects, grades, config, rombelFilter, selectedSemester, searchQuery],
  );

  const activeEditBundle = useMemo(() => {
    if (!editingTarget) return null;
    const row = ledgerRows.find((r) => r.student.id === editingTarget.studentId);
    if (!row) return null;
    const cell = row.cells.find((c) => c.subject.id === editingTarget.subjectId);
    if (!cell) return null;
    return { student: row.student, cell };
  }, [editingTarget, ledgerRows]);

  const ledgerStats = useMemo(() => {
    const totalStudents = ledgerRows.length;
    const totalCells = totalStudents * subjects.length;
    let gradedCells = 0;
    let scoreSum = 0;
    for (const row of ledgerRows) {
      for (const cell of row.cells) {
        if (cell.summary.nilaiRapor !== null) {
          gradedCells++;
          scoreSum += cell.summary.nilaiRapor;
        }
      }
    }
    return {
      totalStudents,
      totalCells,
      gradedCells,
      avgAll: gradedCells > 0 ? Math.round(scoreSum / gradedCells) : null,
    };
  }, [ledgerRows, subjects.length]);

  const handleOpenCellEditor = (student: Student, cell: AdminLedgerCell) => {
    setEditingTarget({ studentId: student.id, subjectId: cell.subject.id });
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUid = newAdminUid.trim();
    const cleanEmail = newAdminEmail.trim();
    if (!cleanUid || !/^[a-zA-Z0-9_\-]+$/.test(cleanUid)) {
      setAdminFormError('UID Firebase wajib diisi (hanya huruf, angka, garis bawah, atau hubung).');
      return;
    }
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setAdminFormError('Email akun Google Admin wajib diisi dengan benar.');
      return;
    }
    setAdminFormError(null);
    setAdminFormStatus(null);
    setIsSavingAdmin(true);
    try {
      await onAddAdminUser(cleanUid, cleanEmail, newAdminName.trim() || cleanEmail);
      setNewAdminUid('');
      setNewAdminEmail('');
      setNewAdminName('');
      setAdminFormStatus(`Akses Admin untuk ${cleanEmail} berhasil disimpan.`);
    } catch {
      setAdminFormError('Gagal menyimpan akses Admin ke Firestore.');
    } finally {
      setIsSavingAdmin(false);
    }
  };

  const getDraftForMember = (m: SchoolMemberRecord) => {
    return (
      memberDrafts[m.uid] || {
        subjects: m.assignedSubjectIds,
        rombels: m.assignedRombels,
      }
    );
  };

  const toggleMemberSubject = (m: SchoolMemberRecord, subjectId: string) => {
    const current = getDraftForMember(m);
    const exists = current.subjects.includes(subjectId);
    const nextSubjects = exists
      ? current.subjects.filter((s) => s !== subjectId)
      : [...current.subjects, subjectId];
    setMemberDrafts((prev) => ({
      ...prev,
      [m.uid]: { ...current, subjects: nextSubjects },
    }));
  };

  const toggleMemberRombel = (m: SchoolMemberRecord, rombel: RombelId) => {
    const current = getDraftForMember(m);
    const exists = current.rombels.includes(rombel);
    const nextRombels = exists
      ? current.rombels.filter((r) => r !== rombel)
      : [...current.rombels, rombel];
    setMemberDrafts((prev) => ({
      ...prev,
      [m.uid]: { ...current, rombels: nextRombels },
    }));
  };

  const handleSaveMemberAssignment = async (m: SchoolMemberRecord) => {
    const draft = getDraftForMember(m);
    setSavingMemberUid(m.uid);
    setMemberError(null);
    setMemberStatus(null);
    try {
      await onUpdateTeacherAssignment(m.uid, draft.subjects, draft.rombels);
      setMemberDrafts((prev) => {
        const next = { ...prev };
        delete next[m.uid];
        return next;
      });
      setMemberStatus(
        `Tanggung jawab mapel untuk ${m.displayName} (${draft.subjects.length} mapel) berhasil disimpan.`,
      );
    } catch {
      setMemberError(`Gagal menyimpan tanggung jawab mapel untuk ${m.displayName}.`);
    } finally {
      setSavingMemberUid(null);
    }
  };

  const teacherMembers = schoolMembers.filter((m) => m.role !== 'admin');
  const poolRombels = schoolRombels.length > 0 ? schoolRombels : allRombels;

  return (
    <div className="space-y-5">
      {/* Bagian 1: Kelola Akun Guru & Tanggung Jawab Mapel (1 Sekolah) */}
      <AnimatedSection delay={0.02} className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-sky-800 text-white flex items-center justify-center shrink-0 mt-0.5">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-[17px] font-semibold text-slate-900 leading-snug">
                Panel Admin — Kelola Guru &amp; Tanggung Jawab Mapel ({schoolName})
              </h2>
              <p className="text-xs sm:text-[13px] text-slate-500 mt-0.5 leading-relaxed">
                Login sebagai Admin ({currentUserEmail}). Setiap guru yang login otomatis sinkron dengan {students.length} siswa sekolah. Tetapkan mata pelajaran tanggung jawab masing-masing guru di bawah ini.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onRefreshMembers}
            disabled={isRefreshingMembers}
            className="w-full sm:w-auto min-h-[40px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingMembers ? 'animate-spin' : ''}`} aria-hidden="true" />
            Muat Ulang Daftar Guru
          </button>
        </div>

        <AnimatedBanner show={Boolean(memberStatus)} bannerKey="admin-member-status">
          <div
            role="status"
            className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-3.5 py-2 rounded-lg text-xs font-medium"
          >
            {memberStatus}
          </div>
        </AnimatedBanner>
        <AnimatedBanner show={Boolean(memberError)} bannerKey="admin-member-error">
          <div
            role="alert"
            className="bg-rose-50 border border-rose-200 text-rose-900 px-3.5 py-2 rounded-lg text-xs font-medium"
          >
            {memberError}
          </div>
        </AnimatedBanner>

        {subjects.length === 0 ? (
          <div className="p-4 border border-dashed border-amber-300 bg-amber-50/50 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <span className="text-amber-900">
              Belum ada mata pelajaran aktif di sekolah ini. Tambahkan daftar mata pelajaran terlebih dahulu agar dapat ditugaskan ke guru.
            </span>
            <button
              type="button"
              onClick={onOpenSubjectModal}
              className="px-3 py-1.5 font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900 whitespace-nowrap shrink-0"
            >
              Atur Mata Pelajaran
            </button>
          </div>
        ) : null}

        {teacherMembers.length === 0 ? (
          <div className="p-5 border border-dashed border-slate-300 rounded-lg text-xs text-slate-500 text-center space-y-1">
            <p className="font-medium text-slate-700">Belum ada guru biasa yang masuk ke aplikasi.</p>
            <p>
              Saat guru login menggunakan akun Google mereka, akun mereka otomatis masuk dan muncul di sini untuk Anda tetapkan mata pelajaran tanggung jawabnya.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {teacherMembers.map((m) => {
              const draft = getDraftForMember(m);
              const isDirty =
                draft.subjects.slice().sort().join(',') !==
                  m.assignedSubjectIds.slice().sort().join(',') ||
                draft.rombels.slice().sort().join(',') !==
                  m.assignedRombels.slice().sort().join(',');
              const isSaving = savingMemberUid === m.uid;

              return (
                <div
                  key={m.uid}
                  className="border border-slate-200 rounded-xl p-4 bg-slate-50/40 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                          {m.displayName}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                            m.assignedSubjectIds.length > 0
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border border-amber-200'
                          }`}
                        >
                          {m.assignedSubjectIds.length > 0
                            ? `${m.assignedSubjectIds.length} Mapel Ditugaskan`
                            : 'Belum Ada Mapel'}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600 mt-0.5 truncate">
                        {m.email ? `${m.email} · ` : ''}
                        <span className="font-mono text-[11px] text-slate-400">UID: {m.uid}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={!isDirty || isSaving}
                        onClick={() => void handleSaveMemberAssignment(m)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                          isDirty
                            ? 'bg-sky-800 text-white hover:bg-sky-900'
                            : 'bg-white text-slate-400 border border-slate-200 cursor-default'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        {isSaving
                          ? 'Menyimpan...'
                          : isDirty
                            ? 'Simpan Tanggung Jawab'
                            : 'Tersimpan'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDeleteMember(m)}
                        aria-label={`Hapus guru ${m.displayName}`}
                        className="p-1.5 text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  {pendingDeleteMember?.uid === m.uid && (
                    <div
                      role="alertdialog"
                      className="bg-rose-50 border border-rose-300 rounded-lg p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <span className="text-rose-950">
                        Yakin ingin menghapus akun guru <span className="font-bold">{m.displayName}</span> dari daftar?
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPendingDeleteMember(null)}
                          className="px-2.5 py-1 font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const target = pendingDeleteMember;
                            setPendingDeleteMember(null);
                            await onRemoveSchoolMember(target.uid);
                            setMemberStatus(`Akun guru ${target.displayName} berhasil dihapus.`);
                          }}
                          className="px-2.5 py-1 font-medium text-white bg-rose-700 rounded hover:bg-rose-800"
                        >
                          Ya, Hapus
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Pilih Mapel Tanggung Jawab */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-700 flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-sky-800" aria-hidden="true" />
                      Mata Pelajaran Tanggung Jawab:
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {subjects.map((sub) => {
                        const checked = draft.subjects.includes(sub.id);
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => toggleMemberSubject(m, sub.id)}
                            className={`px-2.5 py-1 text-xs rounded-lg border transition-colors ${
                              checked
                                ? 'bg-sky-800 text-white border-sky-800 font-medium'
                                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                            }`}
                          >
                            {sub.code} — {sub.shortName}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Opsional: Batasi Kelas / Rombel */}
                  {poolRombels.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-medium text-slate-600">
                        Batas Kelas / Rombel (opsional — kosongkan agar mencakup semua kelas pada mapel di atas):
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {poolRombels.map((r) => {
                          const checked = draft.rombels.includes(r);
                          return (
                            <button
                              key={r}
                              type="button"
                              onClick={() => toggleMemberRombel(m, r)}
                              className={`px-2 py-0.5 text-[11px] font-mono rounded border transition-colors ${
                                checked
                                  ? 'bg-emerald-700 text-white border-emerald-700 font-semibold'
                                  : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                              }`}
                            >
                              {r}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </AnimatedSection>

      {/* Bagian 2: Leger & Editor Semua Nilai (Lintas Mapel) */}
      <AnimatedSection delay={0.08} className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base sm:text-[17px] font-semibold text-slate-900 leading-snug">
              Leger Semua Nilai Lintas Mata Pelajaran
            </h2>
            <p className="text-xs sm:text-[13px] text-slate-500 mt-0.5 leading-relaxed">
              Sekolah: <span className="font-medium text-slate-800">{schoolName}</span> · Klik sel nilai mana pun untuk melihat atau mengedit seluruh komponen nilai (Absensi, Keaktifan, Sikap, TP, SLM, dan SAS).
            </p>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full lg:w-auto">
            <select
              aria-label="Filter Rombel Admin"
              value={rombelFilter}
              onChange={(e) => setRombelFilter(e.target.value as RombelId | 'ALL')}
              className="w-full sm:w-auto h-10 sm:h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
            >
              <option value="ALL">Semua Rombel ({allRombels.length})</option>
              {allRombels.map((r) => (
                <option key={r} value={r}>
                  Kelas {r}
                </option>
              ))}
            </select>

            <select
              aria-label="Semester Admin"
              value={selectedSemester}
              onChange={(e) => onChangeSemester(e.target.value as Semester)}
              className="w-full sm:w-auto h-10 sm:h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
            >
              <option value="1">Semester 1</option>
              <option value="2">Semester 2</option>
            </select>

            <div className="relative col-span-2 sm:w-52">
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari murid / NIS / kelas..."
                aria-label="Cari murid di panel admin"
                className="w-full h-10 sm:h-9 pl-8 pr-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
              />
            </div>
          </div>
        </div>

        {/* Ringkasan Angka Leger */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-3 px-4 bg-slate-50 border border-slate-200 rounded-lg text-xs">
          <div>
            <div className="text-slate-500">Siswa Ditampilkan</div>
            <div className="text-base font-semibold text-slate-900 tabular-nums mt-0.5">
              {ledgerStats.totalStudents} Siswa
            </div>
          </div>
          <div>
            <div className="text-slate-500">Mata Pelajaran Aktif</div>
            <div className="text-base font-semibold text-slate-900 tabular-nums mt-0.5">
              {subjects.length} Mapel
            </div>
          </div>
          <div>
            <div className="text-slate-500">Nilai Terisi</div>
            <div className="text-base font-semibold text-sky-800 tabular-nums mt-0.5">
              {ledgerStats.gradedCells} / {ledgerStats.totalCells}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Rata-rata Nilai Akhir</div>
            <div className="text-base font-semibold text-emerald-700 tabular-nums mt-0.5">
              {ledgerStats.avgAll !== null ? ledgerStats.avgAll : '—'}
            </div>
          </div>
        </div>

        {/* Inline Quick Grade Editor */}
        <AnimatedBanner
          show={Boolean(activeEditBundle)}
          bannerKey={`inline-editor-${activeEditBundle?.student.id || 'none'}-${activeEditBundle?.cell.subject.id || 'none'}`}
        >
          {activeEditBundle && (
            <AdminInlineGradeEditor
              student={activeEditBundle.student}
              cell={activeEditBundle.cell}
              config={config}
              onChange={onUpdateGrade}
              onClose={() => setEditingTarget(null)}
              onOpenFullSheet={() =>
                onOpenInGradebook(activeEditBundle.student.rombel, activeEditBundle.cell.subject.id)
              }
            />
          )}
        </AnimatedBanner>

        {students.length === 0 || subjects.length === 0 ? (
          <div className="py-10 px-6 text-center border border-dashed border-slate-300 rounded-xl bg-slate-50/50 space-y-3">
            <p className="text-sm font-semibold text-slate-800">
              {students.length === 0
                ? 'Ruang Kerja Ini Belum Memiliki Data Siswa'
                : 'Ruang Kerja Ini Belum Memiliki Mata Pelajaran'}
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Tambahkan atau impor data siswa serta atur daftar mata pelajaran untuk mulai mengelola nilai pada ruang kerja ini.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={onOpenSettings}
                className="px-3.5 py-2 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900"
              >
                Kelola Data Siswa
              </button>
              <button
                type="button"
                onClick={onOpenSubjectModal}
                className="px-3.5 py-2 text-xs font-medium text-sky-900 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100"
              >
                Atur Mata Pelajaran
              </button>
            </div>
          </div>
        ) : (
          <div className="border border-slate-200 rounded-lg overflow-x-auto max-h-[520px] overflow-y-auto">
            <table className="w-full border-collapse text-xs">
              <thead className="bg-slate-100 border-b border-slate-200 text-slate-700 sticky top-0 z-10">
                <tr>
                  <th className="px-2.5 py-2 text-center w-10 border-r border-slate-200">No</th>
                  <th className="px-2.5 py-2 text-left border-r border-slate-200 whitespace-nowrap">
                    Kelas
                  </th>
                  <th className="px-3 py-2 text-left border-r border-slate-200 min-w-[180px]">
                    Nama Siswa
                  </th>
                  {subjects.map((sub) => (
                    <th
                      key={sub.id}
                      className="px-2 py-2 text-center border-r border-slate-200 min-w-[78px]"
                      title={`${sub.code} — ${sub.name}`}
                    >
                      <div className="font-semibold text-slate-900">{sub.code}</div>
                      <div className="text-[10px] font-normal text-slate-500 truncate max-w-[76px]">
                        {sub.shortName}
                      </div>
                    </th>
                  ))}
                  <th className="px-2.5 py-2 text-center font-semibold bg-slate-200/60 text-slate-900 whitespace-nowrap">
                    Rata-rata
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {ledgerRows.length === 0 ? (
                  <tr>
                    <td colSpan={subjects.length + 4} className="px-4 py-8 text-center text-slate-500">
                      Tidak ada siswa yang sesuai dengan filter saat ini.
                    </td>
                  </tr>
                ) : (
                  ledgerRows.map((row, idx) => (
                    <tr key={row.student.id} className="hover:bg-slate-50/70">
                      <td className="px-2.5 py-2 text-center font-mono tabular-nums text-slate-500 border-r border-slate-200">
                        {idx + 1}
                      </td>
                      <td className="px-2.5 py-2 font-mono font-semibold text-slate-700 border-r border-slate-200 whitespace-nowrap">
                        {row.student.rombel}
                      </td>
                      <td className="px-3 py-2 border-r border-slate-200">
                        <div className="font-medium text-slate-900">{row.student.name}</div>
                        <div className="text-[11px] font-mono text-slate-500">{row.student.nis}</div>
                      </td>
                      {row.cells.map((cell) => {
                        const isEditing =
                          editingTarget?.studentId === row.student.id &&
                          editingTarget?.subjectId === cell.subject.id;
                        const score = cell.summary.nilaiRapor;
                        const kode = cell.summary.predikat.kode;
                        return (
                          <td
                            key={cell.subject.id}
                            className="p-1 text-center border-r border-slate-200"
                          >
                            <button
                              type="button"
                              onClick={() => handleOpenCellEditor(row.student, cell)}
                              aria-label={`Edit nilai ${cell.subject.name} untuk ${row.student.name}`}
                              className={`w-full py-1 px-1.5 rounded font-mono tabular-nums transition-colors ${
                                isEditing
                                  ? 'bg-sky-800 text-white font-bold'
                                  : score !== null
                                    ? 'bg-emerald-50/80 text-slate-900 hover:bg-sky-50 border border-emerald-200/80'
                                    : cell.isAssignedToRombel
                                      ? 'bg-white text-slate-400 hover:bg-sky-50 hover:text-sky-900 border border-slate-200'
                                      : 'bg-slate-50 text-slate-300 hover:bg-sky-50 hover:text-sky-900 border border-dashed border-slate-200'
                              }`}
                              title={
                                cell.isAssignedToRombel
                                  ? `Klik untuk edit nilai ${cell.subject.name}`
                                  : `Di luar pemetaan rombel default — Admin tetap dapat edit`
                              }
                            >
                              {score !== null ? (
                                <span>
                                  {score}{' '}
                                  <span
                                    className={`text-[10px] ${
                                      isEditing ? 'text-sky-100' : 'text-sky-800 font-semibold'
                                    }`}
                                  >
                                    {kode}
                                  </span>
                                </span>
                              ) : (
                                '—'
                              )}
                            </button>
                          </td>
                        );
                      })}
                      <td className="px-2.5 py-2 text-center font-mono tabular-nums font-bold text-slate-900 bg-slate-50">
                        {row.averageFinal ?? '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </AnimatedSection>

      {/* Bagian 3: Daftar & Pengaturan Akses Admin Tambahan */}
      <AnimatedSection delay={0.14} className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
            <Users className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-[17px] font-semibold text-slate-900 leading-snug">
              Kelola Akun Admin
            </h2>
            <p className="text-xs sm:text-[13px] text-slate-500 mt-0.5 leading-relaxed">
              Akun Admin dapat melihat dan mengedit seluruh nilai pada semua ruang kerja sekolah yang tersinkron di Firestore.
            </p>
          </div>
        </div>

        {adminFormStatus && (
          <div
            role="status"
            className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-3.5 py-2 rounded-lg text-xs font-medium"
          >
            {adminFormStatus}
          </div>
        )}
        {adminFormError && (
          <div
            role="alert"
            className="bg-rose-50 border border-rose-200 text-rose-900 px-3.5 py-2 rounded-lg text-xs font-medium"
          >
            {adminFormError}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-6 border border-slate-200 rounded-lg divide-y divide-slate-200 text-xs">
            <div className="px-3.5 py-2.5 bg-slate-50 flex items-center justify-between">
              <div>
                <div className="font-semibold text-slate-900">Admin Utama (Terverifikasi)</div>
                <div className="text-slate-600">{currentUserEmail}</div>
              </div>
              <span className="font-mono text-[11px] text-emerald-700 font-semibold">Aktif</span>
            </div>
            {adminUsers.map((adm) => (
              <div key={adm.uid} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 truncate">{adm.displayName}</div>
                  <div className="text-slate-600 truncate">{adm.email}</div>
                  <div className="text-[11px] font-mono text-slate-400 truncate">UID: {adm.uid}</div>
                </div>
                {adm.uid !== currentUserUid && (
                  <button
                    type="button"
                    onClick={() => setPendingDeleteAdmin(adm)}
                    aria-label={`Cabut akses admin ${adm.email}`}
                    className="p-1.5 text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded transition-colors shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
            {pendingDeleteAdmin && (
              <div
                role="alertdialog"
                className="px-3.5 py-2.5 bg-rose-50 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <span className="text-rose-950">
                  Yakin cabut akses Admin untuk <span className="font-bold">{pendingDeleteAdmin.email}</span>?
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingDeleteAdmin(null)}
                    className="px-2.5 py-1 font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const target = pendingDeleteAdmin;
                      setPendingDeleteAdmin(null);
                      await onRemoveAdminUser(target.uid);
                      setAdminFormStatus(`Akses Admin ${target.email} telah dicabut.`);
                    }}
                    className="px-2.5 py-1 font-medium text-white bg-rose-700 rounded hover:bg-rose-800"
                  >
                    Ya, Cabut
                  </button>
                </div>
              </div>
            )}
          </div>

          <form
            onSubmit={handleAdminSubmit}
            className="lg:col-span-6 bg-slate-50/70 border border-slate-200 rounded-lg p-4 space-y-3 text-xs"
          >
            <div className="font-semibold text-slate-800">Tambah Admin Tambahan (via UID Firebase)</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="admin-uid-input" className="block text-slate-600 mb-1">
                  UID Pengguna Firebase
                </label>
                <input
                  id="admin-uid-input"
                  type="text"
                  value={newAdminUid}
                  onChange={(e) => setNewAdminUid(e.target.value)}
                  placeholder="Salin UID akun guru..."
                  className="w-full h-9 px-3 font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                />
              </div>
              <div>
                <label htmlFor="admin-email-input" className="block text-slate-600 mb-1">
                  Email Google
                </label>
                <input
                  id="admin-email-input"
                  type="email"
                  value={newAdminEmail}
                  onChange={(e) => setNewAdminEmail(e.target.value)}
                  placeholder="admin@sekolah.sch.id"
                  className="w-full h-9 px-3 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                />
              </div>
            </div>
            <div>
              <label htmlFor="admin-name-input" className="block text-slate-600 mb-1">
                Nama Lengkap Admin
              </label>
              <input
                id="admin-name-input"
                type="text"
                value={newAdminName}
                onChange={(e) => setNewAdminName(e.target.value)}
                placeholder="Nama pengelola / kepala sekolah"
                className="w-full h-9 px-3 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
              />
            </div>
            <button
              type="submit"
              disabled={isSavingAdmin}
              className="w-full sm:w-auto min-h-[40px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900 disabled:opacity-50"
            >
              <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
              {isSavingAdmin ? 'Menyimpan...' : 'Simpan Akses Admin'}
            </button>
          </form>
        </div>
      </AnimatedSection>
    </div>
  );
};

interface AdminInlineGradeEditorProps {
  student: Student;
  cell: AdminLedgerCell;
  config: GradingConfig;
  onChange: (updated: StudentSubjectGrade) => void;
  onClose: () => void;
  onOpenFullSheet: () => void;
}

const AdminInlineGradeEditor: React.FC<AdminInlineGradeEditorProps> = ({
  student,
  cell,
  config,
  onChange,
  onClose,
  onOpenFullSheet,
}) => {
  const resolved = resolveSubjectForRombel(cell.subject, student.rombel);
  const tpKeys = getTpKeys(resolved.tpCount);
  const tpKktpCounts = normalizeTpKktpCounts(resolved.tpKktpCounts, tpKeys.length);
  const slmKeys = getSlmKeys(resolved.slmCount);
  const [draftRecord, setDraftRecord] = useState<StudentSubjectGrade>(cell.record);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [editorSaved, setEditorSaved] = useState<string | null>(null);

  useEffect(() => {
    setDraftRecord(cell.record);
    setEditorError(null);
    setEditorSaved(null);
  }, [cell.record]);

  const record = draftRecord;
  const summary = computeGradeSummary(student.name, resolved, record, config);

  const updateAtt = (field: 'sakit' | 'ijin' | 'alfa', raw: string) => {
    if (raw !== '') {
      const n = Number(raw);
      if (Number.isNaN(n) || n < 0 || n > 365 || !Number.isInteger(n)) {
        setEditorError(`Absensi ${field} harus bilangan bulat 0–365.`);
        return;
      }
    }
    setEditorError(null);
    setEditorSaved(null);
    const val = raw === '' ? 0 : clampAttendanceCount(Number(raw));
    setDraftRecord({
      ...record,
      attendance: { ...record.attendance, [field]: val },
    });
  };

  const updatePart = (field: 'keaktifan' | 'sikap', raw: string) => {
    if (raw !== '') {
      const n = Number(raw);
      if (Number.isNaN(n) || n < 0 || n > 100 || !Number.isInteger(n)) {
        setEditorError(`Nilai ${field} harus bilangan bulat 0–100.`);
        return;
      }
    }
    setEditorError(null);
    setEditorSaved(null);
    const val = raw === '' ? null : clampScore(Number(raw));
    setDraftRecord({
      ...record,
      participation: {
        ...(record.participation || { keaktifan: null, sikap: null }),
        [field]: val,
      },
    });
  };

  const updateKktp = (field: `tp${number}`, kktpIdx: number, kktpCount: number, raw: string) => {
    if (raw !== '') {
      const n = Number(raw);
      if (Number.isNaN(n) || n < 0 || n > 100 || !Number.isInteger(n)) {
        setEditorError(
          `Nilai ${field.toUpperCase()} KKTP ${kktpIdx + 1} harus bilangan bulat 0–100.`,
        );
        return;
      }
    }
    setEditorError(null);
    setEditorSaved(null);
    const val = raw === '' ? null : clampScore(Number(raw));
    const next = applyKktpScoreUpdate(record, field, kktpIdx, kktpCount, val);
    setDraftRecord({
      ...record,
      formative: next.formative,
      kktpScores: next.kktpScores,
    });
  };

  const updateSlm = (field: `slm${number}` | 'sas', raw: string) => {
    if (raw !== '') {
      const n = Number(raw);
      if (Number.isNaN(n) || n < 0 || n > 100 || !Number.isInteger(n)) {
        setEditorError(`Nilai ${field.toUpperCase()} harus bilangan bulat 0–100.`);
        return;
      }
    }
    setEditorError(null);
    setEditorSaved(null);
    const val = raw === '' ? null : clampScore(Number(raw));
    setDraftRecord({
      ...record,
      summative: { ...record.summative, [field]: val },
    });
  };

  const handleSaveInline = () => {
    if ((record.customDescription || '').length > 500) {
      setEditorError('Deskripsi kustom maksimal 500 karakter.');
      return;
    }
    setEditorError(null);
    onChange(record);
    setEditorSaved(`Nilai ${student.name} (${cell.subject.code}) berhasil divalidasi & disimpan.`);
  };

  return (
    <div
      data-testid="admin-inline-grade-editor"
      className="bg-sky-50/50 border border-sky-300 rounded-xl p-4 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-sky-200/80">
        <div>
          <div className="text-xs font-semibold text-sky-900">
            Editor Nilai Admin · Kelas {student.rombel} · {cell.subject.code} — {cell.subject.name}
          </div>
          <div className="text-sm font-bold text-slate-900 mt-0.5">
            {student.name} <span className="font-mono font-normal text-xs text-slate-500">({student.nis})</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="px-3 py-1.5 bg-white border border-sky-200 rounded-lg text-xs font-mono tabular-nums">
            Nilai Akhir: <span className="font-bold text-sky-900">{summary.nilaiRapor ?? '—'}</span>{' '}
            <span className="font-semibold text-emerald-700">({summary.predikat.kode})</span>
          </div>
          <button
            type="button"
            onClick={onOpenFullSheet}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-sky-900 bg-white border border-sky-300 rounded-lg hover:bg-sky-50"
          >
            Buka di Input Nilai
            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            Tutup Editor
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        {/* Absensi & Sikap */}
        <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2.5">
          <div className="font-semibold text-slate-800">Kehadiran, Keaktifan &amp; Sikap</div>
          <div className="grid grid-cols-3 gap-2">
            {(['sakit', 'ijin', 'alfa'] as const).map((field) => (
              <div key={field}>
                <label className="block text-[11px] text-slate-500 capitalize mb-1">{field}</label>
                <input
                  type="number"
                  min={0}
                  max={365}
                  value={record.attendance[field]}
                  onChange={(e) => updateAtt(field, e.target.value)}
                  className="w-full h-8 px-2 text-center font-mono tabular-nums bg-white border border-slate-300 rounded"
                />
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Keaktifan</label>
              <input
                type="number"
                min={0}
                max={100}
                placeholder="-"
                value={record.participation?.keaktifan ?? ''}
                onChange={(e) => updatePart('keaktifan', e.target.value)}
                className="w-full h-8 px-2 text-center font-mono tabular-nums bg-white border border-slate-300 rounded"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Sikap</label>
              <input
                type="number"
                min={0}
                max={100}
                placeholder="-"
                value={record.participation?.sikap ?? ''}
                onChange={(e) => updatePart('sikap', e.target.value)}
                className="w-full h-8 px-2 text-center font-mono tabular-nums bg-white border border-slate-300 rounded"
              />
            </div>
          </div>
        </div>

        {/* Asesmen Formatif (TP & KKTP) */}
        <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-800">Asesmen Formatif ({resolved.tpCount} TP)</span>
            <span className="font-mono text-sky-800 font-semibold">Rata: {summary.rataFormatif ?? '—'}</span>
          </div>
          <div className="space-y-2">
            {tpKeys.map((field, idx) => {
              const count = tpKktpCounts[idx] ?? 1;
              const kktpVals = getKktpScoresForTp(record, field, count);
              const tpAvg = calculateAverage(kktpVals);
              return (
                <div key={field} className="bg-slate-50/70 border border-slate-200/80 rounded p-2">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[11px] font-semibold text-slate-700">
                      TP {idx + 1} ({count} KKTP)
                    </span>
                    {count > 1 && (
                      <span className="text-[11px] font-mono text-sky-800 font-semibold">
                        Rata TP: {tpAvg ?? '—'}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {kktpVals.map((val, kIdx) => (
                      <div key={kIdx}>
                        <label className="block text-[10px] text-slate-500 mb-0.5">
                          KKTP {kIdx + 1}
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          placeholder="-"
                          value={val ?? ''}
                          aria-label={`TP ${idx + 1} KKTP ${kIdx + 1} - ${student.name}`}
                          onChange={(e) => updateKktp(field, kIdx, count, e.target.value)}
                          className="w-full h-7 px-1 text-center font-mono tabular-nums text-xs bg-white border border-slate-300 rounded"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Asesmen Sumatif & SAS */}
        <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-800">Sumatif ({resolved.slmCount} SLM) &amp; SAS</span>
            <span className="font-mono text-teal-800 font-semibold">Rata: {summary.rataSumatif ?? '—'}</span>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {slmKeys.map((field, idx) => (
              <div key={field}>
                <label className="block text-[11px] text-slate-500 mb-1">SLM {idx + 1}</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  placeholder="-"
                  value={record.summative[field] ?? ''}
                  onChange={(e) => updateSlm(field, e.target.value)}
                  className="w-full h-8 px-1.5 text-center font-mono tabular-nums bg-white border border-slate-300 rounded"
                />
              </div>
            ))}
            <div>
              <label className="block text-[11px] font-semibold text-indigo-800 mb-1">SAS</label>
              <input
                type="number"
                min={0}
                max={100}
                placeholder="-"
                value={record.summative.sas ?? ''}
                onChange={(e) => updateSlm('sas', e.target.value)}
                className="w-full h-8 px-1.5 text-center font-mono tabular-nums bg-indigo-50/40 border border-indigo-300 rounded"
              />
            </div>
          </div>
        </div>
      </div>

      <div>
        <label htmlFor="admin-custom-desc" className="block text-[11px] font-medium text-slate-600 mb-1">
          Deskripsi Capaian Kompetensi Kustom (Opsional)
        </label>
        <input
          id="admin-custom-desc"
          type="text"
          maxLength={500}
          value={record.customDescription || ''}
          placeholder={summary.deskripsi}
          onChange={(e) => {
            setEditorSaved(null);
            setDraftRecord({
              ...record,
              customDescription: e.target.value,
            });
          }}
          className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
        />
      </div>
      {editorError && (
        <div role="alert" className="text-xs font-medium text-rose-800 bg-rose-50 border border-rose-200 px-3 py-2 rounded-lg">
          {editorError}
        </div>
      )}
      {editorSaved && (
        <div role="status" className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-lg">
          {editorSaved}
        </div>
      )}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={handleSaveInline}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
        >
          <Save className="w-3.5 h-3.5" aria-hidden="true" />
          Simpan Nilai
        </button>
      </div>
    </div>
  );
};
