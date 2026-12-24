import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Download, FileSpreadsheet, Pencil, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import { ConfirmModal } from '../../shared/components/ConfirmModal';
import {
  AnimatedBanner,
  AnimatedCard,
  AnimatedCollapse,
  AnimatedSection,
  BTN_PRIMARY,
  BTN_SECONDARY,
  PageHeader,
  ReferenceCodeAutoField,
  ReferenceCodeBadge,
  StatusBadge,
} from '../../shared/components';
import type {
  Gender,
  GradingConfig,
  RombelId,
  SchoolProfile,
  Semester,
  Student,
  StudentRaporNote,
  StudentSubjectGrade,
  SubjectInfo,
} from '../../types/rapor';
import {
  getAssignedRombels,
  getEffectiveSchoolRombels,
  normalizeRombelLabel,
  parseAttendanceCsv,
  sortStudentsAlphabetically,
} from '../../utils/grading';
import {
  downloadStudentsXlsxTemplate,
  parseStudentsWorkbookBuffer,
  type ParsedXlsxImportResult,
} from '../../utils/xlsxImport';
import { downloadAllStudentsRecapXlsx } from '../../utils/xlsxExport';
import { notifyError, notifySuccess } from '../../utils/notifications';
import { formatStudentName } from '../../utils/teacherName';

interface StudentsViewProps {
  students: Student[];
  subjects: SubjectInfo[];
  visibleSubjects?: SubjectInfo[];
  grades: Record<string, StudentSubjectGrade>;
  notes: Record<string, StudentRaporNote>;
  selectedSemester: Semester;
  config: GradingConfig;
  school: SchoolProfile;
  selectedRombel: RombelId;
  onChangeRombel: (rombel: RombelId) => void;
  onAddStudent: (
    student: Student,
    initialAttendance?: { sakit: number; ijin: number; alfa: number },
  ) => void;
  onUpdateStudent?: (student: Student) => void;
  onDeleteStudent: (studentId: string) => void;
  onImportCsvRows: (
    rombel: RombelId,
    rows: ReturnType<typeof parseAttendanceCsv>,
  ) => void;
  onImportXlsxStudents: (students: Student[], mode: 'replace' | 'merge') => void;
  isAdmin?: boolean;
}

export const StudentsView: React.FC<StudentsViewProps> = ({
  students,
  subjects,
  visibleSubjects,
  grades,
  notes,
  selectedSemester,
  config,
  school,
  selectedRombel,
  onChangeRombel,
  onAddStudent,
  onUpdateStudent,
  onDeleteStudent,
  onImportCsvRows,
  onImportXlsxStudents,
  isAdmin = true,
}) => {
  const [nis, setNis] = useState('');
  const [name, setName] = useState('');
  const [gender, setGender] = useState<Gender>('L');
  const [manualRombel, setManualRombel] = useState<string>(selectedRombel || '1A');
  const [searchQuery, setSearchQuery] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [csvText, setCsvText] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [xlsxPreview, setXlsxPreview] = useState<ParsedXlsxImportResult | null>(null);
  const [xlsxFileName, setXlsxFileName] = useState<string>('');
  const [xlsxMode, setXlsxMode] = useState<'replace' | 'merge'>('replace');
  const [pendingDeleteStudent, setPendingDeleteStudent] = useState<Student | null>(null);
  const [pendingUpdateStudent, setPendingUpdateStudent] = useState<Student | null>(null);
  const [confirmXlsxImportOpen, setConfirmXlsxImportOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [editNis, setEditNis] = useState('');
  const [editNik, setEditNik] = useState('');
  const [editName, setEditName] = useState('');
  const [editGender, setEditGender] = useState<Gender>('L');
  const [editRombel, setEditRombel] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const xlsxInputRef = useRef<HTMLInputElement | null>(null);

  const displayedSubjects = isAdmin ? subjects : visibleSubjects || [];

  useEffect(() => {
    if (selectedRombel) {
      setManualRombel(selectedRombel);
    }
  }, [selectedRombel]);

  const schoolRombels = useMemo(
    () => getEffectiveSchoolRombels(students, school),
    [students, school],
  );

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

  const filteredClassStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return classStudents;
    return classStudents.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.nis.toLowerCase().includes(q) ||
        Boolean(s.nik && s.nik.toLowerCase().includes(q)) ||
        Boolean(s.referenceCode && s.referenceCode.toLowerCase().includes(q)),
    );
  }, [classStudents, searchQuery]);

  const showFormError = (msg: string) => {
    setFormError(msg);
    notifyError(msg);
  };

  const showEditError = (msg: string) => {
    setEditError(msg);
    notifyError(msg);
  };

  const showStatus = (msg: string) => {
    setStatusMessage(msg);
    notifySuccess(msg);
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNis = nis.trim();
    const cleanName = formatStudentName(name);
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

  const handleStartEditStudent = (student: Student) => {
    setPendingDeleteStudent(null);
    setFormError(null);
    setEditError(null);
    setEditingStudent(student);
    setEditNis(student.nis);
    setEditNik(student.nik || '');
    setEditName(student.name);
    setEditGender(student.gender);
    setEditRombel(student.rombel);
  };

  const handleCancelEditStudent = () => {
    setEditingStudent(null);
    setEditError(null);
  };

  const handleSaveEditStudent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudent || !onUpdateStudent) return;
    const cleanNis = editNis.trim();
    const cleanNik = editNik.trim();
    const cleanName = formatStudentName(editName);
    const targetRombel = normalizeRombelLabel(editRombel);

    if (!cleanNis || !cleanName) {
      showEditError('Nomor Induk (NIS) dan Nama Murid wajib diisi.');
      return;
    }
    if (!/^[a-zA-Z0-9_\-]+$/.test(cleanNis)) {
      showEditError('Nomor Induk hanya boleh berisi huruf, angka, atau tanda hubung.');
      return;
    }
    if (!targetRombel) {
      showEditError('Rombel kelas wajib valid (contoh: 1A, 2B, 4A).');
      return;
    }
    if (
      students.some(
        (s) => s.id !== editingStudent.id && s.rombel === targetRombel && s.nis === cleanNis,
      )
    ) {
      showEditError(`NIS ${cleanNis} sudah digunakan siswa lain di Kelas ${targetRombel}.`);
      return;
    }

    const updatedStudent: Student = {
      id: editingStudent.id,
      nis: cleanNis,
      nik: cleanNik || '',
      name: cleanName,
      gender: editGender,
      rombel: targetRombel,
    };

    setEditError(null);
    setPendingUpdateStudent(updatedStudent);
  };

  const handleConfirmUpdateStudent = () => {
    if (!pendingUpdateStudent || !onUpdateStudent) return;
    onUpdateStudent(pendingUpdateStudent);
    showStatus(
      `Data murid ${pendingUpdateStudent.name} (${pendingUpdateStudent.rombel}) berhasil diperbarui.`,
    );
    setPendingUpdateStudent(null);
    setEditingStudent(null);
    setEditError(null);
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
      showFormError(
        'File Excel (.xlsx) gagal dibaca. Pastikan format file valid dan tidak terproteksi.',
      );
    }
  };

  const handleConfirmXlsxImport = () => {
    if (!xlsxPreview || xlsxPreview.students.length === 0) return;
    onImportXlsxStudents(xlsxPreview.students, xlsxMode);
    showStatus(
      `${xlsxPreview.students.length} siswa dari ${xlsxPreview.rombels.length} rombel (${xlsxPreview.rombels.join(', ')}) berhasil diimpor dan rombel otomatis disesuaikan.`,
    );
    setConfirmXlsxImportOpen(false);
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

  const handleExportAllRecapExcel = () => {
    if (students.length === 0) return;
    const result = downloadAllStudentsRecapXlsx({
      students,
      subjects: displayedSubjects,
      grades,
      notes,
      config,
      school,
      semester: selectedSemester,
    });
    setFormError(null);
    showStatus(
      `Berhasil mengekspor rekapitulasi nilai ${result.studentCount} siswa (${result.rombelCount} rombel) ke ${result.filename}`,
    );
  };

  if (!isAdmin) {
    return (
      <div
        data-testid="students-admin-only"
        className="bg-white border border-amber-200 rounded-xl px-5 py-8 text-center space-y-2"
      >
        <h2 className="text-base font-semibold text-slate-900">
          Akses Halaman Siswa Dibatasi
        </h2>
        <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
          Halaman pengelolaan data siswa hanya dapat diakses oleh akun Admin Sekolah. Silakan
          hubungi Admin Sekolah jika terdapat perubahan data siswa, atau gunakan menu Rapor PDF
          untuk mengunduh Rekap Excel nilai.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="students-view">
      <PageHeader
        title="Daftar & Impor Peserta Didik"
        description="Kelola daftar siswa aktif per rombel, tambah atau perbarui biodata cepat, serta impor massal melalui Excel (.xlsx) atau CSV."
        meta={
          <>
            <StatusBadge tone="sky">Admin Sekolah</StatusBadge>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="tabular-nums font-medium text-slate-700">{students.length} Siswa Aktif</span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="tabular-nums">{schoolRombels.length} Rombel</span>
            {selectedRombel && (
              <>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <span>Menampilkan Kelas {selectedRombel}</span>
              </>
            )}
          </>
        }
        actions={
          <>
            <button
              type="button"
              onClick={handleDownloadXlsxTemplate}
              className={BTN_SECONDARY}
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Template Excel</span>
            </button>
            <button
              type="button"
              onClick={handleExportAllRecapExcel}
              disabled={students.length === 0}
              className={BTN_PRIMARY}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Ekspor Rekap Excel</span>
            </button>
          </>
        }
      />

      <AnimatedBanner show={Boolean(statusMessage)} bannerKey="students-status">
        <div
          role="status"
          className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-2.5 rounded-xl text-xs font-medium"
        >
          {statusMessage}
        </div>
      </AnimatedBanner>

      <AnimatedBanner show={Boolean(formError)} bannerKey="students-error">
        <div
          role="alert"
          className="bg-rose-50 border border-rose-200 text-rose-900 px-4 py-2.5 rounded-xl text-xs font-medium"
        >
          {formError}
        </div>
      </AnimatedBanner>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        {/* Kolom Kiri: Daftar Murid per Rombel & Form Tambah Manual */}
        <AnimatedSection delay={0.04} className="lg:col-span-7 bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base sm:text-[17px] font-semibold text-slate-900 leading-snug">
                {schoolRombels.length > 0
                  ? `Data Murid per Rombel (${schoolRombels[0]}–${schoolRombels[schoolRombels.length - 1]})`
                  : 'Data Murid per Rombel'}
              </h2>
              <p className="text-xs sm:text-[13px] text-slate-500 mt-0.5 leading-relaxed">
                {students.length > 0
                  ? `Total ${students.length} siswa aktif di ${schoolRombels.length} rombel · Menampilkan Kelas ${selectedRombel}`
                  : 'Belum ada data siswa aktif. Impor file Excel (.XLSX) atau tambahkan siswa secara manual.'}
              </p>
            </div>
            <div className="w-full sm:w-40 shrink-0">
              <label htmlFor="manage-rombel" className="sr-only">
                Pilih Rombel
              </label>
              <select
                id="manage-rombel"
                value={selectedRombel}
                disabled={assignedRombels.length === 0}
                onChange={(e) => onChangeRombel(e.target.value as RombelId)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700 disabled:bg-slate-100 disabled:text-slate-400"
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

          {!isAdmin && (
            <div className="border border-sky-200 bg-sky-50/40 rounded-xl px-4 py-3 text-xs sm:text-[13px] text-sky-950 leading-relaxed">
              Data seluruh siswa sekolah tersinkron otomatis dari Admin ({students.length} siswa aktif). Pengelolaan impor dan hapus data siswa hanya dapat diubah oleh Admin.
            </div>
          )}

          {/* Form Tambah Siswa — Khusus Admin */}
          {isAdmin && (
            <form
              onSubmit={handleAddSubmit}
              className="border-y border-slate-200 bg-slate-50/70 -mx-4 sm:-mx-5 px-4 sm:px-5 py-4 space-y-3"
            >
              <div className="text-xs sm:text-[13px] font-semibold text-slate-800">Tambah Murid Baru</div>
              <div className="grid grid-cols-2 sm:grid-cols-12 gap-3">
                <div className="col-span-1 sm:col-span-2">
                  <label htmlFor="new-rombel" className="block text-xs font-medium text-slate-600 mb-1">
                    Rombel
                  </label>
                  <input
                    id="new-rombel"
                    type="text"
                    value={manualRombel}
                    onChange={(e) => setManualRombel(e.target.value.toUpperCase())}
                    placeholder="1A"
                    maxLength={10}
                    className="w-full h-10 sm:h-9 px-2.5 text-sm font-mono uppercase bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                  />
                </div>
                <div className="col-span-1 sm:col-span-3">
                  <label htmlFor="new-nis" className="block text-xs font-medium text-slate-600 mb-1">
                    Nomor Induk
                  </label>
                  <input
                    id="new-nis"
                    type="text"
                    value={nis}
                    onChange={(e) => setNis(e.target.value)}
                    placeholder="262701001"
                    className="w-full h-10 sm:h-9 px-3 text-sm font-mono bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                  />
                </div>
                <div className="col-span-2 sm:col-span-3">
                  <label htmlFor="new-name" className="block text-xs font-medium text-slate-600 mb-1">
                    Nama Lengkap Murid
                  </label>
                  <input
                    id="new-name"
                    type="text"
                    autoCapitalize="words"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    onBlur={() => {
                      const formatted = formatStudentName(name);
                      if (formatted && formatted !== name) {
                        setName(formatted);
                      }
                    }}
                    placeholder="Nama Siswa"
                    className="w-full h-10 sm:h-9 px-3 text-sm bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                  />
                </div>
                <div className="col-span-1 sm:col-span-2">
                  <label htmlFor="new-jk" className="block text-xs font-medium text-slate-600 mb-1">
                    JK
                  </label>
                  <select
                    id="new-jk"
                    value={gender}
                    onChange={(e) => setGender(e.target.value as Gender)}
                    className="w-full h-10 sm:h-9 px-2.5 text-sm bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                  >
                    <option value="L">L</option>
                    <option value="P">P</option>
                  </select>
                </div>
                <div className="col-span-1 sm:col-span-2 flex items-end">
                  <button
                    type="submit"
                    className="w-full h-10 sm:h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900 whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    Tambah
                  </button>
                </div>
              </div>
              <ReferenceCodeAutoField
                label="Kode Referensi Siswa"
                helperText="Kode unik (mis. SIS-2026-0001) dibuat otomatis saat murid disimpan dan tetap melekat walau naik kelas."
                className="mt-2.5"
              />
            </form>
          )}

          {/* Pencarian Cepat Murid di Rombel */}
          {classStudents.length > 0 && (
            <div className="relative">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Cari nama, kode siswa, atau NIS di Kelas ${selectedRombel}...`}
                aria-label="Cari siswa di daftar rombel"
                className="w-full h-10 sm:h-9 pl-9 pr-3 text-sm sm:text-xs bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
              />
            </div>
          )}

          {/* Tabel Daftar Siswa Rombel */}
          {filteredClassStudents.length === 0 ? (
            <div className="border border-slate-200 rounded-lg bg-slate-50/50 px-4 py-8 text-center text-xs sm:text-[13px] text-slate-600 leading-relaxed">
              {searchQuery.trim()
                ? `Tidak ada murid yang cocok dengan "${searchQuery.trim()}" di Kelas ${selectedRombel}.`
                : selectedRombel
                  ? `Belum ada siswa di Kelas ${selectedRombel}.`
                  : 'Belum ada data siswa. Impor file Excel (.XLSX) atau tambahkan siswa baru di atas.'}
            </div>
          ) : (
            <div className="border border-slate-200 rounded-lg overflow-x-auto max-h-[440px] overflow-y-auto">
              <table className="w-full min-w-[460px] border-collapse text-xs">
                <thead className="bg-slate-50/90 border-b border-slate-200/80 sticky top-0">
                  <tr>
                    <th className="px-3 py-2 text-center w-10">No</th>
                    <th className="px-3 py-2 text-left">NIK / Nomor Induk</th>
                    <th className="px-3 py-2 text-left">Nama Murid</th>
                    <th className="px-3 py-2 text-center w-12">JK</th>
                    <th className="px-3 py-2 text-right w-24">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredClassStudents.map((student, idx) => (
                    <tr
                      key={student.id}
                      className={`transition-colors ${
                        editingStudent?.id === student.id ? 'bg-sky-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="px-3 py-2 text-center font-mono tabular-nums text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-2 font-mono tabular-nums text-slate-700">
                        <div>{student.nik ? `${student.nik} / ${student.nis}` : student.nis}</div>
                        {student.referenceCode && (
                          <div className="mt-0.5">
                            <ReferenceCodeBadge
                              code={student.referenceCode}
                              label="Kode Siswa"
                              size="xs"
                            />
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2 font-medium text-slate-900">{student.name}</td>
                      <td className="px-3 py-2 text-center text-slate-600">{student.gender}</td>
                      <td className="px-3 py-2 text-right">
                        {isAdmin ? (
                          <div className="inline-flex items-center justify-end gap-1">
                            {onUpdateStudent && (
                              <button
                                type="button"
                                onClick={() => handleStartEditStudent(student)}
                                aria-label={`Edit ${student.name}`}
                                title="Edit data siswa"
                                className={`inline-flex items-center justify-center p-1.5 rounded transition-colors ${
                                  editingStudent?.id === student.id
                                    ? 'bg-sky-800 text-white'
                                    : 'text-slate-500 hover:text-sky-800 hover:bg-sky-50'
                                }`}
                              >
                                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setEditingStudent(null);
                                setPendingDeleteStudent(student);
                              }}
                              aria-label={`Hapus ${student.name}`}
                              title="Hapus siswa"
                              className="inline-flex items-center justify-center p-1.5 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <AnimatedBanner
            show={Boolean(editingStudent && isAdmin && onUpdateStudent)}
            bannerKey={`edit-student-${editingStudent?.id || 'none'}`}
          >
            {editingStudent && (
              <form
                onSubmit={handleSaveEditStudent}
                data-testid="edit-student-form"
                className="bg-sky-50/70 border border-sky-300 rounded-xl p-4 space-y-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-sky-200">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sky-950">
                        Edit Data Siswa · {editingStudent.name}
                      </span>
                      {editingStudent.referenceCode && (
                        <ReferenceCodeBadge
                          code={editingStudent.referenceCode}
                          label="Kode Siswa"
                          size="xs"
                          showPrefixLabel
                        />
                      )}
                    </div>
                    <div className="text-[11px] text-slate-600 mt-0.5">
                      Ubah NIK, NIS, nama lengkap, jenis kelamin, atau kelas/rombel siswa. Kode referensi tetap tidak berubah.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleCancelEditStudent}
                    aria-label="Tutup form edit siswa"
                    className="p-1 text-slate-500 hover:text-slate-800 hover:bg-white rounded-md"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                {editError && (
                  <div
                    role="alert"
                    className="bg-rose-50 border border-rose-200 text-rose-900 px-3 py-2 rounded-lg text-xs font-medium"
                  >
                    {editError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <div className="sm:col-span-3">
                    <label htmlFor="edit-nik" className="block text-[11px] font-medium text-slate-600 mb-1">
                      NIK (Opsional)
                    </label>
                    <input
                      id="edit-nik"
                      type="text"
                      maxLength={40}
                      value={editNik}
                      onChange={(e) => setEditNik(e.target.value)}
                      placeholder="16 digit NIK"
                      className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label htmlFor="edit-nis" className="block text-[11px] font-medium text-slate-600 mb-1">
                      NIS / No. Induk
                    </label>
                    <input
                      id="edit-nis"
                      type="text"
                      maxLength={32}
                      value={editNis}
                      onChange={(e) => setEditNis(e.target.value)}
                      placeholder="NIS"
                      className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                    />
                  </div>

                  <div className="sm:col-span-4">
                    <label htmlFor="edit-name" className="block text-[11px] font-medium text-slate-600 mb-1">
                      Nama Lengkap Murid
                    </label>
                    <input
                      id="edit-name"
                      type="text"
                      maxLength={120}
                      autoCapitalize="words"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      onBlur={() => {
                        const formatted = formatStudentName(editName);
                        if (formatted && formatted !== editName) {
                          setEditName(formatted);
                        }
                      }}
                      placeholder="Nama Siswa"
                      className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                    />
                  </div>

                  <div className="sm:col-span-1">
                    <label htmlFor="edit-jk" className="block text-[11px] font-medium text-slate-600 mb-1">
                      JK
                    </label>
                    <select
                      id="edit-jk"
                      value={editGender}
                      onChange={(e) => setEditGender(e.target.value as Gender)}
                      className="w-full h-9 px-2 text-xs bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                    >
                      <option value="L">L</option>
                      <option value="P">P</option>
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label htmlFor="edit-rombel" className="block text-[11px] font-medium text-slate-600 mb-1">
                      Kelas
                    </label>
                    <input
                      id="edit-rombel"
                      type="text"
                      maxLength={10}
                      value={editRombel}
                      onChange={(e) => setEditRombel(e.target.value.toUpperCase())}
                      placeholder="1A"
                      className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleCancelEditStudent}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    Simpan Perubahan
                  </button>
                </div>
              </form>
            )}
          </AnimatedBanner>

          <ConfirmModal
            isOpen={Boolean(pendingUpdateStudent && isAdmin && onUpdateStudent)}
            title="Konfirmasi Perbarui Data Siswa"
            description={
              pendingUpdateStudent ? (
                <>
                  Validasi berhasil. Yakin ingin menyimpan perubahan data untuk{' '}
                  <span className="font-semibold text-slate-900">{pendingUpdateStudent.name}</span>{' '}
                  (NIS <span className="font-mono">{pendingUpdateStudent.nis}</span> · Kelas{' '}
                  <span className="font-semibold">{pendingUpdateStudent.rombel}</span>)?
                </>
              ) : null
            }
            variant="success"
            confirmLabel="Ya, Simpan Perubahan"
            cancelLabel="Kembali Edit"
            onCancel={() => setPendingUpdateStudent(null)}
            onConfirm={handleConfirmUpdateStudent}
          />

          <ConfirmModal
            isOpen={Boolean(pendingDeleteStudent && isAdmin)}
            title="Konfirmasi Hapus Siswa"
            description={
              pendingDeleteStudent ? (
                <>
                  Yakin ingin menghapus siswa{' '}
                  <span className="font-semibold text-slate-900">
                    {pendingDeleteStudent.name}
                  </span>{' '}
                  (NIS {pendingDeleteStudent.nis} · Kelas {pendingDeleteStudent.rombel})? Data
                  yang dihapus tidak dapat dikembalikan.
                </>
              ) : null
            }
            variant="danger"
            confirmLabel="Ya, Hapus Siswa"
            cancelLabel="Batal"
            onCancel={() => setPendingDeleteStudent(null)}
            onConfirm={() => {
              if (!pendingDeleteStudent) return;
              const target = pendingDeleteStudent;
              setPendingDeleteStudent(null);
              onDeleteStudent(target.id);
              showStatus(`Siswa ${target.name} (${target.rombel}) berhasil dihapus.`);
            }}
          />

          <ConfirmModal
            isOpen={confirmXlsxImportOpen && Boolean(xlsxPreview)}
            title="Konfirmasi Impor Data Siswa (Excel)"
            description={
              xlsxPreview ? (
                <>
                  {xlsxMode === 'replace'
                    ? `Mode Ganti Semua: Seluruh daftar siswa saat ini akan diganti dengan ${xlsxPreview.students.length} siswa dari ${xlsxPreview.rombels.length} rombel (${xlsxPreview.rombels.join(', ')}).`
                    : `Mode Gabung: Sebanyak ${xlsxPreview.students.length} siswa dari ${xlsxPreview.rombels.length} rombel akan digabungkan ke data sekolah.`}
                </>
              ) : null
            }
            variant="primary"
            confirmLabel="Ya, Terapkan Impor"
            cancelLabel="Batal"
            confirmTestId="confirm-xlsx-import"
            onCancel={() => setConfirmXlsxImportOpen(false)}
            onConfirm={handleConfirmXlsxImport}
          />
        </AnimatedSection>

        {/* Kolom Kanan: Ekspor Rekap Excel, Impor Excel (.XLSX) & Impor CSV */}
        <section className="lg:col-span-5 space-y-5">
          {/* Ekspor Rekapitulasi Nilai Seluruh Siswa ke Excel (.xlsx) */}
          <AnimatedCard delay={0.07} className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-3.5">
            <div className="flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-700 text-white flex items-center justify-center shrink-0 mt-0.5">
                <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base sm:text-[17px] font-semibold text-slate-900 leading-snug">
                  Ekspor Rekapitulasi Nilai Seluruh Siswa (Excel .XLSX)
                </h2>
                <p className="text-xs sm:text-[13px] text-slate-600 mt-1 leading-relaxed">
                  {students.length > 0
                    ? `Unduh rekap nilai akhir seluruh ${students.length} siswa di ${schoolRombels.length} rombel (Semester ${selectedSemester}) lengkap per kelas, kehadiran, dan catatan rapor.`
                    : 'Tambahkan atau impor data siswa terlebih dahulu untuk mengekspor rekapitulasi nilai ke Excel.'}
                </p>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                disabled={students.length === 0}
                onClick={handleExportAllRecapExcel}
                className="w-full sm:w-auto min-h-[40px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Ekspor Rekap Excel
              </button>
            </div>
          </AnimatedCard>

          {/* Impor Seluruh Data Siswa Excel (.xlsx) — Khusus Admin */}
          {isAdmin && (
            <AnimatedCard delay={0.13} className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-3.5">
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-sky-800 text-white flex items-center justify-center shrink-0 mt-0.5">
                  <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base sm:text-[17px] font-semibold text-slate-900 leading-snug">
                    Impor Seluruh Data Siswa (Excel .XLSX)
                  </h2>
                  <p className="text-xs sm:text-[13px] text-slate-600 mt-1 leading-relaxed">
                    Kolom: <span className="font-mono font-medium">no</span>,{' '}
                    <span className="font-mono font-medium">NIK</span>,{' '}
                    <span className="font-mono font-medium">Nama Siswa</span>,{' '}
                    <span className="font-mono font-medium">JK</span>,{' '}
                    <span className="font-mono font-medium">rombel kelas</span>. Daftar rombel langsung menyesuaikan isi file.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2">
                <button
                  type="button"
                  onClick={handleDownloadXlsxTemplate}
                  className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[40px] sm:min-h-0 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  Template XLSX
                </button>
                <label className="inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[40px] sm:min-h-0 py-2 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900 cursor-pointer whitespace-nowrap">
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

              <AnimatedCollapse show={Boolean(xlsxPreview)} collapseKey="xlsx-import-preview">
                {xlsxPreview && (
                <div
                  data-testid="xlsx-import-preview"
                  className="bg-slate-50 border border-sky-200 rounded-lg p-3.5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="font-semibold text-slate-900">
                      Pratinjau: {xlsxFileName} ({xlsxPreview.students.length} siswa ·{' '}
                      {xlsxPreview.rombels.length} rombel)
                    </div>
                    {xlsxPreview.skippedCount > 0 && (
                      <span className="text-amber-700 font-medium">
                        {xlsxPreview.skippedCount} baris tanpa rombel dilewati
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                    {xlsxPreview.rombels.map((r) => (
                      <div
                        key={r}
                        className="px-2.5 py-1.5 bg-white border border-slate-200 rounded flex items-center justify-between gap-2"
                      >
                        <span className="font-semibold text-slate-800">Kelas {r}</span>
                        <span className="font-mono tabular-nums text-sky-800 font-medium">
                          {xlsxPreview.countsByRombel[r] || 0}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="border border-slate-200 bg-white rounded-lg overflow-x-auto">
                    <table className="w-full border-collapse text-xs">
                      <thead className="bg-slate-50/90 border-b border-slate-200/80 text-slate-700">
                        <tr>
                          <th className="px-2.5 py-1.5 text-center w-10">No</th>
                          <th className="px-2.5 py-1.5 text-left">NIK / NIS</th>
                          <th className="px-2.5 py-1.5 text-left">Nama Siswa</th>
                          <th className="px-2.5 py-1.5 text-center w-12">JK</th>
                          <th className="px-2.5 py-1.5 text-left">Rombel</th>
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

                  <div className="space-y-2.5 pt-1">
                    <div className="flex flex-col gap-1.5 text-xs text-slate-700">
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

                    <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2">
                      <button
                        type="button"
                        onClick={handleCancelXlsxPreview}
                        className="inline-flex items-center justify-center min-h-[40px] sm:min-h-0 px-3 py-2 sm:py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded-lg hover:bg-slate-50"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        data-testid="open-xlsx-import-confirm"
                        onClick={() => setConfirmXlsxImportOpen(true)}
                        className="inline-flex items-center justify-center min-h-[40px] sm:min-h-0 px-3.5 py-2 sm:py-1.5 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900"
                      >
                        Terapkan Impor ({xlsxPreview.students.length} Siswa)
                      </button>
                    </div>
                  </div>
                </div>
                )}
              </AnimatedCollapse>
            </AnimatedCard>
          )}

          {/* Impor CSV Sesuai Format Spreadsheet — Khusus Admin */}
          {isAdmin && (
            <AnimatedCard delay={0.19} className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <h2 className="text-base sm:text-[17px] font-semibold text-slate-900 leading-snug">
                    Impor Daftar Murid &amp; Absensi CSV
                  </h2>
                  <p className="text-xs sm:text-[13px] text-slate-500 mt-0.5 leading-relaxed">
                    Format: No, Nomor Induk, Nama Murid, JK, S, I, A
                  </p>
                </div>
                <label className="w-full sm:w-auto min-h-[40px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0">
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
                className="w-full p-3 text-xs font-mono bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleCsvImport}
                  disabled={!csvText.trim() || !selectedRombel}
                  className="w-full sm:w-auto min-h-[40px] sm:min-h-0 inline-flex items-center justify-center px-4 py-2 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900 disabled:opacity-50"
                >
                  {selectedRombel
                    ? `Impor ke Kelas ${selectedRombel}`
                    : 'Pilih / Buat Rombel Terlebih Dahulu'}
                </button>
              </div>
            </AnimatedCard>
          )}
        </section>
      </div>
    </div>
  );
};
