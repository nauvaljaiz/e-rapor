import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Cloud,
  CloudOff,
  Database,
  Download,
  Image,
  Loader2,
  Lock,
  RefreshCw,
  RotateCcw,
  Save,
  Server,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import type { SchoolProfile, Student } from '../../types/rapor';
import type { DapodikSekolahData, DapodikSettings, DapodikState } from '../../types/dapodik';
import {
  computeDapodikValidation,
  downloadTextFile,
  formatDapodikTimestamp,
  loadDapodikState,
  parseDapodikBackupJson,
  saveDapodikState,
} from '../../utils/dapodikEngine';
import { createDefaultDapodikState, createSampleDapodikData } from '../../data/dapodikSeed';
import {
  diffChangedDapodikSections,
  loadCloudDapodikDocs,
  mergeDapodikCloudDocsIntoState,
  resetCloudDapodikData,
  saveCloudDapodikSections,
} from '../../services/dapodikStorage';
import { formatCloudErrorMessage } from '../../services/raporStorage';
import { notifyError, notifyInfo, notifySuccess, notifyWarning } from '../../utils/notifications';
import {
  AnimatedCard,
  BTN_DANGER,
  BTN_PRIMARY,
  BTN_SECONDARY,
  ConfirmModal,
  INPUT_CLS,
  SELECT_CLS,
  StatusBadge,
} from '../../shared/components';

interface DapodikSettingsPanelProps {
  schoolId: string;
  school: SchoolProfile;
  students: Student[];
  isAdmin: boolean;
  actorName: string;
  onNavigate: (path: string) => void;
}

export const DapodikSettingsPanel: React.FC<DapodikSettingsPanelProps> = ({
  schoolId,
  school,
  students,
  isAdmin,
  actorName,
  onNavigate,
}) => {
  const [dapodikState, setDapodikState] = useState<DapodikState>(() => loadDapodikState(schoolId));
  const [settingsDraft, setSettingsDraft] = useState<DapodikSettings>(
    () => loadDapodikState(schoolId).settings,
  );
  const [sekolahDraft, setSekolahDraft] = useState<DapodikSekolahData>(
    () => loadDapodikState(schoolId).sekolah,
  );
  const [cloudStatus, setCloudStatus] = useState<'loading' | 'synced' | 'saving' | 'error'>('loading');
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmLoadSample, setConfirmLoadSample] = useState(false);
  const [confirmResetDapodik, setConfirmResetDapodik] = useState(false);

  const kopInputRef = useRef<HTMLInputElement | null>(null);
  const backupInputRef = useRef<HTMLInputElement | null>(null);

  const pullFromCloud = useCallback(
    async (silent = true) => {
      const localBase = loadDapodikState(schoolId);
      if (!schoolId || !isAdmin) {
        setDapodikState(localBase);
        setSettingsDraft(localBase.settings);
        setSekolahDraft(localBase.sekolah);
        setCloudStatus('synced');
        return;
      }
      setCloudStatus('loading');
      setCloudError(null);
      try {
        const { hasCloudData, docsBySection } = await loadCloudDapodikDocs(schoolId);
        const merged = hasCloudData
          ? mergeDapodikCloudDocsIntoState(localBase, docsBySection)
          : localBase;
        setDapodikState(merged);
        setSettingsDraft(merged.settings);
        setSekolahDraft(merged.sekolah);
        saveDapodikState(merged, schoolId);
        setCloudStatus('synced');
        if (!silent) {
          notifySuccess('Pengaturan & data Dapodik berhasil ditarik dari Cloud Firestore.');
        }
      } catch (err) {
        const msg = formatCloudErrorMessage(err);
        setDapodikState(localBase);
        setSettingsDraft(localBase.settings);
        setSekolahDraft(localBase.sekolah);
        setCloudStatus('error');
        setCloudError(msg);
        if (!silent) {
          notifyWarning(`Gagal memuat pengaturan Dapodik dari cloud (${msg}).`);
        }
      }
    },
    [schoolId, isAdmin],
  );

  useEffect(() => {
    void pullFromCloud(true);
  }, [pullFromCloud]);

  const validation = useMemo(
    () =>
      computeDapodikValidation({
        state: { ...dapodikState, sekolah: sekolahDraft, settings: settingsDraft },
        school,
        students,
        isCloudConnected: Boolean(schoolId),
      }),
    [dapodikState, sekolahDraft, settingsDraft, school, students, schoolId],
  );

  const isDirty = useMemo(
    () =>
      JSON.stringify(settingsDraft) !== JSON.stringify(dapodikState.settings) ||
      JSON.stringify(sekolahDraft) !== JSON.stringify(dapodikState.sekolah),
    [settingsDraft, sekolahDraft, dapodikState.settings, dapodikState.sekolah],
  );

  const persistNextState = async (
    nextState: DapodikState,
    successMessage: string,
    explicitSections?: ReturnType<typeof diffChangedDapodikSections>,
  ) => {
    setIsSaving(true);
    setCloudStatus('saving');
    setCloudError(null);
    const changedSections =
      explicitSections ?? diffChangedDapodikSections(dapodikState, nextState);
    saveDapodikState(nextState, schoolId);
    setDapodikState(nextState);
    setSettingsDraft(nextState.settings);
    setSekolahDraft(nextState.sekolah);

    if (schoolId && isAdmin && changedSections.length > 0) {
      try {
        await saveCloudDapodikSections(schoolId, nextState, changedSections);
        setCloudStatus('synced');
        notifySuccess(successMessage);
      } catch (err) {
        const msg = formatCloudErrorMessage(err);
        setCloudStatus('error');
        setCloudError(msg);
        notifyWarning(`Tersimpan di perangkat; sinkron cloud tertunda (${msg}).`);
      } finally {
        setIsSaving(false);
      }
    } else {
      setCloudStatus('synced');
      setIsSaving(false);
      notifySuccess(successMessage);
    }
  };

  const handleSaveDapodikSettings = async () => {
    const nextState: DapodikState = {
      ...dapodikState,
      sekolah: sekolahDraft,
      settings: settingsDraft,
      auditLogs: [
        {
          id: `aud-${Date.now()}`,
          waktu: formatDapodikTimestamp(),
          modul: 'Pengaturan',
          aksi: 'Ubah' as const,
          entitas: 'Pengaturan Dapodik & Profil',
          ringkasan: 'Memperbarui profil administrasi & kebijakan modul Dapodik dari Pengaturan Utama',
          aktor: actorName,
        },
        ...(dapodikState.auditLogs || []),
      ].slice(0, 150),
    };
    await persistNextState(
      nextState,
      'Pengaturan & profil administrasi Data Pokok (Dapodik) berhasil disimpan.',
    );
  };

  const handleKopFile = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      notifyError('Ukuran gambar kop maksimal 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSettingsDraft((prev) => ({ ...prev, customKopDataUrl: reader.result as string }));
        notifyInfo('Pratinjau Kop Sekolah diperbarui. Klik "Simpan Pengaturan Dapodik" untuk menyimpan.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleBackupImport = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const parsed = parseDapodikBackupJson(reader.result);
      if (!parsed) {
        notifyError('File JSON backup Data Pokok tidak valid.');
        return;
      }
      const restored: DapodikState = {
        ...parsed,
        auditLogs: [
          {
            id: `aud-${Date.now()}`,
            waktu: formatDapodikTimestamp(),
            modul: 'Pengaturan',
            aksi: 'Import' as const,
            entitas: 'Backup JSON',
            ringkasan: `Memulihkan backup JSON Data Pokok (${file.name})`,
            aktor: actorName,
          },
          ...(dapodikState.auditLogs || []),
        ].slice(0, 150),
      };
      void persistNextState(restored, 'Backup JSON Data Pokok berhasil dipulihkan & disinkronkan.');
    };
    reader.readAsText(file);
  };

  const handleConfirmLoadSample = () => {
    setConfirmLoadSample(false);
    const sample = createSampleDapodikData();
    const nextState: DapodikState = {
      ...dapodikState,
      sekolah: { ...sample.sekolah },
      tanah: sample.tanah,
      bangunan: sample.bangunan,
      ruang: sample.ruang,
      sarana: sample.sarana,
      ptk: sample.ptk,
      rombel: sample.rombel,
      nilai: sample.nilai,
      jadwal: sample.jadwal,
      auditLogs: [
        {
          id: `aud-${Date.now()}`,
          waktu: formatDapodikTimestamp(),
          modul: 'Pengaturan',
          aksi: 'Tambah' as const,
          entitas: 'Sampel',
          ringkasan: 'Memuat contoh data Dapodik v2027 dari Pengaturan Utama',
          aktor: actorName,
        },
        ...(dapodikState.auditLogs || []),
      ].slice(0, 150),
    };
    void persistNextState(nextState, 'Contoh data Dapodik v2027 berhasil dimuat.');
  };

  const handleConfirmResetDapodik = async () => {
    setConfirmResetDapodik(false);
    const emptyState = createDefaultDapodikState();
    saveDapodikState(emptyState, schoolId);
    setDapodikState(emptyState);
    setSettingsDraft(emptyState.settings);
    setSekolahDraft(emptyState.sekolah);
    if (schoolId && isAdmin) {
      setCloudStatus('saving');
      try {
        await resetCloudDapodikData(schoolId);
        setCloudStatus('synced');
        setCloudError(null);
        notifyInfo('Data modul Data Pokok (Dapodik) di lokal & Cloud Firestore berhasil dikosongkan.');
      } catch (err) {
        const msg = formatCloudErrorMessage(err);
        setCloudStatus('error');
        setCloudError(msg);
        notifyWarning(`Data lokal Dapodik dikosongkan; penghapusan cloud tertunda (${msg}).`);
      }
    } else {
      notifyInfo('Data lokal modul Data Pokok dikosongkan ke kondisi awal.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Status Bar & Validasi Ringkas */}
      <AnimatedCard
        delay={0.02}
        className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-slate-900">
                Pengaturan Modul Data Pokok (Dapodik v{dapodikState.appVersion})
              </h2>
              {cloudStatus === 'synced' && (
                <StatusBadge tone="emerald">
                  <span className="inline-flex items-center gap-1">
                    <Cloud className="w-3 h-3" /> Tersinkron Cloud
                  </span>
                </StatusBadge>
              )}
              {(cloudStatus === 'loading' || cloudStatus === 'saving') && (
                <StatusBadge tone="sky">
                  <span className="inline-flex items-center gap-1">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    {cloudStatus === 'loading' ? 'Memuat...' : 'Menyimpan...'}
                  </span>
                </StatusBadge>
              )}
              {cloudStatus === 'error' && (
                <StatusBadge tone="rose">
                  <span className="inline-flex items-center gap-1">
                    <CloudOff className="w-3 h-3" /> Cloud Tertunda
                  </span>
                </StatusBadge>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Seluruh perubahan di sini langsung tersinkron dua arah dengan halaman <strong>Data Pokok Sekolah</strong> (Profil Sekolah, Sarpras, GTK, Validasi, dan Pengaturan Modul).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void pullFromCloud(false)}
              disabled={cloudStatus === 'loading' || cloudStatus === 'saving'}
              className={BTN_SECONDARY}
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${cloudStatus === 'loading' ? 'animate-spin' : ''}`}
              />
              <span>Muat Ulang Cloud</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/data-pokok/validasi')}
              className={BTN_SECONDARY}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Buka Validasi</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {cloudError && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>Sinkronisasi cloud tertunda: {cloudError}</span>
          </div>
        )}

        {/* Ringkasan Entitas & Kesehatan Validasi */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-slate-200/80 border border-slate-200/80 rounded-xl overflow-hidden text-xs">
          <button
            type="button"
            onClick={() => onNavigate('/data-pokok/validasi')}
            className="bg-white hover:bg-slate-50 p-3.5 text-left transition-colors cursor-pointer"
          >
            <div className="text-[11px] text-slate-500">Validasi Invalid</div>
            <div
              className={`text-xl font-semibold tabular-nums mt-1 ${
                validation.invalidCount > 0 ? 'text-rose-700' : 'text-emerald-700'
              }`}
            >
              {validation.invalidCount}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {validation.warningCount} warning · {validation.incompleteCount} belum lengkap
            </div>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/data-pokok/gtk/guru')}
            className="bg-white hover:bg-slate-50 p-3.5 text-left transition-colors cursor-pointer"
          >
            <div className="text-[11px] text-slate-500">Data GTK Terdaftar</div>
            <div className="text-xl font-semibold text-slate-900 tabular-nums mt-1">
              {dapodikState.ptk.filter((p) => p.aktif).length}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {dapodikState.ptk.filter((p) => p.aktif && p.kategori === 'Guru').length} Guru ·{' '}
              {dapodikState.ptk.filter((p) => p.aktif && p.kategori === 'Tendik').length} Tendik
            </div>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/data-pokok/sarpras/ruang')}
            className="bg-white hover:bg-slate-50 p-3.5 text-left transition-colors cursor-pointer"
          >
            <div className="text-[11px] text-slate-500">Sarana &amp; Prasarana</div>
            <div className="text-xl font-semibold text-slate-900 tabular-nums mt-1">
              {dapodikState.ruang.length}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {dapodikState.tanah.length} tanah · {dapodikState.bangunan.length} bangunan
            </div>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/data-pokok/sinkronisasi')}
            className="bg-white hover:bg-slate-50 p-3.5 text-left transition-colors cursor-pointer"
          >
            <div className="text-[11px] text-slate-500">Sinkronisasi Terakhir</div>
            <div className="text-xs font-semibold text-slate-900 font-mono mt-2 truncate">
              {dapodikState.lastSync || 'Belum pernah'}
            </div>
            <div className="text-[11px] text-sky-700 font-medium mt-1">
              Kompatibilitas Dapodik →
            </div>
          </button>
        </div>
      </AnimatedCard>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        {/* Profil Administrasi Satuan Pendidikan (Dapodik) */}
        <AnimatedCard
          delay={0.05}
          className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-sky-50 border border-sky-200 text-sky-800 flex items-center justify-center shrink-0">
                <Building2 className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Profil Administrasi Dapodik
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Atribut kelembagaan, kurikulum default, akreditasi, dan kontak resmi sekolah.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/data-pokok/profil-sekolah')}
              className="text-xs font-medium text-sky-800 hover:underline whitespace-nowrap cursor-pointer"
            >
              Detail lengkap →
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-medium text-slate-700">Bentuk Pendidikan</span>
              <select
                className={SELECT_CLS}
                value={sekolahDraft.bentuk_pendidikan}
                onChange={(e) =>
                  setSekolahDraft((p) => ({ ...p, bentuk_pendidikan: e.target.value }))
                }
              >
                <option>SD</option>
                <option>MI</option>
                <option>SMP</option>
                <option>SDN</option>
                <option>SDS</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">Status Sekolah</span>
              <select
                className={SELECT_CLS}
                value={sekolahDraft.status_sekolah}
                onChange={(e) =>
                  setSekolahDraft((p) => ({ ...p, status_sekolah: e.target.value }))
                }
              >
                <option>Negeri</option>
                <option>Swasta</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">Akreditasi</span>
              <select
                className={SELECT_CLS}
                value={sekolahDraft.akreditasi}
                onChange={(e) => setSekolahDraft((p) => ({ ...p, akreditasi: e.target.value }))}
              >
                <option>A</option>
                <option>B</option>
                <option>C</option>
                <option>Belum Terakreditasi</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">Kurikulum Default</span>
              <select
                className={SELECT_CLS}
                value={sekolahDraft.kurikulum}
                onChange={(e) => setSekolahDraft((p) => ({ ...p, kurikulum: e.target.value }))}
              >
                <option>Kurikulum Merdeka</option>
                <option>Kurikulum 2013</option>
                <option>Kurikulum Nasional 2025</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">Nama Operator Sekolah</span>
              <input
                className={INPUT_CLS}
                value={sekolahDraft.operator}
                onChange={(e) => setSekolahDraft((p) => ({ ...p, operator: e.target.value }))}
                placeholder="Nama operator Dapodik"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">Email Resmi Sekolah</span>
              <input
                type="email"
                className={INPUT_CLS}
                value={sekolahDraft.email}
                onChange={(e) => setSekolahDraft((p) => ({ ...p, email: e.target.value }))}
                placeholder="sekolah@sch.id"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">Telepon Sekolah</span>
              <input
                className={INPUT_CLS}
                value={sekolahDraft.telepon}
                onChange={(e) => setSekolahDraft((p) => ({ ...p, telepon: e.target.value }))}
                placeholder="021-..."
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">Website</span>
              <input
                className={INPUT_CLS}
                value={sekolahDraft.website}
                onChange={(e) => setSekolahDraft((p) => ({ ...p, website: e.target.value }))}
                placeholder="https://..."
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">SK Pendirian</span>
              <input
                className={INPUT_CLS}
                value={sekolahDraft.sk_pendirian}
                onChange={(e) =>
                  setSekolahDraft((p) => ({ ...p, sk_pendirian: e.target.value }))
                }
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">NPWP Sekolah</span>
              <input
                className={`${INPUT_CLS} font-mono`}
                value={sekolahDraft.npwp}
                onChange={(e) => setSekolahDraft((p) => ({ ...p, npwp: e.target.value }))}
              />
            </label>
          </div>
        </AnimatedCard>

        {/* Kebijakan Modul & Integrasi Lanjutan */}
        <AnimatedCard
          delay={0.08}
          className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Kebijakan Modul &amp; Integrasi Dapodik
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Kunci fitur sensitif, mode penyimpanan, dan konfigurasi web service lokal opsional.
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            <label className="flex items-start justify-between gap-3 p-3 rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-50">
              <div>
                <div className="text-xs font-semibold text-slate-900">
                  Kunci Menu Tanah &amp; Bangunan (v2026.d+)
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Menonaktifkan tambah/ubah/hapus pada menu Tanah &amp; Bangunan sesuai aturan Dapodik.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settingsDraft.lockTanahBangunan}
                onChange={(e) =>
                  setSettingsDraft((p) => ({ ...p, lockTanahBangunan: e.target.checked }))
                }
                className="mt-1 w-4 h-4 accent-sky-800"
              />
            </label>

            <label className="flex items-start justify-between gap-3 p-3 rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-50">
              <div>
                <div className="text-xs font-semibold text-slate-900">
                  Izinkan Edit Catatan Bantuan / PIP Peserta Didik
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Membuka kolom catatan PIP/bantuan sosial pada profil Data Pokok Peserta Didik.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settingsDraft.allowPipEdit}
                onChange={(e) =>
                  setSettingsDraft((p) => ({ ...p, allowPipEdit: e.target.checked }))
                }
                className="mt-1 w-4 h-4 accent-sky-800"
              />
            </label>

            <label className="flex items-start justify-between gap-3 p-3 rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-50">
              <div>
                <div className="text-xs font-semibold text-slate-900">
                  Simpan Cache Lokal Otomatis
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Menjaga salinan lokal Data Pokok agar tetap responsif saat koneksi melambat.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settingsDraft.autoSaveLocal}
                onChange={(e) =>
                  setSettingsDraft((p) => ({ ...p, autoSaveLocal: e.target.checked }))
                }
                className="mt-1 w-4 h-4 accent-sky-800"
              />
            </label>
          </div>

          <div className="pt-2 border-t border-slate-100 space-y-3 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-slate-800">
              <Server className="w-3.5 h-3.5 text-sky-700" />
              <span>Mode Penyimpanan &amp; Bridge Lokal (Opsional)</span>
            </div>
            <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-900">
              Aplikasi <strong>tidak pernah menyimpan kata sandi operator Dapodik</strong>. Pengiriman resmi tetap melalui aplikasi Dapodik Kemendikdasmen.
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1 sm:col-span-2">
                <span className="font-medium text-slate-700">Mode Penyimpanan</span>
                <select
                  className={SELECT_CLS}
                  value={settingsDraft.mode}
                  onChange={(e) =>
                    setSettingsDraft((p) => ({
                      ...p,
                      mode: e.target.value as 'demo' | 'cloud',
                    }))
                  }
                >
                  <option value="cloud">Terintegrasi e-Rapor Cloud + Cache Lokal</option>
                  <option value="demo">Mode Demo Lokal (localStorage)</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-700">URL Proxy Lokal</span>
                <input
                  className={INPUT_CLS}
                  placeholder="Kosongkan secara default"
                  value={settingsDraft.proxyUrl}
                  onChange={(e) =>
                    setSettingsDraft((p) => ({ ...p, proxyUrl: e.target.value }))
                  }
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-700">Port Web Service</span>
                <input
                  className={`${INPUT_CLS} font-mono`}
                  placeholder="5774"
                  value={settingsDraft.webServicePort}
                  onChange={(e) =>
                    setSettingsDraft((p) => ({ ...p, webServicePort: e.target.value }))
                  }
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="font-medium text-slate-700">Token Web Service Lokal</span>
                <input
                  type="password"
                  className={INPUT_CLS}
                  placeholder="Biarkan kosong jika tidak menggunakan bridge lokal"
                  value={settingsDraft.webServiceToken}
                  onChange={(e) =>
                    setSettingsDraft((p) => ({ ...p, webServiceToken: e.target.value }))
                  }
                />
              </label>
            </div>
          </div>
        </AnimatedCard>

        {/* Kop Sekolah */}
        <AnimatedCard
          delay={0.11}
          className="lg:col-span-2 bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Image className="w-4 h-4 text-sky-700" />
              <h3 className="text-sm font-semibold text-slate-900">Gambar Kop Surat Sekolah</h3>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => kopInputRef.current?.click()}
                className={BTN_SECONDARY}
              >
                <Upload className="w-3.5 h-3.5" /> Unggah Kop Custom
              </button>
              {settingsDraft.customKopDataUrl && (
                <button
                  type="button"
                  onClick={() =>
                    setSettingsDraft((p) => ({ ...p, customKopDataUrl: undefined }))
                  }
                  className={BTN_SECONDARY}
                >
                  Reset ke Default
                </button>
              )}
              <input
                ref={kopInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  handleKopFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50 p-2">
            <img
              src={settingsDraft.customKopDataUrl || '/images/dapodik/sample_kop_surat.jpg'}
              alt="Kop Surat Sekolah"
              className="w-full h-32 object-contain bg-white rounded-lg"
            />
          </div>
        </AnimatedCard>

        {/* Action Bar Simpan + Backup & Pemeliharaan Dapodik */}
        <AnimatedCard
          delay={0.14}
          className="lg:col-span-2 bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
            <div className="text-xs">
              {isDirty ? (
                <span className="font-semibold text-amber-800">
                  Ada perubahan pengaturan Dapodik yang belum disimpan.
                </span>
              ) : (
                <span className="text-slate-500 inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  Seluruh pengaturan Data Pokok sudah tersimpan.
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {isDirty && (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => {
                    setSettingsDraft(dapodikState.settings);
                    setSekolahDraft(dapodikState.sekolah);
                  }}
                  className={BTN_SECONDARY}
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Batalkan
                </button>
              )}
              <button
                type="button"
                disabled={!isDirty || isSaving}
                onClick={() => void handleSaveDapodikSettings()}
                className={BTN_PRIMARY}
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSaving ? 'Menyimpan...' : 'Simpan Pengaturan Dapodik'}</span>
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-slate-800">
              Backup, Pulihkan &amp; Pemeliharaan Data Pokok (Dapodik)
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  downloadTextFile(
                    `Backup_Dapodik_${(school.npsn || 'sekolah').replace(/[^a-zA-Z0-9]/g, '')}.json`,
                    JSON.stringify(dapodikState, null, 2),
                    'application/json;charset=utf-8;',
                  );
                  notifySuccess('Backup JSON Data Pokok berhasil diunduh.');
                }}
                className={BTN_SECONDARY}
              >
                <Download className="w-3.5 h-3.5" /> Ekspor Backup JSON Dapodik
              </button>
              <button
                type="button"
                onClick={() => backupInputRef.current?.click()}
                className={BTN_SECONDARY}
              >
                <Upload className="w-3.5 h-3.5" /> Pulihkan JSON Dapodik
              </button>
              <input
                ref={backupInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  handleBackupImport(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => setConfirmLoadSample(true)}
                className={BTN_SECONDARY}
              >
                <Database className="w-3.5 h-3.5" /> Muat Contoh Data Dapodik v2027
              </button>
              <button
                type="button"
                onClick={() => setConfirmResetDapodik(true)}
                className={BTN_DANGER}
              >
                <RotateCcw className="w-3.5 h-3.5" /> Kosongkan Data Dapodik
              </button>
            </div>
          </div>
        </AnimatedCard>
      </div>

      <ConfirmModal
        isOpen={confirmLoadSample}
        title="Muat Contoh Data Dapodik v2027"
        description="Contoh data Profil Sekolah, Sarpras, GTK, Rombel, Jadwal, dan Nilai Non-Rapor akan dimuat menggantikan data Dapodik saat ini. Data siswa & nilai e-Rapor tetap aman."
        variant="primary"
        confirmLabel="Ya, Muat Contoh Data"
        cancelLabel="Batal"
        onCancel={() => setConfirmLoadSample(false)}
        onConfirm={handleConfirmLoadSample}
      />

      <ConfirmModal
        isOpen={confirmResetDapodik}
        title="Kosongkan Seluruh Data Modul Dapodik"
        description="Seluruh data Sarpras, GTK Dapodik, Rombel Dapodik, Jadwal Dapodik, Kurikulum, dan Audit Log di perangkat ini dan Cloud Firestore akan dikosongkan ke kondisi awal. Data siswa & nilai e-Rapor tidak ikut terhapus."
        variant="danger"
        confirmLabel="Ya, Kosongkan Data Dapodik"
        cancelLabel="Batal"
        onCancel={() => setConfirmResetDapodik(false)}
        onConfirm={() => void handleConfirmResetDapodik()}
      />
    </div>
  );
};
