import React, { useEffect, useMemo, useState } from 'react';
import { Download, Printer, Save, Search } from 'lucide-react';
import type {
  GradingConfig,
  RombelId,
  SchoolProfile,
  Semester,
  Student,
  StudentRaporNote,
  StudentSubjectGrade,
  SubjectInfo,
} from '../types/rapor';
import {
  calculateAttendance,
  computeGradeSummary,
  createEmptyGrade,
  getAssignedRombels,
  getSchoolRombelsFromStudents,
  getSubjectsForRombel,
  resolveSubjectForRombel,
  sortStudentsAlphabetically,
} from '../utils/grading';
import { downloadClassRaporPdf, downloadStudentRaporPdf } from '../utils/pdfGenerator';

interface RaporPreviewViewProps {
  students: Student[];
  subjects: SubjectInfo[];
  grades: Record<string, StudentSubjectGrade>;
  notes: Record<string, StudentRaporNote>;
  config: GradingConfig;
  school: SchoolProfile;
  selectedRombel: RombelId;
  selectedStudentId: string | null;
  selectedSemester: Semester;
  onChangeRombel: (rombel: RombelId) => void;
  onSelectStudent: (studentId: string) => void;
  onChangeSemester: (semester: Semester) => void;
  onUpdateNote: (note: StudentRaporNote) => void;
}

export const RaporPreviewView: React.FC<RaporPreviewViewProps> = ({
  students,
  subjects: allSubjects,
  grades,
  notes,
  config,
  school,
  selectedRombel,
  selectedStudentId,
  selectedSemester,
  onChangeRombel,
  onSelectStudent,
  onChangeSemester,
  onUpdateNote,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [pdfFeedback, setPdfFeedback] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState<StudentRaporNote | null>(null);
  const [noteError, setNoteError] = useState<string | null>(null);
  const [noteStatus, setNoteStatus] = useState<string | null>(null);

  const classStudents = useMemo(() => {
    return sortStudentsAlphabetically(students.filter((s) => s.rombel === selectedRombel));
  }, [students, selectedRombel]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return classStudents;
    return classStudents.filter(
      (s) => s.name.toLowerCase().includes(q) || s.nis.toLowerCase().includes(q),
    );
  }, [classStudents, searchQuery]);

  const activeStudent = useMemo(() => {
    return (
      classStudents.find((s) => s.id === selectedStudentId) ||
      classStudents[0] ||
      null
    );
  }, [classStudents, selectedStudentId]);

  const schoolRombels = useMemo(() => getSchoolRombelsFromStudents(students), [students]);

  const assignedRombels = useMemo(() => {
    const list = getAssignedRombels(allSubjects, schoolRombels);
    return list.length > 0 ? list : schoolRombels;
  }, [allSubjects, schoolRombels]);

  const subjects = useMemo(
    () => getSubjectsForRombel(selectedRombel, allSubjects),
    [selectedRombel, allSubjects],
  );

  const studentSubjectRows = useMemo(() => {
    if (!activeStudent) return [];
    return subjects.map((subject, idx) => {
      const resolvedSubject = resolveSubjectForRombel(subject, activeStudent.rombel);
      const key = `${selectedSemester}_${activeStudent.rombel}_${resolvedSubject.id}_${activeStudent.id}`;
      const grade =
        grades[key] ||
        createEmptyGrade(activeStudent.id, activeStudent.rombel, resolvedSubject.id, selectedSemester);
      const summary = computeGradeSummary(activeStudent.name, resolvedSubject, grade, config);
      return { idx: idx + 1, subject: resolvedSubject, grade, summary };
    });
  }, [activeStudent, subjects, grades, selectedSemester, config]);

  const attendanceSummary = useMemo(() => {
    let sakit = 0;
    let ijin = 0;
    let alfa = 0;
    for (const row of studentSubjectRows) {
      const sum = row.grade.attendance.sakit + row.grade.attendance.ijin + row.grade.attendance.alfa;
      if (sum > sakit + ijin + alfa) {
        sakit = row.grade.attendance.sakit;
        ijin = row.grade.attendance.ijin;
        alfa = row.grade.attendance.alfa;
      }
    }
    const calc = calculateAttendance({ sakit, ijin, alfa }, config);
    return { sakit, ijin, alfa, ...calc };
  }, [studentSubjectRows, config]);

  const savedNote: StudentRaporNote | null = useMemo(() => {
    if (!activeStudent) return null;
    const key = `${selectedSemester}_${activeStudent.id}`;
    return (
      notes[key] || {
        id: key,
        studentId: activeStudent.id,
        rombel: activeStudent.rombel,
        semester: selectedSemester,
        catatanWali: '',
        ekstrakurikuler: '',
        predikatEkskul: '',
      }
    );
  }, [activeStudent, notes, selectedSemester]);

  useEffect(() => {
    setNoteDraft(savedNote);
    setNoteError(null);
    setNoteStatus(null);
  }, [savedNote]);

  const activeNote = noteDraft || savedNote;
  const isNoteDirty = Boolean(
    activeNote &&
      savedNote &&
      (activeNote.catatanWali !== savedNote.catatanWali ||
        activeNote.ekstrakurikuler !== savedNote.ekstrakurikuler ||
        activeNote.predikatEkskul !== savedNote.predikatEkskul),
  );

  const handleSaveNoteClick = () => {
    if (!activeNote) return;
    const cleanEkskul = activeNote.ekstrakurikuler.trim();
    const cleanPredikat = activeNote.predikatEkskul.trim();
    const cleanCatatan = activeNote.catatanWali.trim();
    if (cleanEkskul && !cleanPredikat) {
      setNoteError('Pilih predikat ekstrakurikuler terlebih dahulu jika nama kegiatan diisi.');
      return;
    }
    if (cleanCatatan.length > 600) {
      setNoteError('Catatan wali kelas maksimal 600 karakter.');
      return;
    }
    if (cleanEkskul.length > 120) {
      setNoteError('Nama kegiatan ekstrakurikuler maksimal 120 karakter.');
      return;
    }
    setNoteError(null);
    onUpdateNote({
      ...activeNote,
      ekstrakurikuler: cleanEkskul,
      predikatEkskul: cleanPredikat,
      catatanWali: cleanCatatan,
    });
    setNoteStatus(`Catatan rapor ${activeStudent?.name || ''} berhasil divalidasi & disimpan.`);
  };

  const handleDownloadStudentPdf = () => {
    if (!activeStudent) return;
    const filename = downloadStudentRaporPdf(
      activeStudent,
      school,
      selectedSemester,
      config,
      grades,
      activeNote || undefined,
      allSubjects,
    );
    setPdfFeedback(`Berhasil mengunduh ${filename}`);
  };

  const handleDownloadClassPdf = () => {
    if (classStudents.length === 0) return;
    const filename = downloadClassRaporPdf(
      selectedRombel,
      classStudents,
      school,
      selectedSemester,
      config,
      grades,
      notes,
      allSubjects,
    );
    setPdfFeedback(`Berhasil mengunduh PDF gabungan kelas ${filename}`);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Sidebar Daftar Murid Rombel */}
      <aside className="no-print lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="rapor-rombel"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              Kelas / Rombel
            </label>
            <select
              id="rapor-rombel"
              value={selectedRombel}
              onChange={(e) => onChangeRombel(e.target.value as RombelId)}
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-700"
            >
              {assignedRombels.map((r) => (
                <option key={r} value={r}>
                  Kelas {r}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="rapor-semester"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              Semester
            </label>
            <select
              id="rapor-semester"
              value={selectedSemester}
              onChange={(e) => onChangeSemester(e.target.value as Semester)}
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-700"
            >
              <option value="1">Semester 1</option>
              <option value="2">Semester 2</option>
            </select>
          </div>
        </div>

        <div className="relative">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari siswa di rombel ini..."
            aria-label="Cari siswa di rombel"
            className="w-full h-10 pl-9 pr-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
          />
        </div>

        <div className="divide-y divide-slate-100 max-h-[460px] overflow-y-auto border border-slate-200 rounded-lg">
          {filteredStudents.map((student, idx) => {
            const gradedCount = subjects.filter((sub) => {
              const g = grades[`${selectedSemester}_${selectedRombel}_${sub.id}_${student.id}`];
              if (!g) return false;
              const resolvedSub = resolveSubjectForRombel(sub, selectedRombel);
              return computeGradeSummary(student.name, resolvedSub, g, config).nilaiRapor !== null;
            }).length;

            const isSelected = activeStudent?.id === student.id;

            return (
              <button
                key={student.id}
                type="button"
                onClick={() => onSelectStudent(student.id)}
                className={`w-full text-left px-3 py-2.5 flex items-center justify-between gap-2 transition-colors ${
                  isSelected
                    ? 'bg-sky-50 text-sky-950'
                    : 'bg-white text-slate-800 hover:bg-slate-50'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">
                    {idx + 1}. {student.name}
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                    {student.nis} · {student.gender}
                  </div>
                </div>
                <div className="text-xs font-mono tabular-nums text-slate-600 shrink-0">
                  {gradedCount}/{subjects.length} mapel
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Main Rapor Preview & PDF Actions */}
      <div className="lg:col-span-8 space-y-5">
        <div className="no-print bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Pratinjau & Cetak Rapor PDF
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Format A4 Kurikulum Merdeka · {activeStudent ? activeStudent.name : 'Pilih siswa'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              disabled={!activeStudent}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
              Cetak / Print
            </button>
            <button
              type="button"
              onClick={handleDownloadClassPdf}
              disabled={classStudents.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              Unduh PDF Kelas {selectedRombel}
            </button>
            <button
              type="button"
              onClick={handleDownloadStudentPdf}
              disabled={!activeStudent}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              Unduh Rapor PDF
            </button>
          </div>
        </div>

        {pdfFeedback && (
          <div
            role="status"
            className="no-print bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-2.5 rounded-lg text-xs font-medium"
          >
            {pdfFeedback}
          </div>
        )}

        {/* Inline Editor untuk Catatan Wali Kelas & Ekstrakurikuler */}
        {activeStudent && activeNote && (
          <section className="no-print bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Catatan Wali Kelas & Ekstrakurikuler ({activeStudent.name})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label
                  htmlFor="input-ekskul"
                  className="block text-xs font-medium text-slate-600 mb-1"
                >
                  Kegiatan Ekstrakurikuler
                </label>
                <input
                  id="input-ekskul"
                  type="text"
                  maxLength={120}
                  value={activeNote.ekstrakurikuler}
                  onChange={(e) => {
                    setNoteStatus(null);
                    setNoteError(null);
                    setNoteDraft({ ...activeNote, ekstrakurikuler: e.target.value });
                  }}
                  className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                />
              </div>
              <div>
                <label
                  htmlFor="select-predikat-ekskul"
                  className="block text-xs font-medium text-slate-600 mb-1"
                >
                  Predikat Ekskul
                </label>
                <select
                  id="select-predikat-ekskul"
                  value={activeNote.predikatEkskul}
                  onChange={(e) => {
                    setNoteStatus(null);
                    setNoteError(null);
                    setNoteDraft({ ...activeNote, predikatEkskul: e.target.value });
                  }}
                  className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
                >
                  <option value="">Belum dipilih</option>
                  <option value="Sangat Baik">Sangat Baik</option>
                  <option value="Baik">Baik</option>
                  <option value="Cukup">Cukup</option>
                </select>
              </div>
            </div>
            <div>
              <label
                htmlFor="textarea-catatan-wali"
                className="block text-xs font-medium text-slate-600 mb-1"
              >
                Catatan Wali Kelas
              </label>
              <textarea
                id="textarea-catatan-wali"
                rows={2}
                maxLength={600}
                value={activeNote.catatanWali}
                onChange={(e) => {
                  setNoteStatus(null);
                  setNoteError(null);
                  setNoteDraft({ ...activeNote, catatanWali: e.target.value });
                }}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
              />
            </div>
            {noteError && (
              <div role="alert" className="text-xs font-medium text-rose-800 bg-rose-50 border border-rose-200 px-3 py-2 rounded-lg">
                {noteError}
              </div>
            )}
            {noteStatus && (
              <div role="status" className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-lg">
                {noteStatus}
              </div>
            )}
            <div className="flex justify-end">
              <button
                type="button"
                disabled={!isNoteDirty}
                onClick={handleSaveNoteClick}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50 transition-colors"
              >
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
                Simpan Catatan Rapor
              </button>
            </div>
          </section>
        )}

        {/* Lembar Rapor A4 */}
        {activeStudent ? (
          <article className="print-only-sheet bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6 text-slate-900">
            <header className="text-center border-b-2 border-sky-900 pb-4 space-y-1">
              <h1 className="text-base sm:text-lg font-bold tracking-tight uppercase">
                Laporan Hasil Belajar (Rapor) Peserta Didik
              </h1>
              <div className="text-sm font-semibold text-slate-800 uppercase">
                {school.schoolName || 'SEKOLAH DASAR'}
              </div>
              {(school.npsn || school.address) && (
                <div className="text-xs text-slate-500">
                  {[school.npsn ? `NPSN: ${school.npsn}` : '', school.address]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              )}
            </header>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-1.5 text-xs">
              <div className="flex justify-between sm:justify-start gap-2">
                <span className="w-28 text-slate-500 shrink-0">Nama Murid</span>
                <span className="font-semibold text-slate-900">: {activeStudent.name}</span>
              </div>
              <div className="flex justify-between sm:justify-start gap-2">
                <span className="w-28 text-slate-500 shrink-0">Kelas / Rombel</span>
                <span className="font-semibold text-slate-900">: Kelas {activeStudent.rombel}</span>
              </div>
              <div className="flex justify-between sm:justify-start gap-2">
                <span className="w-28 text-slate-500 shrink-0">Nomor Induk</span>
                <span className="font-mono font-semibold tabular-nums text-slate-900">
                  : {activeStudent.nis}
                </span>
              </div>
              <div className="flex justify-between sm:justify-start gap-2">
                <span className="w-28 text-slate-500 shrink-0">Semester</span>
                <span className="font-semibold text-slate-900">
                  : {selectedSemester === '1' ? '1 (Ganjil)' : '2 (Genap)'}
                </span>
              </div>
              <div className="flex justify-between sm:justify-start gap-2">
                <span className="w-28 text-slate-500 shrink-0">Jenis Kelamin</span>
                <span className="font-semibold text-slate-900">
                  : {activeStudent.gender === 'L' ? 'Laki-laki' : 'Perempuan'}
                </span>
              </div>
              <div className="flex justify-between sm:justify-start gap-2">
                <span className="w-28 text-slate-500 shrink-0">Tahun Ajaran</span>
                <span className="font-semibold text-slate-900">: {school.academicYear}</span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-slate-300 text-xs">
                <thead>
                  <tr className="bg-sky-900 text-white">
                    <th className="border border-slate-300 px-2 py-2 text-center w-9">No</th>
                    <th className="border border-slate-300 px-3 py-2 text-left w-44">
                      Mata Pelajaran
                    </th>
                    <th className="border border-slate-300 px-2 py-2 text-center w-14">
                      Keaktifan
                    </th>
                    <th className="border border-slate-300 px-2 py-2 text-center w-14">
                      Sikap
                    </th>
                    <th className="border border-slate-300 px-2 py-2 text-center w-16">
                      Nilai Akhir
                    </th>
                    <th className="border border-slate-300 px-2 py-2 text-center w-24">
                      Predikat
                    </th>
                    <th className="border border-slate-300 px-3 py-2 text-left">
                      Capaian Kompetensi
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {studentSubjectRows.map(({ idx, subject, summary }) => (
                    <tr key={subject.id}>
                      <td className="border border-slate-300 px-2 py-2 text-center font-mono tabular-nums">
                        {idx}
                      </td>
                      <td className="border border-slate-300 px-3 py-2 font-medium">
                        <div>{subject.name}</div>
                        {subject.teacherName && (
                          <div className="text-[11px] font-normal text-slate-500 mt-0.5">
                            Guru: {subject.teacherName}
                          </div>
                        )}
                      </td>
                      <td className="border border-slate-300 px-2 py-2 text-center font-mono tabular-nums">
                        {summary.keaktifan ?? '-'}
                      </td>
                      <td className="border border-slate-300 px-2 py-2 text-center font-mono tabular-nums">
                        {summary.sikap ?? '-'}
                      </td>
                      <td className="border border-slate-300 px-2 py-2 text-center font-mono tabular-nums font-bold">
                        {summary.nilaiRapor ?? '-'}
                      </td>
                      <td className="border border-slate-300 px-2 py-2 text-center font-medium">
                        {summary.predikat.kode !== '-'
                          ? `${summary.predikat.kode} (${summary.predikat.label})`
                          : '-'}
                      </td>
                      <td className="border border-slate-300 px-3 py-2 text-slate-700 leading-relaxed">
                        {summary.deskripsi}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <table className="w-full border-collapse border border-slate-300">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-slate-300 px-3 py-1.5 text-left" colSpan={2}>
                      Ketidakhadiran & Kehadiran
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="border border-slate-300 px-3 py-1.5">Sakit (S)</td>
                    <td className="border border-slate-300 px-3 py-1.5 text-right font-mono tabular-nums">
                      {attendanceSummary.sakit} hari
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-slate-300 px-3 py-1.5">Ijin (I)</td>
                    <td className="border border-slate-300 px-3 py-1.5 text-right font-mono tabular-nums">
                      {attendanceSummary.ijin} hari
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-slate-300 px-3 py-1.5">Tanpa Keterangan (A)</td>
                    <td className="border border-slate-300 px-3 py-1.5 text-right font-mono tabular-nums">
                      {attendanceSummary.alfa} hari
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-slate-300 px-3 py-1.5 font-semibold">
                      Hadir ({config.hariEfektif} Hari Efektif)
                    </td>
                    <td className="border border-slate-300 px-3 py-1.5 text-right font-mono tabular-nums font-semibold">
                      {attendanceSummary.hadir} hari ({attendanceSummary.nilaiKehadiran}%)
                    </td>
                  </tr>
                </tbody>
              </table>

              <table className="w-full border-collapse border border-slate-300">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-slate-300 px-3 py-1.5 text-left" colSpan={2}>
                      Ekstrakurikuler & Catatan Wali Kelas
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="border border-slate-300 px-3 py-1.5 w-32">Ekstrakurikuler</td>
                    <td className="border border-slate-300 px-3 py-1.5 font-medium">
                      {activeNote?.ekstrakurikuler || '-'} ({activeNote?.predikatEkskul || '-'})
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-slate-300 px-3 py-2 align-top">Catatan Wali</td>
                    <td className="border border-slate-300 px-3 py-2 text-slate-700 leading-relaxed">
                      {activeNote?.catatanWali || '-'}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <footer className="pt-4 grid grid-cols-3 gap-4 text-center text-xs">
              <div>
                <p>Mengetahui,</p>
                <p>Orang Tua / Wali Murid</p>
                <div className="h-14" />
                <p className="font-medium">( ...................................... )</p>
              </div>
              <div>
                <p>Mengetahui,</p>
                <p>Kepala Sekolah</p>
                <div className="h-14" />
                <p className="font-semibold underline">
                  {school.headmasterName || '( ...................................... )'}
                </p>
                {school.headmasterNip && (
                  <p className="text-[11px] text-slate-500 font-mono">NIP. {school.headmasterNip}</p>
                )}
              </div>
              <div>
                <p>{school.reportDate || '....................'}</p>
                <p>Wali Kelas {activeStudent.rombel}</p>
                <div className="h-14" />
                <p className="font-semibold underline">
                  {school.homeroomTeachers[activeStudent.rombel] || `Wali Kelas ${activeStudent.rombel}`}
                </p>
              </div>
            </footer>
          </article>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
            Pilih kelas yang memiliki daftar murid untuk melihat pratinjau rapor.
          </div>
        )}
      </div>
    </div>
  );
};
