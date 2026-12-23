import React, { useState } from 'react';
import { BookOpen, Edit3, RefreshCw, Trash2 } from 'lucide-react';
import type { SchoolProfile, Student, SubjectInfo } from '../../../types/rapor';
import type {
  DapodikKurikulumItem,
  DapodikPembelajaranItem,
  DapodikPtkItem,
  DapodikRuangItem,
} from '../../../types/dapodik';
import { getSchoolRombelsFromStudents } from '../../../utils/grading';
import { buildPembelajaranFromSubjects } from '../../../utils/dapodikSync';
import { DapodikDataTable, type DapodikTableColumn } from '../../../shared/components/DataTable';
import { DapodikFormField, DAPODIK_INPUT_CLS } from '../../../shared/components/FormField';
import { DapodikModal } from '../../../shared/components/Modal';
import {
  DAPODIK_BTN_PRIMARY,
  DAPODIK_BTN_SECONDARY,
  DAPODIK_BTN_SUBTLE,
  DapodikPageHeader,
  DapodikStatusBadge,
} from '../../../shared/components/PageHeader';

interface DapodikPembelajaranPageProps {
  pembelajaran: DapodikPembelajaranItem[];
  school: SchoolProfile;
  students: Student[];
  subjects: SubjectInfo[];
  ptk: DapodikPtkItem[];
  ruang: DapodikRuangItem[];
  kurikulum: DapodikKurikulumItem[];
  onAdd: (item: Omit<DapodikPembelajaranItem, 'id'>) => void;
  onUpdate: (id: string, patch: Partial<DapodikPembelajaranItem>) => void;
  onDelete: (id: string) => void;
  onSyncFromCatalog: (items: Array<Omit<DapodikPembelajaranItem, 'id'>>) => void;
}

export const DapodikPembelajaranPage: React.FC<DapodikPembelajaranPageProps> = ({
  pembelajaran,
  school,
  students,
  subjects,
  ptk,
  ruang,
  kurikulum,
  onAdd,
  onUpdate,
  onDelete,
  onSyncFromCatalog,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const rombels = getSchoolRombelsFromStudents(students);
  const guruList = ptk.filter((p) => p.aktif && p.kategori === 'Guru');

  const [form, setForm] = useState<Omit<DapodikPembelajaranItem, 'id'>>({
    tahun_ajaran: school.academicYear,
    semester: school.semester,
    rombel: rombels[0] || '1A',
    kode_mapel: '',
    nama_mapel: subjects[0]?.name || '',
    kurikulum: kurikulum[0]?.nama || 'Kurikulum Merdeka',
    guru_nama: guruList[0]?.nama || '',
    ruang: ruang[0]?.nama || '',
    alokasi_jp: 4,
    status: 'Aktif',
  });

  const handleSyncCatalog = () => {
    const toCreate = buildPembelajaranFromSubjects({
      subjects,
      students,
      school,
      ptk,
      ruang,
      kurikulumName: kurikulum[0]?.nama || 'Kurikulum Merdeka',
      existing: pembelajaran,
    });
    onSyncFromCatalog(toCreate);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingId) onUpdate(editingId, form);
    else onAdd(form);
    setModalOpen(false);
  };

  const columns: DapodikTableColumn<DapodikPembelajaranItem>[] = [
    {
      key: 'rombel',
      label: 'Rombel',
      render: (r) => (
        <div>
          <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-800 font-bold text-[11px]">{r.rombel}</span>
          <div className="text-[10px] text-slate-500 mt-0.5">
            {r.tahun_ajaran} · Sem {r.semester}
          </div>
        </div>
      ),
    },
    {
      key: 'nama_mapel',
      label: 'Mata Pelajaran',
      render: (r) => (
        <div>
          <div className="font-semibold text-slate-900">{r.nama_mapel}</div>
          <div className="text-[10px] text-slate-500 font-mono">{r.kode_mapel}</div>
        </div>
      ),
    },
    { key: 'kurikulum', label: 'Kurikulum' },
    { key: 'guru_nama', label: 'Guru Pengampu' },
    { key: 'ruang', label: 'Ruang' },
    { key: 'alokasi_jp', label: 'JP', align: 'center', render: (r) => <span className="font-bold tabular-nums">{r.alokasi_jp}</span> },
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
                tahun_ajaran: r.tahun_ajaran,
                semester: r.semester,
                rombel: r.rombel,
                subject_id: r.subject_id,
                kode_mapel: r.kode_mapel,
                nama_mapel: r.nama_mapel,
                kurikulum: r.kurikulum,
                guru_nama: r.guru_nama,
                ptk_id: r.ptk_id,
                ruang: r.ruang,
                alokasi_jp: r.alokasi_jp,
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
        icon={BookOpen}
        title="Pembelajaran"
        description="Relasi rombel, mata pelajaran, kurikulum, guru pengampu, ruangan, dan alokasi JP dari Katalog Akademik e-Rapor."
        actions={
          <button type="button" onClick={handleSyncCatalog} className={DAPODIK_BTN_SUBTLE}>
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" /> Tarik dari Katalog ({subjects.length})
          </button>
        }
      />

      <DapodikDataTable
        columns={columns}
        rows={pembelajaran}
        onAdd={() => {
          setEditingId(null);
          setForm({
            tahun_ajaran: school.academicYear,
            semester: school.semester,
            rombel: rombels[0] || '1A',
            kode_mapel: subjects[0]?.code || '',
            nama_mapel: subjects[0]?.name || '',
            kurikulum: kurikulum[0]?.nama || 'Kurikulum Merdeka',
            guru_nama: guruList[0]?.nama || '',
            ruang: ruang[0]?.nama || '',
            alokasi_jp: 4,
            status: 'Aktif',
          });
          setModalOpen(true);
        }}
        addLabel="Tambah Pembelajaran"
        exportFilename="pembelajaran_dapodik.csv"
        emptyText="Belum ada data pembelajaran. Klik 'Tarik dari Katalog Akademik' untuk menyusun otomatis."
      />

      <DapodikModal open={modalOpen} onClose={() => setModalOpen(false)} title={editingId ? 'Ubah Pembelajaran' : 'Tambah Pembelajaran'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <DapodikFormField label="Tahun Ajaran" required>
              <input required className={DAPODIK_INPUT_CLS} value={form.tahun_ajaran} onChange={(e) => setForm({ ...form, tahun_ajaran: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Semester">
              <select className={DAPODIK_INPUT_CLS} value={form.semester} onChange={(e) => setForm({ ...form, semester: e.target.value as '1' | '2' })}>
                <option value="1">1 (Ganjil)</option>
                <option value="2">2 (Genap)</option>
              </select>
            </DapodikFormField>
            <DapodikFormField label="Rombel" required>
              <input required list="pb-rombel" className={DAPODIK_INPUT_CLS} value={form.rombel} onChange={(e) => setForm({ ...form, rombel: e.target.value })} />
              <datalist id="pb-rombel">
                {rombels.map((r) => <option key={r} value={r} />)}
              </datalist>
            </DapodikFormField>
            <DapodikFormField label="Kode Mapel">
              <input className={DAPODIK_INPUT_CLS} value={form.kode_mapel} onChange={(e) => setForm({ ...form, kode_mapel: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Mata Pelajaran" required>
              <input required list="pb-mapel" className={DAPODIK_INPUT_CLS} value={form.nama_mapel} onChange={(e) => setForm({ ...form, nama_mapel: e.target.value })} />
              <datalist id="pb-mapel">
                {subjects.map((s) => <option key={s.id} value={s.name} />)}
              </datalist>
            </DapodikFormField>
            <DapodikFormField label="Kurikulum">
              <input list="pb-kur" className={DAPODIK_INPUT_CLS} value={form.kurikulum} onChange={(e) => setForm({ ...form, kurikulum: e.target.value })} />
              <datalist id="pb-kur">
                {kurikulum.map((k) => <option key={k.id} value={k.nama} />)}
              </datalist>
            </DapodikFormField>
            <DapodikFormField label="Guru Pengampu" required>
              <input required list="pb-guru" className={DAPODIK_INPUT_CLS} value={form.guru_nama} onChange={(e) => setForm({ ...form, guru_nama: e.target.value })} />
              <datalist id="pb-guru">
                {guruList.map((g) => <option key={g.id} value={g.nama} />)}
              </datalist>
            </DapodikFormField>
            <DapodikFormField label="Ruang">
              <input list="pb-ruang" className={DAPODIK_INPUT_CLS} value={form.ruang} onChange={(e) => setForm({ ...form, ruang: e.target.value })} />
              <datalist id="pb-ruang">
                {ruang.map((r) => <option key={r.id} value={r.nama} />)}
              </datalist>
            </DapodikFormField>
            <DapodikFormField label="Alokasi JP / Minggu">
              <input type="number" min={1} className={DAPODIK_INPUT_CLS} value={form.alokasi_jp} onChange={(e) => setForm({ ...form, alokasi_jp: Number(e.target.value) })} />
            </DapodikFormField>
            <DapodikFormField label="Status">
              <select className={DAPODIK_INPUT_CLS} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as 'Aktif' | 'Non-Aktif' })}>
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
    </div>
  );
};
