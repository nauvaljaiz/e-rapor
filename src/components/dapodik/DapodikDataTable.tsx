import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Download,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { exportDapodikCsv } from '../../utils/dapodikEngine';
import {
  DAPODIK_BTN_PRIMARY,
  DAPODIK_BTN_SECONDARY,
} from './DapodikPageHeader';

export interface DapodikTableColumn<T> {
  key: string;
  label: string;
  align?: 'left' | 'center' | 'right';
  sortable?: boolean;
  defaultHidden?: boolean;
  className?: string;
  render?: (row: T) => React.ReactNode;
  exportValue?: (row: T) => string | number | null | undefined;
}

interface DapodikDataTableProps<T extends { id: string }> {
  columns: DapodikTableColumn<T>[];
  rows: T[];
  searchPlaceholder?: string;
  onAdd?: () => void;
  addLabel?: string;
  addDisabled?: boolean;
  exportFilename?: string;
  extraToolbar?: React.ReactNode;
  emptyText?: string;
  pageSize?: number;
  selectable?: boolean;
  onBulkDelete?: (selectedIds: string[]) => void;
  showColumnToggle?: boolean;
}

export function DapodikDataTable<T extends { id: string }>({
  columns,
  rows,
  searchPlaceholder = 'Cari data...',
  onAdd,
  addLabel = 'Tambah',
  addDisabled = false,
  exportFilename,
  extraToolbar,
  emptyText = 'Belum ada data untuk ditampilkan.',
  pageSize = 10,
  selectable = false,
  onBulkDelete,
  showColumnToggle = true,
}: DapodikDataTableProps<T>) {
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [hiddenCols, setHiddenCols] = useState<Set<string>>(
    () => new Set(columns.filter((c) => c.defaultHidden).map((c) => c.key)),
  );
  const [colMenuOpen, setColMenuOpen] = useState(false);
  const colMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!colMenuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (colMenuRef.current && !colMenuRef.current.contains(event.target as Node)) {
        setColMenuOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setColMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [colMenuOpen]);

  const visibleColumns = useMemo(
    () => columns.filter((c) => c.key === '_actions' || !hiddenCols.has(c.key)),
    [columns, hiddenCols],
  );

  const toggleableColumns = useMemo(
    () => columns.filter((c) => c.key !== '_actions'),
    [columns],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = !q
      ? rows
      : rows.filter((r) =>
          Object.values(r as unknown as Record<string, unknown>).some((v) =>
            String(v ?? '').toLowerCase().includes(q),
          ),
        );
    if (sortKey) {
      list = [...list].sort((a, b) => {
        const av = (a as unknown as Record<string, unknown>)[sortKey] ?? '';
        const bv = (b as unknown as Record<string, unknown>)[sortKey] ?? '';
        const cmp =
          typeof av === 'number' && typeof bv === 'number'
            ? av - bv
            : String(av).localeCompare(String(bv), 'id', { numeric: true });
        return sortDir === 'asc' ? cmp : -cmp;
      });
    }
    return list;
  }, [rows, query, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const enableSelection = selectable || Boolean(onBulkDelete);
  const allPagedSelected =
    enableSelection && paged.length > 0 && paged.every((r) => selectedIds.has(r.id));

  const toggleSelectAllPaged = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allPagedSelected) {
        paged.forEach((r) => next.delete(r.id));
      } else {
        paged.forEach((r) => next.add(r.id));
      }
      return next;
    });
  };

  const toggleRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleColumn = (key: string) => {
    setHiddenCols((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleSort = (key: string) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const handleExport = (onlySelected = false) => {
    if (!exportFilename) return;
    const targetRows = onlySelected
      ? filtered.filter((r) => selectedIds.has(r.id))
      : filtered;
    const exportCols = visibleColumns.filter((c) => c.key !== '_actions');
    const headers = exportCols.map((c) => c.label);
    const dataRows = targetRows.map((row) =>
      exportCols.map((c) =>
        typeof c.exportValue === 'function'
          ? c.exportValue(row)
          : String((row as unknown as Record<string, unknown>)[c.key] ?? ''),
      ),
    );
    exportDapodikCsv(exportFilename, headers, dataRows);
  };

  const activeSelectedCount = filtered.filter((r) => selectedIds.has(r.id)).length;

  return (
    <div className="bg-white border border-slate-200/80 rounded-lg overflow-hidden">
      {/* Toolbar */}
      <div className="px-4 py-3 border-b border-slate-200/80 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {onAdd && (
            <button
              type="button"
              onClick={onAdd}
              disabled={addDisabled}
              className={DAPODIK_BTN_PRIMARY}
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              {addLabel}
            </button>
          )}
          {extraToolbar}
          {exportFilename && (
            <button
              type="button"
              onClick={() => handleExport(false)}
              className={DAPODIK_BTN_SECONDARY}
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Ekspor CSV
            </button>
          )}
          {showColumnToggle && toggleableColumns.length > 3 && (
            <div className="relative" ref={colMenuRef}>
              <button
                type="button"
                onClick={() => setColMenuOpen((v) => !v)}
                aria-expanded={colMenuOpen}
                className={DAPODIK_BTN_SECONDARY}
              >
                <Columns3 className="w-3.5 h-3.5" aria-hidden="true" />
                Kolom
              </button>
              {colMenuOpen && (
                <div className="absolute left-0 mt-1.5 z-30 w-52 bg-white border border-slate-200 rounded-xl shadow-lg p-2 space-y-1">
                  <div className="px-2 py-1 text-[11px] font-semibold text-slate-500">
                    Tampilkan Kolom
                  </div>
                  {toggleableColumns.map((col) => {
                    const checked = !hiddenCols.has(col.key);
                    return (
                      <label
                        key={col.key}
                        className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-50 text-xs text-slate-700 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleColumn(col.key)}
                          className="rounded border-slate-300 text-sky-800 focus:ring-sky-700"
                        />
                        <span className="truncate">{col.label}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="relative w-full sm:w-64 shrink-0">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="w-full h-9 pl-9 pr-3 text-xs sm:text-[13px] bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 hover:border-slate-300 focus:outline-none focus:border-sky-700 focus:ring-2 focus:ring-sky-700/15"
          />
        </div>
      </div>

      {/* Bulk Selection Bar */}
      {enableSelection && activeSelectedCount > 0 && (
        <div className="px-4 py-2.5 bg-sky-50 border-b border-sky-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-medium text-sky-900 tabular-nums">
            {activeSelectedCount} data dipilih
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {exportFilename && (
              <button
                type="button"
                onClick={() => handleExport(true)}
                className="px-2.5 py-1 text-xs font-medium text-sky-900 bg-white border border-sky-200 rounded-lg hover:bg-sky-100 cursor-pointer"
              >
                Ekspor Terpilih
              </button>
            )}
            {onBulkDelete && (
              <button
                type="button"
                onClick={() => {
                  onBulkDelete(Array.from(selectedIds));
                  setSelectedIds(new Set());
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                Hapus Terpilih
              </button>
            )}
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Batalkan
            </button>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50/70 border-b border-slate-200/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              {enableSelection && (
                <th className="py-3 px-3.5 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={allPagedSelected}
                    onChange={toggleSelectAllPaged}
                    aria-label="Pilih semua baris pada halaman ini"
                    className="rounded border-slate-300 text-sky-800 focus:ring-sky-700"
                  />
                </th>
              )}
              <th className="py-3 px-3.5 w-12 text-center">No</th>
              {visibleColumns.map((col) => {
                const canSort = col.sortable !== false && col.key !== '_actions';
                return (
                  <th
                    key={col.key || col.label}
                    onClick={() => canSort && toggleSort(col.key)}
                    className={`py-3 px-3.5 whitespace-nowrap ${
                      canSort ? 'cursor-pointer hover:text-slate-900 select-none' : ''
                    } ${
                      col.align === 'right'
                        ? 'text-right'
                        : col.align === 'center'
                          ? 'text-center'
                          : ''
                    }`}
                  >
                    <span className="inline-flex items-center gap-1">
                      {col.label}
                      {canSort && (
                        <ArrowUpDown
                          className={`w-3 h-3 shrink-0 ${
                            sortKey === col.key ? 'text-sky-700' : 'text-slate-400'
                          }`}
                          aria-hidden="true"
                        />
                      )}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs sm:text-[13px] text-slate-700">
            {paged.length === 0 ? (
              <tr>
                <td
                  colSpan={visibleColumns.length + (enableSelection ? 2 : 1)}
                  className="py-12 px-4 text-center"
                >
                  <p className="text-sm font-medium text-slate-600">{emptyText}</p>
                  {query.trim() && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      className="mt-2 text-xs font-medium text-sky-800 hover:underline cursor-pointer"
                    >
                      Hapus kata kunci pencarian
                    </button>
                  )}
                </td>
              </tr>
            ) : (
              paged.map((row, idx) => {
                const isSelected = selectedIds.has(row.id);
                return (
                  <tr
                    key={row.id || idx}
                    className={
                      isSelected
                        ? 'bg-sky-50/70'
                        : 'hover:bg-slate-50/80 transition-colors'
                    }
                  >
                    {enableSelection && (
                      <td className="py-2.5 px-3.5 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleRow(row.id)}
                          aria-label={`Pilih baris ${(safePage - 1) * pageSize + idx + 1}`}
                          className="rounded border-slate-300 text-sky-800 focus:ring-sky-700"
                        />
                      </td>
                    )}
                    <td className="py-2.5 px-3.5 text-center text-slate-400 tabular-nums">
                      {(safePage - 1) * pageSize + idx + 1}
                    </td>
                    {visibleColumns.map((col) => (
                      <td
                        key={col.key || col.label}
                        className={`py-2.5 px-3.5 ${
                          col.align === 'right'
                            ? 'text-right'
                            : col.align === 'center'
                              ? 'text-center'
                              : ''
                        } ${col.className || ''}`}
                      >
                        {col.render
                          ? col.render(row)
                          : String((row as unknown as Record<string, unknown>)[col.key] ?? '-')}
                      </td>
                    ))}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <div className="px-4 py-3 border-t border-slate-200/80 bg-white flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span className="tabular-nums">
          Menampilkan{' '}
          <strong className="text-slate-900 font-medium">
            {filtered.length === 0 ? 0 : (safePage - 1) * pageSize + 1}
          </strong>
          –
          <strong className="text-slate-900 font-medium">
            {Math.min(safePage * pageSize, filtered.length)}
          </strong>{' '}
          dari <strong className="text-slate-900 font-medium">{filtered.length}</strong> data
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            aria-label="Halaman sebelumnya"
            className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <span className="px-2.5 font-medium text-slate-800 tabular-nums">
            {safePage} / {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            aria-label="Halaman berikutnya"
            className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
