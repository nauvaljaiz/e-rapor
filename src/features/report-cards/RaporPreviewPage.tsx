import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Download, FileSpreadsheet, PenLine, Printer, Save, Search } from 'lucide-react';
import { ConfirmModal } from '../../shared/components/ConfirmModal';
import {
  AnimatedBanner,
  AnimatedCard,
  AnimatedSection,
  BTN_PRIMARY,
  BTN_SECONDARY,
  EASE_SMOOTH,
  PageHeader,
  ReferenceCodeBadge,
  StatusBadge,
} from '../../shared/components';
import { formatCloudErrorMessage } from '../../services/raporStorage';
import type {
  AssignmentLearningPlan,
  GradingConfig,
  RombelId,
  SchoolProfile,
  Semester,
  Student,
  StudentRaporNote,
  StudentSubjectGrade,
  SubjectInfo,
  TeachingAssignment,
} from '../../types/rapor';
import {
  calculateAttendance,
  computeGradeSummary,
  createEmptyGrade,
  getAssignedRombels,
  getEffectiveSchoolRombels,
  getSubjectsForRombel,
  resolveSubjectForRombel,
  setHomeroomTeacherInSchool,
  sortStudentsAlphabetically,
  syncHomeroomTeachersAndClassProfiles,
} from '../../utils/grading';
import { notifyError, notifySuccess } from '../../utils/notifications';
import { downloadClassRaporPdf, downloadStudentRaporPdf } from '../../utils/pdfGenerator';
import { downloadAllStudentsRecapXlsx } from '../../utils/xlsxExport';
import { resolveSubjectsForRombelWithPlans } from '../../utils/teachingAssignments';

interface RaporPreviewViewProps {
  students: Student[];
  subjects: SubjectInfo[];
  grades: Record<string, StudentSubjectGrade>;
  notes: Record<string, StudentRaporNote>;
  config: GradingConfig;
  school: SchoolProfile;
  teachingAssignments?: Record<string, TeachingAssignment>;
  learningPlans?: Record<string, AssignmentLearningPlan>;
  selectedRombel: RombelId;
  selectedStudentId: string | null;
  selectedSemester: Semester;
  onChangeRombel: (rombel: RombelId) => void;
  onSelectStudent: (studentId: string) => void;
  onChangeSemester: (semester: Semester) => void;
  onUpdateNote: (note: StudentRaporNote) => void;
  isAdmin?: boolean;
  onSaveSchool?: (nextSchool: SchoolProfile) => Promise<void>;
  onOpenClasses?: () => void;
}

export const RaporPreviewView: React.FC<RaporPreviewViewProps> = ({
  students,
  subjects: allSubjects,
  grades,
  notes,
  config,
  school,
  teachingAssignments,
  learningPlans,
  selectedRombel,
  selectedStudentId,
  selectedSemester,
  onChangeRombel,
  onSelectStudent,
  onChangeSemester,
  onUpdateNote,
  isAdmin = false,
  onSaveSchool,
  onOpenClasses,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [pdfFeedback, setPdfFeedback] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState<StudentRaporNote | null>(null);
  const [noteError, setNoteError] = useState<string | null>(null);
  const [noteStatus, setNoteStatus] = useState<string | null>(null);
  const [schoolDraft, setSchoolDraft] = useState<SchoolProfile>(school);
  const [signatureError, setSignatureError] = useState<string | null>(null);
  const [signatureStatus, setSignatureStatus] = useState<string | null>(null);
  const [confirmSaveSignatureOpen, setConfirmSaveSignatureOpen] = useState(false);
  const [isSavingSignature, setIsSavingSignature] = useState(false);

  const canEditSignature = Boolean(isAdmin && onSaveSchool);

  useEffect(() => {
    setSchoolDraft(school);
  }, [school]);

  const isSignatureDirty = useMemo(() => {
    return (
      schoolDraft.headmasterName !== school.headmasterName ||
      schoolDraft.headmasterNip !== school.headmasterNip ||
      schoolDraft.reportDate !== school.reportDate ||
      JSON.stringify(schoolDraft.homeroomTeachers) !== JSON.stringify(school.homeroomTeachers)
    );
  }, [schoolDraft, school]);

  const previewSchool = canEditSignature ? schoolDraft : school;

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

  const schoolRombels = useMemo(
    () => getEffectiveSchoolRombels(students, school),
    [students, school],
  );

  const assignedRombels = useMemo(() => {
    const list = getAssignedRombels(allSubjects, schoolRombels);
    return list.length > 0 ? list : schoolRombels;
  }, [allSubjects, schoolRombels]);

  const subjects = useMemo(() => {
    const base = getSubjectsForRombel(selectedRombel, allSubjects);
    if (teachingAssignments && learningPlans && selectedRombel) {
      return resolveSubjectsForRombelWithPlans({
        subjects: base,
        rombel: selectedRombel,
        semester: selectedSemester,
        assignments: teachingAssignments,
        learningPlans,
        academicYear: school.academicYear,
      });
    }
    return base;
  }, [
    selectedRombel,
    allSubjects,
    teachingAssignments,
    learningPlans,
    selectedSemester,
    school.academicYear,
  ]);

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

  const [confirmSaveNoteOpen, setConfirmSaveNoteOpen] = useState(false);

  const handleSaveNoteClick = () => {
    if (!activeNote) return;
    const cleanEkskul = activeNote.ekstrakurikuler.trim();
    const cleanPredikat = activeNote.predikatEkskul.trim();
    const cleanCatatan = activeNote.catatanWali.trim();
    if (cleanEkskul && !cleanPredikat) {
      const msg = 'Pilih predikat ekstrakurikuler terlebih dahulu jika nama kegiatan diisi.';
      setNoteError(msg);
      notifyError(msg);
      return;
    }
    if (cleanCatatan.length > 600) {
      const msg = 'Catatan wali kelas maksimal 600 karakter.';
      setNoteError(msg);
      notifyError(msg);
      return;
    }
    if (cleanEkskul.length > 120) {
      const msg = 'Nama kegiatan ekstrakurikuler maksimal 120 karakter.';
      setNoteError(msg);
      notifyError(msg);
      return;
    }
    setNoteError(null);
    setConfirmSaveNoteOpen(true);
  };

  const handleConfirmSaveNote = () => {
    if (!activeNote) return;
    const publishedAt = new Date().toISOString();
    const publishedMethodSnapshots: NonNullable<StudentRaporNote['publishedMethodSnapshots']> = {};
    for (const row of studentSubjectRows) {
      if (row.summary.gradingMethodMeta) {
        publishedMethodSnapshots[row.subject.id] = {
          configId: row.summary.gradingMethodMeta.configId,
          method: row.summary.gradingMethodMeta.method,
          version: row.summary.gradingMethodMeta.version,
          nilaiRapor: row.summary.nilaiRapor,
          predikat: row.summary.predikat.label,
          publishedAt,
        };
      }
    }
    onUpdateNote({
      ...activeNote,
      ekstrakurikuler: activeNote.ekstrakurikuler.trim(),
      predikatEkskul: activeNote.predikatEkskul.trim(),
      catatanWali: activeNote.catatanWali.trim(),
      ...(Object.keys(publishedMethodSnapshots).length > 0
        ? { publishedMethodSnapshots }
        : {}),
    });
    setConfirmSaveNoteOpen(false);
    const msg = `Catatan rapor ${activeStudent?.name || ''} berhasil divalidasi & disimpan.`;
    setNoteStatus(msg);
    notifySuccess(msg);
  };

  const handleRequestSaveSignature = () => {
    if (!canEditSignature) return;
    setSignatureStatus(null);
    setSignatureError(null);
    setConfirmSaveSignatureOpen(true);
  };

  const handleConfirmSaveSignature = async () => {
    if (!onSaveSchool) return;
    setIsSavingSignature(true);
    setSignatureError(null);
    try {
      const nextHomeroomTeachers: SchoolProfile['homeroomTeachers'] = {
        ...school.homeroomTeachers,
      };
      for (const [rombelKey, teacherName] of Object.entries(schoolDraft.homeroomTeachers)) {
        nextHomeroomTeachers[rombelKey as RombelId] = teacherName;
      }
      const syncedSchool = syncHomeroomTeachersAndClassProfiles({
        ...school,
        headmasterName: schoolDraft.headmasterName.trim(),
        headmasterNip: schoolDraft.headmasterNip.trim(),
        reportDate: schoolDraft.reportDate.trim(),
        homeroomTeachers: nextHomeroomTeachers,
      });
      await onSaveSchool(syncedSchool);
      setConfirmSaveSignatureOpen(false);
      const msg = 'Pengaturan tanda tangan rapor berhasil disimpan.';
      setSignatureStatus(msg);
      notifySuccess(msg);
    } catch (error) {
      const msg = `Tanda tangan rapor gagal disimpan: ${formatCloudErrorMessage(error)}`;
      setSignatureError(msg);
      notifyError(msg);
    } finally {
      setIsSavingSignature(false);
    }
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
      subjects.length > 0 ? subjects : allSubjects,
    );
    const msg = `Berhasil mengunduh ${filename}`;
    setPdfFeedback(msg);
    notifySuccess(msg);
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
      subjects.length > 0 ? subjects : allSubjects,
    );
    const msg = `Berhasil mengunduh PDF gabungan kelas ${filename}`;
    setPdfFeedback(msg);
    notifySuccess(msg);
  };

  const handleExportAllRecapExcel = () => {
    if (students.length === 0) return;
    const result = downloadAllStudentsRecapXlsx({
      students,
      subjects: allSubjects,
      grades,
      notes,
      config,
      school,
      semester: selectedSemester,
      teachingAssignments,
      learningPlans,
    });
    const msg = `Berhasil mengekspor rekapitulasi nilai seluruh siswa (${result.studentCount} siswa · ${result.rombelCount} rombel) ke ${result.filename}`;
    setPdfFeedback(msg);
    notifySuccess(msg);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        className="no-print"
        title="Preview & Cetak Rapor"
        description="Tinjau hasil belajar siswa, lengkapi catatan wali kelas dan ekstrakurikuler, lalu cetak atau ekspor rapor PDF."
        meta={
          <>
            <StatusBadge tone="sky">TA {school.academicYear}</StatusBadge>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span>Semester {selectedSemester}</span>
            {selectedRombel && (
              <>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <span className="font-medium text-slate-700">
                  Kelas {selectedRombel} ({classStudents.length} siswa)
                </span>
              </>
            )}
            {activeNote?.referenceCode && (
              <>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <ReferenceCodeBadge
                  code={activeNote.referenceCode}
                  label="Kode Rapor"
                  size="xs"
                  showPrefixLabel
                />
              </>
            )}
            {activeStudent?.referenceCode && (
              <>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <ReferenceCodeBadge
                  code={activeStudent.referenceCode}
                  label="Kode Siswa"
                  size="xs"
                />
              </>
            )}
          </>
        }
        actions={
          <>
            <button
              type="button"
              onClick={handleExportAllRecapExcel}
              disabled={students.length === 0}
              className={BTN_SECONDARY}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Rekap Excel</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadClassPdf}
              disabled={classStudents.length === 0}
              className={BTN_SECONDARY}
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>PDF 1 Kelas</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              disabled={!activeStudent}
              className={BTN_PRIMARY}
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Cetak Rapor</span>
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        {/* Sidebar Daftar Murid Rombel */}
        <motion.aside
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, delay: 0.02, ease: EASE_SMOOTH }}
          className="app-card no-print lg:col-span-4 bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-4"
        >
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
              disabled={assignedRombels.length === 0}
              className="w-full h-10 px-3 text-sm bg-white border border-slate-200 hover:border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-700 disabled:bg-slate-50 disabled:text-slate-500"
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
              className="w-full h-10 px-3 text-sm bg-white border border-slate-200 hover:border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-700"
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
            className="w-full h-10 pl-9 pr-3 text-sm bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
          />
        </div>

        {filteredStudents.length === 0 ? (
          <div className="border border-slate-200 rounded-lg bg-slate-50/50 px-4 py-5 text-center text-xs text-slate-500 leading-relaxed">
            {searchQuery.trim()
              ? `Tidak ada siswa yang cocok dengan "${searchQuery.trim()}".`
              : 'Belum ada data siswa di rombel ini.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 max-h-[280px] sm:max-h-[340px] lg:max-h-[460px] overflow-y-auto border border-slate-200 rounded-lg">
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
                    <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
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
        )}
      </motion.aside>

      {/* Main Rapor Preview & PDF Actions */}
      <div className="lg:col-span-8 space-y-5">
        <AnimatedCard delay={0.07} className="no-print bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 flex flex-col gap-3.5">
          <div>
            <h2 className="text-base sm:text-[17px] font-semibold text-slate-900 leading-snug">
              Pratinjau &amp; Cetak Rapor PDF
            </h2>
            <p className="text-xs sm:text-[13px] text-slate-500 mt-0.5 leading-relaxed">
              Format A4 Kurikulum Merdeka · {activeStudent ? activeStudent.name : 'Pilih siswa'}
            </p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4 gap-2 w-full">
            <button
              type="button"
              onClick={handlePrint}
              disabled={!activeStudent}
              className="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 min-h-[40px] py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 text-center"
            >
              <Printer className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">Cetak / Print</span>
            </button>
            <button
              type="button"
              onClick={handleExportAllRecapExcel}
              disabled={students.length === 0}
              title="Ekspor Rekapitulasi Nilai Seluruh Siswa (Excel .xlsx)"
              className="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 min-h-[40px] py-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 disabled:opacity-50 text-center"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">Rekap Excel</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadClassPdf}
              disabled={classStudents.length === 0}
              className="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 min-h-[40px] py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 text-center"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">PDF Kelas {selectedRombel}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadStudentPdf}
              disabled={!activeStudent}
              className="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 min-h-[40px] py-2 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900 disabled:opacity-50 text-center"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">Unduh Rapor PDF</span>
            </button>
          </div>
        </AnimatedCard>

        <AnimatedBanner show={Boolean(pdfFeedback)} bannerKey="rapor-pdf-feedback">
          <div
            role="status"
            className="no-print bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-2.5 rounded-lg text-xs font-medium"
          >
            {pdfFeedback}
          </div>
        </AnimatedBanner>

        {/* Inline Editor untuk Catatan Wali Kelas & Ekstrakurikuler */}
        {activeStudent && activeNote && (
          <AnimatedSection delay={0.12} className="no-print bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-3.5">
            <h3 className="text-sm sm:text-[15px] font-semibold text-slate-900 leading-snug">
              Catatan Wali Kelas &amp; Ekstrakurikuler ({activeStudent.name})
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
                  className="w-full h-10 sm:h-9 px-3 text-sm bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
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
                  className="w-full h-10 sm:h-9 px-3 text-sm bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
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
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700"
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
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 min-h-[40px] sm:min-h-0 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50 transition-colors"
              >
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
                Simpan Catatan Rapor
              </button>
            </div>
            <ConfirmModal
              isOpen={confirmSaveNoteOpen}
              title="Konfirmasi Simpan Catatan Rapor"
              description={
                <>
                  Validasi berhasil. Yakin ingin menyimpan catatan wali kelas &amp; ekstrakurikuler untuk{' '}
                  <span className="font-semibold text-slate-900">
                    {activeStudent?.name || 'murid ini'}
                  </span>
                  ?
                </>
              }
              variant="success"
              confirmLabel="Ya, Simpan Catatan"
              cancelLabel="Batal"
              onCancel={() => setConfirmSaveNoteOpen(false)}
              onConfirm={handleConfirmSaveNote}
            />
          </AnimatedSection>
        )}

        {/* Pengaturan Tanda Tangan Rapor */}
        <AnimatedSection
          delay={0.16}
          data-testid="report-signature-card"
          className="no-print bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-4 text-xs"
        >
          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 flex items-center justify-center shrink-0 mt-0.5">
              <PenLine className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-[15px] font-semibold text-slate-900 leading-snug">
                Tanda Tangan Rapor
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                Penandatangan kepala sekolah, wali kelas per rombel, dan tanggal pengesahan rapor.
                {!canEditSignature && ' Hanya Admin Sekolah yang dapat mengubah pengaturan ini.'}
              </p>
            </div>
          </div>

          <fieldset disabled={!canEditSignature} className="space-y-3 border-0 p-0 m-0 min-w-0">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="sch-head" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Nama Kepala Sekolah
                </label>
                <input
                  id="sch-head"
                  type="text"
                  value={previewSchool.headmasterName}
                  placeholder="Nama & gelar kepala sekolah"
                  onChange={(e) => {
                    setConfirmSaveSignatureOpen(false);
                    setSignatureStatus(null);
                    setSchoolDraft({ ...schoolDraft, headmasterName: e.target.value });
                  }}
                  className="w-full h-10 sm:h-9 px-3 text-sm bg-white border border-slate-200 hover:border-slate-300 rounded-lg disabled:bg-slate-50 disabled:text-slate-600 focus:outline-none focus:ring-2 focus:ring-sky-700"
                />
              </div>
              <div>
                <label htmlFor="sch-nip" className="block text-xs font-medium text-slate-700 mb-1.5">
                  NIP Kepala Sekolah
                </label>
                <input
                  id="sch-nip"
                  type="text"
                  value={previewSchool.headmasterNip}
                  placeholder="NIP (opsional)"
                  onChange={(e) => {
                    setConfirmSaveSignatureOpen(false);
                    setSignatureStatus(null);
                    setSchoolDraft({ ...schoolDraft, headmasterNip: e.target.value });
                  }}
                  className="w-full h-10 sm:h-9 px-3 text-sm font-mono bg-white border border-slate-200 hover:border-slate-300 rounded-lg disabled:bg-slate-50 disabled:text-slate-600 focus:outline-none focus:ring-2 focus:ring-sky-700"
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
                  value={previewSchool.reportDate}
                  placeholder="Contoh: 20 Desember 2025"
                  onChange={(e) => {
                    setConfirmSaveSignatureOpen(false);
                    setSignatureStatus(null);
                    setSchoolDraft({ ...schoolDraft, reportDate: e.target.value });
                  }}
                  className="w-full h-10 sm:h-9 px-3 text-sm bg-white border border-slate-200 hover:border-slate-300 rounded-lg disabled:bg-slate-50 disabled:text-slate-600 focus:outline-none focus:ring-2 focus:ring-sky-700"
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
                      className="text-xs font-mono bg-slate-50 border border-slate-300 rounded px-2 py-0.5 text-slate-700 disabled:opacity-60"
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
                  disabled={!canEditSignature || !selectedRombel}
                  value={selectedRombel ? previewSchool.homeroomTeachers[selectedRombel] || '' : ''}
                  placeholder={
                    selectedRombel ? `Nama wali kelas ${selectedRombel}` : 'Pilih rombel dahulu'
                  }
                  onChange={(e) => {
                    if (!selectedRombel) return;
                    setConfirmSaveSignatureOpen(false);
                    setSignatureStatus(null);
                    setSchoolDraft(
                      setHomeroomTeacherInSchool(schoolDraft, selectedRombel, e.target.value),
                    );
                  }}
                  className="w-full h-10 sm:h-9 px-3 text-sm bg-white border border-slate-200 hover:border-slate-300 rounded-lg disabled:bg-slate-50 disabled:text-slate-600 focus:outline-none focus:ring-2 focus:ring-sky-700"
                />
                {canEditSignature && onOpenClasses && (
                  <p className="mt-1.5 text-[11px] text-slate-500">
                    Untuk mengatur guru pendamping, ruang kelas, &amp; kapasitas, buka menu{' '}
                    <button
                      type="button"
                      onClick={onOpenClasses}
                      className="font-semibold text-sky-800 hover:underline"
                    >
                      Kelas
                    </button>
                    .
                  </p>
                )}
              </div>
            </div>
          </fieldset>

          <AnimatedBanner show={Boolean(signatureError)} bannerKey="rapor-signature-error">
            <div
              role="alert"
              className="bg-rose-50 border border-rose-200 text-rose-900 px-3 py-2 rounded-lg font-medium"
            >
              {signatureError}
            </div>
          </AnimatedBanner>

          <AnimatedBanner show={Boolean(signatureStatus)} bannerKey="rapor-signature-status">
            <div
              role="status"
              className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-3 py-2 rounded-lg font-medium"
            >
              {signatureStatus}
            </div>
          </AnimatedBanner>

          {canEditSignature && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-0.5">
              <span className="text-[11px] text-slate-500">
                {isSignatureDirty
                  ? 'Perubahan tampil langsung di pratinjau. Simpan untuk menerapkan ke unduhan PDF & cloud.'
                  : 'Semua perubahan tanda tangan rapor tersinkronisasi.'}
              </span>
              <button
                type="button"
                disabled={!isSignatureDirty}
                onClick={handleRequestSaveSignature}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 min-h-[40px] sm:min-h-0 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50 transition-colors shrink-0"
              >
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
                Simpan Tanda Tangan
              </button>
            </div>
          )}

          <ConfirmModal
            isOpen={Boolean(canEditSignature && confirmSaveSignatureOpen)}
            title="Konfirmasi Simpan Tanda Tangan Rapor"
            description="Yakin ingin menyimpan perubahan nama kepala sekolah, NIP, tanggal rapor, dan wali kelas ke cloud?"
            variant="success"
            confirmLabel="Ya, Simpan Tanda Tangan"
            cancelLabel="Batal"
            isProcessing={isSavingSignature}
            onCancel={() => setConfirmSaveSignatureOpen(false)}
            onConfirm={handleConfirmSaveSignature}
          />
        </AnimatedSection>

        {/* Lembar Rapor A4 */}
        <AnimatePresence mode="wait" initial={false}>
        {activeStudent ? (
          <motion.article
            key={`${activeStudent.id}-${selectedSemester}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: EASE_SMOOTH }}
            className="app-card print-only-sheet bg-white border border-slate-200/80 rounded-xl p-4 sm:p-6 lg:p-8 space-y-5 sm:space-y-6 text-slate-900"
          >
            <header className="text-center border-b-2 border-sky-900 pb-4 space-y-1">
              <h2 className="text-base sm:text-lg font-bold tracking-tight uppercase text-balance">
                Laporan Hasil Belajar (Rapor) Peserta Didik
              </h2>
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
                <span className="font-semibold text-slate-900 text-right sm:text-left">: {activeStudent.name}</span>
              </div>
              <div className="flex justify-between sm:justify-start gap-2">
                <span className="w-28 text-slate-500 shrink-0">Kelas / Rombel</span>
                <span className="font-semibold text-slate-900 text-right sm:text-left">: Kelas {activeStudent.rombel}</span>
              </div>
              <div className="flex justify-between sm:justify-start gap-2">
                <span className="w-28 text-slate-500 shrink-0">Nomor Induk</span>
                <span className="font-mono font-semibold tabular-nums text-slate-900 text-right sm:text-left">
                  : {activeStudent.nis}
                </span>
              </div>
              <div className="flex justify-between sm:justify-start gap-2">
                <span className="w-28 text-slate-500 shrink-0">Semester</span>
                <span className="font-semibold text-slate-900 text-right sm:text-left">
                  : {selectedSemester === '1' ? '1 (Ganjil)' : '2 (Genap)'}
                </span>
              </div>
              <div className="flex justify-between sm:justify-start gap-2">
                <span className="w-28 text-slate-500 shrink-0">Jenis Kelamin</span>
                <span className="font-semibold text-slate-900 text-right sm:text-left">
                  : {activeStudent.gender === 'L' ? 'Laki-laki' : 'Perempuan'}
                </span>
              </div>
              <div className="flex justify-between sm:justify-start gap-2">
                <span className="w-28 text-slate-500 shrink-0">Tahun Ajaran</span>
                <span className="font-semibold text-slate-900 text-right sm:text-left">: {school.academicYear}</span>
              </div>
            </div>

            <div className="overflow-x-auto" data-table-unbounded="true">
              <table data-no-sticky-head="true" className="w-full min-w-[620px] border-collapse border border-slate-300 text-xs">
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
                        {summary.gradingMethodMeta && (
                          <div className="text-[10px] font-normal text-sky-800 mt-0.5">
                            Metode: {summary.gradingMethodMeta.methodLabel} (v
                            {summary.gradingMethodMeta.version})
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
                        <div>{summary.nilaiRapor ?? '-'}</div>
                        {summary.gradingMethodMeta?.convertedValue &&
                          summary.gradingMethodMeta.convertedValue !==
                            String(summary.nilaiRapor ?? '') && (
                            <div className="text-[10px] font-normal text-slate-500">
                              {summary.gradingMethodMeta.convertedValue}
                            </div>
                          )}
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

            <footer className="pt-4 grid grid-cols-1 sm:grid-cols-3 print:grid-cols-3 gap-6 sm:gap-4 text-center text-xs">
              <div>
                <p>Mengetahui,</p>
                <p>Orang Tua / Wali Murid</p>
                <div className="h-12 sm:h-14" />
                <p className="font-medium">( ...................................... )</p>
              </div>
              <div>
                <p>Mengetahui,</p>
                <p>Kepala Sekolah</p>
                <div className="h-12 sm:h-14" />
                <p className="font-semibold underline">
                  {previewSchool.headmasterName || '( ...................................... )'}
                </p>
                {previewSchool.headmasterNip && (
                  <p className="text-xs text-slate-500 font-mono mt-0.5">
                    NIP. {previewSchool.headmasterNip}
                  </p>
                )}
              </div>
              <div>
                <p>{previewSchool.reportDate || '....................'}</p>
                <p>Wali Kelas {activeStudent.rombel}</p>
                <div className="h-12 sm:h-14" />
                <p className="font-semibold underline">
                  {previewSchool.homeroomTeachers[activeStudent.rombel] ||
                    `Wali Kelas ${activeStudent.rombel}`}
                </p>
              </div>
            </footer>
          </motion.article>
        ) : (
          <motion.div
            key="rapor-empty"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: EASE_SMOOTH }}
            className="app-card bg-white border border-slate-200/80 rounded-xl px-5 py-8 sm:p-10 text-center text-sm text-slate-600 leading-relaxed"
          >
            Pilih kelas yang memiliki daftar murid untuk melihat pratinjau rapor.
          </motion.div>
        )}
        </AnimatePresence>
      </div>
    </div>
    </div>
  );
};
