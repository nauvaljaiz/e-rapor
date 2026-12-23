import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Download,
  Edit3,
  Eye,
  EyeOff,
  Info,
  Plus,
  Smile,
  Trash2,
  Upload,
  UserMinus,
} from 'lucide-react';
import type { Student } from '../../../types/rapor';
import type {
  DapodikParentProfile,
  DapodikPdExtended,
  DapodikPdKeluarItem,
  DapodikPdPeriodikEntry,
  DapodikPdPrestasiEntry,
  DapodikStatusHidup,
} from '../../../types/dapodik';
import { getSchoolRombelsFromStudents } from '../../../utils/grading';
import {
  applyPeriodicRecord,
  computeStudentCompleteness,
  maskNik,
  maskNoKk,
} from '../../../utils/dapodikValidation';
import { SlidingTabIndicator } from '../../../shared/components/MotionPrimitives';
import { DapodikDataTable, type DapodikTableColumn } from '../../../shared/components/DataTable';
import { DapodikFormField, DAPODIK_INPUT_CLS, DAPODIK_SELECT_CLS } from '../../../shared/components/FormField';
import { DapodikModal } from '../../../shared/components/Modal';
import {
  DAPODIK_BTN_DANGER,
  DAPODIK_BTN_PRIMARY,
  DAPODIK_BTN_SECONDARY,
  DapodikPageHeader,
  DapodikStatusBadge,
} from '../../../shared/components/PageHeader';

const PD_TABS = [
  { id: 'identitas', label: '1. Identitas' },
  { id: 'alamat', label: '2. Alamat' },
  { id: 'keluarga', label: '3. Keluarga' },
  { id: 'ayah', label: '4. Ayah' },
  { id: 'ibu', label: '5. Ibu' },
  { id: 'wali', label: '6. Wali' },
  { id: 'periodik', label: '7. Data Periodik' },
  { id: 'registrasi', label: '8. Registrasi' },
  { id: 'riwayat', label: '9. Riwayat' },
  { id: 'prestasi', label: '10. Prestasi' },
] as const;

type PdTabId = (typeof PD_TABS)[number]['id'];

const EMPTY_PARENT: DapodikParentProfile = {
  nama: '',
  nik: '',
  tahun_lahir: '',
  pendidikan: 'SMA / Sederajat',
  pekerjaan: 'Karyawan Swasta',
  penghasilan: 'Rp 2.000.000 - Rp 4.999.999',
  status_hidup: 'Masih Hidup',
  kebutuhan_khusus: 'Tidak Ada',
  telepon: '',
  alamat: '',
  hubungan: 'Wali',
};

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
  status_hidup_ayah: string;
  status_hidup_ibu: string;
  completeness: number;
}

interface DapodikPesertaDidikPageProps {
  keluar?: boolean;
  students: Student[];
  academicYear?: string;
  semester?: '1' | '2';
  pdExtended: Record<string, DapodikPdExtended>;
  pdKeluar: DapodikPdKeluarItem[];
  onSavePdExtended: (studentId: string, ext: DapodikPdExtended, nikUpdate?: string) => void;
  onMoveStudentToKeluar: (student: Student, ext: DapodikPdExtended | undefined, alasan: string, tgl: string, ket: string) => void;
  onAddPdKeluar: (item: Omit<DapodikPdKeluarItem, 'id'>) => void;
  onUpdatePdKeluar: (id: string, patch: Partial<DapodikPdKeluarItem>) => void;
  onDeletePdKeluar: (id: string) => void;
  onExportPeriodikExcel?: (rombelFilter: string) => void;
  onOpenPeriodikPage?: () => void;
}

export const DapodikPesertaDidikPage: React.FC<DapodikPesertaDidikPageProps> = ({
  keluar = false,
  students,
  academicYear = '2026/2027',
  semester = '1',
  pdExtended,
  pdKeluar,
  onSavePdExtended,
  onMoveStudentToKeluar,
  onAddPdKeluar,
  onUpdatePdKeluar,
  onDeletePdKeluar,
  onExportPeriodikExcel,
  onOpenPeriodikPage,
}) => {
  const [rombelFilter, setRombelFilter] = useState<string>('ALL');
  const [revealNik, setRevealNik] = useState(false);
  const [editStudent, setEditStudent] = useState<Student | null>(null);
  const [activeTab, setActiveTab] = useState<PdTabId>('identitas');
  const [nikDraft, setNikDraft] = useState('');
  const [extForm, setExtForm] = useState<DapodikPdExtended>({
    studentId: '',
    nisn: '',
    tempat_lahir: '',
    tgl_lahir: '',
    agama: 'Islam',
    nama_ayah: '',
    status_hidup_ayah: 'Masih Hidup',
    nama_ibu: '',
    status_hidup_ibu: 'Masih Hidup',
    alamat: '',
  });

  // Periodik draft for non-destructive append per semester
  const [periodikDraft, setPeriodikDraft] = useState({
    tahun_ajaran: academicYear,
    semester,
    tinggi_cm: 0,
    berat_kg: 0,
    lingkar_kepala_cm: 0,
    jarak_rumah_km: 0,
    waktu_tempuh_menit: 0,
    jumlah_saudara: 0,
    catatan: '',
  });

  // Prestasi draft
  const [prestasiDraft, setPrestasiDraft] = useState({
    jenis: 'Akademik',
    tingkat: 'Kecamatan',
    nama_kegiatan: '',
    tahun: new Date().getFullYear().toString(),
    penyelenggara: '',
    peringkat: 'Juara 1',
  });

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
        const comp = computeStudentCompleteness(s, ext);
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
          status_hidup_ayah: ext?.status_hidup_ayah || '',
          status_hidup_ibu: ext?.status_hidup_ibu || '',
          completeness: comp.percent,
        };
      });
  }, [students, pdExtended, rombelFilter]);

  const openEditActive = (row: ActivePdRow) => {
    const ext = pdExtended[row.id];
    setEditStudent(row.student);
    setActiveTab('identitas');
    setNikDraft(row.student.nik || '');
    setExtForm({
      studentId: row.id,
      nisn: ext?.nisn || '',
      no_kk: ext?.no_kk || '',
      nama_panggilan: ext?.nama_panggilan || '',
      tempat_lahir: ext?.tempat_lahir || '',
      tgl_lahir: ext?.tgl_lahir || '',
      agama: ext?.agama || 'Islam',
      kewarganegaraan: ext?.kewarganegaraan || 'WNI',
      negara: ext?.negara || 'Indonesia',
      kebutuhan_khusus: ext?.kebutuhan_khusus || 'Tidak Ada',
      alamat: ext?.alamat || '',
      rt: ext?.rt || '',
      rw: ext?.rw || '',
      desa_kelurahan: ext?.desa_kelurahan || '',
      kecamatan: ext?.kecamatan || '',
      kabupaten_kota: ext?.kabupaten_kota || '',
      provinsi: ext?.provinsi || '',
      kode_pos: ext?.kode_pos || '',
      tempat_tinggal: ext?.tempat_tinggal || 'Bersama Orang Tua',
      transportasi: ext?.transportasi || 'Sepeda Motor / Antar Jemput',
      jarak_rumah_km: ext?.jarak_rumah_km ?? 0,
      waktu_tempuh_menit: ext?.waktu_tempuh_menit ?? 0,
      anak_ke: ext?.anak_ke ?? 1,
      jumlah_saudara: ext?.jumlah_saudara ?? 0,
      status_tinggal: ext?.status_tinggal || 'Orang Tua Kandung',
      nama_ayah: ext?.ayah?.nama || ext?.nama_ayah || '',
      status_hidup_ayah: ext?.ayah?.status_hidup || ext?.status_hidup_ayah || 'Masih Hidup',
      nama_ibu: ext?.ibu?.nama || ext?.nama_ibu || '',
      status_hidup_ibu: ext?.ibu?.status_hidup || ext?.status_hidup_ibu || 'Masih Hidup',
      ayah: {
        ...EMPTY_PARENT,
        ...(ext?.ayah || {}),
        nama: ext?.ayah?.nama || ext?.nama_ayah || '',
        status_hidup: ext?.ayah?.status_hidup || ext?.status_hidup_ayah || 'Masih Hidup',
      },
      ibu: {
        ...EMPTY_PARENT,
        ...(ext?.ibu || {}),
        nama: ext?.ibu?.nama || ext?.nama_ibu || '',
        status_hidup: ext?.ibu?.status_hidup || ext?.status_hidup_ibu || 'Masih Hidup',
      },
      wali: {
        ...EMPTY_PARENT,
        ...(ext?.wali || {}),
      },
      periodikHistory: Array.isArray(ext?.periodikHistory) ? ext.periodikHistory : [],
      registrasi: ext?.registrasi || {
        tgl_masuk: '',
        jenis_pendaftaran: 'Siswa Baru',
        status_pendaftaran: 'Aktif',
        sekolah_asal: '',
        npsn_sekolah_asal: '',
      },
      riwayatPendidikan: Array.isArray(ext?.riwayatPendidikan) ? ext.riwayatPendidikan : [],
      prestasi: Array.isArray(ext?.prestasi) ? ext.prestasi : [],
      bantuanNote: ext?.bantuanNote || '',
    });
  };

  const handleSaveActive = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editStudent) return;
    const synced: DapodikPdExtended = {
      ...extForm,
      nama_ayah: extForm.ayah?.nama || extForm.nama_ayah || '',
      status_hidup_ayah: (extForm.ayah?.status_hidup || extForm.status_hidup_ayah || 'Masih Hidup') as DapodikStatusHidup,
      nama_ibu: extForm.ibu?.nama || extForm.nama_ibu || '',
      status_hidup_ibu: (extForm.ibu?.status_hidup || extForm.status_hidup_ibu || 'Masih Hidup') as DapodikStatusHidup,
    };
    onSavePdExtended(editStudent.id, synced, nikDraft.trim());
    setEditStudent(null);
  };

  const handleAddPeriodikEntry = () => {
    const entry: DapodikPdPeriodikEntry = {
      id: `per-${Date.now()}`,
      tahun_ajaran: periodikDraft.tahun_ajaran.trim() || academicYear,
      semester: periodikDraft.semester,
      tinggi_cm: Number(periodikDraft.tinggi_cm) || 0,
      berat_kg: Number(periodikDraft.berat_kg) || 0,
      lingkar_kepala_cm: Number(periodikDraft.lingkar_kepala_cm) || 0,
      jarak_rumah_km: Number(periodikDraft.jarak_rumah_km) || 0,
      waktu_tempuh_menit: Number(periodikDraft.waktu_tempuh_menit) || 0,
      jumlah_saudara: Number(periodikDraft.jumlah_saudara) || 0,
      catatan: periodikDraft.catatan.trim(),
      updated_at: new Date().toISOString().slice(0, 10),
    };
    setExtForm((prev) => ({
      ...prev,
      periodikHistory: applyPeriodicRecord(prev.periodikHistory, entry),
    }));
  };

  const handleAddPrestasi = () => {
    if (!prestasiDraft.nama_kegiatan.trim()) return;
    const entry: DapodikPdPrestasiEntry = {
      id: `prs-${Date.now()}`,
      ...prestasiDraft,
      nama_kegiatan: prestasiDraft.nama_kegiatan.trim(),
    };
    setExtForm((prev) => ({
      ...prev,
      prestasi: [entry, ...(prev.prestasi || [])],
    }));
    setPrestasiDraft({
      jenis: 'Akademik',
      tingkat: 'Kecamatan',
      nama_kegiatan: '',
      tahun: new Date().getFullYear().toString(),
      penyelenggara: '',
      peringkat: 'Juara 1',
    });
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
          <span className="font-mono text-[11px]">{revealNik ? r.nik : maskNik(r.nik)}</span>
        ) : (
          <DapodikStatusBadge tone="rose">
            <AlertCircle className="w-3 h-3" /> {r.nik ? '≠16 digit' : 'Kosong'}
          </DapodikStatusBadge>
        ),
      exportValue: (r) => maskNik(r.nik),
    },
    {
      key: 'rombel',
      label: 'Rombel',
      align: 'center',
      render: (r) => <DapodikStatusBadge tone="sky">{r.rombel}</DapodikStatusBadge>,
    },
    {
      key: 'completeness',
      label: 'Kelengkapan',
      align: 'center',
      render: (r) => (
        <div className="flex items-center justify-center gap-1.5 min-w-[78px]">
          <div className="w-10 h-1.5 rounded-full bg-slate-200 overflow-hidden">
            <div
              className={`h-full ${
                r.completeness >= 80
                  ? 'bg-emerald-500'
                  : r.completeness >= 50
                    ? 'bg-amber-500'
                    : 'bg-rose-500'
              }`}
              style={{ width: `${r.completeness}%` }}
            />
          </div>
          <span className="text-[11px] font-bold tabular-nums">{r.completeness}%</span>
        </div>
      ),
    },
    {
      key: 'status_hidup_ayah',
      label: 'Status Ayah',
      render: (r) => <span className="text-[11px]">{r.status_hidup_ayah || '-'}</span>,
    },
    {
      key: 'status_hidup_ibu',
      label: 'Status Ibu',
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
            title="Buka Profil 10 Tab"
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
      render: (r) => <DapodikStatusBadge tone="rose">{r.alasan_keluar}</DapodikStatusBadge>,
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

  const renderParentForm = (
    key: 'ayah' | 'ibu' | 'wali',
    title: string,
    includeStatusHidup: boolean,
  ) => {
    const parent = extForm[key] || EMPTY_PARENT;
    const setParent = (patch: Partial<DapodikParentProfile>) =>
      setExtForm((prev) => ({
        ...prev,
        [key]: { ...(prev[key] || EMPTY_PARENT), ...patch },
      }));

    return (
      <div className="space-y-3">
        <p className="text-xs font-bold text-slate-800">{title}</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          <DapodikFormField label="Nama Lengkap">
            <input className={DAPODIK_INPUT_CLS} value={parent.nama} onChange={(e) => setParent({ nama: e.target.value })} />
          </DapodikFormField>
          <DapodikFormField label="NIK (16 digit)" hint={parent.nik && !revealNik ? `Tersamar: ${maskNik(parent.nik)}` : undefined}>
            <input className={DAPODIK_INPUT_CLS} value={parent.nik} onChange={(e) => setParent({ nik: e.target.value })} />
          </DapodikFormField>
          <DapodikFormField label="Tahun Lahir">
            <input className={DAPODIK_INPUT_CLS} placeholder="Contoh: 1985" value={parent.tahun_lahir} onChange={(e) => setParent({ tahun_lahir: e.target.value })} />
          </DapodikFormField>
          <DapodikFormField label="Pendidikan Terakhir">
            <select className={DAPODIK_INPUT_CLS} value={parent.pendidikan} onChange={(e) => setParent({ pendidikan: e.target.value })}>
              <option>Tidak Sekolah</option>
              <option>SD / Sederajat</option>
              <option>SMP / Sederajat</option>
              <option>SMA / Sederajat</option>
              <option>D1 / D2 / D3</option>
              <option>D4 / S1</option>
              <option>S2</option>
              <option>S3</option>
            </select>
          </DapodikFormField>
          <DapodikFormField label="Pekerjaan">
            <select className={DAPODIK_INPUT_CLS} value={parent.pekerjaan} onChange={(e) => setParent({ pekerjaan: e.target.value })}>
              <option>Tidak Bekerja</option>
              <option>Petani / Pekebun</option>
              <option>Nelayan</option>
              <option>Buruh</option>
              <option>Karyawan Swasta</option>
              <option>PNS / TNI / Polri</option>
              <option>Wiraswasta / Pedagang</option>
              <option>Tenaga Pendidik / Medis</option>
              <option>Lainnya</option>
            </select>
          </DapodikFormField>
          <DapodikFormField label="Penghasilan Bulanan">
            <select className={DAPODIK_INPUT_CLS} value={parent.penghasilan} onChange={(e) => setParent({ penghasilan: e.target.value })}>
              <option>Tidak Berpenghasilan</option>
              <option>Kurang dari Rp 500.000</option>
              <option>Rp 500.000 - Rp 999.999</option>
              <option>Rp 1.000.000 - Rp 1.999.999</option>
              <option>Rp 2.000.000 - Rp 4.999.999</option>
              <option>Rp 5.000.000 - Rp 20.000.000</option>
              <option>Lebih dari Rp 20.000.000</option>
            </select>
          </DapodikFormField>
          {includeStatusHidup && (
            <DapodikFormField label="Status Hidup (Wajib v2027)" required>
              <select
                className={DAPODIK_INPUT_CLS}
                value={parent.status_hidup || 'Masih Hidup'}
                onChange={(e) => setParent({ status_hidup: e.target.value as DapodikStatusHidup })}
              >
                <option value="Masih Hidup">Masih Hidup</option>
                <option value="Meninggal Dunia">Meninggal Dunia</option>
                <option value="Tidak Diketahui">Tidak Diketahui</option>
              </select>
            </DapodikFormField>
          )}
          <DapodikFormField label="Kebutuhan Khusus">
            <select className={DAPODIK_INPUT_CLS} value={parent.kebutuhan_khusus || 'Tidak Ada'} onChange={(e) => setParent({ kebutuhan_khusus: e.target.value })}>
              <option>Tidak Ada</option>
              <option>Tuna Netra</option>
              <option>Tuna Rungu</option>
              <option>Tuna Grahita</option>
              <option>Tuna Daksa</option>
              <option>Lainnya</option>
            </select>
          </DapodikFormField>
          {key === 'wali' && (
            <>
              <DapodikFormField label="Nomor Telepon">
                <input className={DAPODIK_INPUT_CLS} value={parent.telepon || ''} onChange={(e) => setParent({ telepon: e.target.value })} />
              </DapodikFormField>
              <DapodikFormField label="Hubungan dengan PD">
                <input className={DAPODIK_INPUT_CLS} placeholder="Kakek / Nenek / Paman" value={parent.hubungan || ''} onChange={(e) => setParent({ hubungan: e.target.value })} />
              </DapodikFormField>
              <DapodikFormField label="Alamat Wali">
                <input className={DAPODIK_INPUT_CLS} value={parent.alamat || ''} onChange={(e) => setParent({ alamat: e.target.value })} />
              </DapodikFormField>
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <DapodikPageHeader
        title={keluar ? 'Peserta Didik Keluar' : 'Peserta Didik'}
        description={
          keluar
            ? 'Arsip mutasi, lulus, dan peserta didik non-aktif.'
            : 'Terhubung ke data siswa e-Rapor dengan NIK disamarkan secara default dan riwayat periodik per semester.'
        }
        icon={keluar ? UserMinus : Smile}
        meta={
          <span className="text-xs text-slate-500 tabular-nums">
            {keluar ? pdKeluar.length : activeRows.length} siswa
          </span>
        }
        actions={
          !keluar ? (
            <div className="flex flex-wrap items-center gap-2">
              {onExportPeriodikExcel && (
                <button
                  type="button"
                  onClick={() => onExportPeriodikExcel(rombelFilter)}
                  className={DAPODIK_BTN_SECONDARY}
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Export Excel TB &amp; BB</span>
                </button>
              )}
              {onOpenPeriodikPage && (
                <button
                  type="button"
                  onClick={onOpenPeriodikPage}
                  className={DAPODIK_BTN_PRIMARY}
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Import / Kelola TB &amp; BB</span>
                </button>
              )}
            </div>
          ) : undefined
        }
      />

      {!keluar && (
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center gap-2">
          <Info className="w-4 h-4 text-sky-700 shrink-0" />
          <span>
            <strong>Pembaruan v2027:</strong> Input usulan <strong>PIP</strong> dinonaktifkan (dikelola pusat via DTSEN/SiPintar). Klik ikon pensil untuk melengkapi <strong>10 tab profil</strong> peserta didik.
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
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={rombelFilter}
                onChange={(e) => setRombelFilter(e.target.value)}
                className={`${DAPODIK_SELECT_CLS} w-auto`}
              >
                <option value="ALL">Semua Rombel ({students.length})</option>
                {schoolRombels.map((r) => (
                  <option key={r} value={r}>
                    Kelas {r}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setRevealNik((v) => !v)}
                className={DAPODIK_BTN_SECONDARY}
              >
                {revealNik ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                {revealNik ? 'Samarkan NIK' : 'Tampilkan NIK'}
              </button>
            </div>
          }
        />
      )}

      {/* 10-Tab Student Profile Modal */}
      <DapodikModal
        open={Boolean(editStudent)}
        onClose={() => setEditStudent(null)}
        title={`Profil Lengkap Peserta Didik — ${editStudent?.name || ''}`}
        size="xl"
      >
        <form onSubmit={handleSaveActive} className="space-y-4">
          <div className="overflow-x-auto pb-1">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100/90 border border-slate-200/80 rounded-xl">
              {PD_TABS.map((t) => {
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`relative px-3 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                      active ? 'text-sky-900' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {active && <SlidingTabIndicator layoutId="dapodik-pd-modal-tab" />}
                    <span className="relative z-10">{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="min-h-[260px]">
            {activeTab === 'identitas' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <DapodikFormField label="NIS">
                  <input disabled className={DAPODIK_INPUT_CLS} value={editStudent?.nis || ''} />
                </DapodikFormField>
                <DapodikFormField label="Nama Lengkap">
                  <input disabled className={DAPODIK_INPUT_CLS} value={editStudent?.name || ''} />
                </DapodikFormField>
                <DapodikFormField label="Nama Panggilan">
                  <input className={DAPODIK_INPUT_CLS} value={extForm.nama_panggilan || ''} onChange={(e) => setExtForm({ ...extForm, nama_panggilan: e.target.value })} />
                </DapodikFormField>
                <DapodikFormField label="NISN (10 digit)" required>
                  <input className={DAPODIK_INPUT_CLS} value={extForm.nisn} onChange={(e) => setExtForm({ ...extForm, nisn: e.target.value })} />
                </DapodikFormField>
                <DapodikFormField label="NIK (16 digit)" required hint="Wajib 16 digit untuk validasi internal">
                  <input className={DAPODIK_INPUT_CLS} value={nikDraft} onChange={(e) => setNikDraft(e.target.value)} />
                </DapodikFormField>
                <DapodikFormField label="Nomor KK (16 digit)" hint={extForm.no_kk && !revealNik ? `Tersamar: ${maskNoKk(extForm.no_kk)}` : undefined}>
                  <input className={DAPODIK_INPUT_CLS} value={extForm.no_kk || ''} onChange={(e) => setExtForm({ ...extForm, no_kk: e.target.value })} />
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
                    <option>Kepercayaan kpd Tuhan YME</option>
                  </select>
                </DapodikFormField>
                <DapodikFormField label="Kewarganegaraan">
                  <select className={DAPODIK_INPUT_CLS} value={extForm.kewarganegaraan || 'WNI'} onChange={(e) => setExtForm({ ...extForm, kewarganegaraan: e.target.value })}>
                    <option>WNI</option>
                    <option>WNA</option>
                  </select>
                </DapodikFormField>
                <DapodikFormField label="Negara">
                  <input className={DAPODIK_INPUT_CLS} value={extForm.negara || 'Indonesia'} onChange={(e) => setExtForm({ ...extForm, negara: e.target.value })} />
                </DapodikFormField>
                <DapodikFormField label="Kebutuhan Khusus">
                  <select className={DAPODIK_INPUT_CLS} value={extForm.kebutuhan_khusus || 'Tidak Ada'} onChange={(e) => setExtForm({ ...extForm, kebutuhan_khusus: e.target.value })}>
                    <option>Tidak Ada</option>
                    <option>Tuna Netra</option>
                    <option>Tuna Rungu</option>
                    <option>Tuna Grahita</option>
                    <option>Tuna Daksa</option>
                    <option>Kesulitan Belajar / Lamban Belajar</option>
                    <option>Autis</option>
                  </select>
                </DapodikFormField>
              </div>
            )}

            {activeTab === 'alamat' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <div className="sm:col-span-2 lg:col-span-3">
                  <DapodikFormField label="Alamat Lengkap (Jalan / Dusun)">
                    <input className={DAPODIK_INPUT_CLS} value={extForm.alamat} onChange={(e) => setExtForm({ ...extForm, alamat: e.target.value })} />
                  </DapodikFormField>
                </div>
                <DapodikFormField label="RT">
                  <input className={DAPODIK_INPUT_CLS} value={extForm.rt || ''} onChange={(e) => setExtForm({ ...extForm, rt: e.target.value })} />
                </DapodikFormField>
                <DapodikFormField label="RW">
                  <input className={DAPODIK_INPUT_CLS} value={extForm.rw || ''} onChange={(e) => setExtForm({ ...extForm, rw: e.target.value })} />
                </DapodikFormField>
                <DapodikFormField label="Desa / Kelurahan">
                  <input className={DAPODIK_INPUT_CLS} value={extForm.desa_kelurahan || ''} onChange={(e) => setExtForm({ ...extForm, desa_kelurahan: e.target.value })} />
                </DapodikFormField>
                <DapodikFormField label="Kecamatan">
                  <input className={DAPODIK_INPUT_CLS} value={extForm.kecamatan || ''} onChange={(e) => setExtForm({ ...extForm, kecamatan: e.target.value })} />
                </DapodikFormField>
                <DapodikFormField label="Kabupaten / Kota">
                  <input className={DAPODIK_INPUT_CLS} value={extForm.kabupaten_kota || ''} onChange={(e) => setExtForm({ ...extForm, kabupaten_kota: e.target.value })} />
                </DapodikFormField>
                <DapodikFormField label="Provinsi">
                  <input className={DAPODIK_INPUT_CLS} value={extForm.provinsi || ''} onChange={(e) => setExtForm({ ...extForm, provinsi: e.target.value })} />
                </DapodikFormField>
                <DapodikFormField label="Kode Pos">
                  <input className={DAPODIK_INPUT_CLS} value={extForm.kode_pos || ''} onChange={(e) => setExtForm({ ...extForm, kode_pos: e.target.value })} />
                </DapodikFormField>
                <DapodikFormField label="Tempat Tinggal">
                  <select className={DAPODIK_INPUT_CLS} value={extForm.tempat_tinggal || 'Bersama Orang Tua'} onChange={(e) => setExtForm({ ...extForm, tempat_tinggal: e.target.value })}>
                    <option>Bersama Orang Tua</option>
                    <option>Wali / Kerabat</option>
                    <option>Kost / Asrama</option>
                    <option>Panti Asuhan</option>
                  </select>
                </DapodikFormField>
                <DapodikFormField label="Transportasi ke Sekolah">
                  <select className={DAPODIK_INPUT_CLS} value={extForm.transportasi || 'Sepeda Motor / Antar Jemput'} onChange={(e) => setExtForm({ ...extForm, transportasi: e.target.value })}>
                    <option>Jalan Kaki</option>
                    <option>Sepeda</option>
                    <option>Sepeda Motor / Antar Jemput</option>
                    <option>Angkutan Umum / Ojek</option>
                    <option>Mobil Pribadi</option>
                    <option>Lainnya</option>
                  </select>
                </DapodikFormField>
                <DapodikFormField label="Jarak Rumah (km)">
                  <input type="number" step="0.1" className={DAPODIK_INPUT_CLS} value={extForm.jarak_rumah_km ?? 0} onChange={(e) => setExtForm({ ...extForm, jarak_rumah_km: Number(e.target.value) })} />
                </DapodikFormField>
                <DapodikFormField label="Waktu Tempuh (menit)">
                  <input type="number" className={DAPODIK_INPUT_CLS} value={extForm.waktu_tempuh_menit ?? 0} onChange={(e) => setExtForm({ ...extForm, waktu_tempuh_menit: Number(e.target.value) })} />
                </DapodikFormField>
              </div>
            )}

            {activeTab === 'keluarga' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <DapodikFormField label="Anak ke-berapa">
                  <input type="number" min={1} className={DAPODIK_INPUT_CLS} value={extForm.anak_ke ?? 1} onChange={(e) => setExtForm({ ...extForm, anak_ke: Number(e.target.value) })} />
                </DapodikFormField>
                <DapodikFormField label="Jumlah Saudara Kandung">
                  <input type="number" min={0} className={DAPODIK_INPUT_CLS} value={extForm.jumlah_saudara ?? 0} onChange={(e) => setExtForm({ ...extForm, jumlah_saudara: Number(e.target.value) })} />
                </DapodikFormField>
                <DapodikFormField label="Status Tinggal Bersama">
                  <select className={DAPODIK_INPUT_CLS} value={extForm.status_tinggal || 'Orang Tua Kandung'} onChange={(e) => setExtForm({ ...extForm, status_tinggal: e.target.value })}>
                    <option>Orang Tua Kandung</option>
                    <option>Ayah Saja</option>
                    <option>Ibu Saja</option>
                    <option>Wali / Kerabat</option>
                    <option>Panti Asuhan</option>
                  </select>
                </DapodikFormField>
              </div>
            )}

            {activeTab === 'ayah' && renderParentForm('ayah', 'Biodata Ayah Kandung', true)}
            {activeTab === 'ibu' && renderParentForm('ibu', 'Biodata Ibu Kandung', true)}
            {activeTab === 'wali' && renderParentForm('wali', 'Biodata Wali (Opsional)', false)}

            {activeTab === 'periodik' && (
              <div className="space-y-4">
                <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-900">
                  Data periodik disimpan <strong>per Tahun Ajaran & Semester</strong> tanpa menimpa riwayat semester sebelumnya.
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
                  <DapodikFormField label="Tahun Ajaran">
                    <input className={DAPODIK_INPUT_CLS} value={periodikDraft.tahun_ajaran} onChange={(e) => setPeriodikDraft({ ...periodikDraft, tahun_ajaran: e.target.value })} />
                  </DapodikFormField>
                  <DapodikFormField label="Semester">
                    <select className={DAPODIK_INPUT_CLS} value={periodikDraft.semester} onChange={(e) => setPeriodikDraft({ ...periodikDraft, semester: e.target.value as '1' | '2' })}>
                      <option value="1">1 (Ganjil)</option>
                      <option value="2">2 (Genap)</option>
                    </select>
                  </DapodikFormField>
                  <DapodikFormField label="Tinggi Badan (cm)">
                    <input type="number" className={DAPODIK_INPUT_CLS} value={periodikDraft.tinggi_cm} onChange={(e) => setPeriodikDraft({ ...periodikDraft, tinggi_cm: Number(e.target.value) })} />
                  </DapodikFormField>
                  <DapodikFormField label="Berat Badan (kg)">
                    <input type="number" className={DAPODIK_INPUT_CLS} value={periodikDraft.berat_kg} onChange={(e) => setPeriodikDraft({ ...periodikDraft, berat_kg: Number(e.target.value) })} />
                  </DapodikFormField>
                  <DapodikFormField label="Lingkar Kepala (cm)">
                    <input type="number" className={DAPODIK_INPUT_CLS} value={periodikDraft.lingkar_kepala_cm} onChange={(e) => setPeriodikDraft({ ...periodikDraft, lingkar_kepala_cm: Number(e.target.value) })} />
                  </DapodikFormField>
                  <DapodikFormField label="Jarak Rumah (km)">
                    <input type="number" step="0.1" className={DAPODIK_INPUT_CLS} value={periodikDraft.jarak_rumah_km} onChange={(e) => setPeriodikDraft({ ...periodikDraft, jarak_rumah_km: Number(e.target.value) })} />
                  </DapodikFormField>
                  <DapodikFormField label="Waktu Tempuh (mnt)">
                    <input type="number" className={DAPODIK_INPUT_CLS} value={periodikDraft.waktu_tempuh_menit} onChange={(e) => setPeriodikDraft({ ...periodikDraft, waktu_tempuh_menit: Number(e.target.value) })} />
                  </DapodikFormField>
                  <div className="flex items-end">
                    <button
                      type="button"
                      onClick={handleAddPeriodikEntry}
                      className={`${DAPODIK_BTN_PRIMARY} w-full`}
                    >
                      <Plus className="w-3.5 h-3.5" /> Tambah/Perbarui
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-100 font-bold text-slate-600">
                      <tr>
                        <th className="py-2 px-3">TA / Sem</th>
                        <th className="py-2 px-3 text-center">Tinggi</th>
                        <th className="py-2 px-3 text-center">Berat</th>
                        <th className="py-2 px-3 text-center">Lingkar Kpl</th>
                        <th className="py-2 px-3 text-center">Jarak</th>
                        <th className="py-2 px-3 text-center">Waktu</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(extForm.periodikHistory || []).length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-5 text-center text-slate-400">
                            Belum ada riwayat periodik.
                          </td>
                        </tr>
                      ) : (
                        (extForm.periodikHistory || []).map((p) => (
                          <tr key={p.id}>
                            <td className="py-2 px-3 font-semibold">{p.tahun_ajaran} · Sem {p.semester}</td>
                            <td className="py-2 px-3 text-center tabular-nums">{p.tinggi_cm} cm</td>
                            <td className="py-2 px-3 text-center tabular-nums">{p.berat_kg} kg</td>
                            <td className="py-2 px-3 text-center tabular-nums">{p.lingkar_kepala_cm || 0} cm</td>
                            <td className="py-2 px-3 text-center tabular-nums">{p.jarak_rumah_km} km</td>
                            <td className="py-2 px-3 text-center tabular-nums">{p.waktu_tempuh_menit} mnt</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeTab === 'registrasi' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <DapodikFormField label="Tanggal Masuk">
                  <input
                    type="date"
                    className={DAPODIK_INPUT_CLS}
                    value={extForm.registrasi?.tgl_masuk || ''}
                    onChange={(e) =>
                      setExtForm({ ...extForm, registrasi: { ...extForm.registrasi!, tgl_masuk: e.target.value } })
                    }
                  />
                </DapodikFormField>
                <DapodikFormField label="Jenis Pendaftaran">
                  <select
                    className={DAPODIK_INPUT_CLS}
                    value={extForm.registrasi?.jenis_pendaftaran || 'Siswa Baru'}
                    onChange={(e) =>
                      setExtForm({ ...extForm, registrasi: { ...extForm.registrasi!, jenis_pendaftaran: e.target.value } })
                    }
                  >
                    <option>Siswa Baru</option>
                    <option>Pindahan</option>
                    <option>Kembali Bersekolah</option>
                  </select>
                </DapodikFormField>
                <DapodikFormField label="Status Pendaftaran">
                  <select
                    className={DAPODIK_INPUT_CLS}
                    value={extForm.registrasi?.status_pendaftaran || 'Aktif'}
                    onChange={(e) =>
                      setExtForm({ ...extForm, registrasi: { ...extForm.registrasi!, status_pendaftaran: e.target.value } })
                    }
                  >
                    <option>Aktif</option>
                    <option>Mutasi Keluar</option>
                    <option>Lulus</option>
                  </select>
                </DapodikFormField>
                <DapodikFormField label="Sekolah Asal (TK/SD)">
                  <input
                    className={DAPODIK_INPUT_CLS}
                    value={extForm.registrasi?.sekolah_asal || ''}
                    onChange={(e) =>
                      setExtForm({ ...extForm, registrasi: { ...extForm.registrasi!, sekolah_asal: e.target.value } })
                    }
                  />
                </DapodikFormField>
                <DapodikFormField label="NPSN Sekolah Asal">
                  <input
                    className={DAPODIK_INPUT_CLS}
                    value={extForm.registrasi?.npsn_sekolah_asal || ''}
                    onChange={(e) =>
                      setExtForm({ ...extForm, registrasi: { ...extForm.registrasi!, npsn_sekolah_asal: e.target.value } })
                    }
                  />
                </DapodikFormField>
                <DapodikFormField label="Nomor Ijazah (jika relevan)">
                  <input
                    className={DAPODIK_INPUT_CLS}
                    value={extForm.registrasi?.no_ijazah || ''}
                    onChange={(e) =>
                      setExtForm({ ...extForm, registrasi: { ...extForm.registrasi!, no_ijazah: e.target.value } })
                    }
                  />
                </DapodikFormField>
              </div>
            )}

            {activeTab === 'riwayat' && (
              <div className="space-y-3">
                <p className="text-xs text-slate-600">
                  Riwayat kenaikan kelas, perpindahan rombel, mutasi, dan kelulusan dicatat otomatis dari menu <strong>Riwayat & Promosi</strong>.
                </p>
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-100 font-bold text-slate-600">
                      <tr>
                        <th className="py-2 px-3">Tanggal</th>
                        <th className="py-2 px-3">TA / Sem</th>
                        <th className="py-2 px-3">Jenis</th>
                        <th className="py-2 px-3">Dari → Ke</th>
                        <th className="py-2 px-3">Keterangan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(extForm.riwayatPendidikan || []).length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-6 text-center text-slate-400">
                            Belum ada riwayat pendidikan tercatat.
                          </td>
                        </tr>
                      ) : (
                        (extForm.riwayatPendidikan || []).map((h) => (
                          <tr key={h.id}>
                            <td className="py-2 px-3 font-mono text-[11px]">{h.tanggal}</td>
                            <td className="py-2 px-3">{h.tahun_ajaran} · S{h.semester}</td>
                            <td className="py-2 px-3 font-bold">{h.jenis}</td>
                            <td className="py-2 px-3">{h.dari} → {h.ke}</td>
                            <td className="py-2 px-3 text-slate-600">{h.keterangan}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeTab === 'prestasi' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
                  <DapodikFormField label="Jenis Prestasi">
                    <select className={DAPODIK_INPUT_CLS} value={prestasiDraft.jenis} onChange={(e) => setPrestasiDraft({ ...prestasiDraft, jenis: e.target.value })}>
                      <option>Akademik</option>
                      <option>Sains</option>
                      <option>Olahraga</option>
                      <option>Seni</option>
                      <option>Keagamaan</option>
                      <option>Lainnya</option>
                    </select>
                  </DapodikFormField>
                  <DapodikFormField label="Tingkat">
                    <select className={DAPODIK_INPUT_CLS} value={prestasiDraft.tingkat} onChange={(e) => setPrestasiDraft({ ...prestasiDraft, tingkat: e.target.value })}>
                      <option>Sekolah</option>
                      <option>Kecamatan</option>
                      <option>Kabupaten/Kota</option>
                      <option>Provinsi</option>
                      <option>Nasional</option>
                    </select>
                  </DapodikFormField>
                  <DapodikFormField label="Tahun">
                    <input className={DAPODIK_INPUT_CLS} value={prestasiDraft.tahun} onChange={(e) => setPrestasiDraft({ ...prestasiDraft, tahun: e.target.value })} />
                  </DapodikFormField>
                  <DapodikFormField label="Nama Kegiatan">
                    <input className={DAPODIK_INPUT_CLS} value={prestasiDraft.nama_kegiatan} onChange={(e) => setPrestasiDraft({ ...prestasiDraft, nama_kegiatan: e.target.value })} />
                  </DapodikFormField>
                  <DapodikFormField label="Penyelenggara">
                    <input className={DAPODIK_INPUT_CLS} value={prestasiDraft.penyelenggara} onChange={(e) => setPrestasiDraft({ ...prestasiDraft, penyelenggara: e.target.value })} />
                  </DapodikFormField>
                  <DapodikFormField label="Peringkat">
                    <input className={DAPODIK_INPUT_CLS} value={prestasiDraft.peringkat} onChange={(e) => setPrestasiDraft({ ...prestasiDraft, peringkat: e.target.value })} />
                  </DapodikFormField>
                  <div className="sm:col-span-3 flex justify-end">
                    <button
                      type="button"
                      onClick={handleAddPrestasi}
                      className={DAPODIK_BTN_PRIMARY}
                    >
                      <Plus className="w-3.5 h-3.5" /> Tambah Prestasi
                    </button>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-600">
                  <strong>Kesejahteraan / PIP:</strong> Penginputan usulan PIP dinonaktifkan sesuai Dapodik v2027 (verifikasi resmi dilakukan terpusat via DTSEN/SiPintar).
                </div>

                <div className="space-y-2">
                  {(extForm.prestasi || []).length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-4">Belum ada prestasi tercatat.</p>
                  ) : (
                    (extForm.prestasi || []).map((pr) => (
                      <div key={pr.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-2 text-xs">
                        <div>
                          <div className="font-bold text-slate-900">{pr.nama_kegiatan}</div>
                          <div className="text-slate-500">
                            {pr.jenis} · Tingkat {pr.tingkat} · {pr.tahun} · {pr.peringkat} ({pr.penyelenggara || '-'})
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setExtForm((prev) => ({
                              ...prev,
                              prestasi: (prev.prestasi || []).filter((x) => x.id !== pr.id),
                            }))
                          }
                          className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setEditStudent(null)} className={DAPODIK_BTN_SECONDARY}>
              Batal
            </button>
            <button type="submit" className={DAPODIK_BTN_PRIMARY}>
              Simpan Profil PD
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
            Siswa akan dicatat pada daftar <strong>PD Keluar</strong> (arsip mutasi/lulus Dapodik). Penghapusan dari daftar siswa aktif e-Rapor tetap dilakukan secara manual dari menu <strong>Siswa</strong> demi keamanan data nilai rapor.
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
            <button type="button" onClick={() => setKeluarModalStudent(null)} className={DAPODIK_BTN_SECONDARY}>
              Batal
            </button>
            <button type="submit" className={DAPODIK_BTN_DANGER}>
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
            <button type="button" onClick={() => setKeluarFormOpen(false)} className={DAPODIK_BTN_SECONDARY}>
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
