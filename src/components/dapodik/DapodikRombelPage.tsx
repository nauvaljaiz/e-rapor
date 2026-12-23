import React, { useMemo, useState } from 'react';
import { CopyPlus, Edit3, Info, Trash2, Users } from 'lucide-react';
import type { SchoolProfile, Student } from '../../types/rapor';
import type { DapodikPtkItem, DapodikRombelItem, DapodikRombelJenis } from '../../types/dapodik';
import { getSchoolRombelsFromStudents } from '../../utils/grading';
import { DapodikDataTable, type DapodikTableColumn } from './DapodikDataTable';
import { DapodikFormField, DAPODIK_INPUT_CLS } from './DapodikFormField';
import { DapodikModal } from './DapodikModal';

const ROMBEL_NOTES: Partial<Record<DapodikRombelJenis, string>> = {
  Keaksaraan: 'Sub menu baru Dapodik v2027 khusus bagi satuan pendidikan jenjang PKBM/SKB.',
  PJJ: 'Sub menu baru Dapodik v2027 untuk Pembelajaran Jarak Jauh bagi satuan pendidikan jenjang SMA.',
  'Kebekerjaan LN': 'Sub menu baru Dapodik v2027 bagi satuan pendidikan jenjang SMK.',
  Rangkap: 'Sub menu baru Dapodik v2027 untuk Kelas Rangkap bagi satuan pendidikan jenjang SD.',
  Wali: 'Fitur Lanjutkan Semester aktif pada pembaruan Dapodik v2026.c.',
  Ekskul: 'Fitur Lanjutkan Semester aktif pada pembaruan Dapodik v2026.c.',
  'Matpel Pilihan': 'Fitur Lanjutkan Semester aktif pada pembaruan Dapodik v2026.c.',
};

interface DapodikRombelPageProps {
  jenis: DapodikRombelJenis;
  kurikulum: string;
  school: SchoolProfile;
  students: Student[];
  ptk: DapodikPtkItem[];
  rombel: DapodikRombelItem[];
  onAdd: (item: Omit<DapodikRombelItem, 'id'>) => void;
  onUpdate: (id: string, patch: Partial<DapodikRombelItem>) => void;
  onDelete: (id: string) => void;
  onContinueSemester: (jenis: DapodikRombelJenis, count: number) => void;
}

export const DapodikRombelPage: React.FC<DapodikRombelPageProps> = ({
  jenis,
  kurikulum,
  school,
  students,
  ptk,
  rombel,
  onAdd,
  onUpdate,
  onDelete,
  onContinueSemester,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<DapodikRombelItem, 'id'>>({
    nama: '',
    jenis,
    tingkat: '1',
    kurikulum,
    wali_kelas: '',
    ruang: '',
    jumlah_anggota: 28,
    kapasitas: 28,
  });

  const rows = useMemo(() => {
    const manual = rombel.filter((r) => r.jenis === jenis);
    if (jenis !== 'Reguler') return manual;
    const schoolRombels = getSchoolRombelsFromStudents(students);
    const merged: DapodikRombelItem[] = [...manual];
    for (const rId of schoolRombels) {
      if (!merged.some((m) => m.nama === rId)) {
        merged.push({
          id: `auto-erapor-${rId}`,
          nama: rId,
          jenis: 'Reguler',
          tingkat: rId.charAt(0),
          kurikulum,
          wali_kelas: school.homeroomTeachers[rId] || '-',
          ruang: `Ruang Kelas ${rId}`,
          jumlah_anggota: students.filter((s) => s.rombel === rId).length,
          kapasitas: 28,
        });
      }
    }
    return merged;
  }, [rombel, jenis, students, kurikulum, school.homeroomTeachers]);

  const isNew = ['Matpel Pilihan', 'Wali', 'Keaksaraan', 'Rangkap', 'PJJ', 'Kebekerjaan LN'].includes(jenis);
  const canContinueSemester = ['Wali', 'Ekskul', 'Matpel Pilihan'].includes(jenis);
  const guruList = ptk.filter((p) => p.aktif && p.kategori === 'Guru');

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingId && !editingId.startsWith('auto-erapor-')) {
      onUpdate(editingId, form);
    } else {
      onAdd({ ...form, jenis });
    }
    setModalOpen(false);
  };

  const columns: DapodikTableColumn<DapodikRombelItem>[] = [
    { key: 'nama', label: 'Nama Rombel', render: (r) => <span className="font-semibold text-slate-900">{r.nama}</span> },
    { key: 'tingkat', label: 'Tingkat', align: 'center' },
    { key: 'kurikulum', label: 'Kurikulum' },
    { key: 'wali_kelas', label: 'Wali / Pembimbing' },
    { key: 'ruang', label: 'Ruang' },
    {
      key: 'jumlah_anggota',
      label: 'Anggota',
      align: 'center',
      render: (r) => (
        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-50 text-sky-800 tabular-nums">
          {r.jumlah_anggota} / {r.kapasitas}
        </span>
      ),
    },
    {
      key: '_actions',
      label: 'Aksi',
      align: 'center',
      sortable: false,
      render: (r) => {
        const isAuto = r.id.startsWith('auto-erapor-');
        return (
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              title={isAuto ? 'Kustomisasi metadata rombel e-Rapor' : 'Ubah'}
              onClick={() => {
                setEditingId(isAuto ? null : r.id);
                setForm({
                  nama: r.nama,
                  jenis: r.jenis,
                  tingkat: r.tingkat,
                  kurikulum: r.kurikulum,
                  wali_kelas: r.wali_kelas,
                  ruang: r.ruang,
                  jumlah_anggota: r.jumlah_anggota,
                  kapasitas: r.kapasitas,
                });
                setModalOpen(true);
              }}
              className="p-1.5 rounded-lg text-sky-700 hover:bg-sky-50 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </button>
            {!isAuto && (
              <button
                type="button"
                onClick={() => onDelete(r.id)}
                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-fuchsia-500 to-pink-600 text-white flex items-center justify-center">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              Rombongan Belajar — {jenis}
              {isNew && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-600">
                  NEW
                </span>
              )}
            </h2>
            <p className="text-xs text-slate-500">
              TA {school.academicYear} Semester {school.semester} · Kurikulum {kurikulum}
            </p>
          </div>
        </div>
        <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-bold tabular-nums">
          {rows.length} Rombel
        </span>
      </div>

      {ROMBEL_NOTES[jenis] && (
        <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-900 flex items-center gap-2">
          <Info className="w-4 h-4 text-sky-700 shrink-0" />
          <span>{ROMBEL_NOTES[jenis]}</span>
        </div>
      )}

      <DapodikDataTable
        columns={columns}
        rows={rows}
        onAdd={() => {
          setEditingId(null);
          setForm({
            nama: '',
            jenis,
            tingkat: '1',
            kurikulum,
            wali_kelas: guruList[0]?.nama || '',
            ruang: '',
            jumlah_anggota: 28,
            kapasitas: 28,
          });
          setModalOpen(true);
        }}
        addLabel={`Tambah Rombel ${jenis}`}
        exportFilename={`rombel_${jenis.toLowerCase().replace(/\s+/g, '_')}.csv`}
        emptyText={`Belum ada rombongan belajar jenis ${jenis}.`}
        extraToolbar={
          canContinueSemester ? (
            <button
              type="button"
              onClick={() => onContinueSemester(jenis, rows.length)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 cursor-pointer"
            >
              <CopyPlus className="w-3.5 h-3.5" />
              Lanjutkan Semester
            </button>
          ) : undefined
        }
      />

      <DapodikModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? `Ubah Rombel ${jenis}` : `Tambah Rombel ${jenis}`}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <DapodikFormField label="Nama Rombel" required>
              <input required className={DAPODIK_INPUT_CLS} value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Tingkat Pendidikan">
              <select className={DAPODIK_INPUT_CLS} value={form.tingkat} onChange={(e) => setForm({ ...form, tingkat: e.target.value })}>
                <option>1</option>
                <option>2</option>
                <option>3</option>
                <option>4</option>
                <option>5</option>
                <option>6</option>
                <option>Semua</option>
              </select>
            </DapodikFormField>
            <DapodikFormField label="Kurikulum">
              <select className={DAPODIK_INPUT_CLS} value={form.kurikulum} onChange={(e) => setForm({ ...form, kurikulum: e.target.value })}>
                <option>Kurikulum Merdeka</option>
                <option>Kurikulum 2013</option>
              </select>
            </DapodikFormField>
            <DapodikFormField label="Wali Kelas / Pembimbing">
              <input list="dapodik-guru-list" className={DAPODIK_INPUT_CLS} value={form.wali_kelas} onChange={(e) => setForm({ ...form, wali_kelas: e.target.value })} />
              <datalist id="dapodik-guru-list">
                {guruList.map((g) => (
                  <option key={g.id} value={g.nama} />
                ))}
              </datalist>
            </DapodikFormField>
            <DapodikFormField label="Ruang">
              <input className={DAPODIK_INPUT_CLS} value={form.ruang} onChange={(e) => setForm({ ...form, ruang: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Jumlah Anggota">
              <input type="number" className={DAPODIK_INPUT_CLS} value={form.jumlah_anggota} onChange={(e) => setForm({ ...form, jumlah_anggota: Number(e.target.value) })} />
            </DapodikFormField>
            <DapodikFormField label="Kapasitas Maksimal">
              <input type="number" className={DAPODIK_INPUT_CLS} value={form.kapasitas} onChange={(e) => setForm({ ...form, kapasitas: Number(e.target.value) })} />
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
