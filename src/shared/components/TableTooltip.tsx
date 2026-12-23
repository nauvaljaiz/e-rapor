import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import type { GradebookTooltipContent } from '../../utils/gradebookTooltips';

interface ActiveTooltipState {
  id: string;
  anchorRect: DOMRect;
  content: GradebookTooltipContent;
}

interface TableTooltipContextValue {
  activeId: string | null;
  tooltipDomId: string;
  showTooltip: (
    id: string,
    element: HTMLElement,
    content: GradebookTooltipContent,
    immediate?: boolean,
  ) => void;
  hideTooltip: (id: string, immediate?: boolean) => void;
  toggleTouchTooltip: (
    id: string,
    element: HTMLElement,
    content: GradebookTooltipContent,
  ) => void;
}

const TableTooltipContext = createContext<TableTooltipContextValue | null>(null);

export const TableTooltipProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [active, setActive] = useState<ActiveTooltipState | null>(null);
  const [coords, setCoords] = useState<{
    left: number;
    top: number;
    placement: 'top' | 'bottom';
    arrowLeft: number;
  } | null>(null);

  const tooltipDomId = useId();
  const tooltipRef = useRef<HTMLDivElement>(null);
  const showTimerRef = useRef<number | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const activeRef = useRef<ActiveTooltipState | null>(null);

  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  const clearTimers = useCallback(() => {
    if (showTimerRef.current !== null) {
      window.clearTimeout(showTimerRef.current);
      showTimerRef.current = null;
    }
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const showTooltip = useCallback(
    (
      id: string,
      element: HTMLElement,
      content: GradebookTooltipContent,
      immediate = false,
    ) => {
      clearTimers();
      const apply = () => {
        const rect = element.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) return;
        setActive({ id, anchorRect: rect, content });
      };

      if (immediate || activeRef.current !== null) {
        apply();
      } else {
        showTimerRef.current = window.setTimeout(apply, 75);
      }
    },
    [clearTimers],
  );

  const hideTooltip = useCallback(
    (id: string, immediate = false) => {
      if (showTimerRef.current !== null) {
        window.clearTimeout(showTimerRef.current);
        showTimerRef.current = null;
      }
      if (immediate) {
        setActive((prev) => (prev?.id === id ? null : prev));
        return;
      }
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
      }
      hideTimerRef.current = window.setTimeout(() => {
        setActive((prev) => (prev?.id === id ? null : prev));
      }, 45);
    },
    [],
  );

  const toggleTouchTooltip = useCallback(
    (
      id: string,
      element: HTMLElement,
      content: GradebookTooltipContent,
    ) => {
      clearTimers();
      if (activeRef.current?.id === id) {
        setActive(null);
        return;
      }
      const rect = element.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return;
      setActive({ id, anchorRect: rect, content });
    },
    [clearTimers],
  );

  useEffect(() => {
    if (!active) {
      setCoords(null);
      return;
    }

    const dismiss = () => {
      clearTimers();
      setActive(null);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        dismiss();
      }
    };
    const handlePointerDownOutside = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('[data-gradebook-tooltip-trigger="true"]')) return;
      dismiss();
    };

    window.addEventListener('scroll', dismiss, true);
    window.addEventListener('resize', dismiss);
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDownOutside);

    return () => {
      window.removeEventListener('scroll', dismiss, true);
      window.removeEventListener('resize', dismiss);
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDownOutside);
    };
  }, [active, clearTimers]);

  useEffect(() => () => clearTimers(), [clearTimers]);

  useLayoutEffect(() => {
    if (!active || !tooltipRef.current) return;

    const tip = tooltipRef.current;
    const tipWidth = tip.offsetWidth;
    const tipHeight = tip.offsetHeight;
    const margin = 12;
    const gap = 8;

    const anchorCenterX = active.anchorRect.left + active.anchorRect.width / 2;
    const maxLeft = Math.max(margin, window.innerWidth - tipWidth - margin);
    const left = Math.min(Math.max(margin, anchorCenterX - tipWidth / 2), maxLeft);

    const preferTop = active.anchorRect.top - tipHeight - gap >= 10;
    const placement: 'top' | 'bottom' = preferTop ? 'top' : 'bottom';
    const top = preferTop
      ? active.anchorRect.top - tipHeight - gap
      : Math.min(
          window.innerHeight - tipHeight - margin,
          active.anchorRect.bottom + gap,
        );

    const arrowLeft = Math.min(
      Math.max(12, anchorCenterX - left),
      Math.max(12, tipWidth - 12),
    );

    setCoords({ left, top, placement, arrowLeft });
  }, [active]);

  const portalTarget = typeof document !== 'undefined' ? document.body : null;

  return (
    <TableTooltipContext.Provider
      value={{
        activeId: active?.id ?? null,
        tooltipDomId,
        showTooltip,
        hideTooltip,
        toggleTouchTooltip,
      }}
    >
      {children}
      {active &&
        portalTarget &&
        createPortal(
          <div
            ref={tooltipRef}
            id={tooltipDomId}
            role="tooltip"
            data-testid="gradebook-header-tooltip"
            style={{
              left: `${coords?.left ?? -9999}px`,
              top: `${coords?.top ?? -9999}px`,
              opacity: coords ? 1 : 0,
            }}
            className="fixed z-50 pointer-events-none max-w-[272px] rounded-lg bg-slate-900 text-slate-100 border border-slate-700/90 px-3 py-2 shadow-[0_12px_28px_-8px_rgba(15,23,42,0.45)] transition-opacity duration-100"
          >
            <div className="font-display text-xs font-semibold text-white leading-snug">
              {active.content.title}
            </div>
            <p className="mt-0.5 text-[11px] leading-relaxed text-slate-200">
              {active.content.description}
            </p>
            {active.content.meta && (
              <div className="mt-1.5 pt-1 border-t border-slate-800 text-[10.5px] font-medium text-sky-300 tabular-nums leading-snug">
                {active.content.meta}
              </div>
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
          portalTarget,
        )}
    </TableTooltipContext.Provider>
  );
};

interface TooltipThProps extends React.ThHTMLAttributes<HTMLTableCellElement> {
  tooltip: GradebookTooltipContent;
  showDottedHint?: boolean;
  darkSurface?: boolean;
  children: React.ReactNode;
}

export const TooltipTh: React.FC<TooltipThProps> = ({
  tooltip,
  showDottedHint = false,
  darkSurface = false,
  className = '',
  children,
  onMouseEnter,
  onMouseLeave,
  onFocus,
  onBlur,
  onClick,
  ...rest
}) => {
  const ctx = useContext(TableTooltipContext);
  const id = useId();
  const isActive = ctx?.activeId === id;

  return (
    <th
      {...rest}
      tabIndex={0}
      data-gradebook-tooltip-trigger="true"
      data-tooltip-active={isActive ? 'true' : undefined}
      aria-describedby={isActive ? ctx?.tooltipDomId : undefined}
      onMouseEnter={(e) => {
        ctx?.showTooltip(id, e.currentTarget, tooltip, false);
        onMouseEnter?.(e);
      }}
      onMouseLeave={(e) => {
        ctx?.hideTooltip(id, false);
        onMouseLeave?.(e);
      }}
      onFocus={(e) => {
        ctx?.showTooltip(id, e.currentTarget, tooltip, true);
        onFocus?.(e);
      }}
      onBlur={(e) => {
        ctx?.hideTooltip(id, true);
        onBlur?.(e);
      }}
      onClick={(e) => {
        if (window.matchMedia('(hover: none)').matches) {
          ctx?.toggleTouchTooltip(id, e.currentTarget, tooltip);
        }
        onClick?.(e);
      }}
      className={`cursor-help select-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset ${
        darkSurface
          ? 'focus-visible:ring-sky-400 hover:bg-slate-800 data-[tooltip-active=true]:bg-slate-800'
          : 'focus-visible:ring-sky-700 hover:bg-sky-100 data-[tooltip-active=true]:bg-sky-100'
      } ${className}`}
    >
      {showDottedHint ? (
        <span
          className={`underline decoration-dotted underline-offset-[3px] ${
            darkSurface ? 'decoration-slate-400' : 'decoration-slate-400/90'
          }`}
        >
          {children}
        </span>
      ) : (
        children
      )}
    </th>
  );
};
