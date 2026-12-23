import React from 'react';
import { AnimatedSection } from './MotionPrimitives';

export const BTN_PRIMARY =
  'min-h-[38px] sm:min-h-[36px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700/40 focus-visible:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer';

export const BTN_SECONDARY =
  'min-h-[38px] sm:min-h-[36px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700/25 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer';

export const BTN_SUBTLE =
  'min-h-[38px] sm:min-h-[36px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-sky-900 bg-sky-50/80 border border-sky-200/80 rounded-lg hover:bg-sky-100/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700/25 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer';

export const BTN_TERTIARY =
  'min-h-[36px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 rounded-lg hover:text-slate-900 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700/25 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer';

export const BTN_DANGER =
  'min-h-[38px] sm:min-h-[36px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-rose-700 bg-rose-50/80 border border-rose-200/80 rounded-lg hover:bg-rose-100/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/25 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer';

export const BTN_ICON =
  'min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700/25 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shrink-0 cursor-pointer';

export const CARD_CLS = 'bg-white border border-slate-200/80 rounded-xl';

export type BadgeTone = 'neutral' | 'sky' | 'emerald' | 'amber' | 'rose';

const BADGE_TONES: Record<BadgeTone, string> = {
  neutral: 'bg-slate-100 text-slate-700',
  sky: 'bg-sky-50 text-sky-900',
  emerald: 'bg-emerald-50 text-emerald-700',
  amber: 'bg-amber-50 text-amber-800',
  rose: 'bg-rose-50 text-rose-700',
};

export const StatusBadge: React.FC<{
  tone?: BadgeTone;
  children: React.ReactNode;
}> = ({ tone = 'neutral', children }) => (
  <span
    className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded-md whitespace-nowrap ${BADGE_TONES[tone]}`}
  >
    {children}
  </span>
);

export interface PageHeaderProps {
  title: string;
  description?: string;
  meta?: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  actions?: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  description,
  meta,
  actions,
  footer,
  className = '',
}) => (
  <AnimatedSection
    delay={0.02}
    className={`pb-5 border-b border-slate-200/80 space-y-4 ${className}`}
  >
    <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
      <div className="min-w-0 max-w-3xl">
        <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-slate-900 leading-snug">
          {title}
        </h1>
        {description && (
          <p className="text-xs sm:text-[13px] text-slate-500 mt-1 leading-relaxed">
            {description}
          </p>
        )}
        {meta && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 mt-2">
            {meta}
          </div>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>
      )}
    </div>
    {footer && <div className="pt-3.5 border-t border-slate-100">{footer}</div>}
  </AnimatedSection>
);

// Backward-compatible aliases for Data Pokok sub-pages
export const DAPODIK_BTN_PRIMARY = BTN_PRIMARY;
export const DAPODIK_BTN_SECONDARY = BTN_SECONDARY;
export const DAPODIK_BTN_SUBTLE = BTN_SUBTLE;
export const DAPODIK_BTN_DANGER = BTN_DANGER;
export const DAPODIK_CARD_CLS = CARD_CLS;
export type DapodikBadgeTone = BadgeTone;
export const DapodikStatusBadge = StatusBadge;
export const DapodikPageHeader = PageHeader;
