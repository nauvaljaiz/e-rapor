import React, { useMemo, useState } from 'react';
import { Activity, AlertTriangle, ArrowRight, CheckCircle2, History, Play } from 'lucide-react';
import type { SchoolProfile, Student } from '../../../types/rapor';
import type {
  DapodikPdExtended,
  DapodikPdHistoryEntry,
  DapodikSekolahData,
} from '../../../types/dapodik';
import { getSchoolRombelsFromStudents } from '../../../utils/grading';
import { buildPromotionPreview, type PromotionPreviewItem } from '../../../utils/dapodikValidation';
import { DapodikFormField, DAPODIK_INPUT_CLS, DAPODIK_SELECT_CLS } from '../../../shared/components/FormField';
import {
  DAPODIK_BTN_PRIMARY,
  DAPODIK_CARD_CLS,
  DapodikPageHeader,
  DapodikStatusBadge,
} from '../../../shared/components/PageHeader';

interface DapodikPeriodikRiwayatPageProps {
  mode: 'periodik' | 'riwayat';
  school: SchoolProfile;
  sekolah: DapodikSekolahData;
  students: Student[];
  pdExtended: Record<string, DapodikPdExtended>;
  onOpenStudentModule: () => void;
  onConfirmPromotion: (items: PromotionPreviewItem[], academicYear: string, semester: '1' | '2') => void;
}

export const DapodikPeriodikRiwayatPage: React.FC<DapodikPeriodikRiwayatPageProps> = ({
  mode,
  school,
  sekolah,
  students,
  pdExtended,
  onOpenStudentModule,
  onConfirmPromotion,
}) => {
  const rombels = useMemo(() => getSchoolRombelsFromStudents(students), [students]);
  const [fromRombel, setFromRombel] = useState(rombels[0] || '');
  const [toRombel, setToRombel] = useState('');
  const [isGraduate, setIsGraduate] = useState(false);
  const [targetYear, setTargetYear] = useState(school.academicYear);
  const [targetSem, setTargetSem] = useState<'1' | '2'>(school.semester);
  const [previewItems, setPreviewItems] = useState<PromotionPreviewItem[] | null>(null);

  const periodikRows = useMemo(() => {
    const out: Array<{
      studentId: string;
      name: string;
      rombel: string;
      tahun_ajaran: string;
      semester: string;
      tinggi_cm: number;
      berat_kg: number;
      jarak_rumah_km: number;
      waktu_tempuh_menit: number;
      jumlah_saudara: number;
      updated_at: string;
    }> = [];
    for (const s of students) {
      const hist = pdExtended[s.id]?.periodikHistory || [];
      for (const h of hist) {
        out.push({
          studentId: s.id,
          name: s.name,
          rombel: s.rombel,
          tahun_ajaran: h.tahun_ajaran,
          semester: h.semester,
          tinggi_cm: h.tinggi_cm,
          berat_kg: h.berat_kg,
          jarak_rumah_km: h.jarak_rumah_km,
          waktu_tempuh_menit: h.waktu_tempuh_menit,
          jumlah_saudara: h.jumlah_saudara,
          updated_at: h.updated_at,
        });
      }
    }
    return out.sort((a, b) => b.tahun_ajaran.localeCompare(a.tahun_ajaran) || b.semester.localeCompare(a.semester));
  }, [students, pdExtended]);

  const historyRows = useMemo(() => {
    const out: Array<DapodikPdHistoryEntry & { studentName: string; rombel: string }> = [];
    for (const s of students) {
      const hist = pdExtended[s.id]?.riwayatPendidikan || [];
      for (const h of hist) {
        out.push({ ...h, studentName: s.name, rombel: s.rombel });
      }
    }
    return out.sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  }, [students, pdExtended]);

  if (mode === 'periodik') {
    const studentsWithPeriodik = students.filter(
      (s) => (pdExtended[s.id]?.periodikHistory || []).length > 0,
    ).length;

    return (
      <div className="space-y-4">
        <DapodikPageHeader
          title="Data Periodik (Per Semester)"
          description="Riwayat periodik disimpan per tahun ajaran dan semester tanpa menimpa data semester sebelumnya"
          icon={Activity}
          actions={
            <button type="button" onClick={onOpenStudentModule} className={DAPODIK_BTN_PRIMARY}>
              Input Data Periodik Siswa <ArrowRight className="w-3.5 h-3.5" />
            </button>
          }
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className={`${DAPODIK_CARD_CLS} p-4`}>
            <div className="text-[11px] font-semibold text-slate-500">Periode Aktif Sekolah</div>
            <div className="text-lg font-bold text-slate-900 mt-1">
              TA {school.academicYear} · Sem {school.semester}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Listrik: {sekolah.periodik.sumber_listrik} ({sekolah.periodik.daya_listrik} W) · Internet: {sekolah.periodik.provider_internet || sekolah.periodik.akses_internet}
            </div>
          </div>
          <div className={`${DAPODIK_CARD_CLS} p-4`}>
            <div className="text-[11px] font-semibold text-slate-500">Cakupan Periodik Siswa</div>
            <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
              {studentsWithPeriodik} / {students.length}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">siswa memiliki minimal 1 catatan semester</div>
          </div>
          <div className={`${DAPODIK_CARD_CLS} p-4`}>
            <div className="text-[11px] font-semibold text-slate-500">Total Rekaman Riwayat</div>
            <div className="text-2xl font-bold text-emerald-700 mt-1 tabular-nums">{periodikRows.length}</div>
            <div className="text-[11px] text-slate-500 mt-1">entri lintas semester tersimpan aman</div>
          </div>
        </div>

        <div className={`${DAPODIK_CARD_CLS} overflow-hidden`}>
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
            <h3 className="text-sm font-bold text-slate-900">Riwayat Data Periodik Peserta Didik</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3">Periode</th>
                  <th className="py-2.5 px-3">Peserta Didik</th>
                  <th className="py-2.5 px-3 text-center">Rombel</th>
                  <th className="py-2.5 px-3 text-center">TB (cm)</th>
                  <th className="py-2.5 px-3 text-center">BB (kg)</th>
                  <th className="py-2.5 px-3 text-center">Jarak (km)</th>
                  <th className="py-2.5 px-3 text-center">Waktu (mnt)</th>
                  <th className="py-2.5 px-3 text-center">Saudara</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {periodikRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-400">
                      Belum ada rekaman periodik semester. Buka menu Peserta Didik → Tab 7. Data Periodik untuk menambahkan.
                    </td>
                  </tr>
                ) : (
                  periodikRows.map((row, idx) => (
                    <tr key={`${row.studentId}-${row.tahun_ajaran}-${row.semester}-${idx}`} className="hover:bg-slate-50">
                      <td className="py-2 px-3 font-semibold text-slate-900 whitespace-nowrap">
                        {row.tahun_ajaran} (Sem {row.semester})
                      </td>
                      <td className="py-2 px-3 font-medium text-slate-900">{row.name}</td>
                      <td className="py-2 px-3 text-center">{row.rombel}</td>
                      <td className="py-2 px-3 text-center tabular-nums">{row.tinggi_cm}</td>
                      <td className="py-2 px-3 text-center tabular-nums">{row.berat_kg}</td>
                      <td className="py-2 px-3 text-center tabular-nums">{row.jarak_rumah_km}</td>
                      <td className="py-2 px-3 text-center tabular-nums">{row.waktu_tempuh_menit}</td>
                      <td className="py-2 px-3 text-center tabular-nums">{row.jumlah_saudara}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  const handleBuildPreview = () => {
    if (!fromRombel) return;
    setPreviewItems(buildPromotionPreview(students, fromRombel, toRombel, isGraduate));
  };

  const validPreviewCount = previewItems
    ? previewItems.filter((i) => i.action === 'Naik Kelas' || i.action === 'Lulus').length
    : 0;
  const invalidPreviewCount = previewItems
    ? previewItems.filter((i) => i.action === 'Tidak Valid').length
    : 0;

  return (
    <div className="space-y-4">
      <DapodikPageHeader
        title="Riwayat Pendidikan & Promosi Kelas"
        description="Pratinjau → Validasi → Konfirmasi kenaikan kelas atau kelulusan tanpa menghapus riwayat lama"
        icon={History}
      />

      <div className={`${DAPODIK_CARD_CLS} p-5 space-y-4`}>
        <h3 className="text-sm font-bold text-slate-900">Wizard Kenaikan Kelas / Kelulusan</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <DapodikFormField label="Rombel Asal">
            <select
              className={DAPODIK_SELECT_CLS}
              value={fromRombel}
              onChange={(e) => {
                setFromRombel(e.target.value);
                setPreviewItems(null);
              }}
            >
              <option value="">-- Pilih Rombel --</option>
              {rombels.map((r) => (
                <option key={r} value={r}>
                  {r} ({students.filter((s) => s.rombel === r).length} siswa)
                </option>
              ))}
            </select>
          </DapodikFormField>

          <DapodikFormField label="Aksi Promosi">
            <select
              className={DAPODIK_SELECT_CLS}
              value={isGraduate ? 'lulus' : 'naik'}
              onChange={(e) => {
                setIsGraduate(e.target.value === 'lulus');
                setPreviewItems(null);
              }}
            >
              <option value="naik">Naik / Pindah Kelas</option>
              <option value="lulus">Lulus (Arsip Kelulusan)</option>
            </select>
          </DapodikFormField>

          {!isGraduate && (
            <DapodikFormField label="Rombel Tujuan" hint="Contoh: 2A, 6B">
              <input
                className={DAPODIK_INPUT_CLS}
                placeholder="Misal: 2A"
                value={toRombel}
                onChange={(e) => {
                  setToRombel(e.target.value.toUpperCase());
                  setPreviewItems(null);
                }}
              />
            </DapodikFormField>
          )}

          <DapodikFormField label="Tahun Ajaran Baru">
            <input className={DAPODIK_INPUT_CLS} value={targetYear} onChange={(e) => setTargetYear(e.target.value)} />
          </DapodikFormField>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleBuildPreview}
              disabled={!fromRombel}
              className={`flex-1 ${DAPODIK_BTN_PRIMARY}`}
            >
              <Play className="w-3.5 h-3.5" /> Pratinjau
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-600">
          <label className="inline-flex items-center gap-1.5">
            Semester tujuan:
            <select
              value={targetSem}
              onChange={(e) => setTargetSem(e.target.value as '1' | '2')}
              className="px-2 py-1 rounded border border-slate-300 bg-white text-xs font-semibold"
            >
              <option value="1">1 (Ganjil)</option>
              <option value="2">2 (Genap)</option>
            </select>
          </label>
        </div>

        {previewItems && (
          <div className="space-y-3 pt-2 border-t border-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                <DapodikStatusBadge tone="emerald">
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> {validPreviewCount} siap diproses
                  </span>
                </DapodikStatusBadge>
                {invalidPreviewCount > 0 && (
                  <DapodikStatusBadge tone="rose">
                    <span className="inline-flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5" /> {invalidPreviewCount} tidak valid
                    </span>
                  </DapodikStatusBadge>
                )}
              </div>
              <button
                type="button"
                disabled={validPreviewCount === 0 || invalidPreviewCount > 0}
                onClick={() => {
                  onConfirmPromotion(previewItems, targetYear, targetSem);
                  setPreviewItems(null);
                }}
                className={DAPODIK_BTN_PRIMARY}
              >
                Konfirmasi & Simpan Riwayat ({validPreviewCount} siswa)
              </button>
            </div>
            <div className="border border-slate-200 rounded-xl overflow-x-auto max-h-64">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 font-bold sticky top-0 border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-3">NIS</th>
                    <th className="py-2 px-3">Nama Siswa</th>
                    <th className="py-2 px-3 text-center">Dari</th>
                    <th className="py-2 px-3 text-center">Ke</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3">Keterangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {previewItems.map((it) => (
                    <tr key={it.studentId}>
                      <td className="py-2 px-3 font-mono">{it.nis}</td>
                      <td className="py-2 px-3 font-semibold text-slate-900">{it.name}</td>
                      <td className="py-2 px-3 text-center">{it.fromRombel}</td>
                      <td className="py-2 px-3 text-center font-bold">{it.toRombel}</td>
                      <td className="py-2 px-3">
                        <DapodikStatusBadge
                          tone={
                            it.action === 'Tidak Valid'
                              ? 'rose'
                              : it.action === 'Tetap'
                                ? 'neutral'
                                : 'emerald'
                          }
                        >
                          {it.action}
                        </DapodikStatusBadge>
                      </td>
                      <td className="py-2 px-3 text-slate-600">{it.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <div className={`${DAPODIK_CARD_CLS} overflow-hidden`}>
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
          <h3 className="text-sm font-bold text-slate-900">Arsip Riwayat Pendidikan Siswa ({historyRows.length})</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3">Tanggal</th>
                <th className="py-2.5 px-3">Siswa</th>
                <th className="py-2.5 px-3">Jenis</th>
                <th className="py-2.5 px-3">Perubahan</th>
                <th className="py-2.5 px-3">Periode</th>
                <th className="py-2.5 px-3">Keterangan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {historyRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    Belum ada riwayat kenaikan kelas, perpindahan, atau kelulusan.
                  </td>
                </tr>
              ) : (
                historyRows.map((h) => (
                  <tr key={h.id}>
                    <td className="py-2 px-3 font-mono text-[11px]">{h.tanggal}</td>
                    <td className="py-2 px-3 font-semibold text-slate-900">{h.studentName}</td>
                    <td className="py-2 px-3">
                      <DapodikStatusBadge tone="sky">{h.jenis}</DapodikStatusBadge>
                    </td>
                    <td className="py-2 px-3 font-medium">
                      {h.dari} → <strong>{h.ke}</strong>
                    </td>
                    <td className="py-2 px-3 text-slate-600">{h.tahun_ajaran} (Sem {h.semester})</td>
                    <td className="py-2 px-3 text-slate-600">{h.keterangan}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
