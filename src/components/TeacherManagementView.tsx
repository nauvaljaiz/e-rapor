import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  Check,
  GraduationCap,
  Layers,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Trash2,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import { ConfirmModal } from './ConfirmModal';
import { AnimatedBanner, AnimatedSection } from './MotionPrimitives';
import type {
  GradeLevel,
  RombelId,
  SchoolMemberRecord,
  Student,
  SubjectInfo,
} from '../types/rapor';
import {
  compareRombelIds,
  formatSubjectRombelsSummary,
  getEffectiveAdminRombels,
} from '../utils/grading';
import { isBootstrappedAdminEmail } from '../services/raporStorage';
import { notifyError, notifySuccess } from '../utils/notifications';

type MemberFilter = 'all' | 'unassigned' | 'assigned';
type DetailSectionTab = 'subjects' | 'rombels';

interface TeacherManagementViewProps {
  currentUserEmail: string;
  schoolName: string;
  schoolRombels: RombelId[];
  isRefreshingMembers: boolean;
  schoolMembers: SchoolMemberRecord[];
  adminUids?: string[];
  students: Student[];
  subjects: SubjectInfo[];
  onRefreshMembers: () => void;
  onOpenSubjectModal: () => void;
  onOpenAdminPanel: () => void;
  onUpdateTeacherAssignment: (
    memberUid: string,
    assignedSubjectIds: string[],
    assignedRombels: RombelId[],
  ) => Promise<void>;
  onRemoveSchoolMember: (uid: string) => Promise<void>;
}

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'GR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export const TeacherManagementView: React.FC<TeacherManagementViewProps> = ({
  currentUserEmail,
  schoolName,
  schoolRombels,
  isRefreshingMembers,
  schoolMembers,
  adminUids,
  students,
  subjects,
  onRefreshMembers,
  onOpenSubjectModal,
  onOpenAdminPanel,
  onUpdateTeacherAssignment,
  onRemoveSchoolMember,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<MemberFilter>('all');
  const [detailTab, setDetailTab] = useState<DetailSectionTab>('subjects');
  const [selectedUid, setSelectedUid] = useState<string>('');
  const [memberDrafts, setMemberDrafts] = useState<
    Record<string, { subjects: string[]; rombels: RombelId[] }>
  >({});
  const [savingMemberUid, setSavingMemberUid] = useState<string | null>(null);
  const [memberStatus, setMemberStatus] = useState<string | null>(null);
  const [memberError, setMemberError] = useState<string | null>(null);
  const [pendingSaveMember, setPendingSaveMember] = useState<SchoolMemberRecord | null>(null);
  const [pendingDeleteMember, setPendingDeleteMember] = useState<SchoolMemberRecord | null>(null);
  const [isDeletingMember, setIsDeletingMember] = useState(false);

  const teacherMembers = useMemo(() => {
    const verifiedAdminSet = new Set(adminUids || []);
    return schoolMembers
      .filter((m) => {
        if (isBootstrappedAdminEmail(m.email)) return false;
        if (verifiedAdminSet.has(m.uid)) return false;
        if (adminUids === undefined && m.role === 'admin') return false;
        return true;
      })
      .slice()
      .sort((a, b) => a.displayName.localeCompare(b.displayName, 'id', { sensitivity: 'base' }));
  }, [schoolMembers, adminUids]);

  const allRombels = useMemo(
    () => getEffectiveAdminRombels(students, subjects),
    [students, subjects],
  );
  const poolRombels = useMemo(
    () => (schoolRombels.length > 0 ? schoolRombels : allRombels).slice().sort(compareRombelIds),
    [schoolRombels, allRombels],
  );

  const groupedRombels = useMemo(() => {
    const groups: Array<{ grade: GradeLevel; rombels: RombelId[] }> = [];
    for (const grade of [1, 2, 3, 4, 5, 6] as GradeLevel[]) {
      const items = poolRombels.filter((r) => Number(r.charAt(0)) === grade);
      if (items.length > 0) {
        groups.push({ grade, rombels: items });
      }
    }
    return groups;
  }, [poolRombels]);

  const authoredCountByUid = useMemo(() => {
    const map = new Map<string, number>();
    for (const sub of subjects) {
      if (sub.authorId) {
        map.set(sub.authorId, (map.get(sub.authorId) || 0) + 1);
      }
    }
    return map;
  }, [subjects]);

  const summaryStats = useMemo(() => {
    let assignedCount = 0;
    let unassignedCount = 0;
    for (const m of teacherMembers) {
      const hasAny =
        m.assignedSubjectIds.length > 0 || (authoredCountByUid.get(m.uid) || 0) > 0;
      if (hasAny) assignedCount++;
      else unassignedCount++;
    }
    return {
      total: teacherMembers.length,
      assigned: assignedCount,
      unassigned: unassignedCount,
      subjectsCount: subjects.length,
    };
  }, [teacherMembers, authoredCountByUid, subjects.length]);

  const filteredTeachers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return teacherMembers.filter((m) => {
      const hasAny =
        m.assignedSubjectIds.length > 0 || (authoredCountByUid.get(m.uid) || 0) > 0;
      if (statusFilter === 'assigned' && !hasAny) return false;
      if (statusFilter === 'unassigned' && hasAny) return false;
      if (!q) return true;
      return (
        m.displayName.toLowerCase().includes(q) ||
        (m.email && m.email.toLowerCase().includes(q)) ||
        m.uid.toLowerCase().includes(q)
      );
    });
  }, [teacherMembers, authoredCountByUid, statusFilter, searchQuery]);

  useEffect(() => {
    if (filteredTeachers.length === 0) {
      return;
    }
    if (!selectedUid || !filteredTeachers.some((t) => t.uid === selectedUid)) {
      setSelectedUid(filteredTeachers[0].uid);
    }
  }, [filteredTeachers, selectedUid]);

  const selectedMember = useMemo(
    () =>
      filteredTeachers.find((m) => m.uid === selectedUid) ||
      teacherMembers.find((m) => m.uid === selectedUid) ||
      filteredTeachers[0] ||
      null,
    [filteredTeachers, teacherMembers, selectedUid],
  );

  const getDraftForMember = (m: SchoolMemberRecord) => {
    return (
      memberDrafts[m.uid] || {
        subjects: m.assignedSubjectIds,
        rombels: m.assignedRombels,
      }
    );
  };

  const isMemberDirty = (m: SchoolMemberRecord) => {
    const draft = getDraftForMember(m);
    return (
      draft.subjects.slice().sort().join(',') !== m.assignedSubjectIds.slice().sort().join(',') ||
      draft.rombels.slice().sort().join(',') !== m.assignedRombels.slice().sort().join(',')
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
    setMemberError(null);
    setMemberStatus(null);
  };

  const setAllSubjectsForMember = (m: SchoolMemberRecord, selectAll: boolean) => {
    const current = getDraftForMember(m);
    setMemberDrafts((prev) => ({
      ...prev,
      [m.uid]: {
        ...current,
        subjects: selectAll ? subjects.map((s) => s.id) : [],
      },
    }));
    setMemberError(null);
    setMemberStatus(null);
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
    setMemberError(null);
    setMemberStatus(null);
  };

  const setAllRombelsForMember = (m: SchoolMemberRecord, selectAll: boolean) => {
    const current = getDraftForMember(m);
    setMemberDrafts((prev) => ({
      ...prev,
      [m.uid]: {
        ...current,
        rombels: selectAll ? [...poolRombels] : [],
      },
    }));
    setMemberError(null);
    setMemberStatus(null);
  };

  const resetMemberDraft = (uid: string) => {
    setMemberDrafts((prev) => {
      const next = { ...prev };
      delete next[uid];
      return next;
    });
    setMemberError(null);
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
      const msg = `Tanggung jawab mengajar untuk ${m.displayName} (${draft.subjects.length} mapel) berhasil disimpan ke cloud.`;
      setMemberStatus(msg);
      notifySuccess(msg);
      setPendingSaveMember(null);
    } catch {
      const msg = `Gagal menyimpan tanggung jawab mapel untuk ${m.displayName}.`;
      setMemberError(msg);
      notifyError(msg);
    } finally {
      setSavingMemberUid(null);
    }
  };

  const handleConfirmDeleteMember = async (target: SchoolMemberRecord) => {
    setIsDeletingMember(true);
    setMemberError(null);
    setMemberStatus(null);
    try {
      await onRemoveSchoolMember(target.uid);
      setPendingDeleteMember(null);
      resetMemberDraft(target.uid);
      const msg = `Akun guru ${target.displayName} berhasil dihapus dari daftar sekolah.`;
      setMemberStatus(msg);
      notifySuccess(msg);
    } catch {
      const msg = `Gagal menghapus akun guru ${target.displayName}.`;
      setMemberError(msg);
      notifyError(msg);
    } finally {
      setIsDeletingMember(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Utama */}
      <AnimatedSection delay={0.02} className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-sky-800 text-white flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
                  Kelola Guru &amp; Tanggung Jawab Mapel
                </h2>
                <span className="px-2 py-0.5 text-[11px] font-medium bg-sky-50 text-sky-900 border border-sky-200 rounded-md">
                  {schoolName}
                </span>
              </div>
              <p className="text-xs sm:text-[13px] text-slate-600 mt-0.5 leading-relaxed">
                Admin ({currentUserEmail}) · Setiap akun guru terhubung otomatis ke {students.length} data siswa sekolah. Pilih guru di sebelah kiri untuk mengatur mapel dan batasan kelasnya.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenAdminPanel}
              className="min-h-[40px] sm:min-h-[36px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-sky-900 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 whitespace-nowrap"
            >
              Leger Nilai Admin
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onRefreshMembers}
              disabled={isRefreshingMembers}
              className="min-h-[40px] sm:min-h-[36px] inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isRefreshingMembers ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              {isRefreshingMembers ? 'Memuat...' : 'Muat Ulang Guru'}
            </button>
          </div>
        </div>

        {/* Ringkasan KPI Interaktif */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`text-left p-3 rounded-xl border transition-colors ${
              statusFilter === 'all'
                ? 'bg-sky-50/70 border-sky-300'
                : 'bg-slate-50/70 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
              <span>Total Akun Guru</span>
              <Users className="w-3.5 h-3.5 text-sky-800" aria-hidden="true" />
            </div>
            <div className="text-lg font-bold text-slate-900 tabular-nums mt-1">
              {summaryStats.total} Guru
            </div>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter('assigned')}
            className={`text-left p-3 rounded-xl border transition-colors ${
              statusFilter === 'assigned'
                ? 'bg-emerald-50/80 border-emerald-300'
                : 'bg-slate-50/70 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
              <span>Sudah Memiliki Mapel</span>
              <UserCheck className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
            </div>
            <div className="text-lg font-bold text-emerald-800 tabular-nums mt-1">
              {summaryStats.assigned} Guru
            </div>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter('unassigned')}
            className={`text-left p-3 rounded-xl border transition-colors ${
              statusFilter === 'unassigned'
                ? 'bg-amber-50/80 border-amber-300'
                : 'bg-slate-50/70 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
              <span>Menunggu Penugasan</span>
              <UserX className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
            </div>
            <div className="text-lg font-bold text-amber-800 tabular-nums mt-1">
              {summaryStats.unassigned} Guru
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenSubjectModal}
            className="text-left p-3 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-slate-100/80 transition-colors"
          >
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
              <span>Mapel Aktif Sekolah</span>
              <BookOpen className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
            </div>
            <div className="flex items-baseline justify-between mt-1">
              <span className="text-lg font-bold text-slate-900 tabular-nums">
                {summaryStats.subjectsCount} Mapel
              </span>
              <span className="text-[11px] font-medium text-sky-800">Atur →</span>
            </div>
          </button>
        </div>

        <AnimatedBanner show={Boolean(memberStatus)} bannerKey="teacher-mgmt-status">
          <div
            role="status"
            className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-3.5 py-2.5 rounded-lg text-xs font-medium"
          >
            {memberStatus}
          </div>
        </AnimatedBanner>
        <AnimatedBanner show={Boolean(memberError)} bannerKey="teacher-mgmt-error">
          <div
            role="alert"
            className="bg-rose-50 border border-rose-200 text-rose-900 px-3.5 py-2.5 rounded-lg text-xs font-medium"
          >
            {memberError}
          </div>
        </AnimatedBanner>
      </AnimatedSection>

      {/* Master-Detail Workspace */}
      {teacherMembers.length === 0 ? (
        <AnimatedSection delay={0.06} className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-2">
          <div className="w-11 h-11 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
            <GraduationCap className="w-5 h-5" aria-hidden="true" />
          </div>
          <h3 className="text-sm font-semibold text-slate-900">
            Belum ada akun guru biasa yang terdaftar.
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            Saat guru masuk menggunakan akun Google atau email terverifikasi, akun mereka otomatis bergabung ke sekolah ini dan muncul di sini untuk ditugaskan.
          </p>
        </AnimatedSection>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Kolom Kiri: Direktori Guru */}
          <AnimatedSection delay={0.05} className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Daftar Akun Guru ({filteredTeachers.length})
              </h3>
              {statusFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setStatusFilter('all')}
                  className="text-[11px] font-medium text-sky-800 hover:underline"
                >
                  Tampilkan Semua
                </button>
              )}
            </div>

            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama guru atau email..."
                aria-label="Cari akun guru"
                className="w-full h-9 pl-8 pr-3 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-sky-700"
              />
            </div>

            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter status guru">
              {(
                [
                  { id: 'all', label: `Semua (${summaryStats.total})` },
                  { id: 'unassigned', label: `Belum Ditugaskan (${summaryStats.unassigned})` },
                  { id: 'assigned', label: `Sudah Ditugaskan (${summaryStats.assigned})` },
                ] as const
              ).map((tab) => {
                const active = statusFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setStatusFilter(tab.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                      active
                        ? 'bg-sky-800 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {filteredTeachers.length === 0 ? (
              <div className="py-8 px-4 text-center border border-dashed border-slate-200 rounded-lg text-xs text-slate-500">
                Tidak ada guru yang cocok dengan pencarian atau filter saat ini.
              </div>
            ) : (
              <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
                {filteredTeachers.map((m) => {
                  const isSelected = selectedMember?.uid === m.uid;
                  const dirty = isMemberDirty(m);
                  const authoredCount = authoredCountByUid.get(m.uid) || 0;
                  const draft = getDraftForMember(m);
                  const totalAccessCount = draft.subjects.length;

                  return (
                    <button
                      key={m.uid}
                      type="button"
                      onClick={() => {
                        setSelectedUid(m.uid);
                        setPendingDeleteMember(null);
                      }}
                      className={`w-full text-left p-3 rounded-xl border transition-all flex items-start gap-3 ${
                        isSelected
                          ? 'bg-sky-50/90 border-sky-700 ring-1 ring-sky-700/20'
                          : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/70'
                      }`}
                    >
                      <div
                        className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                          isSelected
                            ? 'bg-sky-800 text-white'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {getInitials(m.displayName)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs sm:text-[13px] font-semibold text-slate-900 truncate">
                            {m.displayName}
                          </span>
                          {dirty && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-semibold shrink-0">
                              Belum Disimpan
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate mt-0.5">
                          {m.email || `UID: ${m.uid}`}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-2">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                              totalAccessCount > 0
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : authoredCount > 0
                                  ? 'bg-sky-50 text-sky-800 border border-sky-200'
                                  : 'bg-amber-50 text-amber-800 border border-amber-200'
                            }`}
                          >
                            {totalAccessCount > 0
                              ? `${totalAccessCount} Mapel Ditugaskan`
                              : authoredCount > 0
                                ? `${authoredCount} Mapel Mandiri`
                                : 'Belum Ada Mapel'}
                          </span>
                          {authoredCount > 0 && totalAccessCount > 0 && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-sky-50 text-sky-800 border border-sky-200">
                              +{authoredCount} Dibuat Sendiri
                            </span>
                          )}
                          {draft.rombels.length > 0 && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-100 text-slate-700">
                              {draft.rombels.length} Kelas
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </AnimatedSection>

          {/* Kolom Kanan: Panel Detail Penugasan Guru */}
          <AnimatedSection delay={0.08} className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3.5">
            {!selectedMember ? (
              <div className="py-10 text-center text-xs text-slate-500">
                Pilih salah satu akun guru di sebelah kiri untuk mengatur mata pelajaran tanggung jawabnya.
              </div>
            ) : (
              (() => {
                const draft = getDraftForMember(selectedMember);
                const dirty = isMemberDirty(selectedMember);
                const isSaving = savingMemberUid === selectedMember.uid;
                const authoredSubjects = subjects.filter(
                  (s) => s.authorId === selectedMember.uid,
                );
                const activeDetailTab: DetailSectionTab =
                  detailTab === 'rombels' && poolRombels.length > 0 ? 'rombels' : 'subjects';

                return (
                  <>
                    {/* Header Guru Terpilih */}
                    <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-slate-200">
                      <div className="flex items-center gap-3 min-w-[210px] flex-1">
                        <div className="w-9 h-9 rounded-full bg-sky-800 text-white flex items-center justify-center text-xs font-bold shrink-0">
                          {getInitials(selectedMember.displayName)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate leading-snug">
                            {selectedMember.displayName}
                          </h3>
                          <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-1.5 mt-0.5">
                            <span className="truncate max-w-full">
                              {selectedMember.email || 'Email tidak tersedia'}
                            </span>
                            <span className="text-slate-300 hidden sm:inline" aria-hidden="true">·</span>
                            <span className="font-mono text-slate-400 truncate max-w-full">
                              UID: {selectedMember.uid}
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setPendingDeleteMember(selectedMember)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 whitespace-nowrap shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Hapus Akun Guru
                      </button>
                    </div>

                    {/* Info Mapel Buatan Sendiri oleh Guru */}
                    {authoredSubjects.length > 0 && (
                      <div className="bg-sky-50/70 border border-sky-200 rounded-lg px-3 py-2 text-[11px] text-sky-950 flex items-start gap-2 leading-snug">
                        <GraduationCap className="w-3.5 h-3.5 text-sky-800 shrink-0 mt-0.5" aria-hidden="true" />
                        <div className="min-w-0">
                          <span className="font-semibold">
                            {authoredSubjects.length} mapel dibuat mandiri:
                          </span>{' '}
                          <span className="text-sky-900/90">
                            {authoredSubjects.map((s) => `${s.code} (${s.name})`).join(', ')}
                          </span>{' '}
                          <span className="text-sky-800/80">(otomatis aktif).</span>
                        </div>
                      </div>
                    )}

                    {/* Switcher Segmented Tab + Aksi Massal */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div
                        role="tablist"
                        aria-label="Bagian penugasan guru"
                        className="inline-flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg"
                      >
                        <button
                          type="button"
                          role="tab"
                          aria-selected={activeDetailTab === 'subjects'}
                          onClick={() => setDetailTab('subjects')}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 ${
                            activeDetailTab === 'subjects'
                              ? 'bg-white text-sky-900 shadow-xs font-semibold'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Mapel ({draft.subjects.length}/{subjects.length})</span>
                        </button>

                        {poolRombels.length > 0 && (
                          <button
                            type="button"
                            role="tab"
                            aria-selected={activeDetailTab === 'rombels'}
                            onClick={() => setDetailTab('rombels')}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 ${
                              activeDetailTab === 'rombels'
                                ? 'bg-white text-emerald-900 shadow-xs font-semibold'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                              Batasi Kelas ({draft.rombels.length === 0 ? 'Semua' : draft.rombels.length})
                            </span>
                          </button>
                        )}
                      </div>

                      {activeDetailTab === 'subjects' && subjects.length > 0 && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setAllSubjectsForMember(selectedMember, true)}
                            className="px-2.5 py-1 text-[11px] font-medium text-sky-800 bg-sky-50 border border-sky-200 rounded-md hover:bg-sky-100 whitespace-nowrap"
                          >
                            Pilih Semua
                          </button>
                          <button
                            type="button"
                            onClick={() => setAllSubjectsForMember(selectedMember, false)}
                            className="px-2.5 py-1 text-[11px] font-medium text-slate-600 bg-slate-100 border border-slate-200 rounded-md hover:bg-slate-200/70 whitespace-nowrap"
                          >
                            Kosongkan
                          </button>
                        </div>
                      )}

                      {activeDetailTab === 'rombels' && poolRombels.length > 0 && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setAllRombelsForMember(selectedMember, true)}
                            className="px-2.5 py-1 text-[11px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 whitespace-nowrap"
                          >
                            Pilih Semua
                          </button>
                          <button
                            type="button"
                            onClick={() => setAllRombelsForMember(selectedMember, false)}
                            className="px-2.5 py-1 text-[11px] font-medium text-slate-600 bg-slate-100 border border-slate-200 rounded-md hover:bg-slate-200/70 whitespace-nowrap"
                          >
                            Ikuti Mapel
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Panel Tab Aktif */}
                    {activeDetailTab === 'subjects' ? (
                      subjects.length === 0 ? (
                        <div className="p-4 border border-dashed border-amber-300 bg-amber-50/50 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                          <span className="text-amber-900">
                            Belum ada mata pelajaran sekolah. Tambahkan mapel dahulu untuk menugaskannya ke guru.
                          </span>
                          <button
                            type="button"
                            onClick={onOpenSubjectModal}
                            className="px-3 py-1.5 font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900 whitespace-nowrap shrink-0"
                          >
                            Atur Mapel
                          </button>
                        </div>
                      ) : (
                        <div className="border border-slate-200 rounded-lg bg-white overflow-hidden">
                          <div className="-mb-px grid grid-cols-1 sm:grid-cols-2 max-h-[300px] overflow-y-auto">
                            {subjects.map((sub) => {
                              const checked = draft.subjects.includes(sub.id);
                              const isSelfAuthored = sub.authorId === selectedMember.uid;
                              const rombelSummary = formatSubjectRombelsSummary(sub, poolRombels);
                              return (
                                <button
                                  key={sub.id}
                                  type="button"
                                  onClick={() => toggleMemberSubject(selectedMember, sub.id)}
                                  title={`${sub.code} — ${sub.name} (${rombelSummary})`}
                                  className={`text-left px-3 py-2 flex items-center justify-between gap-2.5 border-b border-slate-200/80 sm:odd:border-r sm:odd:border-slate-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-700 ${
                                    checked
                                      ? 'bg-sky-50/90 text-slate-900'
                                      : 'bg-white text-slate-800 hover:bg-slate-50'
                                  }`}
                                >
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <span
                                        className={`font-mono text-[11px] font-bold shrink-0 ${
                                          checked ? 'text-sky-900' : 'text-slate-600'
                                        }`}
                                      >
                                        {sub.code}
                                      </span>
                                      <span className="text-xs font-semibold truncate">
                                        {sub.shortName || sub.name}
                                      </span>
                                    </div>
                                    <div className="text-[11px] text-slate-500 truncate mt-0.5 tabular-nums">
                                      {rombelSummary}
                                      {isSelfAuthored ? ' · Buatan guru ini' : ''}
                                    </div>
                                  </div>
                                  <span
                                    className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                                      checked
                                        ? 'bg-sky-800 text-white border-sky-800'
                                        : 'bg-white border-slate-300 text-transparent'
                                    }`}
                                  >
                                    <Check className="w-3 h-3" aria-hidden="true" />
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )
                    ) : (
                      <div className="space-y-2">
                        <p className="text-[11px] text-slate-500">
                          {draft.rombels.length === 0
                            ? 'Saat ini kosong: mencakup semua kelas pada masing-masing mapel yang ditugaskan.'
                            : `Dibatasi pada ${draft.rombels.length} kelas terpilih: ${draft.rombels.slice().sort(compareRombelIds).join(', ')}.`}
                        </p>
                        <div className="border border-slate-200 rounded-lg divide-y divide-slate-200 max-h-[272px] overflow-y-auto bg-white">
                          {groupedRombels.map(({ grade, rombels }) => (
                            <div
                              key={grade}
                              className="px-3 py-2 flex flex-wrap sm:flex-nowrap items-center gap-2.5"
                            >
                              <span className="w-16 shrink-0 text-xs font-semibold text-slate-600 tabular-nums">
                                Kelas {grade}
                              </span>
                              <div className="flex flex-wrap gap-1.5 flex-1">
                                {rombels.map((r) => {
                                  const checked = draft.rombels.includes(r);
                                  return (
                                    <button
                                      key={r}
                                      type="button"
                                      onClick={() => toggleMemberRombel(selectedMember, r)}
                                      className={`px-2.5 py-1 text-xs font-mono tabular-nums rounded-md border transition-colors ${
                                        checked
                                          ? 'bg-emerald-700 text-white border-emerald-700 font-semibold'
                                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                                      }`}
                                    >
                                      {r}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Action Bar Simpan / Batalkan */}
                    <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="text-xs">
                        {dirty ? (
                          <span className="font-medium text-amber-800">
                            Ada perubahan tanggung jawab yang belum disimpan.
                          </span>
                        ) : (
                          <span className="text-slate-500">
                            Tersinkron dengan cloud.
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {dirty && (
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => resetMemberDraft(selectedMember.uid)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                          >
                            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                            Batalkan
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={!dirty || isSaving}
                          onClick={() => setPendingSaveMember(selectedMember)}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                            dirty
                              ? 'bg-sky-800 text-white hover:bg-sky-900 shadow-xs'
                              : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-default'
                          }`}
                        >
                          <Save className="w-3.5 h-3.5" aria-hidden="true" />
                          {isSaving
                            ? 'Menyimpan...'
                            : dirty
                              ? 'Simpan Tanggung Jawab'
                              : 'Tersimpan'}
                        </button>
                      </div>
                    </div>
                  </>
                );
              })()
            )}
          </AnimatedSection>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(pendingSaveMember)}
        title="Konfirmasi Simpan Tanggung Jawab Guru"
        description={
          pendingSaveMember ? (
            <>
              Yakin ingin menyimpan penugasan{' '}
              <span className="font-semibold text-slate-900">
                {getDraftForMember(pendingSaveMember).subjects.length} mata pelajaran
              </span>{' '}
              untuk <span className="font-semibold text-slate-900">{pendingSaveMember.displayName}</span>
              {getDraftForMember(pendingSaveMember).rombels.length > 0
                ? ` pada ${getDraftForMember(pendingSaveMember).rombels.length} kelas terpilih`
                : ' (mengikuti kelas masing-masing mapel)'}
              ?
            </>
          ) : null
        }
        variant="primary"
        confirmLabel="Ya, Simpan Tanggung Jawab"
        cancelLabel="Batal"
        isProcessing={Boolean(pendingSaveMember && savingMemberUid === pendingSaveMember.uid)}
        onCancel={() => setPendingSaveMember(null)}
        onConfirm={async () => {
          if (pendingSaveMember) {
            await handleSaveMemberAssignment(pendingSaveMember);
          }
        }}
      />

      <ConfirmModal
        isOpen={Boolean(pendingDeleteMember)}
        title="Konfirmasi Hapus Akun Guru"
        description={
          pendingDeleteMember ? (
            <>
              Yakin ingin menghapus akun guru{' '}
              <span className="font-semibold text-slate-900">{pendingDeleteMember.displayName}</span>{' '}
              ({pendingDeleteMember.email || pendingDeleteMember.uid}) dari sekolah? Mapel yang
              dibuat akun ini, semua nilai di mapel tersebut, dan nilai yang dibuatnya di mapel
              lain akan dihapus. Nilai mapel lain yang hanya terakhir diedit akun ini tetap ada.
              Akun login Firebase tidak ikut dihapus.
            </>
          ) : null
        }
        variant="danger"
        confirmLabel="Ya, Hapus Akun Guru"
        cancelLabel="Batal"
        isProcessing={isDeletingMember}
        onCancel={() => setPendingDeleteMember(null)}
        onConfirm={async () => {
          if (pendingDeleteMember) {
            await handleConfirmDeleteMember(pendingDeleteMember);
          }
        }}
      />
    </div>
  );
};
