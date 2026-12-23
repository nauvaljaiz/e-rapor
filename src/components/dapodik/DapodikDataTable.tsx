import React, { useMemo, useState } from 'react';
import { ArrowUpDown, ChevronLeft, ChevronRight, Download, Plus, Search } from 'lucide-react';
import { exportDapodikCsv } from '../../utils/dapodikEngine';

export interface DapodikTableColumn<T> {
  key: string;
  label: string;
  align?: 'left' | 'center' | 'right';
  sortable?: boolean;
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
  emptyText = 'Belum ada data.',
  pageSize = 10,
}: DapodikDataTableProps<T>) {
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);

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

  const toggleSort = (key: string) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const handleExport = () => {
    if (!exportFilename) return;
    const exportCols = columns.filter((c) => c.key !== '_actions');
    const headers = exportCols.map((c) => c.label);
    const dataRows = filtered.map((row) =>
      exportCols.map((c) =>
        typeof c.exportValue === 'function'
          ? c.exportValue(row)
          : String((row as unknown as Record<string, unknown>)[c.key] ?? ''),
      ),
    );
    exportDapodikCsv(exportFilename, headers, dataRows);
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {onAdd && (
            <button
              type="button"
              onClick={onAdd}
              disabled={addDisabled}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer shadow-xs"
            >
              <Plus className="w-4 h-4" />
              {addLabel}
            </button>
          )}
          {extraToolbar}
          {exportFilename && (
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Ekspor CSV
            </button>
          )}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder={searchPlaceholder}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-600/25 focus:border-sky-600"
          />
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-100/80 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
              <th className="py-3 px-4 w-10 text-center">No</th>
              {columns.map((col) => {
                const canSort = col.sortable !== false && col.key !== '_actions';
                return (
                  <th
                    key={col.key || col.label}
                    onClick={() => canSort && toggleSort(col.key)}
                    className={`py-3 px-4 whitespace-nowrap ${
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
                          className={`w-3 h-3 ${
                            sortKey === col.key ? 'text-sky-600' : 'text-slate-400'
                          }`}
                        />
                      )}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
            {paged.length === 0 ? (
              <tr>
                <td colSpan={columns.length + 1} className="py-10 text-center text-slate-400">
                  {emptyText}
                </td>
              </tr>
            ) : (
              paged.map((row, idx) => (
                <tr key={row.id || idx} className="hover:bg-sky-50/40 transition-colors">
                  <td className="py-2.5 px-4 text-center text-slate-400 font-medium tabular-nums">
                    {(safePage - 1) * pageSize + idx + 1}
                  </td>
                  {columns.map((col) => (
                    <td
                      key={col.key || col.label}
                      className={`py-2.5 px-4 ${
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
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="px-4 py-2.5 border-t border-slate-200 bg-slate-50/60 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <span>
          Menampilkan{' '}
          <strong className="tabular-nums">
            {filtered.length === 0 ? 0 : (safePage - 1) * pageSize + 1}
          </strong>
          –
          <strong className="tabular-nums">
            {Math.min(safePage * pageSize, filtered.length)}
          </strong>{' '}
          dari <strong className="tabular-nums">{filtered.length}</strong> data
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="p-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <span className="px-2 font-semibold text-slate-900 tabular-nums">
            {safePage} / {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="p-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
