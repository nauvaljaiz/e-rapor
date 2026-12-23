import React, { useState } from 'react';
import { Building, Edit3, Home, Lock, Package, Trash2 } from 'lucide-react';
import type {
  DapodikBangunanItem,
  DapodikKondisi,
  DapodikRuangItem,
  DapodikSaranaItem,
  DapodikSaranaKategori,
  DapodikTanahItem,
} from '../../types/dapodik';
import { DapodikDataTable, type DapodikTableColumn } from './DapodikDataTable';
import { DapodikFormField, DAPODIK_INPUT_CLS } from './DapodikFormField';
import { DapodikModal } from './DapodikModal';

const kondisiBadge = (k: string) => {
  const map: Record<string, string> = {
    Baik: 'bg-emerald-100 text-emerald-700',
    'Rusak Ringan': 'bg-sky-100 text-sky-700',
    'Rusak Sedang': 'bg-amber-100 text-amber-800',
    'Rusak Berat': 'bg-rose-100 text-rose-700',
  };
  return (
    <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${map[k] || 'bg-slate-100'}`}>
      {k}
    </span>
  );
};

interface TanahBangunanProps {
  tanah: DapodikTanahItem[];
  bangunan: DapodikBangunanItem[];
  locked: boolean;
  onAddTanah: (item: Omit<DapodikTanahItem, 'id'>) => void;
  onUpdateTanah: (id: string, patch: Partial<DapodikTanahItem>) => void;
  onDeleteTanah: (id: string) => void;
  onAddBangunan: (item: Omit<DapodikBangunanItem, 'id'>) => void;
  onUpdateBangunan: (id: string, patch: Partial<DapodikBangunanItem>) => void;
  onDeleteBangunan: (id: string) => void;
}

export const DapodikTanahBangunanPage: React.FC<TanahBangunanProps> = ({
  tanah,
  bangunan,
  locked,
  onAddTanah,
  onUpdateTanah,
  onDeleteTanah,
  onAddBangunan,
  onUpdateBangunan,
  onDeleteBangunan,
}) => {
  const [subTab, setSubTab] = useState<'tanah' | 'bangunan'>('tanah');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [modalType, setModalType] = useState<'tanah' | 'bangunan'>('tanah');
  const [tanahForm, setTanahForm] = useState<Omit<DapodikTanahItem, 'id'>>({
    nama: '',
    no_sertifikat: '',
    luas: 0,
    luas_tersedia: 0,
    kepemilikan: 'Pemerintah Daerah',
    ket_tanah: 'Bersertifikat',
  });
  const [bangunanForm, setBangunanForm] = useState<Omit<DapodikBangunanItem, 'id'>>({
    nama: '',
    kode: '',
    lantai: 1,
    luas: 100,
    tahun: 2020,
    kondisi: 'Baik',
    kerusakan: 0,
    tanah_id: '',
  });

  const openAdd = (type: 'tanah' | 'bangunan') => {
    setModalType(type);
    setEditingId(null);
    if (type === 'tanah') {
      setTanahForm({
        nama: '',
        no_sertifikat: '',
        luas: 0,
        luas_tersedia: 0,
        kepemilikan: 'Pemerintah Daerah',
        ket_tanah: 'Bersertifikat',
      });
    } else {
      setBangunanForm({
        nama: '',
        kode: '',
        lantai: 1,
        luas: 100,
        tahun: 2020,
        kondisi: 'Baik',
        kerusakan: 0,
        tanah_id: tanah[0]?.id || '',
      });
    }
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (modalType === 'tanah') {
      if (editingId) onUpdateTanah(editingId, tanahForm);
      else onAddTanah(tanahForm);
    } else {
      if (editingId) onUpdateBangunan(editingId, bangunanForm);
      else onAddBangunan(bangunanForm);
    }
    setModalOpen(false);
  };

  const tanahCols: DapodikTableColumn<DapodikTanahItem>[] = [
    { key: 'nama', label: 'Nama Bidang Tanah', render: (r) => <span className="font-semibold text-slate-900">{r.nama}</span> },
    { key: 'no_sertifikat', label: 'No. Sertifikat', render: (r) => <span className="font-mono text-[11px]">{r.no_sertifikat}</span> },
    { key: 'luas', label: 'Luas (m²)', align: 'right', render: (r) => Number(r.luas).toLocaleString('id-ID') },
    { key: 'luas_tersedia', label: 'Luas Tersedia (m²)', align: 'right', render: (r) => Number(r.luas_tersedia).toLocaleString('id-ID') },
    { key: 'kepemilikan', label: 'Kepemilikan' },
    { key: 'ket_tanah', label: 'Keterangan' },
    {
      key: '_actions',
      label: 'Aksi',
      align: 'center',
      sortable: false,
      render: (r) => (
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            disabled={locked}
            onClick={() => {
              setModalType('tanah');
              setEditingId(r.id);
              setTanahForm({
                nama: r.nama,
                no_sertifikat: r.no_sertifikat,
                luas: r.luas,
                luas_tersedia: r.luas_tersedia,
                kepemilikan: r.kepemilikan,
                ket_tanah: r.ket_tanah,
              });
              setModalOpen(true);
            }}
            className="p-1.5 rounded-lg text-sky-700 hover:bg-sky-50 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
          >
            <Edit3 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={locked}
            onClick={() => onDeleteTanah(r.id)}
            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ];

  const bangunanCols: DapodikTableColumn<DapodikBangunanItem>[] = [
    { key: 'kode', label: 'Kode', render: (r) => <span className="font-mono font-bold text-slate-900">{r.kode}</span> },
    { key: 'nama', label: 'Nama Bangunan', render: (r) => <span className="font-semibold text-slate-900">{r.nama}</span> },
    { key: 'lantai', label: 'Jml Lantai', align: 'center' },
    { key: 'luas', label: 'Luas (m²)', align: 'right', render: (r) => Number(r.luas).toLocaleString('id-ID') },
    { key: 'tahun', label: 'Tahun Bangun', align: 'center' },
    { key: 'kerusakan', label: 'Kerusakan (%)', align: 'right', render: (r) => `${r.kerusakan}%` },
    { key: 'kondisi', label: 'Kondisi', align: 'center', render: (r) => kondisiBadge(r.kondisi) },
    {
      key: '_actions',
      label: 'Aksi',
      align: 'center',
      sortable: false,
      render: (r) => (
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            disabled={locked}
            onClick={() => {
              setModalType('bangunan');
              setEditingId(r.id);
              setBangunanForm({
                nama: r.nama,
                kode: r.kode,
                lantai: r.lantai,
                luas: r.luas,
                tahun: r.tahun,
                kondisi: r.kondisi,
                kerusakan: r.kerusakan,
                tanah_id: r.tanah_id,
              });
              setModalOpen(true);
            }}
            className="p-1.5 rounded-lg text-sky-700 hover:bg-sky-50 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
          >
            <Edit3 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={locked}
            onClick={() => onDeleteBangunan(r.id)}
            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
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
          <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center">
            <Building className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              Tanah & Bangunan
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-600">
                NEW
              </span>
            </h2>
            <p className="text-xs text-slate-500">Data aset lahan dan bangunan satuan pendidikan</p>
          </div>
        </div>

        <div className="flex rounded-xl bg-slate-100 p-1 gap-1">
          <button
            type="button"
            onClick={() => setSubTab('tanah')}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
              subTab === 'tanah' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Tanah ({tanah.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('bangunan')}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
              subTab === 'bangunan' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Bangunan ({bangunan.length})
          </button>
        </div>
      </div>

      {locked && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2.5">
          <Lock className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            Sesuai kebijakan <strong>Dapodik v2026.d</strong>, penambahan, perubahan, dan penghapusan
            pada Menu Tanah & Bangunan sedang dikunci. Anda dapat membukanya di menu{' '}
            <strong>Pengaturan → Kunci Menu Tanah & Bangunan</strong>.
          </span>
        </div>
      )}

      {subTab === 'tanah' ? (
        <DapodikDataTable
          columns={tanahCols}
          rows={tanah}
          onAdd={() => openAdd('tanah')}
          addLabel="Tambah Tanah"
          addDisabled={locked}
          exportFilename="tanah_dapodik.csv"
          emptyText="Belum ada data bidang tanah."
        />
      ) : (
        <DapodikDataTable
          columns={bangunanCols}
          rows={bangunan}
          onAdd={() => openAdd('bangunan')}
          addLabel="Tambah Bangunan"
          addDisabled={locked}
          exportFilename="bangunan_dapodik.csv"
          emptyText="Belum ada data bangunan."
        />
      )}

      <DapodikModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={`${editingId ? 'Ubah' : 'Tambah'} Data ${modalType === 'tanah' ? 'Tanah' : 'Bangunan'}`}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {modalType === 'tanah' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <DapodikFormField label="Nama Bidang Tanah" required>
                <input required className={DAPODIK_INPUT_CLS} value={tanahForm.nama} onChange={(e) => setTanahForm({ ...tanahForm, nama: e.target.value })} />
              </DapodikFormField>
              <DapodikFormField label="No. Sertifikat">
                <input className={DAPODIK_INPUT_CLS} value={tanahForm.no_sertifikat} onChange={(e) => setTanahForm({ ...tanahForm, no_sertifikat: e.target.value })} />
              </DapodikFormField>
              <DapodikFormField label="Luas Tanah (m²)" required>
                <input type="number" required className={DAPODIK_INPUT_CLS} value={tanahForm.luas} onChange={(e) => setTanahForm({ ...tanahForm, luas: Number(e.target.value) })} />
              </DapodikFormField>
              <DapodikFormField label="Luas Tersedia (m²)">
                <input type="number" className={DAPODIK_INPUT_CLS} value={tanahForm.luas_tersedia} onChange={(e) => setTanahForm({ ...tanahForm, luas_tersedia: Number(e.target.value) })} />
              </DapodikFormField>
              <DapodikFormField label="Kepemilikan">
                <select className={DAPODIK_INPUT_CLS} value={tanahForm.kepemilikan} onChange={(e) => setTanahForm({ ...tanahForm, kepemilikan: e.target.value })}>
                  <option>Pemerintah Daerah</option>
                  <option>Milik Yayasan</option>
                  <option>Sewa / Pinjam</option>
                </select>
              </DapodikFormField>
              <DapodikFormField label="Keterangan">
                <input className={DAPODIK_INPUT_CLS} value={tanahForm.ket_tanah} onChange={(e) => setTanahForm({ ...tanahForm, ket_tanah: e.target.value })} />
              </DapodikFormField>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <DapodikFormField label="Kode Bangunan" required>
                <input required className={DAPODIK_INPUT_CLS} value={bangunanForm.kode} onChange={(e) => setBangunanForm({ ...bangunanForm, kode: e.target.value })} />
              </DapodikFormField>
              <DapodikFormField label="Nama Bangunan" required>
                <input required className={DAPODIK_INPUT_CLS} value={bangunanForm.nama} onChange={(e) => setBangunanForm({ ...bangunanForm, nama: e.target.value })} />
              </DapodikFormField>
              <DapodikFormField label="Jumlah Lantai">
                <input type="number" className={DAPODIK_INPUT_CLS} value={bangunanForm.lantai} onChange={(e) => setBangunanForm({ ...bangunanForm, lantai: Number(e.target.value) })} />
              </DapodikFormField>
              <DapodikFormField label="Luas Bangunan (m²)">
                <input type="number" className={DAPODIK_INPUT_CLS} value={bangunanForm.luas} onChange={(e) => setBangunanForm({ ...bangunanForm, luas: Number(e.target.value) })} />
              </DapodikFormField>
              <DapodikFormField label="Tahun Bangun">
                <input type="number" className={DAPODIK_INPUT_CLS} value={bangunanForm.tahun} onChange={(e) => setBangunanForm({ ...bangunanForm, tahun: Number(e.target.value) })} />
              </DapodikFormField>
              <DapodikFormField label="Persentase Kerusakan (%)">
                <input type="number" step="0.1" className={DAPODIK_INPUT_CLS} value={bangunanForm.kerusakan} onChange={(e) => setBangunanForm({ ...bangunanForm, kerusakan: Number(e.target.value) })} />
              </DapodikFormField>
              <DapodikFormField label="Kondisi Bangunan">
                <select className={DAPODIK_INPUT_CLS} value={bangunanForm.kondisi} onChange={(e) => setBangunanForm({ ...bangunanForm, kondisi: e.target.value as DapodikKondisi })}>
                  <option value="Baik">Baik</option>
                  <option value="Rusak Ringan">Rusak Ringan</option>
                  <option value="Rusak Sedang">Rusak Sedang</option>
                  <option value="Rusak Berat">Rusak Berat</option>
                </select>
              </DapodikFormField>
            </div>
          )}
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

interface RuangProps {
  ruang: DapodikRuangItem[];
  onAdd: (item: Omit<DapodikRuangItem, 'id'>) => void;
  onUpdate: (id: string, patch: Partial<DapodikRuangItem>) => void;
  onDelete: (id: string) => void;
}

export const DapodikRuangPage: React.FC<RuangProps> = ({ ruang, onAdd, onUpdate, onDelete }) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<DapodikRuangItem, 'id'>>({
    nama: '',
    jenis: 'Ruang Teori/Kelas',
    bangunan: 'Gedung A',
    lantai: 1,
    luas: 56,
    kapasitas: 28,
    kondisi: 'Baik',
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingId) onUpdate(editingId, form);
    else onAdd(form);
    setModalOpen(false);
  };

  const columns: DapodikTableColumn<DapodikRuangItem>[] = [
    { key: 'nama', label: 'Nama Ruang', render: (r) => <span className="font-semibold text-slate-900">{r.nama}</span> },
    { key: 'jenis', label: 'Jenis Prasarana' },
    { key: 'bangunan', label: 'Bangunan' },
    { key: 'lantai', label: 'Lantai', align: 'center' },
    { key: 'luas', label: 'Luas (m²)', align: 'right' },
    { key: 'kapasitas', label: 'Kapasitas', align: 'center' },
    { key: 'kondisi', label: 'Kondisi', align: 'center', render: (r) => kondisiBadge(r.kondisi) },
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
              setForm({ nama: r.nama, jenis: r.jenis, bangunan: r.bangunan, lantai: r.lantai, luas: r.luas, kapasitas: r.kapasitas, kondisi: r.kondisi });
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
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white flex items-center justify-center">
          <Home className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-slate-900">Data Ruang</h2>
          <p className="text-xs text-slate-500">Daftar ruang kelas, laboratorium, perpustakaan, dan ruang penunjang</p>
        </div>
      </div>

      <DapodikDataTable
        columns={columns}
        rows={ruang}
        onAdd={() => {
          setEditingId(null);
          setForm({ nama: '', jenis: 'Ruang Teori/Kelas', bangunan: 'Gedung A', lantai: 1, luas: 56, kapasitas: 28, kondisi: 'Baik' });
          setModalOpen(true);
        }}
        addLabel="Tambah Ruang"
        exportFilename="ruang_dapodik.csv"
        emptyText="Belum ada data ruang."
      />

      <DapodikModal open={modalOpen} onClose={() => setModalOpen(false)} title={editingId ? 'Ubah Ruang' : 'Tambah Ruang'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <DapodikFormField label="Nama Ruang" required>
              <input required className={DAPODIK_INPUT_CLS} value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Jenis Ruang">
              <select className={DAPODIK_INPUT_CLS} value={form.jenis} onChange={(e) => setForm({ ...form, jenis: e.target.value })}>
                <option>Ruang Teori/Kelas</option>
                <option>Lab Komputer</option>
                <option>Lab IPA</option>
                <option>Ruang Perpustakaan</option>
                <option>Ruang Guru</option>
                <option>Ruang Pimpinan</option>
                <option>Ruang Aula</option>
                <option>Ruang UKS</option>
              </select>
            </DapodikFormField>
            <DapodikFormField label="Bangunan">
              <input className={DAPODIK_INPUT_CLS} value={form.bangunan} onChange={(e) => setForm({ ...form, bangunan: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Lantai Ke-">
              <input type="number" className={DAPODIK_INPUT_CLS} value={form.lantai} onChange={(e) => setForm({ ...form, lantai: Number(e.target.value) })} />
            </DapodikFormField>
            <DapodikFormField label="Luas (m²)">
              <input type="number" className={DAPODIK_INPUT_CLS} value={form.luas} onChange={(e) => setForm({ ...form, luas: Number(e.target.value) })} />
            </DapodikFormField>
            <DapodikFormField label="Kapasitas Siswa">
              <input type="number" className={DAPODIK_INPUT_CLS} value={form.kapasitas} onChange={(e) => setForm({ ...form, kapasitas: Number(e.target.value) })} />
            </DapodikFormField>
            <DapodikFormField label="Kondisi">
              <select className={DAPODIK_INPUT_CLS} value={form.kondisi} onChange={(e) => setForm({ ...form, kondisi: e.target.value as DapodikKondisi })}>
                <option value="Baik">Baik</option>
                <option value="Rusak Ringan">Rusak Ringan</option>
                <option value="Rusak Sedang">Rusak Sedang</option>
                <option value="Rusak Berat">Rusak Berat</option>
              </select>
            </DapodikFormField>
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

interface SaranaProps {
  sarana: DapodikSaranaItem[];
  onAdd: (item: Omit<DapodikSaranaItem, 'id'>) => void;
  onUpdate: (id: string, patch: Partial<DapodikSaranaItem>) => void;
  onDelete: (id: string) => void;
}

export const DapodikAlatAngkutanBukuPage: React.FC<SaranaProps> = ({
  sarana,
  onAdd,
  onUpdate,
  onDelete,
}) => {
  const [kat, setKat] = useState<'Semua' | DapodikSaranaKategori>('Semua');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<DapodikSaranaItem, 'id'>>({
    kategori: 'Alat',
    nama: '',
    jenis: '',
    ruang: '',
    jumlah: 1,
    layak: 1,
    sumber: 'BOS Reguler',
  });

  const rows = kat === 'Semua' ? sarana : sarana.filter((s) => s.kategori === kat);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingId) onUpdate(editingId, form);
    else onAdd(form);
    setModalOpen(false);
  };

  const columns: DapodikTableColumn<DapodikSaranaItem>[] = [
    { key: 'kategori', label: 'Kategori', render: (r) => <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700">{r.kategori}</span> },
    { key: 'nama', label: 'Nama Alat / Angkutan / Buku', render: (r) => <span className="font-semibold text-slate-900">{r.nama}</span> },
    { key: 'jenis', label: 'Jenis' },
    { key: 'ruang', label: 'Letak Ruang' },
    { key: 'jumlah', label: 'Jumlah', align: 'center' },
    { key: 'layak', label: 'Laik', align: 'center', render: (r) => <span className="text-emerald-700 font-semibold">{r.layak}</span> },
    { key: 'sumber', label: 'Sumber Dana' },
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
              setForm({ kategori: r.kategori, nama: r.nama, jenis: r.jenis, ruang: r.ruang, jumlah: r.jumlah, layak: r.layak, sumber: r.sumber });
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
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center">
            <Package className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Alat, Angkutan & Buku</h2>
            <p className="text-xs text-slate-500">Pembaruan v2027: Penyesuaian formulir penginputan Jenis Alat</p>
          </div>
        </div>
        <div className="flex rounded-xl bg-slate-100 p-1 gap-1">
          {(['Semua', 'Alat', 'Angkutan', 'Buku'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKat(k)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                kat === k ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {k}
            </button>
          ))}
        </div>
      </div>

      <DapodikDataTable
        columns={columns}
        rows={rows}
        onAdd={() => {
          setEditingId(null);
          setForm({ kategori: kat === 'Semua' ? 'Alat' : kat, nama: '', jenis: '', ruang: '', jumlah: 1, layak: 1, sumber: 'BOS Reguler' });
          setModalOpen(true);
        }}
        addLabel="Tambah Sarana"
        exportFilename="sarana_dapodik.csv"
        emptyText="Belum ada data alat, angkutan, atau buku."
      />

      <DapodikModal open={modalOpen} onClose={() => setModalOpen(false)} title={editingId ? 'Ubah Sarana' : 'Tambah Sarana'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <DapodikFormField label="Kategori">
              <select className={DAPODIK_INPUT_CLS} value={form.kategori} onChange={(e) => setForm({ ...form, kategori: e.target.value as DapodikSaranaKategori })}>
                <option value="Alat">Alat</option>
                <option value="Angkutan">Angkutan</option>
                <option value="Buku">Buku</option>
              </select>
            </DapodikFormField>
            <DapodikFormField label="Jenis Alat / Barang (v2027)" required>
              <input required className={DAPODIK_INPUT_CLS} placeholder="Contoh: Komputer / Mikroskop / Buku Teks" value={form.jenis} onChange={(e) => setForm({ ...form, jenis: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Nama Barang" required>
              <input required className={DAPODIK_INPUT_CLS} value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Letak Ruang">
              <input className={DAPODIK_INPUT_CLS} value={form.ruang} onChange={(e) => setForm({ ...form, ruang: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Jumlah Total">
              <input type="number" className={DAPODIK_INPUT_CLS} value={form.jumlah} onChange={(e) => setForm({ ...form, jumlah: Number(e.target.value) })} />
            </DapodikFormField>
            <DapodikFormField label="Jumlah Laik Pakai">
              <input type="number" className={DAPODIK_INPUT_CLS} value={form.layak} onChange={(e) => setForm({ ...form, layak: Number(e.target.value) })} />
            </DapodikFormField>
            <DapodikFormField label="Sumber Dana">
              <input className={DAPODIK_INPUT_CLS} value={form.sumber} onChange={(e) => setForm({ ...form, sumber: e.target.value })} />
            </DapodikFormField>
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
