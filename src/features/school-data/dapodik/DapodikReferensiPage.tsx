import React, { useMemo, useState } from 'react';
import { Database, Edit3 } from 'lucide-react';
import type { DapodikReferensiItem } from '../../../types/dapodik';
import { REFERENCE_GROUPS } from '../../../data/dapodikReferences';
import { DapodikDataTable, type DapodikTableColumn } from '../../../shared/components/DataTable';
import { DapodikFormField, DAPODIK_INPUT_CLS } from '../../../shared/components/FormField';
import { DapodikModal } from '../../../shared/components/Modal';
import {
  DAPODIK_BTN_PRIMARY,
  DAPODIK_BTN_SECONDARY,
  DapodikPageHeader,
  DapodikStatusBadge,
} from '../../../shared/components/PageHeader';

interface DapodikReferensiPageProps {
  referensi: DapodikReferensiItem[];
  onAdd: (item: Omit<DapodikReferensiItem, 'id'>) => void;
  onUpdate: (id: string, patch: Partial<DapodikReferensiItem>) => void;
}

export const DapodikReferensiPage: React.FC<DapodikReferensiPageProps> = ({
  referensi,
  onAdd,
  onUpdate,
}) => {
  const [groupFilter, setGroupFilter] = useState<string>('Semua');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<DapodikReferensiItem, 'id'>>({
    group: REFERENCE_GROUPS[0],
    kode: '',
    label: '',
    sumber: 'Referensi Internal Sekolah',
    versi: 'v2027.b',
    berlaku_mulai: '2026-07-01',
    status: 'Aktif',
    is_pusat: false,
  });

  const rows = useMemo(
    () => (groupFilter === 'Semua' ? referensi : referensi.filter((r) => r.group === groupFilter)),
    [referensi, groupFilter],
  );

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingId) onUpdate(editingId, form);
    else onAdd(form);
    setModalOpen(false);
  };

  const columns: DapodikTableColumn<DapodikReferensiItem>[] = [
    { key: 'group', label: 'Kelompok', render: (r) => <span className="font-semibold text-slate-800">{r.group}</span> },
    { key: 'kode', label: 'Kode', render: (r) => <span className="font-mono font-bold text-slate-900">{r.kode}</span> },
    { key: 'label', label: 'Label Referensi', render: (r) => <span className="font-medium text-slate-900">{r.label}</span> },
    { key: 'sumber', label: 'Sumber' },
    { key: 'versi', label: 'Versi', align: 'center', render: (r) => <span className="font-mono text-[11px]">{r.versi}</span> },
    { key: 'berlaku_mulai', label: 'Berlaku', align: 'center' },
    {
      key: 'status',
      label: 'Status',
      align: 'center',
      render: (r) => (
        <DapodikStatusBadge
          tone={r.status === 'Aktif' ? 'emerald' : r.status === 'Legacy' ? 'amber' : 'neutral'}
        >
          {r.status}
        </DapodikStatusBadge>
      ),
    },
    {
      key: '_actions',
      label: 'Aksi',
      align: 'center',
      sortable: false,
      render: (r) => (
        <button
          type="button"
          onClick={() => {
            setEditingId(r.id);
            setForm({
              group: r.group,
              kode: r.kode,
              label: r.label,
              sumber: r.sumber,
              versi: r.versi,
              berlaku_mulai: r.berlaku_mulai,
              status: r.status,
              is_pusat: r.is_pusat,
            });
            setModalOpen(true);
          }}
          className="p-1.5 rounded-lg text-sky-700 hover:bg-sky-50 cursor-pointer"
          title="Ubah / Arsipkan sebagai Legacy"
        >
          <Edit3 className="w-3.5 h-3.5" />
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <DapodikPageHeader
        icon={Database}
        title="Referensi Pendidikan"
        description="Tabel referensi terstruktur dengan sumber, versi, dan pelestarian kode lama (status Legacy tidak dihapus)."
        actions={
          <select
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value)}
            aria-label="Filter kelompok referensi"
            className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs sm:text-[13px] font-medium text-slate-700 focus:outline-none focus:border-sky-700 focus:ring-2 focus:ring-sky-700/20"
          >
            <option value="Semua">Semua Kelompok ({referensi.length})</option>
            {REFERENCE_GROUPS.map((g) => (
              <option key={g} value={g}>
                {g} ({referensi.filter((r) => r.group === g).length})
              </option>
            ))}
          </select>
        }
      />

      <DapodikDataTable
        columns={columns}
        rows={rows}
        onAdd={() => {
          setEditingId(null);
          setForm({
            group: groupFilter === 'Semua' ? REFERENCE_GROUPS[0] : groupFilter,
            kode: '',
            label: '',
            sumber: 'Referensi Internal Sekolah',
            versi: 'v2027.b',
            berlaku_mulai: new Date().toISOString().slice(0, 10),
            status: 'Aktif',
            is_pusat: false,
          });
          setModalOpen(true);
        }}
        addLabel="Tambah Referensi"
        exportFilename="referensi_dapodik.csv"
        emptyText="Belum ada data referensi."
        pageSize={15}
      />

      <DapodikModal open={modalOpen} onClose={() => setModalOpen(false)} title={editingId ? 'Ubah Referensi' : 'Tambah Referensi'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <DapodikFormField label="Kelompok Referensi">
              <select className={DAPODIK_INPUT_CLS} value={form.group} onChange={(e) => setForm({ ...form, group: e.target.value })}>
                {REFERENCE_GROUPS.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </DapodikFormField>
            <DapodikFormField label="Kode" required>
              <input required className={DAPODIK_INPUT_CLS} value={form.kode} onChange={(e) => setForm({ ...form, kode: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Label" required>
              <input required className={DAPODIK_INPUT_CLS} value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Versi">
              <input className={DAPODIK_INPUT_CLS} value={form.versi} onChange={(e) => setForm({ ...form, versi: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Berlaku Mulai">
              <input type="date" className={DAPODIK_INPUT_CLS} value={form.berlaku_mulai} onChange={(e) => setForm({ ...form, berlaku_mulai: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Status" hint="Gunakan Legacy agar kode lama tetap aman">
              <select className={DAPODIK_INPUT_CLS} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as DapodikReferensiItem['status'] })}>
                <option value="Aktif">Aktif</option>
                <option value="Legacy">Legacy</option>
                <option value="Non-Aktif">Non-Aktif</option>
              </select>
            </DapodikFormField>
          </div>
          <DapodikFormField label="Sumber Dokumen">
            <input className={DAPODIK_INPUT_CLS} value={form.sumber} onChange={(e) => setForm({ ...form, sumber: e.target.value })} />
          </DapodikFormField>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setModalOpen(false)} className={DAPODIK_BTN_SECONDARY}>
              Batal
            </button>
            <button type="submit" className={DAPODIK_BTN_PRIMARY}>
              Simpan
            </button>
          </div>
        </form>
      </DapodikModal>
    </div>
  );
};
