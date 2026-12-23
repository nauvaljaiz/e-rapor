import React, { useState } from 'react';
import { CalendarDays, Edit3, Trash2 } from 'lucide-react';
import type { Student, SubjectInfo } from '../../types/rapor';
import type { DapodikJadwalItem, DapodikPtkItem } from '../../types/dapodik';
import { getSchoolRombelsFromStudents } from '../../utils/grading';
import { DapodikDataTable, type DapodikTableColumn } from './DapodikDataTable';
import { DapodikFormField, DAPODIK_INPUT_CLS } from './DapodikFormField';
import { DapodikModal } from './DapodikModal';

const HARI = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'] as const;

interface DapodikJadwalPageProps {
  jadwal: DapodikJadwalItem[];
  students: Student[];
  subjects: SubjectInfo[];
  ptk: DapodikPtkItem[];
  onAdd: (item: Omit<DapodikJadwalItem, 'id'>) => void;
  onUpdate: (id: string, patch: Partial<DapodikJadwalItem>) => void;
  onDelete: (id: string) => void;
}

export const DapodikJadwalPage: React.FC<DapodikJadwalPageProps> = ({
  jadwal,
  students,
  subjects,
  ptk,
  onAdd,
  onUpdate,
  onDelete,
}) => {
  const [filterHari, setFilterHari] = useState<'Semua' | DapodikJadwalItem['hari']>('Semua');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<DapodikJadwalItem, 'id'>>({
    hari: 'Senin',
    jam: '07:30 - 09:00',
    rombel: '6A',
    mapel: subjects[0]?.name || '',
    guru: ptk[0]?.nama || '',
    ruang: '',
  });

  const schoolRombels = getSchoolRombelsFromStudents(students);
  const guruList = ptk.filter((p) => p.aktif && p.kategori === 'Guru');
  const rows = filterHari === 'Semua' ? jadwal : jadwal.filter((j) => j.hari === filterHari);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingId) onUpdate(editingId, form);
    else onAdd(form);
    setModalOpen(false);
  };

  const columns: DapodikTableColumn<DapodikJadwalItem>[] = [
    { key: 'hari', label: 'Hari', render: (r) => <span className="font-bold text-slate-900">{r.hari}</span> },
    { key: 'jam', label: 'Jam Pelajaran', render: (r) => <span className="font-mono text-[11px]">{r.jam}</span> },
    {
      key: 'rombel',
      label: 'Rombel',
      align: 'center',
      render: (r) => <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-800 font-bold text-[11px]">{r.rombel}</span>,
    },
    { key: 'mapel', label: 'Mata Pelajaran', render: (r) => <span className="font-semibold">{r.mapel}</span> },
    { key: 'guru', label: 'Guru Pengampu' },
    { key: 'ruang', label: 'Ruang' },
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
                hari: r.hari,
                jam: r.jam,
                rombel: r.rombel,
                mapel: r.mapel,
                guru: r.guru,
                ruang: r.ruang,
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
          <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center">
            <CalendarDays className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Jadwal Pembelajaran</h2>
            <p className="text-xs text-slate-500">Alokasi waktu belajar per hari, ruang, dan guru pengampu</p>
          </div>
        </div>

        <div className="flex flex-wrap rounded-xl bg-slate-100 p-1 gap-1">
          {(['Semua', ...HARI] as const).map((h) => (
            <button
              key={h}
              type="button"
              onClick={() => setFilterHari(h)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                filterHari === h ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {h}
            </button>
          ))}
        </div>
      </div>

      <DapodikDataTable
        columns={columns}
        rows={rows}
        onAdd={() => {
          setEditingId(null);
          setForm({
            hari: filterHari === 'Semua' ? 'Senin' : filterHari,
            jam: '07:30 - 09:00',
            rombel: schoolRombels[0] || '6A',
            mapel: subjects[0]?.name || '',
            guru: guruList[0]?.nama || '',
            ruang: '',
          });
          setModalOpen(true);
        }}
        addLabel="Tambah Jadwal"
        exportFilename="jadwal_dapodik.csv"
        emptyText="Belum ada jadwal pembelajaran."
      />

      <DapodikModal open={modalOpen} onClose={() => setModalOpen(false)} title={editingId ? 'Ubah Jadwal' : 'Tambah Jadwal'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <DapodikFormField label="Hari">
              <select className={DAPODIK_INPUT_CLS} value={form.hari} onChange={(e) => setForm({ ...form, hari: e.target.value as DapodikJadwalItem['hari'] })}>
                {HARI.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </DapodikFormField>
            <DapodikFormField label="Jam Pelajaran" required>
              <input required className={DAPODIK_INPUT_CLS} value={form.jam} onChange={(e) => setForm({ ...form, jam: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Rombel">
              <input list="dapodik-rombel-list" className={DAPODIK_INPUT_CLS} value={form.rombel} onChange={(e) => setForm({ ...form, rombel: e.target.value })} />
              <datalist id="dapodik-rombel-list">
                {schoolRombels.map((r) => (
                  <option key={r} value={r} />
                ))}
              </datalist>
            </DapodikFormField>
            <DapodikFormField label="Mata Pelajaran" required>
              <input required list="dapodik-jadwal-mapel" className={DAPODIK_INPUT_CLS} value={form.mapel} onChange={(e) => setForm({ ...form, mapel: e.target.value })} />
              <datalist id="dapodik-jadwal-mapel">
                {subjects.map((s) => (
                  <option key={s.id} value={s.name} />
                ))}
              </datalist>
            </DapodikFormField>
            <DapodikFormField label="Guru Pengampu">
              <input list="dapodik-jadwal-guru" className={DAPODIK_INPUT_CLS} value={form.guru} onChange={(e) => setForm({ ...form, guru: e.target.value })} />
              <datalist id="dapodik-jadwal-guru">
                {guruList.map((g) => (
                  <option key={g.id} value={g.nama} />
                ))}
              </datalist>
            </DapodikFormField>
            <DapodikFormField label="Ruang">
              <input className={DAPODIK_INPUT_CLS} value={form.ruang} onChange={(e) => setForm({ ...form, ruang: e.target.value })} />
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
