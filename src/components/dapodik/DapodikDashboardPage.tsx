import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  Database,
  GraduationCap,
  Newspaper,
  RefreshCw,
  Smile,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import type { SchoolProfile, Student } from '../../types/rapor';
import type { DapodikRouteId, DapodikState, DapodikValidationResult } from '../../types/dapodik';
import { getSchoolRombelsFromStudents } from '../../utils/grading';
import { DapodikBuildingDonutChart, DapodikRombelBarChart } from './DapodikCharts';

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
  const schoolRombels = getSchoolRombelsFromStudents(students);
  const ruangKelasCount = state.ruang.filter((r) => r.jenis === 'Ruang Teori/Kelas').length;
  const guruCount = state.ptk.filter((p) => p.aktif && p.kategori === 'Guru').length;
  const tendikCount = state.ptk.filter((p) => p.aktif && p.kategori === 'Tendik').length;
  const rombelRegulerDapodik = state.rombel.filter((r) => r.jenis === 'Reguler');
  const regulerCount = Math.max(schoolRombels.length, rombelRegulerDapodik.length);

  const rombelChartData =
    schoolRombels.length > 0
      ? schoolRombels.map((rombelId) => {
          const count = students.filter((s) => s.rombel === rombelId).length;
          const matching = state.rombel.find((r) => r.jenis === 'Reguler' && r.nama === rombelId);
          return {
            label: rombelId,
            siswa: count,
            kapasitas: matching?.kapasitas ?? 28,
          };
        })
      : rombelRegulerDapodik.map((r) => ({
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
    { label: 'Baik', value: statusMap.Baik, color: '#10b981' },
    { label: 'Rusak Ringan', value: statusMap['Rusak Ringan'], color: '#38bdf8' },
    { label: 'Rusak Sedang', value: statusMap['Rusak Sedang'], color: '#f59e0b' },
    { label: 'Rusak Berat', value: statusMap['Rusak Berat'], color: '#f43f5e' },
  ].filter((d) => d.value > 0);

  const kpiCards = [
    {
      title: 'Jumlah Ruang Kelas',
      value: ruangKelasCount,
      sub: `${state.ruang.length} total ruang`,
      icon: Building2,
      gradient: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
      shadow: '0 8px 22px rgba(102,126,234,0.24)',
      route: 'Ruang' as DapodikRouteId,
    },
    {
      title: 'Jumlah Guru',
      value: guruCount,
      sub: 'Guru aktif terdaftar',
      icon: GraduationCap,
      gradient: 'linear-gradient(135deg, #4facfe 0%, #00c2b8 100%)',
      shadow: '0 8px 22px rgba(79,172,254,0.24)',
      route: 'Guru' as DapodikRouteId,
    },
    {
      title: 'Jumlah Tendik',
      value: tendikCount,
      sub: 'Tenaga kependidikan',
      icon: UserCheck,
      gradient: 'linear-gradient(135deg, #f69a3f 0%, #e4572e 100%)',
      shadow: '0 8px 22px rgba(246,154,63,0.24)',
      route: 'Tendik' as DapodikRouteId,
    },
    {
      title: 'Jumlah Peserta Didik',
      value: students.length,
      sub: `${state.pdKeluar.length} PD keluar tercatat`,
      icon: Smile,
      gradient: 'linear-gradient(135deg, #38ef7d 0%, #11998e 100%)',
      shadow: '0 8px 22px rgba(17,153,142,0.24)',
      route: 'PesertaDidik' as DapodikRouteId,
    },
    {
      title: 'Jumlah Rombel',
      value: regulerCount,
      sub: `${state.rombel.length} rombel tambahan`,
      icon: Users,
      gradient: 'linear-gradient(135deg, #f77bd0 0%, #d94ea3 100%)',
      shadow: '0 8px 22px rgba(217,78,163,0.24)',
      route: 'RombonganBelajar' as DapodikRouteId,
    },
  ];

  const isDapodikEmpty =
    state.tanah.length === 0 &&
    state.bangunan.length === 0 &&
    state.ruang.length === 0 &&
    state.ptk.length === 0;

  return (
    <div className="space-y-5">
      {/* Welcome Banner */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <img
            src="/images/dapodik/logo_dapodik_circle.png"
            alt="Logo Dapodik"
            className="w-12 h-12 object-contain shrink-0 hidden sm:block"
          />
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              {school.schoolName}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              NPSN: <strong className="text-slate-700 font-mono">{school.npsn || '-'}</strong>
              {state.sekolah.kabupaten_kota || state.sekolah.provinsi
                ? ` · ${[state.sekolah.kabupaten_kota, state.sekolah.provinsi].filter(Boolean).join(', ')}`
                : ''}{' '}
              · Akreditasi <span className="font-bold text-emerald-700">{state.sekolah.akreditasi}</span>
            </p>
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                <BookOpen className="w-3 h-3" />
                {state.sekolah.kurikulum}
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700">
                <Calendar className="w-3 h-3" />
                TA {school.academicYear} · Semester {school.semester}
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <RefreshCw className="w-3 h-3" />
                Sinkron Terakhir: {state.lastSync}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isDapodikEmpty && (
            <button
              type="button"
              onClick={onLoadSampleData}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-sky-50 text-sky-800 border border-sky-200 hover:bg-sky-100 transition cursor-pointer"
            >
              <Database className="w-4 h-4" />
              Muat Contoh Data Dapodik
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('Validasi')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 transition cursor-pointer"
          >
            <AlertTriangle className="w-4 h-4" />
            Validasi ({validation.invalidCount} Invalid)
          </button>
          <button
            type="button"
            onClick={() => onNavigate('Sinkronisasi')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 transition cursor-pointer shadow-xs"
          >
            <RefreshCw className="w-4 h-4" />
            Sinkronisasi Data
          </button>
        </div>
      </div>

      {/* 5 Gradient KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {kpiCards.map((card) => {
          const IconComp = card.icon;
          return (
            <button
              key={card.title}
              type="button"
              onClick={() => onNavigate(card.route)}
              className="rounded-2xl p-4 sm:p-5 text-white text-left transition-all hover:-translate-y-0.5 hover:brightness-105 cursor-pointer relative overflow-hidden"
              style={{ background: card.gradient, boxShadow: card.shadow }}
            >
              <div className="absolute -right-4 -bottom-4 opacity-20 pointer-events-none">
                <IconComp className="w-24 h-24" />
              </div>
              <div className="relative z-10 flex items-center justify-between mb-3">
                <div className="p-2 rounded-xl bg-white/20 backdrop-blur-xs">
                  <IconComp className="w-5 h-5" />
                </div>
                <div className="text-3xl font-extrabold tracking-tight tabular-nums">
                  {card.value}
                </div>
              </div>
              <div className="relative z-10">
                <div className="text-xs font-bold tracking-wide">{card.title}</div>
                <div className="text-[11px] text-white/85 mt-0.5">{card.sub}</div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="xl:col-span-2 bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Rekapitulasi Peserta Didik per Rombongan Belajar
              </h3>
              <p className="text-xs text-slate-500">
                Data siswa aktif e-Rapor dibandingkan kapasitas rombel
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('RombonganBelajar')}
              className="text-xs font-semibold text-sky-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              Detail <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <DapodikRombelBarChart data={rombelChartData} />
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Kondisi Bangunan</h3>
              <p className="text-xs text-slate-500">Rekap tingkat kerusakan sarana bangunan</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('TanahBangunan')}
              className="text-xs font-semibold text-sky-700 hover:underline cursor-pointer"
            >
              Lihat
            </button>
          </div>
          <div className="flex-1 flex items-center justify-center">
            <DapodikBuildingDonutChart data={donutData} />
          </div>
          <div className="mt-3 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 text-center">
            Total <strong className="tabular-nums">{state.bangunan.length}</strong> gedung tercatat
            pada <strong className="tabular-nums">{state.tanah.length}</strong> bidang tanah.
          </div>
        </div>
      </div>

      {/* Bottom Grid: Validasi + Berita + Poster */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900">Status Validasi Lokal</h3>
            <button
              type="button"
              onClick={() => onNavigate('Validasi')}
              className="text-xs font-semibold text-sky-700 hover:underline cursor-pointer"
            >
              Buka Validasi
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2.5 mb-4">
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-center">
              <XCircle className="w-5 h-5 text-rose-500 mx-auto mb-1" />
              <div className="text-xl font-extrabold text-rose-600 tabular-nums">
                {validation.invalidCount}
              </div>
              <div className="text-[11px] font-semibold text-rose-700">Invalid</div>
            </div>
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-center">
              <AlertTriangle className="w-5 h-5 text-amber-500 mx-auto mb-1" />
              <div className="text-xl font-extrabold text-amber-600 tabular-nums">
                {validation.warningCount}
              </div>
              <div className="text-[11px] font-semibold text-amber-700">Warning</div>
            </div>
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-center">
              <CheckCircle2 className="w-5 h-5 text-emerald-500 mx-auto mb-1" />
              <div className="text-xl font-extrabold text-emerald-600 tabular-nums">
                {validation.validCount}
              </div>
              <div className="text-[11px] font-semibold text-emerald-700">Valid</div>
            </div>
          </div>
          <div className="space-y-2">
            {validation.items
              .filter((i) => i.level !== 'valid')
              .slice(0, 3)
              .map((it) => (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => onNavigate(it.route)}
                  className="w-full text-left p-2.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 cursor-pointer transition text-xs"
                >
                  <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        it.level === 'invalid' ? 'bg-rose-500' : 'bg-amber-500'
                      }`}
                    />
                    <span className="truncate">{it.judul}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">{it.pesan}</p>
                </button>
              ))}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Newspaper className="w-4 h-4 text-sky-700" />
              Berita & Informasi Terbaru
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('pesan')}
              className="text-xs font-semibold text-sky-700 hover:underline cursor-pointer"
            >
              Semua Pesan
            </button>
          </div>
          <div className="space-y-2.5">
            {state.pesan.slice(0, 3).map((msg) => (
              <button
                key={msg.id}
                type="button"
                onClick={() => onNavigate('pesan')}
                className="w-full text-left p-3 rounded-xl border border-slate-200/90 hover:border-sky-300 hover:bg-sky-50/30 transition cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                    {msg.kategori}
                  </span>
                  <span className="text-[10px] text-slate-400">{msg.tanggal}</span>
                </div>
                <div className="text-xs font-bold text-slate-900 leading-snug">{msg.judul}</div>
                <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">{msg.isi}</p>
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 flex flex-col gap-3">
          <h3 className="text-sm font-bold text-slate-900">
            Informasi Aplikasi v{state.appVersion}
          </h3>
          <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
            <img
              src="/images/dapodik/poster_2026.png"
              alt="Poster Dapodik"
              className="w-full h-44 object-cover object-top"
            />
          </div>
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
            <strong>Catatan Pembaruan v2027:</strong> Seluruh fitur penginputan data Program
            Indonesia Pintar (PIP) telah dinonaktifkan pada aplikasi lokal sesuai kebijakan terbaru.
          </div>
        </div>
      </div>
    </div>
  );
};
