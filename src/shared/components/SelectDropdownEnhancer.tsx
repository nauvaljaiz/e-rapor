import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Search } from 'lucide-react';
import { EASE_SMOOTH } from './MotionPrimitives';

interface ParsedSelectOption {
  kind: 'option';
  index: number;
  value: string;
  label: string;
  disabled: boolean;
  selected: boolean;
}

interface ParsedSelectGroup {
  kind: 'group';
  label: string;
}

type ParsedSelectItem = ParsedSelectOption | ParsedSelectGroup;

interface OpenSelectState {
  element: HTMLSelectElement;
  title: string;
  items: ParsedSelectItem[];
  rect: DOMRect;
  selectedIndex: number;
}

function cleanLabelText(raw: string): string {
  return raw
    .replace(/\*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractSelectTitle(select: HTMLSelectElement): string {
  const explicit = select.getAttribute('data-dropdown-title');
  if (explicit) return cleanLabelText(explicit);

  const aria = select.getAttribute('aria-label');
  if (aria) return cleanLabelText(aria);

  if (select.id) {
    const linked = document.querySelector(`label[for="${CSS.escape(select.id)}"]`);
    if (linked?.textContent) return cleanLabelText(linked.textContent);
  }

  const parentLabel = select.closest('label');
  if (parentLabel) {
    // Grab the first text/span label inside <label> without dumping option texts
    const clone = parentLabel.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('select, option, optgroup, svg, .sr-only').forEach((n) => n.remove());
    const txt = cleanLabelText(clone.textContent || '');
    if (txt) return txt.slice(0, 48);
  }

  const titleAttr = select.getAttribute('title');
  if (titleAttr) return cleanLabelText(titleAttr).slice(0, 48);

  return 'Pilih Opsi';
}

function parseSelectOptions(select: HTMLSelectElement): {
  items: ParsedSelectItem[];
  selectedIndex: number;
} {
  const items: ParsedSelectItem[] = [];
  let selectedIndex = -1;
  let optionIndex = 0;

  const pushOption = (opt: HTMLOptionElement, parentDisabled = false) => {
    const isSelected = opt.selected && selectedIndex === -1;
    if (isSelected) selectedIndex = optionIndex;
    items.push({
      kind: 'option',
      index: optionIndex,
      value: opt.value,
      label: opt.textContent?.trim() || opt.label || opt.value,
      disabled: opt.disabled || parentDisabled,
      selected: isSelected,
    });
    optionIndex += 1;
  };

  for (const child of Array.from(select.children)) {
    if (child.tagName === 'OPTGROUP') {
      const grp = child as HTMLOptGroupElement;
      if (grp.label) {
        items.push({ kind: 'group', label: grp.label });
      }
      for (const optChild of Array.from(grp.children)) {
        if (optChild.tagName === 'OPTION') {
          pushOption(optChild as HTMLOptionElement, grp.disabled);
        }
      }
    } else if (child.tagName === 'OPTION') {
      pushOption(child as HTMLOptionElement);
    }
  }

  // Fallback to selectedIndex if browser didn't mark opt.selected properly
  if (selectedIndex === -1 && select.selectedIndex >= 0) {
    selectedIndex = select.selectedIndex;
    for (const item of items) {
      if (item.kind === 'option' && item.index === selectedIndex) {
        item.selected = true;
        break;
      }
    }
  }

  return { items, selectedIndex };
}

function isEnhanceableSelect(target: EventTarget | null): target is HTMLSelectElement {
  if (!(target instanceof HTMLSelectElement)) return false;
  if (target.disabled) return false;
  if (target.multiple) return false;
  if (target.size > 1) return false;
  if (target.getAttribute('data-native-select') === 'true') return false;
  return true;
}

function applyNativeSelectValue(select: HTMLSelectElement, nextValue: string): void {
  const prevValue = select.value;
  if (prevValue === nextValue) return;
  const nativeSetter = Object.getOwnPropertyDescriptor(
    window.HTMLSelectElement.prototype,
    'value',
  )?.set;
  if (nativeSetter) {
    nativeSetter.call(select, nextValue);
  } else {
    select.value = nextValue;
  }
  select.dispatchEvent(new Event('input', { bubbles: true }));
  select.dispatchEvent(new Event('change', { bubbles: true }));
}

interface ComputedPopoverStyle {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
  openUpward: boolean;
}

function computePopoverPosition(rect: DOMRect, optionCount: number, hasSearch: boolean): ComputedPopoverStyle {
  const margin = 8;
  const gap = 6;
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  const estimatedHeader = 28 + (hasSearch ? 42 : 0) + 12;
  const estimatedHeight = Math.min(340, estimatedHeader + Math.max(1, optionCount) * 32);

  const spaceBelow = vh - rect.bottom - margin - gap;
  const spaceAbove = rect.top - margin - gap;
  const openUpward = spaceBelow < Math.min(estimatedHeight, 180) && spaceAbove > spaceBelow;
  const maxHeight = Math.max(140, Math.min(340, openUpward ? spaceAbove : spaceBelow));

  const desiredWidth = Math.max(rect.width, 196);
  const width = Math.min(desiredWidth, Math.min(380, vw - margin * 2));

  let left = rect.left;
  if (left + width > vw - margin) {
    left = rect.right - width;
  }
  left = Math.max(margin, Math.min(left, vw - width - margin));

  if (openUpward) {
    return {
      bottom: vh - rect.top + gap,
      left,
      width,
      maxHeight,
      openUpward: true,
    };
  }

  return {
    top: rect.bottom + gap,
    left,
    width,
    maxHeight,
    openUpward: false,
  };
}

/**
 * Global dropdown enhancer that gives every `<select>` in the application the
 * exact minimalist UI/UX popover design of the "Kegiatan" dropdown in
 * Matriks Jadwal -> Matriks Interaktif (rounded-xl white surface, uppercase
 * micro-header, hover tint, sky-50 selected state with Check icon, keyboard
 * navigation, smart viewport flipping, and inline search for long lists).
 */
export const SelectDropdownEnhancer: React.FC = () => {
  const [state, setState] = useState<OpenSelectState | null>(null);
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const menuRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const activeOptionRef = useRef<HTMLButtonElement | null>(null);
  const prevSelectRef = useRef<HTMLSelectElement | null>(null);

  const optionCount = useMemo(
    () => (state ? state.items.filter((i) => i.kind === 'option').length : 0),
    [state],
  );
  const showSearch = optionCount >= 10;

  const closeMenu = useCallback((restoreFocus = false) => {
    setState((prev) => {
      if (prev?.element) {
        prev.element.removeAttribute('data-dropdown-open');
        if (restoreFocus && prev.element.isConnected) {
          prev.element.focus({ preventScroll: true });
        }
      }
      return null;
    });
    setSearchQuery('');
    setActiveIndex(-1);
  }, []);

  const openForSelect = useCallback((select: HTMLSelectElement) => {
    if (prevSelectRef.current && prevSelectRef.current !== select) {
      prevSelectRef.current.removeAttribute('data-dropdown-open');
    }
    const { items, selectedIndex } = parseSelectOptions(select);
    const title = extractSelectTitle(select);
    const rect = select.getBoundingClientRect();
    select.setAttribute('data-dropdown-open', 'true');
    prevSelectRef.current = select;

    setSearchQuery('');
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
    setState({ element: select, title, items, rect, selectedIndex });
  }, []);

  // Keep DOM attribute clean if state changes
  useEffect(() => {
    if (!state && prevSelectRef.current) {
      prevSelectRef.current.removeAttribute('data-dropdown-open');
      prevSelectRef.current = null;
    }
  }, [state]);

  // Global event delegation to intercept native <select> popups seamlessly
  useEffect(() => {
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target;
      // Ignore clicks inside our own popover
      if (menuRef.current && target instanceof Node && menuRef.current.contains(target)) {
        return;
      }

      if (isEnhanceableSelect(target)) {
        // Only intercept primary left click
        if (e.button !== 0) return;
        e.preventDefault();
        if (prevSelectRef.current === target) {
          closeMenu(true);
        } else {
          target.focus({ preventScroll: true });
          openForSelect(target);
        }
        return;
      }

      if (prevSelectRef.current) {
        closeMenu(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target;
      // When popover is NOT open and user presses Space/Enter/ArrowDown/ArrowUp on a <select>
      if (!prevSelectRef.current && isEnhanceableSelect(target)) {
        if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          openForSelect(target);
        }
      }
    };

    document.addEventListener('mousedown', handleMouseDown, true);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown, true);
      document.removeEventListener('keydown', handleKeyDown, true);
      if (prevSelectRef.current) {
        prevSelectRef.current.removeAttribute('data-dropdown-open');
      }
    };
  }, [openForSelect, closeMenu]);

  // Reposition on window resize/scroll or close if target select disappears
  useEffect(() => {
    if (!state) return;

    const handleRelayout = (e: Event) => {
      if (e.type === 'scroll' && menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
        return;
      }
      if (!state.element.isConnected) {
        closeMenu(false);
        return;
      }
      const nextRect = state.element.getBoundingClientRect();
      // Close if scrolled fully offscreen
      if (nextRect.bottom < 0 || nextRect.top > window.innerHeight) {
        closeMenu(false);
        return;
      }
      setState((prev) => (prev ? { ...prev, rect: nextRect } : null));
    };

    window.addEventListener('resize', handleRelayout, { passive: true });
    window.addEventListener('scroll', handleRelayout, true);
    return () => {
      window.removeEventListener('resize', handleRelayout);
      window.removeEventListener('scroll', handleRelayout, true);
    };
  }, [state, closeMenu]);

  // Focus search input automatically when shown
  useEffect(() => {
    if (state && showSearch) {
      const id = window.requestAnimationFrame(() => {
        searchInputRef.current?.focus({ preventScroll: true });
      });
      return () => window.cancelAnimationFrame(id);
    }
  }, [state, showSearch]);

  // Scroll active/selected option into view cleanly
  useEffect(() => {
    if (state && activeOptionRef.current) {
      activeOptionRef.current.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex, state]);

  const filteredItems = useMemo<ParsedSelectItem[]>(() => {
    if (!state) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return state.items;

    const result: ParsedSelectItem[] = [];
    let pendingGroup: ParsedSelectGroup | null = null;
    for (const item of state.items) {
      if (item.kind === 'group') {
        pendingGroup = item;
      } else if (item.label.toLowerCase().includes(q) || item.value.toLowerCase().includes(q)) {
        if (pendingGroup) {
          result.push(pendingGroup);
          pendingGroup = null;
        }
        result.push(item);
      }
    }
    return result;
  }, [state, searchQuery]);

  const enabledOptions = useMemo(
    () =>
      filteredItems.filter(
        (item): item is ParsedSelectOption => item.kind === 'option' && !item.disabled,
      ),
    [filteredItems],
  );

  // Keyboard navigation while popover is open
  useEffect(() => {
    if (!state) return;

    const handleOpenKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeMenu(true);
        return;
      }

      if (e.key === 'Tab') {
        closeMenu(false);
        return;
      }

      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        if (enabledOptions.length === 0) return;
        const pos = enabledOptions.findIndex((o) => o.index === activeIndex);
        const nextPos =
          e.key === 'ArrowDown'
            ? (pos + 1) % enabledOptions.length
            : (pos - 1 + enabledOptions.length) % enabledOptions.length;
        setActiveIndex(enabledOptions[nextPos].index);
        return;
      }

      if (e.key === 'Home' || e.key === 'End') {
        if (searchInputRef.current === document.activeElement) return;
        e.preventDefault();
        if (enabledOptions.length === 0) return;
        setActiveIndex(
          e.key === 'Home'
            ? enabledOptions[0].index
            : enabledOptions[enabledOptions.length - 1].index,
        );
        return;
      }

      if (e.key === 'Enter' || (e.key === ' ' && searchInputRef.current !== document.activeElement)) {
        e.preventDefault();
        e.stopPropagation();
        const chosen = enabledOptions.find((o) => o.index === activeIndex) || enabledOptions[0];
        if (chosen) {
          applyNativeSelectValue(state.element, chosen.value);
          closeMenu(true);
        }
      }
    };

    window.addEventListener('keydown', handleOpenKeyDown, true);
    return () => window.removeEventListener('keydown', handleOpenKeyDown, true);
  }, [state, enabledOptions, activeIndex, closeMenu]);

  if (typeof document === 'undefined') return null;

  const posStyle = state ? computePopoverPosition(state.rect, optionCount, showSearch) : null;

  return createPortal(
    <AnimatePresence>
      {state && posStyle && (
        <motion.div
          key="global-select-dropdown"
          ref={menuRef}
          role="listbox"
          aria-label={state.title}
          initial={{
            opacity: 0,
            y: posStyle.openUpward ? 4 : -4,
            scale: 0.98,
          }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{
            opacity: 0,
            y: posStyle.openUpward ? 3 : -3,
            scale: 0.98,
          }}
          transition={{ duration: 0.14, ease: EASE_SMOOTH }}
          style={{
            position: 'fixed',
            top: posStyle.top,
            bottom: posStyle.bottom,
            left: posStyle.left,
            width: posStyle.width,
            maxHeight: posStyle.maxHeight,
          }}
          className="z-[90] flex flex-col bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 overflow-hidden print:hidden"
        >
          {/* Uppercase Micro-Header matching Kegiatan dropdown */}
          <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 truncate shrink-0">
            {state.title}
          </div>

          {/* Search box for long option lists (>= 10 options) */}
          {showSearch && (
            <div className="px-2 pb-1.5 pt-0.5 shrink-0">
              <div className="relative">
                <Search
                  className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setActiveIndex(-1);
                  }}
                  placeholder="Cari opsi..."
                  className="w-full h-7 pl-7 pr-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-sky-600 focus:ring-2 focus:ring-sky-600/15"
                />
              </div>
            </div>
          )}

          {/* Option List */}
          <div className="overflow-y-auto flex-1 overscroll-contain">
            {filteredItems.filter((i) => i.kind === 'option').length === 0 ? (
              <div className="px-3 py-3 text-xs text-slate-400 text-center">
                Tidak ada opsi yang cocok.
              </div>
            ) : (
              filteredItems.map((item, idx) => {
                if (item.kind === 'group') {
                  return (
                    <div
                      key={`grp_${idx}_${item.label}`}
                      className="px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 border-t border-slate-100 first:border-t-0 mt-1 first:mt-0"
                    >
                      {item.label}
                    </div>
                  );
                }

                const isHighlighted = item.index === activeIndex;

                return (
                  <button
                    key={`opt_${item.index}_${item.value}`}
                    ref={isHighlighted ? activeOptionRef : undefined}
                    type="button"
                    role="option"
                    aria-selected={item.selected}
                    disabled={item.disabled}
                    onMouseEnter={() => {
                      if (!item.disabled) setActiveIndex(item.index);
                    }}
                    onClick={() => {
                      if (item.disabled) return;
                      applyNativeSelectValue(state.element, item.value);
                      closeMenu(true);
                    }}
                    className={`w-full text-left px-3 py-1.5 text-xs flex items-center justify-between gap-2 transition-colors ${
                      item.disabled
                        ? 'text-slate-400 cursor-not-allowed opacity-60'
                        : item.selected
                          ? 'bg-sky-50 text-sky-900 font-semibold cursor-pointer'
                          : isHighlighted
                            ? 'bg-slate-50 text-slate-900 cursor-pointer'
                            : 'text-slate-700 hover:bg-slate-50 cursor-pointer'
                    }`}
                  >
                    <span className="truncate">{item.label}</span>
                    {item.selected && (
                      <Check className="w-3.5 h-3.5 text-sky-700 shrink-0" aria-hidden="true" />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
};
