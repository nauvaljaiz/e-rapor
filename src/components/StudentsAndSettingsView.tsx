import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Download, FileSpreadsheet, Plus, RotateCcw, Save, SlidersHorizontal, Trash2, Upload } from 'lucide-react';
import type {
  Gender,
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
  normalizeRombelLabel,
  parseAttendanceCsv,
  sortStudentsAlphabetically,
} from '../utils/grading';
import {
  downloadStudentsXlsxTemplate,
  parseStudentsWorkbookBuffer,
  type ParsedXlsxImportResult,
} from '../utils/xlsxImport';
import { notifyError, notifySuccess } from '../utils/notifications';

interface StudentsAndSettingsViewProps {
  students: Student[];
  subjects: SubjectInfo[];
  visibleSubjects?: SubjectInfo[];
  config: GradingConfig;
  school: SchoolProfile;
  selectedRombel: RombelId;
  onChangeRombel: (rombel: RombelId) => void;
  onAddStudent: (student: Student, initialAttendance?: { sakit: number; ijin: number; alfa: number }) => void;
  onDeleteStudent: (studentId: string) => void;
  onImportCsvRows: (
    rombel: RombelId,
    rows: ReturnType<typeof parseAttendanceCsv>,
  ) => void;
  onImportXlsxStudents: (students: Student[], mode: 'replace' | 'merge') => void;
  onUpdateConfig: (next: GradingConfig) => void;
  onUpdateSchool: (next: SchoolProfile) => void;
  onOpenSubjectModal: () => void;
  onResetDemoData: () => void;
  isAdmin?: boolean;
  currentUserUid?: string;
  currentUserEmail?: string | null;
  currentMember?: SchoolMemberRecord | null;
  isSyncingCloud?: boolean;
  onSyncCloud?: () => void;
}

export const StudentsAndSettingsView: React.FC<StudentsAndSettingsViewProps> = ({
  students,
  subjects,
  visibleSubjects,
  config,
  school,
  selectedRombel,
  onChangeRombel,
  onAddStudent,
  onDeleteStudent,
  onImportCsvRows,
  onImportXlsxStudents,
  onUpdateConfig,
  onUpdateSchool,
  onOpenSubjectModal,
  onResetDemoData,
  isAdmin = true,
  currentUserUid,
  currentUserEmail,
  currentMember,
  isSyncingCloud = false,
  onSyncCloud,
}) => {
  const [nis, setNis] = useState('');
  const [name, setName] = useState('');
  const [gender, setGender] = useState<Gender>('L');
  const [manualRombel, setManualRombel] = useState<string>(selectedRombel || '1A');
  const [formError, setFormError] = useState<string | null>(null);
  const [csvText, setCsvText] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [xlsxPreview, setXlsxPreview] = useState<ParsedXlsxImportResult | null>(null);
  const [xlsxFileName, setXlsxFileName] = useState<string>('');
  const [xlsxMode, setXlsxMode] = useState<'replace' | 'merge'>('replace');
  const [confirmClearLocal, setConfirmClearLocal] = useState(false);
  const [pendingDeleteStudent, setPendingDeleteStudent] = useState<Student | null>(null);
  const [configDraft, setConfigDraft] = useState<GradingConfig>(config);
  const [schoolDraft, setSchoolDraft] = useState<SchoolProfile>(school);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [settingsStatus, setSettingsStatus] = useState<string | null>(null);
  const [confirmSaveSettings, setConfirmSaveSettings] = useState(false);
  const xlsxInputRef = useRef<HTMLInputElement | null>(null);
  const displayedSubjects = isAdmin ? subjects : visibleSubjects || [];

  useEffect(() => {
    setConfigDraft(config);
  }, [config]);

  useEffect(() => {
    setSchoolDraft(school);
  }, [school]);

  useEffect(() => {
    if (selectedRombel) {
      setManualRombel(selectedRombel);
    }
  }, [selectedRombel]);

  const schoolRombels = useMemo(() => getSchoolRombelsFromStudents(students), [students]);

  const assignedRombels = useMemo(() => {
    if (schoolRombels.length > 0) return schoolRombels;
    return getAssignedRombels(subjects, schoolRombels);
  }, [subjects, schoolRombels]);

  const classStudents = useMemo(
    () =>
      selectedRombel
        ? sortStudentsAlphabetically(students.filter((s) => s.rombel === selectedRombel))
        : [],
    [students, selectedRombel],
  );

  const showFormError = (msg: string) => {
    setFormError(msg);
    notifyError(msg);
  };

  const showStatus = (msg: string) => {
    setStatusMessage(msg);
    notifySuccess(msg);
  };

  const showSettingsError = (msg: string) => {
    setSettingsError(msg);
    notifyError(msg);
  };

  const showSettingsStatus = (msg: string) => {
    setSettingsStatus(msg);
    notifySuccess(msg);
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNis = nis.trim();
    const cleanName = name.trim().toUpperCase();
    const targetRombel = normalizeRombelLabel(manualRombel) || selectedRombel;
    if (!cleanNis || !cleanName) {
      showFormError('Nomor Induk (NIS) dan Nama Murid wajib diisi.');
      return;
    }
    if (!targetRombel) {
      showFormError('Rombel kelas wajib diisi (contoh: 1A, 1E, 4B).');
      return;
    }
    if (!/^[a-zA-Z0-9_\-]+$/.test(cleanNis)) {
      showFormError('Nomor Induk hanya boleh berisi huruf, angka, atau tanda hubung.');
      return;
    }
    if (students.some((s) => s.nis === cleanNis && s.rombel === targetRombel)) {
      showFormError(`NIS ${cleanNis} sudah terdaftar di Rombel ${targetRombel}.`);
      return;
    }

    setFormError(null);
    const newStudent: Student = {
      id: `${targetRombel}_${cleanNis}_${Date.now()}`,
      nis: cleanNis,
      name: cleanName,
      gender,
      rombel: targetRombel,
    };
    onAddStudent(newStudent);
    setNis('');
    setName('');
    showStatus(`Murid ${cleanName} ditambahkan ke Rombel ${targetRombel}.`);
  };

  const handleCsvImport = () => {
    const parsed = parseAttendanceCsv(csvText);
    if (parsed.length === 0) {
      showFormError(
        'Format CSV tidak terbaca. Pastikan kolom mengikuti urutan: No, Nomor Induk, Nama Murid, JK, S, I, A.',
      );
      return;
    }
    setFormError(null);
    onImportCsvRows(selectedRombel, parsed);
    setCsvText('');
    showStatus(
      `${parsed.length} data murid dan kehadiran berhasil diimpor ke Rombel ${selectedRombel}.`,
    );
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCsvText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleXlsxFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buffer = await file.arrayBuffer();
      const parsed = parseStudentsWorkbookBuffer(buffer);
      if (parsed.students.length === 0) {
        setXlsxPreview(null);
        setXlsxFileName('');
        showFormError(
          'Tidak ada data siswa yang terbaca dari file Excel. Pastikan terdapat kolom: no, NIK, Nama Siswa, JK, dan rombel kelas.',
        );
        return;
      }
      setFormError(null);
      setXlsxFileName(file.name);
      setXlsxPreview(parsed);
    } catch {
      setXlsxPreview(null);
      setXlsxFileName('');
      showFormError('File Excel (.xlsx) gagal dibaca. Pastikan format file valid dan tidak terproteksi.');
    }
  };

  const handleConfirmXlsxImport = () => {
    if (!xlsxPreview || xlsxPreview.students.length === 0) return;
    onImportXlsxStudents(xlsxPreview.students, xlsxMode);
    showStatus(
      `${xlsxPreview.students.length} siswa dari ${xlsxPreview.rombels.length} rombel (${xlsxPreview.rombels.join(', ')}) berhasil diimpor dan rombel otomatis disesuaikan.`,
    );
    setFormError(null);
    setXlsxPreview(null);
    setXlsxFileName('');
    if (xlsxInputRef.current) {
      xlsxInputRef.current.value = '';
    }
  };

  const handleCancelXlsxPreview = () => {
    setXlsxPreview(null);
    setXlsxFileName('');
    if (xlsxInputRef.current) {
      xlsxInputRef.current.value = '';
    }
  };

  const handleDownloadXlsxTemplate = () => {
    const filename = downloadStudentsXlsxTemplate();
    showStatus(`Template ${filename} berhasil diunduh.`);
  };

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

  const handleRequestSaveSettings = () => {
    setSettingsStatus(null);
    if (!Number.isInteger(configDraft.hariEfektif) || configDraft.hariEfektif < 1 || configDraft.hariEfektif > 365) {
      showSettingsError('Jumlah Hari Efektif harus antara 1 sampai 365 hari.');
      return;
    }
    if (
      configDraft.potonganSakit < 0 || configDraft.potonganSakit > 20 ||
      configDraft.potonganIjin < 0 || configDraft.potonganIjin > 20 ||
      configDraft.potonganAlfa < 0 || configDraft.potonganAlfa > 20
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

  const handleConfirmSaveSettings = () => {
    onUpdateConfig(configDraft);
    onUpdateSchool({
      ...schoolDraft,
      schoolName: schoolDraft.schoolName.trim(),
      academicYear: schoolDraft.academicYear.trim(),
    });
    setConfirmSaveSettings(false);
    setSettingsError(null);
    showSettingsStatus('Pengaturan penilaian dan identitas sekolah berhasil divalidasi & disimpan.');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Kolom Kiri: Manajemen Murid & Impor Excel XLSX / CSV */}
      <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {schoolRombels.length > 0
                ? `Data Murid per Rombel (${schoolRombels[0]}–${schoolRombels[schoolRombels.length - 1]})`
                : 'Data Murid per Rombel'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {students.length > 0
                ? `Total ${students.length} siswa aktif di ${schoolRombels.length} rombel · Menampilkan Kelas ${selectedRombel}`
                : 'Belum ada data siswa aktif. Impor file Excel (.XLSX) atau tambahkan siswa secara manual.'}
            </p>
          </div>
          <div className="w-40">
            <label htmlFor="manage-rombel" className="sr-only">
              Pilih Rombel
            </label>
            <select
              id="manage-rombel"
              value={selectedRombel}
              disabled={assignedRombels.length === 0}
              onChange={(e) => onChangeRombel(e.target.value as RombelId)}
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700 disabled:bg-slate-100 disabled:text-slate-400"
            >
              {assignedRombels.length === 0 ? (
                <option value="">Belum ada rombel</option>
              ) : (
                assignedRombels.map((r) => (
                  <option key={r} value={r}>
                    Kelas {r}
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        {statusMessage && (
          <div
            role="status"
            className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-3.5 py-2.5 rounded-lg text-xs font-medium"
          >
            {statusMessage}
          </div>
        )}

        {formError && (
          <div
            role="alert"
            className="bg-rose-50 border border-rose-200 text-rose-900 px-3.5 py-2.5 rounded-lg text-xs font-medium"
          >
            {formError}
          </div>
        )}

        {/* Impor Seluruh Data Siswa Excel (.xlsx) — Khusus Admin */}
        {isAdmin ? (
          <div className="border border-sky-200 bg-sky-50/40 rounded-xl p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-sky-800 text-white flex items-center justify-center shrink-0 mt-0.5">
                <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Impor Seluruh Data Siswa (Excel .XLSX)
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Kolom: <span className="font-mono font-medium">no</span>,{' '}
                  <span className="font-mono font-medium">NIK</span>,{' '}
                  <span className="font-mono font-medium">Nama Siswa</span>,{' '}
                  <span className="font-mono font-medium">JK</span>,{' '}
                  <span className="font-mono font-medium">rombel kelas</span>. Daftar rombel langsung menyesuaikan isi file.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleDownloadXlsxTemplate}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Template XLSX
              </button>
              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900 cursor-pointer whitespace-nowrap">
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                Pilih File XLSX
                <input
                  ref={xlsxInputRef}
                  id="xlsx-student-upload"
                  type="file"
                  accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                  onChange={handleXlsxFileChange}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          {xlsxPreview && (
            <div
              data-testid="xlsx-import-preview"
              className="bg-white border border-sky-200 rounded-lg p-3.5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="font-semibold text-slate-900">
                  Pratinjau: {xlsxFileName} ({xlsxPreview.students.length} siswa · {xlsxPreview.rombels.length} rombel)
                </div>
                {xlsxPreview.skippedCount > 0 && (
                  <span className="text-amber-700 font-medium">
                    {xlsxPreview.skippedCount} baris tanpa rombel dilewati
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                {xlsxPreview.rombels.map((r) => (
                  <div
                    key={r}
                    className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded flex items-center justify-between gap-2"
                  >
                    <span className="font-semibold text-slate-800">Kelas {r}</span>
                    <span className="font-mono tabular-nums text-sky-800 font-medium">
                      {xlsxPreview.countsByRombel[r] || 0} siswa
                    </span>
                  </div>
                ))}
              </div>

              <div className="border border-slate-200 rounded-lg overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead className="bg-slate-100 border-b border-slate-200 text-slate-700">
                    <tr>
                      <th className="px-2.5 py-1.5 text-center w-10">No</th>
                      <th className="px-2.5 py-1.5 text-left">NIK / NIS</th>
                      <th className="px-2.5 py-1.5 text-left">Nama Siswa</th>
                      <th className="px-2.5 py-1.5 text-center w-12">JK</th>
                      <th className="px-2.5 py-1.5 text-left">Rombel Kelas</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {xlsxPreview.students.slice(0, 5).map((st, idx) => (
                      <tr key={st.id}>
                        <td className="px-2.5 py-1.5 text-center font-mono text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="px-2.5 py-1.5 font-mono text-slate-700 whitespace-nowrap">
                          {st.nik ? `${st.nik} / ${st.nis}` : st.nis}
                        </td>
                        <td className="px-2.5 py-1.5 font-medium text-slate-900">{st.name}</td>
                        <td className="px-2.5 py-1.5 text-center text-slate-700">{st.gender}</td>
                        <td className="px-2.5 py-1.5 font-semibold text-sky-900 whitespace-nowrap">
                          Kelas {st.rombel}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <div className="flex flex-col sm:flex-row gap-3 text-xs text-slate-700">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="xlsx-import-mode"
                      checked={xlsxMode === 'replace'}
                      onChange={() => setXlsxMode('replace')}
                    />
                    <span>Ganti seluruh data siswa &amp; sesuaikan rombel</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="xlsx-import-mode"
                      checked={xlsxMode === 'merge'}
                      onChange={() => setXlsxMode('merge')}
                    />
                    <span>Gabung dengan data siswa saat ini</span>
                  </label>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleCancelXlsxPreview}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    data-testid="confirm-xlsx-import"
                    onClick={handleConfirmXlsxImport}
                    className="px-3.5 py-1.5 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900"
                  >
                    Terapkan Impor ({xlsxPreview.students.length} Siswa)
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
        ) : (
          <div className="border border-sky-200 bg-sky-50/40 rounded-xl px-4 py-3 text-xs text-sky-950">
            Data seluruh siswa sekolah tersinkron otomatis dari Admin ({students.length} siswa aktif). Pengelolaan impor/hapus data siswa dan pengaturan sekolah hanya dapat diubah oleh Admin.
          </div>
        )}

        {/* Form Tambah Siswa — Khusus Admin */}
        {isAdmin && (
        <form
          onSubmit={handleAddSubmit}
          className="border-y border-slate-200 bg-slate-50/70 -mx-5 px-5 py-4 space-y-3"
        >
          <div className="text-xs font-semibold text-slate-800">
            Tambah Murid Baru
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="new-rombel" className="block text-xs text-slate-600 mb-1">
                Rombel
              </label>
              <input
                id="new-rombel"
                type="text"
                value={manualRombel}
                onChange={(e) => setManualRombel(e.target.value.toUpperCase())}
                placeholder="1A"
                maxLength={10}
                className="w-full h-9 px-2.5 text-sm font-mono uppercase bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
              />
            </div>
            <div className="sm:col-span-3">
              <label htmlFor="new-nis" className="block text-xs text-slate-600 mb-1">
                Nomor Induk
              </label>
              <input
                id="new-nis"
                type="text"
                value={nis}
                onChange={(e) => setNis(e.target.value)}
                placeholder="262701001"
                className="w-full h-9 px-3 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
              />
            </div>
            <div className="sm:col-span-3">
              <label htmlFor="new-name" className="block text-xs text-slate-600 mb-1">
                Nama Lengkap Murid
              </label>
              <input
                id="new-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="NAMA SISWA"
                className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="new-jk" className="block text-xs text-slate-600 mb-1">
                JK
              </label>
              <select
                id="new-jk"
                value={gender}
                onChange={(e) => setGender(e.target.value as Gender)}
                className="w-full h-9 px-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
              >
                <option value="L">L</option>
                <option value="P">P</option>
              </select>
            </div>
            <div className="sm:col-span-2 flex items-end">
              <button
                type="submit"
                className="w-full h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900 whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                Tambah
              </button>
            </div>
          </div>
        </form>
        )}

        {/* Tabel Daftar Siswa Rombel */}
        <div className="border border-slate-200 rounded-lg overflow-hidden max-h-[340px] overflow-y-auto">
          <table className="w-full border-collapse text-xs">
            <thead className="bg-slate-100 border-b border-slate-200 sticky top-0">
              <tr>
                <th className="px-3 py-2 text-center w-10">No</th>
                <th className="px-3 py-2 text-left">NIK / Nomor Induk</th>
                <th className="px-3 py-2 text-left">Nama Murid</th>
                <th className="px-3 py-2 text-center w-12">JK</th>
                <th className="px-3 py-2 text-right w-16">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {classStudents.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                    {selectedRombel
                      ? `Belum ada siswa di Kelas ${selectedRombel}.`
                      : 'Belum ada data siswa. Impor file Excel (.XLSX) atau tambahkan siswa baru di atas.'}
                  </td>
                </tr>
              ) : (
                classStudents.map((student, idx) => (
                  <tr key={student.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2 text-center font-mono tabular-nums text-slate-500">
                      {idx + 1}
                    </td>
                    <td className="px-3 py-2 font-mono tabular-nums text-slate-700">
                      {student.nik ? `${student.nik} / ${student.nis}` : student.nis}
                    </td>
                    <td className="px-3 py-2 font-medium text-slate-900">{student.name}</td>
                    <td className="px-3 py-2 text-center text-slate-600">{student.gender}</td>
                    <td className="px-3 py-2 text-right">
                      {isAdmin ? (
                        <button
                          type="button"
                          onClick={() => setPendingDeleteStudent(student)}
                          aria-label={`Hapus ${student.name}`}
                          className="inline-flex items-center justify-center p-1.5 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {pendingDeleteStudent && isAdmin && (
          <div
            role="alertdialog"
            aria-label="Konfirmasi Hapus Siswa"
            className="bg-rose-50 border border-rose-300 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
          >
            <div className="text-rose-950">
              Yakin ingin menghapus siswa <span className="font-bold">{pendingDeleteStudent.name}</span> (NIS {pendingDeleteStudent.nis} · Kelas {pendingDeleteStudent.rombel})? Data yang dihapus tidak dapat dikembalikan.
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setPendingDeleteStudent(null)}
                className="px-3 py-1.5 font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = pendingDeleteStudent;
                  setPendingDeleteStudent(null);
                  onDeleteStudent(target.id);
                  showStatus(`Siswa ${target.name} (${target.rombel}) berhasil dihapus.`);
                }}
                className="px-3 py-1.5 font-medium text-white bg-rose-700 rounded-lg hover:bg-rose-800"
              >
                Ya, Hapus Siswa
              </button>
            </div>
          </div>
        )}

        {/* Impor CSV Sesuai Format Spreadsheet — Khusus Admin */}
        {isAdmin && (
        <div className="pt-4 border-t border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Impor Daftar Murid & Absensi CSV
              </h3>
              <p className="text-xs text-slate-500">
                Mendukung format langsung spreadsheet: No, Nomor Induk, Nama Murid, JK, S, I, A
              </p>
            </div>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer">
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              Pilih File CSV
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileUpload}
                className="sr-only"
              />
            </label>
          </div>
          <textarea
            rows={4}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder="Tempel isi CSV (misal: 1,262701001,NAMA SISWA,L,0,0,0)..."
            aria-label="Konten CSV untuk impor"
            className="w-full p-3 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
          />
          <button
            type="button"
            onClick={handleCsvImport}
            disabled={!csvText.trim() || !selectedRombel}
            className="px-4 py-2 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900 disabled:opacity-50"
          >
            {selectedRombel ? `Impor ke Kelas ${selectedRombel}` : 'Pilih / Buat Rombel Terlebih Dahulu'}
          </button>
        </div>
        )}
      </section>

      {/* Kolom Kanan: Sinkronisasi Cloud, Mata Pelajaran, Rumus Penilaian & Profil Sekolah */}
      <section className="lg:col-span-5 space-y-5">
        {currentUserUid && (
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Status Akun &amp; Sinkronisasi Sekolah
                </h2>
                <p className="text-slate-500 mt-0.5">
                  Akun: <span className="font-medium text-slate-800">{currentUserEmail || currentUserUid}</span>
                  {' · '}
                  {isAdmin ? 'Admin Sekolah (Akses Penuh)' : 'Guru (Otomatis Tersinkron ke 1 Sekolah)'}
                </p>
              </div>
              {onSyncCloud && (
                <button
                  type="button"
                  disabled={isSyncingCloud}
                  onClick={onSyncCloud}
                  className="px-3 py-1.5 text-xs font-medium text-sky-900 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 disabled:opacity-50 whitespace-nowrap"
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
                  <p className="text-amber-800">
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
                  <p className="text-[11px] text-slate-600">
                    Batas kelas: <span className="font-mono font-semibold">{currentMember.assignedRombels.join(', ')}</span>
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-sky-50 border border-sky-200 text-sky-800 flex items-center justify-center shrink-0">
                <BookOpen className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {isAdmin ? 'Mata Pelajaran, Kelas, TP & SLM' : 'Mata Pelajaran Tanggung Jawab Anda'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {displayedSubjects.length} mata pelajaran aktif {isAdmin ? 'dengan konfigurasi kelas, jumlah TP & SLM berbeda tiap mapel.' : 'yang dapat Anda lihat & nilai.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenSubjectModal}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900 whitespace-nowrap shrink-0"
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
                <div key={sub.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 truncate">
                      {sub.code} — {sub.name}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      Guru: {sub.teacherName?.trim() || 'Belum diisi'} · {formatSubjectRombelsSummary(sub, schoolRombels)}
                    </div>
                  </div>
                  <div className="font-mono text-[11px] font-semibold text-sky-900 shrink-0">
                    {formatSubjectTpSlmSummary(sub)}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Tabel 1: Rumus Absensi & Kehadiran */}
        <fieldset disabled={!isAdmin} className="space-y-5 border-0 p-0 m-0 min-w-0">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Rumus Absensi &amp; Kehadiran
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Hadir = Hari Efektif - (Sakit + Ijin + Alfa) · Nilai Kehadiran = 100 - Total Potongan.
            </p>
          </div>

          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <table className="w-full border-collapse text-xs">
              <thead className="bg-slate-100 border-b border-slate-200 text-slate-700">
                <tr>
                  <th className="px-3 py-2 text-left font-semibold">Komponen Absensi</th>
                  <th className="px-3 py-2 text-center font-semibold w-28">Pengaturan</th>
                  <th className="px-3 py-2 text-left font-semibold w-32">Satuan</th>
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
        </div>

        {/* Tabel 2: Bobot Nilai Akhir Rapor */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Bobot Nilai Akhir Rapor
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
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

          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <table className="w-full border-collapse text-xs">
              <thead className="bg-slate-100 border-b border-slate-200 text-slate-700">
                <tr>
                  <th className="px-3 py-2 text-left font-semibold">Komponen Penilaian</th>
                  <th className="px-3 py-2 text-center font-semibold w-28">Bobot / Nilai</th>
                  <th className="px-3 py-2 text-left font-semibold w-32">Satuan</th>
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
                    {totalBobot === 100
                      ? 'Seimbang (100%)'
                      : 'Dinormalisasi otomatis'}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        {/* Profil Sekolah & Wali Kelas */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
          <h2 className="text-base font-semibold text-slate-900">
            Identitas Sekolah & Tanda Tangan Rapor
          </h2>
          <div>
            <label htmlFor="sch-name" className="block font-medium text-slate-700 mb-1">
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
              className="w-full h-9 px-3 bg-white border border-slate-300 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="sch-npsn" className="block font-medium text-slate-700 mb-1">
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
                className="w-full h-9 px-3 font-mono bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="sch-year" className="block font-medium text-slate-700 mb-1">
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
                className="w-full h-9 px-3 font-mono bg-white border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label htmlFor="sch-addr" className="block font-medium text-slate-700 mb-1">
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
              className="w-full h-9 px-3 bg-white border border-slate-300 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="sch-head" className="block font-medium text-slate-700 mb-1">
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
                className="w-full h-9 px-3 bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="sch-nip" className="block font-medium text-slate-700 mb-1">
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
                className="w-full h-9 px-3 font-mono bg-white border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="sch-date" className="block font-medium text-slate-700 mb-1">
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
                className="w-full h-9 px-3 bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="sch-wali" className="block font-medium text-slate-700 mb-1">
                {selectedRombel ? `Wali Kelas ${selectedRombel}` : 'Wali Kelas'}
              </label>
              <input
                id="sch-wali"
                type="text"
                disabled={!selectedRombel}
                value={selectedRombel ? schoolDraft.homeroomTeachers[selectedRombel] || '' : ''}
                placeholder={selectedRombel ? `Nama wali kelas ${selectedRombel}` : 'Pilih rombel dahulu'}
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
                className="w-full h-9 px-3 bg-white border border-slate-300 rounded-lg disabled:bg-slate-100"
              />
            </div>
          </div>

          {isAdmin && (
            <div className="pt-3 border-t border-slate-200 space-y-2.5">
              {settingsError && (
                <div role="alert" className="bg-rose-50 border border-rose-200 text-rose-900 px-3 py-2 rounded-lg font-medium">
                  {settingsError}
                </div>
              )}
              {settingsStatus && (
                <div role="status" className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-3 py-2 rounded-lg font-medium">
                  {settingsStatus}
                </div>
              )}
              {confirmSaveSettings ? (
                <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-emerald-950">
                    Validasi berhasil. Simpan perubahan pengaturan &amp; profil sekolah?
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmSaveSettings(false)}
                      className="px-3 py-1.5 font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmSaveSettings}
                      className="px-3 py-1.5 font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
                    >
                      Ya, Simpan Pengaturan
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={!isSettingsDirty}
                    onClick={handleRequestSaveSettings}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50 transition-colors"
                  >
                    <Save className="w-3.5 h-3.5" aria-hidden="true" />
                    Simpan Pengaturan &amp; Profil Sekolah
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <span className="text-slate-500">Kosongkan cache data lokal di perangkat ini</span>
            {confirmClearLocal ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmClearLocal(false)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmClearLocal(false);
                    onResetDemoData();
                    showStatus('Seluruh data lokal pada perangkat ini telah dikosongkan.');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-rose-700 rounded-lg hover:bg-rose-800"
                >
                  Ya, Kosongkan
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClearLocal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Kosongkan Data Lokal
              </button>
            )}
          </div>
        </div>
        </fieldset>
      </section>
    </div>
  );
};
