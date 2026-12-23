import React, { useState } from 'react';
import { AlertTriangle, Briefcase, Edit3, GraduationCap, Trash2, UserX } from 'lucide-react';
import type { DapodikPtkItem } from '../../types/dapodik';
import { DapodikDataTable, type DapodikTableColumn } from './DapodikDataTable';
import { DapodikFormField, DAPODIK_INPUT_CLS } from './DapodikFormField';
import { DapodikModal } from './DapodikModal';

interface DapodikGtkPageProps {
  mode: 'Guru' | 'Tendik' | 'PtkNonAktif';
  ptk: DapodikPtkItem[];
  onAdd: (item: Omit<DapodikPtkItem, 'id'>) => void;
  onUpdate: (id: string, patch: Partial<DapodikPtkItem>) => void;
  onDelete: (id: string) => void;
}

export const DapodikGtkPage: React.FC<DapodikGtkPageProps> = ({
  mode,
  ptk,
  onAdd,
  onUpdate,
  onDelete,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<DapodikPtkItem, 'id'>>({
    nama: '',
    nik: '',
    nuptk: '',
    nip: '',
    jk: 'L',
    kategori: mode === 'Tendik' ? 'Tendik' : 'Guru',
    status_kepegawaian: 'PNS',
    jenis_ptk: mode === 'Tendik' ? 'Tenaga Administrasi' : 'Guru Kelas',
    mapel: mode === 'Tendik' ? '-' : 'Guru Kelas',
    tmt_pns: '',
    sertifikasi: mode === 'Tendik' ? '-' : 'Belum',
    email: '',
    aktif: true,
    alasan_keluar: '',
    tgl_keluar: '',
  });

  const isNonAktif = mode === 'PtkNonAktif';
  const rows = ptk.filter((p) => (isNonAktif ? !p.aktif : p.aktif && p.kategori === mode));

  const meta = {
    Guru: {
      title: 'Data Guru',
      desc: 'Daftar pendidik aktif, status kepegawaian, NUPTK, NIP & sertifikasi',
      icon: GraduationCap,
      grad: 'from-sky-500 to-teal-500',
    },
    Tendik: {
      title: 'Data Tenaga Kependidikan (Tendik)',
      desc: 'Daftar staf administrasi, pustakawan, laboran, dan penjaga sekolah',
      icon: Briefcase,
      grad: 'from-amber-500 to-orange-600',
    },
    PtkNonAktif: {
      title: 'GTK Non-Aktif',
      desc: 'Riwayat guru dan tenaga kependidikan pensiun, mutasi, atau keluar',
      icon: UserX,
      grad: 'from-rose-500 to-rose-700',
    },
  }[mode];

  const IconComp = meta.icon;

  const openAdd = () => {
    setEditingId(null);
    setForm({
      nama: '',
      nik: '',
      nuptk: '',
      nip: '',
      jk: 'L',
      kategori: mode === 'Tendik' ? 'Tendik' : 'Guru',
      status_kepegawaian: 'PNS',
      jenis_ptk: mode === 'Tendik' ? 'Tenaga Administrasi' : 'Guru Kelas',
      mapel: mode === 'Tendik' ? '-' : 'Guru Kelas',
      tmt_pns: '',
      sertifikasi: mode === 'Tendik' ? '-' : 'Belum',
      email: '',
      aktif: true,
      alasan_keluar: '',
      tgl_keluar: '',
    });
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingId) onUpdate(editingId, form);
    else onAdd(form);
    setModalOpen(false);
  };

  const columns: DapodikTableColumn<DapodikPtkItem>[] = [
    {
      key: 'nama',
      label: 'Nama Lengkap',
      render: (r) => (
        <div>
          <div className="font-semibold text-slate-900">{r.nama}</div>
          <div className="text-[11px] text-slate-500">{r.email || '-'}</div>
        </div>
      ),
    },
    { key: 'jk', label: 'L/P', align: 'center' },
    {
      key: 'nuptk',
      label: 'NUPTK',
      render: (r) =>
        r.nuptk ? (
          <span className="font-mono text-[11px]">{r.nuptk}</span>
        ) : (
          <span className="inline-flex items-center gap-1 text-[11px] text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
            <AlertTriangle className="w-3 h-3" /> Kosong
          </span>
        ),
    },
    { key: 'nip', label: 'NIP', render: (r) => <span className="font-mono text-[11px]">{r.nip || '-'}</span> },
    { key: 'status_kepegawaian', label: 'Status Kepeg.' },
    { key: 'jenis_ptk', label: 'Jenis PTK' },
    ...(isNonAktif
      ? [
          {
            key: 'alasan_keluar',
            label: 'Alasan Keluar',
            render: (r: DapodikPtkItem) => (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-700">
                {r.alasan_keluar || 'Keluar'}
              </span>
            ),
          },
          { key: 'tgl_keluar', label: 'Tanggal Keluar' },
        ]
      : [
          { key: 'mapel', label: 'Mapel Utama' },
          {
            key: 'sertifikasi',
            label: 'Sertifikasi',
            align: 'center' as const,
            render: (r: DapodikPtkItem) => (
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  r.sertifikasi === 'Sudah'
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {r.sertifikasi}
              </span>
            ),
          },
        ]),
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
                nama: r.nama,
                nik: r.nik,
                nuptk: r.nuptk,
                nip: r.nip,
                jk: r.jk,
                kategori: r.kategori,
                status_kepegawaian: r.status_kepegawaian,
                jenis_ptk: r.jenis_ptk,
                mapel: r.mapel,
                tmt_pns: r.tmt_pns,
                sertifikasi: r.sertifikasi,
                email: r.email,
                aktif: r.aktif,
                alasan_keluar: r.alasan_keluar || '',
                tgl_keluar: r.tgl_keluar || '',
              });
              setModalOpen(true);
            }}
            className="p-1.5 rounded-lg text-sky-700 hover:bg-sky-50 cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(r.id)}
            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${meta.grad} text-white flex items-center justify-center`}>
            <IconComp className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">{meta.title}</h2>
            <p className="text-xs text-slate-500">{meta.desc}</p>
          </div>
        </div>
        <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-bold tabular-nums">
          Total: {rows.length} GTK
        </span>
      </div>

      <DapodikDataTable
        columns={columns}
        rows={rows}
        onAdd={!isNonAktif ? openAdd : undefined}
        addLabel={`Tambah ${mode}`}
        exportFilename={`${mode.toLowerCase()}_dapodik.csv`}
        emptyText={`Belum ada data ${meta.title.toLowerCase()}.`}
      />

      <DapodikModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Ubah Data GTK' : `Tambah ${mode}`}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <DapodikFormField label="Nama Lengkap & Gelar" required>
              <input required className={DAPODIK_INPUT_CLS} value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="NIK (16 digit)" required>
              <input required className={DAPODIK_INPUT_CLS} value={form.nik} onChange={(e) => setForm({ ...form, nik: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="NUPTK">
              <input className={DAPODIK_INPUT_CLS} value={form.nuptk} onChange={(e) => setForm({ ...form, nuptk: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="NIP (Warning jika kosong utk ASN)">
              <input className={DAPODIK_INPUT_CLS} value={form.nip} onChange={(e) => setForm({ ...form, nip: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Jenis Kelamin">
              <select className={DAPODIK_INPUT_CLS} value={form.jk} onChange={(e) => setForm({ ...form, jk: e.target.value as 'L' | 'P' })}>
                <option value="L">Laki-laki</option>
                <option value="P">Perempuan</option>
              </select>
            </DapodikFormField>
            <DapodikFormField label="Status Kepegawaian">
              <select className={DAPODIK_INPUT_CLS} value={form.status_kepegawaian} onChange={(e) => setForm({ ...form, status_kepegawaian: e.target.value })}>
                <option>PNS</option>
                <option>PPPK</option>
                <option>GTY/PTY</option>
                <option>Guru Honor Sekolah</option>
                <option>Tenaga Honor Sekolah</option>
              </select>
            </DapodikFormField>
            <DapodikFormField label="Jenis PTK">
              <input className={DAPODIK_INPUT_CLS} value={form.jenis_ptk} onChange={(e) => setForm({ ...form, jenis_ptk: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Mata Pelajaran">
              <input className={DAPODIK_INPUT_CLS} value={form.mapel} onChange={(e) => setForm({ ...form, mapel: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="TMT PNS / CPNS">
              <input type="date" className={DAPODIK_INPUT_CLS} value={form.tmt_pns} onChange={(e) => setForm({ ...form, tmt_pns: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Email">
              <input type="email" className={DAPODIK_INPUT_CLS} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Status Sertifikasi">
              <select className={DAPODIK_INPUT_CLS} value={form.sertifikasi} onChange={(e) => setForm({ ...form, sertifikasi: e.target.value })}>
                <option>Sudah</option>
                <option>Belum</option>
                <option>-</option>
              </select>
            </DapodikFormField>
            <DapodikFormField label="Status Aktif">
              <select
                className={DAPODIK_INPUT_CLS}
                value={form.aktif ? 'true' : 'false'}
                onChange={(e) => setForm({ ...form, aktif: e.target.value === 'true' })}
              >
                <option value="true">Aktif</option>
                <option value="false">Non-Aktif / Keluar</option>
              </select>
            </DapodikFormField>
            {!form.aktif && (
              <>
                <DapodikFormField label="Alasan Keluar">
                  <select className={DAPODIK_INPUT_CLS} value={form.alasan_keluar || 'Mutasi'} onChange={(e) => setForm({ ...form, alasan_keluar: e.target.value })}>
                    <option>Pensiun</option>
                    <option>Mutasi</option>
                    <option>Dikeluarkan</option>
                    <option>Mengundurkan Diri</option>
                    <option>Wafat</option>
                  </select>
                </DapodikFormField>
                <DapodikFormField label="Tanggal Keluar">
                  <input type="date" className={DAPODIK_INPUT_CLS} value={form.tgl_keluar || ''} onChange={(e) => setForm({ ...form, tgl_keluar: e.target.value })} />
                </DapodikFormField>
              </>
            )}
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg text-xs font-semibold border border-slate-300 text-slate-700 cursor-pointer">
              Batal
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white cursor-pointer">
              Simpan
            </button>
          </div>
        </form>
      </DapodikModal>
    </div>
  );
};
