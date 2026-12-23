import React, { useState } from 'react';
import { BookOpen, Edit3, Layers, Plus, Trash2 } from 'lucide-react';
import type { DapodikKurikulumItem, DapodikKurikulumMapelItem } from '../../../types/dapodik';
import { DapodikFormField, DAPODIK_INPUT_CLS, DAPODIK_SELECT_CLS } from '../../../shared/components/FormField';
import { DapodikModal } from '../../../shared/components/Modal';
import {
  DAPODIK_BTN_PRIMARY,
  DAPODIK_BTN_SECONDARY,
  DAPODIK_CARD_CLS,
  DapodikPageHeader,
  DapodikStatusBadge,
} from '../../../shared/components/PageHeader';

interface DapodikKurikulumPageProps {
  kurikulum: DapodikKurikulumItem[];
  onAdd: (item: Omit<DapodikKurikulumItem, 'id'>) => void;
  onUpdate: (id: string, patch: Partial<DapodikKurikulumItem>) => void;
  onDelete: (id: string) => void;
}

export const DapodikKurikulumPage: React.FC<DapodikKurikulumPageProps> = ({
  kurikulum,
  onAdd,
  onUpdate,
  onDelete,
}) => {
  const [selectedId, setSelectedId] = useState<string>(kurikulum[0]?.id || '');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<DapodikKurikulumItem, 'id'>>({
    nama: '',
    versi: '2026/2027',
    jenjang: 'SD',
    tingkat_berlaku: 'Kelas 1 - 6',
    tahun_penggunaan: '2026',
    status: 'Aktif',
    sumber_referensi: 'Kemendikdasmen (BSKAP / Dapodik v2027)',
    mata_pelajaran: [],
  });
  const [mapelDraft, setMapelDraft] = useState<Omit<DapodikKurikulumMapelItem, 'id'>>({
    kode_mapel: '',
    nama_mapel: '',
    kelompok: 'Wajib',
    alokasi_jp: 4,
    tingkat: '1 - 6',
    status: 'Aktif',
  });

  const activeKurikulum = kurikulum.find((k) => k.id === selectedId) || kurikulum[0];

  const handleSaveKurikulum = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingId) {
      onUpdate(editingId, form);
    } else {
      onAdd(form);
    }
    setModalOpen(false);
  };

  const handleAddMapel = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeKurikulum || !mapelDraft.nama_mapel.trim()) return;
    const nextMapel: DapodikKurikulumMapelItem = {
      ...mapelDraft,
      id: `km-${Date.now()}`,
      kode_mapel: mapelDraft.kode_mapel.trim().toUpperCase() || 'MAPEL',
    };
    onUpdate(activeKurikulum.id, {
      mata_pelajaran: [...activeKurikulum.mata_pelajaran, nextMapel],
    });
    setMapelDraft({
      kode_mapel: '',
      nama_mapel: '',
      kelompok: 'Wajib',
      alokasi_jp: 4,
      tingkat: '1 - 6',
      status: 'Aktif',
    });
  };

  const handleDeleteMapel = (mapelId: string) => {
    if (!activeKurikulum) return;
    onUpdate(activeKurikulum.id, {
      mata_pelajaran: activeKurikulum.mata_pelajaran.filter((m) => m.id !== mapelId),
    });
  };

  return (
    <div className="space-y-4">
      <DapodikPageHeader
        title="Master Kurikulum"
        description="Struktur kurikulum, versi, kelompok mata pelajaran, muatan lokal, dan alokasi JP"
        icon={Layers}
        actions={
          <button
            type="button"
            onClick={() => {
              setEditingId(null);
              setForm({
                nama: '',
                versi: '2026/2027',
                jenjang: 'SD',
                tingkat_berlaku: 'Kelas 1 - 6',
                tahun_penggunaan: '2026',
                status: 'Aktif',
                sumber_referensi: 'Kemendikdasmen (BSKAP / Dapodik v2027)',
                mata_pelajaran: [],
              });
              setModalOpen(true);
            }}
            className={DAPODIK_BTN_PRIMARY}
          >
            <Plus className="w-4 h-4" /> Tambah Kurikulum
          </button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="space-y-2.5">
          {kurikulum.length === 0 ? (
            <div className="bg-white rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-400">
              Belum ada master kurikulum.
            </div>
          ) : (
            kurikulum.map((k) => {
              const selected = activeKurikulum?.id === k.id;
              return (
                <div
                  key={k.id}
                  onClick={() => setSelectedId(k.id)}
                  className={`p-4 rounded-xl border cursor-pointer transition-colors ${
                    selected
                      ? 'bg-sky-50 border-sky-300 text-slate-900'
                      : 'bg-white text-slate-900 border-slate-200 hover:border-slate-300 hover:bg-slate-50/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm text-slate-900">{k.nama}</div>
                      <div className="text-[11px] mt-0.5 text-slate-500">
                        {k.jenjang} · {k.tingkat_berlaku} · Versi {k.versi}
                      </div>
                    </div>
                    <DapodikStatusBadge tone={k.status === 'Aktif' ? 'emerald' : 'neutral'}>
                      {k.status}
                    </DapodikStatusBadge>
                  </div>
                  <div
                    className={`mt-3 pt-2 border-t flex items-center justify-between text-[11px] text-slate-500 ${
                      selected ? 'border-sky-200/80' : 'border-slate-100'
                    }`}
                  >
                    <span className="tabular-nums">{k.mata_pelajaran.length} mata pelajaran</span>
                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(k.id);
                          setForm({
                            nama: k.nama,
                            versi: k.versi,
                            jenjang: k.jenjang,
                            tingkat_berlaku: k.tingkat_berlaku,
                            tahun_penggunaan: k.tahun_penggunaan,
                            status: k.status,
                            sumber_referensi: k.sumber_referensi,
                            mata_pelajaran: k.mata_pelajaran,
                          });
                          setModalOpen(true);
                        }}
                        className="p-1.5 rounded-lg hover:bg-sky-100 text-sky-800 cursor-pointer"
                        aria-label={`Ubah kurikulum ${k.nama}`}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(k.id)}
                        className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-600 cursor-pointer"
                        aria-label={`Hapus kurikulum ${k.nama}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className={`lg:col-span-2 ${DAPODIK_CARD_CLS} p-5 space-y-4`}>
          {!activeKurikulum ? (
            <p className="text-xs text-slate-400 text-center py-10">Pilih atau tambah kurikulum untuk mengelola mata pelajaran.</p>
          ) : (
            <>
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-sky-700" />
                  Struktur Mata Pelajaran — {activeKurikulum.nama}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Sumber: {activeKurikulum.sumber_referensi} · Tahun penggunaan {activeKurikulum.tahun_penggunaan}
                </p>
              </div>

              <form onSubmit={handleAddMapel} className="grid grid-cols-1 sm:grid-cols-6 gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <input
                  required
                  placeholder="Kode"
                  className={DAPODIK_INPUT_CLS}
                  value={mapelDraft.kode_mapel}
                  onChange={(e) => setMapelDraft({ ...mapelDraft, kode_mapel: e.target.value })}
                />
                <input
                  required
                  placeholder="Nama Mata Pelajaran"
                  className={`${DAPODIK_INPUT_CLS} sm:col-span-2`}
                  value={mapelDraft.nama_mapel}
                  onChange={(e) => setMapelDraft({ ...mapelDraft, nama_mapel: e.target.value })}
                />
                <select
                  className={DAPODIK_SELECT_CLS}
                  value={mapelDraft.kelompok}
                  onChange={(e) =>
                    setMapelDraft({
                      ...mapelDraft,
                      kelompok: e.target.value as DapodikKurikulumMapelItem['kelompok'],
                    })
                  }
                >
                  <option value="Wajib">Wajib</option>
                  <option value="Muatan Lokal">Muatan Lokal</option>
                  <option value="Kokurikuler / P5">Kokurikuler / P5</option>
                  <option value="Pilihan">Pilihan</option>
                </select>
                <input
                  type="number"
                  min={1}
                  placeholder="JP"
                  className={DAPODIK_INPUT_CLS}
                  value={mapelDraft.alokasi_jp}
                  onChange={(e) => setMapelDraft({ ...mapelDraft, alokasi_jp: Number(e.target.value) })}
                />
                <button type="submit" className={DAPODIK_BTN_PRIMARY}>
                  <Plus className="w-3.5 h-3.5" /> Mapel
                </button>
              </form>

              <div className="border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">Kode</th>
                      <th className="py-2.5 px-3">Mata Pelajaran</th>
                      <th className="py-2.5 px-3">Kelompok</th>
                      <th className="py-2.5 px-3 text-center">Tingkat</th>
                      <th className="py-2.5 px-3 text-center">JP</th>
                      <th className="py-2.5 px-3 text-center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeKurikulum.mata_pelajaran.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-6 text-center text-slate-400">
                          Belum ada mata pelajaran pada kurikulum ini.
                        </td>
                      </tr>
                    ) : (
                      activeKurikulum.mata_pelajaran.map((m) => (
                        <tr key={m.id}>
                          <td className="py-2 px-3 font-mono font-bold text-slate-700">{m.kode_mapel}</td>
                          <td className="py-2 px-3 font-semibold text-slate-900">{m.nama_mapel}</td>
                          <td className="py-2 px-3">
                            <DapodikStatusBadge tone="sky">{m.kelompok}</DapodikStatusBadge>
                          </td>
                          <td className="py-2 px-3 text-center">{m.tingkat}</td>
                          <td className="py-2 px-3 text-center tabular-nums font-semibold">{m.alokasi_jp}</td>
                          <td className="py-2 px-3 text-center">
                            <button
                              type="button"
                              onClick={() => handleDeleteMapel(m.id)}
                              className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>

      <DapodikModal open={modalOpen} onClose={() => setModalOpen(false)} title={editingId ? 'Ubah Kurikulum' : 'Tambah Kurikulum'}>
        <form onSubmit={handleSaveKurikulum} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <DapodikFormField label="Nama Kurikulum" required>
              <input required className={DAPODIK_INPUT_CLS} value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Versi">
              <input className={DAPODIK_INPUT_CLS} value={form.versi} onChange={(e) => setForm({ ...form, versi: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Jenjang">
              <select className={DAPODIK_INPUT_CLS} value={form.jenjang} onChange={(e) => setForm({ ...form, jenjang: e.target.value as DapodikKurikulumItem['jenjang'] })}>
                <option value="SD">SD</option>
                <option value="SMP">SMP</option>
                <option value="SMA">SMA</option>
                <option value="SMK">SMK</option>
              </select>
            </DapodikFormField>
            <DapodikFormField label="Tingkat Berlaku">
              <input className={DAPODIK_INPUT_CLS} value={form.tingkat_berlaku} onChange={(e) => setForm({ ...form, tingkat_berlaku: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Tahun Penggunaan">
              <input className={DAPODIK_INPUT_CLS} value={form.tahun_penggunaan} onChange={(e) => setForm({ ...form, tahun_penggunaan: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Status">
              <select className={DAPODIK_INPUT_CLS} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as DapodikKurikulumItem['status'] })}>
                <option value="Aktif">Aktif</option>
                <option value="Transisi">Transisi</option>
                <option value="Arsip">Arsip</option>
              </select>
            </DapodikFormField>
          </div>
          <DapodikFormField label="Sumber Referensi Resmi">
            <input className={DAPODIK_INPUT_CLS} value={form.sumber_referensi} onChange={(e) => setForm({ ...form, sumber_referensi: e.target.value })} />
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
