import React, { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { GradebookTooltipContent } from '../../utils/gradebookTooltips';

export interface TooltipBubbleProps {
  id?: string;
  anchorRect: DOMRect;
  content: GradebookTooltipContent;
  testId?: string;
  compactSingleLine?: boolean;
}

/**
 * Shared institutional dark tooltip bubble used by both Gradebook table headers
 * (`TableTooltip.tsx`) and the global tooltip enhancer (`GlobalTooltipEnhancer.tsx`).
 */
export const TooltipBubble: React.FC<TooltipBubbleProps> = ({
  id,
  anchorRect,
  content,
  testId,
  compactSingleLine = false,
}) => {
  const tooltipRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{
    left: number;
    top: number;
    placement: 'top' | 'bottom';
    arrowLeft: number;
  } | null>(null);

  useLayoutEffect(() => {
    const tip = tooltipRef.current;
    if (!tip) return;

    const tipWidth = tip.offsetWidth;
    const tipHeight = tip.offsetHeight;
    const margin = 12;
    const gap = 8;

    const anchorCenterX = anchorRect.left + anchorRect.width / 2;
    const maxLeft = Math.max(margin, window.innerWidth - tipWidth - margin);
    const left = Math.min(Math.max(margin, anchorCenterX - tipWidth / 2), maxLeft);

    const preferTop = anchorRect.top - tipHeight - gap >= 10;
    const placement: 'top' | 'bottom' = preferTop ? 'top' : 'bottom';
    const top = preferTop
      ? anchorRect.top - tipHeight - gap
      : Math.min(window.innerHeight - tipHeight - margin, anchorRect.bottom + gap);

    const arrowLeft = Math.min(
      Math.max(12, anchorCenterX - left),
      Math.max(12, tipWidth - 12),
    );

    setCoords({ left, top, placement, arrowLeft });
  }, [anchorRect, content.title, content.description, content.meta]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={tooltipRef}
      id={id}
      role="tooltip"
      data-testid={testId}
      style={{
        left: `${coords?.left ?? -9999}px`,
        top: `${coords?.top ?? -9999}px`,
        opacity: coords ? 1 : 0,
      }}
      className={`fixed z-[95] pointer-events-none max-w-[272px] rounded-lg bg-slate-900 text-slate-100 border border-slate-700/90 shadow-[0_12px_28px_-8px_rgba(15,23,42,0.45)] transition-opacity duration-100 print:hidden ${
        compactSingleLine ? 'px-2.5 py-1.5' : 'px-3 py-2'
      }`}
    >
      {compactSingleLine ? (
        <div className="text-[11px] font-medium text-slate-100 leading-snug">
          {content.description}
        </div>
      ) : (
        <>
          {content.title && (
            <div className="font-display text-xs font-semibold text-white leading-snug">
              {content.title}
            </div>
          )}
          <p
            className={`${content.title ? 'mt-0.5' : ''} text-[11px] leading-relaxed text-slate-200`}
          >
            {content.description}
          </p>
          {content.meta && (
            <div className="mt-1.5 pt-1 border-t border-slate-800 text-[10.5px] font-medium text-sky-300 tabular-nums leading-snug">
              {content.meta}
            </div>
          )}
        </>
      )}
      {coords && (
        <span
          aria-hidden="true"
          style={{ left: `${coords.arrowLeft}px` }}
          className={`absolute w-2.5 h-2.5 -translate-x-1/2 rotate-45 bg-slate-900 ${
            coords.placement === 'top'
              ? '-bottom-[5px] border-r border-b border-slate-700/90'
              : '-top-[5px] border-l border-t border-slate-700/90'
          }`}
        />
      )}
    </div>,
    document.body,
  );
};
