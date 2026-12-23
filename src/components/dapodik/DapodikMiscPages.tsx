import React, { useRef } from 'react';
import {
  Building2,
  Database,
  Download,
  FileText,
  Image,
  Lock,
  Mail,
  RotateCcw,
  Scale,
  Server,
  Settings,
  Shield,
  Sparkles,
  Upload,
  User,
  Users,
} from 'lucide-react';
import { DAPODIK_CHANGELOG } from '../../data/dapodikNavigation';
import type { SchoolProfile } from '../../types/rapor';
import type { DapodikSettings, DapodikState } from '../../types/dapodik';
import { downloadTextFile } from '../../utils/dapodikEngine';
import { downloadStudentsXlsxTemplate } from '../../utils/xlsxImport';
import { DapodikFormField, DAPODIK_INPUT_CLS } from './DapodikFormField';

/* ── Pusat Unduhan ── */
export const DapodikUnduhanPage: React.FC<{
  state: DapodikState;
  school: SchoolProfile;
  onNotify: (msg: string) => void;
}> = ({ state, school, onNotify }) => {
  const panduanItems = [
    {
      title: 'Template Excel Data Siswa e-Rapor',
      desc: 'Format impor siswa (.xlsx) siap pakai untuk menu Siswa.',
      meta: 'XLSX · Template Resmi',
      action: () => {
        const f = downloadStudentsXlsxTemplate();
        onNotify(`Berhasil mengunduh ${f}`);
      },
    },
    {
      title: 'Checklist Validasi Lokal Dapodik v2027',
      desc: 'Daftar periksa penyelesaian data Invalid & Warning sebelum sinkronisasi.',
      meta: 'TXT · Panduan Praktis',
      action: () => {
        downloadTextFile(
          'Checklist_Validasi_Dapodik_v2027.txt',
          [
            `CHECKLIST VALIDASI LOKAL DAPODIK v${state.appVersion}`,
            `Sekolah: ${school.schoolName} (NPSN: ${school.npsn || '-'})`,
            '',
            '1. Pastikan NPSN terdiri dari tepat 8 digit angka.',
            '2. Lengkapi email resmi sekolah dan akses internet.',
            '3. Pastikan NIK setiap GTK aktif & Peserta Didik aktif tepat 16 digit.',
            '4. Lengkapi Status Hidup Ayah & Ibu pada Peserta Didik (pembaruan v2027).',
            '5. Periksa kondisi bangunan & ruang kelas pada menu Sarpras.',
            '6. Jalankan Sinkronisasi setelah jumlah Invalid = 0.',
          ].join('\r\n'),
        );
        onNotify('Checklist Validasi berhasil diunduh.');
      },
    },
    {
      title: 'Backup Data Dapodik (JSON)',
      desc: 'Ekspor seluruh data Sarpras, GTK, Rombel, Jadwal, Nilai Non-Rapor, & Metadata PD.',
      meta: 'JSON · Backup Lengkap',
      action: () => {
        downloadTextFile(
          `Backup_Dapodik_${(school.npsn || 'sekolah').replace(/[^a-zA-Z0-9]/g, '')}.json`,
          JSON.stringify(state, null, 2),
          'application/json;charset=utf-8;',
        );
        onNotify('Backup JSON Dapodik berhasil diunduh.');
      },
    },
  ];

  const peraturanItems = [
    {
      title: 'Portal Regulasi & Juknis Kemendikdasmen',
      desc: 'Akses langsung dokumen regulasi Satu Data Pendidikan Indonesia & juknis BOS.',
      url: 'https://dapo.kemendikdasmen.go.id',
    },
    {
      title: 'Panduan Manajemen Sekolah (SP Datadik)',
      desc: 'Rujukan pengelolaan akun PTK, mutasi siswa, dan validasi rombongan belajar.',
      url: 'https://sp.datadik.kemendikdasmen.go.id',
    },
  ];

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center">
          <Download className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-slate-900">Pusat Unduhan</h2>
          <p className="text-xs text-slate-500">
            Template, checklist validasi, backup JSON, tautan regulasi, & changelog v2027
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <FileText className="w-4 h-4 text-sky-700" /> Unduhan & Template
          </h3>
          <div className="space-y-2.5">
            {panduanItems.map((it) => (
              <div
                key={it.title}
                className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-xs font-bold text-slate-900">{it.title}</div>
                  <div className="text-[11px] text-slate-500">{it.desc}</div>
                  <div className="text-[10px] font-semibold text-slate-400 mt-1">{it.meta}</div>
                </div>
                <button
                  type="button"
                  onClick={it.action}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Unduh
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Scale className="w-4 h-4 text-sky-700" /> Tautan Regulasi Resmi
            </h3>
            <div className="space-y-2.5">
              {peraturanItems.map((it) => (
                <div
                  key={it.title}
                  className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-xs font-bold text-slate-900">{it.title}</div>
                    <div className="text-[11px] text-slate-500">{it.desc}</div>
                  </div>
                  <a
                    href={it.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-50 text-sky-800 border border-sky-200 text-xs font-semibold hover:bg-sky-100 shrink-0"
                  >
                    Buka
                  </a>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 space-y-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-500" /> Ringkasan Perubahan (
              {DAPODIK_CHANGELOG[0].version})
            </h3>
            <ul className="space-y-1.5 text-xs text-slate-600 list-disc pl-5">
              {DAPODIK_CHANGELOG[0].items.slice(0, 5).map((item, idx) => (
                <li key={idx}>
                  <strong
                    className={item.type === 'Pembaruan' ? 'text-sky-700' : 'text-emerald-700'}
                  >
                    [{item.type}]
                  </strong>{' '}
                  {item.text}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ── Profil Pengguna ── */
export const DapodikProfilPage: React.FC<{
  state: DapodikState;
  school: SchoolProfile;
  userName: string;
  userEmail: string;
  isAdmin: boolean;
  onSelectPreviewRole: (roleId: string) => void;
}> = ({ state, school, userName, userEmail, isAdmin, onSelectPreviewRole }) => {
  const activePreview =
    state.roles.find((r) => r.id === state.activeRolePreviewId) || state.roles[0];

  return (
    <div className="space-y-4 max-w-4xl">
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="h-24 bg-gradient-to-r from-slate-900 via-slate-800 to-sky-900" />
        <div className="px-6 pb-6 -mt-12 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="flex items-end gap-4">
            <img
              src="/images/dapodik/pengguna/nophoto.jpg"
              alt={userName}
              className="w-24 h-24 rounded-2xl object-cover border-4 border-white shadow-md"
            />
            <div className="pb-1">
              <h2 className="text-xl font-bold text-slate-900">{userName}</h2>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-sky-50 text-sky-900 border border-sky-200 mt-1">
                <Shield className="w-3.5 h-3.5 text-sky-700" />
                {isAdmin ? 'Admin Sekolah / Operator' : 'Guru / PTK'}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-slate-500" />
            <select
              value={activePreview?.id || ''}
              onChange={(e) => onSelectPreviewRole(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800"
              aria-label="Pilih label peran tampilan"
            >
              {state.roles.map((r) => (
                <option key={r.id} value={r.id}>
                  Label Peran: {r.peran_id_str}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <User className="w-4 h-4 text-sky-700" /> Informasi Akun
          </h3>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-500">Nama Lengkap</span>
              <span className="font-semibold text-slate-900">{userName}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-500 inline-flex items-center gap-1">
                <Mail className="w-3.5 h-3.5" /> Email
              </span>
              <span className="font-semibold text-slate-900">{userEmail}</span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-slate-500">Peran Aktif</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700">
                {activePreview?.peran_id_str || 'Operator Sekolah'}
              </span>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-sky-700" /> Satuan Pendidikan
          </h3>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-500">Nama Sekolah</span>
              <span className="font-semibold text-slate-900">{school.schoolName}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-500">NPSN</span>
              <span className="font-mono font-bold text-slate-900">{school.npsn || '-'}</span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-slate-500">Semester Aktif</span>
              <span className="font-semibold text-slate-900">
                {school.academicYear} · Semester {school.semester}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ── Pengaturan Dapodik ── */
export const DapodikPengaturanPage: React.FC<{
  state: DapodikState;
  school: SchoolProfile;
  onUpdateSettings: (patch: Partial<DapodikSettings>) => void;
  onLoadSampleData: () => void;
  onResetDapodikData: () => void;
  onImportBackupJson: (raw: string) => void;
  onNotify: (msg: string) => void;
}> = ({
  state,
  school,
  onUpdateSettings,
  onLoadSampleData,
  onResetDapodikData,
  onImportBackupJson,
  onNotify,
}) => {
  const s = state.settings;
  const kopInputRef = useRef<HTMLInputElement | null>(null);
  const backupInputRef = useRef<HTMLInputElement | null>(null);

  const handleKopFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdateSettings({ customKopDataUrl: reader.result });
        onNotify('Gambar Kop Sekolah berhasil diperbarui.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleBackupImport = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportBackupJson(reader.result);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center">
          <Settings className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-slate-900">Pengaturan Modul Dapodik</h2>
          <p className="text-xs text-slate-500">
            Kebijakan kunci fitur, backup/restore JSON, gambar kop sekolah, dan web service lokal
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 space-y-4">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Lock className="w-4 h-4 text-amber-600" /> Kebijakan & Fitur Aplikasi
          </h3>

          <label className="flex items-start justify-between gap-3 p-3 rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-50">
            <div>
              <div className="text-xs font-bold text-slate-900">
                Kunci Menu Tanah & Bangunan (v2026.d)
              </div>
              <div className="text-[11px] text-slate-500">
                Menonaktifkan tambah/ubah/hapus pada menu Tanah & Bangunan seperti aplikasi asli.
              </div>
            </div>
            <input
              type="checkbox"
              checked={s.lockTanahBangunan}
              onChange={(e) => onUpdateSettings({ lockTanahBangunan: e.target.checked })}
              className="mt-1 w-4 h-4 rounded text-slate-900"
            />
          </label>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onLoadSampleData}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-50 text-sky-800 border border-sky-200 text-xs font-bold hover:bg-sky-100 cursor-pointer"
            >
              <Database className="w-3.5 h-3.5" /> Muat Contoh Data Dapodik
            </button>
            <button
              type="button"
              onClick={() =>
                downloadTextFile(
                  `Backup_Dapodik_${(school.npsn || 'sekolah').replace(/[^a-zA-Z0-9]/g, '')}.json`,
                  JSON.stringify(state, null, 2),
                  'application/json;charset=utf-8;',
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold hover:bg-emerald-100 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Ekspor Backup JSON
            </button>
            <button
              type="button"
              onClick={() => backupInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 text-slate-800 border border-slate-300 text-xs font-bold hover:bg-slate-200 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" /> Pulihkan JSON
            </button>
            <input
              ref={backupInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                handleBackupImport(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={onResetDapodikData}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold hover:bg-rose-100 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Kosongkan Data Dapodik
            </button>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 space-y-3.5">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Server className="w-4 h-4 text-sky-700" /> Web Service Lokal & Konfigurasi
          </h3>
          <DapodikFormField label="Mode Koneksi Referensi">
            <select
              className={DAPODIK_INPUT_CLS}
              value={s.mode}
              onChange={(e) => onUpdateSettings({ mode: e.target.value as 'demo' | 'cloud' })}
            >
              <option value="cloud">Terintegrasi e-Rapor Cloud + Penyimpanan Lokal</option>
              <option value="demo">Mode Demo Standalone (localStorage)</option>
            </select>
          </DapodikFormField>
          <DapodikFormField label="URL Proxy Dev" hint="Opsional untuk pengujian lokal localhost:5774">
            <input
              className={DAPODIK_INPUT_CLS}
              value={s.proxyUrl}
              onChange={(e) => onUpdateSettings({ proxyUrl: e.target.value })}
            />
          </DapodikFormField>
          <DapodikFormField label="Token Web Service Lokal">
            <input
              className={DAPODIK_INPUT_CLS}
              value={s.webServiceToken}
              onChange={(e) => onUpdateSettings({ webServiceToken: e.target.value })}
            />
          </DapodikFormField>
        </div>

        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Image className="w-4 h-4 text-sky-700" /> Gambar Kop Sekolah
            </h3>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => kopInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" /> Unggah Kop Custom
              </button>
              {s.customKopDataUrl && (
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ customKopDataUrl: undefined })}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Reset ke Contoh
                </button>
              )}
              <input
                ref={kopInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  handleKopFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50 p-2">
            <img
              src={s.customKopDataUrl || '/images/dapodik/sample_kop_surat.jpg'}
              alt="Kop Sekolah"
              className="w-full h-36 object-contain bg-white rounded-lg"
            />
          </div>
        </div>
      </div>
    </div>
  );
};

/* ── Tentang & Changelog ── */
export const DapodikTentangPage: React.FC<{ state: DapodikState }> = ({ state }) => (
  <div className="space-y-5">
    <div className="rounded-2xl p-6 text-white shadow-sm flex items-center gap-5 bg-gradient-to-br from-slate-900 to-slate-800">
      <div className="bg-white/15 p-3.5 rounded-2xl shrink-0">
        <img
          src="/images/dapodik/logo_dapodik_kotak.png"
          alt="Dapodik"
          className="w-14 h-14 object-contain"
        />
      </div>
      <div>
        <h2 className="text-2xl sm:text-3xl font-extrabold tracking-wide leading-none">DAPODIK</h2>
        <p className="text-sm text-white/90 mt-2">
          Modul Data Pokok Pendidikan · Versi {state.appVersion} (Terintegrasi di e-Rapor SD)
        </p>
        <p className="text-xs text-slate-300 mt-1">
          Direktorat Jenderal PAUD, Pendidikan Dasar dan Pendidikan Menengah — Kemendikdasmen
        </p>
      </div>
    </div>

    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/90 shadow-xs p-6 space-y-4">
        <h3 className="text-base font-bold text-slate-900">Catatan Perubahan (Changelog)</h3>
        {DAPODIK_CHANGELOG.map((rel) => (
          <div key={rel.version} className="border border-slate-200 rounded-xl p-4 space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-900">{rel.version}</h4>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                {rel.date}
              </span>
            </div>
            <ol className="list-decimal pl-5 space-y-1.5 text-xs text-slate-700">
              {rel.items.map((it, idx) => (
                <li key={idx}>
                  <strong
                    className={it.type === 'Pembaruan' ? 'text-sky-700' : 'text-emerald-700'}
                  >
                    [{it.type}]
                  </strong>{' '}
                  {it.text}
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-6 space-y-4 h-fit">
        <h3 className="text-base font-bold text-slate-900">Tautan Resmi Kemendikdasmen</h3>
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1.5">
          <div>
            <a
              className="text-sky-700 hover:underline font-medium"
              href="https://dapo.kemendikdasmen.go.id"
              target="_blank"
              rel="noreferrer"
            >
              dapo.kemendikdasmen.go.id
            </a>
          </div>
          <div>
            <a
              className="text-sky-700 hover:underline font-medium"
              href="https://datadik.kemendikdasmen.go.id"
              target="_blank"
              rel="noreferrer"
            >
              datadik.kemendikdasmen.go.id
            </a>
          </div>
          <div>
            <a
              className="text-sky-700 hover:underline font-medium"
              href="https://sp.datadik.kemendikdasmen.go.id"
              target="_blank"
              rel="noreferrer"
            >
              sp.datadik.kemendikdasmen.go.id
            </a>
          </div>
          <div>
            <a
              className="text-sky-700 hover:underline font-medium"
              href="https://ptk.datadik.kemendikdasmen.go.id"
              target="_blank"
              rel="noreferrer"
            >
              ptk.datadik.kemendikdasmen.go.id
            </a>
          </div>
        </div>
        <p className="text-[11px] text-slate-500">
          Seluruh modul Dapodik telah diadaptasi ke dalam TypeScript & React e-Rapor SD dengan
          integrasi langsung ke data siswa, rombel, nilai rapor, dan profil sekolah.
        </p>
      </div>
    </div>
  </div>
);
