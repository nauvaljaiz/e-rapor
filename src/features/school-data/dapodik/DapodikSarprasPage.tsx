import React, { useMemo, useState } from 'react';
import { AlertTriangle, Building, Edit3, Home, Lock, Package, Trash2 } from 'lucide-react';
import type {
  DapodikBangunanItem,
  DapodikKondisi,
  DapodikRuangItem,
  DapodikSaranaItem,
  DapodikSaranaKategori,
  DapodikTanahItem,
} from '../../../types/dapodik';
import { DapodikDataTable, type DapodikTableColumn } from '../../../shared/components/DataTable';
import { DapodikFormField, DAPODIK_INPUT_CLS, DAPODIK_SELECT_CLS } from '../../../shared/components/FormField';
import { DapodikModal } from '../../../shared/components/Modal';
import {
  DAPODIK_BTN_PRIMARY,
  DAPODIK_BTN_SECONDARY,
  DapodikPageHeader,
  DapodikStatusBadge,
  type DapodikBadgeTone,
} from '../../../shared/components/PageHeader';
import { SlidingTabIndicator } from '../../../shared/components/MotionPrimitives';

const kondisiBadge = (k: string) => {
  const toneMap: Record<string, DapodikBadgeTone> = {
    Baik: 'emerald',
    'Rusak Ringan': 'sky',
    'Rusak Sedang': 'amber',
    'Rusak Berat': 'rose',
  };
  return <DapodikStatusBadge tone={toneMap[k] || 'neutral'}>{k}</DapodikStatusBadge>;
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
    lokasi: '',
  });
  const [bangunanForm, setBangunanForm] = useState<Omit<DapodikBangunanItem, 'id'>>({
    nama: '',
    kode: '',
    jenis: 'Gedung Pendidikan',
    lantai: 1,
    luas: 100,
    tahun: 2020,
    kondisi: 'Baik',
    kerusakan: 0,
    tanah_id: '',
    status_kepemilikan: 'Milik Pemerintah',
    riwayat_perbaikan: '',
  });

  const tanahMap = useMemo(() => new Map(tanah.map((t) => [t.id, t.nama])), [tanah]);
  const orphanBangunanCount = bangunan.filter((b) => !b.tanah_id || !tanahMap.has(b.tanah_id)).length;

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
        lokasi: '',
      });
    } else {
      setBangunanForm({
        nama: '',
        kode: '',
        jenis: 'Gedung Pendidikan',
        lantai: 1,
        luas: 100,
        tahun: 2020,
        kondisi: 'Baik',
        kerusakan: 0,
        tanah_id: tanah[0]?.id || '',
        status_kepemilikan: 'Milik Pemerintah',
        riwayat_perbaikan: '',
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
                lokasi: r.lokasi || '',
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
    {
      key: 'tanah_id',
      label: 'Bidang Tanah Induk',
      render: (r) =>
        tanahMap.has(r.tanah_id) ? (
          <span className="text-slate-700">{tanahMap.get(r.tanah_id)}</span>
        ) : (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800 text-[10px] font-bold">
            <AlertTriangle className="w-3 h-3" /> Belum tertaut
          </span>
        ),
    },
    { key: 'lantai', label: 'Lantai', align: 'center' },
    { key: 'luas', label: 'Luas (m²)', align: 'right', render: (r) => Number(r.luas).toLocaleString('id-ID') },
    { key: 'tahun', label: 'Thn', align: 'center' },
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
                jenis: r.jenis || 'Gedung Pendidikan',
                lantai: r.lantai,
                luas: r.luas,
                tahun: r.tahun,
                kondisi: r.kondisi,
                kerusakan: r.kerusakan,
                tanah_id: r.tanah_id,
                status_kepemilikan: r.status_kepemilikan || 'Milik Pemerintah',
                riwayat_perbaikan: r.riwayat_perbaikan || '',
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
      <DapodikPageHeader
        title="Tanah & Bangunan"
        description="Hierarki wajib: Tanah → Bangunan → Ruangan → Peralatan/Buku"
        icon={Building}
        footer={
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100/90 border border-slate-200/80 rounded-xl">
            {(
              [
                { id: 'tanah', label: `Tanah (${tanah.length})` },
                { id: 'bangunan', label: `Bangunan (${bangunan.length})` },
              ] as const
            ).map((t) => {
              const active = subTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSubTab(t.id)}
                  className={`relative px-4 py-1.5 rounded-lg text-xs cursor-pointer transition-colors ${
                    active ? 'text-slate-900 font-semibold' : 'text-slate-600 font-medium hover:text-slate-900'
                  }`}
                >
                  {active && <SlidingTabIndicator layoutId="dapodik-tanah-bangunan-tab" />}
                  <span className="relative z-10">{t.label}</span>
                </button>
              );
            })}
          </div>
        }
      />

      {orphanBangunanCount > 0 && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            Ditemukan <strong>{orphanBangunanCount} bangunan</strong> yang belum tertaut ke bidang tanah induk.
          </span>
        </div>
      )}

      {locked && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2.5">
          <Lock className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            Penambahan, perubahan, dan penghapusan pada Menu Tanah & Bangunan sedang dikunci. Anda dapat membukanya di menu{' '}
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
              <DapodikFormField label="No. Sertifikat / Dokumen">
                <input className={DAPODIK_INPUT_CLS} value={tanahForm.no_sertifikat} onChange={(e) => setTanahForm({ ...tanahForm, no_sertifikat: e.target.value })} />
              </DapodikFormField>
              <DapodikFormField label="Lokasi / Alamat Lahan">
                <input className={DAPODIK_INPUT_CLS} value={tanahForm.lokasi || ''} onChange={(e) => setTanahForm({ ...tanahForm, lokasi: e.target.value })} />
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
              <DapodikFormField label="Bidang Tanah Induk" required>
                <select
                  required
                  className={DAPODIK_INPUT_CLS}
                  value={bangunanForm.tanah_id}
                  onChange={(e) => setBangunanForm({ ...bangunanForm, tanah_id: e.target.value })}
                >
                  <option value="">-- Pilih Bidang Tanah --</option>
                  {tanah.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nama} ({t.luas} m²)
                    </option>
                  ))}
                </select>
              </DapodikFormField>
              <DapodikFormField label="Kode Bangunan" required>
                <input required className={DAPODIK_INPUT_CLS} value={bangunanForm.kode} onChange={(e) => setBangunanForm({ ...bangunanForm, kode: e.target.value })} />
              </DapodikFormField>
              <DapodikFormField label="Nama Bangunan" required>
                <input required className={DAPODIK_INPUT_CLS} value={bangunanForm.nama} onChange={(e) => setBangunanForm({ ...bangunanForm, nama: e.target.value })} />
              </DapodikFormField>
              <DapodikFormField label="Jenis Bangunan">
                <input className={DAPODIK_INPUT_CLS} value={bangunanForm.jenis || ''} onChange={(e) => setBangunanForm({ ...bangunanForm, jenis: e.target.value })} />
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
              <DapodikFormField label="Riwayat Perbaikan">
                <input className={DAPODIK_INPUT_CLS} placeholder="Contoh: Rehab atap 2024" value={bangunanForm.riwayat_perbaikan || ''} onChange={(e) => setBangunanForm({ ...bangunanForm, riwayat_perbaikan: e.target.value })} />
              </DapodikFormField>
            </div>
          )}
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

interface RuangProps {
  ruang: DapodikRuangItem[];
  bangunan?: DapodikBangunanItem[];
  onAdd: (item: Omit<DapodikRuangItem, 'id'>) => void;
  onUpdate: (id: string, patch: Partial<DapodikRuangItem>) => void;
  onDelete: (id: string) => void;
}

export const DapodikRuangPage: React.FC<RuangProps> = ({ ruang, bangunan = [], onAdd, onUpdate, onDelete }) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<DapodikRuangItem, 'id'>>({
    kode: '',
    nama: '',
    jenis: 'Ruang Teori/Kelas',
    bangunan: bangunan[0]?.nama || '',
    bangunan_id: bangunan[0]?.id || '',
    lantai: 1,
    luas: 56,
    panjang: 8,
    lebar: 7,
    kapasitas: 28,
    kondisi: 'Baik',
    status_penggunaan: 'Digunakan',
  });

  const bangunanById = useMemo(() => new Map(bangunan.map((b) => [b.id, b])), [bangunan]);
  const bangunanByName = useMemo(
    () => new Map(bangunan.map((b) => [b.nama.trim().toLowerCase(), b])),
    [bangunan],
  );
  const orphanRuangCount = ruang.filter(
    (r) =>
      !(r.bangunan_id && bangunanById.has(r.bangunan_id)) &&
      !(r.bangunan && bangunanByName.has(r.bangunan.trim().toLowerCase())),
  ).length;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const matched = form.bangunan_id ? bangunanById.get(form.bangunan_id) : undefined;
    const payload = {
      ...form,
      bangunan: matched ? matched.nama : form.bangunan,
    };
    if (editingId) onUpdate(editingId, payload);
    else onAdd(payload);
    setModalOpen(false);
  };

  const columns: DapodikTableColumn<DapodikRuangItem>[] = [
    { key: 'kode', label: 'Kode', render: (r) => <span className="font-mono text-[11px]">{r.kode || '-'}</span> },
    { key: 'nama', label: 'Nama Ruang', render: (r) => <span className="font-semibold text-slate-900">{r.nama}</span> },
    { key: 'jenis', label: 'Jenis Prasarana' },
    {
      key: 'bangunan',
      label: 'Bangunan Induk',
      render: (r) => {
        const linked =
          (r.bangunan_id && bangunanById.get(r.bangunan_id)) ||
          bangunanByName.get((r.bangunan || '').trim().toLowerCase());
        return linked ? (
          <span>{linked.nama}</span>
        ) : (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800 text-[10px] font-bold">
            <AlertTriangle className="w-3 h-3" /> {r.bangunan || 'Belum tertaut'}
          </span>
        );
      },
    },
    { key: 'luas', label: 'Luas (m²)', align: 'right' },
    { key: 'kapasitas', label: 'Kap.', align: 'center' },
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
              const linked =
                (r.bangunan_id && bangunanById.get(r.bangunan_id)) ||
                bangunanByName.get((r.bangunan || '').trim().toLowerCase());
              setForm({
                kode: r.kode || '',
                nama: r.nama,
                jenis: r.jenis,
                bangunan: r.bangunan,
                bangunan_id: linked?.id || r.bangunan_id || '',
                lantai: r.lantai,
                luas: r.luas,
                panjang: r.panjang || 0,
                lebar: r.lebar || 0,
                kapasitas: r.kapasitas,
                kondisi: r.kondisi,
                status_penggunaan: r.status_penggunaan || 'Digunakan',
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
        title="Data Ruang"
        description="Ruang kelas, kepala sekolah, guru, perpustakaan, UKS, toilet, gudang, ibadah & lainnya"
        icon={Home}
      />

      {orphanRuangCount > 0 && bangunan.length > 0 && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            Ditemukan <strong>{orphanRuangCount} ruangan</strong> belum tertaut ke bangunan induk yang valid.
          </span>
        </div>
      )}

      <DapodikDataTable
        columns={columns}
        rows={ruang}
        onAdd={() => {
          setEditingId(null);
          setForm({
            kode: '',
            nama: '',
            jenis: 'Ruang Teori/Kelas',
            bangunan: bangunan[0]?.nama || '',
            bangunan_id: bangunan[0]?.id || '',
            lantai: 1,
            luas: 56,
            panjang: 8,
            lebar: 7,
            kapasitas: 28,
            kondisi: 'Baik',
            status_penggunaan: 'Digunakan',
          });
          setModalOpen(true);
        }}
        addLabel="Tambah Ruang"
        exportFilename="ruang_dapodik.csv"
        emptyText="Belum ada data ruang."
      />

      <DapodikModal open={modalOpen} onClose={() => setModalOpen(false)} title={editingId ? 'Ubah Ruang' : 'Tambah Ruang'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <DapodikFormField label="Kode Ruang">
              <input className={DAPODIK_INPUT_CLS} placeholder="Contoh: R-1A" value={form.kode || ''} onChange={(e) => setForm({ ...form, kode: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Nama Ruang" required>
              <input required className={DAPODIK_INPUT_CLS} value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Jenis Ruang">
              <select className={DAPODIK_INPUT_CLS} value={form.jenis} onChange={(e) => setForm({ ...form, jenis: e.target.value })}>
                <option>Ruang Teori/Kelas</option>
                <option>Ruang Kepala Sekolah</option>
                <option>Ruang Guru</option>
                <option>Ruang Perpustakaan</option>
                <option>Ruang UKS</option>
                <option>Lab Komputer</option>
                <option>Lab IPA</option>
                <option>Toilet / Jamban</option>
                <option>Gudang</option>
                <option>Tempat Ibadah / Mushola</option>
                <option>Ruang Administrasi / TU</option>
                <option>Ruang Aula</option>
              </select>
            </DapodikFormField>
            <DapodikFormField label="Bangunan Induk">
              {bangunan.length > 0 ? (
                <select
                  className={DAPODIK_INPUT_CLS}
                  value={form.bangunan_id || ''}
                  onChange={(e) => {
                    const b = bangunanById.get(e.target.value);
                    setForm({ ...form, bangunan_id: e.target.value, bangunan: b?.nama || form.bangunan });
                  }}
                >
                  <option value="">-- Pilih Bangunan --</option>
                  {bangunan.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.kode} — {b.nama}
                    </option>
                  ))}
                </select>
              ) : (
                <input className={DAPODIK_INPUT_CLS} value={form.bangunan} onChange={(e) => setForm({ ...form, bangunan: e.target.value })} />
              )}
            </DapodikFormField>
            <DapodikFormField label="Panjang (m)">
              <input type="number" step="0.1" className={DAPODIK_INPUT_CLS} value={form.panjang || 0} onChange={(e) => setForm({ ...form, panjang: Number(e.target.value) })} />
            </DapodikFormField>
            <DapodikFormField label="Lebar (m)">
              <input type="number" step="0.1" className={DAPODIK_INPUT_CLS} value={form.lebar || 0} onChange={(e) => setForm({ ...form, lebar: Number(e.target.value) })} />
            </DapodikFormField>
            <DapodikFormField label="Luas (m²)">
              <input type="number" className={DAPODIK_INPUT_CLS} value={form.luas} onChange={(e) => setForm({ ...form, luas: Number(e.target.value) })} />
            </DapodikFormField>
            <DapodikFormField label="Lantai Ke-">
              <input type="number" className={DAPODIK_INPUT_CLS} value={form.lantai} onChange={(e) => setForm({ ...form, lantai: Number(e.target.value) })} />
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
            <DapodikFormField label="Status Penggunaan">
              <select className={DAPODIK_INPUT_CLS} value={form.status_penggunaan || 'Digunakan'} onChange={(e) => setForm({ ...form, status_penggunaan: e.target.value })}>
                <option>Digunakan</option>
                <option>Cadangan</option>
                <option>Perbaikan</option>
                <option>Tidak Digunakan</option>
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

interface SaranaProps {
  sarana: DapodikSaranaItem[];
  ruang?: DapodikRuangItem[];
  onAdd: (item: Omit<DapodikSaranaItem, 'id'>) => void;
  onUpdate: (id: string, patch: Partial<DapodikSaranaItem>) => void;
  onDelete: (id: string) => void;
}

export const DapodikAlatAngkutanBukuPage: React.FC<SaranaProps> = ({
  sarana,
  ruang = [],
  onAdd,
  onUpdate,
  onDelete,
}) => {
  const [kat, setKat] = useState<'Semua' | DapodikSaranaKategori>('Semua');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<DapodikSaranaItem, 'id'>>({
    kategori: 'Alat',
    kode_referensi: '',
    nama: '',
    jenis: '',
    ruang: ruang[0]?.nama || '',
    ruang_id: ruang[0]?.id || '',
    jumlah: 1,
    layak: 1,
    tahun_pengadaan: new Date().getFullYear(),
    kondisi: 'Baik',
    sumber: 'BOS Reguler',
    isbn: '',
    mapel: '',
    tingkat_kelas: '',
    kurikulum: '',
  });

  const ruangById = useMemo(() => new Map(ruang.map((r) => [r.id, r])), [ruang]);
  const ruangByName = useMemo(
    () => new Map(ruang.map((r) => [r.nama.trim().toLowerCase(), r])),
    [ruang],
  );
  const orphanSaranaCount = sarana.filter(
    (s) =>
      !(s.ruang_id && ruangById.has(s.ruang_id)) &&
      !(s.ruang && ruangByName.has(s.ruang.trim().toLowerCase())),
  ).length;

  const rows = kat === 'Semua' ? sarana : sarana.filter((s) => s.kategori === kat);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const matched = form.ruang_id ? ruangById.get(form.ruang_id) : undefined;
    const payload = {
      ...form,
      ruang: matched ? matched.nama : form.ruang,
    };
    if (editingId) onUpdate(editingId, payload);
    else onAdd(payload);
    setModalOpen(false);
  };

  const columns: DapodikTableColumn<DapodikSaranaItem>[] = [
    { key: 'kategori', label: 'Kategori', render: (r) => <DapodikStatusBadge tone="neutral">{r.kategori}</DapodikStatusBadge> },
    {
      key: 'nama',
      label: 'Nama Alat / Angkutan / Buku',
      render: (r) => (
        <div>
          <div className="font-semibold text-slate-900">{r.nama}</div>
          {r.isbn && <div className="text-[10px] text-slate-500 font-mono">ISBN: {r.isbn}</div>}
        </div>
      ),
    },
    { key: 'jenis', label: 'Jenis' },
    {
      key: 'ruang',
      label: 'Ruang Penyimpanan',
      render: (r) => {
        const linked =
          (r.ruang_id && ruangById.get(r.ruang_id)) ||
          ruangByName.get((r.ruang || '').trim().toLowerCase());
        return linked ? (
          <span>{linked.nama}</span>
        ) : (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800 text-[10px] font-bold">
            <AlertTriangle className="w-3 h-3" /> {r.ruang || 'Belum tertaut'}
          </span>
        );
      },
    },
    { key: 'jumlah', label: 'Jml', align: 'center' },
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
              const linked =
                (r.ruang_id && ruangById.get(r.ruang_id)) ||
                ruangByName.get((r.ruang || '').trim().toLowerCase());
              setForm({
                kategori: r.kategori,
                kode_referensi: r.kode_referensi || '',
                nama: r.nama,
                jenis: r.jenis,
                ruang: r.ruang,
                ruang_id: linked?.id || r.ruang_id || '',
                jumlah: r.jumlah,
                layak: r.layak,
                tahun_pengadaan: r.tahun_pengadaan || new Date().getFullYear(),
                kondisi: r.kondisi || 'Baik',
                sumber: r.sumber,
                isbn: r.isbn || '',
                mapel: r.mapel || '',
                tingkat_kelas: r.tingkat_kelas || '',
                kurikulum: r.kurikulum || '',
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
        title="Alat, Angkutan & Buku"
        description="Tertaut ke Ruang penyimpanan (Tanah → Bangunan → Ruangan → Peralatan/Buku)"
        icon={Package}
        footer={
          <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100/90 border border-slate-200/80 rounded-xl">
            {(['Semua', 'Alat', 'Angkutan', 'Buku'] as const).map((k) => {
              const active = kat === k;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => setKat(k)}
                  className={`relative px-3.5 py-1.5 rounded-lg text-xs cursor-pointer transition-colors ${
                    active ? 'text-slate-900 font-semibold' : 'text-slate-600 font-medium hover:text-slate-900'
                  }`}
                >
                  {active && <SlidingTabIndicator layoutId="dapodik-sarana-kat-tab" />}
                  <span className="relative z-10">{k}</span>
                </button>
              );
            })}
          </div>
        }
      />

      {orphanSaranaCount > 0 && ruang.length > 0 && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            Ditemukan <strong>{orphanSaranaCount} sarana/buku</strong> belum tertaut ke ruangan yang valid.
          </span>
        </div>
      )}

      <DapodikDataTable
        columns={columns}
        rows={rows}
        onAdd={() => {
          setEditingId(null);
          setForm({
            kategori: kat === 'Semua' ? 'Alat' : kat,
            kode_referensi: '',
            nama: '',
            jenis: '',
            ruang: ruang[0]?.nama || '',
            ruang_id: ruang[0]?.id || '',
            jumlah: 1,
            layak: 1,
            tahun_pengadaan: new Date().getFullYear(),
            kondisi: 'Baik',
            sumber: 'BOS Reguler',
            isbn: '',
            mapel: '',
            tingkat_kelas: '',
            kurikulum: '',
          });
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
              <select className={DAPODIK_SELECT_CLS} value={form.kategori} onChange={(e) => setForm({ ...form, kategori: e.target.value as DapodikSaranaKategori })}>
                <option value="Alat">Alat</option>
                <option value="Angkutan">Angkutan</option>
                <option value="Buku">Buku</option>
              </select>
            </DapodikFormField>
            <DapodikFormField label="Kode Referensi">
              <input className={DAPODIK_INPUT_CLS} placeholder="Opsional" value={form.kode_referensi || ''} onChange={(e) => setForm({ ...form, kode_referensi: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Jenis Alat / Barang" required>
              <input required className={DAPODIK_INPUT_CLS} placeholder="Contoh: Komputer / Buku Teks" value={form.jenis} onChange={(e) => setForm({ ...form, jenis: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Nama / Judul" required>
              <input required className={DAPODIK_INPUT_CLS} value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Ruang Penyimpanan">
              {ruang.length > 0 ? (
                <select
                  className={DAPODIK_INPUT_CLS}
                  value={form.ruang_id || ''}
                  onChange={(e) => {
                    const r = ruangById.get(e.target.value);
                    setForm({ ...form, ruang_id: e.target.value, ruang: r?.nama || form.ruang });
                  }}
                >
                  <option value="">-- Pilih Ruang --</option>
                  {ruang.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.nama} ({r.bangunan})
                    </option>
                  ))}
                </select>
              ) : (
                <input className={DAPODIK_INPUT_CLS} value={form.ruang} onChange={(e) => setForm({ ...form, ruang: e.target.value })} />
              )}
            </DapodikFormField>
            <DapodikFormField label="Tahun Pengadaan">
              <input type="number" className={DAPODIK_INPUT_CLS} value={form.tahun_pengadaan || ''} onChange={(e) => setForm({ ...form, tahun_pengadaan: Number(e.target.value) })} />
            </DapodikFormField>
            <DapodikFormField label="Jumlah Total">
              <input type="number" className={DAPODIK_INPUT_CLS} value={form.jumlah} onChange={(e) => setForm({ ...form, jumlah: Number(e.target.value) })} />
            </DapodikFormField>
            <DapodikFormField label="Jumlah Laik Pakai">
              <input type="number" className={DAPODIK_INPUT_CLS} value={form.layak} onChange={(e) => setForm({ ...form, layak: Number(e.target.value) })} />
            </DapodikFormField>
            <DapodikFormField label="Kondisi">
              <select className={DAPODIK_INPUT_CLS} value={form.kondisi || 'Baik'} onChange={(e) => setForm({ ...form, kondisi: e.target.value as DapodikKondisi })}>
                <option value="Baik">Baik</option>
                <option value="Rusak Ringan">Rusak Ringan</option>
                <option value="Rusak Sedang">Rusak Sedang</option>
                <option value="Rusak Berat">Rusak Berat</option>
              </select>
            </DapodikFormField>
            <DapodikFormField label="Sumber Pengadaan / Dana">
              <input className={DAPODIK_INPUT_CLS} value={form.sumber} onChange={(e) => setForm({ ...form, sumber: e.target.value })} />
            </DapodikFormField>
            {form.kategori === 'Buku' && (
              <>
                <DapodikFormField label="ISBN (opsional)">
                  <input className={DAPODIK_INPUT_CLS} value={form.isbn || ''} onChange={(e) => setForm({ ...form, isbn: e.target.value })} />
                </DapodikFormField>
                <DapodikFormField label="Mata Pelajaran">
                  <input className={DAPODIK_INPUT_CLS} value={form.mapel || ''} onChange={(e) => setForm({ ...form, mapel: e.target.value })} />
                </DapodikFormField>
                <DapodikFormField label="Tingkat Kelas">
                  <input className={DAPODIK_INPUT_CLS} placeholder="Contoh: Kelas 4" value={form.tingkat_kelas || ''} onChange={(e) => setForm({ ...form, tingkat_kelas: e.target.value })} />
                </DapodikFormField>
                <DapodikFormField label="Kurikulum">
                  <input className={DAPODIK_INPUT_CLS} value={form.kurikulum || ''} onChange={(e) => setForm({ ...form, kurikulum: e.target.value })} />
                </DapodikFormField>
              </>
            )}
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
