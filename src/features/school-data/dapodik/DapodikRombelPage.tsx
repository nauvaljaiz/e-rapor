import React, { useMemo, useState } from 'react';
import { AlertTriangle, ArrowUpRight, CopyPlus, Edit3, Eye, Info, Trash2, Users } from 'lucide-react';
import type { SchoolMemberRecord, SchoolProfile, Student } from '../../../types/rapor';
import type {
  DapodikEkskulMasterItem,
  DapodikJadwalItem,
  DapodikKurikulumItem,
  DapodikPdExtended,
  DapodikPembelajaranItem,
  DapodikPtkItem,
  DapodikRombelItem,
  DapodikRombelJenis,
  DapodikRouteId,
  DapodikRuangItem,
} from '../../../types/dapodik';
import {
  computeUnifiedEkskulRombels,
  computeUnifiedRegulerRombels,
} from '../../../utils/dapodikSync';
import { DapodikDataTable, type DapodikTableColumn } from '../../../shared/components/DataTable';
import { DapodikFormField, DAPODIK_INPUT_CLS, DAPODIK_SELECT_CLS } from '../../../shared/components/FormField';
import { DapodikModal } from '../../../shared/components/Modal';
import {
  DAPODIK_BTN_PRIMARY,
  DAPODIK_BTN_SECONDARY,
  DAPODIK_BTN_SUBTLE,
  DapodikPageHeader,
  DapodikStatusBadge,
} from '../../../shared/components/PageHeader';

const ROMBEL_NOTES: Partial<Record<DapodikRombelJenis, string>> = {
  Keaksaraan: 'Tidak berlaku untuk jenjang SD (khusus PKBM/SKB).',
  PJJ: 'Tidak berlaku untuk jenjang SD (khusus SMA).',
  'Kebekerjaan LN': 'Tidak berlaku untuk jenjang SD (khusus SMK).',
  Rangkap: 'Kelas Rangkap bagi satuan pendidikan jenjang SD sesuai ketentuan berlaku.',
  Ekskul: 'Tersinkron otomatis dengan modul Ekstrakurikuler dan data anggota siswa aktif.',
  Wali: 'Fitur Lanjutkan Semester tersedia tanpa menghapus riwayat rombel lama.',
  'Matpel Pilihan': 'Fitur Lanjutkan Semester tersedia tanpa menghapus riwayat rombel lama.',
};

interface DapodikRombelPageProps {
  jenis: DapodikRombelJenis;
  kurikulum: string;
  school: SchoolProfile;
  students: Student[];
  ptk: DapodikPtkItem[];
  rombel: DapodikRombelItem[];
  ekskulMaster?: DapodikEkskulMasterItem[];
  pembelajaran?: DapodikPembelajaranItem[];
  jadwal?: DapodikJadwalItem[];
  kurikulumList?: DapodikKurikulumItem[];
  ruangList?: DapodikRuangItem[];
  schoolMembers?: SchoolMemberRecord[];
  pdExtended?: Record<string, DapodikPdExtended>;
  onAdd: (item: Omit<DapodikRombelItem, 'id'>) => void;
  onUpdate: (id: string, patch: Partial<DapodikRombelItem>) => void;
  onDelete: (id: string) => void;
  onContinueSemester: (jenis: DapodikRombelJenis) => void;
  onOpenPromotion?: () => void;
  onNavigateRoute?: (route: DapodikRouteId) => void;
}

export const DapodikRombelPage: React.FC<DapodikRombelPageProps> = ({
  jenis,
  kurikulum,
  school,
  students,
  ptk,
  rombel,
  ekskulMaster = [],
  pembelajaran = [],
  jadwal = [],
  kurikulumList = [],
  ruangList = [],
  schoolMembers = [],
  pdExtended = {},
  onAdd,
  onUpdate,
  onDelete,
  onContinueSemester,
  onOpenPromotion,
  onNavigateRoute,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingIsAutoEkskul, setEditingIsAutoEkskul] = useState(false);
  const [memberPreviewRombel, setMemberPreviewRombel] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<DapodikRombelItem, 'id'>>({
    nama: '',
    jenis,
    tingkat: '1',
    kurikulum,
    tahun_ajaran: school.academicYear,
    semester: school.semester,
    wali_kelas: '',
    ruang: '',
    jumlah_anggota: 0,
    kapasitas: 28,
    status_rombel: 'Aktif',
  });

  const rows = useMemo(() => {
    if (jenis === 'Reguler') {
      return computeUnifiedRegulerRombels({ rombel, students, school, kurikulum });
    }
    if (jenis === 'Ekskul') {
      return computeUnifiedEkskulRombels({
        rombel,
        ekskulMaster,
        students,
        school,
        kurikulum,
      });
    }
    return rombel.filter((r) => r.jenis === jenis);
  }, [rombel, jenis, students, kurikulum, school, ekskulMaster]);

  const overCapacityCount = rows.filter((r) => r.kapasitas > 0 && r.jumlah_anggota > r.kapasitas).length;
  const canContinueSemester = ['Wali', 'Ekskul', 'Matpel Pilihan'].includes(jenis);
  const guruList = useMemo(
    () => ptk.filter((p) => p.aktif && p.kategori === 'Guru'),
    [ptk],
  );
  const teacherOptions = useMemo(() => {
    const names = new Set<string>();
    for (const g of guruList) {
      if (g.nama?.trim()) names.add(g.nama.trim());
    }
    for (const m of schoolMembers) {
      const label = (m.displayName || '').trim();
      if (label) names.add(label);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'id'));
  }, [guruList, schoolMembers]);

  const kurikulumOptions = useMemo(() => {
    const names = new Set<string>(['Kurikulum Merdeka', 'Kurikulum 2013']);
    if (kurikulum?.trim()) names.add(kurikulum.trim());
    for (const k of kurikulumList) {
      if (k.nama?.trim()) names.add(k.nama.trim());
    }
    return Array.from(names);
  }, [kurikulum, kurikulumList]);

  const ruangOptions = useMemo(() => {
    const names = new Set<string>();
    for (const rm of ruangList) {
      if (rm.nama?.trim()) names.add(rm.nama.trim());
    }
    for (const prof of Object.values(school.classProfiles || {})) {
      if (prof?.room?.trim()) names.add(prof.room.trim());
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'id'));
  }, [ruangList, school.classProfiles]);

  const pembelajaranCountByRombel = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of pembelajaran) {
      const key = (p.rombel || '').trim().toLowerCase();
      if (!key) continue;
      map.set(key, (map.get(key) || 0) + 1);
    }
    return map;
  }, [pembelajaran]);

  const jadwalCountByRombel = useMemo(() => {
    const map = new Map<string, number>();
    for (const j of jadwal) {
      const key = (j.rombel || '').trim().toLowerCase();
      if (!key) continue;
      map.set(key, (map.get(key) || 0) + 1);
    }
    return map;
  }, [jadwal]);

  const previewMembers = useMemo(() => {
    if (!memberPreviewRombel) return [];
    if (jenis === 'Ekskul') {
      const matched = ekskulMaster.find(
        (e) => e.nama.trim().toLowerCase() === memberPreviewRombel.trim().toLowerCase(),
      );
      if (!matched) return [];
      const memberSet = new Set(matched.anggota_ids || []);
      return students.filter((s) => memberSet.has(s.id));
    }
    return students.filter((s) => s.rombel === memberPreviewRombel);
  }, [memberPreviewRombel, jenis, students, ekskulMaster]);

  const previewRombelMeta = useMemo(
    () =>
      memberPreviewRombel
        ? rows.find((r) => r.nama === memberPreviewRombel) || null
        : null,
    [memberPreviewRombel, rows],
  );

  const isLiveMemberCount =
    (jenis === 'Reguler' && (!form.status_rombel || form.status_rombel === 'Aktif')) ||
    (jenis === 'Ekskul' && editingIsAutoEkskul);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const isSynthetic =
      Boolean(editingId) &&
      (editingId!.startsWith('auto-erapor-') || editingId!.startsWith('auto-ekskul-'));
    if (editingId && !isSynthetic) {
      onUpdate(editingId, form);
    } else {
      onAdd({ ...form, jenis });
    }
    setModalOpen(false);
  };

  const columns: DapodikTableColumn<DapodikRombelItem>[] = [
    {
      key: 'nama',
      label: 'Nama Rombel',
      render: (r) => (
        <div>
          <div className="font-semibold text-slate-900">{r.nama}</div>
          <div className="text-[11px] text-slate-500">
            TA {r.tahun_ajaran || school.academicYear} · Sem {r.semester || school.semester}
          </div>
        </div>
      ),
    },
    { key: 'tingkat', label: 'Tingkat', align: 'center' },
    { key: 'kurikulum', label: 'Kurikulum' },
    {
      key: 'wali_kelas',
      label: jenis === 'Ekskul' ? 'Pembina' : 'Wali / Pembimbing',
      render: (r) => {
        const assistant =
          jenis === 'Reguler'
            ? school.classProfiles?.[r.nama]?.assistantTeacher?.trim()
            : '';
        return (
          <div className="min-w-0">
            <div className="text-slate-900 truncate">{r.wali_kelas || '-'}</div>
            {assistant && (
              <div className="text-[11px] text-slate-500 truncate">
                Pendamping: {assistant}
              </div>
            )}
          </div>
        );
      },
    },
    { key: 'ruang', label: 'Ruang' },
    {
      key: 'mapel_jadwal',
      label: 'Mapel / Jadwal',
      align: 'center',
      sortable: false,
      render: (r) => {
        const key = r.nama.trim().toLowerCase();
        const mCount = pembelajaranCountByRombel.get(key) || 0;
        const jCount = jadwalCountByRombel.get(key) || 0;
        return (
          <span className="text-xs text-slate-600 tabular-nums whitespace-nowrap">
            {mCount} mapel · {jCount} jadwal
          </span>
        );
      },
      exportValue: (r) => {
        const key = r.nama.trim().toLowerCase();
        const mCount = pembelajaranCountByRombel.get(key) || 0;
        const jCount = jadwalCountByRombel.get(key) || 0;
        return `${mCount} mapel / ${jCount} jadwal`;
      },
    },
    {
      key: 'jumlah_anggota',
      label: 'Anggota / Kapasitas',
      align: 'center',
      render: (r) => {
        const over = r.kapasitas > 0 && r.jumlah_anggota > r.kapasitas;
        return (
          <div className="inline-flex items-center gap-1">
            <DapodikStatusBadge tone={over ? 'rose' : 'sky'}>
              <span className="tabular-nums">{r.jumlah_anggota} / {r.kapasitas}</span>
            </DapodikStatusBadge>
            {over && <AlertTriangle className="w-3.5 h-3.5 text-rose-600" aria-hidden="true" />}
          </div>
        );
      },
    },
    {
      key: 'status_rombel',
      label: 'Status',
      align: 'center',
      render: (r) => (
        <DapodikStatusBadge tone={(r.status_rombel || 'Aktif') === 'Aktif' ? 'emerald' : 'neutral'}>
          {r.status_rombel || 'Aktif'}
        </DapodikStatusBadge>
      ),
    },
    {
      key: '_actions',
      label: 'Aksi',
      align: 'center',
      sortable: false,
      render: (r) => {
        const isAuto =
          r.id.startsWith('auto-erapor-') || r.id.startsWith('auto-ekskul-');
        return (
          <div className="inline-flex items-center gap-1">
            {(jenis === 'Reguler' || jenis === 'Ekskul') && (
              <button
                type="button"
                title="Lihat daftar anggota siswa"
                onClick={() => setMemberPreviewRombel(r.nama)}
                className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              title={isAuto ? 'Kustomisasi metadata rombel tersinkron' : 'Ubah'}
              onClick={() => {
                setEditingId(isAuto ? null : r.id);
                setEditingIsAutoEkskul(r.id.startsWith('auto-ekskul-'));
                setForm({
                  nama: r.nama,
                  jenis: r.jenis,
                  tingkat: r.tingkat,
                  kurikulum: r.kurikulum,
                  tahun_ajaran: r.tahun_ajaran || school.academicYear,
                  semester: r.semester || school.semester,
                  wali_kelas: r.wali_kelas === '-' ? '' : r.wali_kelas,
                  ruang: r.ruang === '-' ? '' : r.ruang,
                  jumlah_anggota: r.jumlah_anggota,
                  kapasitas: r.kapasitas,
                  status_rombel: r.status_rombel || 'Aktif',
                });
                setModalOpen(true);
              }}
              className="p-1.5 rounded-lg text-sky-700 hover:bg-sky-50 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            {!isAuto && (
              <button
                type="button"
                title="Hapus rombel"
                onClick={() => onDelete(r.id)}
                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-5">
      <DapodikPageHeader
        title={`Rombongan Belajar — ${jenis}`}
        description={`TA ${school.academicYear} Semester ${school.semester} · Kurikulum ${kurikulum} · Tersinkron otomatis dengan Kelas, Siswa, Pembelajaran & Jadwal`}
        meta={<span className="tabular-nums">{rows.length} rombel terdaftar</span>}
        icon={Users}
        actions={
          onOpenPromotion && jenis === 'Reguler' ? (
            <button
              type="button"
              onClick={onOpenPromotion}
              className={DAPODIK_BTN_PRIMARY}
            >
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" /> Kenaikan Kelas / Promosi
            </button>
          ) : undefined
        }
      />

      {overCapacityCount > 0 && (
        <div className="p-3 rounded-lg bg-rose-50/80 border border-rose-200/80 text-xs text-rose-900 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" aria-hidden="true" />
          <span>
            Perhatian: <strong>{overCapacityCount} rombel</strong> melebihi kapasitas maksimal yang ditetapkan.
          </span>
        </div>
      )}

      {ROMBEL_NOTES[jenis] && (
        <div className="p-3 rounded-lg bg-sky-50/70 border border-sky-200/80 text-xs text-sky-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-sky-700 shrink-0" aria-hidden="true" />
            <span>{ROMBEL_NOTES[jenis]}</span>
          </div>
          {jenis === 'Ekskul' && onNavigateRoute && (
            <button
              type="button"
              onClick={() => onNavigateRoute('EkskulMaster')}
              className="text-xs font-medium text-sky-800 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Buka Ekstrakurikuler →
            </button>
          )}
        </div>
      )}

      <DapodikDataTable
        columns={columns}
        rows={rows}
        onAdd={() => {
          setEditingId(null);
          setEditingIsAutoEkskul(false);
          setForm({
            nama: '',
            jenis,
            tingkat: jenis === 'Ekskul' ? 'Semua' : '1',
            kurikulum,
            tahun_ajaran: school.academicYear,
            semester: school.semester,
            wali_kelas: teacherOptions[0] || '',
            ruang: '',
            jumlah_anggota: 0,
            kapasitas: jenis === 'Ekskul' ? 40 : 28,
            status_rombel: 'Aktif',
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
              onClick={() => onContinueSemester(jenis)}
              className={DAPODIK_BTN_SUBTLE}
            >
              <CopyPlus className="w-3.5 h-3.5" aria-hidden="true" />
              Lanjutkan Semester
            </button>
          ) : undefined
        }
      />

      <DapodikModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? `Ubah Rombel ${jenis}` : `Tambah Rombel ${jenis}`}
        subtitle={
          jenis === 'Reguler'
            ? 'Perubahan wali kelas, ruang, dan kapasitas disinkronkan otomatis ke menu Kelas & Rapor.'
            : jenis === 'Ekskul'
              ? 'Perubahan pembina, ruang, dan status disinkronkan otomatis ke menu Ekstrakurikuler.'
              : undefined
        }
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <DapodikFormField label="Nama Rombel" required>
              <input
                required
                className={DAPODIK_INPUT_CLS}
                value={form.nama}
                onChange={(e) => setForm({ ...form, nama: e.target.value })}
                placeholder={jenis === 'Reguler' ? 'Contoh: 1A, 2B' : 'Nama rombel'}
              />
            </DapodikFormField>
            <DapodikFormField label="Tingkat Pendidikan">
              <select
                className={DAPODIK_SELECT_CLS}
                value={form.tingkat}
                onChange={(e) => setForm({ ...form, tingkat: e.target.value })}
              >
                <option>1</option>
                <option>2</option>
                <option>3</option>
                <option>4</option>
                <option>5</option>
                <option>6</option>
                <option>Rangkap</option>
                <option>Semua</option>
              </select>
            </DapodikFormField>
            <DapodikFormField label="Tahun Ajaran">
              <input
                className={DAPODIK_INPUT_CLS}
                value={form.tahun_ajaran || school.academicYear}
                onChange={(e) => setForm({ ...form, tahun_ajaran: e.target.value })}
              />
            </DapodikFormField>
            <DapodikFormField label="Semester">
              <select
                className={DAPODIK_SELECT_CLS}
                value={form.semester || school.semester}
                onChange={(e) => setForm({ ...form, semester: e.target.value as '1' | '2' })}
              >
                <option value="1">1 (Ganjil)</option>
                <option value="2">2 (Genap)</option>
              </select>
            </DapodikFormField>
            <DapodikFormField label="Kurikulum">
              <select
                className={DAPODIK_SELECT_CLS}
                value={form.kurikulum}
                onChange={(e) => setForm({ ...form, kurikulum: e.target.value })}
              >
                {kurikulumOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </DapodikFormField>
            <DapodikFormField label={jenis === 'Ekskul' ? 'Pembina' : 'Wali Kelas / Pembimbing'}>
              <input
                list="dapodik-guru-list"
                className={DAPODIK_INPUT_CLS}
                value={form.wali_kelas}
                onChange={(e) => setForm({ ...form, wali_kelas: e.target.value })}
                placeholder="Pilih atau ketik nama guru"
              />
              <datalist id="dapodik-guru-list">
                {teacherOptions.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </DapodikFormField>
            <DapodikFormField label="Ruang">
              <input
                list="dapodik-ruang-list"
                className={DAPODIK_INPUT_CLS}
                value={form.ruang}
                onChange={(e) => setForm({ ...form, ruang: e.target.value })}
                placeholder="Contoh: Ruang Kelas 1A"
              />
              <datalist id="dapodik-ruang-list">
                {ruangOptions.map((rm) => (
                  <option key={rm} value={rm} />
                ))}
              </datalist>
            </DapodikFormField>
            <DapodikFormField label="Status Rombel">
              <select
                className={DAPODIK_SELECT_CLS}
                value={form.status_rombel || 'Aktif'}
                onChange={(e) =>
                  setForm({ ...form, status_rombel: e.target.value as 'Aktif' | 'Ditutup' | 'Arsip' })
                }
              >
                <option value="Aktif">Aktif</option>
                <option value="Ditutup">Ditutup</option>
                <option value="Arsip">Arsip</option>
              </select>
            </DapodikFormField>
            <DapodikFormField
              label="Jumlah Anggota"
              hint={
                isLiveMemberCount
                  ? jenis === 'Ekskul'
                    ? 'Dihitung otomatis dari anggota Ekstrakurikuler.'
                    : 'Dihitung otomatis dari data Siswa aktif.'
                  : undefined
              }
            >
              <input
                type="number"
                disabled={isLiveMemberCount}
                className={DAPODIK_INPUT_CLS}
                value={form.jumlah_anggota}
                onChange={(e) => setForm({ ...form, jumlah_anggota: Number(e.target.value) })}
              />
            </DapodikFormField>
            <DapodikFormField label="Kapasitas Maksimal">
              <input
                type="number"
                min={1}
                max={100}
                className={DAPODIK_INPUT_CLS}
                value={form.kapasitas}
                onChange={(e) => setForm({ ...form, kapasitas: Number(e.target.value) })}
              />
            </DapodikFormField>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200/80">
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
        open={Boolean(memberPreviewRombel)}
        onClose={() => setMemberPreviewRombel(null)}
        title={`Anggota Rombel ${memberPreviewRombel || ''} (${previewMembers.length} siswa)`}
        subtitle={
          previewRombelMeta
            ? `${jenis === 'Ekskul' ? 'Pembina' : 'Wali'}: ${previewRombelMeta.wali_kelas || '-'} · Ruang: ${previewRombelMeta.ruang || '-'} · Kapasitas: ${previewRombelMeta.kapasitas}`
            : undefined
        }
        size="lg"
      >
        <div className="space-y-3">
          {jenis === 'Reguler' &&
            memberPreviewRombel &&
            school.classProfiles?.[memberPreviewRombel]?.assistantTeacher?.trim() && (
              <div className="text-xs text-slate-600">
                Guru Pendamping:{' '}
                <strong className="text-slate-900">
                  {school.classProfiles[memberPreviewRombel].assistantTeacher!.trim()}
                </strong>
              </div>
            )}

          <div className="border border-slate-200/80 rounded-lg overflow-x-auto max-h-96">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50/80 text-slate-500 font-semibold sticky top-0 border-b border-slate-200/80">
                <tr>
                  <th className="py-2.5 px-3">No</th>
                  <th className="py-2.5 px-3">NIS</th>
                  <th className="py-2.5 px-3">NISN</th>
                  <th className="py-2.5 px-3">Nama Peserta Didik</th>
                  <th className="py-2.5 px-3 text-center">L/P</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {previewMembers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400">
                      Tidak ada siswa terdaftar pada rombel ini.
                    </td>
                  </tr>
                ) : (
                  previewMembers.map((s, idx) => (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="py-2 px-3 text-slate-400 tabular-nums">{idx + 1}</td>
                      <td className="py-2 px-3 font-mono text-slate-700">{s.nis}</td>
                      <td className="py-2 px-3 font-mono text-slate-500">
                        {pdExtended[s.id]?.nisn || '-'}
                      </td>
                      <td className="py-2 px-3 font-medium text-slate-900">{s.name}</td>
                      <td className="py-2 px-3 text-center text-slate-600">{s.gender}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {onNavigateRoute && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setMemberPreviewRombel(null);
                  onNavigateRoute(jenis === 'Ekskul' ? 'EkskulMaster' : 'PesertaDidik');
                }}
                className={DAPODIK_BTN_SECONDARY}
              >
                {jenis === 'Ekskul' ? 'Kelola di Ekstrakurikuler' : 'Kelola di Peserta Didik'}
              </button>
            </div>
          )}
        </div>
      </DapodikModal>
    </div>
  );
};
