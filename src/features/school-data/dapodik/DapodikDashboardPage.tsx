import React, { useMemo } from 'react';
import {
  ArrowRight,
  Building2,
  Database,
  FileSpreadsheet,
  ShieldCheck,
} from 'lucide-react';
import type { SchoolProfile, Student } from '../../../types/rapor';
import type { DapodikRouteId, DapodikState, DapodikValidationResult } from '../../../types/dapodik';
import { computeUnifiedRegulerRombels } from '../../../utils/dapodikSync';
import { computeStudentCompleteness } from '../../../utils/dapodikValidation';
import { AnimatedCard } from '../../../shared/components/MotionPrimitives';
import { DapodikBuildingDonutChart, DapodikRombelBarChart } from './DapodikCharts';
import {
  DAPODIK_BTN_PRIMARY,
  DAPODIK_BTN_SECONDARY,
  DAPODIK_BTN_SUBTLE,
  DapodikPageHeader,
  DapodikStatusBadge,
} from '../../../shared/components/PageHeader';

interface DapodikDashboardPageProps {
  state: DapodikState;
  school: SchoolProfile;
  students: Student[];
  validation: DapodikValidationResult;
  onNavigate: (route: DapodikRouteId) => void;
  onLoadSampleData: () => void;
}

export const DapodikDashboardPage: React.FC<DapodikDashboardPageProps> = ({
  state,
  school,
  students,
  validation,
  onNavigate,
  onLoadSampleData,
}) => {
  const ruangKelasCount = state.ruang.filter((r) => r.jenis === 'Ruang Teori/Kelas').length;
  const guruCount = state.ptk.filter((p) => p.aktif && p.kategori === 'Guru').length;
  const tendikCount = state.ptk.filter((p) => p.aktif && p.kategori === 'Tendik').length;
  const activeRegulerRombels = useMemo(
    () =>
      computeUnifiedRegulerRombels({
        rombel: state.rombel,
        students,
        school,
        kurikulum: state.sekolah.kurikulum,
      }).filter((r) => !r.status_rombel || r.status_rombel === 'Aktif'),
    [state.rombel, students, school, state.sekolah.kurikulum],
  );
  const regulerCount = activeRegulerRombels.length;

  const averageCompleteness = useMemo(() => {
    if (students.length === 0) return 0;
    const sum = students.reduce(
      (acc, st) => acc + computeStudentCompleteness(st, state.pdExtended[st.id]).percent,
      0,
    );
    return Math.round(sum / students.length);
  }, [students, state.pdExtended]);

  const lastJob = state.importExportJobs?.[0] || null;

  const rombelChartData = activeRegulerRombels.map((r) => ({
    label: r.nama,
    siswa: r.jumlah_anggota,
    kapasitas: r.kapasitas,
  }));

  const statusMap: Record<string, number> = {
    Baik: 0,
    'Rusak Ringan': 0,
    'Rusak Sedang': 0,
    'Rusak Berat': 0,
  };
  state.bangunan.forEach((b) => {
    statusMap[b.kondisi] = (statusMap[b.kondisi] || 0) + 1;
  });
  const donutData = [
    { label: 'Baik', value: statusMap.Baik, color: '#059669' },
    { label: 'Rusak Ringan', value: statusMap['Rusak Ringan'], color: '#0284c7' },
    { label: 'Rusak Sedang', value: statusMap['Rusak Sedang'], color: '#d97706' },
    { label: 'Rusak Berat', value: statusMap['Rusak Berat'], color: '#e11d48' },
  ].filter((d) => d.value > 0);

  const statItems: Array<{
    label: string;
    value: string | number;
    helper: string;
    route: DapodikRouteId;
    tone?: 'default' | 'rose' | 'amber' | 'emerald';
  }> = [
    {
      label: 'Peserta Didik',
      value: students.length,
      helper: `${state.pdKeluar.length} PD keluar tercatat`,
      route: 'PesertaDidik',
    },
    {
      label: 'GTK Aktif',
      value: guruCount + tendikCount,
      helper: `${guruCount} guru · ${tendikCount} tendik`,
      route: 'Guru',
    },
    {
      label: 'Rombongan Belajar',
      value: regulerCount,
      helper: `${state.rombel.length} rombel terdaftar`,
      route: 'RombonganBelajar',
    },
    {
      label: 'Ruangan',
      value: state.ruang.length,
      helper: `${ruangKelasCount} ruang kelas · ${state.sarana.length} sarana`,
      route: 'Ruang',
    },
    {
      label: 'Kelengkapan PD',
      value: `${averageCompleteness}%`,
      helper: 'Rata-rata profil peserta didik',
      route: 'PesertaDidik',
      tone: averageCompleteness >= 80 ? 'emerald' : 'amber',
    },
    {
      label: 'Invalid',
      value: validation.invalidCount,
      helper: 'Perlu perbaikan segera',
      route: 'Validasi',
      tone: validation.invalidCount > 0 ? 'rose' : 'emerald',
    },
    {
      label: 'Warning',
      value: validation.warningCount + validation.incompleteCount,
      helper: `${validation.warningCount} warning · ${validation.incompleteCount} belum lengkap`,
      route: 'Validasi',
      tone: validation.warningCount + validation.incompleteCount > 0 ? 'amber' : 'emerald',
    },
    {
      label: 'Bangunan & Tanah',
      value: state.bangunan.length,
      helper: `Pada ${state.tanah.length} bidang tanah`,
      route: 'TanahBangunan',
    },
  ];

  const issuesToFix = validation.items.filter((i) => i.level !== 'valid').slice(0, 6);

  const isDapodikEmpty =
    state.tanah.length === 0 &&
    state.bangunan.length === 0 &&
    state.ruang.length === 0 &&
    state.ptk.length === 0;

  return (
    <div className="space-y-6">
      <DapodikPageHeader
        icon={Building2}
        title={school.schoolName}
        description="Ringkasan kondisi data pokok satuan pendidikan, kelengkapan administrasi, dan temuan validasi internal."
        meta={
          <>
            <span>
              NPSN <strong className="font-mono font-medium text-slate-800">{school.npsn || '-'}</strong>
            </span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span>
              TA {school.academicYear} Semester {school.semester}
            </span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span>{state.sekolah.kurikulum}</span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span>Akreditasi {state.sekolah.akreditasi}</span>
          </>
        }
        actions={
          <>
            {isDapodikEmpty && (
              <button
                type="button"
                onClick={onLoadSampleData}
                className={DAPODIK_BTN_SUBTLE}
              >
                <Database className="w-3.5 h-3.5" aria-hidden="true" />
                Muat Contoh Data
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('Validasi')}
              className={DAPODIK_BTN_SECONDARY}
            >
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              Validasi ({validation.invalidCount})
            </button>
            <button
              type="button"
              onClick={() => onNavigate('Sinkronisasi')}
              className={DAPODIK_BTN_PRIMARY}
            >
              Kompatibilitas Dapodik
            </button>
          </>
        }
      />

      {/* Unified 4x2 Hairline KPI Matrix */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200/80 border border-slate-200/80 rounded-lg overflow-hidden">
        {statItems.map((item) => {
          const valCls =
            item.tone === 'rose'
              ? 'text-rose-700'
              : item.tone === 'amber'
                ? 'text-amber-700'
                : item.tone === 'emerald'
                  ? 'text-emerald-700'
                  : 'text-slate-900';
          return (
            <button
              key={item.label}
              type="button"
              onClick={() => onNavigate(item.route)}
              className="text-left bg-white hover:bg-slate-50/80 p-4 sm:p-5 transition-colors cursor-pointer flex flex-col justify-between gap-2 min-w-0"
            >
              <span className="text-xs font-medium text-slate-500 truncate">{item.label}</span>
              <span className={`text-2xl font-semibold tracking-tight tabular-nums leading-none ${valCls}`}>
                {item.value}
              </span>
              <span className="text-[11px] text-slate-400 truncate">{item.helper}</span>
            </button>
          );
        })}
      </div>

      {/* Symmetrical 1:1 Chart Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-stretch">
        <AnimatedCard
          delay={0.04}
          className="bg-white border border-slate-200/80 rounded-lg p-5 flex flex-col"
        >
          <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-900">
                Peserta Didik per Rombel
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Perbandingan siswa aktif terhadap kapasitas rombongan belajar
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('RombonganBelajar')}
              className="inline-flex items-center gap-1 text-xs font-medium text-sky-800 hover:text-sky-950 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Lihat Rombel <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
          <div className="flex-1 pt-4 flex flex-col justify-center">
            <DapodikRombelBarChart data={rombelChartData} />
          </div>
        </AnimatedCard>

        <AnimatedCard
          delay={0.05}
          className="bg-white border border-slate-200/80 rounded-lg p-5 flex flex-col"
        >
          <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-900">Kondisi Bangunan</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Sebaran kondisi {state.bangunan.length} bangunan pada {state.tanah.length} bidang tanah
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('TanahBangunan')}
              className="inline-flex items-center gap-1 text-xs font-medium text-sky-800 hover:text-sky-950 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Detail <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
          <div className="flex-1 pt-4 flex items-center justify-center">
            <DapodikBuildingDonutChart data={donutData} />
          </div>
        </AnimatedCard>
      </div>

      {/* Symmetrical 1:1 Operational Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <AnimatedCard
          delay={0.06}
          className="bg-white border border-slate-200/80 rounded-lg overflow-hidden flex flex-col"
        >
          <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-900">Prioritas Validasi</h3>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {validation.checkedAt
                  ? `Pemeriksaan terakhir: ${validation.checkedAt} · ${validation.validCount} valid`
                  : `${validation.validCount} valid · ${validation.invalidCount} invalid · ${validation.warningCount} warning`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('Validasi')}
              className="text-xs font-medium text-sky-800 hover:text-sky-950 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Semua Temuan
            </button>
          </div>

          {issuesToFix.length === 0 ? (
            <div className="flex-1 py-12 px-5 text-center flex items-center justify-center text-xs text-slate-500">
              Tidak ada temuan prioritas saat ini. Seluruh pemeriksaan internal sudah sesuai.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 flex-1">
              {issuesToFix.map((it) => {
                const tone =
                  it.level === 'invalid'
                    ? 'rose'
                    : it.level === 'warning' || it.level === 'incomplete'
                      ? 'amber'
                      : 'neutral';
                const label =
                  it.level === 'invalid'
                    ? 'Invalid'
                    : it.level === 'warning'
                      ? 'Warning'
                      : it.level === 'incomplete'
                        ? 'Belum lengkap'
                        : it.level === 'pending_verification'
                          ? 'Menunggu verifikasi'
                          : 'Perlu dicek';
                return (
                  <div
                    key={it.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <DapodikStatusBadge tone={tone}>{label}</DapodikStatusBadge>
                        <span className="text-[13px] font-medium text-slate-900 truncate">
                          {it.judul}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1 line-clamp-1">{it.pesan}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate(it.route)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-sky-800 hover:text-sky-950 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Perbaiki <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/50 text-[11px] text-slate-500 flex items-center justify-between gap-2">
            <span>Acuan skema: Dapodik v{state.appVersion}</span>
            <span className="tabular-nums">{validation.invalidCount} invalid</span>
          </div>
        </AnimatedCard>

        <AnimatedCard
          delay={0.07}
          className="bg-white border border-slate-200/80 rounded-lg overflow-hidden flex flex-col"
        >
          <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-900">Informasi &amp; Pengumuman</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Pembaruan kebijakan dan catatan administrasi sekolah
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('pesan')}
              className="text-xs font-medium text-sky-800 hover:text-sky-950 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Semua
            </button>
          </div>
          <div className="divide-y divide-slate-100 flex-1">
            {state.pesan.length === 0 ? (
              <div className="h-full py-12 px-5 text-center flex items-center justify-center text-xs text-slate-500">
                Belum ada pengumuman terbaru.
              </div>
            ) : (
              state.pesan.slice(0, 4).map((msg) => (
                <button
                  key={msg.id}
                  type="button"
                  onClick={() => onNavigate('pesan')}
                  className="w-full text-left px-5 py-3.5 hover:bg-slate-50/70 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span className="font-medium text-slate-500">{msg.kategori}</span>
                    <span className="tabular-nums">{msg.tanggal}</span>
                  </div>
                  <div className="text-[13px] font-medium text-slate-900 mt-1 leading-snug">
                    {msg.judul}
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">{msg.isi}</p>
                </button>
              ))
            )}
          </div>
          <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/50 flex items-center justify-between gap-3 text-[11px] text-slate-500">
            <span className="truncate tabular-nums">
              {lastJob
                ? `Terakhir: ${lastJob.jenis} ${lastJob.entitas} (${lastJob.format}) · ${lastJob.berhasil} berhasil`
                : 'Belum ada riwayat import/export data'}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('ImportData')}
              className="inline-flex items-center gap-1 font-medium text-sky-800 hover:text-sky-950 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
              Import/Export
            </button>
          </div>
        </AnimatedCard>
      </div>
    </div>
  );
};
