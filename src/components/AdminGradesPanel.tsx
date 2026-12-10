import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import type {
  AdminUserRecord,
  GradingConfig,
  RombelId,
  SchoolWorkspaceSummary,
  Semester,
  Student,
  StudentSubjectGrade,
  SubjectInfo,
} from '../types/rapor';
import {
  buildAdminLedgerRows,
  clampAttendanceCount,
  clampScore,
  computeGradeSummary,
  getEffectiveAdminRombels,
  getSlmKeys,
  getTpKeys,
  resolveSubjectForRombel,
  type AdminLedgerCell,
} from '../utils/grading';

interface AdminGradesPanelProps {
  currentUserUid: string;
  currentUserEmail: string;
  activeSchoolId: string;
  cloudSchools: SchoolWorkspaceSummary[];
  isSwitchingSchool: boolean;
  adminUsers: AdminUserRecord[];
  students: Student[];
  subjects: SubjectInfo[];
  grades: Record<string, StudentSubjectGrade>;
  config: GradingConfig;
  selectedSemester: Semester;
  onChangeSemester: (semester: Semester) => void;
  onSwitchSchool: (schoolId: string) => void;
  onRefreshSchools: () => void;
  onUpdateGrade: (updated: StudentSubjectGrade) => void;
  onOpenInGradebook: (rombel: RombelId, subjectId: string) => void;
  onOpenSubjectModal: () => void;
  onOpenSettings: () => void;
  onAddAdminUser: (uid: string, email: string, displayName: string) => Promise<void>;
  onRemoveAdminUser: (uid: string) => Promise<void>;
}

export const AdminGradesPanel: React.FC<AdminGradesPanelProps> = ({
  currentUserUid,
  currentUserEmail,
  activeSchoolId,
  cloudSchools,
  isSwitchingSchool,
  adminUsers,
  students,
  subjects,
  grades,
  config,
  selectedSemester,
  onChangeSemester,
  onSwitchSchool,
  onRefreshSchools,
  onUpdateGrade,
  onOpenInGradebook,
  onOpenSubjectModal,
  onOpenSettings,
  onAddAdminUser,
  onRemoveAdminUser,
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

  const activeWorkspaceMeta = useMemo(
    () => cloudSchools.find((s) => s.schoolId === activeSchoolId) || null,
    [cloudSchools, activeSchoolId],
  );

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

  return (
    <div className="space-y-5">
      {/* Bagian 1: Workspace Akun Sekolah / Guru di Firestore */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-sky-800 text-white flex items-center justify-center shrink-0 mt-0.5">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Panel Admin — Ruang Kerja Sekolah &amp; Akun Guru
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Login sebagai Admin ({currentUserEmail}). Pilih ruang kerja akun untuk melihat dan mengedit seluruh nilai, siswa, dan mata pelajaran.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onRefreshSchools}
            disabled={isSwitchingSchool}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSwitchingSchool ? 'animate-spin' : ''}`} aria-hidden="true" />
            Muat Ulang Daftar Akun
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {cloudSchools.length === 0 ? (
            <div className="sm:col-span-2 lg:col-span-3 p-4 border border-dashed border-slate-300 rounded-lg text-xs text-slate-500 text-center">
              Belum ada ruang kerja sekolah tersinkron di Firestore selain ruang kerja aktif saat ini.
            </div>
          ) : (
            cloudSchools.map((ws) => {
              const isActive = ws.schoolId === activeSchoolId;
              const isOwn = ws.schoolId === currentUserUid;
              return (
                <div
                  key={ws.schoolId}
                  className={`p-3.5 rounded-xl border transition-colors flex flex-col justify-between gap-3 ${
                    isActive
                      ? 'bg-sky-50/70 border-sky-700'
                      : 'bg-slate-50/40 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 truncate">
                        {ws.schoolName}
                      </span>
                      {isActive && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-800 shrink-0">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Aktif
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-600 truncate">
                      {ws.ownerName || (isOwn ? 'Akun Admin Utama' : 'Akun Guru')}
                      {ws.ownerEmail ? ` · ${ws.ownerEmail}` : ''}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 truncate">
                      TA {ws.academicYear} · ID: {ws.schoolId}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isActive || isSwitchingSchool}
                    onClick={() => onSwitchSchool(ws.schoolId)}
                    className={`w-full py-1.5 px-3 text-xs font-medium rounded-lg transition-colors ${
                      isActive
                        ? 'bg-sky-800 text-white opacity-90 cursor-default'
                        : 'bg-white text-sky-900 border border-sky-300 hover:bg-sky-50'
                    }`}
                  >
                    {isActive
                      ? 'Sedang Dibuka'
                      : isSwitchingSchool
                        ? 'Memuat...'
                        : 'Lihat & Edit Nilai Akun Ini'}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Bagian 2: Leger & Editor Semua Nilai (Lintas Mapel) */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Leger Semua Nilai Lintas Mata Pelajaran
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Ruang kerja: <span className="font-medium text-slate-800">{activeWorkspaceMeta?.schoolName || 'Ruang Kerja Aktif'}</span> · Klik sel nilai mana pun untuk mengedit seluruh komponen nilai (Absensi, Keaktifan, Sikap, TP, SLM, dan SAS).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter Rombel Admin"
              value={rombelFilter}
              onChange={(e) => setRombelFilter(e.target.value as RombelId | 'ALL')}
              className="h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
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
              className="h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
            >
              <option value="1">Semester 1</option>
              <option value="2">Semester 2</option>
            </select>

            <div className="relative w-52">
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
                className="w-full h-9 pl-8 pr-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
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
                Kelola Siswa &amp; Pengaturan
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
      </section>

      {/* Bagian 3: Daftar & Pengaturan Akses Admin Tambahan */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
            <Users className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Kelola Akun Admin
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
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
                    onClick={() => void onRemoveAdminUser(adm.uid)}
                    aria-label={`Cabut akses admin ${adm.email}`}
                    className="p-1.5 text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded transition-colors shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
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
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900 disabled:opacity-50"
            >
              <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
              {isSavingAdmin ? 'Menyimpan...' : 'Simpan Akses Admin'}
            </button>
          </form>
        </div>
      </section>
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
  const slmKeys = getSlmKeys(resolved.slmCount);
  const record = cell.record;
  const summary = computeGradeSummary(student.name, resolved, record, config);

  const updateAtt = (field: 'sakit' | 'ijin' | 'alfa', raw: string) => {
    const val = raw === '' ? 0 : clampAttendanceCount(Number(raw));
    onChange({
      ...record,
      attendance: { ...record.attendance, [field]: val },
    });
  };

  const updatePart = (field: 'keaktifan' | 'sikap', raw: string) => {
    const val = raw === '' ? null : clampScore(Number(raw));
    onChange({
      ...record,
      participation: {
        ...(record.participation || { keaktifan: null, sikap: null }),
        [field]: val,
      },
    });
  };

  const updateTp = (field: `tp${number}`, raw: string) => {
    const val = raw === '' ? null : clampScore(Number(raw));
    onChange({
      ...record,
      formative: { ...record.formative, [field]: val },
    });
  };

  const updateSlm = (field: `slm${number}` | 'sas', raw: string) => {
    const val = raw === '' ? null : clampScore(Number(raw));
    onChange({
      ...record,
      summative: { ...record.summative, [field]: val },
    });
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

        {/* Asesmen Formatif (TP) */}
        <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-800">Asesmen Formatif ({resolved.tpCount} TP)</span>
            <span className="font-mono text-sky-800 font-semibold">Rata: {summary.rataFormatif ?? '—'}</span>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {tpKeys.map((field, idx) => (
              <div key={field}>
                <label className="block text-[11px] text-slate-500 mb-1">TP {idx + 1}</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  placeholder="-"
                  value={record.formative[field] ?? ''}
                  onChange={(e) => updateTp(field, e.target.value)}
                  className="w-full h-8 px-1.5 text-center font-mono tabular-nums bg-white border border-slate-300 rounded"
                />
              </div>
            ))}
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
          onChange={(e) =>
            onChange({
              ...record,
              customDescription: e.target.value,
            })
          }
          className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
        />
      </div>
    </div>
  );
};
