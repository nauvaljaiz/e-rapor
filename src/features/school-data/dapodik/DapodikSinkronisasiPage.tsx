import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cloud,
  Download,
  Info,
  Layers,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import type { SchoolProfile, Student } from '../../../types/rapor';
import type {
  DapodikCompatibilityStatus,
  DapodikPipelineStage,
  DapodikRouteId,
  DapodikState,
  DapodikSyncLogItem,
  DapodikValidationResult,
} from '../../../types/dapodik';
import {
  DAPODIK_COMPATIBILITY_MAPPINGS,
  DAPODIK_REFERENCE_META,
  FIELD_CLASSIFICATION_LABELS,
} from '../../../data/dapodikReferences';
import {
  computeUnifiedEkskulRombels,
  computeUnifiedRegulerRombels,
} from '../../../utils/dapodikSync';
import { downloadTextFile } from '../../../utils/dapodikEngine';
import {
  DAPODIK_BTN_PRIMARY,
  DAPODIK_BTN_SECONDARY,
  DAPODIK_BTN_SUBTLE,
  DAPODIK_CARD_CLS,
  DapodikPageHeader,
  DapodikStatusBadge,
  type DapodikBadgeTone,
} from '../../../shared/components/PageHeader';
import { DAPODIK_SELECT_CLS } from '../../../shared/components/FormField';
import { SlidingTabIndicator } from '../../../shared/components/MotionPrimitives';

interface DapodikSinkronisasiPageProps {
  mode: 'sinkronisasi' | 'tarikdata';
  state: DapodikState;
  school?: SchoolProfile;
  students?: Student[];
  studentCount: number;
  validation: DapodikValidationResult;
  onNavigate: (route: DapodikRouteId) => void;
  onAddLog: (log: Omit<DapodikSyncLogItem, 'id' | 'waktu'>) => void;
  onCloudSync?: () => Promise<void> | void;
  isSyncingCloud?: boolean;
}

const PIPELINE_STEPS: DapodikPipelineStage[] = [
  'Belum lengkap',
  'Siap diperiksa',
  'Lolos validasi internal',
  'Menunggu verifikasi eksternal',
  'Siap diekspor',
  'Berhasil diekspor',
  'Menunggu proses resmi',
];

const COMPAT_TONE: Record<DapodikCompatibilityStatus, DapodikBadgeTone> = {
  Mapped: 'emerald',
  'Partially mapped': 'amber',
  'Not mapped': 'rose',
  'Not applicable': 'neutral',
  'Needs verification': 'sky',
};

export const DapodikSinkronisasiPage: React.FC<DapodikSinkronisasiPageProps> = ({
  state,
  school,
  students = [],
  studentCount,
  validation,
  onNavigate,
  onAddLog,
  onCloudSync,
  isSyncingCloud = false,
}) => {
  const [tab, setTab] = useState<'readiness' | 'mapping' | 'logs'>('readiness');
  const [compatFilter, setCompatFilter] = useState<'ALL' | DapodikCompatibilityStatus>('ALL');
  const [lastExportOk, setLastExportOk] = useState(false);

  const currentStage: DapodikPipelineStage = useMemo(() => {
    if (lastExportOk) return 'Menunggu proses resmi';
    if (validation.invalidCount > 0 || validation.incompleteCount > 0) return 'Belum lengkap';
    if (validation.uncheckedCount > 0) return 'Siap diperiksa';
    if (validation.pendingVerificationCount > 0) return 'Menunggu verifikasi eksternal';
    return 'Siap diekspor';
  }, [validation, lastExportOk]);

  const currentStageIdx = PIPELINE_STEPS.indexOf(currentStage);

  const filteredMappings = useMemo(() => {
    if (compatFilter === 'ALL') return DAPODIK_COMPATIBILITY_MAPPINGS;
    return DAPODIK_COMPATIBILITY_MAPPINGS.filter((m) => m.status === compatFilter);
  }, [compatFilter]);

  const handleRunInternalCheck = () => {
    onAddLog({
      jenis: 'Pemeriksaan Kesiapan',
      status: validation.invalidCount === 0 ? 'Berhasil' : 'Gagal',
      durasi: 'instan',
      catatan: `Validasi internal selesai: ${validation.invalidCount} Invalid, ${validation.incompleteCount} Belum Lengkap, ${validation.warningCount} Warning, ${validation.pendingVerificationCount} Menunggu Verifikasi.`,
    });
  };

  const handleExportReadinessPackage = () => {
    const start = Date.now();
    try {
      const unifiedRombels = school
        ? [
            ...computeUnifiedRegulerRombels({
              rombel: state.rombel,
              students,
              school,
              kurikulum: state.sekolah.kurikulum,
            }),
            ...computeUnifiedEkskulRombels({
              rombel: state.rombel,
              ekskulMaster: state.ekskulMaster,
              students,
              school,
              kurikulum: state.sekolah.kurikulum,
            }),
            ...state.rombel.filter((r) => r.jenis !== 'Reguler' && r.jenis !== 'Ekskul'),
          ]
        : state.rombel;
      const bundle = {
        meta: {
          application: 'e-Rapor SD Kurikulum Merdeka — Data Pokok Sekolah',
          referenceSource: DAPODIK_REFERENCE_META.portal,
          referenceVersion: DAPODIK_REFERENCE_META.version,
          semester: school ? `${school.academicYear} Semester ${school.semester}` : DAPODIK_REFERENCE_META.semester,
          exportedAt: new Date().toISOString(),
          notice:
            'Paket ini adalah ekspor kesiapan internal (JSON). Tidak ada pengiriman otomatis ke server resmi Kemendikdasmen.',
        },
        validationSummary: {
          invalid: validation.invalidCount,
          incomplete: validation.incompleteCount,
          warning: validation.warningCount,
          pendingVerification: validation.pendingVerificationCount,
          valid: validation.validCount,
        },
        schoolProfile: school || null,
        counts: {
          pesertaDidik: studentCount,
          gtk: state.ptk.length,
          rombel: unifiedRombels.length,
          kurikulum: state.kurikulum.length,
          pembelajaran: state.pembelajaran.length,
          jadwal: state.jadwal.length,
          tanah: state.tanah.length,
          bangunan: state.bangunan.length,
          ruang: state.ruang.length,
          sarana: state.sarana.length,
        },
        data: {
          sekolah: state.sekolah,
          tanah: state.tanah,
          bangunan: state.bangunan,
          ruang: state.ruang,
          sarana: state.sarana,
          ptk: state.ptk,
          studentsCountOnly: students.length,
          pdExtended: state.pdExtended,
          pdKeluar: state.pdKeluar,
          rombel: unifiedRombels,
          kurikulum: state.kurikulum,
          pembelajaran: state.pembelajaran,
          penugasan: state.penugasan,
          ekskulMaster: state.ekskulMaster,
          jadwal: state.jadwal,
          referensi: state.referensi,
        },
      };
      const safeNpsn = (school?.npsn || 'sekolah').replace(/[^a-zA-Z0-9]/g, '');
      downloadTextFile(
        `Paket_Kesiapan_Dapodik_${safeNpsn}.json`,
        JSON.stringify(bundle, null, 2),
        'application/json;charset=utf-8;',
      );
      setLastExportOk(true);
      onAddLog({
        jenis: 'Ekspor Paket Dapodik',
        status: 'Menunggu Proses Resmi',
        durasi: `${Math.max(1, Math.round((Date.now() - start) / 1000))} detik`,
        catatan: `Paket JSON berhasil diekspor (${studentCount} PD, ${state.ptk.length} GTK, ${unifiedRombels.length} Rombel). Lanjutkan input/verifikasi melalui aplikasi resmi Dapodik.`,
      });
    } catch {
      onAddLog({
        jenis: 'Ekspor Paket Dapodik',
        status: 'Gagal',
        durasi: 'instan',
        catatan: 'Gagal membuat file ekspor JSON.',
      });
    }
  };

  return (
    <div className="space-y-4">
      <DapodikPageHeader
        title="Kompatibilitas & Kesiapan Dapodik"
        description={`Acuan ${DAPODIK_REFERENCE_META.version} · ${DAPODIK_REFERENCE_META.semester} · Sinkronisasi Cloud e-Rapor & ekspor kesiapan resmi`}
        icon={RefreshCw}
        footer={
          <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100/90 border border-slate-200/80 rounded-xl">
            {[
              { id: 'readiness' as const, label: 'Kesiapan & Sync' },
              { id: 'mapping' as const, label: 'Pemetaan Field' },
              { id: 'logs' as const, label: `Riwayat (${state.syncLogs.length})` },
            ].map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`relative px-3.5 py-1.5 rounded-lg text-xs cursor-pointer transition-colors ${
                    active ? 'text-slate-900 font-semibold' : 'text-slate-600 font-medium hover:text-slate-900'
                  }`}
                >
                  {active && <SlidingTabIndicator layoutId="dapodik-sync-tab" />}
                  <span className="relative z-10">{t.label}</span>
                </button>
              );
            })}
          </div>
        }
      />

      {/* Honest disclaimer banner */}
      <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-950 flex items-start gap-2.5">
        <Info className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" />
        <div>
          <strong>Transparansi Integrasi:</strong> Aplikasi ini <strong>tidak</strong> melakukan
          sinkronisasi tulis-langsung ke server pusat Kemendikdasmen dan tidak menyimpan kata sandi
          operator Dapodik. Gunakan <strong>Sinkronkan Cloud e-Rapor</strong> untuk menyimpan data
          di Cloud Firestore sekolah Anda, serta <strong>Ekspor Paket Kesiapan (JSON)</strong> atau{' '}
          <strong>Import & Export (XLSX/CSV)</strong> untuk proses resmi di aplikasi Dapodik lokal.
        </div>
      </div>

      {tab === 'readiness' && (
        <div className="space-y-4">
          {/* Status pipeline */}
          <div className={`${DAPODIK_CARD_CLS} p-5 space-y-3`}>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Layers className="w-4 h-4 text-sky-700" /> Tahapan Kesiapan Data
              </h3>
              <DapodikStatusBadge tone="sky">Status Saat Ini: {currentStage}</DapodikStatusBadge>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
              {PIPELINE_STEPS.map((stage, idx) => {
                const done = idx < currentStageIdx;
                const active = idx === currentStageIdx;
                return (
                  <div
                    key={stage}
                    className={`p-2.5 rounded-xl border text-[11px] font-medium leading-tight ${
                      active
                        ? 'bg-sky-800 text-white border-sky-800 font-semibold'
                        : done
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-slate-50 text-slate-500 border-slate-200'
                    }`}
                  >
                    <div className="text-[10px] opacity-80 mb-0.5 tabular-nums">{idx + 1}.</div>
                    {stage}
                  </div>
                );
              })}
            </div>
          </div>

          <div className={`${DAPODIK_CARD_CLS} p-6 space-y-5`}>
            {validation.invalidCount > 0 ? (
              <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <XCircle className="w-6 h-6 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-bold text-rose-800">
                      {validation.invalidCount} temuan Invalid perlu diperbaiki
                    </h3>
                    <p className="text-xs text-rose-700 mt-0.5">
                      Ekspor paket kesiapan tetap dapat diunduh sebagai arsip kerja, namun perbaiki
                      seluruh temuan Invalid (NPSN, NIK, duplikasi, konflik jadwal) terlebih dahulu.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('Validasi')}
                  className={DAPODIK_BTN_SECONDARY}
                >
                  Buka Validasi Data
                </button>
              </div>
            ) : (
              <div
                className={`p-4 rounded-xl border flex items-start gap-3 ${
                  validation.incompleteCount > 0 || validation.warningCount > 0
                    ? 'bg-amber-50 border-amber-200'
                    : 'bg-emerald-50 border-emerald-200'
                }`}
              >
                {validation.incompleteCount > 0 || validation.warningCount > 0 ? (
                  <AlertTriangle className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
                )}
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Tidak ada temuan Invalid internal (0)
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {validation.incompleteCount} belum lengkap · {validation.warningCount} warning ·{' '}
                    {validation.pendingVerificationCount} menunggu verifikasi pihak lain.
                  </p>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleRunInternalCheck}
                className={DAPODIK_BTN_PRIMARY}
              >
                <ShieldAlert className="w-4 h-4" />
                Catat Pemeriksaan Kesiapan
              </button>

              <button
                type="button"
                onClick={handleExportReadinessPackage}
                className={DAPODIK_BTN_SECONDARY}
              >
                <Download className="w-4 h-4" />
                Ekspor Paket Kesiapan (JSON)
              </button>

              {onCloudSync && (
                <button
                  type="button"
                  onClick={() => {
                    void onCloudSync();
                    onAddLog({
                      jenis: 'Sinkron Cloud e-Rapor',
                      status: 'Berhasil',
                      durasi: 'instan',
                      catatan: 'Permintaan sinkronisasi Cloud Firestore e-Rapor dijalankan.',
                    });
                  }}
                  disabled={isSyncingCloud}
                  className={DAPODIK_BTN_SUBTLE}
                >
                  <Cloud className="w-4 h-4" />
                  {isSyncingCloud ? 'Menyinkronkan Cloud...' : 'Sinkronkan Cloud e-Rapor'}
                </button>
              )}

              <span className="text-xs text-slate-500 inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" /> Pemeriksaan terakhir: {state.lastSync}
              </span>
            </div>
          </div>
        </div>
      )}

      {tab === 'mapping' && (
        <div className={`${DAPODIK_CARD_CLS} overflow-hidden`}>
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold text-slate-900">
                Matriks Pemetaan Entitas & Field (Compatibility Layer)
              </h3>
              <p className="text-[11px] text-slate-500">
                Sumber: {DAPODIK_REFERENCE_META.portal} ({DAPODIK_REFERENCE_META.version})
              </p>
            </div>
            <select
              value={compatFilter}
              onChange={(e) => setCompatFilter(e.target.value as typeof compatFilter)}
              className={`${DAPODIK_SELECT_CLS} w-auto`}
            >
              <option value="ALL">Semua Status ({DAPODIK_COMPATIBILITY_MAPPINGS.length})</option>
              <option value="Mapped">Mapped</option>
              <option value="Partially mapped">Partially mapped</option>
              <option value="Not mapped">Not mapped</option>
              <option value="Not applicable">Not applicable</option>
              <option value="Needs verification">Needs verification</option>
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-100/70 text-slate-600 font-bold">
                <tr>
                  <th className="py-2.5 px-4">Entitas</th>
                  <th className="py-2.5 px-4">Field Aplikasi</th>
                  <th className="py-2.5 px-4">Acuan Dapodik</th>
                  <th className="py-2.5 px-4">Klasifikasi</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredMappings.map((m) => {
                  const clsMeta = FIELD_CLASSIFICATION_LABELS[m.klasifikasi];
                  return (
                    <tr key={m.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-bold text-slate-900 whitespace-nowrap">
                        {m.entitas}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[11px] text-slate-700">
                        {m.field_lokal}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[11px] text-sky-800">
                        {m.field_dapodik}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10.5px] font-medium border ${clsMeta.tone}`}
                        >
                          {clsMeta.label}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <DapodikStatusBadge tone={COMPAT_TONE[m.status]}>
                          {m.status}
                        </DapodikStatusBadge>
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 min-w-[220px]">{m.catatan}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'logs' && (
        <div className={`${DAPODIK_CARD_CLS} overflow-hidden`}>
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 text-xs font-bold text-slate-900">
            Riwayat Pemeriksaan Kesiapan, Ekspor & Cloud Sync e-Rapor
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-100/70 text-slate-600 font-bold">
                <tr>
                  <th className="py-2.5 px-4">Waktu</th>
                  <th className="py-2.5 px-4">Jenis</th>
                  <th className="py-2.5 px-4">Durasi</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {state.syncLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400">
                      Belum ada riwayat aktivitas.
                    </td>
                  </tr>
                ) : (
                  state.syncLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="py-2.5 px-4 font-mono text-[11px]">{log.waktu}</td>
                      <td className="py-2.5 px-4 font-semibold text-slate-900">{log.jenis}</td>
                      <td className="py-2.5 px-4">{log.durasi}</td>
                      <td className="py-2.5 px-4">
                        <DapodikStatusBadge
                          tone={
                            log.status === 'Berhasil'
                              ? 'emerald'
                              : log.status === 'Menunggu Proses Resmi'
                                ? 'amber'
                                : 'rose'
                          }
                        >
                          {log.status}
                        </DapodikStatusBadge>
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">{log.catatan}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
