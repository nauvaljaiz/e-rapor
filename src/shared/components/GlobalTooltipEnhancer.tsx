import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { GradebookTooltipContent } from '../../utils/gradebookTooltips';
import { TooltipBubble } from './TooltipBubble';

interface ActiveGlobalTooltip {
  element: Element;
  anchorRect: DOMRect;
  content: GradebookTooltipContent;
  compactSingleLine: boolean;
}

const TOOLTIP_TEMP_ATTR = 'data-ui-tooltip-temp';

function formatRawTooltip(raw: string): {
  content: GradebookTooltipContent;
  compactSingleLine: boolean;
} {
  const trimmed = raw.replace(/\s+\n/g, '\n').trim();

  // Explicit multi-line tooltip
  if (trimmed.includes('\n')) {
    const lines = trimmed
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length >= 3) {
      return {
        content: {
          title: lines[0],
          description: lines.slice(1, -1).join(' '),
          meta: lines[lines.length - 1],
        },
        compactSingleLine: false,
      };
    }
    if (lines.length === 2) {
      return {
        content: {
          title: lines[0],
          description: lines[1],
        },
        compactSingleLine: false,
      };
    }
  }

  // Structured dot-separated metadata tooltips (e.g. "Matematika (MTK) · Budi · R.101")
  if (trimmed.includes(' · ')) {
    const parts = trimmed
      .split(' · ')
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length >= 3) {
      return {
        content: {
          title: parts[0],
          description: parts.slice(1, -1).join(' · '),
          meta: parts[parts.length - 1],
        },
        compactSingleLine: false,
      };
    }
    if (parts.length === 2) {
      return {
        content: {
          title: parts[0],
          description: parts[1],
        },
        compactSingleLine: false,
      };
    }
  }

  // Structured colon prefix (e.g. "BENTROK GURU: Matematika — Budi")
  const colonIdx = trimmed.indexOf(': ');
  if (colonIdx > 2 && colonIdx <= 32 && trimmed.length > colonIdx + 4) {
    const prefix = trimmed.slice(0, colonIdx).trim();
    const rest = trimmed.slice(colonIdx + 2).trim();
    if (!prefix.startsWith('http') && rest.length > 0) {
      return {
        content: {
          title: prefix,
          description: rest,
        },
        compactSingleLine: false,
      };
    }
  }

  // Short concise single-phrase tooltip
  const isCompact = trimmed.length <= 54;
  return {
    content: {
      title: '',
      description: trimmed,
    },
    compactSingleLine: isCompact,
  };
}

function getDirectSvgTitle(el: Element): SVGTitleElement | null {
  for (const child of Array.from(el.children)) {
    if (child.tagName.toLowerCase() === 'title') {
      return child as SVGTitleElement;
    }
  }
  return null;
}

function findTooltipSource(start: EventTarget | null): {
  element: Element;
  rawText: string;
  svgTitle: SVGTitleElement | null;
} | null {
  if (!(start instanceof Element)) return null;

  let cur: Element | null = start;
  while (cur && cur !== document.body) {
    // Elements managed by TableTooltip (Input Nilai headers) already render the exact same tooltip bubble
    if (cur.getAttribute('data-gradebook-tooltip-trigger') === 'true') {
      return null;
    }
    // Suppress tooltip while custom select dropdown popover is open on this trigger
    if (cur.getAttribute('data-dropdown-open') === 'true') {
      return null;
    }
    if (cur.tagName === 'IFRAME') {
      return null;
    }

    const htmlTitle = cur.getAttribute('title');
    if (htmlTitle && htmlTitle.trim().length > 0) {
      return { element: cur, rawText: htmlTitle, svgTitle: null };
    }
    const tempHtmlTitle = cur.getAttribute(TOOLTIP_TEMP_ATTR);
    if (tempHtmlTitle && tempHtmlTitle.trim().length > 0) {
      return { element: cur, rawText: tempHtmlTitle, svgTitle: null };
    }

    if (cur instanceof SVGElement && cur.tagName.toLowerCase() !== 'svg') {
      const svgTitle = getDirectSvgTitle(cur);
      if (svgTitle) {
        const text =
          svgTitle.getAttribute(TOOLTIP_TEMP_ATTR) || svgTitle.textContent || '';
        if (text.trim().length > 0) {
          return { element: cur, rawText: text, svgTitle };
        }
      }
    }

    cur = cur.parentElement;
  }
  return null;
}

function suppressNativeTooltip(element: Element, svgTitle: SVGTitleElement | null): void {
  if (svgTitle) {
    if (!svgTitle.hasAttribute(TOOLTIP_TEMP_ATTR) && svgTitle.textContent) {
      svgTitle.setAttribute(TOOLTIP_TEMP_ATTR, svgTitle.textContent);
      svgTitle.textContent = '';
    }
    return;
  }
  const current = element.getAttribute('title');
  if (current && !element.hasAttribute(TOOLTIP_TEMP_ATTR)) {
    element.setAttribute(TOOLTIP_TEMP_ATTR, current);
    element.removeAttribute('title');
  }
}

function restoreNativeTooltip(element: Element, svgTitle: SVGTitleElement | null): void {
  if (svgTitle) {
    const saved = svgTitle.getAttribute(TOOLTIP_TEMP_ATTR);
    if (saved !== null) {
      if (!svgTitle.textContent) {
        svgTitle.textContent = saved;
      }
      svgTitle.removeAttribute(TOOLTIP_TEMP_ATTR);
    }
    return;
  }
  const saved = element.getAttribute(TOOLTIP_TEMP_ATTR);
  if (saved !== null) {
    // Only restore if React hasn't written a newer `title` while hovered
    if (!element.hasAttribute('title') && element.isConnected) {
      element.setAttribute('title', saved);
    }
    element.removeAttribute(TOOLTIP_TEMP_ATTR);
  }
}

/**
 * Global enhancer that renders every native HTML `title` tooltip and SVG `<title>`
 * chart tooltip across the entire web application using the exact same dark slate
 * tooltip UI/UX as the Gradebook ("Input Nilai") table (`TableTooltip.tsx`).
 */
export const GlobalTooltipEnhancer: React.FC = () => {
  const [active, setActive] = useState<ActiveGlobalTooltip | null>(null);
  const tooltipDomId = useId();
  const showTimerRef = useRef<number | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const activeRef = useRef<ActiveGlobalTooltip | null>(null);
  const suppressedRef = useRef<{ element: Element; svgTitle: SVGTitleElement | null } | null>(null);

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

  const restoreSuppressed = useCallback(() => {
    if (suppressedRef.current) {
      restoreNativeTooltip(suppressedRef.current.element, suppressedRef.current.svgTitle);
      suppressedRef.current = null;
    }
  }, []);

  const dismiss = useCallback(() => {
    clearTimers();
    restoreSuppressed();
    setActive(null);
  }, [clearTimers, restoreSuppressed]);

  useEffect(() => {
    const scheduleShow = (
      target: EventTarget | null,
      immediate: boolean,
    ) => {
      const found = findTooltipSource(target);
      if (!found) {
        if (suppressedRef.current || activeRef.current) {
          clearTimers();
          hideTimerRef.current = window.setTimeout(() => {
            restoreSuppressed();
            setActive(null);
          }, 45);
        }
        return;
      }

      // Already showing for this exact element
      if (activeRef.current?.element === found.element) {
        clearTimers();
        return;
      }

      // Swap native title suppression cleanly
      if (suppressedRef.current && suppressedRef.current.element !== found.element) {
        restoreSuppressed();
      }
      suppressNativeTooltip(found.element, found.svgTitle);
      suppressedRef.current = { element: found.element, svgTitle: found.svgTitle };

      clearTimers();
      const apply = () => {
        if (!found.element.isConnected) {
          restoreSuppressed();
          return;
        }
        const rect = found.element.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) return;
        const { content, compactSingleLine } = formatRawTooltip(found.rawText);
        setActive({
          element: found.element,
          anchorRect: rect,
          content,
          compactSingleLine,
        });
      };

      if (immediate || activeRef.current !== null) {
        apply();
      } else {
        showTimerRef.current = window.setTimeout(apply, 75);
      }
    };

    const handlePointerOver = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      scheduleShow(e.target, false);
    };

    const handlePointerOut = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const related = e.relatedTarget as Node | null;
      if (suppressedRef.current && related && suppressedRef.current.element.contains(related)) {
        return;
      }
      if (showTimerRef.current !== null) {
        window.clearTimeout(showTimerRef.current);
        showTimerRef.current = null;
      }
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
      }
      hideTimerRef.current = window.setTimeout(() => {
        restoreSuppressed();
        setActive(null);
      }, 45);
    };

    const handleFocusIn = (e: FocusEvent) => {
      // Only show tooltip on keyboard focus so mouse clicks don't leave sticky tooltips
      if (e.target instanceof HTMLElement && e.target.matches(':focus-visible')) {
        scheduleShow(e.target, true);
      }
    };

    const handleFocusOut = () => {
      dismiss();
    };

    const handlePointerDown = () => {
      dismiss();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismiss();
    };

    const handleScrollOrResize = () => {
      if (activeRef.current || suppressedRef.current) {
        dismiss();
      }
    };

    document.addEventListener('pointerover', handlePointerOver, true);
    document.addEventListener('pointerout', handlePointerOut, true);
    document.addEventListener('focusin', handleFocusIn, true);
    document.addEventListener('focusout', handleFocusOut, true);
    document.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);

    return () => {
      document.removeEventListener('pointerover', handlePointerOver, true);
      document.removeEventListener('pointerout', handlePointerOut, true);
      document.removeEventListener('focusin', handleFocusIn, true);
      document.removeEventListener('focusout', handleFocusOut, true);
      document.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
      clearTimers();
      restoreSuppressed();
    };
  }, [clearTimers, restoreSuppressed, dismiss]);

  if (!active) return null;

  return (
    <TooltipBubble
      id={tooltipDomId}
      anchorRect={active.anchorRect}
      content={active.content}
      compactSingleLine={active.compactSingleLine}
      testId="global-tooltip"
    />
  );
};
