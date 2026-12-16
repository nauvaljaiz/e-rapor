import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Building2, PenLine, RotateCcw, Save, SlidersHorizontal, Trash2 } from 'lucide-react';
import { ConfirmModal } from './ConfirmModal';
import { AnimatedBanner, AnimatedCard } from './MotionPrimitives';
import { formatCloudErrorMessage, type ResetSchoolDataResult } from '../services/raporStorage';
import type {
  GradingConfig,
  RombelId,
  SchoolMemberRecord,
  SchoolProfile,
  Student,
  SubjectInfo,
} from '../types/rapor';
import {
  formatSubjectRombelsSummary,
  formatSubjectTpSlmSummary,
  getAssignedRombels,
  getSchoolRombelsFromStudents,
} from '../utils/grading';
import { notifyError, notifySuccess } from '../utils/notifications';

interface SettingsViewProps {
  students: Student[];
  subjects: SubjectInfo[];
  visibleSubjects?: SubjectInfo[];
  config: GradingConfig;
  school: SchoolProfile;
  selectedRombel: RombelId;
  onChangeRombel: (rombel: RombelId) => void;
  onSaveSettings: (nextSchool: SchoolProfile, nextConfig: GradingConfig) => Promise<void>;
  onOpenSubjectModal: () => void;
  onResetDemoData: () => void;
  onResetAllSchoolData: () => Promise<ResetSchoolDataResult>;
  isAdmin?: boolean;
  canResetCloudData?: boolean;
  currentUserUid?: string;
  currentUserEmail?: string | null;
  currentMember?: SchoolMemberRecord | null;
  isSyncingCloud?: boolean;
  onSyncCloud?: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  students,
  subjects,
  visibleSubjects,
  config,
  school,
  selectedRombel,
  onChangeRombel,
  onSaveSettings,
  onOpenSubjectModal,
  onResetDemoData,
  onResetAllSchoolData,
  isAdmin = true,
  canResetCloudData = false,
  currentUserUid,
  currentUserEmail,
  currentMember,
  isSyncingCloud = false,
  onSyncCloud,
}) => {
  const [confirmClearLocal, setConfirmClearLocal] = useState(false);
  const [configDraft, setConfigDraft] = useState<GradingConfig>(config);
  const [schoolDraft, setSchoolDraft] = useState<SchoolProfile>(school);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [settingsStatus, setSettingsStatus] = useState<string | null>(null);
  const [confirmSaveSettings, setConfirmSaveSettings] = useState(false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [confirmResetCloud, setConfirmResetCloud] = useState(false);
  const [resetPhrase, setResetPhrase] = useState('');
  const [resetSchoolName, setResetSchoolName] = useState('');
  const [resetAcknowledged, setResetAcknowledged] = useState(false);
  const [isResettingCloud, setIsResettingCloud] = useState(false);

  const displayedSubjects = isAdmin ? subjects : visibleSubjects || [];

  useEffect(() => {
    setConfigDraft(config);
  }, [config]);

  useEffect(() => {
    setSchoolDraft(school);
  }, [school]);

  const schoolRombels = useMemo(() => getSchoolRombelsFromStudents(students), [students]);

  const assignedRombels = useMemo(() => {
    if (schoolRombels.length > 0) return schoolRombels;
    return getAssignedRombels(subjects, schoolRombels);
  }, [subjects, schoolRombels]);

  const totalBobot =
    configDraft.bobotKehadiran +
    configDraft.bobotKeaktifan +
    configDraft.bobotSikap +
    configDraft.bobotFormatif +
    configDraft.bobotSumatif +
    configDraft.bobotSas;

  const isSettingsDirty =
    JSON.stringify(configDraft) !== JSON.stringify(config) ||
    JSON.stringify(schoolDraft) !== JSON.stringify(school);
  const isCloudResetConfirmed =
    resetPhrase === 'HAPUS SEMUA DATA' &&
    resetSchoolName.trim() === school.schoolName.trim() &&
    resetAcknowledged &&
    !isSyncingCloud;

  const closeCloudReset = () => {
    if (isResettingCloud) return;
    setConfirmResetCloud(false);
    setResetPhrase('');
    setResetSchoolName('');
    setResetAcknowledged(false);
  };

  const showSettingsError = (msg: string) => {
    setSettingsError(msg);
    notifyError(msg);
  };

  const showSettingsStatus = (msg: string) => {
    setSettingsStatus(msg);
    notifySuccess(msg);
  };

  const handleConfirmCloudReset = async () => {
    if (!isCloudResetConfirmed) return;
    setIsResettingCloud(true);
    setSettingsError(null);
    setSettingsStatus(null);
    try {
      const deleted = await onResetAllSchoolData();
      showSettingsStatus(
        `Reset selesai: ${deleted.students} siswa, ${deleted.subjects} mapel, ${deleted.grades} nilai, dan ${deleted.notes} catatan dihapus. Akun tetap ada; penugasan ${deleted.membersUpdated} anggota dikosongkan.`,
      );
      setConfirmResetCloud(false);
      setResetPhrase('');
      setResetSchoolName('');
      setResetAcknowledged(false);
    } catch (error) {
      showSettingsError(`Reset cloud gagal: ${formatCloudErrorMessage(error)}`);
    } finally {
      setIsResettingCloud(false);
    }
  };

  const handleRequestSaveSettings = () => {
    setSettingsStatus(null);
    if (
      !Number.isInteger(configDraft.hariEfektif) ||
      configDraft.hariEfektif < 1 ||
      configDraft.hariEfektif > 365
    ) {
      showSettingsError('Jumlah Hari Efektif harus antara 1 sampai 365 hari.');
      return;
    }
    if (
      configDraft.potonganSakit < 0 ||
      configDraft.potonganSakit > 20 ||
      configDraft.potonganIjin < 0 ||
      configDraft.potonganIjin > 20 ||
      configDraft.potonganAlfa < 0 ||
      configDraft.potonganAlfa > 20
    ) {
      showSettingsError('Potongan absensi (Sakit/Ijin/Alfa) harus antara 0 sampai 20.');
      return;
    }
    if (totalBobot !== 100) {
      showSettingsError(`Total Bobot Nilai Akhir harus tepat 100% (saat ini ${totalBobot}%).`);
      return;
    }
    if (!Number.isInteger(configDraft.kkm) || configDraft.kkm < 0 || configDraft.kkm > 100) {
      showSettingsError('KKM harus antara 0 sampai 100.');
      return;
    }
    if (!schoolDraft.schoolName.trim()) {
      showSettingsError('Nama Sekolah wajib diisi.');
      return;
    }
    if (!schoolDraft.academicYear.trim()) {
      showSettingsError('Tahun Ajaran wajib diisi.');
      return;
    }
    setSettingsError(null);
    setConfirmSaveSettings(true);
  };

  const handleConfirmSaveSettings = async () => {
    setIsSavingSettings(true);
    setSettingsError(null);
    try {
      await onSaveSettings(
        {
          ...schoolDraft,
          schoolName: schoolDraft.schoolName.trim(),
          academicYear: schoolDraft.academicYear.trim(),
        },
        configDraft,
      );
      setConfirmSaveSettings(false);
      showSettingsStatus('Pengaturan penilaian dan profil sekolah berhasil disimpan.');
    } catch (error) {
      showSettingsError(
        `Pengaturan gagal disimpan: ${formatCloudErrorMessage(error)}`,
      );
    } finally {
      setIsSavingSettings(false);
    }
  };

  if (!isAdmin) {
    return (
      <div
        data-testid="settings-admin-only"
        className="bg-white border border-amber-200 rounded-xl px-5 py-8 text-center space-y-2"
      >
        <h2 className="text-base font-semibold text-slate-900">
          Akses Halaman Pengaturan Dibatasi
        </h2>
        <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
          Halaman Pengaturan Sekolah, Bobot Nilai, KKM, dan Penanda Tangan Rapor hanya dapat
          diakses oleh akun Admin Sekolah. Silakan hubungi Admin Sekolah apabila diperlukan
          pembaruan pengaturan.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start" data-testid="settings-view">
      {/* Kolom Kiri: Rumus Absensi & Bobot Nilai Akhir Rapor */}
      <section className="lg:col-span-6 space-y-5">
        {currentUserUid && (
          <AnimatedCard delay={0.02} className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-base sm:text-[17px] font-semibold text-slate-900 leading-snug">
                  Status Akun &amp; Sinkronisasi Sekolah
                </h2>
                <p className="text-xs sm:text-[13px] text-slate-500 mt-0.5 leading-relaxed">
                  Akun:{' '}
                  <span className="font-medium text-slate-800">
                    {currentUserEmail || currentUserUid}
                  </span>
                  {' · '}
                  {isAdmin
                    ? 'Admin Sekolah (Akses Penuh)'
                    : 'Guru (Otomatis Tersinkron ke 1 Sekolah)'}
                </p>
              </div>
              {onSyncCloud && (
                <button
                  type="button"
                  disabled={isSyncingCloud}
                  onClick={onSyncCloud}
                  className="w-full sm:w-auto min-h-[40px] sm:min-h-0 px-3.5 py-2 sm:py-1.5 text-xs font-medium text-sky-900 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 disabled:opacity-50 whitespace-nowrap"
                >
                  {isSyncingCloud ? 'Menyinkronkan...' : 'Sinkronkan'}
                </button>
              )}
            </div>

            {!isAdmin && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
                <div className="font-semibold text-slate-800">
                  Tanggung Jawab Mata Pelajaran Anda
                </div>
                {displayedSubjects.length === 0 ? (
                  <p className="text-amber-800 leading-relaxed">
                    Belum ada mata pelajaran yang ditetapkan untuk akun Anda. Hubungi Admin untuk menetapkan mapel tanggung jawab Anda di Panel Admin.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {displayedSubjects.map((sub) => (
                      <span
                        key={sub.id}
                        className="px-2 py-0.5 bg-sky-50 text-sky-900 border border-sky-200 rounded font-medium"
                      >
                        {sub.code} — {sub.shortName}
                      </span>
                    ))}
                  </div>
                )}
                {currentMember && currentMember.assignedRombels.length > 0 && (
                  <p className="text-xs text-slate-600">
                    Batas kelas:{' '}
                    <span className="font-mono font-semibold">
                      {currentMember.assignedRombels.join(', ')}
                    </span>
                  </p>
                )}
              </div>
            )}
          </AnimatedCard>
        )}

        {/* Tabel 1: Rumus Absensi & Kehadiran */}
        <fieldset disabled={!isAdmin} className="space-y-5 border-0 p-0 m-0 min-w-0">
          <AnimatedCard delay={0.04} className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
            <div>
              <h2 className="text-base sm:text-[17px] font-semibold text-slate-900 leading-snug">
                Rumus Absensi &amp; Kehadiran
              </h2>
              <p className="text-xs sm:text-[13px] text-slate-500 mt-0.5 leading-relaxed">
                Hadir = Hari Efektif - (Sakit + Ijin + Alfa) · Nilai Kehadiran = 100 - Total Potongan.
              </p>
            </div>

            <div className="border border-slate-200 rounded-lg overflow-x-auto">
              <table className="w-full border-collapse text-xs sm:text-[13px]">
                <thead className="bg-slate-100 border-b border-slate-200 text-slate-700 text-xs">
                  <tr>
                    <th className="px-3 py-2 text-left font-semibold">Komponen Absensi</th>
                    <th className="px-2.5 sm:px-3 py-2 text-center font-semibold w-24 sm:w-28">Pengaturan</th>
                    <th className="px-2.5 sm:px-3 py-2 text-left font-semibold w-28 sm:w-36">Satuan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  <tr className="hover:bg-slate-50/70">
                    <td className="px-3 py-2 font-medium text-slate-800">
                      <label htmlFor="cfg-hari" className="cursor-pointer">
                        Jumlah Hari Efektif
                      </label>
                    </td>
                    <td className="px-3 py-1.5 text-center">
                      <input
                        id="cfg-hari"
                        type="number"
                        min={1}
                        max={365}
                        value={configDraft.hariEfektif}
                        onChange={(e) => {
                          setConfirmSaveSettings(false);
                          setSettingsStatus(null);
                          setConfigDraft({
                            ...configDraft,
                            hariEfektif: Number(e.target.value) || 0,
                          });
                        }}
                        className="w-20 h-8 px-2 text-center font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-700"
                      />
                    </td>
                    <td className="px-3 py-2 text-slate-500">Hari / Semester</td>
                  </tr>
                  <tr className="hover:bg-slate-50/70">
                    <td className="px-3 py-2 font-medium text-slate-800">
                      <label htmlFor="cfg-ps" className="cursor-pointer">
                        Potongan Sakit
                      </label>
                    </td>
                    <td className="px-3 py-1.5 text-center">
                      <input
                        id="cfg-ps"
                        type="number"
                        min={0}
                        max={20}
                        value={configDraft.potonganSakit}
                        onChange={(e) => {
                          setConfirmSaveSettings(false);
                          setSettingsStatus(null);
                          setConfigDraft({
                            ...configDraft,
                            potonganSakit: Number(e.target.value) || 0,
                          });
                        }}
                        className="w-20 h-8 px-2 text-center font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-700"
                      />
                    </td>
                    <td className="px-3 py-2 text-slate-500">Poin / Hari</td>
                  </tr>
                  <tr className="hover:bg-slate-50/70">
                    <td className="px-3 py-2 font-medium text-slate-800">
                      <label htmlFor="cfg-pi" className="cursor-pointer">
                        Potongan Ijin
                      </label>
                    </td>
                    <td className="px-3 py-1.5 text-center">
                      <input
                        id="cfg-pi"
                        type="number"
                        min={0}
                        max={20}
                        value={configDraft.potonganIjin}
                        onChange={(e) => {
                          setConfirmSaveSettings(false);
                          setSettingsStatus(null);
                          setConfigDraft({
                            ...configDraft,
                            potonganIjin: Number(e.target.value) || 0,
                          });
                        }}
                        className="w-20 h-8 px-2 text-center font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-700"
                      />
                    </td>
                    <td className="px-3 py-2 text-slate-500">Poin / Hari</td>
                  </tr>
                  <tr className="hover:bg-slate-50/70">
                    <td className="px-3 py-2 font-medium text-slate-800">
                      <label htmlFor="cfg-pa" className="cursor-pointer">
                        Potongan Alfa (Tanpa Keterangan)
                      </label>
                    </td>
                    <td className="px-3 py-1.5 text-center">
                      <input
                        id="cfg-pa"
                        type="number"
                        min={0}
                        max={20}
                        value={configDraft.potonganAlfa}
                        onChange={(e) => {
                          setConfirmSaveSettings(false);
                          setSettingsStatus(null);
                          setConfigDraft({
                            ...configDraft,
                            potonganAlfa: Number(e.target.value) || 0,
                          });
                        }}
                        className="w-20 h-8 px-2 text-center font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-700"
                      />
                    </td>
                    <td className="px-3 py-2 text-slate-500">Poin / Hari</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </AnimatedCard>

          {/* Tabel 2: Bobot Nilai Akhir Rapor */}
          <AnimatedCard delay={0.1} className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-base sm:text-[17px] font-semibold text-slate-900 leading-snug">
                  Bobot Nilai Akhir Rapor
                </h2>
                <p className="text-xs sm:text-[13px] text-slate-500 mt-0.5 leading-relaxed">
                  Persentase kontribusi setiap komponen penilaian dan batas ketuntasan belajar.
                </p>
              </div>
              <span
                className={`text-xs font-mono tabular-nums font-semibold ${
                  totalBobot === 100 ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                Total Bobot: {totalBobot}%
              </span>
            </div>

            <div className="border border-slate-200 rounded-lg overflow-x-auto">
              <table className="w-full border-collapse text-xs sm:text-[13px]">
                <thead className="bg-slate-100 border-b border-slate-200 text-slate-700 text-xs">
                  <tr>
                    <th className="px-3 py-2 text-left font-semibold">Komponen Penilaian</th>
                    <th className="px-2.5 sm:px-3 py-2 text-center font-semibold w-24 sm:w-28">Bobot / Nilai</th>
                    <th className="px-2.5 sm:px-3 py-2 text-left font-semibold w-28 sm:w-36">Satuan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  <tr className="hover:bg-slate-50/70">
                    <td className="px-3 py-2 font-medium text-slate-800">
                      <label htmlFor="cfg-bk" className="cursor-pointer">
                        Kehadiran
                      </label>
                    </td>
                    <td className="px-3 py-1.5 text-center">
                      <input
                        id="cfg-bk"
                        type="number"
                        min={0}
                        max={100}
                        value={configDraft.bobotKehadiran}
                        onChange={(e) => {
                          setConfirmSaveSettings(false);
                          setSettingsStatus(null);
                          setConfigDraft({
                            ...configDraft,
                            bobotKehadiran: Number(e.target.value) || 0,
                          });
                        }}
                        className="w-20 h-8 px-2 text-center font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-700"
                      />
                    </td>
                    <td className="px-3 py-2 text-slate-500">Persen (%)</td>
                  </tr>
                  <tr className="hover:bg-slate-50/70">
                    <td className="px-3 py-2 font-medium text-slate-800">
                      <label htmlFor="cfg-baktif" className="cursor-pointer">
                        Keaktifan &amp; Partisipasi
                      </label>
                    </td>
                    <td className="px-3 py-1.5 text-center">
                      <input
                        id="cfg-baktif"
                        type="number"
                        min={0}
                        max={100}
                        value={configDraft.bobotKeaktifan}
                        onChange={(e) => {
                          setConfirmSaveSettings(false);
                          setSettingsStatus(null);
                          setConfigDraft({
                            ...configDraft,
                            bobotKeaktifan: Number(e.target.value) || 0,
                          });
                        }}
                        className="w-20 h-8 px-2 text-center font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-700"
                      />
                    </td>
                    <td className="px-3 py-2 text-slate-500">Persen (%)</td>
                  </tr>
                  <tr className="hover:bg-slate-50/70">
                    <td className="px-3 py-2 font-medium text-slate-800">
                      <label htmlFor="cfg-bsikap" className="cursor-pointer">
                        Sikap &amp; Perilaku
                      </label>
                    </td>
                    <td className="px-3 py-1.5 text-center">
                      <input
                        id="cfg-bsikap"
                        type="number"
                        min={0}
                        max={100}
                        value={configDraft.bobotSikap}
                        onChange={(e) => {
                          setConfirmSaveSettings(false);
                          setSettingsStatus(null);
                          setConfigDraft({
                            ...configDraft,
                            bobotSikap: Number(e.target.value) || 0,
                          });
                        }}
                        className="w-20 h-8 px-2 text-center font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-700"
                      />
                    </td>
                    <td className="px-3 py-2 text-slate-500">Persen (%)</td>
                  </tr>
                  <tr className="hover:bg-slate-50/70">
                    <td className="px-3 py-2 font-medium text-slate-800">
                      <label htmlFor="cfg-bf" className="cursor-pointer">
                        Asesmen Formatif
                      </label>
                    </td>
                    <td className="px-3 py-1.5 text-center">
                      <input
                        id="cfg-bf"
                        type="number"
                        min={0}
                        max={100}
                        value={configDraft.bobotFormatif}
                        onChange={(e) => {
                          setConfirmSaveSettings(false);
                          setSettingsStatus(null);
                          setConfigDraft({
                            ...configDraft,
                            bobotFormatif: Number(e.target.value) || 0,
                          });
                        }}
                        className="w-20 h-8 px-2 text-center font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-700"
                      />
                    </td>
                    <td className="px-3 py-2 text-slate-500">Persen (%)</td>
                  </tr>
                  <tr className="hover:bg-slate-50/70">
                    <td className="px-3 py-2 font-medium text-slate-800">
                      <label htmlFor="cfg-bs" className="cursor-pointer">
                        Asesmen Sumatif (Lingkup Materi)
                      </label>
                    </td>
                    <td className="px-3 py-1.5 text-center">
                      <input
                        id="cfg-bs"
                        type="number"
                        min={0}
                        max={100}
                        value={configDraft.bobotSumatif}
                        onChange={(e) => {
                          setConfirmSaveSettings(false);
                          setSettingsStatus(null);
                          setConfigDraft({
                            ...configDraft,
                            bobotSumatif: Number(e.target.value) || 0,
                          });
                        }}
                        className="w-20 h-8 px-2 text-center font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-700"
                      />
                    </td>
                    <td className="px-3 py-2 text-slate-500">Persen (%)</td>
                  </tr>
                  <tr className="hover:bg-slate-50/70">
                    <td className="px-3 py-2 font-medium text-slate-800">
                      <label htmlFor="cfg-bsas" className="cursor-pointer">
                        Sumatif Akhir Semester
                      </label>
                    </td>
                    <td className="px-3 py-1.5 text-center">
                      <input
                        id="cfg-bsas"
                        type="number"
                        min={0}
                        max={100}
                        value={configDraft.bobotSas}
                        onChange={(e) => {
                          setConfirmSaveSettings(false);
                          setSettingsStatus(null);
                          setConfigDraft({
                            ...configDraft,
                            bobotSas: Number(e.target.value) || 0,
                          });
                        }}
                        className="w-20 h-8 px-2 text-center font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-700"
                      />
                    </td>
                    <td className="px-3 py-2 text-slate-500">Persen (%)</td>
                  </tr>
                  <tr className="hover:bg-slate-50/70 bg-slate-50/40">
                    <td className="px-3 py-2 font-medium text-slate-800">
                      <label htmlFor="cfg-kkm" className="cursor-pointer">
                        Kriteria Ketercapaian Minimal
                      </label>
                    </td>
                    <td className="px-3 py-1.5 text-center">
                      <input
                        id="cfg-kkm"
                        type="number"
                        min={0}
                        max={100}
                        value={configDraft.kkm}
                        onChange={(e) => {
                          setConfirmSaveSettings(false);
                          setSettingsStatus(null);
                          setConfigDraft({
                            ...configDraft,
                            kkm: Number(e.target.value) || 0,
                          });
                        }}
                        className="w-20 h-8 px-2 text-center font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-700"
                      />
                    </td>
                    <td className="px-3 py-2 text-slate-500">Batas Nilai (0–100)</td>
                  </tr>
                </tbody>
                <tfoot className="bg-slate-50 border-t border-slate-200">
                  <tr>
                    <td className="px-3 py-2 font-semibold text-slate-700">Total Bobot Nilai</td>
                    <td className="px-3 py-2 text-center font-mono tabular-nums font-bold text-slate-900">
                      {totalBobot}%
                    </td>
                    <td className="px-3 py-2 text-slate-500">
                      {totalBobot === 100 ? 'Seimbang (100%)' : 'Dinormalisasi otomatis'}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </AnimatedCard>
        </fieldset>
      </section>

      {/* Kolom Kanan: Ringkasan Mata Pelajaran, Identitas Sekolah & Tanda Tangan Rapor */}
      <section className="lg:col-span-6 space-y-5">
        <AnimatedCard delay={0.06} className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-sky-50 border border-sky-200 text-sky-800 flex items-center justify-center shrink-0 mt-0.5">
                <BookOpen className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base sm:text-[17px] font-semibold text-slate-900 leading-snug">
                  {isAdmin
                    ? 'Mata Pelajaran, Kelas, TP & SLM'
                    : 'Mata Pelajaran Tanggung Jawab Anda'}
                </h2>
                <p className="text-xs sm:text-[13px] text-slate-500 mt-0.5 leading-relaxed">
                  {displayedSubjects.length} mata pelajaran aktif{' '}
                  {isAdmin
                    ? 'dengan konfigurasi kelas, jumlah TP & SLM berbeda tiap mapel.'
                    : 'yang dapat Anda lihat & nilai.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenSubjectModal}
              className="w-full sm:w-auto min-h-[40px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900 whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              {isAdmin ? 'Kelola Mapel' : 'Buat / Atur Mapel Saya'}
            </button>
          </div>

          <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-[210px] overflow-y-auto">
            {displayedSubjects.length === 0 ? (
              <div className="px-3.5 py-4 text-center text-xs text-slate-500">
                {isAdmin
                  ? 'Belum ada mata pelajaran aktif. Klik Kelola Mapel untuk menambahkan mata pelajaran atau memuat template SD.'
                  : 'Belum ada mata pelajaran yang ditugaskan oleh Admin untuk akun ini.'}
              </div>
            ) : (
              displayedSubjects.map((sub) => (
                <div
                  key={sub.id}
                  className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 truncate">
                      {sub.code} — {sub.name}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      Guru: {sub.teacherName?.trim() || 'Belum diisi'} ·{' '}
                      {formatSubjectRombelsSummary(sub, schoolRombels)}
                    </div>
                  </div>
                  <div className="font-mono text-[11px] font-semibold text-sky-900 shrink-0">
                    {formatSubjectTpSlmSummary(sub)}
                  </div>
                </div>
              ))
            )}
          </div>
        </AnimatedCard>

        {/* Pengaturan Identitas Sekolah & Tanda Tangan Rapor (Terpisah) */}
        <fieldset disabled={!isAdmin} className="space-y-5 border-0 p-0 m-0 min-w-0">
          {/* Kartu 1: Identitas Sekolah */}
          <AnimatedCard
            delay={0.12}
            data-testid="school-identity-card"
            className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4 text-xs"
          >
            <div className="flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-sky-50 border border-sky-200 text-sky-800 flex items-center justify-center shrink-0 mt-0.5">
                <Building2 className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base sm:text-[17px] font-semibold text-slate-900 leading-snug">
                  Identitas Sekolah
                </h2>
                <p className="text-xs sm:text-[13px] text-slate-500 mt-0.5 leading-relaxed">
                  Informasi dasar sekolah yang tampil pada kop rapor dan header aplikasi.
                </p>
              </div>
            </div>

            <div>
              <label htmlFor="sch-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                Nama Sekolah
              </label>
              <input
                id="sch-name"
                type="text"
                value={schoolDraft.schoolName}
                placeholder="Contoh: SD Negeri 01 ..."
                onChange={(e) => {
                  setConfirmSaveSettings(false);
                  setSettingsStatus(null);
                  setSchoolDraft({ ...schoolDraft, schoolName: e.target.value });
                }}
                className="w-full h-10 sm:h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="sch-npsn" className="block text-xs font-medium text-slate-700 mb-1.5">
                  NPSN
                </label>
                <input
                  id="sch-npsn"
                  type="text"
                  value={schoolDraft.npsn}
                  placeholder="Nomor NPSN"
                  onChange={(e) => {
                    setConfirmSaveSettings(false);
                    setSettingsStatus(null);
                    setSchoolDraft({ ...schoolDraft, npsn: e.target.value });
                  }}
                  className="w-full h-10 sm:h-9 px-3 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                />
              </div>
              <div>
                <label htmlFor="sch-year" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Tahun Ajaran
                </label>
                <input
                  id="sch-year"
                  type="text"
                  value={schoolDraft.academicYear}
                  placeholder="2025/2026"
                  onChange={(e) => {
                    setConfirmSaveSettings(false);
                    setSettingsStatus(null);
                    setSchoolDraft({ ...schoolDraft, academicYear: e.target.value });
                  }}
                  className="w-full h-10 sm:h-9 px-3 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                />
              </div>
            </div>

            <div>
              <label htmlFor="sch-addr" className="block text-xs font-medium text-slate-700 mb-1.5">
                Alamat Sekolah
              </label>
              <input
                id="sch-addr"
                type="text"
                value={schoolDraft.address}
                placeholder="Jl. Pendidikan ..."
                onChange={(e) => {
                  setConfirmSaveSettings(false);
                  setSettingsStatus(null);
                  setSchoolDraft({ ...schoolDraft, address: e.target.value });
                }}
                className="w-full h-10 sm:h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
              />
            </div>
          </AnimatedCard>

          {/* Kartu 2: Tanda Tangan Rapor */}
          <AnimatedCard
            delay={0.18}
            data-testid="report-signature-card"
            className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4 text-xs"
          >
            <div className="flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 flex items-center justify-center shrink-0 mt-0.5">
                <PenLine className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base sm:text-[17px] font-semibold text-slate-900 leading-snug">
                  Tanda Tangan Rapor
                </h2>
                <p className="text-xs sm:text-[13px] text-slate-500 mt-0.5 leading-relaxed">
                  Penandatangan kepala sekolah, wali kelas per rombel, dan tanggal pengesahan rapor.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="sch-head" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Nama Kepala Sekolah
                </label>
                <input
                  id="sch-head"
                  type="text"
                  value={schoolDraft.headmasterName}
                  placeholder="Nama & gelar kepala sekolah"
                  onChange={(e) => {
                    setConfirmSaveSettings(false);
                    setSettingsStatus(null);
                    setSchoolDraft({ ...schoolDraft, headmasterName: e.target.value });
                  }}
                  className="w-full h-10 sm:h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                />
              </div>
              <div>
                <label htmlFor="sch-nip" className="block text-xs font-medium text-slate-700 mb-1.5">
                  NIP Kepala Sekolah
                </label>
                <input
                  id="sch-nip"
                  type="text"
                  value={schoolDraft.headmasterNip}
                  placeholder="NIP (opsional)"
                  onChange={(e) => {
                    setConfirmSaveSettings(false);
                    setSettingsStatus(null);
                    setSchoolDraft({ ...schoolDraft, headmasterNip: e.target.value });
                  }}
                  className="w-full h-10 sm:h-9 px-3 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="sch-date" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Tanggal Rapor
                </label>
                <input
                  id="sch-date"
                  type="text"
                  value={schoolDraft.reportDate}
                  placeholder="Contoh: 20 Desember 2025"
                  onChange={(e) => {
                    setConfirmSaveSettings(false);
                    setSettingsStatus(null);
                    setSchoolDraft({ ...schoolDraft, reportDate: e.target.value });
                  }}
                  className="w-full h-10 sm:h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                />
              </div>
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label htmlFor="sch-wali" className="text-xs font-medium text-slate-700">
                    {selectedRombel ? `Wali Kelas ${selectedRombel}` : 'Wali Kelas'}
                  </label>
                  {assignedRombels.length > 0 && (
                    <select
                      aria-label="Pilih Rombel untuk Wali Kelas"
                      value={selectedRombel}
                      onChange={(e) => onChangeRombel(e.target.value as RombelId)}
                      className="text-xs font-mono bg-slate-50 border border-slate-300 rounded px-2 py-0.5 text-slate-700"
                    >
                      {assignedRombels.map((r) => (
                        <option key={r} value={r}>
                          Kelas {r}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <input
                  id="sch-wali"
                  type="text"
                  disabled={!selectedRombel}
                  value={selectedRombel ? schoolDraft.homeroomTeachers[selectedRombel] || '' : ''}
                  placeholder={
                    selectedRombel ? `Nama wali kelas ${selectedRombel}` : 'Pilih rombel dahulu'
                  }
                  onChange={(e) => {
                    if (!selectedRombel) return;
                    setConfirmSaveSettings(false);
                    setSettingsStatus(null);
                    setSchoolDraft({
                      ...schoolDraft,
                      homeroomTeachers: {
                        ...schoolDraft.homeroomTeachers,
                        [selectedRombel]: e.target.value,
                      },
                    });
                  }}
                  className="w-full h-10 sm:h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg disabled:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-700"
                />
              </div>
            </div>
          </AnimatedCard>
        </fieldset>
      </section>

      {/* Baris Bawah Penuh: Simpan Pengaturan & Kosongkan Data Lokal */}
      <section className="lg:col-span-12">
        <AnimatedCard
          delay={0.22}
          className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3 text-xs"
        >
          <AnimatedBanner show={Boolean(settingsError)} bannerKey="settings-error">
            <div
              role="alert"
              className="bg-rose-50 border border-rose-200 text-rose-900 px-3 py-2 rounded-lg font-medium"
            >
              {settingsError}
            </div>
          </AnimatedBanner>

          <AnimatedBanner show={Boolean(settingsStatus)} bannerKey="settings-status">
            <div
              role="status"
              className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-3 py-2 rounded-lg font-medium"
            >
              {settingsStatus}
            </div>
          </AnimatedBanner>

          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setConfirmClearLocal(true)}
                className="w-full sm:w-auto min-h-[42px] sm:min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Kosongkan Data Lokal
              </button>
              {canResetCloudData && (
                <button
                  type="button"
                  disabled={isSyncingCloud || isResettingCloud}
                  onClick={() => {
                    setSettingsError(null);
                    setSettingsStatus(null);
                    setResetPhrase('');
                    setResetSchoolName('');
                    setResetAcknowledged(false);
                    setConfirmResetCloud(true);
                  }}
                  className="w-full sm:w-auto min-h-[42px] sm:min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-rose-700 border border-rose-800 rounded-lg hover:bg-rose-800 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Reset Semua Data Cloud
                </button>
              )}
            </div>

            {isAdmin && (
              <button
                type="button"
                disabled={!isSettingsDirty}
                onClick={handleRequestSaveSettings}
                className="w-full sm:w-auto min-h-[42px] sm:min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50 transition-colors"
              >
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
                Simpan Pengaturan
              </button>
            )}
          </div>

          <ConfirmModal
            isOpen={Boolean(isAdmin && confirmSaveSettings)}
            title="Konfirmasi Simpan Pengaturan"
            description="Validasi berhasil. Yakin ingin menyimpan perubahan pengaturan penilaian, identitas sekolah, dan tanda tangan rapor ke cloud?"
            variant="success"
            confirmLabel="Ya, Simpan Pengaturan"
            cancelLabel="Batal"
            isProcessing={isSavingSettings}
            onCancel={() => setConfirmSaveSettings(false)}
            onConfirm={handleConfirmSaveSettings}
          />

          <ConfirmModal
            isOpen={confirmClearLocal}
            title="Konfirmasi Kosongkan Data Lokal"
            description="Yakin ingin mengosongkan cache data lokal pada perangkat ini? Data yang sudah tersimpan di cloud tidak terhapus."
            variant="danger"
            confirmLabel="Ya, Kosongkan"
            cancelLabel="Batal"
            onCancel={() => setConfirmClearLocal(false)}
            onConfirm={() => {
              setConfirmClearLocal(false);
              onResetDemoData();
              setSettingsStatus('Seluruh data lokal pada perangkat ini telah dikosongkan.');
            }}
          />

          <ConfirmModal
            isOpen={confirmResetCloud}
            title="Reset Semua Data Cloud Sekolah"
            description={
              <div className="space-y-3">
                <p>
                  Tindakan ini menghapus seluruh siswa, mata pelajaran, nilai, dan catatan rapor
                  cloud, lalu mengembalikan pengaturan sekolah ke nilai awal. Akun anggota dan
                  admin serta undangan tetap ada, tetapi penugasan mapel dan rombel dikosongkan.
                  Penghapusan akun Firebase tidak dilakukan.
                </p>
                <label className="block space-y-1.5">
                  <span className="font-semibold text-slate-700">
                    Ketik <code>HAPUS SEMUA DATA</code>
                  </span>
                  <input
                    type="text"
                    autoComplete="off"
                    value={resetPhrase}
                    onChange={(event) => setResetPhrase(event.target.value)}
                    disabled={isResettingCloud}
                    className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-600 disabled:bg-slate-100"
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="font-semibold text-slate-700">
                    Ketik nama sekolah persis: <span className="text-slate-900">{school.schoolName}</span>
                  </span>
                  <input
                    type="text"
                    autoComplete="off"
                    value={resetSchoolName}
                    onChange={(event) => setResetSchoolName(event.target.value)}
                    disabled={isResettingCloud}
                    className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-600 disabled:bg-slate-100"
                  />
                </label>
                <label className="flex items-start gap-2 text-slate-700">
                  <input
                    type="checkbox"
                    checked={resetAcknowledged}
                    onChange={(event) => setResetAcknowledged(event.target.checked)}
                    disabled={isResettingCloud}
                    className="mt-0.5 accent-rose-700"
                  />
                  <span>
                    Saya memahami penghapusan data cloud ini permanen dan tidak bisa dibatalkan.
                  </span>
                </label>
              </div>
            }
            variant="danger"
            confirmLabel="Hapus Semua Data Cloud"
            cancelLabel="Batal"
            isProcessing={isResettingCloud}
            confirmDisabled={!isCloudResetConfirmed}
            onCancel={closeCloudReset}
            onConfirm={handleConfirmCloudReset}
          />
        </AnimatedCard>
      </section>
    </div>
  );
};
