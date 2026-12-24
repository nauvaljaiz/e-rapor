import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  Building2,
  CalendarDays,
  CheckCircle2,
  Cloud,
  Database,
  Download,
  GraduationCap,
  HardDrive,
  Hash,
  Layers,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Shield,
  SlidersHorizontal,
  Trash2,
  UserCheck,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { ConfirmModal } from '../../shared/components/ConfirmModal';
import { ReferenceCodeSettingsPanel } from './ReferenceCodeSettingsPanel';
import { DapodikSettingsPanel } from './DapodikSettingsPanel';
import { LegacyMigrationCard } from './LegacyMigrationCard';
import { GradingMethodSettingsPanel } from '../academics/GradingMethodSettingsPanel';
import {
  AnimatedBanner,
  AnimatedCard,
  AnimatedTabPanel,
  BTN_DANGER,
  BTN_PRIMARY,
  BTN_SECONDARY,
  INPUT_CLS,
  PageHeader,
  SELECT_CLS,
  SlidingTabIndicator,
  StatusBadge,
} from '../../shared/components';
import { useWorkspace } from '../../app/providers/WorkspaceContext';
import { useAppRouter } from '../../app/routing/RouterContext';
import { APP_CONFIG } from '../../app/configuration/appConfig';
import {
  formatCloudErrorMessage,
  SINGLE_SCHOOL_ID,
  type ResetSchoolDataResult,
} from '../../services/raporStorage';
import type {
  AdminUserRecord,
  GradingConfig,
  SchoolMemberRecord,
  SchoolProfile,
  Semester,
  Student,
  SubjectGradingMethodConfig,
  SubjectInfo,
} from '../../types/rapor';
import {
  DEFAULT_GRADING_CONFIG,
  formatRombelRangeLabel,
  formatSubjectRombelsSummary,
  formatSubjectTpSlmSummary,
  getEffectiveSchoolRombels,
  syncHomeroomTeachersAndClassProfiles,
} from '../../utils/grading';
import { downloadTextFile, loadDapodikState } from '../../utils/dapodikEngine';
import { notifyError, notifyInfo, notifySuccess } from '../../utils/notifications';

type SettingsSectionTab =
  | 'school_rapor'
  | 'grading'
  | 'dapodik'
  | 'reference_codes'
  | 'access'
  | 'system';

interface SettingsViewProps {
  students: Student[];
  subjects: SubjectInfo[];
  visibleSubjects?: SubjectInfo[];
  config: GradingConfig;
  school: SchoolProfile;
  onSaveSettings: (nextSchool: SchoolProfile, nextConfig: GradingConfig) => Promise<void>;
  onOpenSubjectModal: () => void;
  onResetDemoData: () => void;
  onResetAllSchoolData: () => Promise<ResetSchoolDataResult>;
  isAdmin?: boolean;
  canResetCloudData?: boolean;
  currentUserUid?: string;
  currentUserEmail?: string | null;
  currentMember?: SchoolMemberRecord | null;
  isSyncingCloud?: boolean;
  onSyncCloud?: () => void;
}

const SETTINGS_TABS: Array<{
  id: SettingsSectionTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'school_rapor', label: 'Sekolah & Rapor', icon: Building2 },
  { id: 'grading', label: 'Penilaian & Akademik', icon: SlidersHorizontal },
  { id: 'dapodik', label: 'Data Pokok (Dapodik)', icon: Database },
  { id: 'reference_codes', label: 'Kode Referensi', icon: Hash },
  { id: 'access', label: 'Admin & Akses', icon: Shield },
  { id: 'system', label: 'Sistem & Backup', icon: HardDrive },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  students,
  subjects,
  visibleSubjects,
  config,
  school,
  onSaveSettings,
  onOpenSubjectModal,
  onResetDemoData,
  onResetAllSchoolData,
  isAdmin = true,
  canResetCloudData = false,
  currentUserUid,
  currentUserEmail,
  currentMember,
  isSyncingCloud = false,
  onSyncCloud,
}) => {
  const {
    workspace,
    activeSchoolId,
    selectedSemester,
    setSelectedSemester,
    adminUsers,
    schoolMembers,
    offlineQueue,
    isOnline,
    isSyncingOffline,
    handleAddAdminUser,
    handleRemoveAdminUser,
    handleSyncOfflineQueue,
  } = useWorkspace();
  const { navigate } = useAppRouter();

  const [activeTab, setActiveTab] = useState<SettingsSectionTab>('school_rapor');
  const [confirmClearLocal, setConfirmClearLocal] = useState(false);
  const [configDraft, setConfigDraft] = useState<GradingConfig>(config);
  const [schoolDraft, setSchoolDraft] = useState<SchoolProfile>(school);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [settingsStatus, setSettingsStatus] = useState<string | null>(null);
  const [confirmSaveSettings, setConfirmSaveSettings] = useState(false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [confirmResetCloud, setConfirmResetCloud] = useState(false);
  const [resetPhrase, setResetPhrase] = useState('');
  const [resetSchoolName, setResetSchoolName] = useState('');
  const [resetAcknowledged, setResetAcknowledged] = useState(false);
  const [isResettingCloud, setIsResettingCloud] = useState(false);

  const handleSaveSchoolGradingMethod = async (nextMethodConfig: SubjectGradingMethodConfig) => {
    const nextConfig: GradingConfig = {
      ...configDraft,
      ...(nextMethodConfig.method === 'weighted_average'
        ? {
            bobotKehadiran: nextMethodConfig.includeComponents.kehadiran
              ? Math.round(nextMethodConfig.weights.kehadiran)
              : 0,
            bobotKeaktifan: nextMethodConfig.includeComponents.keaktifan
              ? Math.round(nextMethodConfig.weights.keaktifan)
              : 0,
            bobotSikap: nextMethodConfig.includeComponents.sikap
              ? Math.round(nextMethodConfig.weights.sikap)
              : 0,
            bobotFormatif: nextMethodConfig.includeComponents.formatif
              ? Math.round(nextMethodConfig.weights.formatif)
              : 0,
            bobotSumatif: nextMethodConfig.includeComponents.sumatif
              ? Math.round(nextMethodConfig.weights.sumatif)
              : 0,
            bobotSas: nextMethodConfig.includeComponents.sas
              ? Math.round(nextMethodConfig.weights.sas)
              : 0,
          }
        : {}),
      gradingMethodConfig: nextMethodConfig,
    };
    setConfigDraft(nextConfig);
    await onSaveSettings(school, nextConfig);
    notifySuccess(
      'Metode Pengolahan Nilai sekolah berhasil disimpan dan diterapkan ke seluruh mata pelajaran & kelas.',
    );
  };

  // Admin management state
  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [isAddingAdmin, setIsAddingAdmin] = useState(false);
  const [pendingRemoveAdmin, setPendingRemoveAdmin] = useState<AdminUserRecord | null>(null);
  const [isRemovingAdmin, setIsRemovingAdmin] = useState(false);

  // Local UI preferences state
  const [sidebarDefaultCollapsed, setSidebarDefaultCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(APP_CONFIG.sidebarCollapsedStorageKey) === '1';
    } catch {
      return false;
    }
  });

  const displayedSubjects = isAdmin ? subjects : visibleSubjects || [];

  useEffect(() => {
    setConfigDraft(config);
  }, [config]);

  useEffect(() => {
    setSchoolDraft(school);
  }, [school]);

  const schoolRombels = useMemo(
    () => getEffectiveSchoolRombels(students, school),
    [students, school],
  );

  const homeroomFilledCount = useMemo(
    () => schoolRombels.filter((r) => Boolean(school.homeroomTeachers?.[r]?.trim())).length,
    [schoolRombels, school.homeroomTeachers],
  );

  const teacherStats = useMemo(() => {
    const adminSet = new Set(adminUsers.map((a) => a.uid));
    const teachers = schoolMembers.filter((m) => !adminSet.has(m.uid) && m.role !== 'admin');
    const unassigned = teachers.filter(
      (m) => m.assignedSubjectIds.length === 0 && (m.homeroomRombels?.length || 0) === 0,
    );
    return {
      totalTeachers: teachers.length,
      unassignedTeachers: unassigned.length,
    };
  }, [schoolMembers, adminUsers]);

  const pendingOfflineCount = useMemo(
    () => offlineQueue.filter((i) => i.status === 'pending_sync' || i.status === 'conflict').length,
    [offlineQueue],
  );

  const totalBobot =
    configDraft.bobotKehadiran +
    configDraft.bobotKeaktifan +
    configDraft.bobotSikap +
    configDraft.bobotFormatif +
    configDraft.bobotSumatif +
    configDraft.bobotSas;

  const isSettingsDirty =
    JSON.stringify(configDraft) !== JSON.stringify(config) ||
    JSON.stringify(schoolDraft) !== JSON.stringify(school);
  const isCloudResetConfirmed =
    resetPhrase === 'HAPUS SEMUA DATA' &&
    resetSchoolName.trim() === school.schoolName.trim() &&
    resetAcknowledged &&
    !isSyncingCloud;

  const closeCloudReset = () => {
    if (isResettingCloud) return;
    setConfirmResetCloud(false);
    setResetPhrase('');
    setResetSchoolName('');
    setResetAcknowledged(false);
  };

  const showSettingsError = (msg: string) => {
    setSettingsError(msg);
    notifyError(msg);
  };

  const showSettingsStatus = (msg: string) => {
    setSettingsStatus(msg);
    notifySuccess(msg);
  };

  const handleConfirmCloudReset = async () => {
    if (!isCloudResetConfirmed) return;
    setIsResettingCloud(true);
    setSettingsError(null);
    setSettingsStatus(null);
    try {
      const deleted = await onResetAllSchoolData();
      showSettingsStatus(
        `Reset selesai: ${deleted.students} siswa, ${deleted.subjects} mapel, ${deleted.grades} nilai, dan ${deleted.notes} catatan dihapus. Akun tetap ada; penugasan ${deleted.membersUpdated} anggota dikosongkan.`,
      );
      setConfirmResetCloud(false);
      setResetPhrase('');
      setResetSchoolName('');
      setResetAcknowledged(false);
    } catch (error) {
      showSettingsError(`Reset cloud gagal: ${formatCloudErrorMessage(error)}`);
    } finally {
      setIsResettingCloud(false);
    }
  };

  const handleRequestSaveSettings = () => {
    setSettingsStatus(null);
    if (
      !Number.isInteger(configDraft.hariEfektif) ||
      configDraft.hariEfektif < 1 ||
      configDraft.hariEfektif > 365
    ) {
      showSettingsError('Jumlah Hari Efektif harus antara 1 sampai 365 hari.');
      return;
    }
    if (
      configDraft.potonganSakit < 0 ||
      configDraft.potonganSakit > 20 ||
      configDraft.potonganIjin < 0 ||
      configDraft.potonganIjin > 20 ||
      configDraft.potonganAlfa < 0 ||
      configDraft.potonganAlfa > 20
    ) {
      showSettingsError('Potongan absensi (Sakit/Ijin/Alfa) harus antara 0 sampai 20.');
      return;
    }
    if (totalBobot !== 100) {
      showSettingsError(`Total Bobot Nilai Akhir harus tepat 100% (saat ini ${totalBobot}%).`);
      return;
    }
    if (!Number.isInteger(configDraft.kkm) || configDraft.kkm < 0 || configDraft.kkm > 100) {
      showSettingsError('KKM harus antara 0 sampai 100.');
      return;
    }
    if (!schoolDraft.schoolName.trim()) {
      showSettingsError('Nama Sekolah wajib diisi.');
      return;
    }
    if (!schoolDraft.academicYear.trim()) {
      showSettingsError('Tahun Ajaran wajib diisi.');
      return;
    }
    setSettingsError(null);
    setConfirmSaveSettings(true);
  };

  const handleConfirmSaveSettings = async () => {
    setIsSavingSettings(true);
    setSettingsError(null);
    try {
      const syncedSchool = syncHomeroomTeachersAndClassProfiles({
        ...schoolDraft,
        schoolName: schoolDraft.schoolName.trim(),
        academicYear: schoolDraft.academicYear.trim(),
        headmasterName: (schoolDraft.headmasterName || '').trim(),
        headmasterNip: (schoolDraft.headmasterNip || '').trim(),
        reportDate: (schoolDraft.reportDate || '').trim(),
      });
      await onSaveSettings(syncedSchool, configDraft);
      if (syncedSchool.semester !== selectedSemester) {
        setSelectedSemester(syncedSchool.semester);
      }
      setConfirmSaveSettings(false);
      showSettingsStatus('Pengaturan sekolah, rapor, dan penilaian berhasil disimpan ke cloud.');
    } catch (error) {
      showSettingsError(`Pengaturan gagal disimpan: ${formatCloudErrorMessage(error)}`);
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleAddAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const uid = newAdminUid.trim();
    const email = newAdminEmail.trim().toLowerCase();
    const name = newAdminName.trim() || email || uid;
    if (!uid || !email) {
      notifyError('UID Firebase dan Email admin wajib diisi.');
      return;
    }
    setIsAddingAdmin(true);
    try {
      await handleAddAdminUser(uid, email, name);
      setNewAdminUid('');
      setNewAdminEmail('');
      setNewAdminName('');
      notifySuccess(`Akun admin ${name} berhasil ditambahkan.`);
    } catch (err) {
      notifyError(`Gagal menambahkan admin: ${formatCloudErrorMessage(err)}`);
    } finally {
      setIsAddingAdmin(false);
    }
  };

  const handleConfirmRemoveAdmin = async () => {
    if (!pendingRemoveAdmin) return;
    setIsRemovingAdmin(true);
    try {
      await handleRemoveAdminUser(pendingRemoveAdmin.uid);
      notifySuccess(`Hak akses admin untuk ${pendingRemoveAdmin.displayName} telah dicabut.`);
      setPendingRemoveAdmin(null);
    } catch (err) {
      notifyError(`Gagal menghapus admin: ${formatCloudErrorMessage(err)}`);
    } finally {
      setIsRemovingAdmin(false);
    }
  };

  const handleExportFullAppBackup = () => {
    const effectiveSchoolId = activeSchoolId || SINGLE_SCHOOL_ID;
    const dapodikSnapshot = loadDapodikState(effectiveSchoolId);
    const fullBundle = {
      exportedAt: new Date().toISOString(),
      app: APP_CONFIG.name,
      schoolId: effectiveSchoolId,
      erapor: workspace,
      dapodik: dapodikSnapshot,
    };
    const slug = (school.npsn || school.schoolName || 'sekolah')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .slice(0, 32);
    const dateSlug = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      `Backup_Lengkap_eRapor_Dapodik_${slug}_${dateSlug}.json`,
      JSON.stringify(fullBundle, null, 2),
      'application/json;charset=utf-8;',
    );
    notifySuccess('Backup lengkap JSON (e-Rapor + Dapodik) berhasil diunduh.');
  };

  const handleToggleSidebarPreference = (collapsed: boolean) => {
    setSidebarDefaultCollapsed(collapsed);
    try {
      localStorage.setItem(APP_CONFIG.sidebarCollapsedStorageKey, collapsed ? '1' : '0');
      notifyInfo(
        collapsed
          ? 'Preferensi sidebar diciutkan disimpan (berlaku saat muat ulang).'
          : 'Preferensi sidebar diperluas disimpan.',
      );
    } catch {
      notifyError('Gagal menyimpan preferensi tampilan di perangkat.');
    }
  };

  const handleResetSidebarPreferences = () => {
    try {
      localStorage.removeItem(APP_CONFIG.sidebarCollapsedStorageKey);
      localStorage.removeItem(APP_CONFIG.sidebarExpandedGroupsStorageKey);
      setSidebarDefaultCollapsed(false);
      notifySuccess('Preferensi tampilan navigasi telah dikembalikan ke bawaan.');
    } catch {
      notifyError('Gagal mereset preferensi navigasi.');
    }
  };

  if (!isAdmin) {
    return (
      <div
        data-testid="settings-admin-only"
        className="bg-white border border-amber-200 rounded-xl px-5 py-8 text-center space-y-2"
      >
        <h2 className="text-base font-semibold text-slate-900">
          Akses Halaman Pengaturan Dibatasi
        </h2>
        <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
          Halaman Pengaturan Sekolah, Penilaian, dan Data Pokok hanya dapat diakses oleh akun Admin
          Sekolah. Silakan hubungi Admin Sekolah apabila diperlukan pembaruan pengaturan.
        </p>
      </div>
    );
  }

  const effectiveSchoolId = activeSchoolId || SINGLE_SCHOOL_ID;
  const actorName = currentMember?.displayName || currentUserEmail || 'Admin';

  return (
    <div className="space-y-5" data-testid="settings-view">
      <PageHeader
        title="Pengaturan Aplikasi & Dapodik"
        description="Pusat konfigurasi identitas sekolah, rapor, rumus penilaian, modul Data Pokok (Dapodik), kode referensi, hak akses admin, dan backup sistem."
        meta={
          <>
            <StatusBadge tone="sky">Admin Sekolah</StatusBadge>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span>{school.schoolName}</span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="tabular-nums">
              TA {school.academicYear} · Sem {school.semester}
            </span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <StatusBadge tone={isSettingsDirty ? 'amber' : 'emerald'}>
              {isSettingsDirty ? 'Ada perubahan belum disimpan' : 'Pengaturan tersimpan'}
            </StatusBadge>
          </>
        }
        actions={
          <>
            <button
              type="button"
              onClick={() => navigate('/data-pokok/gtk/guru')}
              className={BTN_SECONDARY}
            >
              <GraduationCap className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Guru &amp; Penugasan</span>
            </button>
            <button type="button" onClick={onOpenSubjectModal} className={BTN_SECONDARY}>
              <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Katalog Mapel</span>
            </button>
            {onSyncCloud && (
              <button
                type="button"
                disabled={isSyncingCloud}
                onClick={onSyncCloud}
                className={BTN_PRIMARY}
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isSyncingCloud ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{isSyncingCloud ? 'Menyinkronkan...' : 'Sinkronkan Cloud'}</span>
              </button>
            )}
          </>
        }
      />

      {/* Unified Tab Navigation Bar */}
      <div className="bg-white border border-slate-200/80 rounded-xl p-1.5 overflow-x-auto no-scrollbar">
        <div
          role="tablist"
          aria-label="Kategori Pengaturan"
          className="inline-flex items-center gap-1 min-w-full sm:min-w-0"
        >
          {SETTINGS_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`relative inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                  active ? 'text-sky-900 font-semibold' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {active && (
                  <SlidingTabIndicator
                    layoutId="settings-main-tab-indicator"
                    className="bg-sky-50 border border-sky-200/90 rounded-lg"
                  />
                )}
                <Icon className="w-3.5 h-3.5 relative z-10" aria-hidden="true" />
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Global Status / Error Banner for School & Grading */}
      <AnimatedBanner show={Boolean(settingsError)} bannerKey="settings-error">
        <div
          role="alert"
          className="bg-rose-50 border border-rose-200 text-rose-900 px-3.5 py-2.5 rounded-lg text-xs font-medium"
        >
          {settingsError}
        </div>
      </AnimatedBanner>
      <AnimatedBanner show={Boolean(settingsStatus)} bannerKey="settings-status">
        <div
          role="status"
          className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-3.5 py-2.5 rounded-lg text-xs font-medium"
        >
          {settingsStatus}
        </div>
      </AnimatedBanner>

      {/* Active Tab Content */}
      <AnimatedTabPanel panelKey={activeTab}>
        {/* ═══════════════════════════════════════════════════ */}
        {/* TAB 1: SEKOLAH & RAPOR                              */}
        {/* ═══════════════════════════════════════════════════ */}
        {activeTab === 'school_rapor' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Identitas Sekolah & Periode */}
              <AnimatedCard
                delay={0.03}
                data-testid="school-identity-card"
                className="lg:col-span-7 bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-4 text-xs"
              >
                <div className="flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-sky-50 border border-sky-200 text-sky-800 flex items-center justify-center shrink-0 mt-0.5">
                    <Building2 className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Identitas Sekolah &amp; Periode Aktif
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Digunakan secara terpusat di kop rapor PDF/Excel, jadwal cetak, header aplikasi, dan Data Pokok Sekolah.
                    </p>
                  </div>
                </div>

                <div className="space-y-3.5">
                  <div>
                    <label
                      htmlFor="sch-name"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Nama Satuan Pendidikan <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="sch-name"
                      type="text"
                      value={schoolDraft.schoolName}
                      placeholder="Contoh: SD Negeri 01 Nusantara"
                      onChange={(e) => {
                        setConfirmSaveSettings(false);
                        setSettingsStatus(null);
                        setSchoolDraft({ ...schoolDraft, schoolName: e.target.value });
                      }}
                      className={INPUT_CLS}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label
                        htmlFor="sch-npsn"
                        className="block text-xs font-medium text-slate-700 mb-1.5"
                      >
                        NPSN (8 Digit)
                      </label>
                      <input
                        id="sch-npsn"
                        type="text"
                        value={schoolDraft.npsn}
                        placeholder="20260001"
                        onChange={(e) => {
                          setConfirmSaveSettings(false);
                          setSettingsStatus(null);
                          setSchoolDraft({ ...schoolDraft, npsn: e.target.value });
                        }}
                        className={`${INPUT_CLS} font-mono`}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="sch-year"
                        className="block text-xs font-medium text-slate-700 mb-1.5"
                      >
                        Tahun Ajaran <span className="text-rose-500">*</span>
                      </label>
                      <input
                        id="sch-year"
                        type="text"
                        value={schoolDraft.academicYear}
                        placeholder="2026/2027"
                        onChange={(e) => {
                          setConfirmSaveSettings(false);
                          setSettingsStatus(null);
                          setSchoolDraft({ ...schoolDraft, academicYear: e.target.value });
                        }}
                        className={`${INPUT_CLS} font-mono`}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="sch-sem"
                        className="block text-xs font-medium text-slate-700 mb-1.5"
                      >
                        Semester Aktif
                      </label>
                      <select
                        id="sch-sem"
                        value={schoolDraft.semester}
                        onChange={(e) => {
                          setConfirmSaveSettings(false);
                          setSettingsStatus(null);
                          setSchoolDraft({
                            ...schoolDraft,
                            semester: e.target.value as Semester,
                          });
                        }}
                        className={SELECT_CLS}
                      >
                        <option value="1">Semester 1 (Ganjil)</option>
                        <option value="2">Semester 2 (Genap)</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="sch-addr"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Alamat Lengkap Sekolah
                    </label>
                    <input
                      id="sch-addr"
                      type="text"
                      value={schoolDraft.address}
                      placeholder="Jl. Pendidikan No. 1 ..."
                      onChange={(e) => {
                        setConfirmSaveSettings(false);
                        setSettingsStatus(null);
                        setSchoolDraft({ ...schoolDraft, address: e.target.value });
                      }}
                      className={INPUT_CLS}
                    />
                  </div>
                </div>
              </AnimatedCard>

              {/* Pengesahan Rapor & Kepala Sekolah */}
              <AnimatedCard
                delay={0.06}
                className="lg:col-span-5 bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-4 text-xs"
              >
                <div className="flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-800 flex items-center justify-center shrink-0 mt-0.5">
                    <UserCheck className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Pengesahan Rapor &amp; Kepala Sekolah
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Otomatis muncul pada tanda tangan rapor PDF, leger Excel, dan cetak jadwal.
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <label
                      htmlFor="sch-headmaster"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Nama Kepala Sekolah &amp; Gelar
                    </label>
                    <input
                      id="sch-headmaster"
                      type="text"
                      value={schoolDraft.headmasterName || ''}
                      placeholder="Contoh: Drs. Ahmad Yani, M.Pd."
                      onChange={(e) => {
                        setConfirmSaveSettings(false);
                        setSettingsStatus(null);
                        setSchoolDraft({ ...schoolDraft, headmasterName: e.target.value });
                      }}
                      className={INPUT_CLS}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="sch-headmaster-nip"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      NIP Kepala Sekolah
                    </label>
                    <input
                      id="sch-headmaster-nip"
                      type="text"
                      value={schoolDraft.headmasterNip || ''}
                      placeholder="197505122000031002"
                      onChange={(e) => {
                        setConfirmSaveSettings(false);
                        setSettingsStatus(null);
                        setSchoolDraft({ ...schoolDraft, headmasterNip: e.target.value });
                      }}
                      className={`${INPUT_CLS} font-mono`}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="sch-report-date"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Tanggal Titi Mangsa Rapor
                    </label>
                    <input
                      id="sch-report-date"
                      type="text"
                      value={schoolDraft.reportDate || ''}
                      placeholder="Contoh: 21 Desember 2026"
                      onChange={(e) => {
                        setConfirmSaveSettings(false);
                        setSettingsStatus(null);
                        setSchoolDraft({ ...schoolDraft, reportDate: e.target.value });
                      }}
                      className={INPUT_CLS}
                    />
                  </div>
                </div>
              </AnimatedCard>

              {/* Ringkasan Rombel & Wali Kelas */}
              <AnimatedCard
                delay={0.09}
                className="lg:col-span-12 bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-sky-700" />
                    <h3 className="text-sm font-semibold text-slate-900">
                      Ringkasan Rombongan Belajar &amp; Wali Kelas
                    </h3>
                    <StatusBadge tone="neutral">
                      {schoolRombels.length} rombel · {formatRombelRangeLabel(schoolRombels)}
                    </StatusBadge>
                    <StatusBadge
                      tone={
                        homeroomFilledCount === schoolRombels.length && schoolRombels.length > 0
                          ? 'emerald'
                          : 'amber'
                      }
                    >
                      {homeroomFilledCount}/{schoolRombels.length} wali kelas terisi
                    </StatusBadge>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => navigate('/kelas')}
                      className={BTN_SECONDARY}
                    >
                      <span>Atur Kelas &amp; Wali</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/data-pokok/gtk/guru')}
                      className={BTN_SECONDARY}
                    >
                      <span>Penugasan Wali di GTK</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/rapor')}
                      className={BTN_SECONDARY}
                    >
                      <span>Pratinjau Rapor</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </AnimatedCard>
            </div>
          </div>
        )}

        {/* ═══════════════════════════════════════════════════ */}
        {/* TAB 2: PENILAIAN & AKADEMIK                         */}
        {/* ═══════════════════════════════════════════════════ */}
        {activeTab === 'grading' && (
          <div className="space-y-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Metode Pengolahan Nilai Sekolah (Hanya Admin)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Metode yang dipilih di sini berlaku seragam untuk seluruh mata pelajaran, rombel,
                  Input Nilai, Leger, Rapor, PDF, Excel, dan Analitik.
                </p>
              </div>
              <StatusBadge tone="sky">Kebijakan Terpusat</StatusBadge>
            </div>
            <GradingMethodSettingsPanel
              isSchoolWide
              schoolConfig={config}
              allSubjects={subjects}
              students={students}
              grades={workspace.grades}
              schoolAcademicYear={school.academicYear}
              schoolSemester={selectedSemester}
              actorUid={currentUserUid || 'admin'}
              actorName={currentMember?.displayName || currentUserEmail || 'Admin Sekolah'}
              readOnly={!isAdmin}
              onSaveConfig={handleSaveSchoolGradingMethod}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Kolom Kiri: Rumus Absensi & Bobot */}
            <div className="lg:col-span-7 space-y-5">
              <AnimatedCard
                delay={0.03}
                className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-4"
              >
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Rumus Absensi &amp; Kehadiran
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Hadir = Hari Efektif − (Sakit + Ijin + Alfa) · Nilai Kehadiran = 100 − Total Potongan.
                  </p>
                </div>

                <div className="border border-slate-200 rounded-lg overflow-x-auto">
                  <table className="w-full border-collapse text-xs sm:text-[13px]">
                    <thead className="bg-slate-50/90 border-b border-slate-200/80 text-slate-700 text-xs">
                      <tr>
                        <th className="px-3 py-2 text-left font-semibold">Komponen Absensi</th>
                        <th className="px-3 py-2 text-center font-semibold w-28">Pengaturan</th>
                        <th className="px-3 py-2 text-left font-semibold w-36">Satuan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      <tr className="hover:bg-slate-50/70">
                        <td className="px-3 py-2 font-medium text-slate-800">
                          <label htmlFor="cfg-hari" className="cursor-pointer">
                            Jumlah Hari Efektif
                          </label>
                        </td>
                        <td className="px-3 py-1.5 text-center">
                          <input
                            id="cfg-hari"
                            type="number"
                            min={1}
                            max={365}
                            value={configDraft.hariEfektif}
                            onChange={(e) => {
                              setConfirmSaveSettings(false);
                              setSettingsStatus(null);
                              setConfigDraft({
                                ...configDraft,
                                hariEfektif: Number(e.target.value) || 0,
                              });
                            }}
                            className="w-20 h-8 px-2 text-center font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-700"
                          />
                        </td>
                        <td className="px-3 py-2 text-slate-500">Hari / Semester</td>
                      </tr>
                      <tr className="hover:bg-slate-50/70">
                        <td className="px-3 py-2 font-medium text-slate-800">
                          <label htmlFor="cfg-ps" className="cursor-pointer">
                            Potongan Sakit
                          </label>
                        </td>
                        <td className="px-3 py-1.5 text-center">
                          <input
                            id="cfg-ps"
                            type="number"
                            min={0}
                            max={20}
                            value={configDraft.potonganSakit}
                            onChange={(e) => {
                              setConfirmSaveSettings(false);
                              setSettingsStatus(null);
                              setConfigDraft({
                                ...configDraft,
                                potonganSakit: Number(e.target.value) || 0,
                              });
                            }}
                            className="w-20 h-8 px-2 text-center font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-700"
                          />
                        </td>
                        <td className="px-3 py-2 text-slate-500">Poin / Hari</td>
                      </tr>
                      <tr className="hover:bg-slate-50/70">
                        <td className="px-3 py-2 font-medium text-slate-800">
                          <label htmlFor="cfg-pi" className="cursor-pointer">
                            Potongan Ijin
                          </label>
                        </td>
                        <td className="px-3 py-1.5 text-center">
                          <input
                            id="cfg-pi"
                            type="number"
                            min={0}
                            max={20}
                            value={configDraft.potonganIjin}
                            onChange={(e) => {
                              setConfirmSaveSettings(false);
                              setSettingsStatus(null);
                              setConfigDraft({
                                ...configDraft,
                                potonganIjin: Number(e.target.value) || 0,
                              });
                            }}
                            className="w-20 h-8 px-2 text-center font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-700"
                          />
                        </td>
                        <td className="px-3 py-2 text-slate-500">Poin / Hari</td>
                      </tr>
                      <tr className="hover:bg-slate-50/70">
                        <td className="px-3 py-2 font-medium text-slate-800">
                          <label htmlFor="cfg-pa" className="cursor-pointer">
                            Potongan Alfa (Tanpa Keterangan)
                          </label>
                        </td>
                        <td className="px-3 py-1.5 text-center">
                          <input
                            id="cfg-pa"
                            type="number"
                            min={0}
                            max={20}
                            value={configDraft.potonganAlfa}
                            onChange={(e) => {
                              setConfirmSaveSettings(false);
                              setSettingsStatus(null);
                              setConfigDraft({
                                ...configDraft,
                                potonganAlfa: Number(e.target.value) || 0,
                              });
                            }}
                            className="w-20 h-8 px-2 text-center font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-700"
                          />
                        </td>
                        <td className="px-3 py-2 text-slate-500">Poin / Hari</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </AnimatedCard>

              <AnimatedCard
                delay={0.07}
                className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Bobot Nilai Akhir Rapor &amp; KKM
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Persentase kontribusi setiap komponen penilaian (total wajib 100%).
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-xs font-mono tabular-nums font-semibold ${
                        totalBobot === 100 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      Total: {totalBobot}%
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setConfigDraft({ ...DEFAULT_GRADING_CONFIG });
                        notifyInfo('Bobot & KKM diisi sesuai standar Kurikulum Merdeka. Klik Simpan untuk menerapkan.');
                      }}
                      className="px-2.5 py-1 text-[11px] font-medium text-sky-800 bg-sky-50 border border-sky-200 rounded-md hover:bg-sky-100 cursor-pointer"
                    >
                      Reset Standar
                    </button>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-lg overflow-x-auto">
                  <table className="w-full border-collapse text-xs sm:text-[13px]">
                    <thead className="bg-slate-50/90 border-b border-slate-200/80 text-slate-700 text-xs">
                      <tr>
                        <th className="px-3 py-2 text-left font-semibold">Komponen Penilaian</th>
                        <th className="px-3 py-2 text-center font-semibold w-28">Bobot / Nilai</th>
                        <th className="px-3 py-2 text-left font-semibold w-36">Satuan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {(
                        [
                          { id: 'cfg-bk', key: 'bobotKehadiran', label: 'Kehadiran', unit: 'Persen (%)' },
                          {
                            id: 'cfg-baktif',
                            key: 'bobotKeaktifan',
                            label: 'Keaktifan & Partisipasi',
                            unit: 'Persen (%)',
                          },
                          {
                            id: 'cfg-bsikap',
                            key: 'bobotSikap',
                            label: 'Sikap & Perilaku',
                            unit: 'Persen (%)',
                          },
                          {
                            id: 'cfg-bf',
                            key: 'bobotFormatif',
                            label: 'Asesmen Formatif (TP/KKTP)',
                            unit: 'Persen (%)',
                          },
                          {
                            id: 'cfg-bs',
                            key: 'bobotSumatif',
                            label: 'Asesmen Sumatif (Lingkup Materi)',
                            unit: 'Persen (%)',
                          },
                          {
                            id: 'cfg-bsas',
                            key: 'bobotSas',
                            label: 'Sumatif Akhir Semester (SAS)',
                            unit: 'Persen (%)',
                          },
                          {
                            id: 'cfg-kkm',
                            key: 'kkm',
                            label: 'Kriteria Ketercapaian Minimal (KKM)',
                            unit: 'Batas Nilai (0–100)',
                          },
                        ] as const
                      ).map((row) => (
                        <tr
                          key={row.id}
                          className={`hover:bg-slate-50/70 ${row.key === 'kkm' ? 'bg-slate-50/50' : ''}`}
                        >
                          <td className="px-3 py-2 font-medium text-slate-800">
                            <label htmlFor={row.id} className="cursor-pointer">
                              {row.label}
                            </label>
                          </td>
                          <td className="px-3 py-1.5 text-center">
                            <input
                              id={row.id}
                              type="number"
                              min={0}
                              max={100}
                              value={configDraft[row.key]}
                              onChange={(e) => {
                                setConfirmSaveSettings(false);
                                setSettingsStatus(null);
                                setConfigDraft({
                                  ...configDraft,
                                  [row.key]: Number(e.target.value) || 0,
                                });
                              }}
                              className="w-20 h-8 px-2 text-center font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-700"
                            />
                          </td>
                          <td className="px-3 py-2 text-slate-500">{row.unit}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-slate-50 border-t border-slate-200">
                      <tr>
                        <td className="px-3 py-2 font-semibold text-slate-700">Total Bobot Nilai</td>
                        <td className="px-3 py-2 text-center font-mono tabular-nums font-bold text-slate-900">
                          {totalBobot}%
                        </td>
                        <td className="px-3 py-2 text-slate-500">
                          {totalBobot === 100 ? 'Seimbang (100%)' : 'Harus tepat 100%'}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </AnimatedCard>
            </div>

            {/* Kolom Kanan: Ringkasan Katalog Mapel & Penjadwalan */}
            <div className="lg:col-span-5 space-y-5">
              <AnimatedCard
                delay={0.05}
                className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-sky-50 border border-sky-200 text-sky-800 flex items-center justify-center shrink-0">
                      <BookOpen className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-slate-900">
                        Katalog Mata Pelajaran ({displayedSubjects.length})
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Pengaturan rombel, KKM per mapel, TP &amp; SLM.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenSubjectModal}
                    className={BTN_PRIMARY}
                  >
                    Kelola Mapel
                  </button>
                </div>

                <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-[260px] overflow-y-auto">
                  {displayedSubjects.length === 0 ? (
                    <div className="px-3.5 py-6 text-center text-xs text-slate-500">
                      Belum ada mata pelajaran aktif.
                    </div>
                  ) : (
                    displayedSubjects.map((sub) => (
                      <div
                        key={sub.id}
                        className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">
                            {sub.code} — {sub.name}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            Guru: {sub.teacherName?.trim() || 'Belum diisi'} ·{' '}
                            {formatSubjectRombelsSummary(sub, schoolRombels)}
                          </div>
                        </div>
                        <div className="font-mono text-[11px] font-semibold text-sky-900 shrink-0">
                          {formatSubjectTpSlmSummary(sub)}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </AnimatedCard>

              <AnimatedCard
                delay={0.09}
                className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-3"
              >
                <div className="flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                    <CalendarDays className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Penjadwalan &amp; Penugasan Akademik
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                      {Object.keys(workspace.teachingAssignments || {}).length} penugasan mengajar ·{' '}
                      {Object.keys(workspace.schedules || {}).length} slot jadwal aktif ·{' '}
                      {Object.keys(workspace.timetables || {}).length} matriks jadwal tersimpan.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => navigate('/akademik/jadwal')}
                    className={BTN_SECONDARY}
                  >
                    <span>Pengaturan Jadwal &amp; Jam</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/akademik/rekap-admin')}
                    className={BTN_SECONDARY}
                  >
                    <span>Leger Nilai Admin</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </AnimatedCard>
            </div>
          </div>
          </div>
        )}

        {/* ═══════════════════════════════════════════════════ */}
        {/* TAB 3: DATA POKOK (DAPODIK)                         */}
        {/* ═══════════════════════════════════════════════════ */}
        {activeTab === 'dapodik' && (
          <DapodikSettingsPanel
            schoolId={effectiveSchoolId}
            school={school}
            students={students}
            isAdmin={isAdmin}
            actorName={actorName}
            onNavigate={navigate}
          />
        )}

        {/* ═══════════════════════════════════════════════════ */}
        {/* TAB 4: KODE REFERENSI                               */}
        {/* ═══════════════════════════════════════════════════ */}
        {activeTab === 'reference_codes' && <ReferenceCodeSettingsPanel />}

        {/* ═══════════════════════════════════════════════════ */}
        {/* TAB 5: ADMIN & AKSES PENGGUNA                       */}
        {/* ═══════════════════════════════════════════════════ */}
        {activeTab === 'access' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Status Akun & Ringkasan Guru */}
              <AnimatedCard
                delay={0.03}
                className="lg:col-span-5 bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-4 text-xs"
              >
                <div className="flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-sky-50 border border-sky-200 text-sky-800 flex items-center justify-center shrink-0">
                    <Users className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Sesi Aktif &amp; Ringkasan GTK
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Akun: <strong className="text-slate-800">{currentUserEmail || currentUserUid || 'Mode Lokal'}</strong>
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                    <div className="text-[11px] text-slate-500">Admin Sekolah</div>
                    <div className="text-xl font-semibold text-slate-900 tabular-nums mt-1">
                      {adminUsers.length}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                    <div className="text-[11px] text-slate-500">Guru Terdaftar</div>
                    <div className="text-xl font-semibold text-slate-900 tabular-nums mt-1">
                      {teacherStats.totalTeachers}
                    </div>
                    <div className="text-[11px] text-amber-700 mt-0.5">
                      {teacherStats.unassignedTeachers > 0
                        ? `${teacherStats.unassignedTeachers} belum ditugaskan`
                        : 'Semua sudah ditugaskan'}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => navigate('/data-pokok/gtk/guru')}
                    className={BTN_PRIMARY}
                  >
                    <GraduationCap className="w-3.5 h-3.5" />
                    <span>Kelola Guru &amp; Penugasan (GTK)</span>
                  </button>
                </div>

                {/* Status Antrean Offline */}
                <div className="pt-3 border-t border-slate-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800 inline-flex items-center gap-1.5">
                      {isOnline ? (
                        <Wifi className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <WifiOff className="w-3.5 h-3.5 text-amber-600" />
                      )}
                      Antrean Sinkronisasi Offline
                    </span>
                    <StatusBadge tone={pendingOfflineCount > 0 ? 'amber' : 'emerald'}>
                      {pendingOfflineCount} menunggu
                    </StatusBadge>
                  </div>
                  {pendingOfflineCount > 0 && (
                    <button
                      type="button"
                      disabled={!isOnline || isSyncingOffline}
                      onClick={() => void handleSyncOfflineQueue()}
                      className={BTN_SECONDARY}
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${isSyncingOffline ? 'animate-spin' : ''}`}
                      />
                      <span>{isSyncingOffline ? 'Menyinkronkan...' : 'Sinkronkan Antrean Offline'}</span>
                    </button>
                  )}
                </div>
              </AnimatedCard>

              {/* Kelola Akun Administrator Sekolah */}
              <AnimatedCard
                delay={0.06}
                className="lg:col-span-7 bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-4 text-xs"
              >
                <div className="flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-800 flex items-center justify-center shrink-0">
                    <Shield className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Manajemen Administrator Sekolah
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Admin memiliki akses penuh ke Data Pokok (Dapodik), Pengaturan, Penjadwalan, dan Leger Nilai.
                    </p>
                  </div>
                </div>

                <form
                  onSubmit={handleAddAdminSubmit}
                  className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200"
                >
                  <input
                    required
                    value={newAdminUid}
                    onChange={(e) => setNewAdminUid(e.target.value)}
                    placeholder="UID Firebase Admin"
                    aria-label="UID Firebase Admin"
                    className={`${INPUT_CLS} font-mono`}
                  />
                  <input
                    required
                    type="email"
                    value={newAdminEmail}
                    onChange={(e) => setNewAdminEmail(e.target.value)}
                    placeholder="Email terverifikasi"
                    aria-label="Email Admin"
                    className={INPUT_CLS}
                  />
                  <div className="flex gap-2">
                    <input
                      value={newAdminName}
                      onChange={(e) => setNewAdminName(e.target.value)}
                      placeholder="Nama tampilan"
                      aria-label="Nama tampilan Admin"
                      className={INPUT_CLS}
                    />
                    <button
                      type="submit"
                      disabled={isAddingAdmin}
                      className={`${BTN_PRIMARY} shrink-0`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{isAddingAdmin ? '...' : 'Tambah'}</span>
                    </button>
                  </div>
                </form>

                <div className="border border-slate-200 rounded-xl overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                      <tr>
                        <th className="py-2 px-3">Nama Admin</th>
                        <th className="py-2 px-3">Email</th>
                        <th className="py-2 px-3">UID</th>
                        <th className="py-2 px-3 text-center">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {adminUsers.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-5 text-center text-slate-400">
                            Belum ada akun admin tambahan selain admin utama.
                          </td>
                        </tr>
                      ) : (
                        adminUsers.map((adm) => {
                          const isSelf = adm.uid === currentUserUid;
                          return (
                            <tr key={adm.uid}>
                              <td className="py-2 px-3 font-semibold text-slate-900">
                                {adm.displayName}
                                {isSelf && (
                                  <span className="ml-1.5 px-1.5 py-0.5 rounded bg-sky-50 text-sky-800 text-[10px] font-medium">
                                    Anda
                                  </span>
                                )}
                              </td>
                              <td className="py-2 px-3 text-slate-600">{adm.email}</td>
                              <td className="py-2 px-3 font-mono text-[11px] text-slate-500">
                                {adm.uid}
                              </td>
                              <td className="py-2 px-3 text-center">
                                <button
                                  type="button"
                                  disabled={isSelf}
                                  onClick={() => setPendingRemoveAdmin(adm)}
                                  className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                                  title={
                                    isSelf
                                      ? 'Tidak dapat mencabut akses admin Anda sendiri'
                                      : 'Cabut hak akses admin'
                                  }
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </AnimatedCard>
            </div>
          </div>
        )}

        {/* ═══════════════════════════════════════════════════ */}
        {/* TAB 6: SISTEM, BACKUP & ZONA BAHAYA                 */}
        {/* ═══════════════════════════════════════════════════ */}
        {activeTab === 'system' && (
          <div className="space-y-5">
            <LegacyMigrationCard isAdmin={isAdmin} />
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
              {/* Sinkronisasi & Backup Penuh */}
              <AnimatedCard
                delay={0.03}
                className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-4 text-xs"
              >
                <div className="flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-sky-50 border border-sky-200 text-sky-800 flex items-center justify-center shrink-0">
                    <Cloud className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Backup Lengkap &amp; Sinkronisasi Cloud
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Unduh arsip JSON gabungan seluruh data e-Rapor dan Data Pokok (Dapodik) dalam satu file.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                    <div className="text-[11px] text-slate-500">Siswa Aktif</div>
                    <div className="text-lg font-semibold text-slate-900 tabular-nums mt-0.5">
                      {students.length}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                    <div className="text-[11px] text-slate-500">Mata Pelajaran</div>
                    <div className="text-lg font-semibold text-slate-900 tabular-nums mt-0.5">
                      {subjects.length}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                    <div className="text-[11px] text-slate-500">Entri Nilai</div>
                    <div className="text-lg font-semibold text-slate-900 tabular-nums mt-0.5">
                      {Object.keys(workspace.grades || {}).length}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleExportFullAppBackup}
                    className={BTN_PRIMARY}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Unduh Backup Penuh (e-Rapor + Dapodik)</span>
                  </button>
                  {onSyncCloud && (
                    <button
                      type="button"
                      disabled={isSyncingCloud}
                      onClick={onSyncCloud}
                      className={BTN_SECONDARY}
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${isSyncingCloud ? 'animate-spin' : ''}`}
                      />
                      <span>{isSyncingCloud ? 'Menyinkronkan...' : 'Tarik Ulang dari Cloud'}</span>
                    </button>
                  )}
                </div>
              </AnimatedCard>

              {/* Preferensi Tampilan Perangkat */}
              <AnimatedCard
                delay={0.06}
                className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-4 text-xs"
              >
                <div className="flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                    <HardDrive className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Preferensi Tampilan Perangkat
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Pengaturan lokal khusus browser perangkat ini (tidak mengubah data pengguna lain).
                    </p>
                  </div>
                </div>

                <label className="flex items-start justify-between gap-3 p-3 rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-50">
                  <div>
                    <div className="text-xs font-semibold text-slate-900">
                      Ciutkan Sidebar Navigasi Secara Bawaan
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Memberikan ruang kerja tabel lebih lebar saat membuka e-Rapor pada layar laptop.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={sidebarDefaultCollapsed}
                    onChange={(e) => handleToggleSidebarPreference(e.target.checked)}
                    className="mt-1 w-4 h-4 accent-sky-800"
                  />
                </label>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleResetSidebarPreferences}
                    className={BTN_SECONDARY}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Preferensi Navigasi</span>
                  </button>
                </div>
              </AnimatedCard>

              {/* Zona Bahaya */}
              <AnimatedCard
                delay={0.09}
                className="lg:col-span-2 bg-white border border-rose-200/90 rounded-xl p-4 sm:p-5 space-y-4 text-xs"
              >
                <div className="flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-base font-semibold text-rose-900">
                      Zona Bahaya &amp; Reset Data
                    </h2>
                    <p className="text-xs text-rose-800/80 mt-0.5 leading-relaxed">
                      Gunakan opsi di bawah hanya saat membersihkan cache perangkat atau melakukan reset awal tahun ajaran setelah backup tersimpan aman.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setConfirmClearLocal(true)}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    Kosongkan Cache Lokal Perangkat
                  </button>
                  {canResetCloudData && (
                    <button
                      type="button"
                      disabled={isSyncingCloud || isResettingCloud}
                      onClick={() => {
                        setSettingsError(null);
                        setSettingsStatus(null);
                        setResetPhrase('');
                        setResetSchoolName('');
                        setResetAcknowledged(false);
                        setConfirmResetCloud(true);
                      }}
                      className={BTN_DANGER}
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Reset Semua Data Cloud Sekolah
                    </button>
                  )}
                </div>
              </AnimatedCard>
            </div>
          </div>
        )}
      </AnimatedTabPanel>

      {/* Sticky Save Action Bar for School & Grading Tabs */}
      {(activeTab === 'school_rapor' || activeTab === 'grading') && (
        <AnimatedCard
          delay={0.14}
          className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
        >
          <div className="flex items-center gap-2">
            {isSettingsDirty ? (
              <span className="font-semibold text-amber-800">
                Ada perubahan pada Identitas Sekolah / Penilaian yang belum disimpan.
              </span>
            ) : (
              <span className="text-slate-500 inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                Seluruh pengaturan sekolah &amp; penilaian sudah tersinkron dengan cloud.
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {isSettingsDirty && (
              <button
                type="button"
                disabled={isSavingSettings}
                onClick={() => {
                  setSchoolDraft(school);
                  setConfigDraft(config);
                  setSettingsError(null);
                }}
                className={BTN_SECONDARY}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Batalkan
              </button>
            )}
            <button
              type="button"
              disabled={!isSettingsDirty || isSavingSettings}
              onClick={handleRequestSaveSettings}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
              {isSavingSettings ? 'Menyimpan...' : 'Simpan Pengaturan'}
            </button>
          </div>
        </AnimatedCard>
      )}

      {/* Modals Konfirmasi */}
      <ConfirmModal
        isOpen={Boolean(isAdmin && confirmSaveSettings)}
        title="Konfirmasi Simpan Pengaturan"
        description="Validasi berhasil. Yakin ingin menyimpan perubahan identitas sekolah, pengesahan rapor, dan rumus penilaian ke cloud?"
        variant="success"
        confirmLabel="Ya, Simpan Pengaturan"
        cancelLabel="Batal"
        isProcessing={isSavingSettings}
        onCancel={() => setConfirmSaveSettings(false)}
        onConfirm={handleConfirmSaveSettings}
      />

      <ConfirmModal
        isOpen={confirmClearLocal}
        title="Konfirmasi Kosongkan Cache Lokal"
        description="Yakin ingin mengosongkan cache data lokal pada perangkat ini? Data yang sudah tersimpan di cloud tidak terhapus."
        variant="danger"
        confirmLabel="Ya, Kosongkan"
        cancelLabel="Batal"
        onCancel={() => setConfirmClearLocal(false)}
        onConfirm={() => {
          setConfirmClearLocal(false);
          onResetDemoData();
          setSettingsStatus('Seluruh data lokal pada perangkat ini telah dikosongkan.');
        }}
      />

      <ConfirmModal
        isOpen={Boolean(pendingRemoveAdmin)}
        title="Cabut Hak Akses Administrator"
        description={
          pendingRemoveAdmin ? (
            <>
              Yakin ingin mencabut hak akses Admin Sekolah untuk{' '}
              <span className="font-semibold text-slate-900">{pendingRemoveAdmin.displayName}</span>{' '}
              ({pendingRemoveAdmin.email})? Akun masih dapat login sebagai guru biasa.
            </>
          ) : null
        }
        variant="danger"
        confirmLabel="Ya, Cabut Akses Admin"
        cancelLabel="Batal"
        isProcessing={isRemovingAdmin}
        onCancel={() => setPendingRemoveAdmin(null)}
        onConfirm={() => void handleConfirmRemoveAdmin()}
      />

      <ConfirmModal
        isOpen={confirmResetCloud}
        title="Reset Semua Data Cloud Sekolah"
        description={
          <div className="space-y-3">
            <p>
              Tindakan ini menghapus seluruh siswa, mata pelajaran, nilai, dan catatan rapor cloud,
              lalu mengembalikan pengaturan sekolah ke nilai awal. Akun anggota dan admin serta
              undangan tetap ada, tetapi penugasan mapel dan rombel dikosongkan. Penghapusan akun
              Firebase tidak dilakukan.
            </p>
            <label className="block space-y-1.5">
              <span className="font-semibold text-slate-700">
                Ketik <code>HAPUS SEMUA DATA</code>
              </span>
              <input
                type="text"
                autoComplete="off"
                value={resetPhrase}
                onChange={(event) => setResetPhrase(event.target.value)}
                disabled={isResettingCloud}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-600 disabled:bg-slate-100"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="font-semibold text-slate-700">
                Ketik nama sekolah persis: <span className="text-slate-900">{school.schoolName}</span>
              </span>
              <input
                type="text"
                autoComplete="off"
                value={resetSchoolName}
                onChange={(event) => setResetSchoolName(event.target.value)}
                disabled={isResettingCloud}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-600 disabled:bg-slate-100"
              />
            </label>
            <label className="flex items-start gap-2 text-slate-700">
              <input
                type="checkbox"
                checked={resetAcknowledged}
                onChange={(event) => setResetAcknowledged(event.target.checked)}
                disabled={isResettingCloud}
                className="mt-0.5 accent-rose-700"
              />
              <span>
                Saya memahami penghapusan data cloud ini permanen dan tidak bisa dibatalkan.
              </span>
            </label>
          </div>
        }
        variant="danger"
        confirmLabel="Hapus Semua Data Cloud"
        cancelLabel="Batal"
        isProcessing={isResettingCloud}
        confirmDisabled={!isCloudResetConfirmed}
        onCancel={closeCloudReset}
        onConfirm={handleConfirmCloudReset}
      />
    </div>
  );
};
