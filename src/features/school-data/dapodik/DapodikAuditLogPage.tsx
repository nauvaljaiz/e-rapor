import React, { useMemo, useState } from 'react';
import { History, Search } from 'lucide-react';
import type { DapodikAuditLogItem } from '../../../types/dapodik';
import {
  DapodikPageHeader,
  DapodikStatusBadge,
  type DapodikBadgeTone,
} from '../../../shared/components/PageHeader';

interface DapodikAuditLogPageProps {
  auditLogs: DapodikAuditLogItem[];
}

export const DapodikAuditLogPage: React.FC<DapodikAuditLogPageProps> = ({ auditLogs }) => {
  const [query, setQuery] = useState('');
  const [aksiFilter, setAksiFilter] = useState<string>('Semua');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return auditLogs.filter((l) => {
      if (aksiFilter !== 'Semua' && l.aksi !== aksiFilter) return false;
      if (!q) return true;
      return (
        l.modul.toLowerCase().includes(q) ||
        l.entitas.toLowerCase().includes(q) ||
        l.ringkasan.toLowerCase().includes(q) ||
        l.aktor.toLowerCase().includes(q)
      );
    });
  }, [auditLogs, query, aksiFilter]);

  const toneForAction = (aksi: DapodikAuditLogItem['aksi']): DapodikBadgeTone => {
    if (aksi === 'Hapus') return 'rose';
    if (aksi === 'Tambah' || aksi === 'Import') return 'emerald';
    if (aksi === 'Promosi' || aksi === 'Validasi') return 'amber';
    return 'sky';
  };

  return (
    <div className="space-y-4">
      <DapodikPageHeader
        icon={History}
        title="Riwayat Perubahan"
        description="Catatan aktivitas perubahan data pada modul Data Pokok Sekolah. Bersifat hanya-baca dan tidak dapat diedit."
        meta={<span className="tabular-nums">{filtered.length} catatan tercatat</span>}
      />

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <select
            value={aksiFilter}
            onChange={(e) => setAksiFilter(e.target.value)}
            aria-label="Filter jenis aksi"
            className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs sm:text-[13px] font-medium text-slate-700 focus:outline-none focus:border-sky-700 focus:ring-2 focus:ring-sky-700/20"
          >
            <option value="Semua">Semua Aksi</option>
            <option value="Tambah">Tambah</option>
            <option value="Ubah">Ubah</option>
            <option value="Hapus">Hapus</option>
            <option value="Promosi">Promosi</option>
            <option value="Import">Import</option>
            <option value="Export">Export</option>
            <option value="Validasi">Validasi</option>
          </select>
          <div className="relative w-full sm:w-64">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari modul, ringkasan, aktor..."
              aria-label="Cari riwayat perubahan"
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-300 bg-white text-xs sm:text-[13px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-sky-700 focus:ring-2 focus:ring-sky-700/20"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-[13px] text-left border-collapse">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-3 px-3.5">Waktu</th>
                <th className="py-3 px-3.5">Modul</th>
                <th className="py-3 px-3.5">Aksi</th>
                <th className="py-3 px-3.5">Entitas</th>
                <th className="py-3 px-3.5">Ringkasan Perubahan</th>
                <th className="py-3 px-3.5">Aktor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-500">
                    Belum ada catatan perubahan yang cocok.
                  </td>
                </tr>
              ) : (
                filtered.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 px-3.5 font-mono text-xs text-slate-500 whitespace-nowrap tabular-nums">
                      {log.waktu}
                    </td>
                    <td className="py-2.5 px-3.5 font-semibold text-slate-900 whitespace-nowrap">
                      {log.modul}
                    </td>
                    <td className="py-2.5 px-3.5">
                      <DapodikStatusBadge tone={toneForAction(log.aksi)}>
                        {log.aksi}
                      </DapodikStatusBadge>
                    </td>
                    <td className="py-2.5 px-3.5">{log.entitas}</td>
                    <td className="py-2.5 px-3.5 text-slate-800">{log.ringkasan}</td>
                    <td className="py-2.5 px-3.5 text-slate-500 whitespace-nowrap">{log.aktor}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
