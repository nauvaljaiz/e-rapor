import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Award,
  BookOpen,
  Briefcase,
  Check,
  ClipboardList,
  Edit3,
  Eye,
  EyeOff,
  GraduationCap,
  Layers,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  SlidersHorizontal,
  Table2,
  Trash2,
  User,
  UserCheck,
  UserX,
} from 'lucide-react';
import type { DapodikPtkAssignmentHistory, DapodikPtkItem } from '../../../types/dapodik';
import type {
  GradeLevel,
  RombelId,
  SchoolMemberRecord,
  SchoolProfile,
  Student,
  SubjectInfo,
} from '../../../types/rapor';
import { maskNik } from '../../../utils/dapodikValidation';
import {
  compareRombelIds,
  formatSubjectRombelsSummary,
  getEffectiveAdminRombels,
} from '../../../utils/grading';
import { isBootstrappedAdminEmail } from '../../../services/raporStorage';
import {
  buildManagedPtkMemberUid,
  findMatchingMemberForPtk,
  isManagedPtkMemberUid,
} from '../../../utils/teacherSync';
import { notifyError, notifySuccess } from '../../../utils/notifications';
import { ConfirmModal } from '../../../shared/components/ConfirmModal';
import { DapodikDataTable, type DapodikTableColumn } from '../../../shared/components/DataTable';
import {
  DapodikFormField,
  DAPODIK_INPUT_CLS,
  DAPODIK_SELECT_CLS,
  DAPODIK_TEXTAREA_CLS,
} from '../../../shared/components/FormField';
import { DapodikModal } from '../../../shared/components/Modal';
import {
  DAPODIK_BTN_PRIMARY,
  DAPODIK_BTN_SECONDARY,
  DapodikPageHeader,
  DapodikStatusBadge,
} from '../../../shared/components/PageHeader';
import { ReferenceCodeBadge } from '../../../shared/components/ReferenceCodeBadge';
import {
  AnimatedBanner,
  AnimatedSection,
  AnimatedTabPanel,
  SlidingTabIndicator,
} from '../../../shared/components/MotionPrimitives';

interface DapodikGtkPageProps {
  mode: 'Guru' | 'Tendik' | 'PtkNonAktif';
  ptk: DapodikPtkItem[];
  onAdd: (item: Omit<DapodikPtkItem, 'id'>) => void;
  onUpdate: (id: string, patch: Partial<DapodikPtkItem>) => void;
  onDelete: (id: string) => void;
  onDeleteDirect?: (id: string) => void;
  // Merged Manajemen Guru & Penugasan props (used when mode === 'Guru')
  school?: SchoolProfile;
  schoolRombels?: RombelId[];
  schoolMembers?: SchoolMemberRecord[];
  adminUids?: string[];
  students?: Student[];
  subjects?: SubjectInfo[];
  isRefreshingMembers?: boolean;
  onRefreshMembers?: () => void;
  onOpenSubjectModal?: () => void;
  onOpenAdminPanel?: () => void;
  onUpdateTeacherAssignment?: (
    memberUid: string,
    assignedSubjectIds: string[],
    assignedRombels: RombelId[],
    homeroomRombels?: RombelId[],
    meta?: { displayName?: string; email?: string; nip?: string },
  ) => Promise<void>;
  onRemoveSchoolMember?: (uid: string) => Promise<void>;
}

type GtkTab = 'identitas' | 'kepegawaian' | 'pendidikan' | 'kompetensi' | 'penugasan';
type GuruWorkspaceView = 'assignments' | 'table';
type MemberFilter = 'all' | 'unassigned' | 'assigned';
type DetailSectionTab = 'subjects' | 'rombels' | 'homeroom';

interface UnifiedGuruRow {
  key: string; // stable selection key (ptk.id or member.uid)
  ptk: DapodikPtkItem | null;
  member: SchoolMemberRecord | null;
  memberUid: string;
  displayName: string;
  email: string;
  nip: string;
  nuptk: string;
  referenceCode?: string;
  hasAuthAccount: boolean;
  assignedSubjectIds: string[];
  assignedRombels: RombelId[];
  homeroomRombels: RombelId[];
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

function emptyForm(mode: 'Guru' | 'Tendik' | 'PtkNonAktif'): Omit<DapodikPtkItem, 'id'> {
  const isTendik = mode === 'Tendik';
  return {
    nama: '',
    nik: '',
    nuptk: '',
    nip: '',
    jk: 'L',
    tempat_lahir: '',
    tgl_lahir: '',
    agama: 'Islam',
    alamat: '',
    telepon: '',
    kategori: isTendik ? 'Tendik' : 'Guru',
    status_kepegawaian: 'PNS',
    jenis_ptk: isTendik ? 'Tenaga Administrasi' : 'Guru Kelas',
    pangkat: '',
    golongan: '',
    tmt_tugas: '',
    unit_kerja: '',
    mapel: isTendik ? '-' : 'Guru Kelas',
    tmt_pns: '',
    sertifikasi: isTendik ? '-' : 'Belum',
    email: '',
    aktif: true,
    alasan_keluar: '',
    tgl_keluar: '',
    pendidikan: {
      jenjang_terakhir: 'S1',
      program_studi: '',
      perguruan_tinggi: '',
      tahun_lulus: '',
      no_ijazah: '',
    },
    kompetensi: {
      bidang_sertifikasi: '',
      tahun_sertifikasi: '',
      no_sertifikat: '',
      riwayat_pelatihan: '',
      lisensi_tambahan: '',
    },
    penugasanHistory: [],
  };
}

export const DapodikGtkPage: React.FC<DapodikGtkPageProps> = ({
  mode,
  ptk,
  onAdd,
  onUpdate,
  onDelete,
  onDeleteDirect,
  school,
  schoolRombels = [],
  schoolMembers = [],
  adminUids,
  students = [],
  subjects = [],
  isRefreshingMembers = false,
  onRefreshMembers,
  onOpenSubjectModal,
  onOpenAdminPanel,
  onUpdateTeacherAssignment,
  onRemoveSchoolMember,
}) => {
  const isGuruMode = mode === 'Guru';
  const isNonAktif = mode === 'PtkNonAktif';

  // Modal state (shared across Guru, Tendik, PtkNonAktif)
  const [modalOpen, setModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<GtkTab>('identitas');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showNik, setShowNik] = useState(false);
  const [form, setForm] = useState<Omit<DapodikPtkItem, 'id'>>(emptyForm(mode));
  const [draftPenugasan, setDraftPenugasan] = useState<Omit<DapodikPtkAssignmentHistory, 'id'>>({
    peran: 'Guru Kelas',
    unit_atau_rombel: '',
    no_sk: '',
    tgl_mulai: '',
    tgl_selesai: '',
    status: 'Aktif',
  });

  // Merged Penugasan workspace state (mode === 'Guru')
  const [guruView, setGuruView] = useState<GuruWorkspaceView>('assignments');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<MemberFilter>('all');
  const [detailTab, setDetailTab] = useState<DetailSectionTab>('subjects');
  const [selectedKey, setSelectedKey] = useState<string>('');
  const [memberDrafts, setMemberDrafts] = useState<
    Record<string, { subjects: string[]; rombels: RombelId[]; homeroomRombels: RombelId[] }>
  >({});
  const [savingMemberUid, setSavingMemberUid] = useState<string | null>(null);
  const [memberStatus, setMemberStatus] = useState<string | null>(null);
  const [memberError, setMemberError] = useState<string | null>(null);
  const [pendingSaveGuru, setPendingSaveGuru] = useState<UnifiedGuruRow | null>(null);
  const [pendingDeleteGuru, setPendingDeleteGuru] = useState<UnifiedGuruRow | null>(null);
  const [isDeletingGuru, setIsDeletingGuru] = useState(false);

  const rows = useMemo(
    () => ptk.filter((p) => (isNonAktif ? !p.aktif : p.aktif && p.kategori === mode)),
    [ptk, isNonAktif, mode],
  );

  const adminUidSet = useMemo(() => new Set(adminUids || []), [adminUids]);

  const teacherMembers = useMemo(() => {
    return schoolMembers
      .filter((m) => {
        if (isBootstrappedAdminEmail(m.email)) return false;
        if (adminUidSet.has(m.uid)) return false;
        if (adminUids === undefined && m.role === 'admin') return false;
        return true;
      })
      .slice()
      .sort((a, b) => a.displayName.localeCompare(b.displayName, 'id', { sensitivity: 'base' }));
  }, [schoolMembers, adminUidSet, adminUids]);

  // Unified Guru list combining active GTK Guru records + registered teacher accounts
  const unifiedGurus = useMemo<UnifiedGuruRow[]>(() => {
    if (!isGuruMode) return [];
    const list: UnifiedGuruRow[] = [];
    const matchedMemberUids = new Set<string>();

    for (const p of rows) {
      const matched = findMatchingMemberForPtk(
        p,
        teacherMembers,
        adminUidSet,
        isBootstrappedAdminEmail,
      );
      if (matched) matchedMemberUids.add(matched.uid);
      const effectiveUid = matched?.uid || p.memberUid || buildManagedPtkMemberUid(p.id);
      list.push({
        key: p.id,
        ptk: p,
        member: matched,
        memberUid: effectiveUid,
        displayName: p.nama || matched?.displayName || effectiveUid,
        email: p.email || matched?.email || '',
        nip: p.nip || '',
        nuptk: p.nuptk || '',
        referenceCode: matched?.referenceCode || p.referenceCode,
        hasAuthAccount: Boolean(matched && !isManagedPtkMemberUid(matched.uid)),
        assignedSubjectIds: matched?.assignedSubjectIds || [],
        assignedRombels: matched?.assignedRombels || [],
        homeroomRombels: matched?.homeroomRombels || [],
      });
    }

    // Include any teacher account not yet backfilled into state.ptk
    for (const m of teacherMembers) {
      if (matchedMemberUids.has(m.uid) || isManagedPtkMemberUid(m.uid)) continue;
      list.push({
        key: m.uid,
        ptk: null,
        member: m,
        memberUid: m.uid,
        displayName: m.displayName,
        email: m.email || '',
        nip: '',
        nuptk: '',
        referenceCode: m.referenceCode,
        hasAuthAccount: true,
        assignedSubjectIds: m.assignedSubjectIds,
        assignedRombels: m.assignedRombels,
        homeroomRombels: m.homeroomRombels || [],
      });
    }

    return list.sort((a, b) =>
      a.displayName.localeCompare(b.displayName, 'id', { sensitivity: 'base' }),
    );
  }, [isGuruMode, rows, teacherMembers, adminUidSet]);

  const guruByPtkId = useMemo(
    () => new Map(unifiedGurus.filter((g) => g.ptk).map((g) => [g.ptk!.id, g])),
    [unifiedGurus],
  );

  const allRombels = useMemo(
    () => getEffectiveAdminRombels(students, subjects, school),
    [students, subjects, school],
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
    let authAccountCount = 0;
    for (const g of unifiedGurus) {
      if (g.hasAuthAccount) authAccountCount++;
      const hasAny =
        g.assignedSubjectIds.length > 0 ||
        g.homeroomRombels.length > 0 ||
        (authoredCountByUid.get(g.memberUid) || 0) > 0;
      if (hasAny) assignedCount++;
      else unassignedCount++;
    }
    return {
      total: unifiedGurus.length,
      assigned: assignedCount,
      unassigned: unassignedCount,
      authAccounts: authAccountCount,
      subjectsCount: subjects.length,
    };
  }, [unifiedGurus, authoredCountByUid, subjects.length]);

  const filteredGurus = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return unifiedGurus.filter((g) => {
      const hasAny =
        g.assignedSubjectIds.length > 0 ||
        g.homeroomRombels.length > 0 ||
        (authoredCountByUid.get(g.memberUid) || 0) > 0;
      if (statusFilter === 'assigned' && !hasAny) return false;
      if (statusFilter === 'unassigned' && hasAny) return false;
      if (!q) return true;
      return (
        g.displayName.toLowerCase().includes(q) ||
        (g.referenceCode && g.referenceCode.toLowerCase().includes(q)) ||
        (g.email && g.email.toLowerCase().includes(q)) ||
        (g.nip && g.nip.toLowerCase().includes(q)) ||
        (g.nuptk && g.nuptk.toLowerCase().includes(q)) ||
        g.memberUid.toLowerCase().includes(q)
      );
    });
  }, [unifiedGurus, authoredCountByUid, statusFilter, searchQuery]);

  useEffect(() => {
    if (!isGuruMode || filteredGurus.length === 0) return;
    if (!selectedKey || !filteredGurus.some((g) => g.key === selectedKey)) {
      setSelectedKey(filteredGurus[0].key);
    }
  }, [isGuruMode, filteredGurus, selectedKey]);

  const selectedGuru = useMemo(
    () =>
      filteredGurus.find((g) => g.key === selectedKey) ||
      unifiedGurus.find((g) => g.key === selectedKey) ||
      filteredGurus[0] ||
      null,
    [filteredGurus, unifiedGurus, selectedKey],
  );

  const getDraftForGuru = (g: UnifiedGuruRow) => {
    return (
      memberDrafts[g.memberUid] || {
        subjects: g.assignedSubjectIds,
        rombels: g.assignedRombels,
        homeroomRombels: g.homeroomRombels,
      }
    );
  };

  const isGuruDirty = (g: UnifiedGuruRow) => {
    const draft = getDraftForGuru(g);
    return (
      draft.subjects.slice().sort().join(',') !== g.assignedSubjectIds.slice().sort().join(',') ||
      draft.rombels.slice().sort().join(',') !== g.assignedRombels.slice().sort().join(',') ||
      draft.homeroomRombels.slice().sort().join(',') !== g.homeroomRombels.slice().sort().join(',')
    );
  };

  const toggleGuruSubject = (g: UnifiedGuruRow, subjectId: string) => {
    const current = getDraftForGuru(g);
    const exists = current.subjects.includes(subjectId);
    const nextSubjects = exists
      ? current.subjects.filter((s) => s !== subjectId)
      : [...current.subjects, subjectId];
    setMemberDrafts((prev) => ({
      ...prev,
      [g.memberUid]: { ...current, subjects: nextSubjects },
    }));
    setMemberError(null);
    setMemberStatus(null);
  };

  const setAllSubjectsForGuru = (g: UnifiedGuruRow, selectAll: boolean) => {
    const current = getDraftForGuru(g);
    setMemberDrafts((prev) => ({
      ...prev,
      [g.memberUid]: {
        ...current,
        subjects: selectAll ? subjects.map((s) => s.id) : [],
      },
    }));
    setMemberError(null);
    setMemberStatus(null);
  };

  const toggleGuruRombel = (g: UnifiedGuruRow, rombel: RombelId) => {
    const current = getDraftForGuru(g);
    const exists = current.rombels.includes(rombel);
    const nextRombels = exists
      ? current.rombels.filter((r) => r !== rombel)
      : [...current.rombels, rombel];
    setMemberDrafts((prev) => ({
      ...prev,
      [g.memberUid]: { ...current, rombels: nextRombels },
    }));
    setMemberError(null);
    setMemberStatus(null);
  };

  const setAllRombelsForGuru = (g: UnifiedGuruRow, selectAll: boolean) => {
    const current = getDraftForGuru(g);
    setMemberDrafts((prev) => ({
      ...prev,
      [g.memberUid]: {
        ...current,
        rombels: selectAll ? [...poolRombels] : [],
      },
    }));
    setMemberError(null);
    setMemberStatus(null);
  };

  const toggleGuruHomeroom = (g: UnifiedGuruRow, rombel: RombelId) => {
    const current = getDraftForGuru(g);
    const exists = current.homeroomRombels.includes(rombel);
    const nextHomeroom = exists
      ? current.homeroomRombels.filter((r) => r !== rombel)
      : [...current.homeroomRombels, rombel];
    setMemberDrafts((prev) => ({
      ...prev,
      [g.memberUid]: { ...current, homeroomRombels: nextHomeroom },
    }));
    setMemberError(null);
    setMemberStatus(null);
  };

  const setAllHomeroomForGuru = (g: UnifiedGuruRow, selectAll: boolean) => {
    const current = getDraftForGuru(g);
    setMemberDrafts((prev) => ({
      ...prev,
      [g.memberUid]: {
        ...current,
        homeroomRombels: selectAll ? [...poolRombels] : [],
      },
    }));
    setMemberError(null);
    setMemberStatus(null);
  };

  const resetGuruDraft = (memberUid: string) => {
    setMemberDrafts((prev) => {
      const next = { ...prev };
      delete next[memberUid];
      return next;
    });
    setMemberError(null);
  };

  const handleSaveGuruAssignment = async (g: UnifiedGuruRow) => {
    if (!onUpdateTeacherAssignment) return;
    const draft = getDraftForGuru(g);
    setSavingMemberUid(g.memberUid);
    setMemberError(null);
    setMemberStatus(null);
    try {
      await onUpdateTeacherAssignment(
        g.memberUid,
        draft.subjects,
        draft.rombels,
        draft.homeroomRombels,
        {
          displayName: g.displayName,
          email: g.email || undefined,
          nip: g.nip || undefined,
        },
      );
      setMemberDrafts((prev) => {
        const next = { ...prev };
        delete next[g.memberUid];
        return next;
      });
      const homeroomInfo =
        draft.homeroomRombels.length > 0
          ? `, wali kelas ${draft.homeroomRombels.slice().sort(compareRombelIds).join(', ')}`
          : '';
      const msg = `Penugasan untuk ${g.displayName} (${draft.subjects.length} mapel${homeroomInfo}) berhasil disimpan & disinkronkan ke seluruh aplikasi.`;
      setMemberStatus(msg);
      notifySuccess(msg);
      setPendingSaveGuru(null);
    } catch {
      const msg = `Gagal menyimpan tanggung jawab mapel untuk ${g.displayName}.`;
      setMemberError(msg);
      notifyError(msg);
    } finally {
      setSavingMemberUid(null);
    }
  };

  const handleConfirmDeleteGuru = async (target: UnifiedGuruRow) => {
    setIsDeletingGuru(true);
    setMemberError(null);
    setMemberStatus(null);
    try {
      if (target.member && onRemoveSchoolMember) {
        await onRemoveSchoolMember(target.member.uid);
      }
      if (target.ptk) {
        if (onDeleteDirect) {
          onDeleteDirect(target.ptk.id);
        } else {
          onDelete(target.ptk.id);
        }
      }
      setPendingDeleteGuru(null);
      resetGuruDraft(target.memberUid);
      const msg = `Data guru ${target.displayName} berhasil dihapus dan disinkronkan.`;
      setMemberStatus(msg);
      notifySuccess(msg);
    } catch {
      const msg = `Gagal menghapus data guru ${target.displayName}.`;
      setMemberError(msg);
      notifyError(msg);
    } finally {
      setIsDeletingGuru(false);
    }
  };

  const meta = {
    Guru: {
      title: 'Data Guru & Penugasan',
      desc: 'Pusat profil pendidik (GTK), penugasan mata pelajaran, batas rombel, dan wali kelas — tersinkron ke seluruh aplikasi.',
      icon: GraduationCap,
    },
    Tendik: {
      title: 'Data Tenaga Kependidikan (Tendik)',
      desc: 'Daftar staf administrasi, pustakawan, laboran, dan penjaga sekolah',
      icon: Briefcase,
    },
    PtkNonAktif: {
      title: 'GTK Non-Aktif',
      desc: 'Riwayat guru dan tenaga kependidikan pensiun, mutasi, atau keluar',
      icon: UserX,
    },
  }[mode];

  const openAdd = () => {
    setEditingId(null);
    setActiveTab('identitas');
    setShowNik(false);
    setForm(emptyForm(mode));
    setModalOpen(true);
  };

  const openEdit = (r: DapodikPtkItem) => {
    setEditingId(r.id);
    setActiveTab('identitas');
    setShowNik(false);
    setForm({
      ...emptyForm(mode),
      ...r,
      pendidikan: {
        jenjang_terakhir: r.pendidikan?.jenjang_terakhir || 'S1',
        program_studi: r.pendidikan?.program_studi || '',
        perguruan_tinggi: r.pendidikan?.perguruan_tinggi || '',
        tahun_lulus: r.pendidikan?.tahun_lulus || '',
        no_ijazah: r.pendidikan?.no_ijazah || '',
      },
      kompetensi: {
        bidang_sertifikasi: r.kompetensi?.bidang_sertifikasi || '',
        tahun_sertifikasi: r.kompetensi?.tahun_sertifikasi || '',
        no_sertifikat: r.kompetensi?.no_sertifikat || '',
        riwayat_pelatihan: r.kompetensi?.riwayat_pelatihan || '',
        lisensi_tambahan: r.kompetensi?.lisensi_tambahan || '',
      },
      penugasanHistory: Array.isArray(r.penugasanHistory) ? [...r.penugasanHistory] : [],
    });
    setModalOpen(true);
  };

  const openEditFromUnified = (g: UnifiedGuruRow) => {
    if (g.ptk) {
      openEdit(g.ptk);
      return;
    }
    setEditingId(null);
    setActiveTab('identitas');
    setShowNik(false);
    setForm({
      ...emptyForm('Guru'),
      memberUid: g.memberUid,
      referenceCode: g.referenceCode,
      nama: g.displayName,
      email: g.email,
      nip: g.nip,
      nuptk: g.nuptk,
    });
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingId) onUpdate(editingId, form);
    else onAdd(form);
    setModalOpen(false);
  };

  const handleAddPenugasan = () => {
    if (!draftPenugasan.peran.trim()) return;
    const entry: DapodikPtkAssignmentHistory = {
      ...draftPenugasan,
      id: `asgn-${Date.now()}`,
      unit_atau_rombel: draftPenugasan.unit_atau_rombel.trim() || '-',
      tgl_mulai: draftPenugasan.tgl_mulai || new Date().toISOString().slice(0, 10),
    };
    setForm((prev) => ({
      ...prev,
      penugasanHistory: [entry, ...(prev.penugasanHistory || [])],
    }));
    setDraftPenugasan({
      peran: 'Guru Kelas',
      unit_atau_rombel: '',
      no_sk: '',
      tgl_mulai: '',
      tgl_selesai: '',
      status: 'Aktif',
    });
  };

  const removePenugasan = (id: string) => {
    setForm((prev) => ({
      ...prev,
      penugasanHistory: (prev.penugasanHistory || []).filter((p) => p.id !== id),
    }));
  };

  const columns: DapodikTableColumn<DapodikPtkItem>[] = [
    {
      key: 'nama',
      label: 'Nama Lengkap',
      render: (r) => {
        const unified = guruByPtkId.get(r.id);
        return (
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold text-slate-900">{r.nama}</span>
              {(unified?.referenceCode || r.referenceCode) && (
                <ReferenceCodeBadge
                  code={unified?.referenceCode || r.referenceCode || ''}
                  label="Kode Guru"
                  size="xs"
                />
              )}
            </div>
            <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5 mt-0.5">
              <span>{r.email || '-'}</span>
              {isGuruMode && unified && (
                <span
                  className={`px-1.5 py-0.2 rounded text-[10px] font-medium ${
                    unified.hasAuthAccount
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {unified.hasAuthAccount ? 'Akun Aktif' : 'Profil GTK'}
                </span>
              )}
            </div>
          </div>
        );
      },
    },
    {
      key: 'nik',
      label: 'NIK',
      render: (r) => <span className="font-mono text-[11px] text-slate-600">{maskNik(r.nik)}</span>,
    },
    { key: 'jk', label: 'L/P', align: 'center' },
    {
      key: 'nuptk',
      label: 'NUPTK',
      render: (r) =>
        r.nuptk ? (
          <span className="font-mono text-[11px]">{r.nuptk}</span>
        ) : (
          <DapodikStatusBadge tone="amber">
            <span className="inline-flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" /> Kosong
            </span>
          </DapodikStatusBadge>
        ),
    },
    { key: 'status_kepegawaian', label: 'Status Kepeg.' },
    { key: 'jenis_ptk', label: 'Jenis GTK' },
    ...(isNonAktif
      ? [
          {
            key: 'alasan_keluar',
            label: 'Alasan Keluar',
            render: (r: DapodikPtkItem) => (
              <DapodikStatusBadge tone="rose">{r.alasan_keluar || 'Keluar'}</DapodikStatusBadge>
            ),
          },
          { key: 'tgl_keluar', label: 'Tanggal Keluar' },
        ]
      : [
          {
            key: 'penugasanHistory',
            label: 'Penugasan',
            align: 'center' as const,
            render: (r: DapodikPtkItem) => {
              const unified = guruByPtkId.get(r.id);
              if (isGuruMode && unified) {
                return (
                  <div className="flex flex-wrap items-center justify-center gap-1">
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                        unified.assignedSubjectIds.length > 0
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }`}
                    >
                      {unified.assignedSubjectIds.length} Mapel
                    </span>
                    {unified.homeroomRombels.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 text-indigo-800 border border-indigo-200">
                        Wali {unified.homeroomRombels.slice().sort(compareRombelIds).join(', ')}
                      </span>
                    )}
                  </div>
                );
              }
              return (
                <span className="text-[11px] font-medium text-slate-600 tabular-nums">
                  {r.penugasanHistory?.length || 0} riwayat
                </span>
              );
            },
          },
          {
            key: 'sertifikasi',
            label: 'Sertifikasi',
            align: 'center' as const,
            render: (r: DapodikPtkItem) => (
              <DapodikStatusBadge tone={r.sertifikasi === 'Sudah' ? 'emerald' : 'neutral'}>
                {r.sertifikasi}
              </DapodikStatusBadge>
            ),
          },
        ]),
    {
      key: '_actions',
      label: 'Aksi',
      align: 'center',
      sortable: false,
      render: (r) => (
        <div className="inline-flex items-center gap-1">
          {isGuruMode && onUpdateTeacherAssignment && (
            <button
              type="button"
              onClick={() => {
                setSelectedKey(r.id);
                setGuruView('assignments');
              }}
              className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-50 cursor-pointer"
              title="Atur Penugasan Mapel & Wali Kelas"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => openEdit(r)}
            className="p-1.5 rounded-lg text-sky-700 hover:bg-sky-50 cursor-pointer"
            title="Ubah Profil & Riwayat Penugasan"
          >
            <Edit3 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              const unified = isGuruMode ? guruByPtkId.get(r.id) : undefined;
              if (unified) {
                setPendingDeleteGuru(unified);
              } else {
                onDelete(r.id);
              }
            }}
            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
            title="Hapus GTK"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ];

  const TABS: Array<{ id: GtkTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'identitas', label: 'Identitas', icon: User },
    { id: 'kepegawaian', label: 'Kepegawaian', icon: Briefcase },
    { id: 'pendidikan', label: 'Pendidikan', icon: GraduationCap },
    { id: 'kompetensi', label: 'Kompetensi & Sertifikasi', icon: Award },
    { id: 'penugasan', label: 'Riwayat Penugasan', icon: ClipboardList },
  ];

  return (
    <div className="space-y-4">
      <DapodikPageHeader
        title={meta.title}
        description={meta.desc}
        meta={
          isGuruMode ? (
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 tabular-nums">
              <span>{summaryStats.total} guru aktif</span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span>{summaryStats.authAccounts} akun login terhubung</span>
              {school?.schoolName && (
                <>
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <span>{school.schoolName}</span>
                </>
              )}
            </div>
          ) : (
            <span className="tabular-nums">Total: {rows.length} GTK</span>
          )
        }
        icon={meta.icon}
        actions={
          isGuruMode ? (
            <div className="flex flex-wrap items-center gap-2">
              {onOpenAdminPanel && (
                <button
                  type="button"
                  onClick={onOpenAdminPanel}
                  className={DAPODIK_BTN_SECONDARY}
                >
                  <span>Leger Nilai Admin</span>
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
              {onRefreshMembers && (
                <button
                  type="button"
                  onClick={onRefreshMembers}
                  disabled={isRefreshingMembers}
                  className={DAPODIK_BTN_SECONDARY}
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${isRefreshingMembers ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{isRefreshingMembers ? 'Memuat...' : 'Muat Ulang Akun'}</span>
                </button>
              )}
              <button type="button" onClick={openAdd} className={DAPODIK_BTN_PRIMARY}>
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Tambah Guru</span>
              </button>
            </div>
          ) : undefined
        }
      />

      {isGuruMode && (
        <>
          {/* Unified Hairline KPI Matrix */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200/80 border border-slate-200/80 rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => {
                setStatusFilter('all');
                setGuruView('assignments');
              }}
              className={`text-left p-4 sm:p-5 transition-colors cursor-pointer ${
                statusFilter === 'all' && guruView === 'assignments'
                  ? 'bg-sky-50/70'
                  : 'bg-white hover:bg-slate-50/80'
              }`}
            >
              <div className="text-xs font-medium text-slate-500">Total Guru (GTK)</div>
              <div className="text-2xl font-semibold text-slate-900 tabular-nums mt-2 leading-none">
                {summaryStats.total}
              </div>
              <div className="text-[11px] text-slate-400 mt-1.5">
                {summaryStats.authAccounts} akun login · {summaryStats.total - summaryStats.authAccounts} profil GTK
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setStatusFilter('assigned');
                setGuruView('assignments');
              }}
              className={`text-left p-4 sm:p-5 transition-colors cursor-pointer ${
                statusFilter === 'assigned' && guruView === 'assignments'
                  ? 'bg-emerald-50/70'
                  : 'bg-white hover:bg-slate-50/80'
              }`}
            >
              <div className="text-xs font-medium text-slate-500">Sudah Ditugaskan</div>
              <div className="text-2xl font-semibold text-emerald-700 tabular-nums mt-2 leading-none">
                {summaryStats.assigned}
              </div>
              <div className="text-[11px] text-slate-400 mt-1.5">Memiliki mapel / wali kelas</div>
            </button>

            <button
              type="button"
              onClick={() => {
                setStatusFilter('unassigned');
                setGuruView('assignments');
              }}
              className={`text-left p-4 sm:p-5 transition-colors cursor-pointer ${
                statusFilter === 'unassigned' && guruView === 'assignments'
                  ? 'bg-amber-50/70'
                  : 'bg-white hover:bg-slate-50/80'
              }`}
            >
              <div className="text-xs font-medium text-slate-500">Menunggu Penugasan</div>
              <div className="text-2xl font-semibold text-amber-700 tabular-nums mt-2 leading-none">
                {summaryStats.unassigned}
              </div>
              <div className="text-[11px] text-slate-400 mt-1.5">Belum ada mapel & wali</div>
            </button>

            <button
              type="button"
              onClick={() => onOpenSubjectModal?.()}
              className="text-left p-4 sm:p-5 bg-white hover:bg-slate-50/80 transition-colors cursor-pointer"
            >
              <div className="text-xs font-medium text-slate-500">Mapel Aktif</div>
              <div className="text-2xl font-semibold text-slate-900 tabular-nums mt-2 leading-none">
                {summaryStats.subjectsCount}
              </div>
              <div className="text-[11px] font-medium text-sky-800 mt-1.5">Atur mapel →</div>
            </button>
          </div>

          <AnimatedBanner show={Boolean(memberStatus)} bannerKey="gtk-guru-status">
            <div
              role="status"
              className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-3.5 py-2.5 rounded-lg text-xs font-medium"
            >
              {memberStatus}
            </div>
          </AnimatedBanner>
          <AnimatedBanner show={Boolean(memberError)} bannerKey="gtk-guru-error">
            <div
              role="alert"
              className="bg-rose-50 border border-rose-200 text-rose-900 px-3.5 py-2.5 rounded-lg text-xs font-medium"
            >
              {memberError}
            </div>
          </AnimatedBanner>

          {/* View Switcher: Penugasan & Profil vs Tabel GTK */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label="Mode tampilan Data Guru"
              className="inline-flex items-center gap-1 p-1 bg-slate-100/90 border border-slate-200/80 rounded-xl"
            >
              <button
                type="button"
                role="tab"
                aria-selected={guruView === 'assignments'}
                onClick={() => setGuruView('assignments')}
                className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                  guruView === 'assignments'
                    ? 'text-sky-900 font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {guruView === 'assignments' && (
                  <SlidingTabIndicator layoutId="gtk-guru-view-switcher" />
                )}
                <SlidersHorizontal className="w-3.5 h-3.5 relative z-10" aria-hidden="true" />
                <span className="relative z-10">Penugasan &amp; Profil Guru</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={guruView === 'table'}
                onClick={() => setGuruView('table')}
                className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                  guruView === 'table'
                    ? 'text-sky-900 font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {guruView === 'table' && (
                  <SlidingTabIndicator layoutId="gtk-guru-view-switcher" />
                )}
                <Table2 className="w-3.5 h-3.5 relative z-10" aria-hidden="true" />
                <span className="relative z-10">Tabel Data GTK (Dapodik)</span>
              </button>
            </div>
          </div>
        </>
      )}

      {/* Mode Guru -> Tab Penugasan & Profil Master-Detail */}
      {isGuruMode && guruView === 'assignments' ? (
        unifiedGurus.length === 0 ? (
          <AnimatedSection
            delay={0.04}
            className="bg-white border border-slate-200/80 rounded-xl p-8 text-center space-y-3"
          >
            <div className="w-11 h-11 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
              <GraduationCap className="w-5 h-5" aria-hidden="true" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900">
              Belum ada data guru yang terdaftar.
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
              Tambahkan profil guru secara manual lewat tombol <strong>Tambah Guru</strong>, atau saat guru masuk menggunakan akun Google/email terverifikasi, akun mereka otomatis bergabung dan muncul di sini.
            </p>
            <div>
              <button type="button" onClick={openAdd} className={DAPODIK_BTN_PRIMARY}>
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Tambah Guru Pertama
              </button>
            </div>
          </AnimatedSection>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Kolom Kiri: Direktori Guru */}
            <AnimatedSection
              delay={0.04}
              className="lg:col-span-5 bg-white border border-slate-200/80 rounded-xl p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900">
                  Daftar Guru ({filteredGurus.length})
                </h3>
                {statusFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setStatusFilter('all')}
                    className="text-[11px] font-medium text-sky-800 hover:underline cursor-pointer"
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
                  placeholder="Cari nama guru, kode guru, NIP, NUPTK, atau email..."
                  aria-label="Cari guru"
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
                      className={`relative px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                        active
                          ? 'text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                      }`}
                    >
                      {active && (
                        <SlidingTabIndicator
                          layoutId="gtk-teacher-status-filter-indicator"
                          className="bg-sky-800 rounded-lg shadow-xs"
                        />
                      )}
                      <span className="relative z-10">{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              <AnimatedTabPanel panelKey={statusFilter}>
                {filteredGurus.length === 0 ? (
                  <div className="py-8 px-4 text-center border border-dashed border-slate-200 rounded-lg text-xs text-slate-500">
                    Tidak ada guru yang cocok dengan pencarian atau filter saat ini.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
                    {filteredGurus.map((g) => {
                      const isSelected = selectedGuru?.key === g.key;
                      const dirty = isGuruDirty(g);
                      const authoredCount = authoredCountByUid.get(g.memberUid) || 0;
                      const draft = getDraftForGuru(g);
                      const totalAccessCount = draft.subjects.length;

                      return (
                        <button
                          key={g.key}
                          type="button"
                          onClick={() => {
                            setSelectedKey(g.key);
                            setPendingDeleteGuru(null);
                          }}
                          className={`w-full text-left p-3 rounded-xl border transition-all flex items-start gap-3 cursor-pointer ${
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
                            {getInitials(g.displayName)}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs sm:text-[13px] font-semibold text-slate-900 truncate">
                                {g.displayName}
                              </span>
                              {dirty && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-semibold shrink-0">
                                  Belum Disimpan
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate mt-0.5">
                              {g.email || (g.nip ? `NIP: ${g.nip}` : g.ptk?.jenis_ptk || 'Profil GTK')}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 mt-2">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                                  g.hasAuthAccount
                                    ? 'bg-sky-50 text-sky-800 border border-sky-200'
                                    : 'bg-slate-100 text-slate-600 border border-slate-200'
                                }`}
                              >
                                {g.hasAuthAccount ? 'Akun Aktif' : 'Profil GTK'}
                              </span>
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
                                  ? `${totalAccessCount} Mapel`
                                  : authoredCount > 0
                                    ? `${authoredCount} Mapel Mandiri`
                                    : 'Belum Ada Mapel'}
                              </span>
                              {draft.rombels.length > 0 && (
                                <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-100 text-slate-700">
                                  {draft.rombels.length} Kelas
                                </span>
                              )}
                              {draft.homeroomRombels.length > 0 && (
                                <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 text-indigo-900 border border-indigo-200">
                                  Wali: {draft.homeroomRombels.slice().sort(compareRombelIds).join(', ')}
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </AnimatedTabPanel>
            </AnimatedSection>

            {/* Kolom Kanan: Panel Detail Penugasan & Profil Guru */}
            <AnimatedSection
              delay={0.07}
              className="lg:col-span-7 bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-3.5"
            >
              {!selectedGuru ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  Pilih salah satu guru di sebelah kiri untuk mengatur profil GTK dan tanggung jawab penugasannya.
                </div>
              ) : (
                (() => {
                  const draft = getDraftForGuru(selectedGuru);
                  const dirty = isGuruDirty(selectedGuru);
                  const isSaving = savingMemberUid === selectedGuru.memberUid;
                  const authoredSubjects = subjects.filter(
                    (s) => s.authorId === selectedGuru.memberUid,
                  );
                  const activeDetailTab: DetailSectionTab =
                    (detailTab === 'rombels' || detailTab === 'homeroom') && poolRombels.length > 0
                      ? detailTab
                      : 'subjects';

                  return (
                    <>
                      {/* Header Guru Terpilih */}
                      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-200">
                        <div className="flex items-start gap-3 min-w-[210px] flex-1">
                          <div className="w-10 h-10 rounded-full bg-sky-800 text-white flex items-center justify-center text-xs font-bold shrink-0">
                            {getInitials(selectedGuru.displayName)}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate leading-snug">
                                {selectedGuru.displayName}
                              </h3>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                  selectedGuru.hasAuthAccount
                                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                    : 'bg-slate-100 text-slate-600 border border-slate-200'
                                }`}
                              >
                                {selectedGuru.hasAuthAccount
                                  ? 'Akun Login Terhubung'
                                  : 'Profil GTK (Belum Login)'}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-1 mt-1">
                              {selectedGuru.referenceCode && (
                                <ReferenceCodeBadge
                                  code={selectedGuru.referenceCode}
                                  label="Kode Guru"
                                  size="xs"
                                  showPrefixLabel
                                />
                              )}
                              <span className="truncate max-w-full">
                                {selectedGuru.email || 'Email belum diisi'}
                              </span>
                              {selectedGuru.nip && (
                                <>
                                  <span className="text-slate-300" aria-hidden="true">·</span>
                                  <span className="font-mono">NIP: {selectedGuru.nip}</span>
                                </>
                              )}
                              {selectedGuru.ptk?.status_kepegawaian && (
                                <>
                                  <span className="text-slate-300" aria-hidden="true">·</span>
                                  <span>{selectedGuru.ptk.status_kepegawaian}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditFromUnified(selectedGuru)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-sky-800 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 whitespace-nowrap cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                            Edit Profil GTK
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDeleteGuru(selectedGuru)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 whitespace-nowrap cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Hapus
                          </button>
                        </div>
                      </div>

                      {!selectedGuru.hasAuthAccount && (
                        <div className="bg-slate-50 border border-slate-200/90 rounded-lg px-3 py-2 text-[11px] text-slate-600 leading-snug">
                          Guru ini terdaftar dari Data Pokok GTK dan sudah disinkronkan ke seluruh modul (Jadwal, Kelas, Penugasan, Rapor). Jika guru nanti masuk menggunakan email{' '}
                          <strong className="text-slate-800">
                            {selectedGuru.email || '(lengkapi email di Edit Profil GTK)'}
                          </strong>
                          , semua penugasan ini akan otomatis terhubung ke akun login-nya.
                        </div>
                      )}

                      {/* Info Mapel Buatan Sendiri oleh Guru */}
                      {authoredSubjects.length > 0 && (
                        <div className="bg-sky-50/70 border border-sky-200 rounded-lg px-3 py-2 text-[11px] text-sky-950 flex items-start gap-2 leading-snug">
                          <GraduationCap
                            className="w-3.5 h-3.5 text-sky-800 shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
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
                            className={`relative inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 ${
                              activeDetailTab === 'subjects'
                                ? 'text-sky-900 font-semibold'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {activeDetailTab === 'subjects' && (
                              <SlidingTabIndicator layoutId="gtk-teacher-detail-tab-indicator" />
                            )}
                            <span className="relative z-10 inline-flex items-center gap-1.5">
                              <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>
                                Mapel ({draft.subjects.length}/{subjects.length})
                              </span>
                            </span>
                          </button>

                          {poolRombels.length > 0 && (
                            <button
                              type="button"
                              role="tab"
                              aria-selected={activeDetailTab === 'rombels'}
                              onClick={() => setDetailTab('rombels')}
                              className={`relative inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 ${
                                activeDetailTab === 'rombels'
                                  ? 'text-emerald-900 font-semibold'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {activeDetailTab === 'rombels' && (
                                <SlidingTabIndicator layoutId="gtk-teacher-detail-tab-indicator" />
                              )}
                              <span className="relative z-10 inline-flex items-center gap-1.5">
                                <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>
                                  Batasi Kelas (
                                  {draft.rombels.length === 0 ? 'Semua' : draft.rombels.length})
                                </span>
                              </span>
                            </button>
                          )}

                          {poolRombels.length > 0 && (
                            <button
                              type="button"
                              role="tab"
                              aria-selected={activeDetailTab === 'homeroom'}
                              data-testid="teacher-tab-homeroom"
                              onClick={() => setDetailTab('homeroom')}
                              className={`relative inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 ${
                                activeDetailTab === 'homeroom'
                                  ? 'text-indigo-900 font-semibold'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {activeDetailTab === 'homeroom' && (
                                <SlidingTabIndicator layoutId="gtk-teacher-detail-tab-indicator" />
                              )}
                              <span className="relative z-10 inline-flex items-center gap-1.5">
                                <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Wali Kelas ({draft.homeroomRombels.length})</span>
                              </span>
                            </button>
                          )}
                        </div>

                        {activeDetailTab === 'subjects' && subjects.length > 0 && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setAllSubjectsForGuru(selectedGuru, true)}
                              className="px-2.5 py-1 text-[11px] font-medium text-sky-800 bg-sky-50 border border-sky-200 rounded-md hover:bg-sky-100 whitespace-nowrap cursor-pointer"
                            >
                              Pilih Semua
                            </button>
                            <button
                              type="button"
                              onClick={() => setAllSubjectsForGuru(selectedGuru, false)}
                              className="px-2.5 py-1 text-[11px] font-medium text-slate-600 bg-slate-100 border border-slate-200 rounded-md hover:bg-slate-200/70 whitespace-nowrap cursor-pointer"
                            >
                              Kosongkan
                            </button>
                          </div>
                        )}

                        {activeDetailTab === 'rombels' && poolRombels.length > 0 && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setAllRombelsForGuru(selectedGuru, true)}
                              className="px-2.5 py-1 text-[11px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 whitespace-nowrap cursor-pointer"
                            >
                              Pilih Semua
                            </button>
                            <button
                              type="button"
                              onClick={() => setAllRombelsForGuru(selectedGuru, false)}
                              className="px-2.5 py-1 text-[11px] font-medium text-slate-600 bg-slate-100 border border-slate-200 rounded-md hover:bg-slate-200/70 whitespace-nowrap cursor-pointer"
                            >
                              Ikuti Mapel
                            </button>
                          </div>
                        )}

                        {activeDetailTab === 'homeroom' && poolRombels.length > 0 && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setAllHomeroomForGuru(selectedGuru, false)}
                              className="px-2.5 py-1 text-[11px] font-medium text-slate-600 bg-slate-100 border border-slate-200 rounded-md hover:bg-slate-200/70 whitespace-nowrap cursor-pointer"
                            >
                              Kosongkan Wali
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Panel Tab Aktif */}
                      <AnimatedTabPanel panelKey={`${selectedGuru.key}-${activeDetailTab}`}>
                        {activeDetailTab === 'subjects' ? (
                          subjects.length === 0 ? (
                            <div className="p-4 border border-dashed border-amber-300 bg-amber-50/50 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                              <span className="text-amber-900">
                                Belum ada mata pelajaran sekolah. Tambahkan mapel dahulu untuk menugaskannya ke guru.
                              </span>
                              {onOpenSubjectModal && (
                                <button
                                  type="button"
                                  onClick={onOpenSubjectModal}
                                  className="px-3 py-1.5 font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900 whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  Atur Mapel
                                </button>
                              )}
                            </div>
                          ) : (
                            <div className="border border-slate-200 rounded-lg bg-white overflow-hidden">
                              <div className="-mb-px grid grid-cols-1 sm:grid-cols-2 max-h-[300px] overflow-y-auto">
                                {subjects.map((sub) => {
                                  const checked = draft.subjects.includes(sub.id);
                                  const isSelfAuthored = sub.authorId === selectedGuru.memberUid;
                                  const rombelSummary = formatSubjectRombelsSummary(sub, poolRombels);
                                  return (
                                    <button
                                      key={sub.id}
                                      type="button"
                                      onClick={() => toggleGuruSubject(selectedGuru, sub.id)}
                                      title={`${sub.code} — ${sub.name} (${rombelSummary})`}
                                      className={`text-left px-3 py-2 flex items-center justify-between gap-2.5 border-b border-slate-200/80 sm:odd:border-r sm:odd:border-slate-200 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-700 ${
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
                        ) : activeDetailTab === 'rombels' ? (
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
                                          onClick={() => toggleGuruRombel(selectedGuru, r)}
                                          className={`px-2.5 py-1 text-xs font-mono tabular-nums rounded-md border transition-colors cursor-pointer ${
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
                        ) : (
                          <div className="space-y-2">
                            <p className="text-[11px] text-slate-500 leading-relaxed">
                              Tetapkan kelas yang diampu sebagai <strong>Wali Kelas</strong>. Penetapan ini langsung tersinkron ke <strong>Kelas &amp; Kehadiran</strong>, <strong>Rapor PDF/Excel</strong> (termasuk NIP GTK), dan <strong>Rombongan Belajar Dapodik</strong>.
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
                                      const checked = draft.homeroomRombels.includes(r);
                                      const existingUid =
                                        school?.classProfiles?.[r]?.homeroomTeacherUid;
                                      const existingOther =
                                        existingUid && existingUid !== selectedGuru.memberUid
                                          ? schoolMembers.find((tm) => tm.uid === existingUid)
                                              ?.displayName ||
                                            school?.classProfiles?.[r]?.homeroomTeacher ||
                                            'guru lain'
                                          : null;
                                      return (
                                        <button
                                          key={r}
                                          type="button"
                                          data-testid={`teacher-homeroom-${r}`}
                                          title={
                                            existingOther
                                              ? `Saat ini diampu ${existingOther}. Klik untuk mengalihkan ke ${selectedGuru.displayName}.`
                                              : `Tetapkan sebagai Wali Kelas ${r}`
                                          }
                                          onClick={() => toggleGuruHomeroom(selectedGuru, r)}
                                          className={`px-2.5 py-1 text-xs font-mono tabular-nums rounded-md border transition-colors cursor-pointer ${
                                            checked
                                              ? 'bg-indigo-700 text-white border-indigo-700 font-semibold'
                                              : existingOther
                                                ? 'bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100'
                                                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                                          }`}
                                        >
                                          {r}
                                          {existingOther && !checked ? ' *' : ''}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              ))}
                            </div>
                            <p className="text-[11px] text-slate-400">
                              Tanda <strong>*</strong> menandakan kelas tersebut saat ini memiliki wali kelas lain.
                            </p>
                          </div>
                        )}
                      </AnimatedTabPanel>

                      {/* Action Bar Simpan / Batalkan */}
                      <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="text-xs">
                          {dirty ? (
                            <span className="font-medium text-amber-800">
                              Ada perubahan tanggung jawab yang belum disimpan.
                            </span>
                          ) : (
                            <span className="text-slate-500">
                              Tersinkron ke seluruh modul aplikasi &amp; cloud.
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {dirty && (
                            <button
                              type="button"
                              disabled={isSaving}
                              onClick={() => resetGuruDraft(selectedGuru.memberUid)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                              Batalkan
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={!dirty || isSaving || !onUpdateTeacherAssignment}
                            onClick={() => setPendingSaveGuru(selectedGuru)}
                            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                              dirty && onUpdateTeacherAssignment
                                ? 'bg-sky-800 text-white hover:bg-sky-900 shadow-xs cursor-pointer'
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
        )
      ) : (
        /* Mode Tendik, PtkNonAktif, atau Guru -> Tab Tabel Data GTK (Dapodik) */
        <DapodikDataTable
          columns={columns}
          rows={rows}
          onAdd={!isNonAktif ? openAdd : undefined}
          addLabel={`Tambah ${mode}`}
          exportFilename={`${mode.toLowerCase()}_dapodik.csv`}
          emptyText={`Belum ada data ${meta.title.toLowerCase()}.`}
        />
      )}

      {/* Modal Profil GTK (5 Tab) */}
      <DapodikModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? `Profil GTK: ${form.nama}` : `Tambah ${mode}`}
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="inline-flex max-w-full overflow-x-auto items-center gap-1 p-1 bg-slate-100/90 border border-slate-200/80 rounded-xl">
            {TABS.map((t) => {
              const TabIcon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs whitespace-nowrap cursor-pointer transition-colors ${
                    active
                      ? 'text-slate-900 font-semibold'
                      : 'text-slate-600 font-medium hover:text-slate-900'
                  }`}
                >
                  {active && <SlidingTabIndicator layoutId="dapodik-gtk-modal-tab" />}
                  <TabIcon className="w-3.5 h-3.5 relative z-10" />
                  <span className="relative z-10">{t.label}</span>
                </button>
              );
            })}
          </div>

          {activeTab === 'identitas' && (
            <div className="space-y-3">
              {isGuruMode && (
                <div className="p-2.5 rounded-lg bg-sky-50/80 border border-sky-200/80 text-[11px] text-sky-900 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Perubahan <strong>Nama, Email, dan NIP</strong> otomatis disinkronkan ke Penjadwalan, Penugasan Mapel, Kelas &amp; Kehadiran, serta Rapor.
                  </span>
                  {form.referenceCode && (
                    <ReferenceCodeBadge
                      code={form.referenceCode}
                      label="Kode Guru"
                      size="xs"
                      showPrefixLabel
                    />
                  )}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <DapodikFormField label="Nama Lengkap & Gelar" required>
                  <input
                    required
                    className={DAPODIK_INPUT_CLS}
                    value={form.nama}
                    onChange={(e) => setForm({ ...form, nama: e.target.value })}
                  />
                </DapodikFormField>
                <DapodikFormField label="NIK (16 digit)">
                  <div className="flex gap-1.5">
                    <input
                      type={showNik ? 'text' : 'password'}
                      className={DAPODIK_INPUT_CLS}
                      value={form.nik}
                      onChange={(e) => setForm({ ...form, nik: e.target.value })}
                    />
                    <button
                      type="button"
                      onClick={() => setShowNik((v) => !v)}
                      className="px-2.5 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50 cursor-pointer"
                      title={showNik ? 'Sembunyikan NIK' : 'Tampilkan NIK'}
                    >
                      {showNik ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </DapodikFormField>
                <DapodikFormField label="NUPTK">
                  <input
                    className={DAPODIK_INPUT_CLS}
                    value={form.nuptk}
                    onChange={(e) => setForm({ ...form, nuptk: e.target.value })}
                  />
                </DapodikFormField>
                <DapodikFormField label="Jenis Kelamin">
                  <select
                    className={DAPODIK_INPUT_CLS}
                    value={form.jk}
                    onChange={(e) => setForm({ ...form, jk: e.target.value as 'L' | 'P' })}
                  >
                    <option value="L">Laki-laki</option>
                    <option value="P">Perempuan</option>
                  </select>
                </DapodikFormField>
                <DapodikFormField label="Tempat Lahir">
                  <input
                    className={DAPODIK_INPUT_CLS}
                    value={form.tempat_lahir || ''}
                    onChange={(e) => setForm({ ...form, tempat_lahir: e.target.value })}
                  />
                </DapodikFormField>
                <DapodikFormField label="Tanggal Lahir">
                  <input
                    type="date"
                    className={DAPODIK_INPUT_CLS}
                    value={form.tgl_lahir || ''}
                    onChange={(e) => setForm({ ...form, tgl_lahir: e.target.value })}
                  />
                </DapodikFormField>
                <DapodikFormField label="Agama">
                  <select
                    className={DAPODIK_INPUT_CLS}
                    value={form.agama || 'Islam'}
                    onChange={(e) => setForm({ ...form, agama: e.target.value })}
                  >
                    <option>Islam</option>
                    <option>Kristen</option>
                    <option>Katolik</option>
                    <option>Hindu</option>
                    <option>Buddha</option>
                    <option>Khonghucu</option>
                  </select>
                </DapodikFormField>
                <DapodikFormField label="Nomor Telepon">
                  <input
                    className={DAPODIK_INPUT_CLS}
                    value={form.telepon || ''}
                    onChange={(e) => setForm({ ...form, telepon: e.target.value })}
                  />
                </DapodikFormField>
                <DapodikFormField label="Email (untuk penautan akun login)">
                  <input
                    type="email"
                    className={DAPODIK_INPUT_CLS}
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  />
                </DapodikFormField>
                <DapodikFormField label="Alamat Lengkap">
                  <input
                    className={DAPODIK_INPUT_CLS}
                    value={form.alamat || ''}
                    onChange={(e) => setForm({ ...form, alamat: e.target.value })}
                  />
                </DapodikFormField>
              </div>
            </div>
          )}

          {activeTab === 'kepegawaian' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <DapodikFormField label="Kategori GTK">
                <select
                  className={DAPODIK_INPUT_CLS}
                  value={form.kategori}
                  onChange={(e) => setForm({ ...form, kategori: e.target.value as 'Guru' | 'Tendik' })}
                >
                  <option value="Guru">Guru</option>
                  <option value="Tendik">Tendik</option>
                </select>
              </DapodikFormField>
              <DapodikFormField label="Status Kepegawaian">
                <select
                  className={DAPODIK_INPUT_CLS}
                  value={form.status_kepegawaian}
                  onChange={(e) => setForm({ ...form, status_kepegawaian: e.target.value })}
                >
                  <option>PNS</option>
                  <option>PPPK</option>
                  <option>GTY/PTY</option>
                  <option>Guru Honor Sekolah</option>
                  <option>Tenaga Honor Sekolah</option>
                </select>
              </DapodikFormField>
              <DapodikFormField label="NIP (ASN)">
                <input
                  className={DAPODIK_INPUT_CLS}
                  value={form.nip}
                  onChange={(e) => setForm({ ...form, nip: e.target.value })}
                />
              </DapodikFormField>
              <DapodikFormField label="Jenis GTK">
                <input
                  className={DAPODIK_INPUT_CLS}
                  value={form.jenis_ptk}
                  onChange={(e) => setForm({ ...form, jenis_ptk: e.target.value })}
                />
              </DapodikFormField>
              <DapodikFormField label="Pangkat">
                <input
                  className={DAPODIK_INPUT_CLS}
                  placeholder="Contoh: Penata Muda"
                  value={form.pangkat || ''}
                  onChange={(e) => setForm({ ...form, pangkat: e.target.value })}
                />
              </DapodikFormField>
              <DapodikFormField label="Golongan">
                <input
                  className={DAPODIK_INPUT_CLS}
                  placeholder="Contoh: III/a"
                  value={form.golongan || ''}
                  onChange={(e) => setForm({ ...form, golongan: e.target.value })}
                />
              </DapodikFormField>
              <DapodikFormField label="Tanggal Mulai Bertugas (TMT Tugas)">
                <input
                  type="date"
                  className={DAPODIK_INPUT_CLS}
                  value={form.tmt_tugas || ''}
                  onChange={(e) => setForm({ ...form, tmt_tugas: e.target.value })}
                />
              </DapodikFormField>
              <DapodikFormField label="TMT Pengangkatan / PNS">
                <input
                  type="date"
                  className={DAPODIK_INPUT_CLS}
                  value={form.tmt_pns}
                  onChange={(e) => setForm({ ...form, tmt_pns: e.target.value })}
                />
              </DapodikFormField>
              <DapodikFormField label="Unit Kerja">
                <input
                  className={DAPODIK_INPUT_CLS}
                  value={form.unit_kerja || ''}
                  onChange={(e) => setForm({ ...form, unit_kerja: e.target.value })}
                />
              </DapodikFormField>
              <DapodikFormField label="Mata Pelajaran Utama">
                <input
                  className={DAPODIK_INPUT_CLS}
                  value={form.mapel}
                  onChange={(e) => setForm({ ...form, mapel: e.target.value })}
                />
              </DapodikFormField>
              <DapodikFormField label="Status Keaktifan">
                <select
                  className={DAPODIK_INPUT_CLS}
                  value={form.aktif ? 'true' : 'false'}
                  onChange={(e) => setForm({ ...form, aktif: e.target.value === 'true' })}
                >
                  <option value="true">Aktif</option>
                  <option value="false">Non-Aktif / Keluar</option>
                </select>
              </DapodikFormField>
              {!form.aktif && (
                <>
                  <DapodikFormField label="Alasan Keluar">
                    <select
                      className={DAPODIK_INPUT_CLS}
                      value={form.alasan_keluar || 'Mutasi'}
                      onChange={(e) => setForm({ ...form, alasan_keluar: e.target.value })}
                    >
                      <option>Pensiun</option>
                      <option>Mutasi</option>
                      <option>Dikeluarkan</option>
                      <option>Mengundurkan Diri</option>
                      <option>Wafat</option>
                    </select>
                  </DapodikFormField>
                  <DapodikFormField label="Tanggal Keluar">
                    <input
                      type="date"
                      className={DAPODIK_INPUT_CLS}
                      value={form.tgl_keluar || ''}
                      onChange={(e) => setForm({ ...form, tgl_keluar: e.target.value })}
                    />
                  </DapodikFormField>
                </>
              )}
            </div>
          )}

          {activeTab === 'pendidikan' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <DapodikFormField label="Jenjang Terakhir">
                <select
                  className={DAPODIK_INPUT_CLS}
                  value={form.pendidikan?.jenjang_terakhir || 'S1'}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      pendidikan: { ...form.pendidikan!, jenjang_terakhir: e.target.value },
                    })
                  }
                >
                  <option>SMA/SMK</option>
                  <option>D2</option>
                  <option>D3</option>
                  <option>D4</option>
                  <option>S1</option>
                  <option>S2</option>
                  <option>S3</option>
                </select>
              </DapodikFormField>
              <DapodikFormField label="Program Studi">
                <input
                  className={DAPODIK_INPUT_CLS}
                  placeholder="Contoh: PGSD"
                  value={form.pendidikan?.program_studi || ''}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      pendidikan: { ...form.pendidikan!, program_studi: e.target.value },
                    })
                  }
                />
              </DapodikFormField>
              <DapodikFormField label="Perguruan Tinggi / Sekolah">
                <input
                  className={DAPODIK_INPUT_CLS}
                  value={form.pendidikan?.perguruan_tinggi || ''}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      pendidikan: { ...form.pendidikan!, perguruan_tinggi: e.target.value },
                    })
                  }
                />
              </DapodikFormField>
              <DapodikFormField label="Tahun Lulus">
                <input
                  className={DAPODIK_INPUT_CLS}
                  placeholder="Contoh: 2016"
                  value={form.pendidikan?.tahun_lulus || ''}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      pendidikan: { ...form.pendidikan!, tahun_lulus: e.target.value },
                    })
                  }
                />
              </DapodikFormField>
              <DapodikFormField label="Nomor Ijazah (opsional)">
                <input
                  className={DAPODIK_INPUT_CLS}
                  value={form.pendidikan?.no_ijazah || ''}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      pendidikan: { ...form.pendidikan!, no_ijazah: e.target.value },
                    })
                  }
                />
              </DapodikFormField>
            </div>
          )}

          {activeTab === 'kompetensi' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <DapodikFormField label="Status Sertifikasi">
                <select
                  className={DAPODIK_INPUT_CLS}
                  value={form.sertifikasi}
                  onChange={(e) => setForm({ ...form, sertifikasi: e.target.value })}
                >
                  <option>Sudah</option>
                  <option>Belum</option>
                  <option>-</option>
                </select>
              </DapodikFormField>
              <DapodikFormField label="Bidang Sertifikasi">
                <input
                  className={DAPODIK_INPUT_CLS}
                  placeholder="Contoh: Guru Kelas SD"
                  value={form.kompetensi?.bidang_sertifikasi || ''}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      kompetensi: { ...form.kompetensi!, bidang_sertifikasi: e.target.value },
                    })
                  }
                />
              </DapodikFormField>
              <DapodikFormField label="Tahun Sertifikasi">
                <input
                  className={DAPODIK_INPUT_CLS}
                  value={form.kompetensi?.tahun_sertifikasi || ''}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      kompetensi: { ...form.kompetensi!, tahun_sertifikasi: e.target.value },
                    })
                  }
                />
              </DapodikFormField>
              <DapodikFormField label="No. Sertifikat Pendidik">
                <input
                  className={DAPODIK_INPUT_CLS}
                  value={form.kompetensi?.no_sertifikat || ''}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      kompetensi: { ...form.kompetensi!, no_sertifikat: e.target.value },
                    })
                  }
                />
              </DapodikFormField>
              <DapodikFormField label="Riwayat Pelatihan / Pengembangan Kompetensi">
                <textarea
                  rows={3}
                  className={DAPODIK_TEXTAREA_CLS}
                  value={form.kompetensi?.riwayat_pelatihan || ''}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      kompetensi: { ...form.kompetensi!, riwayat_pelatihan: e.target.value },
                    })
                  }
                />
              </DapodikFormField>
              <DapodikFormField label="Lisensi / Kompetensi Tambahan">
                <textarea
                  rows={3}
                  className={DAPODIK_TEXTAREA_CLS}
                  value={form.kompetensi?.lisensi_tambahan || ''}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      kompetensi: { ...form.kompetensi!, lisensi_tambahan: e.target.value },
                    })
                  }
                />
              </DapodikFormField>
            </div>
          )}

          {activeTab === 'penugasan' && (
            <div className="space-y-4">
              <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-900">
                Identitas GTK terpisah dari riwayat penugasan. Penugasan aktif dari tab <strong>Penugasan &amp; Profil Guru</strong> otomatis tampil dengan label <strong>Sinkron e-Rapor</strong>; Anda juga dapat menambah catatan SK historis di bawah ini.
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <select
                  className={DAPODIK_INPUT_CLS}
                  value={draftPenugasan.peran}
                  onChange={(e) => setDraftPenugasan({ ...draftPenugasan, peran: e.target.value })}
                >
                  <option>Guru Kelas</option>
                  <option>Guru Mata Pelajaran</option>
                  <option>Wali Kelas</option>
                  <option>Kepala Sekolah</option>
                  <option>Operator Sekolah</option>
                  <option>Pembina Ekstrakurikuler</option>
                  <option>Tugas Tambahan</option>
                </select>
                <input
                  className={DAPODIK_INPUT_CLS}
                  placeholder="Rombel / Unit / Mapel"
                  value={draftPenugasan.unit_atau_rombel}
                  onChange={(e) =>
                    setDraftPenugasan({ ...draftPenugasan, unit_atau_rombel: e.target.value })
                  }
                />
                <input
                  className={DAPODIK_INPUT_CLS}
                  placeholder="No. SK Penugasan"
                  value={draftPenugasan.no_sk || ''}
                  onChange={(e) => setDraftPenugasan({ ...draftPenugasan, no_sk: e.target.value })}
                />
                <input
                  type="date"
                  className={DAPODIK_INPUT_CLS}
                  value={draftPenugasan.tgl_mulai}
                  onChange={(e) =>
                    setDraftPenugasan({ ...draftPenugasan, tgl_mulai: e.target.value })
                  }
                />
                <select
                  className={DAPODIK_SELECT_CLS}
                  value={draftPenugasan.status}
                  onChange={(e) =>
                    setDraftPenugasan({
                      ...draftPenugasan,
                      status: e.target.value as 'Aktif' | 'Selesai',
                    })
                  }
                >
                  <option value="Aktif">Aktif</option>
                  <option value="Selesai">Selesai</option>
                </select>
                <button type="button" onClick={handleAddPenugasan} className={DAPODIK_BTN_PRIMARY}>
                  <Plus className="w-3.5 h-3.5" /> Tambah Riwayat
                </button>
              </div>
              <div className="border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3">Peran</th>
                      <th className="py-2 px-3">Unit / Rombel</th>
                      <th className="py-2 px-3">No. SK</th>
                      <th className="py-2 px-3">Mulai</th>
                      <th className="py-2 px-3">Status</th>
                      <th className="py-2 px-3 text-center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(form.penugasanHistory || []).length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-5 text-center text-slate-400">
                          Belum ada riwayat penugasan.
                        </td>
                      </tr>
                    ) : (
                      (form.penugasanHistory || []).map((p) => {
                        const isAutoSynced = p.id.startsWith('auto-hist-');
                        return (
                          <tr key={p.id}>
                            <td className="py-2 px-3 font-semibold text-slate-900">{p.peran}</td>
                            <td className="py-2 px-3">{p.unit_atau_rombel}</td>
                            <td className="py-2 px-3 font-mono text-[11px]">{p.no_sk || '-'}</td>
                            <td className="py-2 px-3">{p.tgl_mulai}</td>
                            <td className="py-2 px-3">
                              <DapodikStatusBadge tone={p.status === 'Aktif' ? 'emerald' : 'neutral'}>
                                {p.status}
                              </DapodikStatusBadge>
                            </td>
                            <td className="py-2 px-3 text-center">
                              {isAutoSynced ? (
                                <span className="text-[10px] text-slate-400">Auto</span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => removePenugasan(p.id)}
                                  className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className={DAPODIK_BTN_SECONDARY}
            >
              Batal
            </button>
            <button type="submit" className={DAPODIK_BTN_PRIMARY}>
              Simpan Data GTK
            </button>
          </div>
        </form>
      </DapodikModal>

      {/* Konfirmasi Simpan Penugasan Guru */}
      <ConfirmModal
        isOpen={Boolean(pendingSaveGuru)}
        title="Konfirmasi Simpan Tanggung Jawab Guru"
        description={
          pendingSaveGuru ? (
            <>
              Yakin ingin menyimpan penugasan{' '}
              <span className="font-semibold text-slate-900">
                {getDraftForGuru(pendingSaveGuru).subjects.length} mata pelajaran
              </span>{' '}
              untuk{' '}
              <span className="font-semibold text-slate-900">{pendingSaveGuru.displayName}</span>
              {getDraftForGuru(pendingSaveGuru).rombels.length > 0
                ? ` pada ${getDraftForGuru(pendingSaveGuru).rombels.length} kelas terpilih`
                : ' (mengikuti kelas masing-masing mapel)'}
              {getDraftForGuru(pendingSaveGuru).homeroomRombels.length > 0
                ? `, serta Wali Kelas ${getDraftForGuru(pendingSaveGuru).homeroomRombels.slice().sort(compareRombelIds).join(', ')}`
                : ''}
              ? Perubahan akan disinkronkan ke seluruh modul aplikasi.
            </>
          ) : null
        }
        variant="primary"
        confirmLabel="Ya, Simpan & Sinkronkan"
        cancelLabel="Batal"
        isProcessing={Boolean(
          pendingSaveGuru && savingMemberUid === pendingSaveGuru.memberUid,
        )}
        onCancel={() => setPendingSaveGuru(null)}
        onConfirm={async () => {
          if (pendingSaveGuru) {
            await handleSaveGuruAssignment(pendingSaveGuru);
          }
        }}
      />

      {/* Konfirmasi Hapus Guru & Akun Terkait */}
      <ConfirmModal
        isOpen={Boolean(pendingDeleteGuru)}
        title="Konfirmasi Hapus Data & Akun Guru"
        description={
          pendingDeleteGuru ? (
            <>
              Yakin ingin menghapus{' '}
              <span className="font-semibold text-slate-900">{pendingDeleteGuru.displayName}</span>{' '}
              ({pendingDeleteGuru.email || pendingDeleteGuru.memberUid}) dari Data Pokok GTK &amp;
              daftar guru sekolah?
              {pendingDeleteGuru.hasAuthAccount && (
                <>
                  {' '}
                  Mapel yang dibuat akun ini, semua nilai di mapel tersebut, dan nilai yang
                  dibuatnya di mapel lain akan dihapus. Akun login Firebase tidak ikut dihapus.
                </>
              )}
            </>
          ) : null
        }
        variant="danger"
        confirmLabel="Ya, Hapus Guru"
        cancelLabel="Batal"
        isProcessing={isDeletingGuru}
        onCancel={() => setPendingDeleteGuru(null)}
        onConfirm={async () => {
          if (pendingDeleteGuru) {
            await handleConfirmDeleteGuru(pendingDeleteGuru);
          }
        }}
      />
    </div>
  );
};
