import React, { useState } from 'react';
import { Check, Copy, Hash, Sparkles } from 'lucide-react';
import { notifySuccess } from '../../utils/notifications';
import { isProvisionalOfflineCode } from '../../utils/referenceCodes';

interface ReferenceCodeBadgeProps {
  code?: string | null;
  label?: string;
  size?: 'xs' | 'sm' | 'md';
  copyable?: boolean;
  showPrefixLabel?: boolean;
  className?: string;
}

/**
 * Minimalist, high-legibility reference code pill with one-click copy and tooltip.
 * Follows the institutional light slate/sky design language.
 */
export const ReferenceCodeBadge: React.FC<ReferenceCodeBadgeProps> = ({
  code,
  label = 'Kode Referensi',
  size = 'sm',
  copyable = true,
  showPrefixLabel = false,
  className = '',
}) => {
  const [copied, setCopied] = useState(false);

  if (!code || !code.trim()) return null;

  const trimmed = code.trim();
  const isProvisional = isProvisionalOfflineCode(trimmed);

  const sizeCls =
    size === 'xs'
      ? 'px-1.5 py-0.5 text-[10px] gap-1'
      : size === 'md'
        ? 'px-2.5 py-1 text-xs gap-1.5'
        : 'px-2 py-0.5 text-[11px] gap-1';

  const toneCls = isProvisional
    ? 'bg-amber-50/90 text-amber-800 border-amber-200/80'
    : 'bg-slate-50 text-slate-700 border-slate-200/90 hover:border-slate-300';

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!copyable) return;
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(trimmed).catch(() => {});
    }
    setCopied(true);
    notifySuccess(`${label} ${trimmed} disalin.`);
    window.setTimeout(() => setCopied(false), 1600);
  };

  if (!copyable) {
    return (
      <span
        title={isProvisional ? `${label} (Sementara Offline — akan disinkronkan)` : `${label}: ${trimmed}`}
        className={`inline-flex items-center rounded-md border font-mono font-semibold tracking-tight tabular-nums select-all ${sizeCls} ${toneCls} ${className}`}
      >
        <Hash className="w-3 h-3 text-slate-400 shrink-0" />
        {showPrefixLabel && (
          <span className="font-sans font-medium text-slate-500 mr-0.5">{label}:</span>
        )}
        <span>{trimmed}</span>
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={
        isProvisional
          ? `Salin ${label} (${trimmed} · sementara offline)`
          : `Salin ${label}: ${trimmed}`
      }
      className={`group inline-flex items-center rounded-md border font-mono font-semibold tracking-tight tabular-nums transition-colors cursor-pointer ${sizeCls} ${toneCls} ${className}`}
    >
      {showPrefixLabel && (
        <span className="font-sans font-medium text-slate-500 mr-0.5">{label}:</span>
      )}
      <span>{trimmed}</span>
      {copied ? (
        <Check className="w-3 h-3 text-emerald-600 shrink-0" />
      ) : (
        <Copy className="w-3 h-3 text-slate-400 group-hover:text-sky-600 transition-colors shrink-0" />
      )}
    </button>
  );
};

interface ReferenceCodeAutoFieldProps {
  label?: string;
  code?: string | null;
  reserved?: boolean;
  helperText?: string;
  className?: string;
}

/**
 * Read-only auto-code banner for Add forms so users see that reference codes are
 * generated automatically without manual input.
 */
export const ReferenceCodeAutoField: React.FC<ReferenceCodeAutoFieldProps> = ({
  label = 'Kode Referensi Otomatis',
  code,
  reserved = false,
  helperText = 'Dibuat otomatis & unik saat data disimpan. Kode bersifat tetap dan tidak berubah jika nama diedit.',
  className = '',
}) => {
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/90 bg-slate-50/75 px-3 py-2 ${className}`}
    >
      <div className="min-w-0">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
          <Sparkles className="w-3.5 h-3.5 text-sky-600 shrink-0" />
          <span>{label}</span>
          {reserved && (
            <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 border border-emerald-200/80">
              Direservasi
            </span>
          )}
        </div>
        <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">{helperText}</p>
      </div>
      {code ? (
        <ReferenceCodeBadge code={code} label={label} size="md" copyable />
      ) : (
        <span className="inline-flex items-center rounded-md border border-dashed border-slate-300 bg-white px-2.5 py-1 text-[11px] font-mono text-slate-500">
          Otomatis saat disimpan
        </span>
      )}
    </div>
  );
};
