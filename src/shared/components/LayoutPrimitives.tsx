import React from 'react';
import { AnimatedSection } from './MotionPrimitives';
import { CARD_CLS } from './PageHeader';

/**
 * Standard outer page container ensuring consistent vertical rhythm across all pages.
 */
export const PageContainer: React.FC<{
  children: React.ReactNode;
  className?: string;
  testId?: string;
  narrow?: boolean;
}> = ({ children, className = '', testId, narrow = false }) => (
  <div
    data-testid={testId}
    className={`space-y-6 ${narrow ? 'max-w-5xl mx-auto' : ''} ${className}`}
  >
    {children}
  </div>
);

/**
 * Standardized surface section card with consistent title, description, actions, padding, and border.
 */
export interface SectionCardProps {
  title?: string;
  description?: string;
  actions?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  noPadding?: boolean;
}

export const SectionCard: React.FC<SectionCardProps> = ({
  title,
  description,
  actions,
  footer,
  children,
  className = '',
  bodyClassName = '',
  noPadding = false,
}) => (
  <section className={`${CARD_CLS} overflow-hidden ${className}`}>
    {(title || description || actions) && (
      <div className="px-4 sm:px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          {title && (
            <h2 className="text-sm sm:text-[15px] font-semibold text-slate-900 leading-snug">
              {title}
            </h2>
          )}
          {description && (
            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{description}</p>
          )}
        </div>
        {actions && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>
        )}
      </div>
    )}
    <div className={noPadding ? bodyClassName : `p-4 sm:p-5 ${bodyClassName}`}>
      {children}
    </div>
    {footer && (
      <div className="px-4 sm:px-5 py-3.5 bg-slate-50/70 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
        {footer}
      </div>
    )}
  </section>
);

/**
 * Unified single-elevation hairline KPI/metric strip for dashboards and overview pages.
 */
export interface StatStripItem {
  id?: string;
  label: string;
  value: React.ReactNode;
  hint?: string;
  tone?: 'default' | 'sky' | 'emerald' | 'amber' | 'rose';
  active?: boolean;
  onClick?: () => void;
}

const VALUE_TONE_CLS: Record<NonNullable<StatStripItem['tone']>, string> = {
  default: 'text-slate-900',
  sky: 'text-sky-900',
  emerald: 'text-emerald-700',
  amber: 'text-amber-700',
  rose: 'text-rose-700',
};

export const StatStrip: React.FC<{
  items: StatStripItem[];
  columns?: 2 | 3 | 4;
  delay?: number;
}> = ({ items, columns = 4, delay = 0.04 }) => {
  const colsCls =
    columns === 2
      ? 'grid-cols-1 sm:grid-cols-2'
      : columns === 3
        ? 'grid-cols-1 sm:grid-cols-3'
        : 'grid-cols-2 lg:grid-cols-4';

  return (
    <AnimatedSection
      delay={delay}
      className={`grid ${colsCls} gap-px bg-slate-200/80 border border-slate-200/80 rounded-xl overflow-hidden`}
    >
      {items.map((item, idx) => {
        const toneCls = VALUE_TONE_CLS[item.tone || 'default'];
        const inner = (
          <>
            <div className="text-xs font-medium text-slate-500 leading-snug">
              {item.label}
            </div>
            <div
              className={`text-xl sm:text-2xl font-semibold tabular-nums mt-2 leading-none tracking-tight ${toneCls}`}
            >
              {item.value}
            </div>
            {item.hint && (
              <div className="text-[11px] text-slate-500 mt-1.5 leading-snug">
                {item.hint}
              </div>
            )}
          </>
        );

        if (item.onClick) {
          return (
            <button
              key={item.id || `${item.label}-${idx}`}
              type="button"
              onClick={item.onClick}
              className={`text-left p-4 sm:p-5 min-w-0 flex flex-col justify-between transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-700 ${
                item.active ? 'bg-sky-50/70' : 'bg-white hover:bg-slate-50/80'
              }`}
            >
              {inner}
            </button>
          );
        }

        return (
          <div
            key={item.id || `${item.label}-${idx}`}
            className="bg-white p-4 sm:p-5 min-w-0 flex flex-col justify-between"
          >
            {inner}
          </div>
        );
      })}
    </AnimatedSection>
  );
};

/**
 * Standardized horizontal toolbar surface for search, filters, and secondary actions.
 */
export const ToolbarBar: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => (
  <div
    className={`bg-white border border-slate-200/80 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${className}`}
  >
    {children}
  </div>
);
