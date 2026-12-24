import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cloud,
  CloudOff,
  Loader2,
  Menu,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { ConfirmModal } from '../../shared/components/ConfirmModal';
import type {
  GradingConfig,
  RombelId,
  SchoolMemberRecord,
  SchoolProfile,
  Semester,
  Student,
  StudentSubjectGrade,
  SubjectInfo,
  TeachingAssignment,
  TeachingSchedule,
} from '../../types/rapor';
import type {
  DapodikAuditLogItem,
  DapodikBangunanItem,
  DapodikEkskulMasterItem,
  DapodikImportExportJobItem,
  DapodikJadwalItem,
  DapodikKurikulumItem,
  DapodikNilaiItem,
  DapodikPdExtended,
  DapodikPdHistoryEntry,
  DapodikPdKeluarItem,
  DapodikPembelajaranItem,
  DapodikPenugasanItem,
  DapodikPesanItem,
  DapodikPtkItem,
  DapodikReferensiItem,
  DapodikRombelItem,
  DapodikRouteId,
  DapodikRuangItem,
  DapodikSaranaItem,
  DapodikSekolahData,
  DapodikSettings,
  DapodikState,
  DapodikSyncLogItem,
  DapodikTanahItem,
} from '../../types/dapodik';
import {
  DAPODIK_NAV_SECTIONS,
  DAPODIK_NAVIGATION_TREE,
  DAPODIK_NILAI_ROUTE_MAP,
  DAPODIK_ROMBEL_ROUTE_MAP,
} from '../../data/dapodikNavigation';
import { createDefaultDapodikState, createSampleDapodikData } from '../../data/dapodikSeed';
import {
  computeDapodikValidation,
  formatDapodikTimestamp,
  loadDapodikState,
  parseDapodikBackupJson,
  saveDapodikState,
} from '../../utils/dapodikEngine';
import type { PromotionPreviewItem } from '../../utils/dapodikValidation';
import {
  applyImportedPeriodikRows,
  downloadPeriodikXlsx,
  type ParsedPeriodikImportRow,
} from '../../utils/periodikXlsx';
import {
  buildContinueSemesterRombels,
  buildImportedStudents,
  buildJadwalFromTeachingSchedules,
  cascadeClearDeletedLinks,
  cascadeRenameBangunan,
  cascadeRenameKurikulum,
  cascadeRenamePtk,
  cascadeRenameRombel,
  cascadeRenameRuang,
  computeRombelSchoolSyncPatch,
  computeUnifiedEkskulRombels,
  computeUnifiedRegulerRombels,
  getDeleteDependentSummary,
  normalizePdExtendedSync,
  projectEkskulMasterToSekolah,
  reconcileDapodikWithCore,
  syncGraduatedStudentsToPdKeluar,
} from '../../utils/dapodikSync';
import {
  diffChangedDapodikSections,
  loadCloudDapodikDocs,
  mergeDapodikCloudDocsIntoState,
  resetCloudDapodikData,
  saveCloudDapodikSections,
} from '../../services/dapodikStorage';
import {
  formatCloudErrorMessage,
  isBootstrappedAdminEmail,
} from '../../services/raporStorage';
import {
  buildManagedPtkMemberUid,
  findMatchingMemberForPtk,
  isManagedPtkMemberUid,
  reconcileGtkTeachersWithMembers,
  type ManagedMemberMergePlan,
} from '../../utils/teacherSync';
import { notifyError, notifyInfo, notifySuccess, notifyWarning } from '../../utils/notifications';
import { DapodikIcon } from './dapodik/DapodikIcon';
import { DapodikDashboardPage } from './dapodik/DapodikDashboardPage';
import { DapodikPesanPage } from './dapodik/DapodikPesanPage';
import { DapodikSekolahPage } from './dapodik/DapodikSekolahPage';
import {
  DapodikAlatAngkutanBukuPage,
  DapodikRuangPage,
  DapodikTanahBangunanPage,
} from './dapodik/DapodikSarprasPage';
import { DapodikGtkPage } from './dapodik/DapodikGtkPage';
import { DapodikPesertaDidikPage } from './dapodik/DapodikPesertaDidikPage';
import { DapodikOrangTuaPage } from './dapodik/DapodikOrangTuaPage';
import { DapodikRombelPage } from './dapodik/DapodikRombelPage';
import { DapodikKurikulumPage } from './dapodik/DapodikKurikulumPage';
import { DapodikPembelajaranPage } from './dapodik/DapodikPembelajaranPage';
import { DapodikPenugasanPage } from './dapodik/DapodikPenugasanPage';
import { DapodikEkskulPage } from './dapodik/DapodikEkskulPage';
import { DapodikPeriodikRiwayatPage } from './dapodik/DapodikPeriodikRiwayatPage';
import { DapodikNilaiPage } from './dapodik/DapodikNilaiPage';
import { DapodikJadwalPage } from './dapodik/DapodikJadwalPage';
import { DapodikValidasiPage } from './dapodik/DapodikValidasiPage';
import { DapodikSinkronisasiPage } from './dapodik/DapodikSinkronisasiPage';
import { DapodikImportExportPage } from './dapodik/DapodikImportExportPage';
import { DapodikReferensiPage } from './dapodik/DapodikReferensiPage';
import { DapodikAuditLogPage } from './dapodik/DapodikAuditLogPage';
import {
  DapodikPengaturanPage,
  DapodikProfilPage,
  DapodikTentangPage,
  DapodikUnduhanPage,
} from './dapodik/DapodikMiscPages';

interface DapodikHubProps {
  schoolId: string;
  school: SchoolProfile;
  config: GradingConfig;
  students: Student[];
  subjects: SubjectInfo[];
  grades: Record<string, StudentSubjectGrade>;
  schedules?: TeachingSchedule[];
  schoolMembers?: SchoolMemberRecord[];
  schoolRombels?: RombelId[];
  adminUids?: string[];
  teachingAssignments?: Record<string, TeachingAssignment>;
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
  onSyncGtkTeacher?: (params: {
    memberUid: string;
    displayName: string;
    email?: string;
    oldName?: string;
    nip?: string;
    jenisPtk?: string;
    aktif?: boolean;
  }) => Promise<SchoolMemberRecord | null>;
  onMergeManagedTeacher?: (plan: ManagedMemberMergePlan) => Promise<void>;
  onRemoveSchoolMember?: (uid: string) => Promise<void>;
  selectedSemester: Semester;
  userName: string;
  userEmail: string;
  isAdmin: boolean;
  isSyncingCloud: boolean;
  onSyncCloud: () => Promise<void>;
  onSaveSchoolProfile: (patch: Partial<SchoolProfile>) => Promise<void>;
  onUpdateStudent: (updated: Student) => void;
  onBatchUpdateStudents?: (updatedList: Student[]) => void;
  onImportStudents?: (newStudents: Student[]) => void;
  routeId?: DapodikRouteId;
  onNavigateRoute?: (routeId: DapodikRouteId) => void;
  embeddedInAppShell?: boolean;
}

type DapodikCollectionKey =
  | 'tanah'
  | 'bangunan'
  | 'ruang'
  | 'sarana'
  | 'ptk'
  | 'pdKeluar'
  | 'rombel'
  | 'nilai'
  | 'jadwal'
  | 'kurikulum'
  | 'pembelajaran'
  | 'penugasan'
  | 'ekskulMaster'
  | 'referensi'
  | 'pesan';

const MAX_AUDIT_LOGS = 150;

export const DapodikHub: React.FC<DapodikHubProps> = ({
  schoolId,
  school,
  config,
  students,
  subjects,
  grades,
  schedules = [],
  schoolMembers = [],
  schoolRombels = [],
  adminUids,
  teachingAssignments = {},
  isRefreshingMembers = false,
  onRefreshMembers,
  onOpenSubjectModal,
  onOpenAdminPanel,
  onUpdateTeacherAssignment,
  onSyncGtkTeacher,
  onMergeManagedTeacher,
  onRemoveSchoolMember,
  selectedSemester,
  userName,
  userEmail,
  isAdmin,
  isSyncingCloud,
  onSyncCloud,
  onSaveSchoolProfile,
  onUpdateStudent,
  onBatchUpdateStudents,
  onImportStudents,
  routeId,
  onNavigateRoute,
  embeddedInAppShell = false,
}) => {
  const [state, setState] = useState<DapodikState>(() => loadDapodikState(schoolId));
  const [activeRoute, setActiveRoute] = useState<DapodikRouteId>(routeId || 'dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    if (routeId && routeId !== activeRoute) {
      setActiveRoute(routeId);
    }
  }, [routeId, activeRoute]);
  const [quickFilter, setQuickFilter] = useState('');
  const [cloudStatus, setCloudStatus] = useState<'loading' | 'synced' | 'saving' | 'error'>('loading');
  const [cloudErrorMsg, setCloudErrorMsg] = useState<string | null>(null);
  const lastSyncedStateRef = useRef<DapodikState | null>(null);
  const skipNextCloudSaveRef = useRef(true);
  const hasCompletedInitialPullRef = useRef(false);
  const syncedManagedUidsRef = useRef<Set<string>>(new Set());
  const mergedManagedPairsRef = useRef<Set<string>>(new Set());
  const saveTimerRef = useRef<number | null>(null);
  const pendingCloudSaveRef = useRef<{
    snapshot: DapodikState;
    sections?: ReturnType<typeof diffChangedDapodikSections>;
  } | null>(null);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    'pd-group': false,
    'gtk-group': false,
    'sarpras-group': false,
    'rombel-group': false,
    'periodik-group': false,
    'validasi-group': false,
    'nilai-group': false,
  });
  const [pendingDelete, setPendingDelete] = useState<{
    key: DapodikCollectionKey;
    id: string;
    label: string;
    msg: string;
    warning: string | null;
  } | null>(null);

  const actorLabel = userName || userEmail || 'Admin';

  const makeAuditEntry = useCallback(
    (
      modul: string,
      aksi: DapodikAuditLogItem['aksi'],
      entitas: string,
      ringkasan: string,
      recordId?: string,
    ): DapodikAuditLogItem => ({
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      waktu: formatDapodikTimestamp(),
      modul,
      aksi,
      entitas,
      record_id: recordId,
      ringkasan,
      aktor: actorLabel,
    }),
    [actorLabel],
  );

  const appendAudit = useCallback(
    (
      prev: DapodikState,
      modul: string,
      aksi: DapodikAuditLogItem['aksi'],
      entitas: string,
      ringkasan: string,
      recordId?: string,
    ): DapodikAuditLogItem[] => [
      makeAuditEntry(modul, aksi, entitas, ringkasan, recordId),
      ...(prev.auditLogs || []),
    ].slice(0, MAX_AUDIT_LOGS),
    [makeAuditEntry],
  );

  const flushPendingCloudSave = useCallback(async () => {
    if (!schoolId || !isAdmin) return;
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const pending = pendingCloudSaveRef.current;
    if (!pending) return;
    pendingCloudSaveRef.current = null;
    setCloudStatus('saving');
    try {
      await saveCloudDapodikSections(schoolId, pending.snapshot, pending.sections);
      lastSyncedStateRef.current = pending.snapshot;
      setCloudStatus('synced');
      setCloudErrorMsg(null);
    } catch (err) {
      const msg = formatCloudErrorMessage(err);
      setCloudStatus('error');
      setCloudErrorMsg(msg);
      pendingCloudSaveRef.current = pending;
      notifyWarning(`Data tersimpan di lokal; sinkron cloud tertunda (${msg}).`);
    }
  }, [schoolId, isAdmin]);

  const pullDapodikFromCloud = useCallback(
    async (silent = true) => {
      if (!schoolId || !isAdmin) {
        hasCompletedInitialPullRef.current = true;
        setCloudStatus('error');
        return;
      }
      setCloudStatus('loading');
      setCloudErrorMsg(null);
      try {
        const localBase = loadDapodikState(schoolId);
        const { hasCloudData, docsBySection } = await loadCloudDapodikDocs(schoolId);
        if (hasCloudData) {
          const merged = mergeDapodikCloudDocsIntoState(localBase, docsBySection);
          skipNextCloudSaveRef.current = true;
          lastSyncedStateRef.current = merged;
          setState(merged);
          saveDapodikState(merged, schoolId);
          setCloudStatus('synced');
          if (!silent) {
            notifySuccess('Data Pokok berhasil ditarik dari Cloud Firestore.');
          }
        } else {
          lastSyncedStateRef.current = localBase;
          skipNextCloudSaveRef.current = true;
          setState(localBase);
          setCloudStatus('synced');
          if (!silent) {
            notifyInfo('Belum ada data Pokok di Cloud. Perubahan Anda akan otomatis tersimpan ke Cloud.');
          }
        }
      } catch (err) {
        const msg = formatCloudErrorMessage(err);
        setCloudStatus('error');
        setCloudErrorMsg(msg);
        if (!silent) {
          notifyWarning(`Gagal menarik data dari cloud (${msg}).`);
        }
      } finally {
        hasCompletedInitialPullRef.current = true;
      }
    },
    [schoolId, isAdmin],
  );

  useEffect(() => {
    void pullDapodikFromCloud(true);
  }, [pullDapodikFromCloud]);

  useEffect(() => {
    if (!hasCompletedInitialPullRef.current) return;
    const coreRes = reconcileDapodikWithCore({ state, school, students, subjects });
    const workingState = coreRes.changed ? coreRes.nextState : state;
    const gtkRes = reconcileGtkTeachersWithMembers({
      state: workingState,
      schoolMembers,
      adminUids,
      bootstrappedAdminChecker: isBootstrappedAdminEmail,
      subjects,
      school,
      teachingAssignments,
    });
    if (gtkRes.changed) {
      setState(gtkRes.nextState);
    } else if (coreRes.changed) {
      setState(coreRes.nextState);
    }

    if (onSyncGtkTeacher && gtkRes.membersToCreateOrUpdate.length > 0) {
      for (const item of gtkRes.membersToCreateOrUpdate) {
        if (syncedManagedUidsRef.current.has(item.uid)) continue;
        syncedManagedUidsRef.current.add(item.uid);
        const ptkItem = gtkRes.nextState.ptk.find((p) => p.id === item.ptkId);
        void onSyncGtkTeacher({
          memberUid: item.uid,
          displayName: item.displayName,
          email: item.email,
          nip: ptkItem?.nip,
          jenisPtk: ptkItem?.jenis_ptk,
          aktif: ptkItem?.aktif,
        }).catch(() => {
          syncedManagedUidsRef.current.delete(item.uid);
        });
      }
    }

    if (onMergeManagedTeacher && gtkRes.managedMerges.length > 0) {
      for (const plan of gtkRes.managedMerges) {
        const pairKey = `${plan.fromManagedUid}->${plan.toAuthUid}`;
        if (mergedManagedPairsRef.current.has(pairKey)) continue;
        mergedManagedPairsRef.current.add(pairKey);
        void onMergeManagedTeacher(plan).catch(() => {
          mergedManagedPairsRef.current.delete(pairKey);
        });
      }
    }
  }, [
    state,
    school,
    students,
    subjects,
    schoolMembers,
    adminUids,
    teachingAssignments,
    onSyncGtkTeacher,
    onMergeManagedTeacher,
  ]);

  useEffect(() => {
    saveDapodikState(state, schoolId);

    if (!schoolId || !isAdmin) return;
    if (skipNextCloudSaveRef.current) {
      skipNextCloudSaveRef.current = false;
      return;
    }

    const baseline = lastSyncedStateRef.current;
    const changedSections = baseline
      ? diffChangedDapodikSections(baseline, state)
      : undefined;
    if (changedSections && changedSections.length === 0) return;

    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const snapshot = state;
    pendingCloudSaveRef.current = { snapshot, sections: changedSections };
    setCloudStatus('saving');
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      pendingCloudSaveRef.current = null;
      void saveCloudDapodikSections(schoolId, snapshot, changedSections)
        .then(() => {
          lastSyncedStateRef.current = snapshot;
          setCloudStatus('synced');
          setCloudErrorMsg(null);
        })
        .catch((err) => {
          const msg = formatCloudErrorMessage(err);
          setCloudStatus('error');
          setCloudErrorMsg(msg);
          pendingCloudSaveRef.current = { snapshot, sections: changedSections };
          notifyWarning(`Data tersimpan di lokal; sinkron cloud tertunda (${msg}).`);
        });
    }, 600);

    return () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [state, schoolId, isAdmin]);

  const validation = useMemo(
    () =>
      computeDapodikValidation({
        state,
        school,
        students,
        isCloudConnected: Boolean(schoolId),
      }),
    [state, school, students, schoolId],
  );

  const unreadMessages = useMemo(
    () => state.pesan.filter((m) => !m.dibaca).length,
    [state.pesan],
  );

  const filteredTree = useMemo(() => {
    const q = quickFilter.trim().toLowerCase();
    if (!q) return DAPODIK_NAVIGATION_TREE;
    return DAPODIK_NAVIGATION_TREE.map((item) => {
      if (item.children) {
        const matched = item.children.filter((c) => c.label.toLowerCase().includes(q));
        if (item.label.toLowerCase().includes(q) || matched.length > 0) {
          return { ...item, children: matched.length > 0 ? matched : item.children };
        }
        return null;
      }
      return item.label.toLowerCase().includes(q) ? item : null;
    }).filter((x): x is NonNullable<typeof x> => x !== null);
  }, [quickFilter]);

  const activeBreadcrumb = useMemo(() => {
    for (const item of DAPODIK_NAVIGATION_TREE) {
      const secLabel =
        DAPODIK_NAV_SECTIONS.find((s) => s.id === item.section)?.label || 'Data Pokok Sekolah';
      if (item.id === activeRoute) {
        return { section: secLabel, parent: null as string | null, label: item.label };
      }
      if (item.children) {
        const child = item.children.find((c) => c.id === activeRoute);
        if (child) {
          return { section: secLabel, parent: item.label, label: child.label };
        }
      }
    }
    return { section: 'Data Pokok Sekolah', parent: null, label: 'Dashboard Data Pokok' };
  }, [activeRoute]);

  const navigate = (route: DapodikRouteId) => {
    setActiveRoute(route);
    setMobileNavOpen(false);
    onNavigateRoute?.(route);
  };

  const contextualSubTabs = useMemo<Array<{ id: DapodikRouteId; label: string }>>(() => {
    if (activeRoute === 'PesertaDidik' || activeRoute === 'PesertaDidikKeluar') {
      return [
        { id: 'PesertaDidik', label: 'Peserta Didik Aktif' },
        { id: 'PesertaDidikKeluar', label: 'PD Keluar' },
      ];
    }
    if (activeRoute === 'Guru' || activeRoute === 'Tendik' || activeRoute === 'PtkNonAktif') {
      return [
        { id: 'Guru', label: 'Guru' },
        { id: 'Tendik', label: 'Tendik' },
        { id: 'PtkNonAktif', label: 'GTK Non-Aktif' },
      ];
    }
    if (activeRoute === 'TanahBangunan' || activeRoute === 'Ruang' || activeRoute === 'AlatAngkutanBuku') {
      return [
        { id: 'TanahBangunan', label: 'Tanah & Bangunan' },
        { id: 'Ruang', label: 'Ruang' },
        { id: 'AlatAngkutanBuku', label: 'Alat, Angkutan & Buku' },
      ];
    }
    if (activeRoute in DAPODIK_ROMBEL_ROUTE_MAP) {
      return [
        { id: 'RombonganBelajar', label: 'Reguler' },
        { id: 'KelasRangkap', label: 'Kelas Rangkap' },
        { id: 'Ekstrakurikuler', label: 'Ekskul' },
        { id: 'Wali', label: 'Wali' },
        { id: 'Pilihan', label: 'Matpel Pilihan' },
      ];
    }
    if (activeRoute === 'Kurikulum' || activeRoute === 'Pembelajaran' || activeRoute === 'PenugasanGuru') {
      return [
        { id: 'Kurikulum', label: 'Kurikulum' },
        { id: 'Pembelajaran', label: 'Pembelajaran' },
        { id: 'PenugasanGuru', label: 'Penugasan Guru' },
      ];
    }
    if (activeRoute === 'Jadwal' || activeRoute === 'EkskulMaster') {
      return [
        { id: 'Jadwal', label: 'Jadwal Pendidikan' },
        { id: 'EkskulMaster', label: 'Ekstrakurikuler' },
      ];
    }
    if (activeRoute === 'DataPeriodik' || activeRoute === 'RiwayatPendidikan') {
      return [
        { id: 'DataPeriodik', label: 'Ringkasan Periodik' },
        { id: 'RiwayatPendidikan', label: 'Riwayat & Promosi' },
      ];
    }
    if (activeRoute === 'Validasi' || activeRoute === 'ValidasiPusat' || activeRoute === 'Sinkronisasi' || activeRoute === 'TarikData') {
      return [
        { id: 'Validasi', label: 'Validasi Lokal' },
        { id: 'ValidasiPusat', label: 'Rujukan Pusat' },
        { id: 'Sinkronisasi', label: 'Kompatibilitas Dapodik' },
      ];
    }
    if (
      activeRoute === 'ImportData' ||
      activeRoute === 'ExportData' ||
      activeRoute === 'ImportExport' ||
      activeRoute === 'Referensi' ||
      activeRoute === 'RiwayatPerubahan' ||
      activeRoute === 'pesan' ||
      activeRoute === 'Unduhan' ||
      activeRoute === 'ProfilPengguna' ||
      activeRoute === 'Pengaturan' ||
      activeRoute === 'Tentang' ||
      activeRoute in DAPODIK_NILAI_ROUTE_MAP
    ) {
      return [
        { id: 'ImportData', label: 'Import Data' },
        { id: 'ExportData', label: 'Export Data' },
        { id: 'Referensi', label: 'Referensi' },
        { id: 'RiwayatPerubahan', label: 'Riwayat Perubahan' },
        { id: 'pesan', label: 'Pesan' },
        { id: 'Rapor', label: 'Arsip Nilai' },
        { id: 'Unduhan', label: 'Unduhan' },
        { id: 'Pengaturan', label: 'Pengaturan Modul' },
      ];
    }
    return [];
  }, [activeRoute]);

  const toggleGroup = (id: string) => {
    setExpandedGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const addCollectionItem = <K extends DapodikCollectionKey>(
    key: K,
    item: Omit<DapodikState[K][number], 'id'>,
    msg = 'Data berhasil ditambahkan.',
  ) => {
    const newId = `${key}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    let ptkSyncPayload: {
      memberUid: string;
      displayName: string;
      email?: string;
      nip?: string;
      jenisPtk?: string;
      aktif?: boolean;
    } | null = null;

    let preparedItem = {
      ...(item as Record<string, unknown>),
      id: newId,
    } as Record<string, unknown>;

    if (key === 'ptk') {
      const ptkItem = preparedItem as unknown as DapodikPtkItem;
      if (ptkItem.kategori === 'Guru' && ptkItem.aktif) {
        const adminSet = new Set(adminUids || []);
        const matched = findMatchingMemberForPtk(
          ptkItem,
          schoolMembers,
          adminSet,
          isBootstrappedAdminEmail,
        );
        const resolvedUid =
          matched?.uid || ptkItem.memberUid || buildManagedPtkMemberUid(newId);
        preparedItem = {
          ...preparedItem,
          memberUid: resolvedUid,
          ...(matched?.referenceCode ? { referenceCode: matched.referenceCode } : {}),
        };
        ptkSyncPayload = {
          memberUid: resolvedUid,
          displayName: ptkItem.nama,
          email: ptkItem.email || undefined,
          nip: ptkItem.nip || undefined,
          jenisPtk: ptkItem.jenis_ptk || undefined,
          aktif: ptkItem.aktif,
        };
      }
    }

    const newItem = preparedItem as unknown as DapodikState[K][number];
    const label = String(
      (item as Record<string, unknown>).nama ||
        (item as Record<string, unknown>).judul ||
        (item as Record<string, unknown>).nama_mapel ||
        (item as Record<string, unknown>).ptk_nama ||
        newId,
    );
    setState((prev) => {
      let next: DapodikState = {
        ...prev,
        [key]: [newItem, ...prev[key]] as unknown as DapodikState[K],
        auditLogs: appendAudit(prev, key, 'Tambah', key, `Menambah data "${label}"`, newId),
      };
      if (key === 'rombel') {
        const rmb = newItem as DapodikRombelItem;
        const nama = (rmb.nama || '').trim();
        if (rmb.jenis === 'Ekskul' && nama) {
          const namaLower = nama.toLowerCase();
          const pembinaRaw = (rmb.wali_kelas || '').trim();
          const pembinaClean = pembinaRaw === '-' ? '' : pembinaRaw;
          const ruangRaw = (rmb.ruang || '').trim();
          const ruangClean = ruangRaw === '-' ? '' : ruangRaw;
          const matchedPtk = pembinaClean
            ? prev.ptk.find((p) => p.nama.trim().toLowerCase() === pembinaClean.toLowerCase())
            : undefined;
          const targetStatus: DapodikEkskulMasterItem['status'] =
            rmb.status_rombel === 'Ditutup' ? 'Non-Aktif' : 'Aktif';
          const existingIdx = prev.ekskulMaster.findIndex(
            (e) => e.nama.trim().toLowerCase() === namaLower,
          );
          let nextEkskulMaster: DapodikEkskulMasterItem[];
          if (existingIdx >= 0) {
            nextEkskulMaster = prev.ekskulMaster.map((e, i) =>
              i === existingIdx
                ? {
                    ...e,
                    pembina_nama: pembinaClean || e.pembina_nama,
                    pembina_ptk_id: matchedPtk?.id ?? e.pembina_ptk_id,
                    ruang: ruangClean || e.ruang,
                    status: targetStatus,
                  }
                : e,
            );
          } else {
            nextEkskulMaster = [
              {
                id: `eks-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                nama,
                kategori: 'Pilihan',
                pembina_ptk_id: matchedPtk?.id || '',
                pembina_nama: pembinaClean,
                jadwal: '-',
                ruang: ruangClean,
                anggota_ids: [],
                prestasi: [],
                status: targetStatus,
              },
              ...prev.ekskulMaster,
            ];
          }
          next = {
            ...next,
            ekskulMaster: nextEkskulMaster,
            sekolah: {
              ...next.sekolah,
              ekskul: projectEkskulMasterToSekolah(nextEkskulMaster, students),
            },
          };
        }
      }
      return next;
    });

    if (key === 'rombel') {
      const rmb = item as Partial<DapodikRombelItem>;
      const schoolPatch = computeRombelSchoolSyncPatch({ school, rombel: rmb });
      if (schoolPatch) {
        void onSaveSchoolProfile(schoolPatch).catch(() => {
          notifyWarning('Rombel tersimpan, namun sinkron ke profil kelas/wali kelas tertunda.');
        });
      }
    }

    if (ptkSyncPayload && onSyncGtkTeacher) {
      syncedManagedUidsRef.current.add(ptkSyncPayload.memberUid);
      void onSyncGtkTeacher(ptkSyncPayload).catch(() => {
        notifyWarning('Data GTK tersimpan, namun sinkron guru ke seluruh modul tertunda.');
      });
    }

    notifySuccess(msg);
  };

  const updateCollectionItem = <K extends DapodikCollectionKey>(
    key: K,
    id: string,
    patch: Partial<DapodikState[K][number]>,
    msg = 'Perubahan data berhasil disimpan.',
  ) => {
    let rombelSchoolPatch: Partial<SchoolProfile> | null = null;
    let ptkUpdateSyncPayload: {
      memberUid: string;
      displayName: string;
      email?: string;
      oldName?: string;
      nip?: string;
      jenisPtk?: string;
      aktif?: boolean;
    } | null = null;
    setState((prev) => {
      const list = prev[key] as unknown as Array<Record<string, unknown>>;
      const existing = list.find((it) => it.id === id);
      const nextList = list.map((it) =>
        it.id === id ? { ...it, ...(patch as Record<string, unknown>) } : it,
      );
      let next: DapodikState = {
        ...prev,
        [key]: nextList as unknown as DapodikState[K],
        auditLogs: appendAudit(prev, key, 'Ubah', key, `Mengubah data ID ${id}`, id),
      };

      const oldName = typeof existing?.nama === 'string' ? existing.nama : '';
      const newName =
        typeof (patch as Record<string, unknown>).nama === 'string'
          ? String((patch as Record<string, unknown>).nama)
          : '';
      if (oldName && newName && oldName.trim().toLowerCase() !== newName.trim().toLowerCase()) {
        if (key === 'ptk') next = cascadeRenamePtk(next, id, oldName, newName);
        else if (key === 'bangunan') next = cascadeRenameBangunan(next, id, oldName, newName);
        else if (key === 'ruang') next = cascadeRenameRuang(next, id, oldName, newName);
        else if (key === 'kurikulum') next = cascadeRenameKurikulum(next, oldName, newName);
        else if (key === 'rombel') next = cascadeRenameRombel(next, oldName, newName);
      }

      if (key === 'ptk' && existing) {
        const mergedPtk = {
          ...existing,
          ...(patch as Record<string, unknown>),
        } as unknown as DapodikPtkItem;
        if (mergedPtk.kategori === 'Guru' || existing.kategori === 'Guru') {
          const resolvedUid =
            mergedPtk.memberUid ||
            (mergedPtk.aktif ? buildManagedPtkMemberUid(id) : '');
          if (resolvedUid) {
            ptkUpdateSyncPayload = {
              memberUid: resolvedUid,
              displayName: mergedPtk.nama,
              email: mergedPtk.email || undefined,
              oldName: oldName || undefined,
              nip: mergedPtk.nip || undefined,
              jenisPtk: mergedPtk.jenis_ptk || undefined,
              aktif: mergedPtk.aktif,
            };
          }
        }
      }

      if (key === 'rombel' && existing) {
        const merged = { ...existing, ...(patch as Record<string, unknown>) } as Partial<DapodikRombelItem>;
        rombelSchoolPatch = computeRombelSchoolSyncPatch({
          school,
          rombel: merged,
          previousName: oldName || undefined,
        });

        if (merged.jenis === 'Ekskul') {
          const matchKey = (oldName || merged.nama || '').trim().toLowerCase();
          const newNama = (merged.nama || oldName || '').trim();
          const pembinaRaw = (merged.wali_kelas || '').trim();
          const pembinaClean = pembinaRaw === '-' ? '' : pembinaRaw;
          const ruangRaw = (merged.ruang || '').trim();
          const ruangClean = ruangRaw === '-' ? '' : ruangRaw;
          const matchedPtk = pembinaClean
            ? prev.ptk.find((p) => p.nama.trim().toLowerCase() === pembinaClean.toLowerCase())
            : undefined;
          const targetStatus: DapodikEkskulMasterItem['status'] =
            merged.status_rombel === 'Ditutup' ? 'Non-Aktif' : 'Aktif';
          let eksUpdated = false;
          const nextEkskulMaster = prev.ekskulMaster.map((e) => {
            if (
              e.nama.trim().toLowerCase() === matchKey ||
              (newNama && e.nama.trim().toLowerCase() === newNama.toLowerCase())
            ) {
              eksUpdated = true;
              return {
                ...e,
                nama: newNama || e.nama,
                pembina_nama: merged.wali_kelas !== undefined ? pembinaClean : e.pembina_nama,
                pembina_ptk_id: matchedPtk?.id ?? e.pembina_ptk_id,
                ruang: merged.ruang !== undefined ? ruangClean : e.ruang,
                status: targetStatus,
              };
            }
            return e;
          });
          if (eksUpdated) {
            next = {
              ...next,
              ekskulMaster: nextEkskulMaster,
              sekolah: {
                ...next.sekolah,
                ekskul: projectEkskulMasterToSekolah(nextEkskulMaster, students),
              },
            };
          }
        }
      }

      return next;
    });

    if (rombelSchoolPatch) {
      void onSaveSchoolProfile(rombelSchoolPatch).catch(() => {
        notifyWarning('Perubahan rombel tersimpan, namun sinkron ke profil kelas/wali kelas tertunda.');
      });
    }

    if (ptkUpdateSyncPayload && onSyncGtkTeacher) {
      void onSyncGtkTeacher(ptkUpdateSyncPayload).catch(() => {
        notifyWarning('Profil GTK tersimpan, namun sinkron ke seluruh modul aplikasi tertunda.');
      });
    }

    notifySuccess(msg);
  };

  const deleteCollectionItem = <K extends DapodikCollectionKey>(
    key: K,
    id: string,
    msg = 'Data berhasil dihapus.',
  ) => {
    const existing = (state[key] as unknown as Array<Record<string, unknown>>).find(
      (it) => it.id === id,
    );
    const label = String(
      existing?.nama ||
        existing?.judul ||
        existing?.nama_mapel ||
        existing?.ptk_nama ||
        existing?.kode ||
        'data terpilih',
    );
    const warning = getDeleteDependentSummary(state, key, id, label);
    setPendingDelete({ key, id, label, msg, warning });
  };

  const deleteCollectionItemDirect = <K extends DapodikCollectionKey>(
    key: K,
    id: string,
  ) => {
    const existing = (state[key] as unknown as Array<Record<string, unknown>>).find(
      (it) => it.id === id,
    );
    const label = String(
      existing?.nama ||
        existing?.judul ||
        existing?.nama_mapel ||
        existing?.ptk_nama ||
        existing?.kode ||
        'data terpilih',
    );
    setState((prev) => {
      const filtered: DapodikState = {
        ...prev,
        [key]: (prev[key] as Array<{ id: string }>).filter(
          (it) => it.id !== id,
        ) as unknown as DapodikState[typeof key],
        auditLogs: appendAudit(prev, key, 'Hapus', key, `Menghapus "${label}"`, id),
      };
      return cascadeClearDeletedLinks(filtered, key, id);
    });
  };

  const confirmDeleteCollectionItem = () => {
    if (!pendingDelete) return;
    const { key, id, label, msg } = pendingDelete;
    const deletedPtk =
      key === 'ptk' ? state.ptk.find((p) => p.id === id) || null : null;
    setState((prev) => {
      const filtered: DapodikState = {
        ...prev,
        [key]: (prev[key] as Array<{ id: string }>).filter(
          (it) => it.id !== id,
        ) as unknown as DapodikState[typeof key],
        auditLogs: appendAudit(prev, key, 'Hapus', key, `Menghapus "${label}"`, id),
      };
      return cascadeClearDeletedLinks(filtered, key, id);
    });
    if (deletedPtk?.memberUid && isManagedPtkMemberUid(deletedPtk.memberUid) && onRemoveSchoolMember) {
      void onRemoveSchoolMember(deletedPtk.memberUid).catch(() => {
        // ignore if already removed
      });
    }
    setPendingDelete(null);
    notifyInfo(msg);
  };

  const handleLoadSampleData = () => {
    const sample = createSampleDapodikData();
    setState((prev) => ({
      ...prev,
      sekolah: { ...sample.sekolah },
      tanah: sample.tanah,
      bangunan: sample.bangunan,
      ruang: sample.ruang,
      sarana: sample.sarana,
      ptk: sample.ptk,
      rombel: sample.rombel,
      nilai: sample.nilai,
      jadwal: sample.jadwal,
      auditLogs: appendAudit(prev, 'Pengaturan', 'Tambah', 'Sampel', 'Memuat contoh data Dapodik v2027'),
    }));
    notifySuccess('Contoh data Dapodik v2027 berhasil dimuat.');
  };

  const handleResetDapodikData = () => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    pendingCloudSaveRef.current = null;
    const emptyState = createDefaultDapodikState();
    skipNextCloudSaveRef.current = true;
    lastSyncedStateRef.current = emptyState;
    setState(emptyState);
    if (schoolId && isAdmin) {
      setCloudStatus('saving');
      void resetCloudDapodikData(schoolId)
        .then(() => {
          setCloudStatus('synced');
          setCloudErrorMsg(null);
          notifyInfo('Data modul Data Pokok di lokal & Cloud Firestore telah dikosongkan.');
        })
        .catch((err) => {
          const msg = formatCloudErrorMessage(err);
          setCloudStatus('error');
          setCloudErrorMsg(msg);
          notifyWarning(`Data lokal dikosongkan; penghapusan cloud tertunda (${msg}).`);
        });
    } else {
      notifyInfo('Data lokal modul Data Pokok dikosongkan ke kondisi awal.');
    }
  };

  const handleImportBackupJson = (raw: string) => {
    const parsed = parseDapodikBackupJson(raw);
    if (!parsed) {
      notifyError('File JSON backup Data Pokok tidak valid.');
      return;
    }
    setState((prev) => ({
      ...parsed,
      auditLogs: appendAudit(prev, 'Pengaturan', 'Import', 'Backup JSON', 'Memulihkan backup JSON Data Pokok'),
    }));
    notifySuccess('Backup JSON Data Pokok berhasil dipulihkan.');
  };

  const handleAddSyncLog = (log: Omit<DapodikSyncLogItem, 'id' | 'waktu'>) => {
    const ts = formatDapodikTimestamp();
    setState((prev) => ({
      ...prev,
      lastSync: ts,
      syncLogs: [{ id: `syn-${Date.now()}`, waktu: ts, ...log }, ...prev.syncLogs],
      auditLogs: appendAudit(prev, 'Kompatibilitas', 'Validasi', log.jenis, log.catatan),
    }));
    notifySuccess(`${log.jenis} selesai (${log.status}).`);
  };

  const handleSavePdExtended = (studentId: string, ext: DapodikPdExtended, nikUpdate?: string) => {
    const target = students.find((s) => s.id === studentId);
    const normalized = normalizePdExtendedSync(ext);
    setState((prev) => ({
      ...prev,
      pdExtended: {
        ...prev.pdExtended,
        [studentId]: normalized,
      },
      auditLogs: appendAudit(
        prev,
        'Peserta Didik',
        'Ubah',
        'PD Extended',
        `Memperbarui profil Data Pokok siswa ${target?.name || studentId}`,
        studentId,
      ),
    }));
    if (target && nikUpdate !== undefined && nikUpdate !== (target.nik || '')) {
      onUpdateStudent({ ...target, nik: nikUpdate || undefined });
    }
    notifySuccess('Data Pokok peserta didik berhasil disimpan.');
  };

  const handleMoveStudentToKeluar = (
    student: Student,
    ext: DapodikPdExtended | undefined,
    alasan: string,
    tgl: string,
    ket: string,
  ) => {
    addCollectionItem(
      'pdKeluar',
      {
        studentId: student.id,
        nama: student.name,
        nisn: ext?.nisn || '',
        nik: student.nik || '',
        jk: student.gender,
        tempat_lahir: ext?.tempat_lahir || '',
        tgl_lahir: ext?.tgl_lahir || '',
        agama: ext?.agama || '-',
        rombel: student.rombel,
        alasan_keluar: alasan,
        tgl_keluar: tgl,
        keterangan_keluar: ket,
      },
      `${student.name} dicatat ke daftar PD Keluar.`,
    );
  };

  const handleConfirmPromotion = (
    items: PromotionPreviewItem[],
    academicYear: string,
    semester: '1' | '2',
  ) => {
    const today = new Date().toISOString().slice(0, 10);
    const actionable = items.filter((i) => i.action === 'Naik Kelas' || i.action === 'Lulus');
    if (actionable.length === 0) return;

    setState((prev) => {
      const nextExt = { ...prev.pdExtended };
      for (const it of actionable) {
        const existing = nextExt[it.studentId] || {
          studentId: it.studentId,
          nisn: '',
          tempat_lahir: '',
          tgl_lahir: '',
          agama: 'Islam',
          alamat: '',
          nama_ayah: '',
          status_hidup_ayah: 'Masih Hidup' as const,
          nama_ibu: '',
          status_hidup_ibu: 'Masih Hidup' as const,
        };
        const entry: DapodikPdHistoryEntry = {
          id: `hist-${Date.now()}-${it.studentId.slice(0, 6)}`,
          tanggal: today,
          tahun_ajaran: academicYear,
          semester,
          jenis: it.action === 'Lulus' ? 'Lulus' : 'Kenaikan Kelas',
          dari: it.fromRombel,
          ke: it.toRombel,
          keterangan: it.note,
        };
        nextExt[it.studentId] = {
          ...existing,
          riwayatPendidikan: [entry, ...(existing.riwayatPendidikan || [])],
        };
      }
      const nextPdKeluar = syncGraduatedStudentsToPdKeluar({
        items: actionable,
        students,
        pdExtended: nextExt,
        existingPdKeluar: prev.pdKeluar,
        todayIso: today,
      });
      return {
        ...prev,
        pdExtended: nextExt,
        pdKeluar: nextPdKeluar,
        auditLogs: appendAudit(
          prev,
          'Riwayat Pendidikan',
          'Promosi',
          'Kenaikan Kelas',
          `Memproses ${actionable.length} siswa dari ${actionable[0].fromRombel} ke ${actionable[0].toRombel} (${academicYear} Sem ${semester})`,
        ),
      };
    });

    const promotedStudents: Student[] = [];
    for (const it of actionable) {
      if (it.action === 'Naik Kelas') {
        const st = students.find((s) => s.id === it.studentId);
        if (st) {
          promotedStudents.push({ ...st, rombel: it.toRombel });
        }
      }
    }
    if (promotedStudents.length > 0) {
      if (onBatchUpdateStudents) {
        onBatchUpdateStudents(promotedStudents);
      } else {
        for (const st of promotedStudents) {
          onUpdateStudent(st);
        }
      }
    }
    notifySuccess(`${actionable.length} siswa berhasil diproses dan dicatat pada riwayat pendidikan.`);
  };

  const handleImportRows = (
    entity: 'GTK' | 'Sarpras' | 'Rombel' | 'Jadwal' | 'Siswa',
    validRows: Array<Record<string, string>>,
    fileName: string,
    totalRows: number,
    failedRows: number,
  ) => {
    const job: DapodikImportExportJobItem = {
      id: `job-${Date.now()}`,
      waktu: formatDapodikTimestamp(),
      jenis: 'Import',
      entitas: entity,
      format: fileName.toLowerCase().endsWith('.csv') ? 'CSV' : 'XLSX',
      nama_file: fileName,
      total_baris: totalRows,
      berhasil: validRows.length,
      gagal: failedRows,
      aktor: actorLabel,
      catatan: `Impor tervalidasi (${validRows.length} masuk, ${failedRows} ditolak/duplikat).`,
    };

    let importedStudentCount = validRows.length;
    let studentDraftsToMerge: Record<string, Partial<DapodikPdExtended>> = {};
    if (entity === 'Siswa') {
      const { newStudents, pdExtendedDrafts } = buildImportedStudents({
        validRows,
        existingStudents: students,
      });
      importedStudentCount = newStudents.length;
      studentDraftsToMerge = pdExtendedDrafts;
      if (newStudents.length > 0 && onImportStudents) {
        onImportStudents(newStudents);
      } else if (newStudents.length > 0) {
        notifyWarning('Handler impor siswa belum terhubung; data siswa tidak ditambahkan ke daftar utama.');
        return;
      }
    }

    const finalJob: DapodikImportExportJobItem = {
      ...job,
      berhasil: importedStudentCount,
      gagal: failedRows + (entity === 'Siswa' ? Math.max(0, validRows.length - importedStudentCount) : 0),
      catatan: `Impor tervalidasi (${importedStudentCount} masuk, ${failedRows} ditolak/duplikat).`,
    };

    setState((prev) => {
      let next = { ...prev };
      if (entity === 'Siswa') {
        if (Object.keys(studentDraftsToMerge).length > 0) {
          const nextExt = { ...prev.pdExtended };
          for (const [sid, draft] of Object.entries(studentDraftsToMerge)) {
            const baseExt: DapodikPdExtended = nextExt[sid] || {
              studentId: sid,
              nisn: draft.nisn || '',
              tempat_lahir: '',
              tgl_lahir: '',
              agama: 'Islam',
              alamat: '',
              nama_ayah: '',
              status_hidup_ayah: 'Masih Hidup',
              nama_ibu: '',
              status_hidup_ibu: 'Masih Hidup',
            };
            nextExt[sid] = {
              ...baseExt,
              ...(draft.nisn ? { nisn: draft.nisn } : {}),
            };
          }
          next.pdExtended = nextExt;
        }
      } else if (entity === 'GTK') {
        const added: DapodikPtkItem[] = validRows.map((r, i) => {
          const ptkId = `ptk-imp-${Date.now()}-${i}`;
          const kategori: 'Guru' | 'Tendik' = r.kategori === 'Tendik' ? 'Tendik' : 'Guru';
          return {
            id: ptkId,
            ...(kategori === 'Guru' ? { memberUid: buildManagedPtkMemberUid(ptkId) } : {}),
            nama: r.nama || 'Tanpa Nama',
            nik: r.nik || '',
            nuptk: r.nuptk || '',
            nip: r.nip || '',
            jk: r.jk === 'P' ? 'P' : 'L',
            kategori,
            status_kepegawaian: r.status_kepegawaian || 'Guru Honor Sekolah',
            jenis_ptk: r.jenis_ptk || 'Guru Kelas',
            mapel: '-',
            tmt_pns: '',
            sertifikasi: 'Belum',
            email: r.email || '',
            aktif: true,
          };
        });
        next.ptk = [...added, ...prev.ptk];
      } else if (entity === 'Sarpras') {
        const added: DapodikRuangItem[] = validRows.map((r, i) => ({
          id: `rng-imp-${Date.now()}-${i}`,
          kode: r.kode || '',
          nama: r.nama || 'Ruang Baru',
          jenis: r.jenis || 'Ruang Teori/Kelas',
          bangunan: r.bangunan || '',
          lantai: Number(r.lantai) || 1,
          luas: Number(r.luas) || 0,
          kapasitas: Number(r.kapasitas) || 28,
          kondisi: (['Baik', 'Rusak Ringan', 'Rusak Sedang', 'Rusak Berat'].includes(r.kondisi)
            ? r.kondisi
            : 'Baik') as DapodikRuangItem['kondisi'],
        }));
        next.ruang = [...added, ...prev.ruang];
      } else if (entity === 'Rombel') {
        const added: DapodikRombelItem[] = validRows.map((r, i) => ({
          id: `rmb-imp-${Date.now()}-${i}`,
          nama: (r.nama || 'Rombel').trim().toUpperCase(),
          jenis: 'Reguler',
          tingkat: r.tingkat || '1',
          kurikulum: r.kurikulum || prev.sekolah.kurikulum,
          tahun_ajaran: school.academicYear,
          semester: school.semester,
          wali_kelas: r.wali_kelas || '',
          ruang: r.ruang || '',
          jumlah_anggota: students.filter((s) => s.rombel === (r.nama || '').trim().toUpperCase()).length,
          kapasitas: Number(r.kapasitas) || 28,
          status_rombel: 'Aktif',
        }));
        next.rombel = [...added, ...prev.rombel];
      } else if (entity === 'Jadwal') {
        const added: DapodikJadwalItem[] = validRows.map((r, i) => ({
          id: `jdw-imp-${Date.now()}-${i}`,
          hari: (['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'].includes(r.hari)
            ? r.hari
            : 'Senin') as DapodikJadwalItem['hari'],
          jam: r.jam || '07:30 - 09:00',
          rombel: r.rombel || '',
          mapel: r.mapel || '',
          guru: r.guru || '',
          ruang: r.ruang || '',
        }));
        next.jadwal = [...added, ...prev.jadwal];
      }
      next.importExportJobs = [finalJob, ...(prev.importExportJobs || [])].slice(0, 50);
      next.auditLogs = appendAudit(
        prev,
        'Import & Export',
        'Import',
        entity,
        `Impor ${importedStudentCount} baris dari ${fileName} (${finalJob.gagal} ditolak)`,
      );
      return next;
    });

    if (entity === 'Rombel' && validRows.length > 0) {
      let draftSchool: SchoolProfile = {
        ...school,
        homeroomTeachers: { ...(school.homeroomTeachers || {}) },
        classProfiles: { ...(school.classProfiles || {}) },
      };
      let changedAny = false;
      for (const r of validRows) {
        const patch = computeRombelSchoolSyncPatch({
          school: draftSchool,
          rombel: {
            nama: (r.nama || '').trim().toUpperCase(),
            jenis: 'Reguler',
            wali_kelas: r.wali_kelas || '',
            ruang: r.ruang || '',
            kapasitas: Number(r.kapasitas) || 28,
            status_rombel: 'Aktif',
          },
        });
        if (patch) {
          draftSchool = { ...draftSchool, ...patch };
          changedAny = true;
        }
      }
      if (changedAny) {
        void onSaveSchoolProfile({
          homeroomTeachers: draftSchool.homeroomTeachers,
          classProfiles: draftSchool.classProfiles,
        }).catch(() => {
          notifyWarning('Impor rombel selesai, namun sinkron ke profil kelas tertunda.');
        });
      }
    }

    notifySuccess(`Berhasil mengimpor ${importedStudentCount} baris data ${entity}.`);
  };

  const handleImportPeriodikRows = (
    validRows: ParsedPeriodikImportRow[],
    fileName: string,
    totalRows: number,
    failedRows: number,
  ) => {
    if (validRows.length === 0) return;
    const timestamp = new Date().toISOString();
    let updatedCount = 0;
    let affectedStudentCount = 0;

    setState((prev) => {
      const merged = applyImportedPeriodikRows({
        pdExtended: prev.pdExtended,
        validRows,
        timestamp,
      });
      updatedCount = merged.updatedCount;
      affectedStudentCount = merged.affectedStudentCount;
      const job: DapodikImportExportJobItem = {
        id: `job-prd-${Date.now()}`,
        waktu: formatDapodikTimestamp(),
        jenis: 'Import',
        entitas: 'Periodik TB & BB',
        format: fileName.toLowerCase().endsWith('.csv') ? 'CSV' : 'XLSX',
        nama_file: fileName,
        total_baris: totalRows,
        berhasil: merged.updatedCount,
        gagal: failedRows,
        aktor: actorLabel,
        catatan: `Impor TB & BB untuk ${merged.affectedStudentCount} siswa (${merged.updatedCount} catatan periodik).`,
      };
      return {
        ...prev,
        pdExtended: merged.nextPdExtended,
        importExportJobs: [job, ...(prev.importExportJobs || [])].slice(0, 50),
        auditLogs: appendAudit(
          prev,
          'Data Periodik',
          'Import',
          'TB & BB Siswa',
          `Impor Excel ${merged.updatedCount} data TB/BB untuk ${merged.affectedStudentCount} siswa dari ${fileName}`,
        ),
      };
    });

    notifySuccess(
      `Berhasil mengimpor ${updatedCount || validRows.length} data TB & BB untuk ${affectedStudentCount || validRows.length} siswa.`,
    );
  };

  const handleLogExportJob = (job: Omit<DapodikImportExportJobItem, 'id' | 'waktu' | 'aktor'>) => {
    setState((prev) => ({
      ...prev,
      importExportJobs: [
        {
          ...job,
          id: `exp-${Date.now()}`,
          waktu: formatDapodikTimestamp(),
          aktor: actorLabel,
        },
        ...(prev.importExportJobs || []),
      ].slice(0, 50),
      auditLogs: appendAudit(
        prev,
        'Import & Export',
        'Export',
        job.entitas,
        `Ekspor ${job.berhasil} baris ke ${job.nama_file}`,
      ),
    }));
  };

  const renderSidebar = () => (
    <div className="flex flex-col h-full bg-white text-slate-700 select-none">
      <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0 leading-tight">
          <div className="text-sm font-bold text-slate-900 truncate">Data Pokok Sekolah</div>
          <div className="text-[11px] text-slate-500 truncate">
            Acuan Dapodik v{state.appVersion}
          </div>
        </div>
      </div>

      <div className="px-3 py-2.5 border-b border-slate-100 shrink-0">
        <div className="relative">
          <Search
            className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={quickFilter}
            onChange={(e) => setQuickFilter(e.target.value)}
            placeholder="Cari menu..."
            aria-label="Cari menu Data Pokok"
            className="w-full h-9 pl-8 pr-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-sky-700 focus:ring-2 focus:ring-sky-700/20"
          />
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-4" aria-label="Menu Data Pokok Sekolah">
        {DAPODIK_NAV_SECTIONS.map((section) => {
          const sectionItems = filteredTree.filter(
            (it) => (it.section || 'utama') === section.id,
          );
          if (sectionItems.length === 0) return null;
          return (
            <div key={section.id} className="space-y-0.5">
              <div className="px-2.5 pb-1 text-[11px] font-semibold text-slate-400">
                {section.label}
              </div>
              {sectionItems.map((item) => {
                const hasChildren = Array.isArray(item.children);
                const isOpen = Boolean(quickFilter.trim()) || expandedGroups[item.id];
                const isChildActive =
                  hasChildren && item.children!.some((c) => c.id === activeRoute);
                const isActive = !hasChildren && activeRoute === item.id;

                return (
                  <div key={item.id}>
                    <button
                      type="button"
                      onClick={() =>
                        hasChildren ? toggleGroup(item.id) : navigate(item.id as DapodikRouteId)
                      }
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-sky-50 text-sky-900 font-semibold border border-sky-200/80'
                          : isChildActive
                            ? 'bg-slate-100/80 text-slate-900 font-medium border border-transparent'
                            : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 border border-transparent'
                      }`}
                    >
                      <DapodikIcon
                        name={item.icon}
                        className={`w-4 h-4 shrink-0 ${
                          isActive || isChildActive ? 'text-sky-800' : 'text-slate-400'
                        }`}
                      />
                      <span className="flex-1 text-left truncate">{item.label}</span>

                      {item.id === 'pesan' && unreadMessages > 0 && (
                        <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded-md bg-rose-50 text-rose-700 border border-rose-200 tabular-nums">
                          {unreadMessages}
                        </span>
                      )}
                      {item.id === 'validasi-group' && validation.invalidCount > 0 && (
                        <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded-md bg-rose-50 text-rose-700 border border-rose-200 tabular-nums">
                          {validation.invalidCount}
                        </span>
                      )}
                      {hasChildren &&
                        (isOpen ? (
                          <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        ))}
                    </button>

                    {hasChildren && isOpen && (
                      <div className="mt-0.5 ml-4 pl-2.5 border-l border-slate-200 space-y-0.5">
                        {item.children!.map((child) => {
                          const cActive = activeRoute === child.id;
                          return (
                            <button
                              key={child.id}
                              type="button"
                              onClick={() => navigate(child.id as DapodikRouteId)}
                              className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                                cActive
                                  ? 'bg-sky-50 text-sky-900 font-semibold'
                                  : child.danger
                                    ? 'text-rose-700 hover:bg-rose-50'
                                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                              }`}
                            >
                              <span className="truncate">{child.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
      </nav>
    </div>
  );

  const renderContent = () => {
    const rombelJenis = DAPODIK_ROMBEL_ROUTE_MAP[activeRoute];
    if (rombelJenis) {
      return (
        <DapodikRombelPage
          key={activeRoute}
          jenis={rombelJenis}
          kurikulum={state.sekolah.kurikulum}
          school={school}
          students={students}
          ptk={state.ptk}
          rombel={state.rombel}
          ekskulMaster={state.ekskulMaster}
          pembelajaran={state.pembelajaran}
          jadwal={state.jadwal}
          kurikulumList={state.kurikulum}
          ruangList={state.ruang}
          schoolMembers={schoolMembers}
          pdExtended={state.pdExtended}
          onAdd={(item: Omit<DapodikRombelItem, 'id'>) => addCollectionItem('rombel', item)}
          onUpdate={(id, patch) => updateCollectionItem('rombel', id, patch)}
          onDelete={(id) => deleteCollectionItem('rombel', id)}
          onContinueSemester={(j) => {
            const unifiedForJenis =
              j === 'Reguler'
                ? computeUnifiedRegulerRombels({
                    rombel: state.rombel,
                    students,
                    school,
                    kurikulum: state.sekolah.kurikulum,
                  })
                : j === 'Ekskul'
                  ? computeUnifiedEkskulRombels({
                      rombel: state.rombel,
                      ekskulMaster: state.ekskulMaster,
                      students,
                      school,
                      kurikulum: state.sekolah.kurikulum,
                    })
                  : state.rombel.filter((r) => r.jenis === j);
            const combined = [
              ...state.rombel.filter((r) => r.jenis !== j),
              ...unifiedForJenis,
            ];
            const res = buildContinueSemesterRombels({
              rombel: combined,
              jenis: j,
              school,
            });
            if (res.addedCount === 0) {
              notifyInfo(
                `Rombel ${j} untuk TA ${res.targetTa} Semester ${res.targetSemester} sudah tersedia atau tidak ada rombel aktif.`,
              );
              return;
            }
            const cleanNextRombel = res.nextRombel.filter(
              (r) => !r.id.startsWith('auto-erapor-') && !r.id.startsWith('auto-ekskul-'),
            );
            setState((prev) => ({
              ...prev,
              rombel: cleanNextRombel,
              auditLogs: appendAudit(
                prev,
                'Rombongan Belajar',
                'Tambah',
                'rombel',
                `Lanjutkan semester ${res.addedCount} rombel ${j} ke TA ${res.targetTa} Sem ${res.targetSemester}`,
              ),
            }));
            notifySuccess(
              `${res.addedCount} rombel ${j} berhasil disiapkan untuk TA ${res.targetTa} Semester ${res.targetSemester}. Riwayat lama diarsipkan.`,
            );
          }}
          onOpenPromotion={() => navigate('RiwayatPendidikan')}
          onNavigateRoute={navigate}
        />
      );
    }

    const nilaiJenis = DAPODIK_NILAI_ROUTE_MAP[activeRoute];
    if (nilaiJenis) {
      return (
        <DapodikNilaiPage
          key={activeRoute}
          jenis={nilaiJenis}
          semester={selectedSemester}
          students={students}
          subjects={subjects}
          grades={grades}
          config={config}
          pdExtended={state.pdExtended}
          nilai={state.nilai}
          onAdd={(item: Omit<DapodikNilaiItem, 'id'>) => addCollectionItem('nilai', item)}
          onUpdate={(id, patch) => updateCollectionItem('nilai', id, patch)}
          onDelete={(id) => deleteCollectionItem('nilai', id)}
        />
      );
    }

    switch (activeRoute) {
      case 'dashboard':
        return (
          <DapodikDashboardPage
            state={state}
            school={school}
            students={students}
            validation={validation}
            onNavigate={navigate}
            onLoadSampleData={handleLoadSampleData}
          />
        );
      case 'pesan':
        return (
          <DapodikPesanPage
            messages={state.pesan}
            onMarkRead={(id) =>
              setState((prev) => ({
                ...prev,
                pesan: prev.pesan.map((m) => (m.id === id ? { ...m, dibaca: true } : m)),
              }))
            }
            onAddMessage={(msg: Omit<DapodikPesanItem, 'id'>) =>
              addCollectionItem('pesan', msg, 'Pengumuman baru berhasil ditambahkan.')
            }
            onDeleteMessage={(id) => deleteCollectionItem('pesan', id, 'Pesan dihapus.')}
          />
        );
      case 'Sekolah':
        return (
          <DapodikSekolahPage
            sekolah={state.sekolah}
            schoolProfile={school}
            auditLogs={state.auditLogs || []}
            onUpdateSekolah={(next: DapodikSekolahData) => {
              setState((prev) => {
                let nextEkskulMaster = prev.ekskulMaster;
                if (Array.isArray(next.ekskul)) {
                  const prevIds = new Set((prev.sekolah.ekskul || []).map((e) => e.id));
                  const nextById = new Map(next.ekskul.map((e) => [e.id, e]));
                  // Update matching items and drop active items removed via Profil Sekolah
                  nextEkskulMaster = prev.ekskulMaster
                    .filter((m) => {
                      if (m.status !== 'Aktif') return true;
                      if (prevIds.has(m.id) && !nextById.has(m.id)) return false;
                      return true;
                    })
                    .map((m) => {
                      const edited = nextById.get(m.id);
                      if (!edited) return m;
                      return {
                        ...m,
                        nama: edited.nama,
                        pembina_nama: edited.pembina || m.pembina_nama,
                        jadwal: edited.jadwal || m.jadwal,
                      };
                    });
                  const existingMasterIds = new Set(nextEkskulMaster.map((m) => m.id));
                  for (const item of next.ekskul) {
                    if (!existingMasterIds.has(item.id)) {
                      nextEkskulMaster = [
                        ...nextEkskulMaster,
                        {
                          id: item.id,
                          nama: item.nama,
                          kategori: 'Pilihan',
                          pembina_nama: item.pembina || '-',
                          jadwal: item.jadwal || '-',
                          ruang: '',
                          anggota_ids: [],
                          prestasi: [],
                          status: 'Aktif',
                        },
                      ];
                    }
                  }
                }
                const projectedEkskul = projectEkskulMasterToSekolah(nextEkskulMaster, students);
                return {
                  ...prev,
                  ekskulMaster: nextEkskulMaster,
                  sekolah: {
                    ...next,
                    ekskul: projectedEkskul,
                  },
                  auditLogs: appendAudit(
                    prev,
                    'Sekolah',
                    'Ubah',
                    'Profil Sekolah',
                    'Memperbarui profil satuan pendidikan / data periodik / sanitasi / internet',
                  ),
                };
              });
              notifySuccess('Data profil sekolah berhasil disimpan.');
            }}
            onSyncSchoolProfile={onSaveSchoolProfile}
          />
        );
      case 'TanahBangunan':
        return (
          <DapodikTanahBangunanPage
            tanah={state.tanah}
            bangunan={state.bangunan}
            locked={state.settings.lockTanahBangunan}
            onAddTanah={(item: Omit<DapodikTanahItem, 'id'>) => addCollectionItem('tanah', item)}
            onUpdateTanah={(id, patch) => updateCollectionItem('tanah', id, patch)}
            onDeleteTanah={(id) => deleteCollectionItem('tanah', id)}
            onAddBangunan={(item: Omit<DapodikBangunanItem, 'id'>) => addCollectionItem('bangunan', item)}
            onUpdateBangunan={(id, patch) => updateCollectionItem('bangunan', id, patch)}
            onDeleteBangunan={(id) => deleteCollectionItem('bangunan', id)}
          />
        );
      case 'Ruang':
        return (
          <DapodikRuangPage
            ruang={state.ruang}
            bangunan={state.bangunan}
            onAdd={(item: Omit<DapodikRuangItem, 'id'>) => addCollectionItem('ruang', item)}
            onUpdate={(id, patch) => updateCollectionItem('ruang', id, patch)}
            onDelete={(id) => deleteCollectionItem('ruang', id)}
          />
        );
      case 'AlatAngkutanBuku':
        return (
          <DapodikAlatAngkutanBukuPage
            sarana={state.sarana}
            ruang={state.ruang}
            onAdd={(item: Omit<DapodikSaranaItem, 'id'>) => addCollectionItem('sarana', item)}
            onUpdate={(id, patch) => updateCollectionItem('sarana', id, patch)}
            onDelete={(id) => deleteCollectionItem('sarana', id)}
          />
        );
      case 'Guru':
      case 'Tendik':
      case 'PtkNonAktif':
        return (
          <DapodikGtkPage
            key={activeRoute}
            mode={activeRoute}
            ptk={state.ptk}
            onAdd={(item: Omit<DapodikPtkItem, 'id'>) => addCollectionItem('ptk', item)}
            onUpdate={(id, patch) => updateCollectionItem('ptk', id, patch)}
            onDelete={(id) => deleteCollectionItem('ptk', id)}
            onDeleteDirect={(id) => deleteCollectionItemDirect('ptk', id)}
            school={school}
            schoolRombels={schoolRombels}
            schoolMembers={schoolMembers}
            adminUids={adminUids}
            students={students}
            subjects={subjects}
            isRefreshingMembers={isRefreshingMembers}
            onRefreshMembers={onRefreshMembers}
            onOpenSubjectModal={onOpenSubjectModal}
            onOpenAdminPanel={onOpenAdminPanel}
            onUpdateTeacherAssignment={onUpdateTeacherAssignment}
            onRemoveSchoolMember={onRemoveSchoolMember}
          />
        );
      case 'PesertaDidik':
      case 'PesertaDidikKeluar':
        return (
          <DapodikPesertaDidikPage
            key={activeRoute}
            keluar={activeRoute === 'PesertaDidikKeluar'}
            students={students}
            academicYear={school.academicYear}
            semester={school.semester}
            pdExtended={state.pdExtended}
            pdKeluar={state.pdKeluar}
            onSavePdExtended={handleSavePdExtended}
            onMoveStudentToKeluar={handleMoveStudentToKeluar}
            onAddPdKeluar={(item: Omit<DapodikPdKeluarItem, 'id'>) => addCollectionItem('pdKeluar', item)}
            onUpdatePdKeluar={(id, patch) => updateCollectionItem('pdKeluar', id, patch)}
            onDeletePdKeluar={(id) => deleteCollectionItem('pdKeluar', id)}
            onExportPeriodikExcel={(rombelFilter) => {
              const meta = downloadPeriodikXlsx({
                students,
                pdExtended: state.pdExtended,
                school,
                rombelFilter,
              });
              handleLogExportJob({
                jenis: 'Export',
                entitas: 'Periodik TB & BB',
                format: 'XLSX',
                nama_file: meta.filename,
                total_baris: meta.activeStudentCount + meta.historyRowCount,
                berhasil: meta.activeStudentCount + meta.historyRowCount,
                gagal: 0,
                catatan: `${meta.activeStudentCount} siswa aktif & ${meta.historyRowCount} riwayat TB/BB`,
              });
              notifySuccess(
                `Berhasil mengekspor data TB & BB (${meta.activeStudentCount} siswa aktif, ${meta.historyRowCount} riwayat) ke ${meta.filename}.`,
              );
            }}
            onOpenPeriodikPage={() => navigate('DataPeriodik')}
          />
        );
      case 'OrangTuaWali':
        return (
          <DapodikOrangTuaPage
            students={students}
            pdExtended={state.pdExtended}
            onOpenStudentModule={() => navigate('PesertaDidik')}
          />
        );
      case 'DataPeriodik':
        return (
          <DapodikPeriodikRiwayatPage
            mode="periodik"
            school={school}
            sekolah={state.sekolah}
            students={students}
            pdExtended={state.pdExtended}
            onOpenStudentModule={() => navigate('PesertaDidik')}
            onImportPeriodikRows={handleImportPeriodikRows}
            onLogExportJob={handleLogExportJob}
            onNotify={(msg) => notifyInfo(msg)}
            onConfirmPromotion={handleConfirmPromotion}
          />
        );
      case 'RiwayatPendidikan':
        return (
          <DapodikPeriodikRiwayatPage
            mode="riwayat"
            school={school}
            sekolah={state.sekolah}
            students={students}
            pdExtended={state.pdExtended}
            onOpenStudentModule={() => navigate('PesertaDidik')}
            onConfirmPromotion={handleConfirmPromotion}
          />
        );
      case 'Kurikulum':
        return (
          <DapodikKurikulumPage
            kurikulum={state.kurikulum || []}
            onAdd={(item: Omit<DapodikKurikulumItem, 'id'>) => addCollectionItem('kurikulum', item)}
            onUpdate={(id, patch) => updateCollectionItem('kurikulum', id, patch)}
            onDelete={(id) => deleteCollectionItem('kurikulum', id)}
          />
        );
      case 'Pembelajaran':
        return (
          <DapodikPembelajaranPage
            pembelajaran={state.pembelajaran || []}
            school={school}
            students={students}
            subjects={subjects}
            ptk={state.ptk}
            ruang={state.ruang}
            kurikulum={state.kurikulum || []}
            onAdd={(item: Omit<DapodikPembelajaranItem, 'id'>) => addCollectionItem('pembelajaran', item)}
            onUpdate={(id, patch) => updateCollectionItem('pembelajaran', id, patch)}
            onDelete={(id) => deleteCollectionItem('pembelajaran', id)}
            onSyncFromCatalog={(items) => {
              if (items.length === 0) {
                notifyInfo('Seluruh mata pelajaran di Katalog Akademik sudah tersinkron untuk periode ini.');
                return;
              }
              setState((prev) => ({
                ...prev,
                pembelajaran: [
                  ...items.map((it, i) => ({ ...it, id: `pb-sync-${Date.now()}-${i}` })),
                  ...(prev.pembelajaran || []),
                ],
                auditLogs: appendAudit(
                  prev,
                  'Pembelajaran',
                  'Tambah',
                  'Sinkron Katalog',
                  `Menarik ${items.length} entri pembelajaran dari Katalog Akademik e-Rapor`,
                ),
              }));
              notifySuccess(`${items.length} entri pembelajaran ditambahkan dari Katalog Akademik.`);
            }}
          />
        );
      case 'PenugasanGuru':
        return (
          <DapodikPenugasanPage
            penugasan={state.penugasan || []}
            ptk={state.ptk}
            onAdd={(item: Omit<DapodikPenugasanItem, 'id'>) => addCollectionItem('penugasan', item)}
            onUpdate={(id, patch) => updateCollectionItem('penugasan', id, patch)}
            onDelete={(id) => deleteCollectionItem('penugasan', id)}
          />
        );
      case 'EkskulMaster':
        return (
          <DapodikEkskulPage
            ekskulMaster={state.ekskulMaster || []}
            ptk={state.ptk}
            students={students}
            onAdd={(item: Omit<DapodikEkskulMasterItem, 'id'>) => addCollectionItem('ekskulMaster', item)}
            onUpdate={(id, patch) => updateCollectionItem('ekskulMaster', id, patch)}
            onDelete={(id) => deleteCollectionItem('ekskulMaster', id)}
          />
        );
      case 'Jadwal':
        return (
          <DapodikJadwalPage
            jadwal={state.jadwal}
            teachingSchedules={schedules}
            students={students}
            subjects={subjects}
            ptk={state.ptk}
            onAdd={(item: Omit<DapodikJadwalItem, 'id'>) => addCollectionItem('jadwal', item)}
            onUpdate={(id, patch) => updateCollectionItem('jadwal', id, patch)}
            onDelete={(id) => deleteCollectionItem('jadwal', id)}
            onSyncFromTeachingSchedules={() => {
              const created = buildJadwalFromTeachingSchedules({
                teachingSchedules: schedules,
                subjects,
                rombel: state.rombel,
                school,
                existing: state.jadwal,
              });
              if (created.length === 0) {
                notifyInfo('Seluruh jadwal aktif e-Rapor sudah tersinkron di Data Pokok.');
                return;
              }
              setState((prev) => ({
                ...prev,
                jadwal: [
                  ...created.map((it, i) => ({ ...it, id: `jdw-sync-${Date.now()}-${i}` })),
                  ...prev.jadwal,
                ],
                auditLogs: appendAudit(
                  prev,
                  'Jadwal',
                  'Tambah',
                  'Sinkron Jadwal e-Rapor',
                  `Menarik ${created.length} entri jadwal aktif dari e-Rapor`,
                ),
              }));
              notifySuccess(`${created.length} jadwal berhasil ditarik dari e-Rapor.`);
            }}
          />
        );
      case 'Validasi':
      case 'ValidasiPusat':
        return (
          <DapodikValidasiPage
            pusat={activeRoute === 'ValidasiPusat'}
            validation={validation}
            onNavigate={navigate}
            onNotifyRecheck={() => {
              setState((prev) => ({
                ...prev,
                auditLogs: appendAudit(
                  prev,
                  'Validasi',
                  'Validasi',
                  'Validasi Internal',
                  `Pemeriksaan ulang: ${validation.invalidCount} Invalid, ${validation.warningCount} Warning, ${validation.incompleteCount} Belum lengkap`,
                ),
              }));
              notifySuccess(
                `Validasi selesai: ${validation.invalidCount} Invalid, ${validation.warningCount} Warning, ${validation.incompleteCount} Belum lengkap.`,
              );
            }}
          />
        );
      case 'Sinkronisasi':
      case 'TarikData':
        return (
          <DapodikSinkronisasiPage
            key={activeRoute}
            mode={activeRoute === 'TarikData' ? 'tarikdata' : 'sinkronisasi'}
            state={state}
            school={school}
            students={students}
            studentCount={students.length}
            validation={validation}
            onNavigate={navigate}
            onAddLog={handleAddSyncLog}
            onCloudSync={async () => {
              await flushPendingCloudSave();
              await onSyncCloud();
              await pullDapodikFromCloud(true);
            }}
            isSyncingCloud={isSyncingCloud || cloudStatus === 'saving' || cloudStatus === 'loading'}
          />
        );
      case 'ImportExport':
      case 'ImportData':
      case 'ExportData':
        return (
          <DapodikImportExportPage
            key={activeRoute}
            initialTab={activeRoute === 'ExportData' ? 'export' : 'import'}
            state={state}
            school={school}
            students={students}
            onImportRows={handleImportRows}
            onImportPeriodikRows={handleImportPeriodikRows}
            onLogExportJob={handleLogExportJob}
            onNotify={(msg) => notifyInfo(msg)}
          />
        );
      case 'Referensi':
        return (
          <DapodikReferensiPage
            referensi={state.referensi || []}
            onAdd={(item: Omit<DapodikReferensiItem, 'id'>) => addCollectionItem('referensi', item)}
            onUpdate={(id, patch) => updateCollectionItem('referensi', id, patch)}
          />
        );
      case 'RiwayatPerubahan':
        return <DapodikAuditLogPage auditLogs={state.auditLogs || []} />;
      case 'Unduhan':
        return (
          <DapodikUnduhanPage
            state={state}
            school={school}
            students={students}
            onNotify={(msg) => notifySuccess(msg)}
          />
        );
      case 'ProfilPengguna':
        return (
          <DapodikProfilPage
            state={state}
            school={school}
            userName={userName}
            userEmail={userEmail}
            isAdmin={isAdmin}
            onSelectPreviewRole={(roleId) => {
              setState((prev) => ({ ...prev, activeRolePreviewId: roleId }));
              notifyInfo('Label peran tampilan diperbarui.');
            }}
          />
        );
      case 'Pengaturan':
        return (
          <DapodikPengaturanPage
            state={state}
            school={school}
            onUpdateSettings={(patch: Partial<DapodikSettings>) => {
              setState((prev) => ({
                ...prev,
                settings: { ...prev.settings, ...patch },
                auditLogs: appendAudit(prev, 'Pengaturan', 'Ubah', 'Pengaturan Modul', 'Memperbarui konfigurasi Data Pokok'),
              }));
              notifySuccess('Pengaturan Data Pokok diperbarui.');
            }}
            onLoadSampleData={handleLoadSampleData}
            onResetDapodikData={handleResetDapodikData}
            onImportBackupJson={handleImportBackupJson}
            onNotify={(msg) => notifySuccess(msg)}
          />
        );
      case 'Tentang':
        return <DapodikTentangPage state={state} />;
      default:
        return null;
    }
  };

  return (
    <div
      className={
        embeddedInAppShell
          ? 'space-y-5'
          : 'rounded-xl border border-slate-200/80 bg-white overflow-hidden flex min-h-[680px]'
      }
    >
      {!embeddedInAppShell && (
        <aside className="hidden lg:block w-[236px] shrink-0 border-r border-slate-200/80 bg-white">
          <div className="h-full">{renderSidebar()}</div>
        </aside>
      )}

      {mobileNavOpen && (
        <div className={`fixed inset-0 z-50 flex ${embeddedInAppShell ? '' : 'lg:hidden'}`}>
          <div className="w-[272px] h-full shadow-xl bg-white border-r border-slate-200/80">
            {renderSidebar()}
          </div>
          <div
            className="flex-1 bg-slate-900/40 backdrop-blur-[1px] relative"
            onClick={() => setMobileNavOpen(false)}
          >
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Tutup menu Data Pokok"
              className="absolute top-3 right-3 p-2 rounded-lg bg-white text-slate-900 border border-slate-200 shadow-md cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <div
        className={
          embeddedInAppShell
            ? 'flex-1 flex flex-col min-w-0 space-y-5'
            : 'flex-1 flex flex-col min-w-0 bg-white'
        }
      >
        <div
          className={
            embeddedInAppShell
              ? 'bg-white border border-slate-200/80 rounded-xl overflow-hidden'
              : ''
          }
        >
        <div className="px-4 sm:px-5 min-h-[48px] py-2 bg-white border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className={`${embeddedInAppShell ? '' : 'lg:hidden'} min-h-[34px] px-2.5 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer shrink-0`}
              aria-label="Buka semua menu Data Pokok"
            >
              <Menu className="w-4 h-4" aria-hidden="true" />
              <span className={embeddedInAppShell ? 'inline' : 'hidden'}>Semua Modul</span>
            </button>
            <nav aria-label="Breadcrumb Data Pokok" className="text-xs truncate flex items-center gap-1.5">
              <span className="text-slate-400 hidden sm:inline">{activeBreadcrumb.section}</span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">/</span>
              {activeBreadcrumb.parent && (
                <>
                  <span className="text-slate-400 hidden md:inline">{activeBreadcrumb.parent}</span>
                  <span className="text-slate-300 hidden md:inline" aria-hidden="true">/</span>
                </>
              )}
              <span className="font-medium text-slate-900 truncate">{activeBreadcrumb.label}</span>
            </nav>
          </div>

          <div className="flex items-center gap-4 shrink-0 text-xs">
            <button
              type="button"
              onClick={() => {
                void flushPendingCloudSave().then(() => pullDapodikFromCloud(false));
              }}
              disabled={cloudStatus === 'loading' || cloudStatus === 'saving'}
              title={
                cloudErrorMsg ||
                'Klik untuk menarik ulang data Data Pokok terbaru dari Cloud Firestore'
              }
              className={`inline-flex items-center gap-1.5 font-medium transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap ${
                cloudStatus === 'synced'
                  ? 'text-emerald-700 hover:text-emerald-800'
                  : cloudStatus === 'error'
                    ? 'text-rose-700 hover:text-rose-800'
                    : 'text-sky-800'
              }`}
            >
              {cloudStatus === 'loading' || cloudStatus === 'saving' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : cloudStatus === 'error' ? (
                <CloudOff className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Cloud className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">
                {cloudStatus === 'loading'
                  ? 'Memuat...'
                  : cloudStatus === 'saving'
                    ? 'Menyimpan...'
                    : cloudStatus === 'error'
                      ? 'Cloud Tertunda'
                      : 'Tersinkron'}
              </span>
              {cloudStatus === 'synced' && <RefreshCw className="w-3 h-3 opacity-60 hidden sm:inline" aria-hidden="true" />}
            </button>

            <span className="w-px h-3.5 bg-slate-200 hidden sm:inline-block" aria-hidden="true" />

            <button
              type="button"
              onClick={() => navigate('Validasi')}
              className="inline-flex items-center gap-1.5 font-medium text-slate-600 hover:text-slate-900 cursor-pointer tabular-nums whitespace-nowrap"
            >
              <span className={validation.invalidCount > 0 ? 'text-rose-700 font-semibold' : 'text-slate-500'}>
                {validation.invalidCount} Invalid
              </span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className={validation.warningCount > 0 ? 'text-amber-700 font-semibold' : 'text-slate-500'}>
                {validation.warningCount} Warning
              </span>
            </button>
          </div>
        </div>

        {contextualSubTabs.length > 0 && (
          <div className="px-4 sm:px-5 py-2 bg-slate-50/70 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {contextualSubTabs.map((tab) => {
              const isCurrent =
                activeRoute === tab.id ||
                (tab.id === 'Rapor' && activeRoute in DAPODIK_NILAI_ROUTE_MAP);
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => navigate(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    isCurrent
                      ? 'bg-white text-sky-900 border border-slate-200/90 font-semibold'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/70 border border-transparent'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        )}
        </div>

        {cloudStatus === 'error' && cloudErrorMsg && (
          <div
            className={`${embeddedInAppShell ? '' : 'mx-5 sm:mx-6 lg:mx-7 mt-5'} p-3.5 rounded-xl bg-amber-50/80 border border-amber-200/80 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2.5`}
          >
            <div className="flex items-start gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span className="break-words leading-relaxed">
                Data Pokok tersimpan di perangkat ini, namun sinkronisasi ke Cloud Firestore
                belum berhasil: <strong>{cloudErrorMsg}</strong>
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setCloudStatus('saving');
                void saveCloudDapodikSections(schoolId, state)
                  .then(() => {
                    lastSyncedStateRef.current = state;
                    setCloudStatus('synced');
                    setCloudErrorMsg(null);
                    notifySuccess('Seluruh data Data Pokok berhasil disimpan ke Cloud Firestore.');
                  })
                  .catch((err) => {
                    const msg = formatCloudErrorMessage(err);
                    setCloudStatus('error');
                    setCloudErrorMsg(msg);
                    notifyError(`Gagal menyimpan ke Cloud Firestore: ${msg}`);
                  });
              }}
              className="px-3 py-1.5 rounded-lg bg-amber-700 text-white text-xs font-medium hover:bg-amber-800 shrink-0 cursor-pointer"
            >
              Coba Simpan Ulang
            </button>
          </div>
        )}

        <div className={embeddedInAppShell ? 'flex-1 overflow-x-hidden' : 'flex-1 p-5 sm:p-6 lg:p-7 overflow-x-hidden'}>
          {renderContent()}
        </div>
      </div>

      <ConfirmModal
        isOpen={Boolean(pendingDelete)}
        variant="danger"
        title="Konfirmasi Hapus Data"
        description={
          pendingDelete ? (
            <div className="space-y-1.5">
              <p>
                Apakah Anda yakin ingin menghapus <strong>{pendingDelete.label}</strong>? Tindakan
                ini akan tercatat di Riwayat Perubahan.
              </p>
              {pendingDelete.warning && (
                <p className="text-amber-700 font-medium">{pendingDelete.warning}</p>
              )}
            </div>
          ) : (
            ''
          )
        }
        confirmLabel="Ya, Hapus"
        cancelLabel="Batal"
        onCancel={() => setPendingDelete(null)}
        onConfirm={confirmDeleteCollectionItem}
      />
    </div>
  );
};
