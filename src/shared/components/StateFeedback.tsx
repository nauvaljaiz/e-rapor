import React from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Compass,
  Inbox,
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import { BTN_PRIMARY, BTN_SECONDARY } from './PageHeader';

export const LoadingState: React.FC<{
  title?: string;
  description?: string;
}> = ({
  title = 'Memuat halaman...',
  description = 'Menyiapkan data modul sekolah.',
}) => (
  <div className="bg-white border border-slate-200/80 rounded-xl p-10 flex flex-col items-center justify-center text-center min-h-[260px]">
    <div className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-200/80 text-sky-800 flex items-center justify-center mb-3">
      <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
    </div>
    <p className="text-sm font-semibold text-slate-900">{title}</p>
    <p className="text-xs text-slate-500 mt-1">{description}</p>
  </div>
);

export const EmptyState: React.FC<{
  title: string;
  description?: string;
  action?: React.ReactNode;
}> = ({ title, description, action }) => (
  <div className="bg-white border border-slate-200/80 rounded-xl p-8 flex flex-col items-center justify-center text-center">
    <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mb-3">
      <Inbox className="w-5 h-5" aria-hidden="true" />
    </div>
    <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
    {description && (
      <p className="text-xs text-slate-500 mt-1 max-w-md leading-relaxed">{description}</p>
    )}
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const ErrorState: React.FC<{
  title?: string;
  description: string;
  onRetry?: () => void;
}> = ({ title = 'Terjadi Kendala', description, onRetry }) => (
  <div className="bg-white border border-rose-200/80 rounded-xl p-8 flex flex-col items-center justify-center text-center">
    <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center mb-3">
      <AlertTriangle className="w-5 h-5" aria-hidden="true" />
    </div>
    <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
    <p className="text-xs text-slate-600 mt-1 max-w-md leading-relaxed">{description}</p>
    {onRetry && (
      <button type="button" onClick={onRetry} className={`${BTN_SECONDARY} mt-4`}>
        Coba Lagi
      </button>
    )}
  </div>
);

export const AccessDeniedState: React.FC<{
  pathname: string;
  roleLabel: string;
  onBackDashboard: () => void;
}> = ({ pathname, roleLabel, onBackDashboard }) => (
  <div className="bg-white border border-slate-200/80 rounded-xl p-8 sm:p-10 flex flex-col items-center justify-center text-center max-w-xl mx-auto my-6">
    <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mb-4">
      <ShieldAlert className="w-6 h-6" aria-hidden="true" />
    </div>
    <h2 className="text-base sm:text-lg font-bold text-slate-900">
      Akses Halaman Terbatas
    </h2>
    <p className="text-xs sm:text-[13px] text-slate-600 mt-2 leading-relaxed">
      Akun Anda saat ini masuk sebagai <strong>{roleLabel}</strong> dan tidak memiliki hak akses
      untuk membuka halaman <code className="font-mono text-slate-800 bg-slate-100 px-1.5 py-0.5 rounded">{pathname}</code>.
      Otorisasi data tetap diberlakukan di sisi server.
    </p>
    <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
      <button type="button" onClick={onBackDashboard} className={BTN_PRIMARY}>
        <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Kembali ke Dashboard</span>
      </button>
    </div>
  </div>
);

export const NotFoundState: React.FC<{
  pathname: string;
  onBackDashboard: () => void;
  onGoBack?: () => void;
}> = ({ pathname, onBackDashboard, onGoBack }) => (
  <div className="bg-white border border-slate-200/80 rounded-xl p-8 sm:p-10 flex flex-col items-center justify-center text-center max-w-xl mx-auto my-6">
    <div className="w-12 h-12 rounded-xl bg-sky-50 border border-sky-200/80 text-sky-800 flex items-center justify-center mb-4">
      <Compass className="w-6 h-6" aria-hidden="true" />
    </div>
    <p className="text-xs font-semibold uppercase tracking-wider text-sky-800">404</p>
    <h2 className="text-base sm:text-lg font-bold text-slate-900 mt-1">
      Halaman Tidak Ditemukan
    </h2>
    <p className="text-xs sm:text-[13px] text-slate-600 mt-2 leading-relaxed">
      Alamat <code className="font-mono text-slate-800 bg-slate-100 px-1.5 py-0.5 rounded">{pathname}</code> tidak
      terdaftar di aplikasi e-Rapor SD. Gunakan menu navigasi di samping atau kembali ke Dashboard.
    </p>
    <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
      {onGoBack && (
        <button type="button" onClick={onGoBack} className={BTN_SECONDARY}>
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Halaman Sebelumnya</span>
        </button>
      )}
      <button type="button" onClick={onBackDashboard} className={BTN_PRIMARY}>
        <span>Buka Dashboard</span>
      </button>
    </div>
  </div>
);
