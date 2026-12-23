import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  CheckCircle2,
  Clock,
  ExternalLink,
  HelpCircle,
  Info,
  RefreshCcw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type {
  DapodikRouteId,
  DapodikValidationCategory,
  DapodikValidationLevel,
  DapodikValidationResult,
} from '../../../types/dapodik';
import { DAPODIK_REFERENCE_META } from '../../../data/dapodikReferences';
import {
  DAPODIK_BTN_PRIMARY,
  DAPODIK_BTN_SECONDARY,
  DAPODIK_CARD_CLS,
  DapodikPageHeader,
  DapodikStatusBadge,
  type DapodikBadgeTone,
} from '../../../shared/components/PageHeader';

const CATEGORIES: DapodikValidationCategory[] = [
  'Sekolah',
  'Sarpras',
  'Peserta Didik',
  'GTK',
  'Rombel',
  'Kurikulum',
  'Pembelajaran',
  'Jadwal',
  'Pengecekan sistem',
];

const LEVEL_META: Record<
  DapodikValidationLevel,
  { label: string; cardCls: string; tone: DapodikBadgeTone; icon: React.ComponentType<{ className?: string }> }
> = {
  invalid: {
    label: 'Invalid',
    cardCls: 'bg-rose-50/60 border-rose-200',
    tone: 'rose',
    icon: XCircle,
  },
  warning: {
    label: 'Warning',
    cardCls: 'bg-amber-50/60 border-amber-200',
    tone: 'amber',
    icon: AlertTriangle,
  },
  incomplete: {
    label: 'Belum lengkap',
    cardCls: 'bg-amber-50/40 border-amber-200/80',
    tone: 'amber',
    icon: Clock,
  },
  pending_verification: {
    label: 'Menunggu verifikasi',
    cardCls: 'bg-sky-50/40 border-sky-200',
    tone: 'sky',
    icon: HelpCircle,
  },
  not_applicable: {
    label: 'Tidak berlaku',
    cardCls: 'bg-slate-50 border-slate-200',
    tone: 'neutral',
    icon: Ban,
  },
  unchecked: {
    label: 'Belum diperiksa',
    cardCls: 'bg-slate-50/70 border-slate-200',
    tone: 'neutral',
    icon: Info,
  },
  valid: {
    label: 'Valid',
    cardCls: 'bg-emerald-50/60 border-emerald-200',
    tone: 'emerald',
    icon: CheckCircle2,
  },
};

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
  const [activeCat, setActiveCat] = useState<DapodikValidationCategory | 'SEMUA'>('SEMUA');
  const [levelFilter, setLevelFilter] = useState<'ALL' | DapodikValidationLevel>('ALL');

  if (pusat) {
    return (
      <div className="space-y-4">
        <DapodikPageHeader
          title="Rujukan Portal Resmi Pusat"
          description="Tautan resmi Kemendikdasmen untuk verifikasi akhir yang tidak dapat dilakukan secara lokal"
          icon={RefreshCcw}
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[
            {
              name: 'Portal Dapodik (dapo.kemendikdasmen.go.id)',
              url: 'https://dapo.kemendikdasmen.go.id',
              desc: 'Panduan resmi, patch aplikasi Dapodik terbaru, dan rekapitulasi nasional.',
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
              className={`${DAPODIK_CARD_CLS} p-5 flex flex-col justify-between gap-3`}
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

  const baseItems =
    activeCat === 'SEMUA' ? validation.items : validation.byCategory[activeCat]?.items || [];
  const filteredItems =
    levelFilter === 'ALL' ? baseItems : baseItems.filter((i) => i.level === levelFilter);

  return (
    <div className="space-y-4">
      <DapodikPageHeader
        title="Validasi Data Internal"
        description={`Versi aturan ${validation.rulesVersion} · Diperiksa: ${validation.checkedAt}`}
        icon={ShieldCheck}
        actions={
          <button type="button" onClick={onNotifyRecheck} className={DAPODIK_BTN_PRIMARY}>
            <RefreshCcw className="w-4 h-4" />
            Periksa Ulang
          </button>
        }
      />

      {/* Explicit Internal != Official Dapodik Notice */}
      <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-start gap-2.5">
        <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <span>
          <strong>Pemberitahuan:</strong> {DAPODIK_REFERENCE_META.disclaimer}
        </span>
      </div>

      {/* 7-status summary strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
        {(
          [
            { key: 'invalid', label: 'Invalid', count: validation.invalidCount, tone: 'border-rose-200 text-rose-800 bg-rose-50/70' },
            { key: 'warning', label: 'Warning', count: validation.warningCount, tone: 'border-amber-200 text-amber-800 bg-amber-50/70' },
            { key: 'incomplete', label: 'Belum Lengkap', count: validation.incompleteCount, tone: 'border-amber-200/80 text-amber-800 bg-amber-50/40' },
            { key: 'pending_verification', label: 'Verifikasi Eksternal', count: validation.pendingVerificationCount, tone: 'border-sky-200 text-sky-900 bg-sky-50/60' },
            { key: 'unchecked', label: 'Belum Diperiksa', count: validation.uncheckedCount, tone: 'border-slate-200 text-slate-700 bg-slate-50' },
            { key: 'not_applicable', label: 'Tidak Berlaku', count: validation.notApplicableCount, tone: 'border-slate-200 text-slate-600 bg-white' },
            { key: 'valid', label: 'Valid', count: validation.validCount, tone: 'border-emerald-200 text-emerald-800 bg-emerald-50/70' },
          ] as Array<{ key: DapodikValidationLevel; label: string; count: number; tone: string }>
        ).map((s) => (
          <button
            key={s.key}
            type="button"
            onClick={() => setLevelFilter(levelFilter === s.key ? 'ALL' : s.key)}
            className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${s.tone} ${
              levelFilter === s.key ? 'ring-2 ring-sky-700 ring-offset-1' : 'hover:border-slate-300'
            }`}
          >
            <div className="text-xl font-bold tabular-nums">{s.count}</div>
            <div className="text-[11px] font-medium leading-tight mt-0.5">{s.label}</div>
          </button>
        ))}
      </div>

      <div className={`${DAPODIK_CARD_CLS} overflow-hidden`}>
        <div className="flex overflow-x-auto border-b border-slate-200 bg-slate-50/80 px-2 pt-2 gap-1">
          <button
            type="button"
            onClick={() => setActiveCat('SEMUA')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-t-lg text-xs whitespace-nowrap cursor-pointer transition-colors ${
              activeCat === 'SEMUA'
                ? 'bg-white text-slate-900 font-semibold border border-b-0 border-slate-200'
                : 'text-slate-600 font-medium hover:text-slate-900'
            }`}
          >
            Semua ({validation.items.length})
          </button>
          {CATEGORIES.map((cat) => {
            const meta = validation.byCategory[cat];
            if (!meta) return null;
            const active = activeCat === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCat(cat)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-t-lg text-xs whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-white text-slate-900 font-semibold border border-b-0 border-slate-200'
                    : 'text-slate-600 font-medium hover:text-slate-900'
                }`}
              >
                <span>{cat}</span>
                {meta.invalid > 0 && (
                  <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-rose-100 text-rose-800 border border-rose-200 tabular-nums">
                    {meta.invalid}
                  </span>
                )}
                {meta.warning + meta.incomplete > 0 && meta.invalid === 0 && (
                  <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-amber-100 text-amber-800 border border-amber-200 tabular-nums">
                    {meta.warning + meta.incomplete}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="p-5 space-y-3">
          {filteredItems.length === 0 ? (
            <div className="py-10 text-center text-slate-400 text-xs">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
              Tidak ada temuan untuk filter yang dipilih.
            </div>
          ) : (
            filteredItems.map((item) => {
              const meta = LEVEL_META[item.level] || LEVEL_META.unchecked;
              const IconComp = meta.icon;
              return (
                <div
                  key={item.id}
                  className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${meta.cardCls}`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <IconComp className="w-5 h-5 shrink-0 mt-0.5 opacity-80" />
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {item.kode && (
                          <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/80 border border-slate-300 text-slate-700">
                            {item.kode}
                          </span>
                        )}
                        <DapodikStatusBadge tone={meta.tone}>{meta.label}</DapodikStatusBadge>
                        {item.entitas && (
                          <span className="text-[11px] font-medium text-slate-500">
                            · {item.entitas}
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-bold text-slate-900">{item.judul}</div>
                      <p className="text-xs text-slate-700">{item.pesan}</p>
                      {item.rekomendasi && (
                        <p className="text-[11px] text-slate-600">
                          <strong>Rekomendasi:</strong> {item.rekomendasi}
                        </p>
                      )}
                      <div className="text-[10.5px] text-slate-500">
                        Status penyelesaian: <strong>{item.statusPenyelesaian || 'Terbuka'}</strong> · Versi aturan: {item.versiAturan || validation.rulesVersion}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate(item.route)}
                    className={DAPODIK_BTN_SECONDARY}
                  >
                    Buka <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
