import React, { useEffect, useState } from 'react';
import {
  Building2,
  Droplets,
  History,
  Layers,
  Plus,
  Save,
  ShieldAlert,
  Trash2,
  Users,
  Wifi,
  Zap,
} from 'lucide-react';
import type { SchoolProfile } from '../../../types/rapor';
import type { DapodikAuditLogItem, DapodikSekolahData } from '../../../types/dapodik';
import { DapodikFormField, DAPODIK_INPUT_CLS } from '../../../shared/components/FormField';
import { DapodikModal } from '../../../shared/components/Modal';
import {
  DAPODIK_BTN_PRIMARY,
  DAPODIK_BTN_SECONDARY,
  DAPODIK_CARD_CLS,
  DapodikPageHeader,
  DapodikStatusBadge,
} from '../../../shared/components/PageHeader';

const TABS = [
  { id: 'rinci', label: 'Data Rinci Sekolah', icon: Building2 },
  { id: 'periodik', label: 'Data Periodik', icon: Layers },
  { id: 'listrik', label: 'Listrik', icon: Zap },
  { id: 'internet', label: 'Internet', icon: Wifi },
  { id: 'sanitasi', label: 'Sanitasi', icon: Droplets },
  { id: 'dinamis', label: 'Data Dinamis', icon: Users },
  { id: 'riwayat', label: 'Riwayat Perubahan', icon: History },
] as const;

type DinamisSection =
  | 'kepanitiaan'
  | 'blockgrant'
  | 'ekskul'
  | 'layananKhusus'
  | 'inklusi'
  | 'unitUsaha';

interface DapodikSekolahPageProps {
  sekolah: DapodikSekolahData;
  schoolProfile: SchoolProfile;
  auditLogs?: DapodikAuditLogItem[];
  onUpdateSekolah: (next: DapodikSekolahData) => void;
  onSyncSchoolProfile?: (patch: Partial<SchoolProfile>) => Promise<void>;
}

export const DapodikSekolahPage: React.FC<DapodikSekolahPageProps> = ({
  sekolah,
  schoolProfile,
  auditLogs = [],
  onUpdateSekolah,
  onSyncSchoolProfile,
}) => {
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('rinci');
  const [profileForm, setProfileForm] = useState({
    schoolName: schoolProfile.schoolName,
    npsn: schoolProfile.npsn,
    address: schoolProfile.address,
    headmasterName: schoolProfile.headmasterName,
    headmasterNip: schoolProfile.headmasterNip,
  });
  const [form, setForm] = useState<DapodikSekolahData>(sekolah);
  const [isSaving, setIsSaving] = useState(false);

  const [dinamisModal, setDinamisModal] = useState<DinamisSection | null>(null);
  const [dinamisDraft, setDinamisDraft] = useState<Record<string, string>>({});

  useEffect(() => {
    setForm(sekolah);
  }, [sekolah]);

  useEffect(() => {
    setProfileForm({
      schoolName: schoolProfile.schoolName,
      npsn: schoolProfile.npsn,
      address: schoolProfile.address,
      headmasterName: schoolProfile.headmasterName,
      headmasterNip: schoolProfile.headmasterNip,
    });
  }, [schoolProfile]);

  const handleSaveRinci = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      onUpdateSekolah(form);
      if (onSyncSchoolProfile) {
        await onSyncSchoolProfile({
          schoolName: profileForm.schoolName.trim() || schoolProfile.schoolName,
          npsn: profileForm.npsn.trim(),
          address: profileForm.address.trim(),
          headmasterName: profileForm.headmasterName.trim(),
          headmasterNip: profileForm.headmasterNip.trim(),
        });
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveSection = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSekolah(form);
  };

  const openAddDinamis = (section: DinamisSection) => {
    setDinamisDraft({});
    setDinamisModal(section);
  };

  const handleSaveDinamis = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dinamisModal) return;
    const id = `${dinamisModal}-${Date.now()}`;
    if (dinamisModal === 'kepanitiaan') {
      onUpdateSekolah({
        ...form,
        kepanitiaan: [
          ...form.kepanitiaan,
          {
            id,
            nama: dinamisDraft.nama || 'Kepanitiaan Baru',
            unsur: dinamisDraft.unsur || 'GTK',
            sk: dinamisDraft.sk || '-',
            ketua: dinamisDraft.ketua || '-',
            anggota: Number(dinamisDraft.anggota) || 1,
            status: 'Aktif',
          },
        ],
      });
    } else if (dinamisModal === 'blockgrant') {
      onUpdateSekolah({
        ...form,
        blockgrant: [
          ...form.blockgrant,
          {
            id,
            nama: dinamisDraft.nama || 'Bantuan Baru',
            tahun: dinamisDraft.tahun || '2026',
            sumber: dinamisDraft.sumber || 'APBN',
            nominal: Number(dinamisDraft.nominal) || 0,
            status: dinamisDraft.status || 'Proses',
          },
        ],
      });
    } else if (dinamisModal === 'ekskul') {
      onUpdateSekolah({
        ...form,
        ekskul: [
          ...form.ekskul,
          {
            id,
            nama: dinamisDraft.nama || 'Ekskul Baru',
            pembina: dinamisDraft.pembina || '-',
            jadwal: dinamisDraft.jadwal || '-',
            peserta: Number(dinamisDraft.peserta) || 0,
          },
        ],
      });
    } else if (dinamisModal === 'layananKhusus') {
      onUpdateSekolah({
        ...form,
        layananKhusus: [
          ...form.layananKhusus,
          {
            id,
            nama: dinamisDraft.nama || 'Program Baru',
            jenis: dinamisDraft.jenis || 'Pengembangan Karakter',
            keterangan: dinamisDraft.keterangan || '-',
          },
        ],
      });
    } else if (dinamisModal === 'inklusi') {
      onUpdateSekolah({
        ...form,
        inklusi: [
          ...form.inklusi,
          {
            id,
            program: dinamisDraft.program || 'Pendampingan Baru',
            jumlah_pd: Number(dinamisDraft.jumlah_pd) || 1,
            pembimbing: dinamisDraft.pembimbing || '-',
          },
        ],
      });
    } else if (dinamisModal === 'unitUsaha') {
      onUpdateSekolah({
        ...form,
        unitUsaha: [
          ...form.unitUsaha,
          {
            id,
            nama: dinamisDraft.nama || 'Unit Usaha Baru',
            bidang: dinamisDraft.bidang || 'Perdagangan & Jasa',
            omset_bulanan: dinamisDraft.omset_bulanan || '-',
            mitra: dinamisDraft.mitra || '-',
          },
        ],
      });
    }
    setDinamisModal(null);
  };

  const removeDinamis = (section: DinamisSection, id: string) => {
    onUpdateSekolah({
      ...form,
      [section]: (form[section] as Array<{ id: string }>).filter((it) => it.id !== id),
    });
  };

  return (
    <div className="space-y-4">
      <DapodikPageHeader
        title={schoolProfile.schoolName}
        description="Kelola identitas, operasional, utilitas, sanitasi, data dinamis, dan riwayat perubahan sekolah."
        icon={Building2}
        meta={
          <span className="text-xs text-slate-500">
            NPSN <span className="font-mono text-slate-700">{schoolProfile.npsn || '-'}</span> ·{' '}
            {form.bentuk_pendidikan} {form.status_sekolah} · Akreditasi {form.akreditasi}
          </span>
        }
        actions={<DapodikStatusBadge tone="sky">{form.kurikulum}</DapodikStatusBadge>}
      />

      <div className={`${DAPODIK_CARD_CLS} overflow-hidden`}>
        <div className="flex overflow-x-auto border-b border-slate-200 bg-slate-50/80 px-2 pt-2 gap-1">
          {TABS.map((t) => {
            const IconComp = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-t-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-white text-sky-900 border border-b-0 border-slate-200'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60 border border-transparent'
                }`}
              >
                <IconComp className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="p-5 sm:p-6">
          {tab === 'rinci' && (
            <form onSubmit={handleSaveRinci} className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <DapodikFormField label="Nama Satuan Pendidikan" required>
                  <input
                    required
                    className={DAPODIK_INPUT_CLS}
                    value={profileForm.schoolName}
                    onChange={(e) => setProfileForm({ ...profileForm, schoolName: e.target.value })}
                  />
                </DapodikFormField>
                <DapodikFormField label="NPSN" required hint="Wajib 8 digit angka">
                  <input
                    className={DAPODIK_INPUT_CLS}
                    value={profileForm.npsn}
                    onChange={(e) => setProfileForm({ ...profileForm, npsn: e.target.value })}
                  />
                </DapodikFormField>
                <DapodikFormField label="Bentuk Pendidikan">
                  <select
                    className={DAPODIK_INPUT_CLS}
                    value={form.bentuk_pendidikan}
                    onChange={(e) => setForm({ ...form, bentuk_pendidikan: e.target.value })}
                  >
                    <option>SD</option>
                    <option>SMP</option>
                    <option>SMA</option>
                    <option>SMK</option>
                    <option>PKBM</option>
                    <option>SKB</option>
                    <option>PAUD</option>
                  </select>
                </DapodikFormField>
                <DapodikFormField label="Status Sekolah">
                  <select
                    className={DAPODIK_INPUT_CLS}
                    value={form.status_sekolah}
                    onChange={(e) => setForm({ ...form, status_sekolah: e.target.value })}
                  >
                    <option>Negeri</option>
                    <option>Swasta</option>
                  </select>
                </DapodikFormField>
                <DapodikFormField label="Akreditasi">
                  <select
                    className={DAPODIK_INPUT_CLS}
                    value={form.akreditasi}
                    onChange={(e) => setForm({ ...form, akreditasi: e.target.value })}
                  >
                    <option>A</option>
                    <option>B</option>
                    <option>C</option>
                    <option>Belum Terakreditasi</option>
                  </select>
                </DapodikFormField>
                <DapodikFormField label="Implementasi Kurikulum">
                  <select
                    className={DAPODIK_INPUT_CLS}
                    value={form.kurikulum}
                    onChange={(e) => setForm({ ...form, kurikulum: e.target.value })}
                  >
                    <option>Kurikulum Merdeka</option>
                    <option>Kurikulum 2013</option>
                  </select>
                </DapodikFormField>
                <DapodikFormField label="Alamat Jalan">
                  <input
                    className={DAPODIK_INPUT_CLS}
                    value={profileForm.address}
                    onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
                  />
                </DapodikFormField>
                <DapodikFormField label="Desa / Kelurahan">
                  <input
                    className={DAPODIK_INPUT_CLS}
                    value={form.desa_kelurahan}
                    onChange={(e) => setForm({ ...form, desa_kelurahan: e.target.value })}
                  />
                </DapodikFormField>
                <DapodikFormField label="Kecamatan">
                  <input
                    className={DAPODIK_INPUT_CLS}
                    value={form.kecamatan}
                    onChange={(e) => setForm({ ...form, kecamatan: e.target.value })}
                  />
                </DapodikFormField>
                <DapodikFormField label="Kabupaten / Kota">
                  <input
                    className={DAPODIK_INPUT_CLS}
                    value={form.kabupaten_kota}
                    onChange={(e) => setForm({ ...form, kabupaten_kota: e.target.value })}
                  />
                </DapodikFormField>
                <DapodikFormField label="Provinsi">
                  <input
                    className={DAPODIK_INPUT_CLS}
                    value={form.provinsi}
                    onChange={(e) => setForm({ ...form, provinsi: e.target.value })}
                  />
                </DapodikFormField>
                <DapodikFormField label="Kode Pos">
                  <input
                    className={DAPODIK_INPUT_CLS}
                    value={form.kode_pos}
                    onChange={(e) => setForm({ ...form, kode_pos: e.target.value })}
                  />
                </DapodikFormField>
                <DapodikFormField label="Lintang">
                  <input
                    className={DAPODIK_INPUT_CLS}
                    value={form.lintang}
                    onChange={(e) => setForm({ ...form, lintang: e.target.value })}
                  />
                </DapodikFormField>
                <DapodikFormField label="Bujur">
                  <input
                    className={DAPODIK_INPUT_CLS}
                    value={form.bujur}
                    onChange={(e) => setForm({ ...form, bujur: e.target.value })}
                  />
                </DapodikFormField>
                <DapodikFormField label="Nomor Telepon">
                  <input
                    className={DAPODIK_INPUT_CLS}
                    value={form.telepon}
                    onChange={(e) => setForm({ ...form, telepon: e.target.value })}
                  />
                </DapodikFormField>
                <DapodikFormField label="Email Resmi">
                  <input
                    type="email"
                    className={DAPODIK_INPUT_CLS}
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  />
                </DapodikFormField>
                <DapodikFormField label="Website">
                  <input
                    className={DAPODIK_INPUT_CLS}
                    value={form.website}
                    onChange={(e) => setForm({ ...form, website: e.target.value })}
                  />
                </DapodikFormField>
                <DapodikFormField label="SK Pendirian">
                  <input
                    className={DAPODIK_INPUT_CLS}
                    value={form.sk_pendirian}
                    onChange={(e) => setForm({ ...form, sk_pendirian: e.target.value })}
                  />
                </DapodikFormField>
                <DapodikFormField label="Tanggal SK Pendirian">
                  <input
                    type="date"
                    className={DAPODIK_INPUT_CLS}
                    value={form.tgl_sk_pendirian || ''}
                    onChange={(e) => setForm({ ...form, tgl_sk_pendirian: e.target.value })}
                  />
                </DapodikFormField>
                <DapodikFormField label="Nomor Izin Operasional">
                  <input
                    className={DAPODIK_INPUT_CLS}
                    value={form.sk_izin_operasional || ''}
                    onChange={(e) => setForm({ ...form, sk_izin_operasional: e.target.value })}
                  />
                </DapodikFormField>
                <DapodikFormField label="Tanggal Izin Operasional">
                  <input
                    type="date"
                    className={DAPODIK_INPUT_CLS}
                    value={form.tgl_sk_izin_operasional || ''}
                    onChange={(e) => setForm({ ...form, tgl_sk_izin_operasional: e.target.value })}
                  />
                </DapodikFormField>
                <DapodikFormField label="RT / RW">
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      placeholder="RT"
                      className={DAPODIK_INPUT_CLS}
                      value={form.rt || ''}
                      onChange={(e) => setForm({ ...form, rt: e.target.value })}
                    />
                    <input
                      placeholder="RW"
                      className={DAPODIK_INPUT_CLS}
                      value={form.rw || ''}
                      onChange={(e) => setForm({ ...form, rw: e.target.value })}
                    />
                  </div>
                </DapodikFormField>
                <DapodikFormField label="Fax (opsional)">
                  <input
                    className={DAPODIK_INPUT_CLS}
                    value={form.fax || ''}
                    onChange={(e) => setForm({ ...form, fax: e.target.value })}
                  />
                </DapodikFormField>
                <DapodikFormField label="Tahun Berdiri">
                  <input
                    className={DAPODIK_INPUT_CLS}
                    placeholder="Contoh: 1984"
                    value={form.tahun_berdiri || ''}
                    onChange={(e) => setForm({ ...form, tahun_berdiri: e.target.value })}
                  />
                </DapodikFormField>
                <DapodikFormField label="Status Operasional">
                  <select
                    className={DAPODIK_INPUT_CLS}
                    value={form.status_operasional || 'Aktif'}
                    onChange={(e) => setForm({ ...form, status_operasional: e.target.value })}
                  >
                    <option>Aktif</option>
                    <option>Dalam Pembinaan</option>
                    <option>Tidak Aktif</option>
                  </select>
                </DapodikFormField>
                <DapodikFormField label="Status Kepemilikan">
                  <select
                    className={DAPODIK_INPUT_CLS}
                    value={form.status_kepemilikan || 'Pemerintah Daerah'}
                    onChange={(e) => setForm({ ...form, status_kepemilikan: e.target.value })}
                  >
                    <option>Pemerintah Pusat</option>
                    <option>Pemerintah Daerah</option>
                    <option>Yayasan</option>
                    <option>Lainnya</option>
                  </select>
                </DapodikFormField>
                <DapodikFormField label="Sistem Penyelenggaraan">
                  <input
                    className={DAPODIK_INPUT_CLS}
                    placeholder="Reguler / Inklusi"
                    value={form.sistem_penyelenggaraan || ''}
                    onChange={(e) => setForm({ ...form, sistem_penyelenggaraan: e.target.value })}
                  />
                </DapodikFormField>
                <DapodikFormField label="Program Sekolah">
                  <input
                    className={DAPODIK_INPUT_CLS}
                    placeholder="Contoh: Sekolah Penggerak / Adiwiyata"
                    value={form.program_sekolah || ''}
                    onChange={(e) => setForm({ ...form, program_sekolah: e.target.value })}
                  />
                </DapodikFormField>
                <DapodikFormField label="Pendidikan Inklusif">
                  <select
                    className={DAPODIK_INPUT_CLS}
                    value={form.pendidikan_inklusif || 'Tidak'}
                    onChange={(e) => setForm({ ...form, pendidikan_inklusif: e.target.value })}
                  >
                    <option>Ya</option>
                    <option>Tidak</option>
                  </select>
                </DapodikFormField>
                <DapodikFormField label="Komite Sekolah">
                  <input
                    className={DAPODIK_INPUT_CLS}
                    value={form.komite_sekolah || ''}
                    onChange={(e) => setForm({ ...form, komite_sekolah: e.target.value })}
                  />
                </DapodikFormField>
                <DapodikFormField label="Kepala Sekolah">
                  <input
                    className={DAPODIK_INPUT_CLS}
                    value={profileForm.headmasterName}
                    onChange={(e) =>
                      setProfileForm({ ...profileForm, headmasterName: e.target.value })
                    }
                  />
                </DapodikFormField>
                <DapodikFormField label="NIP Kepala Sekolah">
                  <input
                    className={DAPODIK_INPUT_CLS}
                    value={profileForm.headmasterNip}
                    onChange={(e) =>
                      setProfileForm({ ...profileForm, headmasterNip: e.target.value })
                    }
                  />
                </DapodikFormField>
                <DapodikFormField label="Operator Sekolah">
                  <input
                    className={DAPODIK_INPUT_CLS}
                    value={form.operator}
                    onChange={(e) => setForm({ ...form, operator: e.target.value })}
                  />
                </DapodikFormField>
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-slate-200 gap-3 flex-wrap">
                <p className="text-[11px] text-slate-500">
                  Nama sekolah, NPSN, alamat, dan kepala sekolah otomatis disinkronkan ke profil e-Rapor.
                </p>
                <button
                  type="submit"
                  disabled={isSaving}
                  className={DAPODIK_BTN_PRIMARY}
                >
                  <Save className="w-4 h-4" />
                  {isSaving ? 'Menyimpan...' : 'Simpan Data Rinci Sekolah'}
                </button>
              </div>
            </form>
          )}

          {tab === 'periodik' && (
            <form onSubmit={handleSaveSection} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <DapodikFormField label="Waktu Penyelenggaraan">
                  <select
                    className={DAPODIK_INPUT_CLS}
                    value={form.periodik.waktu_penyelenggaraan}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        periodik: { ...form.periodik, waktu_penyelenggaraan: e.target.value },
                      })
                    }
                  >
                    <option>Sehari Penuh (5 Hari)</option>
                    <option>Sehari Penuh (6 Hari)</option>
                    <option>Pagi</option>
                    <option>Siang</option>
                  </select>
                </DapodikFormField>
                <DapodikFormField label="Menerima BOS">
                  <select
                    className={DAPODIK_INPUT_CLS}
                    value={form.periodik.menerima_bos}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        periodik: { ...form.periodik, menerima_bos: e.target.value },
                      })
                    }
                  >
                    <option>Ya</option>
                    <option>Tidak</option>
                  </select>
                </DapodikFormField>
                <DapodikFormField label="Sertifikasi ISO">
                  <input
                    className={DAPODIK_INPUT_CLS}
                    value={form.periodik.sertifikasi_iso}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        periodik: { ...form.periodik, sertifikasi_iso: e.target.value },
                      })
                    }
                  />
                </DapodikFormField>
                <DapodikFormField label="Luas Tanah Milik (m²)">
                  <input
                    type="number"
                    className={DAPODIK_INPUT_CLS}
                    value={form.periodik.luas_tanah_milik}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        periodik: { ...form.periodik, luas_tanah_milik: Number(e.target.value) },
                      })
                    }
                  />
                </DapodikFormField>
                <DapodikFormField label="Luas Tanah Bukan Milik (m²)">
                  <input
                    type="number"
                    className={DAPODIK_INPUT_CLS}
                    value={form.periodik.luas_tanah_bukan_milik}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        periodik: {
                          ...form.periodik,
                          luas_tanah_bukan_milik: Number(e.target.value),
                        },
                      })
                    }
                  />
                </DapodikFormField>
              </div>
              <div className="flex justify-end pt-3 border-t border-slate-200">
                <button type="submit" className={DAPODIK_BTN_PRIMARY}>
                  <Save className="w-4 h-4" />
                  Simpan Data Periodik
                </button>
              </div>
            </form>
          )}

          {tab === 'listrik' && (
            <form onSubmit={handleSaveSection} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <DapodikFormField label="Sumber Listrik">
                  <select
                    className={DAPODIK_INPUT_CLS}
                    value={form.periodik.sumber_listrik}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        periodik: { ...form.periodik, sumber_listrik: e.target.value },
                      })
                    }
                  >
                    <option>PLN</option>
                    <option>PLN & Genset</option>
                    <option>Tenaga Surya</option>
                    <option>Tidak Ada</option>
                  </select>
                </DapodikFormField>
                <DapodikFormField label="Daya Listrik (Watt)">
                  <input
                    type="number"
                    className={DAPODIK_INPUT_CLS}
                    value={form.periodik.daya_listrik}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        periodik: { ...form.periodik, daya_listrik: Number(e.target.value) },
                      })
                    }
                  />
                </DapodikFormField>
                <DapodikFormField label="Status Ketersediaan">
                  <input
                    className={DAPODIK_INPUT_CLS}
                    value={form.periodik.status_listrik}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        periodik: { ...form.periodik, status_listrik: e.target.value },
                      })
                    }
                  />
                </DapodikFormField>
              </div>
              <div className="flex justify-end pt-3 border-t border-slate-200">
                <button type="submit" className={DAPODIK_BTN_PRIMARY}>
                  <Save className="w-4 h-4" />
                  Simpan Data Listrik
                </button>
              </div>
            </form>
          )}

          {tab === 'internet' && (
            <form onSubmit={handleSaveSection} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <DapodikFormField label="Akses Internet Utama">
                  <input
                    className={DAPODIK_INPUT_CLS}
                    value={form.periodik.akses_internet}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        periodik: { ...form.periodik, akses_internet: e.target.value },
                      })
                    }
                  />
                </DapodikFormField>
                <DapodikFormField label="Akses Internet Alternatif">
                  <input
                    className={DAPODIK_INPUT_CLS}
                    value={form.periodik.internet_alternatif}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        periodik: { ...form.periodik, internet_alternatif: e.target.value },
                      })
                    }
                  />
                </DapodikFormField>
                <DapodikFormField label="Provider Internet">
                  <input
                    className={DAPODIK_INPUT_CLS}
                    placeholder="Contoh: Telkom IndiHome / Biznet"
                    value={form.periodik.provider_internet || ''}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        periodik: { ...form.periodik, provider_internet: e.target.value },
                      })
                    }
                  />
                </DapodikFormField>
                <DapodikFormField label="Bandwidth (Mbps)">
                  <input
                    type="number"
                    className={DAPODIK_INPUT_CLS}
                    value={form.periodik.bandwidth_mbps || 0}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        periodik: { ...form.periodik, bandwidth_mbps: Number(e.target.value) },
                      })
                    }
                  />
                </DapodikFormField>
              </div>
              <div className="flex justify-end pt-3 border-t border-slate-200">
                <button type="submit" className={DAPODIK_BTN_PRIMARY}>
                  <Save className="w-4 h-4" />
                  Simpan Data Internet
                </button>
              </div>
            </form>
          )}

          {tab === 'sanitasi' && (
            <form onSubmit={handleSaveSection} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <DapodikFormField label="Sumber Air">
                  <select
                    className={DAPODIK_INPUT_CLS}
                    value={form.sanitasi.sumber_air}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        sanitasi: { ...form.sanitasi, sumber_air: e.target.value },
                      })
                    }
                  >
                    <option>PDAM / Ledeng</option>
                    <option>Sumur Bor / Pompa</option>
                    <option>Sumur Gali</option>
                    <option>Air Hujan</option>
                  </select>
                </DapodikFormField>
                <DapodikFormField label="Kecukupan Air">
                  <select
                    className={DAPODIK_INPUT_CLS}
                    value={form.sanitasi.kecukupan_air}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        sanitasi: { ...form.sanitasi, kecukupan_air: e.target.value },
                      })
                    }
                  >
                    <option>Baik</option>
                    <option>Cukup</option>
                    <option>Kurang</option>
                  </select>
                </DapodikFormField>
                <DapodikFormField label="Sabun & Air Mengalir">
                  <select
                    className={DAPODIK_INPUT_CLS}
                    value={form.sanitasi.sabun_air_mengalir}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        sanitasi: { ...form.sanitasi, sabun_air_mengalir: e.target.value },
                      })
                    }
                  >
                    <option>Ya</option>
                    <option>Tidak</option>
                  </select>
                </DapodikFormField>
                <DapodikFormField label="Jamban Laki-laki (Baik)">
                  <input
                    type="number"
                    className={DAPODIK_INPUT_CLS}
                    value={form.sanitasi.jamban_laki_baik}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        sanitasi: { ...form.sanitasi, jamban_laki_baik: Number(e.target.value) },
                      })
                    }
                  />
                </DapodikFormField>
                <DapodikFormField label="Jamban Perempuan (Baik)">
                  <input
                    type="number"
                    className={DAPODIK_INPUT_CLS}
                    value={form.sanitasi.jamban_perempuan_baik}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        sanitasi: {
                          ...form.sanitasi,
                          jamban_perempuan_baik: Number(e.target.value),
                        },
                      })
                    }
                  />
                </DapodikFormField>
                <DapodikFormField label="Tempat Cuci Tangan">
                  <input
                    type="number"
                    className={DAPODIK_INPUT_CLS}
                    value={form.sanitasi.tempat_cuci_tangan}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        sanitasi: {
                          ...form.sanitasi,
                          tempat_cuci_tangan: Number(e.target.value),
                        },
                      })
                    }
                  />
                </DapodikFormField>
                <DapodikFormField label="Jamban Laki-laki (Rusak)">
                  <input
                    type="number"
                    className={DAPODIK_INPUT_CLS}
                    value={form.sanitasi.jamban_laki_rusak}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        sanitasi: { ...form.sanitasi, jamban_laki_rusak: Number(e.target.value) },
                      })
                    }
                  />
                </DapodikFormField>
                <DapodikFormField label="Jamban Perempuan (Rusak)">
                  <input
                    type="number"
                    className={DAPODIK_INPUT_CLS}
                    value={form.sanitasi.jamban_perempuan_rusak}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        sanitasi: {
                          ...form.sanitasi,
                          jamban_perempuan_rusak: Number(e.target.value),
                        },
                      })
                    }
                  />
                </DapodikFormField>
                <DapodikFormField label="Jamban Bersama">
                  <input
                    type="number"
                    className={DAPODIK_INPUT_CLS}
                    value={form.sanitasi.jamban_bersama}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        sanitasi: { ...form.sanitasi, jamban_bersama: Number(e.target.value) },
                      })
                    }
                  />
                </DapodikFormField>
                <DapodikFormField label="Pengelolaan Air Limbah">
                  <select
                    className={DAPODIK_INPUT_CLS}
                    value={form.sanitasi.memproses_air_limbah || 'Ya'}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        sanitasi: { ...form.sanitasi, memproses_air_limbah: e.target.value },
                      })
                    }
                  >
                    <option>Ya</option>
                    <option>Tidak</option>
                  </select>
                </DapodikFormField>
              </div>
              <div className="flex justify-end pt-3 border-t border-slate-200">
                <button type="submit" className={DAPODIK_BTN_PRIMARY}>
                  <Save className="w-4 h-4" />
                  Simpan Data Sanitasi
                </button>
              </div>
            </form>
          )}

          {tab === 'dinamis' && (
            <div className="space-y-6">
              <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-900 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-sky-700 shrink-0" />
                Kelola Kepanitiaan Sekolah, Blockgrant, Ekstrakurikuler, Layanan Khusus, Program
                Inklusi, dan Unit Usaha Kerjasama.
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-bold text-slate-900">Kepanitiaan Sekolah</h3>
                  <button
                    type="button"
                    onClick={() => openAddDinamis('kepanitiaan')}
                    className={`${DAPODIK_BTN_PRIMARY} py-1.5 px-3 text-[11px]`}
                  >
                    <Plus className="w-3.5 h-3.5" /> Tambah
                  </button>
                </div>
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-100 text-slate-600 font-bold">
                      <tr>
                        <th className="py-2.5 px-3">Nama Kepanitiaan</th>
                        <th className="py-2.5 px-3">Unsur</th>
                        <th className="py-2.5 px-3">No. SK</th>
                        <th className="py-2.5 px-3">Ketua</th>
                        <th className="py-2.5 px-3 text-center">Status</th>
                        <th className="py-2.5 px-3 text-center">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {form.kepanitiaan.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-6 text-center text-slate-400">
                            Belum ada data kepanitiaan.
                          </td>
                        </tr>
                      ) : (
                        form.kepanitiaan.map((k) => (
                          <tr key={k.id}>
                            <td className="py-2.5 px-3 font-semibold text-slate-900">{k.nama}</td>
                            <td className="py-2.5 px-3">{k.unsur}</td>
                            <td className="py-2.5 px-3 font-mono text-[11px]">{k.sk}</td>
                            <td className="py-2.5 px-3">{k.ketua}</td>
                            <td className="py-2.5 px-3 text-center">
                              <DapodikStatusBadge tone="emerald">{k.status}</DapodikStatusBadge>
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <button
                                type="button"
                                onClick={() => removeDinamis('kepanitiaan', k.id)}
                                className="p-1 rounded text-rose-600 hover:bg-rose-50 cursor-pointer"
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

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-sm font-bold text-slate-900">Blockgrant & Bantuan</h3>
                    <button
                      type="button"
                      onClick={() => openAddDinamis('blockgrant')}
                      className={`${DAPODIK_BTN_PRIMARY} py-1 px-2.5 text-[11px]`}
                    >
                      <Plus className="w-3 h-3" /> Tambah
                    </button>
                  </div>
                  <div className="space-y-2">
                    {form.blockgrant.length === 0 ? (
                      <div className="p-4 rounded-xl border border-dashed border-slate-200 text-center text-xs text-slate-400">
                        Belum ada data blockgrant.
                      </div>
                    ) : (
                      form.blockgrant.map((b) => (
                        <div
                          key={b.id}
                          className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <div className="font-bold text-slate-900">{b.nama}</div>
                            <div className="text-slate-500">
                              {b.sumber} · Tahun {b.tahun}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="text-right">
                              <div className="font-bold text-emerald-700 tabular-nums">
                                Rp {b.nominal.toLocaleString('id-ID')}
                              </div>
                              <DapodikStatusBadge tone="neutral">{b.status}</DapodikStatusBadge>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeDinamis('blockgrant', b.id)}
                              className="p-1 rounded text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-sm font-bold text-slate-900">Ekstrakurikuler</h3>
                    <button
                      type="button"
                      onClick={() => openAddDinamis('ekskul')}
                      className={`${DAPODIK_BTN_PRIMARY} py-1 px-2.5 text-[11px]`}
                    >
                      <Plus className="w-3 h-3" /> Tambah
                    </button>
                  </div>
                  <div className="space-y-2">
                    {form.ekskul.length === 0 ? (
                      <div className="p-4 rounded-xl border border-dashed border-slate-200 text-center text-xs text-slate-400">
                        Belum ada data ekstrakurikuler.
                      </div>
                    ) : (
                      form.ekskul.map((e) => (
                        <div
                          key={e.id}
                          className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <div className="font-bold text-slate-900">{e.nama}</div>
                            <div className="text-slate-500">
                              {e.pembina} · {e.jadwal}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <DapodikStatusBadge tone="sky">
                              <span className="tabular-nums">{e.peserta} siswa</span>
                            </DapodikStatusBadge>
                            <button
                              type="button"
                              onClick={() => removeDinamis('ekskul', e.id)}
                              className="p-1 rounded text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {(
                  [
                    { key: 'layananKhusus', label: 'Layanan Khusus' },
                    { key: 'inklusi', label: 'Program Inklusi' },
                    { key: 'unitUsaha', label: 'Unit Usaha Kerjasama' },
                  ] as const
                ).map(({ key, label }) => (
                  <div key={key} className="p-4 rounded-xl border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-slate-900">{label}</h4>
                      <button
                        type="button"
                        onClick={() => openAddDinamis(key)}
                        className="p-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                        title={`Tambah ${label}`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {key === 'layananKhusus' &&
                      (form.layananKhusus.length === 0 ? (
                        <p className="text-[11px] text-slate-400">Belum ada data.</p>
                      ) : (
                        form.layananKhusus.map((l) => (
                          <div key={l.id} className="text-xs flex justify-between gap-2">
                            <div>
                              <div className="font-semibold">{l.nama}</div>
                              <div className="text-slate-500 text-[11px]">
                                {l.jenis} — {l.keterangan}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeDinamis('layananKhusus', l.id)}
                              className="text-rose-500 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))
                      ))}
                    {key === 'inklusi' &&
                      (form.inklusi.length === 0 ? (
                        <p className="text-[11px] text-slate-400">Belum ada data.</p>
                      ) : (
                        form.inklusi.map((i) => (
                          <div key={i.id} className="text-xs flex justify-between gap-2">
                            <div>
                              <div className="font-semibold">{i.program}</div>
                              <div className="text-slate-500 text-[11px]">
                                {i.jumlah_pd} PD · {i.pembimbing}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeDinamis('inklusi', i.id)}
                              className="text-rose-500 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))
                      ))}
                    {key === 'unitUsaha' &&
                      (form.unitUsaha.length === 0 ? (
                        <p className="text-[11px] text-slate-400">Belum ada data.</p>
                      ) : (
                        form.unitUsaha.map((u) => (
                          <div key={u.id} className="text-xs flex justify-between gap-2">
                            <div>
                              <div className="font-semibold">{u.nama}</div>
                              <div className="text-slate-500 text-[11px]">
                                {u.bidang} · {u.omset_bulanan}/bln
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeDinamis('unitUsaha', u.id)}
                              className="text-rose-500 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))
                      ))}
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'riwayat' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Riwayat Perubahan Profil Sekolah</h3>
                  <p className="text-[11px] text-slate-500">
                    Catatan perubahan profil sekolah dan data periodik yang terekam secara berurutan.
                  </p>
                </div>
                <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                  {auditLogs.filter((l) => l.modul.toLowerCase().includes('sekolah')).length} catatan
                </span>
              </div>
              <div className="border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">Waktu</th>
                      <th className="py-2.5 px-3">Aksi</th>
                      <th className="py-2.5 px-3">Ringkasan</th>
                      <th className="py-2.5 px-3">Aktor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {auditLogs.filter((l) => l.modul.toLowerCase().includes('sekolah')).length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-6 text-center text-slate-400">
                          Belum ada riwayat perubahan profil sekolah.
                        </td>
                      </tr>
                    ) : (
                      auditLogs
                        .filter((l) => l.modul.toLowerCase().includes('sekolah'))
                        .map((log) => (
                          <tr key={log.id} className="hover:bg-slate-50">
                            <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                              {log.waktu}
                            </td>
                            <td className="py-2.5 px-3">
                              <DapodikStatusBadge tone="sky">{log.aksi}</DapodikStatusBadge>
                            </td>
                            <td className="py-2.5 px-3 text-slate-800">{log.ringkasan}</td>
                            <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">{log.aktor}</td>
                          </tr>
                        ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      <DapodikModal
        open={Boolean(dinamisModal)}
        onClose={() => setDinamisModal(null)}
        title={`Tambah Data ${dinamisModal || ''}`}
        size="md"
      >
        <form onSubmit={handleSaveDinamis} className="space-y-3">
          {dinamisModal === 'kepanitiaan' && (
            <>
              <DapodikFormField label="Nama Kepanitiaan" required>
                <input required className={DAPODIK_INPUT_CLS} value={dinamisDraft.nama || ''} onChange={(e) => setDinamisDraft({ ...dinamisDraft, nama: e.target.value })} />
              </DapodikFormField>
              <DapodikFormField label="Unsur">
                <input className={DAPODIK_INPUT_CLS} value={dinamisDraft.unsur || ''} onChange={(e) => setDinamisDraft({ ...dinamisDraft, unsur: e.target.value })} />
              </DapodikFormField>
              <DapodikFormField label="No. SK">
                <input className={DAPODIK_INPUT_CLS} value={dinamisDraft.sk || ''} onChange={(e) => setDinamisDraft({ ...dinamisDraft, sk: e.target.value })} />
              </DapodikFormField>
              <DapodikFormField label="Ketua">
                <input className={DAPODIK_INPUT_CLS} value={dinamisDraft.ketua || ''} onChange={(e) => setDinamisDraft({ ...dinamisDraft, ketua: e.target.value })} />
              </DapodikFormField>
            </>
          )}
          {dinamisModal === 'blockgrant' && (
            <>
              <DapodikFormField label="Nama Bantuan" required>
                <input required className={DAPODIK_INPUT_CLS} value={dinamisDraft.nama || ''} onChange={(e) => setDinamisDraft({ ...dinamisDraft, nama: e.target.value })} />
              </DapodikFormField>
              <DapodikFormField label="Sumber Dana">
                <input className={DAPODIK_INPUT_CLS} value={dinamisDraft.sumber || ''} onChange={(e) => setDinamisDraft({ ...dinamisDraft, sumber: e.target.value })} />
              </DapodikFormField>
              <DapodikFormField label="Tahun">
                <input className={DAPODIK_INPUT_CLS} value={dinamisDraft.tahun || '2026'} onChange={(e) => setDinamisDraft({ ...dinamisDraft, tahun: e.target.value })} />
              </DapodikFormField>
              <DapodikFormField label="Nominal (Rp)">
                <input type="number" className={DAPODIK_INPUT_CLS} value={dinamisDraft.nominal || ''} onChange={(e) => setDinamisDraft({ ...dinamisDraft, nominal: e.target.value })} />
              </DapodikFormField>
            </>
          )}
          {dinamisModal === 'ekskul' && (
            <>
              <DapodikFormField label="Nama Ekstrakurikuler" required>
                <input required className={DAPODIK_INPUT_CLS} value={dinamisDraft.nama || ''} onChange={(e) => setDinamisDraft({ ...dinamisDraft, nama: e.target.value })} />
              </DapodikFormField>
              <DapodikFormField label="Pembina">
                <input className={DAPODIK_INPUT_CLS} value={dinamisDraft.pembina || ''} onChange={(e) => setDinamisDraft({ ...dinamisDraft, pembina: e.target.value })} />
              </DapodikFormField>
              <DapodikFormField label="Jadwal">
                <input className={DAPODIK_INPUT_CLS} value={dinamisDraft.jadwal || ''} onChange={(e) => setDinamisDraft({ ...dinamisDraft, jadwal: e.target.value })} />
              </DapodikFormField>
              <DapodikFormField label="Jumlah Peserta">
                <input type="number" className={DAPODIK_INPUT_CLS} value={dinamisDraft.peserta || ''} onChange={(e) => setDinamisDraft({ ...dinamisDraft, peserta: e.target.value })} />
              </DapodikFormField>
            </>
          )}
          {dinamisModal === 'layananKhusus' && (
            <>
              <DapodikFormField label="Nama Layanan" required>
                <input required className={DAPODIK_INPUT_CLS} value={dinamisDraft.nama || ''} onChange={(e) => setDinamisDraft({ ...dinamisDraft, nama: e.target.value })} />
              </DapodikFormField>
              <DapodikFormField label="Jenis">
                <input className={DAPODIK_INPUT_CLS} value={dinamisDraft.jenis || ''} onChange={(e) => setDinamisDraft({ ...dinamisDraft, jenis: e.target.value })} />
              </DapodikFormField>
              <DapodikFormField label="Keterangan">
                <input className={DAPODIK_INPUT_CLS} value={dinamisDraft.keterangan || ''} onChange={(e) => setDinamisDraft({ ...dinamisDraft, keterangan: e.target.value })} />
              </DapodikFormField>
            </>
          )}
          {dinamisModal === 'inklusi' && (
            <>
              <DapodikFormField label="Program Inklusi" required>
                <input required className={DAPODIK_INPUT_CLS} value={dinamisDraft.program || ''} onChange={(e) => setDinamisDraft({ ...dinamisDraft, program: e.target.value })} />
              </DapodikFormField>
              <DapodikFormField label="Jumlah PD">
                <input type="number" className={DAPODIK_INPUT_CLS} value={dinamisDraft.jumlah_pd || ''} onChange={(e) => setDinamisDraft({ ...dinamisDraft, jumlah_pd: e.target.value })} />
              </DapodikFormField>
              <DapodikFormField label="Pembimbing">
                <input className={DAPODIK_INPUT_CLS} value={dinamisDraft.pembimbing || ''} onChange={(e) => setDinamisDraft({ ...dinamisDraft, pembimbing: e.target.value })} />
              </DapodikFormField>
            </>
          )}
          {dinamisModal === 'unitUsaha' && (
            <>
              <DapodikFormField label="Nama Unit Usaha" required>
                <input required className={DAPODIK_INPUT_CLS} value={dinamisDraft.nama || ''} onChange={(e) => setDinamisDraft({ ...dinamisDraft, nama: e.target.value })} />
              </DapodikFormField>
              <DapodikFormField label="Bidang">
                <input className={DAPODIK_INPUT_CLS} value={dinamisDraft.bidang || ''} onChange={(e) => setDinamisDraft({ ...dinamisDraft, bidang: e.target.value })} />
              </DapodikFormField>
              <DapodikFormField label="Omset Bulanan">
                <input className={DAPODIK_INPUT_CLS} value={dinamisDraft.omset_bulanan || ''} onChange={(e) => setDinamisDraft({ ...dinamisDraft, omset_bulanan: e.target.value })} />
              </DapodikFormField>
              <DapodikFormField label="Mitra">
                <input className={DAPODIK_INPUT_CLS} value={dinamisDraft.mitra || ''} onChange={(e) => setDinamisDraft({ ...dinamisDraft, mitra: e.target.value })} />
              </DapodikFormField>
            </>
          )}
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setDinamisModal(null)} className={DAPODIK_BTN_SECONDARY}>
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
