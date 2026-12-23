import React, { useState } from 'react';
import { Briefcase, Edit3, Trash2 } from 'lucide-react';
import type { DapodikPenugasanItem, DapodikPtkItem } from '../../../types/dapodik';
import { DapodikDataTable, type DapodikTableColumn } from '../../../shared/components/DataTable';
import { DapodikFormField, DAPODIK_INPUT_CLS } from '../../../shared/components/FormField';
import { DapodikModal } from '../../../shared/components/Modal';
import {
  DAPODIK_BTN_PRIMARY,
  DAPODIK_BTN_SECONDARY,
  DapodikPageHeader,
  DapodikStatusBadge,
} from '../../../shared/components/PageHeader';

interface DapodikPenugasanPageProps {
  penugasan: DapodikPenugasanItem[];
  ptk: DapodikPtkItem[];
  onAdd: (item: Omit<DapodikPenugasanItem, 'id'>) => void;
  onUpdate: (id: string, patch: Partial<DapodikPenugasanItem>) => void;
  onDelete: (id: string) => void;
}

export const DapodikPenugasanPage: React.FC<DapodikPenugasanPageProps> = ({
  penugasan,
  ptk,
  onAdd,
  onUpdate,
  onDelete,
}) => {
  const [filterStatus, setFilterStatus] = useState<'Semua' | 'Aktif' | 'Berakhir'>('Semua');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<DapodikPenugasanItem, 'id'>>({
    ptk_id: ptk[0]?.id || '',
    ptk_nama: ptk[0]?.nama || '',
    jenis_penugasan: 'Guru Kelas',
    target_rombel_atau_mapel: '',
    no_sk: '',
    tgl_mulai: new Date().toISOString().slice(0, 10),
    tgl_selesai: '',
    jam_per_minggu: 24,
    status: 'Aktif',
  });

  const rows = filterStatus === 'Semua' ? penugasan : penugasan.filter((p) => p.status === filterStatus);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const matched = ptk.find((g) => g.id === form.ptk_id);
    const payload = { ...form, ptk_nama: matched?.nama || form.ptk_nama };
    if (editingId) onUpdate(editingId, payload);
    else onAdd(payload);
    setModalOpen(false);
  };

  const columns: DapodikTableColumn<DapodikPenugasanItem>[] = [
    { key: 'ptk_nama', label: 'Nama GTK', render: (r) => <span className="font-semibold text-slate-900">{r.ptk_nama}</span> },
    {
      key: 'jenis_penugasan',
      label: 'Jenis Penugasan',
      render: (r) => <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-800 text-[11px] font-semibold">{r.jenis_penugasan}</span>,
    },
    { key: 'target_rombel_atau_mapel', label: 'Unit / Rombel / Mapel' },
    { key: 'no_sk', label: 'No. SK', render: (r) => <span className="font-mono text-[11px]">{r.no_sk || '-'}</span> },
    {
      key: 'tgl_mulai',
      label: 'Periode Efektif',
      render: (r) => (
        <span className="text-[11px] text-slate-600">
          {r.tgl_mulai} {r.tgl_selesai ? `s.d. ${r.tgl_selesai}` : '(berjalan)'}
        </span>
      ),
    },
    { key: 'jam_per_minggu', label: 'JP/Mgg', align: 'center', render: (r) => <span className="font-bold tabular-nums">{r.jam_per_minggu}</span> },
    {
      key: 'status',
      label: 'Status',
      align: 'center',
      render: (r) => (
        <DapodikStatusBadge tone={r.status === 'Aktif' ? 'emerald' : 'neutral'}>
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
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setEditingId(r.id);
              setForm({
                ptk_id: r.ptk_id,
                ptk_nama: r.ptk_nama,
                jenis_penugasan: r.jenis_penugasan,
                target_rombel_atau_mapel: r.target_rombel_atau_mapel,
                no_sk: r.no_sk,
                tgl_mulai: r.tgl_mulai,
                tgl_selesai: r.tgl_selesai || '',
                jam_per_minggu: r.jam_per_minggu,
                status: r.status,
              });
              setModalOpen(true);
            }}
            className="p-1.5 rounded-lg text-sky-700 hover:bg-sky-50 cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => onDelete(r.id)} className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <DapodikPageHeader
        icon={Briefcase}
        title="Penugasan Guru"
        description="Terpisah dari akun login dan identitas GTK — menyimpan periode efektif, nomor SK, dan riwayat tugas."
        actions={
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as typeof filterStatus)}
            aria-label="Filter status penugasan"
            className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs sm:text-[13px] font-medium text-slate-700 focus:outline-none focus:border-sky-700 focus:ring-2 focus:ring-sky-700/20"
          >
            <option value="Semua">Semua Status</option>
            <option value="Aktif">Aktif</option>
            <option value="Berakhir">Berakhir</option>
          </select>
        }
      />

      <DapodikDataTable
        columns={columns}
        rows={rows}
        onAdd={() => {
          setEditingId(null);
          setForm({
            ptk_id: ptk[0]?.id || '',
            ptk_nama: ptk[0]?.nama || '',
            jenis_penugasan: 'Guru Kelas',
            target_rombel_atau_mapel: '',
            no_sk: '',
            tgl_mulai: new Date().toISOString().slice(0, 10),
            tgl_selesai: '',
            jam_per_minggu: 24,
            status: 'Aktif',
          });
          setModalOpen(true);
        }}
        addLabel="Tambah Penugasan"
        exportFilename="penugasan_guru_dapodik.csv"
        emptyText="Belum ada data penugasan GTK."
      />

      <DapodikModal open={modalOpen} onClose={() => setModalOpen(false)} title={editingId ? 'Ubah Penugasan' : 'Tambah Penugasan'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <DapodikFormField label="Pilih GTK" required>
              {ptk.length > 0 ? (
                <select
                  required
                  className={DAPODIK_INPUT_CLS}
                  value={form.ptk_id}
                  onChange={(e) => {
                    const matched = ptk.find((g) => g.id === e.target.value);
                    setForm({ ...form, ptk_id: e.target.value, ptk_nama: matched?.nama || '' });
                  }}
                >
                  <option value="">-- Pilih GTK --</option>
                  {ptk.map((g) => (
                    <option key={g.id} value={g.id}>{g.nama} ({g.jenis_ptk})</option>
                  ))}
                </select>
              ) : (
                <input required className={DAPODIK_INPUT_CLS} value={form.ptk_nama} onChange={(e) => setForm({ ...form, ptk_nama: e.target.value })} />
              )}
            </DapodikFormField>
            <DapodikFormField label="Jenis Penugasan">
              <select
                className={DAPODIK_INPUT_CLS}
                value={form.jenis_penugasan}
                onChange={(e) =>
                  setForm({
                    ...form,
                    jenis_penugasan: e.target.value as DapodikPenugasanItem['jenis_penugasan'],
                  })
                }
              >
                <option>Guru Kelas</option>
                <option>Guru Mata Pelajaran</option>
                <option>Wali Kelas</option>
                <option>Kepala Sekolah</option>
                <option>Operator Sekolah</option>
                <option>Pembina Ekstrakurikuler</option>
                <option>Tugas Tambahan</option>
              </select>
            </DapodikFormField>
            <DapodikFormField label="Target Rombel / Mapel / Unit" required>
              <input required className={DAPODIK_INPUT_CLS} value={form.target_rombel_atau_mapel} onChange={(e) => setForm({ ...form, target_rombel_atau_mapel: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Nomor SK Penugasan">
              <input className={DAPODIK_INPUT_CLS} value={form.no_sk} onChange={(e) => setForm({ ...form, no_sk: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Tanggal Mulai">
              <input type="date" className={DAPODIK_INPUT_CLS} value={form.tgl_mulai} onChange={(e) => setForm({ ...form, tgl_mulai: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Tanggal Selesai (opsional)">
              <input type="date" className={DAPODIK_INPUT_CLS} value={form.tgl_selesai || ''} onChange={(e) => setForm({ ...form, tgl_selesai: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Beban Jam / Minggu">
              <input type="number" min={0} className={DAPODIK_INPUT_CLS} value={form.jam_per_minggu} onChange={(e) => setForm({ ...form, jam_per_minggu: Number(e.target.value) })} />
            </DapodikFormField>
            <DapodikFormField label="Status">
              <select className={DAPODIK_INPUT_CLS} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as 'Aktif' | 'Berakhir' })}>
                <option value="Aktif">Aktif</option>
                <option value="Berakhir">Berakhir</option>
              </select>
            </DapodikFormField>
          </div>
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
