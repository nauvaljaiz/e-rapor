import React, { useMemo, useState } from 'react';
import { AlertTriangle, CalendarDays, CheckCircle2, Edit3, RefreshCw, Trash2 } from 'lucide-react';
import type { Student, SubjectInfo, TeachingSchedule } from '../../../types/rapor';
import type { DapodikJadwalItem, DapodikPtkItem } from '../../../types/dapodik';
import { getSchoolRombelsFromStudents } from '../../../utils/grading';
import { detectScheduleConflicts } from '../../../utils/dapodikValidation';
import { DapodikDataTable, type DapodikTableColumn } from '../../../shared/components/DataTable';
import { DapodikFormField, DAPODIK_INPUT_CLS, DAPODIK_SELECT_CLS } from '../../../shared/components/FormField';
import { DapodikModal } from '../../../shared/components/Modal';
import {
  DAPODIK_BTN_PRIMARY,
  DAPODIK_BTN_SECONDARY,
  DAPODIK_BTN_SUBTLE,
  DAPODIK_CARD_CLS,
  DapodikPageHeader,
  DapodikStatusBadge,
} from '../../../shared/components/PageHeader';
import { SlidingTabIndicator } from '../../../shared/components/MotionPrimitives';

const HARI = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'] as const;

interface DapodikJadwalPageProps {
  jadwal: DapodikJadwalItem[];
  teachingSchedules?: TeachingSchedule[];
  students: Student[];
  subjects: SubjectInfo[];
  ptk: DapodikPtkItem[];
  onAdd: (item: Omit<DapodikJadwalItem, 'id'>) => void;
  onUpdate: (id: string, patch: Partial<DapodikJadwalItem>) => void;
  onDelete: (id: string) => void;
  onSyncFromTeachingSchedules?: () => void;
}

export const DapodikJadwalPage: React.FC<DapodikJadwalPageProps> = ({
  jadwal,
  teachingSchedules = [],
  students,
  subjects,
  ptk,
  onAdd,
  onUpdate,
  onDelete,
  onSyncFromTeachingSchedules,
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
  const conflicts = useMemo(() => detectScheduleConflicts(jadwal), [jadwal]);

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
      render: (r) => <DapodikStatusBadge tone="sky">{r.rombel}</DapodikStatusBadge>,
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
      <DapodikPageHeader
        title="Jadwal Pendidikan"
        description="Alokasi waktu belajar, deteksi bentrok otomatis (guru, rombel, ruang, jam)"
        icon={CalendarDays}
        actions={
          onSyncFromTeachingSchedules && teachingSchedules.length > 0 ? (
            <button
              type="button"
              onClick={onSyncFromTeachingSchedules}
              className={DAPODIK_BTN_SUBTLE}
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              Tarik dari Jadwal e-Rapor ({teachingSchedules.filter((ts) => ts.isActive).length})
            </button>
          ) : undefined
        }
        footer={
          <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100/90 border border-slate-200/80 rounded-xl">
            {(['Semua', ...HARI] as const).map((h) => {
              const active = filterHari === h;
              return (
                <button
                  key={h}
                  type="button"
                  onClick={() => setFilterHari(h)}
                  className={`relative px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                    active ? 'text-slate-900 font-semibold' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {active && <SlidingTabIndicator layoutId="dapodik-jadwal-day-tab" />}
                  <span className="relative z-10">{h}</span>
                </button>
              );
            })}
          </div>
        }
      />

      {conflicts.length > 0 ? (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 space-y-1.5">
          <div className="text-xs font-bold text-rose-800 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4" />
            Terdeteksi {conflicts.length} Bentrok Jadwal
          </div>
          <ul className="list-disc pl-5 text-xs text-rose-700 space-y-0.5">
            {conflicts.slice(0, 6).map((c, idx) => (
              <li key={idx}>{c.detail}</li>
            ))}
          </ul>
        </div>
      ) : (
        jadwal.length > 0 && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Tidak ada bentrok guru, rombel, atau ruang pada jadwal Data Pokok saat ini.</span>
          </div>
        )
      )}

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

      {teachingSchedules.length > 0 && (
        <div className={`${DAPODIK_CARD_CLS} p-5 space-y-3`}>
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Jadwal Mengajar Aktif di e-Rapor ({teachingSchedules.length} entri)
            </h3>
            <p className="text-[11px] text-slate-500">
              Data otoritatif dari modul jadwal e-Rapor yang digunakan untuk absensi & jurnal harian.
            </p>
          </div>
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                <tr>
                  <th className="py-2 px-3">Hari & Jam</th>
                  <th className="py-2 px-3">Rombel</th>
                  <th className="py-2 px-3">Mata Pelajaran</th>
                  <th className="py-2 px-3">Guru Pengampu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {teachingSchedules.slice(0, 20).map((ts) => {
                  const dayNames = ['', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
                  const subjName =
                    subjects.find((s) => s.id === ts.subjectId)?.name || ts.subjectId;
                  return (
                    <tr key={ts.id}>
                      <td className="py-2 px-3 font-mono text-[11px] text-slate-700 whitespace-nowrap">
                        {dayNames[ts.dayOfWeek] || `Hari ${ts.dayOfWeek}`} · {ts.startTime} - {ts.endTime}
                      </td>
                      <td className="py-2 px-3 font-semibold text-slate-900">{ts.rombel}</td>
                      <td className="py-2 px-3">{subjName}</td>
                      <td className="py-2 px-3 text-slate-600">{ts.teacherName || '-'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <DapodikModal open={modalOpen} onClose={() => setModalOpen(false)} title={editingId ? 'Ubah Jadwal' : 'Tambah Jadwal'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <DapodikFormField label="Hari">
              <select className={DAPODIK_SELECT_CLS} value={form.hari} onChange={(e) => setForm({ ...form, hari: e.target.value as DapodikJadwalItem['hari'] })}>
                {HARI.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </DapodikFormField>
            <DapodikFormField label="Jam Pelajaran" required hint="Format: 07:30 - 09:00">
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
