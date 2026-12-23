import React, { useState } from 'react';
import {
  AlertTriangle,
  Award,
  Briefcase,
  ClipboardList,
  Edit3,
  Eye,
  EyeOff,
  GraduationCap,
  Plus,
  Trash2,
  User,
  UserX,
} from 'lucide-react';
import type { DapodikPtkAssignmentHistory, DapodikPtkItem } from '../../../types/dapodik';
import { maskNik } from '../../../utils/dapodikValidation';
import { DapodikDataTable, type DapodikTableColumn } from '../../../shared/components/DataTable';
import { DapodikFormField, DAPODIK_INPUT_CLS, DAPODIK_SELECT_CLS, DAPODIK_TEXTAREA_CLS } from '../../../shared/components/FormField';
import { DapodikModal } from '../../../shared/components/Modal';
import {
  DAPODIK_BTN_PRIMARY,
  DAPODIK_BTN_SECONDARY,
  DapodikPageHeader,
  DapodikStatusBadge,
} from '../../../shared/components/PageHeader';
import { SlidingTabIndicator } from '../../../shared/components/MotionPrimitives';

interface DapodikGtkPageProps {
  mode: 'Guru' | 'Tendik' | 'PtkNonAktif';
  ptk: DapodikPtkItem[];
  onAdd: (item: Omit<DapodikPtkItem, 'id'>) => void;
  onUpdate: (id: string, patch: Partial<DapodikPtkItem>) => void;
  onDelete: (id: string) => void;
}

type GtkTab = 'identitas' | 'kepegawaian' | 'pendidikan' | 'kompetensi' | 'penugasan';

function emptyForm(mode: 'Guru' | 'Tendik' | 'PtkNonAktif'): Omit<DapodikPtkItem, 'id'> {
  const isTendik = mode === 'Tendik';
  return {
    nama: '',
    nik: '',
    nuptk: '',
    nip: '',
    jk: 'L',
    tempat_lahir: '',
    tgl_lahir: '',
    agama: 'Islam',
    alamat: '',
    telepon: '',
    kategori: isTendik ? 'Tendik' : 'Guru',
    status_kepegawaian: 'PNS',
    jenis_ptk: isTendik ? 'Tenaga Administrasi' : 'Guru Kelas',
    pangkat: '',
    golongan: '',
    tmt_tugas: '',
    unit_kerja: '',
    mapel: isTendik ? '-' : 'Guru Kelas',
    tmt_pns: '',
    sertifikasi: isTendik ? '-' : 'Belum',
    email: '',
    aktif: true,
    alasan_keluar: '',
    tgl_keluar: '',
    pendidikan: {
      jenjang_terakhir: 'S1',
      program_studi: '',
      perguruan_tinggi: '',
      tahun_lulus: '',
      no_ijazah: '',
    },
    kompetensi: {
      bidang_sertifikasi: '',
      tahun_sertifikasi: '',
      no_sertifikat: '',
      riwayat_pelatihan: '',
      lisensi_tambahan: '',
    },
    penugasanHistory: [],
  };
}

export const DapodikGtkPage: React.FC<DapodikGtkPageProps> = ({
  mode,
  ptk,
  onAdd,
  onUpdate,
  onDelete,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<GtkTab>('identitas');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showNik, setShowNik] = useState(false);
  const [form, setForm] = useState<Omit<DapodikPtkItem, 'id'>>(emptyForm(mode));
  const [draftPenugasan, setDraftPenugasan] = useState<Omit<DapodikPtkAssignmentHistory, 'id'>>({
    peran: 'Guru Kelas',
    unit_atau_rombel: '',
    no_sk: '',
    tgl_mulai: '',
    tgl_selesai: '',
    status: 'Aktif',
  });

  const isNonAktif = mode === 'PtkNonAktif';
  const rows = ptk.filter((p) => (isNonAktif ? !p.aktif : p.aktif && p.kategori === mode));

  const meta = {
    Guru: {
      title: 'Data Guru',
      desc: 'Profil pendidik aktif terpusat dengan pemisahan identitas dan riwayat penugasan',
      icon: GraduationCap,
    },
    Tendik: {
      title: 'Data Tenaga Kependidikan (Tendik)',
      desc: 'Daftar staf administrasi, pustakawan, laboran, dan penjaga sekolah',
      icon: Briefcase,
    },
    PtkNonAktif: {
      title: 'GTK Non-Aktif',
      desc: 'Riwayat guru dan tenaga kependidikan pensiun, mutasi, atau keluar',
      icon: UserX,
    },
  }[mode];

  const openAdd = () => {
    setEditingId(null);
    setActiveTab('identitas');
    setShowNik(false);
    setForm(emptyForm(mode));
    setModalOpen(true);
  };

  const openEdit = (r: DapodikPtkItem) => {
    setEditingId(r.id);
    setActiveTab('identitas');
    setShowNik(false);
    setForm({
      ...emptyForm(mode),
      ...r,
      pendidikan: {
        jenjang_terakhir: r.pendidikan?.jenjang_terakhir || 'S1',
        program_studi: r.pendidikan?.program_studi || '',
        perguruan_tinggi: r.pendidikan?.perguruan_tinggi || '',
        tahun_lulus: r.pendidikan?.tahun_lulus || '',
        no_ijazah: r.pendidikan?.no_ijazah || '',
      },
      kompetensi: {
        bidang_sertifikasi: r.kompetensi?.bidang_sertifikasi || '',
        tahun_sertifikasi: r.kompetensi?.tahun_sertifikasi || '',
        no_sertifikat: r.kompetensi?.no_sertifikat || '',
        riwayat_pelatihan: r.kompetensi?.riwayat_pelatihan || '',
        lisensi_tambahan: r.kompetensi?.lisensi_tambahan || '',
      },
      penugasanHistory: Array.isArray(r.penugasanHistory) ? [...r.penugasanHistory] : [],
    });
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingId) onUpdate(editingId, form);
    else onAdd(form);
    setModalOpen(false);
  };

  const handleAddPenugasan = () => {
    if (!draftPenugasan.peran.trim()) return;
    const entry: DapodikPtkAssignmentHistory = {
      ...draftPenugasan,
      id: `asgn-${Date.now()}`,
      unit_atau_rombel: draftPenugasan.unit_atau_rombel.trim() || '-',
      tgl_mulai: draftPenugasan.tgl_mulai || new Date().toISOString().slice(0, 10),
    };
    setForm((prev) => ({
      ...prev,
      penugasanHistory: [entry, ...(prev.penugasanHistory || [])],
    }));
    setDraftPenugasan({
      peran: 'Guru Kelas',
      unit_atau_rombel: '',
      no_sk: '',
      tgl_mulai: '',
      tgl_selesai: '',
      status: 'Aktif',
    });
  };

  const removePenugasan = (id: string) => {
    setForm((prev) => ({
      ...prev,
      penugasanHistory: (prev.penugasanHistory || []).filter((p) => p.id !== id),
    }));
  };

  const columns: DapodikTableColumn<DapodikPtkItem>[] = [
    {
      key: 'nama',
      label: 'Nama Lengkap',
      render: (r) => (
        <div>
          <div className="font-semibold text-slate-900">{r.nama}</div>
          <div className="text-[11px] text-slate-500">{r.email || '-'}</div>
        </div>
      ),
    },
    {
      key: 'nik',
      label: 'NIK',
      render: (r) => <span className="font-mono text-[11px] text-slate-600">{maskNik(r.nik)}</span>,
    },
    { key: 'jk', label: 'L/P', align: 'center' },
    {
      key: 'nuptk',
      label: 'NUPTK',
      render: (r) =>
        r.nuptk ? (
          <span className="font-mono text-[11px]">{r.nuptk}</span>
        ) : (
          <DapodikStatusBadge tone="amber">
            <span className="inline-flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" /> Kosong
            </span>
          </DapodikStatusBadge>
        ),
    },
    { key: 'status_kepegawaian', label: 'Status Kepeg.' },
    { key: 'jenis_ptk', label: 'Jenis GTK' },
    ...(isNonAktif
      ? [
          {
            key: 'alasan_keluar',
            label: 'Alasan Keluar',
            render: (r: DapodikPtkItem) => (
              <DapodikStatusBadge tone="rose">{r.alasan_keluar || 'Keluar'}</DapodikStatusBadge>
            ),
          },
          { key: 'tgl_keluar', label: 'Tanggal Keluar' },
        ]
      : [
          {
            key: 'penugasanHistory',
            label: 'Penugasan',
            align: 'center' as const,
            render: (r: DapodikPtkItem) => (
              <span className="text-[11px] font-medium text-slate-600 tabular-nums">
                {r.penugasanHistory?.length || 0} riwayat
              </span>
            ),
          },
          {
            key: 'sertifikasi',
            label: 'Sertifikasi',
            align: 'center' as const,
            render: (r: DapodikPtkItem) => (
              <DapodikStatusBadge tone={r.sertifikasi === 'Sudah' ? 'emerald' : 'neutral'}>
                {r.sertifikasi}
              </DapodikStatusBadge>
            ),
          },
        ]),
    {
      key: '_actions',
      label: 'Aksi',
      align: 'center',
      sortable: false,
      render: (r) => (
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={() => openEdit(r)}
            className="p-1.5 rounded-lg text-sky-700 hover:bg-sky-50 cursor-pointer"
            title="Ubah Profil & Riwayat Penugasan"
          >
            <Edit3 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(r.id)}
            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
            title="Hapus GTK"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ];

  const TABS: Array<{ id: GtkTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'identitas', label: 'Identitas', icon: User },
    { id: 'kepegawaian', label: 'Kepegawaian', icon: Briefcase },
    { id: 'pendidikan', label: 'Pendidikan', icon: GraduationCap },
    { id: 'kompetensi', label: 'Kompetensi & Sertifikasi', icon: Award },
    { id: 'penugasan', label: 'Riwayat Penugasan', icon: ClipboardList },
  ];

  return (
    <div className="space-y-4">
      <DapodikPageHeader
        title={meta.title}
        description={meta.desc}
        meta={<span className="tabular-nums">Total: {rows.length} GTK</span>}
        icon={meta.icon}
      />

      <DapodikDataTable
        columns={columns}
        rows={rows}
        onAdd={!isNonAktif ? openAdd : undefined}
        addLabel={`Tambah ${mode}`}
        exportFilename={`${mode.toLowerCase()}_dapodik.csv`}
        emptyText={`Belum ada data ${meta.title.toLowerCase()}.`}
      />

      <DapodikModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? `Profil GTK: ${form.nama}` : `Tambah ${mode}`}
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="inline-flex max-w-full overflow-x-auto items-center gap-1 p-1 bg-slate-100/90 border border-slate-200/80 rounded-xl">
            {TABS.map((t) => {
              const TabIcon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs whitespace-nowrap cursor-pointer transition-colors ${
                    active
                      ? 'text-slate-900 font-semibold'
                      : 'text-slate-600 font-medium hover:text-slate-900'
                  }`}
                >
                  {active && <SlidingTabIndicator layoutId="dapodik-gtk-modal-tab" />}
                  <TabIcon className="w-3.5 h-3.5 relative z-10" />
                  <span className="relative z-10">{t.label}</span>
                </button>
              );
            })}
          </div>

          {activeTab === 'identitas' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <DapodikFormField label="Nama Lengkap & Gelar" required>
                <input required className={DAPODIK_INPUT_CLS} value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} />
              </DapodikFormField>
              <DapodikFormField label="NIK (16 digit)" required>
                <div className="flex gap-1.5">
                  <input
                    required
                    type={showNik ? 'text' : 'password'}
                    className={DAPODIK_INPUT_CLS}
                    value={form.nik}
                    onChange={(e) => setForm({ ...form, nik: e.target.value })}
                  />
                  <button
                    type="button"
                    onClick={() => setShowNik((v) => !v)}
                    className="px-2.5 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50 cursor-pointer"
                    title={showNik ? 'Sembunyikan NIK' : 'Tampilkan NIK'}
                  >
                    {showNik ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </DapodikFormField>
              <DapodikFormField label="NUPTK">
                <input className={DAPODIK_INPUT_CLS} value={form.nuptk} onChange={(e) => setForm({ ...form, nuptk: e.target.value })} />
              </DapodikFormField>
              <DapodikFormField label="Jenis Kelamin">
                <select className={DAPODIK_INPUT_CLS} value={form.jk} onChange={(e) => setForm({ ...form, jk: e.target.value as 'L' | 'P' })}>
                  <option value="L">Laki-laki</option>
                  <option value="P">Perempuan</option>
                </select>
              </DapodikFormField>
              <DapodikFormField label="Tempat Lahir">
                <input className={DAPODIK_INPUT_CLS} value={form.tempat_lahir || ''} onChange={(e) => setForm({ ...form, tempat_lahir: e.target.value })} />
              </DapodikFormField>
              <DapodikFormField label="Tanggal Lahir">
                <input type="date" className={DAPODIK_INPUT_CLS} value={form.tgl_lahir || ''} onChange={(e) => setForm({ ...form, tgl_lahir: e.target.value })} />
              </DapodikFormField>
              <DapodikFormField label="Agama">
                <select className={DAPODIK_INPUT_CLS} value={form.agama || 'Islam'} onChange={(e) => setForm({ ...form, agama: e.target.value })}>
                  <option>Islam</option>
                  <option>Kristen</option>
                  <option>Katolik</option>
                  <option>Hindu</option>
                  <option>Buddha</option>
                  <option>Khonghucu</option>
                </select>
              </DapodikFormField>
              <DapodikFormField label="Nomor Telepon">
                <input className={DAPODIK_INPUT_CLS} value={form.telepon || ''} onChange={(e) => setForm({ ...form, telepon: e.target.value })} />
              </DapodikFormField>
              <DapodikFormField label="Email">
                <input type="email" className={DAPODIK_INPUT_CLS} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </DapodikFormField>
              <DapodikFormField label="Alamat Lengkap">
                <input className={DAPODIK_INPUT_CLS} value={form.alamat || ''} onChange={(e) => setForm({ ...form, alamat: e.target.value })} />
              </DapodikFormField>
            </div>
          )}

          {activeTab === 'kepegawaian' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <DapodikFormField label="Kategori GTK">
                <select className={DAPODIK_INPUT_CLS} value={form.kategori} onChange={(e) => setForm({ ...form, kategori: e.target.value as 'Guru' | 'Tendik' })}>
                  <option value="Guru">Guru</option>
                  <option value="Tendik">Tendik</option>
                </select>
              </DapodikFormField>
              <DapodikFormField label="Status Kepegawaian">
                <select className={DAPODIK_INPUT_CLS} value={form.status_kepegawaian} onChange={(e) => setForm({ ...form, status_kepegawaian: e.target.value })}>
                  <option>PNS</option>
                  <option>PPPK</option>
                  <option>GTY/PTY</option>
                  <option>Guru Honor Sekolah</option>
                  <option>Tenaga Honor Sekolah</option>
                </select>
              </DapodikFormField>
              <DapodikFormField label="NIP (ASN)">
                <input className={DAPODIK_INPUT_CLS} value={form.nip} onChange={(e) => setForm({ ...form, nip: e.target.value })} />
              </DapodikFormField>
              <DapodikFormField label="Jenis GTK">
                <input className={DAPODIK_INPUT_CLS} value={form.jenis_ptk} onChange={(e) => setForm({ ...form, jenis_ptk: e.target.value })} />
              </DapodikFormField>
              <DapodikFormField label="Pangkat">
                <input className={DAPODIK_INPUT_CLS} placeholder="Contoh: Penata Muda" value={form.pangkat || ''} onChange={(e) => setForm({ ...form, pangkat: e.target.value })} />
              </DapodikFormField>
              <DapodikFormField label="Golongan">
                <input className={DAPODIK_INPUT_CLS} placeholder="Contoh: III/a" value={form.golongan || ''} onChange={(e) => setForm({ ...form, golongan: e.target.value })} />
              </DapodikFormField>
              <DapodikFormField label="Tanggal Mulai Bertugas (TMT Tugas)">
                <input type="date" className={DAPODIK_INPUT_CLS} value={form.tmt_tugas || ''} onChange={(e) => setForm({ ...form, tmt_tugas: e.target.value })} />
              </DapodikFormField>
              <DapodikFormField label="TMT Pengangkatan / PNS">
                <input type="date" className={DAPODIK_INPUT_CLS} value={form.tmt_pns} onChange={(e) => setForm({ ...form, tmt_pns: e.target.value })} />
              </DapodikFormField>
              <DapodikFormField label="Unit Kerja">
                <input className={DAPODIK_INPUT_CLS} value={form.unit_kerja || ''} onChange={(e) => setForm({ ...form, unit_kerja: e.target.value })} />
              </DapodikFormField>
              <DapodikFormField label="Mata Pelajaran Utama">
                <input className={DAPODIK_INPUT_CLS} value={form.mapel} onChange={(e) => setForm({ ...form, mapel: e.target.value })} />
              </DapodikFormField>
              <DapodikFormField label="Status Keaktifan">
                <select
                  className={DAPODIK_INPUT_CLS}
                  value={form.aktif ? 'true' : 'false'}
                  onChange={(e) => setForm({ ...form, aktif: e.target.value === 'true' })}
                >
                  <option value="true">Aktif</option>
                  <option value="false">Non-Aktif / Keluar</option>
                </select>
              </DapodikFormField>
              {!form.aktif && (
                <>
                  <DapodikFormField label="Alasan Keluar">
                    <select className={DAPODIK_INPUT_CLS} value={form.alasan_keluar || 'Mutasi'} onChange={(e) => setForm({ ...form, alasan_keluar: e.target.value })}>
                      <option>Pensiun</option>
                      <option>Mutasi</option>
                      <option>Dikeluarkan</option>
                      <option>Mengundurkan Diri</option>
                      <option>Wafat</option>
                    </select>
                  </DapodikFormField>
                  <DapodikFormField label="Tanggal Keluar">
                    <input type="date" className={DAPODIK_INPUT_CLS} value={form.tgl_keluar || ''} onChange={(e) => setForm({ ...form, tgl_keluar: e.target.value })} />
                  </DapodikFormField>
                </>
              )}
            </div>
          )}

          {activeTab === 'pendidikan' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <DapodikFormField label="Jenjang Terakhir">
                <select
                  className={DAPODIK_INPUT_CLS}
                  value={form.pendidikan?.jenjang_terakhir || 'S1'}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      pendidikan: { ...form.pendidikan!, jenjang_terakhir: e.target.value },
                    })
                  }
                >
                  <option>SMA/SMK</option>
                  <option>D2</option>
                  <option>D3</option>
                  <option>D4</option>
                  <option>S1</option>
                  <option>S2</option>
                  <option>S3</option>
                </select>
              </DapodikFormField>
              <DapodikFormField label="Program Studi">
                <input
                  className={DAPODIK_INPUT_CLS}
                  placeholder="Contoh: PGSD"
                  value={form.pendidikan?.program_studi || ''}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      pendidikan: { ...form.pendidikan!, program_studi: e.target.value },
                    })
                  }
                />
              </DapodikFormField>
              <DapodikFormField label="Perguruan Tinggi / Sekolah">
                <input
                  className={DAPODIK_INPUT_CLS}
                  value={form.pendidikan?.perguruan_tinggi || ''}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      pendidikan: { ...form.pendidikan!, perguruan_tinggi: e.target.value },
                    })
                  }
                />
              </DapodikFormField>
              <DapodikFormField label="Tahun Lulus">
                <input
                  className={DAPODIK_INPUT_CLS}
                  placeholder="Contoh: 2016"
                  value={form.pendidikan?.tahun_lulus || ''}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      pendidikan: { ...form.pendidikan!, tahun_lulus: e.target.value },
                    })
                  }
                />
              </DapodikFormField>
              <DapodikFormField label="Nomor Ijazah (opsional)">
                <input
                  className={DAPODIK_INPUT_CLS}
                  value={form.pendidikan?.no_ijazah || ''}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      pendidikan: { ...form.pendidikan!, no_ijazah: e.target.value },
                    })
                  }
                />
              </DapodikFormField>
            </div>
          )}

          {activeTab === 'kompetensi' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <DapodikFormField label="Status Sertifikasi">
                <select className={DAPODIK_INPUT_CLS} value={form.sertifikasi} onChange={(e) => setForm({ ...form, sertifikasi: e.target.value })}>
                  <option>Sudah</option>
                  <option>Belum</option>
                  <option>-</option>
                </select>
              </DapodikFormField>
              <DapodikFormField label="Bidang Sertifikasi">
                <input
                  className={DAPODIK_INPUT_CLS}
                  placeholder="Contoh: Guru Kelas SD"
                  value={form.kompetensi?.bidang_sertifikasi || ''}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      kompetensi: { ...form.kompetensi!, bidang_sertifikasi: e.target.value },
                    })
                  }
                />
              </DapodikFormField>
              <DapodikFormField label="Tahun Sertifikasi">
                <input
                  className={DAPODIK_INPUT_CLS}
                  value={form.kompetensi?.tahun_sertifikasi || ''}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      kompetensi: { ...form.kompetensi!, tahun_sertifikasi: e.target.value },
                    })
                  }
                />
              </DapodikFormField>
              <DapodikFormField label="No. Sertifikat Pendidik">
                <input
                  className={DAPODIK_INPUT_CLS}
                  value={form.kompetensi?.no_sertifikat || ''}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      kompetensi: { ...form.kompetensi!, no_sertifikat: e.target.value },
                    })
                  }
                />
              </DapodikFormField>
              <DapodikFormField label="Riwayat Pelatihan / Pengembangan Kompetensi">
                <textarea
                  rows={3}
                  className={DAPODIK_TEXTAREA_CLS}
                  value={form.kompetensi?.riwayat_pelatihan || ''}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      kompetensi: { ...form.kompetensi!, riwayat_pelatihan: e.target.value },
                    })
                  }
                />
              </DapodikFormField>
              <DapodikFormField label="Lisensi / Kompetensi Tambahan">
                <textarea
                  rows={3}
                  className={DAPODIK_TEXTAREA_CLS}
                  value={form.kompetensi?.lisensi_tambahan || ''}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      kompetensi: { ...form.kompetensi!, lisensi_tambahan: e.target.value },
                    })
                  }
                />
              </DapodikFormField>
            </div>
          )}

          {activeTab === 'penugasan' && (
            <div className="space-y-4">
              <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-900">
                Identitas GTK terpisah dari riwayat penugasan. Tambahkan banyak penugasan tanpa membuat profil GTK ganda.
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <select
                  className={DAPODIK_INPUT_CLS}
                  value={draftPenugasan.peran}
                  onChange={(e) => setDraftPenugasan({ ...draftPenugasan, peran: e.target.value })}
                >
                  <option>Guru Kelas</option>
                  <option>Guru Mata Pelajaran</option>
                  <option>Wali Kelas</option>
                  <option>Kepala Sekolah</option>
                  <option>Operator Sekolah</option>
                  <option>Pembina Ekstrakurikuler</option>
                  <option>Tugas Tambahan</option>
                </select>
                <input
                  className={DAPODIK_INPUT_CLS}
                  placeholder="Rombel / Unit / Mapel"
                  value={draftPenugasan.unit_atau_rombel}
                  onChange={(e) => setDraftPenugasan({ ...draftPenugasan, unit_atau_rombel: e.target.value })}
                />
                <input
                  className={DAPODIK_INPUT_CLS}
                  placeholder="No. SK Penugasan"
                  value={draftPenugasan.no_sk || ''}
                  onChange={(e) => setDraftPenugasan({ ...draftPenugasan, no_sk: e.target.value })}
                />
                <input
                  type="date"
                  className={DAPODIK_INPUT_CLS}
                  value={draftPenugasan.tgl_mulai}
                  onChange={(e) => setDraftPenugasan({ ...draftPenugasan, tgl_mulai: e.target.value })}
                />
                <select
                  className={DAPODIK_SELECT_CLS}
                  value={draftPenugasan.status}
                  onChange={(e) =>
                    setDraftPenugasan({
                      ...draftPenugasan,
                      status: e.target.value as 'Aktif' | 'Selesai',
                    })
                  }
                >
                  <option value="Aktif">Aktif</option>
                  <option value="Selesai">Selesai</option>
                </select>
                <button
                  type="button"
                  onClick={handleAddPenugasan}
                  className={DAPODIK_BTN_PRIMARY}
                >
                  <Plus className="w-3.5 h-3.5" /> Tambah Riwayat
                </button>
              </div>
              <div className="border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3">Peran</th>
                      <th className="py-2 px-3">Unit / Rombel</th>
                      <th className="py-2 px-3">No. SK</th>
                      <th className="py-2 px-3">Mulai</th>
                      <th className="py-2 px-3">Status</th>
                      <th className="py-2 px-3 text-center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(form.penugasanHistory || []).length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-5 text-center text-slate-400">
                          Belum ada riwayat penugasan.
                        </td>
                      </tr>
                    ) : (
                      (form.penugasanHistory || []).map((p) => (
                        <tr key={p.id}>
                          <td className="py-2 px-3 font-semibold text-slate-900">{p.peran}</td>
                          <td className="py-2 px-3">{p.unit_atau_rombel}</td>
                          <td className="py-2 px-3 font-mono text-[11px]">{p.no_sk || '-'}</td>
                          <td className="py-2 px-3">{p.tgl_mulai}</td>
                          <td className="py-2 px-3">
                            <DapodikStatusBadge tone={p.status === 'Aktif' ? 'emerald' : 'neutral'}>
                              {p.status}
                            </DapodikStatusBadge>
                          </td>
                          <td className="py-2 px-3 text-center">
                            <button
                              type="button"
                              onClick={() => removePenugasan(p.id)}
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
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setModalOpen(false)} className={DAPODIK_BTN_SECONDARY}>
              Batal
            </button>
            <button type="submit" className={DAPODIK_BTN_PRIMARY}>
              Simpan Data GTK
            </button>
          </div>
        </form>
      </DapodikModal>
    </div>
  );
};
