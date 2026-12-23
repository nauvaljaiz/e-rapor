import React, { useMemo, useState } from 'react';
import { ClipboardList, Edit3, Trash2 } from 'lucide-react';
import type {
  GradingConfig,
  Semester,
  Student,
  StudentSubjectGrade,
  SubjectInfo,
} from '../../types/rapor';
import type { DapodikNilaiItem, DapodikNilaiJenis, DapodikPdExtended } from '../../types/dapodik';
import { computeGradeSummary } from '../../utils/grading';
import { calculateDapodikPredikat } from '../../utils/dapodikEngine';
import { DapodikDataTable, type DapodikTableColumn } from './DapodikDataTable';
import { DapodikFormField, DAPODIK_INPUT_CLS } from './DapodikFormField';
import { DapodikModal } from './DapodikModal';

interface NilaiRowView {
  id: string;
  nisn: string;
  nama: string;
  rombel: string;
  mapel: string;
  pengetahuan: number;
  keterampilan: number;
  predikat: string;
}

interface DapodikNilaiPageProps {
  jenis: DapodikNilaiJenis;
  semester: Semester;
  students: Student[];
  subjects: SubjectInfo[];
  grades: Record<string, StudentSubjectGrade>;
  config: GradingConfig;
  pdExtended: Record<string, DapodikPdExtended>;
  nilai: DapodikNilaiItem[];
  onAdd: (item: Omit<DapodikNilaiItem, 'id'>) => void;
  onUpdate: (id: string, patch: Partial<DapodikNilaiItem>) => void;
  onDelete: (id: string) => void;
}

export const DapodikNilaiPage: React.FC<DapodikNilaiPageProps> = ({
  jenis,
  semester,
  students,
  subjects,
  grades,
  config,
  pdExtended,
  nilai,
  onAdd,
  onUpdate,
  onDelete,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<DapodikNilaiItem, 'id'>>({
    jenis: jenis === 'Rapor' ? 'US/USBN' : jenis,
    nisn: '',
    nama: '',
    rombel: '6A',
    mapel: subjects[0]?.name || 'Matematika',
    pengetahuan: 85,
    keterampilan: 85,
    predikat: 'B+',
  });

  const isRaporLive = jenis === 'Rapor';

  const rows: NilaiRowView[] = useMemo(() => {
    if (!isRaporLive) {
      return nilai.filter((n) => n.jenis === jenis);
    }
    const list: NilaiRowView[] = [];
    for (const g of Object.values(grades)) {
      if (g.semester !== semester) continue;
      const stu = students.find((s) => s.id === g.studentId);
      const subj = subjects.find((s) => s.id === g.subjectId);
      if (!stu || !subj) continue;
      const summary = computeGradeSummary(stu.name, subj, g, config, g.rombel);
      if (summary.nilaiRapor === null) continue;
      list.push({
        id: g.id,
        nisn: pdExtended[stu.id]?.nisn || stu.nis,
        nama: stu.name,
        rombel: g.rombel,
        mapel: subj.name,
        pengetahuan: summary.rataFormatif ?? summary.nilaiRapor,
        keterampilan: summary.rataSumatif ?? summary.nilaiRapor,
        predikat: summary.predikat.kode,
      });
    }
    return list;
  }, [isRaporLive, nilai, jenis, grades, semester, students, subjects, config, pdExtended]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (jenis === 'Rapor') return;
    const payload: Omit<DapodikNilaiItem, 'id'> = {
      ...form,
      jenis,
      predikat: calculateDapodikPredikat(form.pengetahuan, form.keterampilan),
    };
    if (editingId) onUpdate(editingId, payload);
    else onAdd(payload);
    setModalOpen(false);
  };

  const columns: DapodikTableColumn<NilaiRowView>[] = [
    { key: 'nisn', label: isRaporLive ? 'NISN / NIS' : 'NISN', render: (r) => <span className="font-mono text-[11px]">{r.nisn}</span> },
    { key: 'nama', label: 'Nama Peserta Didik', render: (r) => <span className="font-semibold text-slate-900">{r.nama}</span> },
    { key: 'rombel', label: 'Rombel', align: 'center' },
    { key: 'mapel', label: 'Mata Pelajaran' },
    { key: 'pengetahuan', label: isRaporLive ? 'Rata Formatif' : 'Pengetahuan', align: 'center' },
    { key: 'keterampilan', label: isRaporLive ? 'Rata Sumatif' : 'Keterampilan', align: 'center' },
    {
      key: 'predikat',
      label: 'Predikat',
      align: 'center',
      render: (r) => (
        <span
          className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
            r.predikat.startsWith('A')
              ? 'bg-emerald-100 text-emerald-700'
              : 'bg-sky-100 text-sky-800'
          }`}
        >
          {r.predikat}
        </span>
      ),
    },
    ...(!isRaporLive
      ? [
          {
            key: '_actions',
            label: 'Aksi',
            align: 'center' as const,
            sortable: false,
            render: (r: NilaiRowView) => (
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(r.id);
                    setForm({
                      jenis: jenis as Exclude<DapodikNilaiJenis, 'Rapor'>,
                      nisn: r.nisn,
                      nama: r.nama,
                      rombel: r.rombel,
                      mapel: r.mapel,
                      pengetahuan: r.pengetahuan,
                      keterampilan: r.keterampilan,
                      predikat: r.predikat,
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
        ]
      : []),
  ];

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center">
          <ClipboardList className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-slate-900">Nilai {jenis}</h2>
          <p className="text-xs text-slate-500">
            {isRaporLive
              ? `Diambil otomatis dari nilai Input Nilai e-Rapor (Semester ${semester}).`
              : `Rekap & kelola nilai ${jenis} (Semester ${semester}).`}
          </p>
        </div>
      </div>

      <DapodikDataTable
        columns={columns}
        rows={rows}
        onAdd={
          !isRaporLive
            ? () => {
                setEditingId(null);
                setForm({
                  jenis: jenis as Exclude<DapodikNilaiJenis, 'Rapor'>,
                  nisn: '',
                  nama: '',
                  rombel: '6A',
                  mapel: subjects[0]?.name || 'Matematika',
                  pengetahuan: 85,
                  keterampilan: 85,
                  predikat: 'B+',
                });
                setModalOpen(true);
              }
            : undefined
        }
        addLabel={`Input Nilai ${jenis}`}
        exportFilename={`nilai_${jenis.toLowerCase().replace(/\//g, '_')}_dapodik.csv`}
        emptyText={
          isRaporLive
            ? 'Belum ada nilai rapor yang diinput pada semester aktif.'
            : `Belum ada data nilai ${jenis}.`
        }
      />

      <DapodikModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? `Ubah Nilai ${jenis}` : `Input Nilai ${jenis}`}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <DapodikFormField label="NISN" required>
              <input required className={DAPODIK_INPUT_CLS} value={form.nisn} onChange={(e) => setForm({ ...form, nisn: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Nama Peserta Didik" required>
              <input required className={DAPODIK_INPUT_CLS} value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Rombel">
              <input className={DAPODIK_INPUT_CLS} value={form.rombel} onChange={(e) => setForm({ ...form, rombel: e.target.value })} />
            </DapodikFormField>
            <DapodikFormField label="Mata Pelajaran" required>
              <input required list="dapodik-mapel-list" className={DAPODIK_INPUT_CLS} value={form.mapel} onChange={(e) => setForm({ ...form, mapel: e.target.value })} />
              <datalist id="dapodik-mapel-list">
                {subjects.map((s) => (
                  <option key={s.id} value={s.name} />
                ))}
              </datalist>
            </DapodikFormField>
            <DapodikFormField label="Nilai Pengetahuan (0-100)">
              <input type="number" min={0} max={100} className={DAPODIK_INPUT_CLS} value={form.pengetahuan} onChange={(e) => setForm({ ...form, pengetahuan: Number(e.target.value) })} />
            </DapodikFormField>
            <DapodikFormField label="Nilai Keterampilan (0-100)">
              <input type="number" min={0} max={100} className={DAPODIK_INPUT_CLS} value={form.keterampilan} onChange={(e) => setForm({ ...form, keterampilan: Number(e.target.value) })} />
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
