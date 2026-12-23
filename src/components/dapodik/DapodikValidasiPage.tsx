import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  RefreshCcw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type {
  DapodikRouteId,
  DapodikValidationCategory,
  DapodikValidationResult,
} from '../../types/dapodik';

const CATEGORIES: DapodikValidationCategory[] = [
  'Sekolah',
  'Sarpras',
  'Peserta Didik',
  'GTK',
  'Pengecekan sistem',
];

interface DapodikValidasiPageProps {
  pusat?: boolean;
  validation: DapodikValidationResult;
  onNavigate: (route: DapodikRouteId) => void;
  onNotifyRecheck: () => void;
}

export const DapodikValidasiPage: React.FC<DapodikValidasiPageProps> = ({
  pusat = false,
  validation,
  onNavigate,
  onNotifyRecheck,
}) => {
  const [activeCat, setActiveCat] = useState<DapodikValidationCategory>('Sekolah');
  const [checking, setChecking] = useState(false);

  const recheck = () => {
    setChecking(true);
    window.setTimeout(() => {
      setChecking(false);
      onNotifyRecheck();
    }, 450);
  };

  if (pusat) {
    return (
      <div className="space-y-4">
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center">
            <RefreshCcw className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Validasi Pusat</h2>
            <p className="text-xs text-slate-500">
              Pembandingan konsistensi data lokal dengan portal resmi Kemendikdasmen
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[
            {
              name: 'Portal Dapodik (dapo.kemendikdasmen.go.id)',
              url: 'https://dapo.kemendikdasmen.go.id',
              desc: 'Cek progres pengiriman data nasional dan rekapitulasi sekolah.',
            },
            {
              name: 'Manajemen Sekolah (sp.datadik.kemendikdasmen.go.id)',
              url: 'https://sp.datadik.kemendikdasmen.go.id',
              desc: 'Pengelolaan akun PTK, mutasi peserta didik, dan validasi rombel.',
            },
            {
              name: 'Individual GTK (ptk.datadik.kemendikdasmen.go.id)',
              url: 'https://ptk.datadik.kemendikdasmen.go.id',
              desc: 'Verifikasi profil, riwayat kepangkatan, dan sertifikasi GTK.',
            },
            {
              name: 'Manajemen Dinas (datadik.kemendikdasmen.go.id)',
              url: 'https://datadik.kemendikdasmen.go.id',
              desc: 'Validasi tingkat kerusakan bangunan dan penetapan aset tanah.',
            },
          ].map((portal) => (
            <div
              key={portal.url}
              className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 flex flex-col justify-between gap-3"
            >
              <div>
                <h3 className="text-sm font-bold text-slate-900">{portal.name}</h3>
                <p className="text-xs text-slate-500 mt-1">{portal.desc}</p>
              </div>
              <a
                href={portal.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-700 hover:underline w-fit"
              >
                Buka Tautan Resmi <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const current = validation.byCategory[activeCat] || {
    items: [],
    invalid: 0,
    warning: 0,
    valid: 0,
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Validasi Lokal</h2>
            <p className="text-xs text-slate-500">
              Pembaruan v2027: Pemeriksaan kualitas dan konsistensi data otomatis secara real-time
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={recheck}
          disabled={checking}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
        >
          <RefreshCcw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
          {checking ? 'Memeriksa...' : 'Refresh Validasi'}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-rose-200 p-4 flex items-center gap-4 shadow-xs">
          <div className="w-11 h-11 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center">
            <XCircle className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-extrabold text-rose-600 tabular-nums">
              {validation.invalidCount}
            </div>
            <div className="text-xs font-semibold text-slate-600">
              Data Invalid (Wajib diperbaiki)
            </div>
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-amber-200 p-4 flex items-center gap-4 shadow-xs">
          <div className="w-11 h-11 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-extrabold text-amber-600 tabular-nums">
              {validation.warningCount}
            </div>
            <div className="text-xs font-semibold text-slate-600">Data Warning (Peringatan)</div>
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-emerald-200 p-4 flex items-center gap-4 shadow-xs">
          <div className="w-11 h-11 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-extrabold text-emerald-600 tabular-nums">
              {validation.validCount}
            </div>
            <div className="text-xs font-semibold text-slate-600">Data Valid</div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="flex overflow-x-auto border-b border-slate-200 bg-slate-50 px-2 pt-2 gap-1">
          {CATEGORIES.map((cat) => {
            const meta = validation.byCategory[cat];
            const active = activeCat === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCat(cat)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-t-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                  active
                    ? 'bg-white text-slate-900 border border-b-0 border-slate-200 shadow-xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <span>{cat}</span>
                {meta.invalid > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500 text-white">
                    {meta.invalid}
                  </span>
                )}
                {meta.warning > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-400 text-slate-900">
                    {meta.warning}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="p-5 space-y-3">
          {current.items.length === 0 ? (
            <div className="py-10 text-center text-slate-400 text-xs">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
              Tidak ada temuan masalah pada kategori <strong>{activeCat}</strong>.
            </div>
          ) : (
            current.items.map((item) => (
              <div
                key={item.id}
                className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  item.level === 'invalid'
                    ? 'bg-rose-50/70 border-rose-200'
                    : item.level === 'warning'
                      ? 'bg-amber-50/70 border-amber-200'
                      : 'bg-emerald-50/60 border-emerald-200'
                }`}
              >
                <div className="flex items-start gap-3">
                  {item.level === 'invalid' ? (
                    <XCircle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
                  ) : item.level === 'warning' ? (
                    <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="text-xs font-bold text-slate-900">{item.judul}</div>
                    <p className="text-xs text-slate-600 mt-0.5">{item.pesan}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate(item.route)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-900 shrink-0 cursor-pointer"
                >
                  Periksa <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
