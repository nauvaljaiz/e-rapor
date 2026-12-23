import React, { useState } from 'react';
import { Edit3, Plus, Trash2, Trophy, Users } from 'lucide-react';
import type { Student } from '../../../types/rapor';
import type { DapodikEkskulMasterItem, DapodikEkskulPrestasi, DapodikPtkItem } from '../../../types/dapodik';
import { countActiveEkskulMembers } from '../../../utils/dapodikSync';
import { DapodikFormField, DAPODIK_INPUT_CLS, DAPODIK_SELECT_CLS } from '../../../shared/components/FormField';
import { DapodikModal } from '../../../shared/components/Modal';
import {
  DAPODIK_BTN_PRIMARY,
  DAPODIK_BTN_SECONDARY,
  DAPODIK_CARD_CLS,
  DapodikPageHeader,
  DapodikStatusBadge,
} from '../../../shared/components/PageHeader';

interface DapodikEkskulPageProps {
  ekskulMaster: DapodikEkskulMasterItem[];
  ptk: DapodikPtkItem[];
  students: Student[];
  onAdd: (item: Omit<DapodikEkskulMasterItem, 'id'>) => void;
  onUpdate: (id: string, patch: Partial<DapodikEkskulMasterItem>) => void;
  onDelete: (id: string) => void;
}

export const DapodikEkskulPage: React.FC<DapodikEkskulPageProps> = ({
  ekskulMaster,
  ptk,
  students,
  onAdd,
  onUpdate,
  onDelete,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedForMembers, setSelectedForMembers] = useState<DapodikEkskulMasterItem | null>(null);
  const [form, setForm] = useState<Omit<DapodikEkskulMasterItem, 'id'>>({
    nama: '',
    kategori: 'Pilihan',
    pembina_nama: ptk[0]?.nama || '',
    jadwal: 'Jumat, 14:00 - 15:30',
    ruang: 'Lapangan Sekolah',
    anggota_ids: [],
    prestasi: [],
    status: 'Aktif',
  });
  const [prestasiDraft, setPrestasiDraft] = useState<Omit<DapodikEkskulPrestasi, 'id'>>({
    judul: '',
    tingkat: 'Kecamatan',
    tahun: '2026',
    peringkat: 'Juara 1',
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingId) onUpdate(editingId, form);
    else onAdd(form);
    setModalOpen(false);
  };

  const toggleMember = (ekskul: DapodikEkskulMasterItem, studentId: string) => {
    const exists = ekskul.anggota_ids.includes(studentId);
    const nextIds = exists
      ? ekskul.anggota_ids.filter((id) => id !== studentId)
      : [...ekskul.anggota_ids, studentId];
    onUpdate(ekskul.id, { anggota_ids: nextIds });
    setSelectedForMembers({ ...ekskul, anggota_ids: nextIds });
  };

  const addPrestasi = (ekskul: DapodikEkskulMasterItem) => {
    if (!prestasiDraft.judul.trim()) return;
    const next = [...ekskul.prestasi, { ...prestasiDraft, id: `ep-${Date.now()}` }];
    onUpdate(ekskul.id, { prestasi: next });
    setSelectedForMembers({ ...ekskul, prestasi: next });
    setPrestasiDraft({ judul: '', tingkat: 'Kecamatan', tahun: '2026', peringkat: 'Juara 1' });
  };

  return (
    <div className="space-y-4">
      <DapodikPageHeader
        title="Ekstrakurikuler"
        description="Terpisah dari pembelajaran intrakurikuler — kelola pembina, jadwal, ruang, anggota siswa, dan prestasi"
        icon={Trophy}
        actions={
          <button
            type="button"
            onClick={() => {
              setEditingId(null);
              setForm({
                nama: '',
                kategori: 'Pilihan',
                pembina_nama: ptk[0]?.nama || '',
                jadwal: 'Jumat, 14:00 - 15:30',
                ruang: 'Lapangan Sekolah',
                anggota_ids: [],
                prestasi: [],
                status: 'Aktif',
              });
              setModalOpen(true);
            }}
            className={DAPODIK_BTN_PRIMARY}
          >
            <Plus className="w-4 h-4" /> Tambah Ekstrakurikuler
          </button>
        }
      />

      {ekskulMaster.length === 0 ? (
        <div className="bg-white rounded-xl border border-dashed border-slate-300 p-10 text-center text-xs text-slate-500">
          Belum ada kegiatan ekstrakurikuler yang terdaftar.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {ekskulMaster.map((item) => (
            <div key={item.id} className={`${DAPODIK_CARD_CLS} p-5 flex flex-col justify-between gap-4`}>
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{item.nama}</h3>
                    <div className="mt-1">
                      <DapodikStatusBadge tone="sky">{item.kategori}</DapodikStatusBadge>
                    </div>
                  </div>
                  <DapodikStatusBadge tone={item.status === 'Aktif' ? 'emerald' : 'neutral'}>
                    {item.status}
                  </DapodikStatusBadge>
                </div>
                <div className="text-xs text-slate-600 space-y-1">
                  <div>Pembina: <strong className="text-slate-900">{item.pembina_nama || '-'}</strong></div>
                  <div>Jadwal: {item.jadwal}</div>
                  <div>Ruang / Lokasi: {item.ruang || '-'}</div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedForMembers(item)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5" /> {countActiveEkskulMembers(item, students)} Anggota · {item.prestasi.length} Prestasi
                </button>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(item.id);
                      setForm({
                        nama: item.nama,
                        kategori: item.kategori,
                        pembina_ptk_id: item.pembina_ptk_id,
                        pembina_nama: item.pembina_nama,
                        jadwal: item.jadwal,
                        ruang: item.ruang,
                        anggota_ids: item.anggota_ids,
                        prestasi: item.prestasi,
                        status: item.status,
                      });
                      setModalOpen(true);
                    }}
                    className="p-1.5 rounded-lg text-sky-700 hover:bg-sky-50 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(item.id)}
                    className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <DapodikModal open={modalOpen} onClose={() => setModalOpen(false)} title={editingId ? 'Ubah Ekstrakurikuler' : 'Tambah Ekstrakurikuler'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <DapodikFormField label="Nama Ekstrakurikuler" required>
              <input required className={DAPODIK_INPUT_CLS} value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Kategori">
              <select className={DAPODIK_SELECT_CLS} value={form.kategori} onChange={(e) => setForm({ ...form, kategori: e.target.value as 'Wajib' | 'Pilihan' })}>
                <option value="Wajib">Wajib</option>
                <option value="Pilihan">Pilihan</option>
              </select>
            </DapodikFormField>
            <DapodikFormField label="Pembina">
              <input list="eks-pembina" className={DAPODIK_INPUT_CLS} value={form.pembina_nama} onChange={(e) => setForm({ ...form, pembina_nama: e.target.value })} />
              <datalist id="eks-pembina">
                {ptk.map((p) => <option key={p.id} value={p.nama} />)}
              </datalist>
            </DapodikFormField>
            <DapodikFormField label="Jadwal Kegiatan">
              <input className={DAPODIK_INPUT_CLS} value={form.jadwal} onChange={(e) => setForm({ ...form, jadwal: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Ruang / Lokasi">
              <input className={DAPODIK_INPUT_CLS} value={form.ruang} onChange={(e) => setForm({ ...form, ruang: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Status">
              <select className={DAPODIK_SELECT_CLS} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as 'Aktif' | 'Non-Aktif' })}>
                <option value="Aktif">Aktif</option>
                <option value="Non-Aktif">Non-Aktif</option>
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

      <DapodikModal
        open={Boolean(selectedForMembers)}
        onClose={() => setSelectedForMembers(null)}
        title={`Anggota & Prestasi — ${selectedForMembers?.nama || ''}`}
        size="lg"
      >
        {selectedForMembers && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-slate-900">Pilih Anggota Siswa ({countActiveEkskulMembers(selectedForMembers, students)})</h4>
              <div className="border border-slate-200 rounded-xl max-h-72 overflow-y-auto divide-y divide-slate-100">
                {students.length === 0 ? (
                  <p className="p-4 text-xs text-slate-400 text-center">Belum ada siswa.</p>
                ) : (
                  students.map((s) => {
                    const checked = selectedForMembers.anggota_ids.includes(s.id);
                    return (
                      <label key={s.id} className="flex items-center gap-2.5 px-3 py-2 text-xs hover:bg-slate-50 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleMember(selectedForMembers, s.id)}
                          className="rounded"
                        />
                        <span className="font-semibold text-slate-900">{s.name}</span>
                        <span className="text-[11px] text-slate-500 ml-auto">{s.rombel}</span>
                      </label>
                    );
                  })
                )}
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-bold text-slate-900">Prestasi Kegiatan ({selectedForMembers.prestasi.length})</h4>
              <div className="grid grid-cols-2 gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <input
                  placeholder="Nama Lomba / Prestasi"
                  className={`${DAPODIK_INPUT_CLS} col-span-2`}
                  value={prestasiDraft.judul}
                  onChange={(e) => setPrestasiDraft({ ...prestasiDraft, judul: e.target.value })}
                />
                <input
                  placeholder="Tingkat"
                  className={DAPODIK_INPUT_CLS}
                  value={prestasiDraft.tingkat}
                  onChange={(e) => setPrestasiDraft({ ...prestasiDraft, tingkat: e.target.value })}
                />
                <input
                  placeholder="Peringkat"
                  className={DAPODIK_INPUT_CLS}
                  value={prestasiDraft.peringkat}
                  onChange={(e) => setPrestasiDraft({ ...prestasiDraft, peringkat: e.target.value })}
                />
                <button
                  type="button"
                  onClick={() => addPrestasi(selectedForMembers)}
                  className={`col-span-2 ${DAPODIK_BTN_PRIMARY}`}
                >
                  <Plus className="w-3.5 h-3.5" /> Tambah Prestasi
                </button>
              </div>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {selectedForMembers.prestasi.map((pr) => (
                  <div key={pr.id} className="p-2.5 rounded-lg border border-slate-200 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold text-slate-900">{pr.judul}</div>
                      <div className="text-[11px] text-slate-500">{pr.peringkat} · {pr.tingkat} ({pr.tahun})</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const next = selectedForMembers.prestasi.filter((x) => x.id !== pr.id);
                        onUpdate(selectedForMembers.id, { prestasi: next });
                        setSelectedForMembers({ ...selectedForMembers, prestasi: next });
                      }}
                      className="text-rose-600 p-1 hover:bg-rose-50 rounded cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </DapodikModal>
    </div>
  );
};
