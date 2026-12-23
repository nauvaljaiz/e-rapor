import React, { useMemo, useState } from 'react';
import { AlertCircle, Edit3, Info, Smile, Trash2, UserMinus } from 'lucide-react';
import type { Student } from '../../types/rapor';
import type {
  DapodikPdExtended,
  DapodikPdKeluarItem,
  DapodikStatusHidup,
} from '../../types/dapodik';
import { getSchoolRombelsFromStudents } from '../../utils/grading';
import { DapodikDataTable, type DapodikTableColumn } from './DapodikDataTable';
import { DapodikFormField, DAPODIK_INPUT_CLS } from './DapodikFormField';
import { DapodikModal } from './DapodikModal';

interface ActivePdRow {
  id: string;
  student: Student;
  nama: string;
  nisn: string;
  nik: string;
  jk: 'L' | 'P';
  tempat_lahir: string;
  tgl_lahir: string;
  agama: string;
  rombel: string;
  nama_ayah: string;
  status_hidup_ayah: string;
  nama_ibu: string;
  status_hidup_ibu: string;
  alamat: string;
}

interface DapodikPesertaDidikPageProps {
  keluar?: boolean;
  students: Student[];
  pdExtended: Record<string, DapodikPdExtended>;
  pdKeluar: DapodikPdKeluarItem[];
  onSavePdExtended: (studentId: string, ext: DapodikPdExtended, nikUpdate?: string) => void;
  onMoveStudentToKeluar: (student: Student, ext: DapodikPdExtended | undefined, alasan: string, tgl: string, ket: string) => void;
  onAddPdKeluar: (item: Omit<DapodikPdKeluarItem, 'id'>) => void;
  onUpdatePdKeluar: (id: string, patch: Partial<DapodikPdKeluarItem>) => void;
  onDeletePdKeluar: (id: string) => void;
}

export const DapodikPesertaDidikPage: React.FC<DapodikPesertaDidikPageProps> = ({
  keluar = false,
  students,
  pdExtended,
  pdKeluar,
  onSavePdExtended,
  onMoveStudentToKeluar,
  onAddPdKeluar,
  onUpdatePdKeluar,
  onDeletePdKeluar,
}) => {
  const [rombelFilter, setRombelFilter] = useState<string>('ALL');
  const [editStudent, setEditStudent] = useState<Student | null>(null);
  const [extForm, setExtForm] = useState<DapodikPdExtended>({
    studentId: '',
    nisn: '',
    tempat_lahir: '',
    tgl_lahir: '2015-01-01',
    agama: 'Islam',
    nama_ayah: '',
    status_hidup_ayah: 'Masih Hidup',
    nama_ibu: '',
    status_hidup_ibu: 'Masih Hidup',
    alamat: '',
  });
  const [nikDraft, setNikDraft] = useState('');

  const [keluarModalStudent, setKeluarModalStudent] = useState<Student | null>(null);
  const [alasanKeluar, setAlasanKeluar] = useState('Mutasi');
  const [tglKeluar, setTglKeluar] = useState(new Date().toISOString().slice(0, 10));
  const [ketKeluar, setKetKeluar] = useState('');

  const [keluarFormOpen, setKeluarFormOpen] = useState(false);
  const [editingKeluarId, setEditingKeluarId] = useState<string | null>(null);
  const [keluarForm, setKeluarForm] = useState<Omit<DapodikPdKeluarItem, 'id'>>({
    nama: '',
    nisn: '',
    nik: '',
    jk: 'L',
    tempat_lahir: '',
    tgl_lahir: '',
    agama: 'Islam',
    rombel: '6A',
    alasan_keluar: 'Mutasi',
    tgl_keluar: new Date().toISOString().slice(0, 10),
    keterangan_keluar: '',
  });

  const schoolRombels = useMemo(() => getSchoolRombelsFromStudents(students), [students]);

  const activeRows: ActivePdRow[] = useMemo(() => {
    return students
      .filter((s) => (rombelFilter === 'ALL' ? true : s.rombel === rombelFilter))
      .map((s) => {
        const ext = pdExtended[s.id];
        return {
          id: s.id,
          student: s,
          nama: s.name,
          nisn: ext?.nisn || '',
          nik: s.nik || '',
          jk: s.gender,
          tempat_lahir: ext?.tempat_lahir || '',
          tgl_lahir: ext?.tgl_lahir || '',
          agama: ext?.agama || '-',
          rombel: s.rombel,
          nama_ayah: ext?.nama_ayah || '',
          status_hidup_ayah: ext?.status_hidup_ayah || '',
          nama_ibu: ext?.nama_ibu || '',
          status_hidup_ibu: ext?.status_hidup_ibu || '',
          alamat: ext?.alamat || '',
        };
      });
  }, [students, pdExtended, rombelFilter]);

  const openEditActive = (row: ActivePdRow) => {
    const ext = pdExtended[row.id];
    setEditStudent(row.student);
    setNikDraft(row.student.nik || '');
    setExtForm({
      studentId: row.id,
      nisn: ext?.nisn || '',
      tempat_lahir: ext?.tempat_lahir || '',
      tgl_lahir: ext?.tgl_lahir || '',
      agama: ext?.agama || 'Islam',
      nama_ayah: ext?.nama_ayah || '',
      status_hidup_ayah: ext?.status_hidup_ayah || 'Masih Hidup',
      nama_ibu: ext?.nama_ibu || '',
      status_hidup_ibu: ext?.status_hidup_ibu || 'Masih Hidup',
      alamat: ext?.alamat || '',
    });
  };

  const handleSaveActive = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editStudent) return;
    onSavePdExtended(editStudent.id, extForm, nikDraft.trim());
    setEditStudent(null);
  };

  const handleConfirmMoveKeluar = (e: React.FormEvent) => {
    e.preventDefault();
    if (!keluarModalStudent) return;
    onMoveStudentToKeluar(
      keluarModalStudent,
      pdExtended[keluarModalStudent.id],
      alasanKeluar,
      tglKeluar,
      ketKeluar,
    );
    setKeluarModalStudent(null);
    setKetKeluar('');
  };

  const activeColumns: DapodikTableColumn<ActivePdRow>[] = [
    {
      key: 'nama',
      label: 'Nama Peserta Didik',
      render: (r) => (
        <div>
          <div className="font-semibold text-slate-900">{r.nama}</div>
          <div className="text-[11px] text-slate-500">
            {r.tempat_lahir || r.tgl_lahir ? `${r.tempat_lahir}, ${r.tgl_lahir}` : `NIS: ${r.student.nis}`}
          </div>
        </div>
      ),
    },
    { key: 'jk', label: 'L/P', align: 'center' },
    { key: 'nisn', label: 'NISN', render: (r) => <span className="font-mono text-[11px]">{r.nisn || '-'}</span> },
    {
      key: 'nik',
      label: 'NIK',
      render: (r) =>
        /^\d{16}$/.test(r.nik.trim()) ? (
          <span className="font-mono text-[11px]">{r.nik}</span>
        ) : (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full">
            <AlertCircle className="w-3 h-3" /> {r.nik ? '≠16 digit' : 'Kosong'}
          </span>
        ),
    },
    {
      key: 'rombel',
      label: 'Rombel',
      align: 'center',
      render: (r) => <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-800 font-bold text-[11px]">{r.rombel}</span>,
    },
    { key: 'agama', label: 'Agama' },
    {
      key: 'status_hidup_ayah',
      label: 'Status Ayah (v2027)',
      render: (r) => <span className="text-[11px]">{r.status_hidup_ayah || '-'}</span>,
    },
    {
      key: 'status_hidup_ibu',
      label: 'Status Ibu (v2027)',
      render: (r) => <span className="text-[11px]">{r.status_hidup_ibu || '-'}</span>,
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
            title="Lengkapi Data Dapodik"
            onClick={() => openEditActive(r)}
            className="p-1.5 rounded-lg text-sky-700 hover:bg-sky-50 cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Catat sebagai PD Keluar"
            onClick={() => {
              setKeluarModalStudent(r.student);
              setAlasanKeluar('Mutasi');
              setTglKeluar(new Date().toISOString().slice(0, 10));
              setKetKeluar('');
            }}
            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
          >
            <UserMinus className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ];

  const keluarColumns: DapodikTableColumn<DapodikPdKeluarItem>[] = [
    {
      key: 'nama',
      label: 'Nama Peserta Didik',
      render: (r) => (
        <div>
          <div className="font-semibold text-slate-900">{r.nama}</div>
          <div className="text-[11px] text-slate-500">
            {r.tempat_lahir}, {r.tgl_lahir}
          </div>
        </div>
      ),
    },
    { key: 'jk', label: 'L/P', align: 'center' },
    { key: 'nisn', label: 'NISN', render: (r) => <span className="font-mono text-[11px]">{r.nisn || '-'}</span> },
    { key: 'rombel', label: 'Rombel Asal', align: 'center' },
    {
      key: 'alasan_keluar',
      label: 'Alasan Keluar',
      render: (r) => (
        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-700">
          {r.alasan_keluar}
        </span>
      ),
    },
    { key: 'tgl_keluar', label: 'Tgl Keluar' },
    { key: 'keterangan_keluar', label: 'Keterangan' },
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
              setEditingKeluarId(r.id);
              setKeluarForm({
                nama: r.nama,
                nisn: r.nisn,
                nik: r.nik,
                jk: r.jk,
                tempat_lahir: r.tempat_lahir,
                tgl_lahir: r.tgl_lahir,
                agama: r.agama,
                rombel: r.rombel,
                alasan_keluar: r.alasan_keluar,
                tgl_keluar: r.tgl_keluar,
                keterangan_keluar: r.keterangan_keluar,
              });
              setKeluarFormOpen(true);
            }}
            className="p-1.5 rounded-lg text-sky-700 hover:bg-sky-50 cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDeletePdKeluar(r.id)}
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
          <div
            className={`w-10 h-10 rounded-xl bg-gradient-to-br ${
              keluar ? 'from-rose-500 to-rose-700' : 'from-emerald-400 to-teal-600'
            } text-white flex items-center justify-center`}
          >
            {keluar ? <UserMinus className="w-5 h-5" /> : <Smile className="w-5 h-5" />}
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {keluar ? 'Peserta Didik Keluar' : 'Data Peserta Didik (Dapodik v2027)'}
            </h2>
            <p className="text-xs text-slate-500">
              {keluar
                ? 'Daftar mutasi, lulus, dan peserta didik non-aktif'
                : 'Terhubung langsung dengan data siswa e-Rapor + Status Hidup Ayah & Ibu (v2027)'}
            </p>
          </div>
        </div>
        <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-bold tabular-nums">
          {keluar ? pdKeluar.length : activeRows.length} Siswa
        </span>
      </div>

      {!keluar && (
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center gap-2">
          <Info className="w-4 h-4 text-sky-700 shrink-0" />
          <span>
            <strong>Pembaruan v2027:</strong> Seluruh isian pengusulan{' '}
            <strong>Program Indonesia Pintar (PIP)</strong> dinonaktifkan pada formulir Peserta
            Didik. Untuk menambah/impor massal siswa dari Excel, gunakan tab <strong>Siswa</strong>.
          </span>
        </div>
      )}

      {keluar ? (
        <DapodikDataTable
          columns={keluarColumns}
          rows={pdKeluar}
          onAdd={() => {
            setEditingKeluarId(null);
            setKeluarForm({
              nama: '',
              nisn: '',
              nik: '',
              jk: 'L',
              tempat_lahir: '',
              tgl_lahir: '',
              agama: 'Islam',
              rombel: schoolRombels[0] || '6A',
              alasan_keluar: 'Mutasi',
              tgl_keluar: new Date().toISOString().slice(0, 10),
              keterangan_keluar: '',
            });
            setKeluarFormOpen(true);
          }}
          addLabel="Catat PD Keluar"
          exportFilename="pd_keluar_dapodik.csv"
          emptyText="Belum ada data peserta didik keluar."
        />
      ) : (
        <DapodikDataTable
          columns={activeColumns}
          rows={activeRows}
          exportFilename="peserta_didik_dapodik.csv"
          emptyText="Belum ada siswa aktif di e-Rapor."
          extraToolbar={
            <select
              value={rombelFilter}
              onChange={(e) => setRombelFilter(e.target.value)}
              className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg font-medium text-slate-700"
            >
              <option value="ALL">Semua Rombel ({students.length})</option>
              {schoolRombels.map((r) => (
                <option key={r} value={r}>
                  Kelas {r}
                </option>
              ))}
            </select>
          }
        />
      )}

      <DapodikModal
        open={Boolean(editStudent)}
        onClose={() => setEditStudent(null)}
        title={`Lengkapi Data Dapodik — ${editStudent?.name || ''}`}
        size="xl"
      >
        <form onSubmit={handleSaveActive} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <DapodikFormField label="Nama Lengkap">
              <input disabled className={DAPODIK_INPUT_CLS} value={editStudent?.name || ''} />
            </DapodikFormField>
            <DapodikFormField label="NISN (10 digit)">
              <input className={DAPODIK_INPUT_CLS} value={extForm.nisn} onChange={(e) => setExtForm({ ...extForm, nisn: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="NIK (16 digit)" hint="Wajib 16 digit untuk Validasi Lokal">
              <input className={DAPODIK_INPUT_CLS} value={nikDraft} onChange={(e) => setNikDraft(e.target.value)} />
            </DapodikFormField>
            <DapodikFormField label="Tempat Lahir">
              <input className={DAPODIK_INPUT_CLS} value={extForm.tempat_lahir} onChange={(e) => setExtForm({ ...extForm, tempat_lahir: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Tanggal Lahir">
              <input type="date" className={DAPODIK_INPUT_CLS} value={extForm.tgl_lahir} onChange={(e) => setExtForm({ ...extForm, tgl_lahir: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Agama">
              <select className={DAPODIK_INPUT_CLS} value={extForm.agama} onChange={(e) => setExtForm({ ...extForm, agama: e.target.value })}>
                <option>Islam</option>
                <option>Kristen</option>
                <option>Katolik</option>
                <option>Hindu</option>
                <option>Buddha</option>
                <option>Khonghucu</option>
              </select>
            </DapodikFormField>
            <DapodikFormField label="Nama Ayah Kandung">
              <input className={DAPODIK_INPUT_CLS} value={extForm.nama_ayah} onChange={(e) => setExtForm({ ...extForm, nama_ayah: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Status Hidup Ayah (Baru v2027)">
              <select className={DAPODIK_INPUT_CLS} value={extForm.status_hidup_ayah} onChange={(e) => setExtForm({ ...extForm, status_hidup_ayah: e.target.value as DapodikStatusHidup })}>
                <option value="Masih Hidup">Masih Hidup</option>
                <option value="Meninggal Dunia">Meninggal Dunia</option>
                <option value="Tidak Diketahui">Tidak Diketahui</option>
              </select>
            </DapodikFormField>
            <DapodikFormField label="Nama Ibu Kandung">
              <input className={DAPODIK_INPUT_CLS} value={extForm.nama_ibu} onChange={(e) => setExtForm({ ...extForm, nama_ibu: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Status Hidup Ibu (Baru v2027)">
              <select className={DAPODIK_INPUT_CLS} value={extForm.status_hidup_ibu} onChange={(e) => setExtForm({ ...extForm, status_hidup_ibu: e.target.value as DapodikStatusHidup })}>
                <option value="Masih Hidup">Masih Hidup</option>
                <option value="Meninggal Dunia">Meninggal Dunia</option>
                <option value="Tidak Diketahui">Tidak Diketahui</option>
              </select>
            </DapodikFormField>
            <DapodikFormField label="Alamat Tempat Tinggal">
              <input className={DAPODIK_INPUT_CLS} value={extForm.alamat} onChange={(e) => setExtForm({ ...extForm, alamat: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Status PIP (Dinonaktifkan v2027)">
              <input disabled className={DAPODIK_INPUT_CLS} value="Input PIP dinonaktifkan pada Dapodik v2027" />
            </DapodikFormField>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setEditStudent(null)} className="px-4 py-2 rounded-lg text-xs font-semibold border border-slate-300 text-slate-700 cursor-pointer">
              Batal
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white cursor-pointer">
              Simpan Data PD
            </button>
          </div>
        </form>
      </DapodikModal>

      <DapodikModal
        open={Boolean(keluarModalStudent)}
        onClose={() => setKeluarModalStudent(null)}
        title={`Catat PD Keluar — ${keluarModalStudent?.name || ''}`}
        size="md"
      >
        <form onSubmit={handleConfirmMoveKeluar} className="space-y-3.5">
          <p className="text-xs text-slate-600">
            Siswa akan dicatat pada daftar <strong>PD Keluar</strong> (arsip mutasi/lulus Dapodik).
            Penghapusan dari daftar siswa aktif e-Rapor tetap dilakukan secara manual dari menu{' '}
            <strong>Siswa</strong> demi keamanan data nilai rapor.
          </p>
          <DapodikFormField label="Alasan Keluar">
            <select className={DAPODIK_INPUT_CLS} value={alasanKeluar} onChange={(e) => setAlasanKeluar(e.target.value)}>
              <option>Mutasi</option>
              <option>Lulus</option>
              <option>Dikeluarkan</option>
              <option>Mengundurkan Diri</option>
              <option>Putus Sekolah</option>
              <option>Wafat</option>
            </select>
          </DapodikFormField>
          <DapodikFormField label="Tanggal Keluar">
            <input type="date" className={DAPODIK_INPUT_CLS} value={tglKeluar} onChange={(e) => setTglKeluar(e.target.value)} />
          </DapodikFormField>
          <DapodikFormField label="Keterangan">
            <input className={DAPODIK_INPUT_CLS} placeholder="Contoh: Pindah ke SDN 2 ..." value={ketKeluar} onChange={(e) => setKetKeluar(e.target.value)} />
          </DapodikFormField>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setKeluarModalStudent(null)} className="px-4 py-2 rounded-lg text-xs font-semibold border border-slate-300 text-slate-700 cursor-pointer">
              Batal
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700 cursor-pointer">
              Simpan ke PD Keluar
            </button>
          </div>
        </form>
      </DapodikModal>

      <DapodikModal
        open={keluarFormOpen}
        onClose={() => setKeluarFormOpen(false)}
        title={editingKeluarId ? 'Ubah Data PD Keluar' : 'Tambah Data PD Keluar'}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (editingKeluarId) onUpdatePdKeluar(editingKeluarId, keluarForm);
            else onAddPdKeluar(keluarForm);
            setKeluarFormOpen(false);
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <DapodikFormField label="Nama Lengkap" required>
              <input required className={DAPODIK_INPUT_CLS} value={keluarForm.nama} onChange={(e) => setKeluarForm({ ...keluarForm, nama: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="NISN">
              <input className={DAPODIK_INPUT_CLS} value={keluarForm.nisn} onChange={(e) => setKeluarForm({ ...keluarForm, nisn: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Rombel Asal">
              <input className={DAPODIK_INPUT_CLS} value={keluarForm.rombel} onChange={(e) => setKeluarForm({ ...keluarForm, rombel: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Alasan Keluar">
              <select className={DAPODIK_INPUT_CLS} value={keluarForm.alasan_keluar} onChange={(e) => setKeluarForm({ ...keluarForm, alasan_keluar: e.target.value })}>
                <option>Mutasi</option>
                <option>Lulus</option>
                <option>Dikeluarkan</option>
                <option>Mengundurkan Diri</option>
                <option>Putus Sekolah</option>
                <option>Wafat</option>
              </select>
            </DapodikFormField>
            <DapodikFormField label="Tanggal Keluar">
              <input type="date" className={DAPODIK_INPUT_CLS} value={keluarForm.tgl_keluar} onChange={(e) => setKeluarForm({ ...keluarForm, tgl_keluar: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Keterangan">
              <input className={DAPODIK_INPUT_CLS} value={keluarForm.keterangan_keluar} onChange={(e) => setKeluarForm({ ...keluarForm, keterangan_keluar: e.target.value })} />
            </DapodikFormField>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setKeluarFormOpen(false)} className="px-4 py-2 rounded-lg text-xs font-semibold border border-slate-300 text-slate-700 cursor-pointer">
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
