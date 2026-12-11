import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ChevronDown, Download, FileSpreadsheet, FileText, Save, Search, SlidersHorizontal } from 'lucide-react';
import { ConfirmModal } from './ConfirmModal';
import { AnimatedBanner, AnimatedSection, EASE_SMOOTH } from './MotionPrimitives';
import type {
  GradeLevel,
  GradingConfig,
  RombelId,
  SchoolMemberRecord,
  SchoolProfile,
  Semester,
  Student,
  StudentSubjectGrade,
  SubjectInfo,
} from '../types/rapor';
import {
  applyKktpScoreUpdate,
  calculateAverage,
  calculateClassAttendanceStats,
  canEditSubjectGrade,
  clampAttendanceCount,
  clampScore,
  computeGradeSummary,
  createEmptyGrade,
  formatRombelsListSummary,
  getAssignedRombels,
  getEffectiveAdminRombels,
  getKktpScoresForTp,
  getSchoolRombelsFromStudents,
  getSlmKeys,
  getSubjectsForRombel,
  getTpKeys,
  isSubjectAssignedToRombel,
  normalizeTpKktpCounts,
  resolveSubjectForRombel,
  sortStudentsAlphabetically,
} from '../utils/grading';
import { formatCloudErrorMessage } from '../services/raporStorage';
import { downloadRekapMapelPdf } from '../utils/pdfGenerator';

interface GradebookSheetProps {
  students: Student[];
  subjects: SubjectInfo[];
  grades: Record<string, StudentSubjectGrade>;
  config: GradingConfig;
  school: SchoolProfile;
  selectedRombel: RombelId;
  selectedSubjectId: string;
  selectedSemester: Semester;
  onChangeRombel: (rombel: RombelId) => void;
  onChangeSubject: (subjectId: string) => void;
  onChangeSemester: (semester: Semester) => void;
  onUpdateGrade: (updated: StudentSubjectGrade) => void;
  onSaveGrades?: (records: StudentSubjectGrade[]) => Promise<void>;
  onOpenStudentRapor: (studentId: string) => void;
  onOpenSubjectModal: () => void;
  onOpenSettings: () => void;
  isAdmin?: boolean;
  isSignedIn?: boolean;
  currentMember?: SchoolMemberRecord | null;
  currentUserUid?: string;
}

const GRADE_LEVELS: GradeLevel[] = [1, 2, 3, 4, 5, 6];

export const GradebookSheet: React.FC<GradebookSheetProps> = ({
  students,
  subjects,
  grades,
  config,
  school,
  selectedRombel,
  selectedSubjectId,
  selectedSemester,
  onChangeRombel,
  onChangeSubject,
  onChangeSemester,
  onUpdateGrade,
  onSaveGrades,
  onOpenStudentRapor,
  onOpenSubjectModal,
  onOpenSettings,
  isAdmin = false,
  isSignedIn = false,
  currentMember,
  currentUserUid,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [draftGrades, setDraftGrades] = useState<Record<string, StudentSubjectGrade>>({});
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [isSavingGrades, setIsSavingGrades] = useState(false);
  const gradeTableRef = useRef<HTMLTableElement>(null);

  const effectiveGrades = useMemo(
    () => ({ ...grades, ...draftGrades }),
    [grades, draftGrades],
  );

  useEffect(() => {
    setConfirmSaveOpen(false);
    setValidationError(null);
  }, [selectedRombel, selectedSubjectId, selectedSemester]);

  const activeGradeLevel = (Number(selectedRombel.charAt(0)) || 1) as GradeLevel;
  const activeSuffix = selectedRombel ? selectedRombel.slice(1) : 'A';

  const schoolRombels = useMemo(() => getSchoolRombelsFromStudents(students), [students]);
  const assignedRombels = useMemo(
    () =>
      isAdmin
        ? getEffectiveAdminRombels(students, subjects)
        : getAssignedRombels(subjects, schoolRombels),
    [isAdmin, students, subjects, schoolRombels],
  );
  const activeGradeRombels = useMemo(() => {
    const forGrade = schoolRombels.filter((r) => Number(r.charAt(0)) === activeGradeLevel);
    if (forGrade.length > 0) return forGrade;
    return assignedRombels.filter((r) => Number(r.charAt(0)) === activeGradeLevel);
  }, [schoolRombels, assignedRombels, activeGradeLevel]);

  const availableSubjects = useMemo(
    () => getSubjectsForRombel(selectedRombel, subjects),
    [selectedRombel, subjects],
  );

  const activeSubject: SubjectInfo | null = useMemo(() => {
    if (availableSubjects.length === 0) return null;
    return availableSubjects.find((s) => s.id === selectedSubjectId) || availableSubjects[0];
  }, [availableSubjects, selectedSubjectId]);

  const resolvedActiveSubject: SubjectInfo | null = useMemo(() => {
    if (!activeSubject) return null;
    return resolveSubjectForRombel(activeSubject, selectedRombel);
  }, [activeSubject, selectedRombel]);

  const canGradeCurrentSelection = useMemo(() => {
    if (!activeSubject) return false;
    return canEditSubjectGrade(
      activeSubject.id,
      selectedRombel,
      subjects,
      isAdmin,
      currentMember,
      currentUserUid,
    );
  }, [activeSubject, selectedRombel, subjects, isAdmin, currentMember, currentUserUid]);

  const tpKeys = useMemo(
    () => getTpKeys(resolvedActiveSubject?.tpCount ?? 4),
    [resolvedActiveSubject?.tpCount],
  );
  const tpKktpCounts = useMemo(
    () => normalizeTpKktpCounts(resolvedActiveSubject?.tpKktpCounts, tpKeys.length),
    [resolvedActiveSubject?.tpKktpCounts, tpKeys.length],
  );
  const totalFormatifCols = useMemo(
    () => tpKktpCounts.reduce((acc, c) => acc + (c > 1 ? c + 1 : 1), 0),
    [tpKktpCounts],
  );
  const slmKeys = useMemo(
    () => getSlmKeys(resolvedActiveSubject?.slmCount ?? 2),
    [resolvedActiveSubject?.slmCount],
  );

  const classStudents = useMemo(() => {
    return sortStudentsAlphabetically(students.filter((s) => s.rombel === selectedRombel));
  }, [students, selectedRombel]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return classStudents;
    return classStudents.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.nis.toLowerCase().includes(q) ||
        Boolean(s.nik && s.nik.toLowerCase().includes(q)),
    );
  }, [classStudents, searchQuery]);

  const rowModels = useMemo(() => {
    if (!resolvedActiveSubject) return [];
    return filteredStudents.map((student) => {
      const key = `${selectedSemester}_${selectedRombel}_${resolvedActiveSubject.id}_${student.id}`;
      const record =
        effectiveGrades[key] ||
        createEmptyGrade(student.id, selectedRombel, resolvedActiveSubject.id, selectedSemester);
      const summary = computeGradeSummary(student.name, resolvedActiveSubject, record, config);
      return { student, record, summary };
    });
  }, [filteredStudents, effectiveGrades, selectedSemester, selectedRombel, resolvedActiveSubject, config]);

  useLayoutEffect(() => {
    const table = gradeTableRef.current;
    if (!table) return;

    const headerCells = Array.from(
      table.querySelectorAll<HTMLElement>('thead tr:first-child [data-sticky-column]'),
    );
    const stickyCells = Array.from(table.querySelectorAll<HTMLElement>('[data-sticky-column]'));
    const updateStickyOffsets = () => {
      headerCells.forEach((cell) => {
        cell.style.left = '';
      });
      const firstLeft = headerCells[0]?.getBoundingClientRect().left ?? 0;
      const offsets = headerCells.map(
        (cell) => cell.getBoundingClientRect().left - firstLeft,
      );

      stickyCells.forEach((cell) => {
        const index = Number(cell.dataset.stickyColumn);
        cell.style.left = `${offsets[index] ?? 0}px`;
      });
    };

    updateStickyOffsets();
    const observer = new ResizeObserver(updateStickyOffsets);
    observer.observe(table);
    headerCells.forEach((cell) => observer.observe(cell));
    return () => observer.disconnect();
  }, [filteredStudents, selectedRombel, selectedSubjectId, totalFormatifCols, slmKeys.length]);

  const classStats = useMemo(() => {
    if (!resolvedActiveSubject) {
      return {
        hadirPct: 100,
        sakitPct: 0,
        ijinPct: 0,
        alfaPct: 0,
        gradedCount: 0,
        avgFinal: null,
      };
    }
    const allRecords = classStudents.map((student) => {
      const key = `${selectedSemester}_${selectedRombel}_${resolvedActiveSubject.id}_${student.id}`;
      return (
        effectiveGrades[key] ||
        createEmptyGrade(student.id, selectedRombel, resolvedActiveSubject.id, selectedSemester)
      );
    });
    const attStats = calculateClassAttendanceStats(
      allRecords.map((r) => r.attendance),
      config,
    );

    const validScores = allRecords
      .map((r, idx) =>
        computeGradeSummary(classStudents[idx].name, resolvedActiveSubject, r, config).nilaiRapor,
      )
      .filter((n): n is number => n !== null);

    const avgFinal =
      validScores.length > 0
        ? Math.round(validScores.reduce((a, b) => a + b, 0) / validScores.length)
        : null;

    return {
      ...attStats,
      gradedCount: validScores.length,
      avgFinal,
    };
  }, [classStudents, effectiveGrades, selectedSemester, selectedRombel, resolvedActiveSubject, config]);

  const dirtyList = useMemo(() => Object.values(draftGrades), [draftGrades]);

  const stageDraftGrade = (updated: StudentSubjectGrade) => {
    setFeedbackMessage(null);
    setConfirmSaveOpen(false);
    setDraftGrades((prev) => ({
      ...prev,
      [updated.id]: updated,
    }));
  };

  const handleAttendanceChange = (
    record: StudentSubjectGrade,
    field: 'sakit' | 'ijin' | 'alfa',
    raw: string,
  ) => {
    if (raw !== '') {
      const n = Number(raw);
      if (Number.isNaN(n) || n < 0 || n > 365 || !Number.isInteger(n)) {
        setValidationError(`Jumlah absensi (${field}) harus bilangan bulat antara 0 sampai 365 hari.`);
        return;
      }
    }
    setValidationError(null);
    const parsed = raw === '' ? 0 : clampAttendanceCount(Number(raw));
    stageDraftGrade({
      ...record,
      attendance: {
        ...record.attendance,
        [field]: parsed,
      },
    });
  };

  const handleParticipationChange = (
    record: StudentSubjectGrade,
    field: 'keaktifan' | 'sikap',
    raw: string,
  ) => {
    if (raw !== '') {
      const n = Number(raw);
      if (Number.isNaN(n) || n < 0 || n > 100 || !Number.isInteger(n)) {
        setValidationError(`Nilai ${field} harus bilangan bulat antara 0 sampai 100.`);
        return;
      }
    }
    setValidationError(null);
    const parsed = raw === '' ? null : clampScore(Number(raw));
    stageDraftGrade({
      ...record,
      participation: {
        ...(record.participation || { keaktifan: null, sikap: null }),
        [field]: parsed,
      },
    });
  };

  const handleKktpChange = (
    record: StudentSubjectGrade,
    field: `tp${number}`,
    kktpIdx: number,
    kktpCount: number,
    raw: string,
  ) => {
    if (raw !== '') {
      const n = Number(raw);
      if (Number.isNaN(n) || n < 0 || n > 100 || !Number.isInteger(n)) {
        setValidationError(
          `Nilai ${field.toUpperCase()} KKTP ${kktpIdx + 1} harus bilangan bulat antara 0 sampai 100.`,
        );
        return;
      }
    }
    setValidationError(null);
    const parsed = raw === '' ? null : clampScore(Number(raw));
    const updatedScores = applyKktpScoreUpdate(record, field, kktpIdx, kktpCount, parsed);
    stageDraftGrade({
      ...record,
      formative: updatedScores.formative,
      kktpScores: updatedScores.kktpScores,
    });
  };

  const handleSummativeChange = (
    record: StudentSubjectGrade,
    field: `slm${number}` | 'sas',
    raw: string,
  ) => {
    if (raw !== '') {
      const n = Number(raw);
      if (Number.isNaN(n) || n < 0 || n > 100 || !Number.isInteger(n)) {
        setValidationError(`Nilai ${field.toUpperCase()} harus bilangan bulat antara 0 sampai 100.`);
        return;
      }
    }
    setValidationError(null);
    const parsed = raw === '' ? null : clampScore(Number(raw));
    stageDraftGrade({
      ...record,
      summative: {
        ...record.summative,
        [field]: parsed,
      },
    });
  };

  const validateGradeRecord = (rec: StudentSubjectGrade): string | null => {
    const attFields = [
      ['Sakit', rec.attendance.sakit],
      ['Ijin', rec.attendance.ijin],
      ['Alfa', rec.attendance.alfa],
    ] as const;
    for (const [label, val] of attFields) {
      if (!Number.isInteger(val) || val < 0 || val > 365) {
        return `Absensi ${label} tidak valid (harus 0–365).`;
      }
    }
    const scoresToCheck: Array<[string, number | null | undefined]> = [
      ['Keaktifan', rec.participation?.keaktifan],
      ['Sikap', rec.participation?.sikap],
      ['SAS', rec.summative.sas],
      ...tpKeys.map((k) => [k.toUpperCase(), rec.formative[k]] as [string, number | null | undefined]),
      ...slmKeys.map((k) => [k.toUpperCase(), rec.summative[k]] as [string, number | null | undefined]),
    ];
    for (const [label, val] of scoresToCheck) {
      if (val !== null && val !== undefined && (!Number.isInteger(val) || val < 0 || val > 100)) {
        return `Nilai ${label} tidak valid (harus 0–100).`;
      }
    }
    if (rec.kktpScores) {
      for (const [tpIdx, key] of tpKeys.entries()) {
        const count = tpKktpCounts[tpIdx] ?? 1;
        const arr = rec.kktpScores[key];
        if (Array.isArray(arr)) {
          for (let kIdx = 0; kIdx < count; kIdx++) {
            const kVal = arr[kIdx];
            if (kVal !== null && kVal !== undefined && (!Number.isInteger(kVal) || kVal < 0 || kVal > 100)) {
              return `Nilai ${key.toUpperCase()} KKTP ${kIdx + 1} tidak valid (harus 0–100).`;
            }
          }
        }
      }
    }
    return null;
  };

  const handleRequestSaveGrades = () => {
    if (dirtyList.length === 0) {
      setValidationError('Belum ada perubahan nilai untuk disimpan.');
      return;
    }
    for (const rec of dirtyList) {
      const err = validateGradeRecord(rec);
      if (err) {
        setValidationError(err);
        return;
      }
    }
    setValidationError(null);
    setConfirmSaveOpen(true);
  };

  const handleConfirmSaveGrades = async () => {
    if (dirtyList.length === 0 || isSavingGrades) return;
    setIsSavingGrades(true);
    setValidationError(null);
    try {
      if (onSaveGrades) {
        await onSaveGrades(dirtyList);
      } else {
        for (const rec of dirtyList) {
          onUpdateGrade(rec);
        }
      }
      const savedCount = dirtyList.length;
      setDraftGrades({});
      setConfirmSaveOpen(false);
      setFeedbackMessage(`Berhasil memvalidasi & menyimpan ${savedCount} data nilai siswa.`);
    } catch (err) {
      setValidationError(`Gagal menyimpan nilai ke cloud: ${formatCloudErrorMessage(err)}`);
    } finally {
      setIsSavingGrades(false);
    }
  };

  const handleExportCsv = () => {
    if (!resolvedActiveSubject) return;
    const header = [
      'No',
      'Nomor Induk',
      'Nama Murid',
      'JK',
      'S',
      'I',
      'A',
      'HADIR (H)',
      'Nilai Kehadiran',
      'Keaktifan dan Partisipasi',
      'Sikap dan Perilaku',
      ...tpKeys.flatMap((k, tpIdx) => {
        const count = tpKktpCounts[tpIdx] ?? 1;
        const kCols = Array.from({ length: count }, (_, kIdx) => `${k.toUpperCase()}_KKTP${kIdx + 1}`);
        return count > 1 ? [...kCols, `${k.toUpperCase()}_RATA`] : kCols;
      }),
      'Rata Formatif',
      ...slmKeys.map((k) => k.toUpperCase()),
      'Rata Sumatif',
      'SAS',
      'Nilai Akhir Rapor',
      'Predikat',
    ];
    const lines = [
      `Rekapitulasi Kehadiran & Nilai - Kelas ${selectedRombel} - ${resolvedActiveSubject.name}`,
      `Guru Mapel,${resolvedActiveSubject.teacherName || '-'},Semester ${selectedSemester},Tahun Ajaran ${school.academicYear},Hari Efektif,${config.hariEfektif}`,
      header.join(','),
      ...classStudents.map((student, idx) => {
        const key = `${selectedSemester}_${selectedRombel}_${resolvedActiveSubject.id}_${student.id}`;
        const g =
          effectiveGrades[key] ||
          createEmptyGrade(student.id, selectedRombel, resolvedActiveSubject.id, selectedSemester);
        const s = computeGradeSummary(student.name, resolvedActiveSubject, g, config);
        return [
          idx + 1,
          student.nis,
          `"${student.name}"`,
          student.gender,
          g.attendance.sakit,
          g.attendance.ijin,
          g.attendance.alfa,
          s.hadir,
          s.nilaiKehadiran,
          g.participation?.keaktifan ?? '',
          g.participation?.sikap ?? '',
          ...tpKeys.flatMap((k, tpIdx) => {
            const count = tpKktpCounts[tpIdx] ?? 1;
            const kVals = getKktpScoresForTp(g, k, count);
            const avgTp = calculateAverage(kVals);
            const formatted = kVals.map((v) => v ?? '');
            return count > 1 ? [...formatted, avgTp ?? ''] : formatted;
          }),
          s.rataFormatif ?? '',
          ...slmKeys.map((k) => g.summative[k] ?? ''),
          s.rataSumatif ?? '',
          g.summative.sas ?? '',
          s.nilaiRapor ?? '',
          s.predikat.kode,
        ].join(',');
      }),
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Rekap_${selectedRombel}_${resolvedActiveSubject.code}_Sem${selectedSemester}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    setFeedbackMessage(`CSV ${selectedRombel} · ${resolvedActiveSubject.shortName} berhasil diunduh.`);
  };

  const handleExportRekapPdf = () => {
    if (!resolvedActiveSubject) return;
    const filename = downloadRekapMapelPdf(
      selectedRombel,
      resolvedActiveSubject,
      classStudents,
      school,
      selectedSemester,
      config,
      effectiveGrades,
    );
    setFeedbackMessage(`PDF ${filename} berhasil dibuat.`);
  };

  return (
    <div className="space-y-5">
      {/* Workspace Filter Bar: Rombel (1A-6D), Mata Pelajaran, Semester */}
      <AnimatedSection delay={0.02} className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-2.5 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-[13px] text-slate-500 leading-relaxed">
              <span>{isAdmin ? 'Akses Admin:' : 'Kelas Tanggung Jawab:'}</span>
              <span className="font-medium text-sky-900">
                {isAdmin
                  ? `Semua Rombel & Mapel (${subjects.length} Mapel · ${formatRombelsListSummary(assignedRombels, schoolRombels)})`
                  : `${subjects.length} Mapel (${formatRombelsListSummary(assignedRombels, schoolRombels)})`}
              </span>
              {selectedRombel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Wali Kelas: {school.homeroomTeachers[selectedRombel] || `Wali Kelas ${selectedRombel}`}</span>
                </>
              )}
              {resolvedActiveSubject && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-slate-700" data-testid="subject-teacher-badge">
                    Guru Mapel: {resolvedActiveSubject.teacherName || 'Belum diisi'}
                  </span>
                </>
              )}
            </div>
            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
              <div
                role="group"
                aria-label="Tingkat Kelas"
                className="grid grid-cols-3 sm:grid-cols-6 lg:inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-full lg:w-auto"
              >
                {GRADE_LEVELS.map((lvl) => {
                  const assignedInGrade = assignedRombels.filter(
                    (r) => Number(r.charAt(0)) === lvl,
                  );
                  const isAllowed = assignedInGrade.length > 0;
                  const targetRombel = assignedInGrade.includes(`${lvl}${activeSuffix}`)
                    ? `${lvl}${activeSuffix}`
                    : assignedInGrade[0];
                  return (
                    <button
                      key={lvl}
                      type="button"
                      disabled={!isAllowed}
                      title={
                        isAllowed
                          ? `Pilih Kelas ${lvl}`
                          : `Tidak ada rombel aktif / tanggung jawab mengajar di Kelas ${lvl}`
                      }
                      onClick={() => targetRombel && onChangeRombel(targetRombel)}
                      className={`min-h-[38px] lg:min-h-0 flex items-center justify-center px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        activeGradeLevel === lvl
                          ? 'bg-white text-slate-900 shadow-sm'
                          : isAllowed
                            ? 'text-slate-600 hover:text-slate-900'
                            : 'text-slate-400 opacity-45 cursor-not-allowed'
                      }`}
                    >
                      Kelas {lvl}
                    </button>
                  );
                })}
              </div>

              {activeGradeRombels.length > 0 && (
                <div
                  role="group"
                  aria-label="Rombel"
                  className="grid grid-cols-4 sm:inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-full sm:w-auto"
                >
                  {activeGradeRombels.map((id) => {
                    const isAllowed = assignedRombels.includes(id);
                    return (
                      <button
                        key={id}
                        type="button"
                        disabled={!isAllowed}
                        title={
                          isAllowed
                            ? `Pilih Rombel ${id}`
                            : `Rombel ${id} bukan tanggung jawab mengajar Anda`
                        }
                        onClick={() => onChangeRombel(id)}
                        className={`min-h-[38px] lg:min-h-0 flex items-center justify-center px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                          selectedRombel === id
                            ? 'bg-sky-800 text-white'
                            : isAllowed
                              ? 'text-slate-700 hover:bg-white/70'
                              : 'text-slate-400 opacity-45 cursor-not-allowed'
                        }`}
                      >
                        {id}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 w-full lg:w-auto lg:flex lg:items-end">
            <div className="sm:col-span-8 lg:w-[380px] lg:flex-initial min-w-0">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="select-mapel"
                  className="block text-xs font-medium text-slate-600"
                >
                  Mata Pelajaran
                </label>
                {resolvedActiveSubject && (
                  <span className="text-xs font-mono text-sky-800 font-semibold tabular-nums">
                    {resolvedActiveSubject.tpCount} TP · {resolvedActiveSubject.slmCount} SLM
                  </span>
                )}
              </div>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div className="relative w-full sm:flex-1 min-w-0">
                  <select
                    id="select-mapel"
                    value={resolvedActiveSubject?.id || ''}
                    onChange={(e) => onChangeSubject(e.target.value)}
                    disabled={availableSubjects.length === 0}
                    className="appearance-none w-full h-10 pl-3 pr-9 text-sm font-medium bg-white border border-slate-300 rounded-lg text-slate-900 truncate hover:border-slate-400 focus:outline-none focus:border-sky-700 focus:ring-2 focus:ring-sky-700/20 disabled:bg-slate-50 disabled:text-slate-500 disabled:border-slate-200 disabled:cursor-not-allowed"
                  >
                    {availableSubjects.length === 0 ? (
                      <option value="">
                        {selectedRombel
                          ? `Belum ada mapel di kelas ${selectedRombel}`
                          : 'Belum ada mata pelajaran'}
                      </option>
                    ) : (
                      availableSubjects.map((sub) => {
                        const resolved = resolveSubjectForRombel(sub, selectedRombel);
                        const isMapped =
                          !isAdmin || isSubjectAssignedToRombel(sub.id, selectedRombel, subjects);
                        return (
                          <option key={sub.id} value={sub.id}>
                            {sub.code} — {sub.name} ({resolved.tpCount} TP, {resolved.slmCount} SLM)
                            {resolved.teacherName ? ` · ${resolved.teacherName}` : ''}
                            {!isMapped ? ' · di luar pemetaan rombel' : ''}
                          </option>
                        );
                      })
                    )}
                  </select>
                  <ChevronDown
                    className={`w-4 h-4 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 ${
                      availableSubjects.length === 0 ? 'text-slate-400' : 'text-slate-500'
                    }`}
                    aria-hidden="true"
                  />
                </div>
                <button
                  type="button"
                  onClick={onOpenSubjectModal}
                  className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 text-xs font-medium text-sky-900 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 transition-colors whitespace-nowrap shrink-0"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                  {isAdmin ? 'Atur Mapel' : 'Buat / Atur Mapel Saya'}
                </button>
              </div>
            </div>

            <div className="sm:col-span-4 lg:w-36 lg:shrink-0">
              <label
                htmlFor="select-semester"
                className="block text-xs font-medium text-slate-600 mb-1.5"
              >
                Semester
              </label>
              <select
                id="select-semester"
                value={selectedSemester}
                onChange={(e) => onChangeSemester(e.target.value as Semester)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-700"
              >
                <option value="1">Semester 1</option>
                <option value="2">Semester 2</option>
              </select>
            </div>
          </div>
        </div>

        {/* Ringkasan Kelas & Komposisi Bobot Nilai (Simetris, Tanpa Singkatan) */}
        <div className="pt-4 border-t border-slate-200/80 space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-3.5 lg:gap-0 lg:divide-x lg:divide-slate-200/80">
            <div className="bg-slate-50/80 lg:bg-transparent border border-slate-200/70 lg:border-0 rounded-lg lg:rounded-none p-3 sm:p-3.5 lg:p-0 lg:pr-5 flex flex-col justify-between">
              <div className="text-xs font-medium text-slate-500">Rombongan Belajar</div>
              <div className="text-base sm:text-lg font-semibold text-slate-900 tabular-nums mt-1 leading-snug">
                {selectedRombel ? `Kelas ${selectedRombel}` : 'Belum Dipilih'} ({classStudents.length} Siswa)
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular-nums leading-snug">
                {config.hariEfektif} Hari Efektif Belajar
              </div>
            </div>

            <div className="bg-slate-50/80 lg:bg-transparent border border-slate-200/70 lg:border-0 rounded-lg lg:rounded-none p-3 sm:p-3.5 lg:p-0 lg:px-5 flex flex-col justify-between">
              <div className="text-xs font-medium text-slate-500">Persentase Kehadiran</div>
              <div className="text-base sm:text-lg font-semibold text-emerald-700 tabular-nums mt-1 leading-snug">
                {classStudents.length > 0 ? `${classStats.hadirPct}% Hadir` : 'Belum Ada Data'}
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular-nums leading-snug">
                {classStudents.length > 0
                  ? `Sakit ${classStats.sakitPct}% · Ijin ${classStats.ijinPct}% · Alfa ${classStats.alfaPct}%`
                  : 'Menunggu data siswa'}
              </div>
            </div>

            <div className="bg-slate-50/80 lg:bg-transparent border border-slate-200/70 lg:border-0 rounded-lg lg:rounded-none p-3 sm:p-3.5 lg:p-0 lg:px-5 flex flex-col justify-between">
              <div className="text-xs font-medium text-slate-500">Kelengkapan Penilaian</div>
              <div className="text-base sm:text-lg font-semibold text-slate-900 tabular-nums mt-1 leading-snug">
                {classStats.gradedCount} dari {classStudents.length} Siswa
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular-nums leading-snug">
                {classStudents.length === 0
                  ? 'Belum ada siswa di rombel ini'
                  : classStudents.length - classStats.gradedCount === 0
                    ? 'Semua siswa sudah dinilai'
                    : `${classStudents.length - classStats.gradedCount} siswa belum dinilai`}
              </div>
            </div>

            <div className="bg-slate-50/80 lg:bg-transparent border border-slate-200/70 lg:border-0 rounded-lg lg:rounded-none p-3 sm:p-3.5 lg:p-0 lg:pl-5 flex flex-col justify-between">
              <div className="text-xs font-medium text-slate-500">Rata-rata Nilai Akhir</div>
              <div className="text-base sm:text-lg font-semibold text-sky-800 tabular-nums mt-1 leading-snug">
                {classStats.avgFinal !== null ? `${classStats.avgFinal}` : 'Belum Ada Nilai'}
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular-nums leading-snug">
                Kriteria Ketercapaian Minimal: {config.kkm}
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200/80">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <span className="text-xs sm:text-[13px] font-semibold text-slate-700">
                Komposisi Bobot Nilai Akhir Rapor
              </span>
              <span className="text-xs font-medium text-slate-500 tabular-nums">
                Total Bobot:{' '}
                {config.bobotKehadiran +
                  config.bobotKeaktifan +
                  config.bobotSikap +
                  config.bobotFormatif +
                  config.bobotSumatif +
                  config.bobotSas}
                %
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3 lg:gap-0 lg:divide-x lg:divide-slate-200/80">
              <div className="bg-slate-50/80 lg:bg-transparent border border-slate-200/70 lg:border-0 rounded-lg lg:rounded-none p-2.5 sm:p-3 lg:p-0 lg:pr-4 flex flex-col justify-between">
                <div className="text-xs text-slate-600 leading-snug">Kehadiran</div>
                <div className="text-base font-semibold text-slate-900 tabular-nums mt-1">
                  {config.bobotKehadiran}%
                </div>
              </div>
              <div className="bg-slate-50/80 lg:bg-transparent border border-slate-200/70 lg:border-0 rounded-lg lg:rounded-none p-2.5 sm:p-3 lg:p-0 lg:px-4 flex flex-col justify-between">
                <div className="text-xs text-slate-600 leading-snug">Keaktifan &amp; Partisipasi</div>
                <div className="text-base font-semibold text-slate-900 tabular-nums mt-1">
                  {config.bobotKeaktifan}%
                </div>
              </div>
              <div className="bg-slate-50/80 lg:bg-transparent border border-slate-200/70 lg:border-0 rounded-lg lg:rounded-none p-2.5 sm:p-3 lg:p-0 lg:px-4 flex flex-col justify-between">
                <div className="text-xs text-slate-600 leading-snug">Sikap &amp; Perilaku</div>
                <div className="text-base font-semibold text-slate-900 tabular-nums mt-1">
                  {config.bobotSikap}%
                </div>
              </div>
              <div className="bg-slate-50/80 lg:bg-transparent border border-slate-200/70 lg:border-0 rounded-lg lg:rounded-none p-2.5 sm:p-3 lg:p-0 lg:px-4 flex flex-col justify-between">
                <div className="text-xs text-slate-600 leading-snug">Asesmen Formatif</div>
                <div className="text-base font-semibold text-slate-900 tabular-nums mt-1">
                  {config.bobotFormatif}%
                </div>
              </div>
              <div className="bg-slate-50/80 lg:bg-transparent border border-slate-200/70 lg:border-0 rounded-lg lg:rounded-none p-2.5 sm:p-3 lg:p-0 lg:px-4 flex flex-col justify-between">
                <div className="text-xs text-slate-600 leading-snug">Asesmen Sumatif</div>
                <div className="text-base font-semibold text-slate-900 tabular-nums mt-1">
                  {config.bobotSumatif}%
                </div>
              </div>
              <div className="bg-slate-50/80 lg:bg-transparent border border-slate-200/70 lg:border-0 rounded-lg lg:rounded-none p-2.5 sm:p-3 lg:p-0 lg:pl-4 flex flex-col justify-between">
                <div className="text-xs text-slate-600 leading-snug">Sumatif Akhir Semester</div>
                <div className="text-base font-semibold text-slate-900 tabular-nums mt-1">
                  {config.bobotSas}%
                </div>
              </div>
            </div>
          </div>
        </div>
      </AnimatedSection>

      {/* Toolbar & Actions */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, delay: 0.08, ease: EASE_SMOOTH }}
        className="flex flex-col lg:flex-row lg:items-center justify-between gap-3"
      >
        <div className="relative w-full lg:w-80">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama murid atau NIS..."
            aria-label="Cari nama murid atau NIS"
            className="w-full h-10 pl-9 pr-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-700"
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:flex lg:items-center gap-2 w-full lg:w-auto">
          {feedbackMessage && (
            <span className="col-span-2 sm:col-span-3 lg:col-span-1 text-xs text-emerald-700 font-medium lg:mr-2" role="status">
              {feedbackMessage}
            </span>
          )}
          <button
            type="button"
            onClick={handleRequestSaveGrades}
            disabled={!activeSubject || dirtyList.length === 0 || isSavingGrades}
            className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-2 px-4 min-h-[40px] lg:min-h-0 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Save className="w-4 h-4" aria-hidden="true" />
            {dirtyList.length > 0 ? `Simpan Nilai (${dirtyList.length})` : 'Simpan Nilai'}
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!activeSubject}
            className="inline-flex items-center justify-center gap-2 px-3.5 sm:px-4 min-h-[40px] lg:min-h-0 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
            Unduh CSV
          </button>
          <button
            type="button"
            onClick={handleExportRekapPdf}
            disabled={!activeSubject}
            className="inline-flex items-center justify-center gap-2 px-3.5 sm:px-4 min-h-[40px] lg:min-h-0 py-2 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            Cetak Rekap PDF
          </button>
        </div>
      </motion.div>

      <AnimatedBanner show={Boolean(validationError)} bannerKey="gradebook-validation-error">
        <div
          role="alert"
          className="bg-rose-50 border border-rose-200 text-rose-900 px-4 py-2.5 rounded-xl text-xs font-medium"
        >
          {validationError}
        </div>
      </AnimatedBanner>

      <ConfirmModal
        isOpen={confirmSaveOpen}
        title="Konfirmasi Simpan Nilai"
        description={
          <>
            Validasi nilai berhasil. Yakin ingin menyimpan{' '}
            <span className="font-semibold text-slate-900">
              {dirtyList.length} perubahan data nilai
            </span>{' '}
            siswa Kelas <span className="font-semibold">{selectedRombel}</span> (
            {resolvedActiveSubject?.shortName}) ke cloud?
          </>
        }
        variant="success"
        confirmLabel="Ya, Simpan Nilai"
        cancelLabel="Batal"
        isProcessing={isSavingGrades}
        onCancel={() => setConfirmSaveOpen(false)}
        onConfirm={handleConfirmSaveGrades}
      />

      {/* Spreadsheet Gradebook Table */}
      <AnimatedSection
        delay={0.14}
        className="bg-white border border-slate-200 rounded-xl overflow-hidden"
      >
        {students.length === 0 ? (
          <div className="px-5 py-8 sm:p-10 text-center space-y-3">
            <h2 className="text-base font-semibold text-slate-900">
              Belum Ada Data Siswa di Sekolah Ini
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
              {isAdmin
                ? 'Impor seluruh data siswa dari file Excel (.XLSX) atau tambahkan siswa secara manual, lalu atur mata pelajaran untuk mulai mengisi nilai.'
                : 'Admin belum mengimpor data siswa ke sekolah ini. Klik Sinkronkan Cloud di atas setelah Admin mengimpor data siswa.'}
            </p>
            {isAdmin && (
              <div className="grid grid-cols-1 sm:grid-cols-2 sm:inline-grid gap-2.5 pt-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[42px] sm:min-h-[40px] py-2 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900"
                >
                  <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
                  Impor / Tambah Siswa
                </button>
                <button
                  type="button"
                  onClick={onOpenSubjectModal}
                  className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[42px] sm:min-h-[40px] py-2 text-xs font-medium text-sky-900 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100"
                >
                  <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
                  Atur Mapel &amp; Kelas
                </button>
              </div>
            )}
          </div>
        ) : !resolvedActiveSubject || !canGradeCurrentSelection ? (
          <div className="px-5 py-8 sm:p-10 text-center space-y-3">
            <h2 className="text-base font-semibold text-slate-900">
              {!isAdmin && isSignedIn
                ? 'Belum ada mata pelajaran tanggung jawab untuk akun Anda.'
                : selectedRombel && availableSubjects.length === 0
                  ? `Belum ada mata pelajaran untuk Rombel ${selectedRombel}.`
                  : selectedRombel
                    ? `Rombel ${selectedRombel} atau mata pelajaran ini belum ditetapkan sebagai tanggung jawab mengajar.`
                    : 'Belum ada mata pelajaran aktif yang ditetapkan.'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 max-w-lg mx-auto leading-relaxed">
              {!isAdmin && isSignedIn
                ? `Akun Anda sudah otomatis masuk ke sekolah ini (${students.length} siswa tersinkron). Anda dapat membuat mata pelajaran tanggung jawab Anda sendiri atau menunggu Admin menugaskannya di Panel Admin.`
                : selectedRombel && availableSubjects.length === 0
                  ? `Nilai hanya dapat diisi untuk kelas yang sudah memiliki mata pelajaran aktif. Tambahkan Rombel ${selectedRombel} pada pengaturan mapel terlebih dahulu.`
                  : 'Guru hanya dapat mengisi nilai pada mapel dan kelas yang ditugaskan. Atur daftar mata pelajaran untuk mulai mengisi nilai.'}
            </p>
            <div className="pt-1 flex justify-center">
              <button
                type="button"
                onClick={onOpenSubjectModal}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 min-h-[42px] sm:min-h-[40px] py-2 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900"
              >
                <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
                {isAdmin ? 'Atur Mapel & Kelas' : 'Buat / Atur Mapel Saya'}
              </button>
            </div>
          </div>
        ) : rowModels.length === 0 ? (
          <div className="px-5 py-8 sm:p-10 text-center space-y-2">
            <h2 className="text-base font-semibold text-slate-800">
              Tidak ada siswa ditemukan di Rombel {selectedRombel}.
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
              Ubah kata kunci pencarian atau tambahkan siswa baru di menu Siswa.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table ref={gradeTableRef} className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-200 text-slate-700">
                  <th
                    rowSpan={3}
                    data-sticky-column="0"
                    className="sticky z-30 px-1.5 py-2.5 text-center font-semibold border-r border-slate-200 w-9 bg-slate-100"
                  >
                    No
                  </th>
                  <th
                    rowSpan={3}
                    data-sticky-column="1"
                    className="sticky z-30 px-2 py-2.5 text-left font-semibold border-r border-slate-200 whitespace-nowrap w-24 bg-slate-100"
                  >
                    Nomor Induk
                  </th>
                  <th
                    rowSpan={3}
                    data-sticky-column="2"
                    className="sticky z-30 px-2.5 py-2.5 text-left font-semibold border-r border-slate-200 w-[164px] bg-slate-100"
                  >
                    Nama Murid
                  </th>
                  <th
                    rowSpan={3}
                    data-sticky-column="3"
                    className="sticky z-30 px-1 py-2.5 text-center font-semibold border-r border-slate-200 w-9 bg-slate-100 shadow-[5px_0_8px_-4px_rgba(15,23,42,0.45)]"
                  >
                    JK
                  </th>
                  <th
                    colSpan={5}
                    className="px-1.5 py-1.5 text-center font-semibold border-r border-b border-slate-200 bg-slate-100"
                  >
                    Absensi & Kehadiran (Hari Efektif: {config.hariEfektif})
                  </th>
                  <th
                    colSpan={2}
                    className="px-1.5 py-1.5 text-center font-semibold border-r border-b border-slate-200 bg-amber-100/90 text-amber-950"
                  >
                    Partisipasi & Sikap
                  </th>
                  <th
                    colSpan={totalFormatifCols + 1}
                    className="px-1.5 py-1.5 text-center font-semibold border-r border-b border-slate-200 bg-sky-50/70 text-sky-900"
                  >
                    Asesmen Formatif ({resolvedActiveSubject.shortName} · {tpKeys.length} TP)
                  </th>
                  <th
                    colSpan={slmKeys.length + 1}
                    className="px-1.5 py-1.5 text-center font-semibold border-r border-b border-slate-200 bg-teal-50/60 text-teal-900"
                  >
                    Asesmen Sumatif ({slmKeys.length} SLM)
                  </th>
                  <th
                    rowSpan={3}
                    className="px-2 py-2.5 text-center font-semibold border-r border-slate-200 bg-indigo-50/80 text-indigo-950 whitespace-nowrap"
                    title="Sumatif Akhir Semester (terpisah dari Asesmen Sumatif)"
                  >
                    SAS
                  </th>
                  <th
                    colSpan={3}
                    className="px-1.5 py-1.5 text-center font-semibold border-b border-slate-200 bg-slate-800 text-white"
                  >
                    Nilai Akhir Rapor
                  </th>
                </tr>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  {/* Absensi */}
                  <th rowSpan={2} className="px-1 py-2 text-center font-medium border-r border-slate-200 w-9 whitespace-nowrap" title="Sakit">
                    S
                  </th>
                  <th rowSpan={2} className="px-1 py-2 text-center font-medium border-r border-slate-200 w-9 whitespace-nowrap" title="Ijin">
                    I
                  </th>
                  <th rowSpan={2} className="px-1 py-2 text-center font-medium border-r border-slate-200 w-9 whitespace-nowrap" title="Alfa">
                    A
                  </th>
                  <th rowSpan={2} className="px-1 py-2 text-center font-semibold border-r border-slate-200 whitespace-nowrap" title="Hadir (Hari)">
                    Hadir
                  </th>
                  <th rowSpan={2} className="px-1 py-2 text-center font-semibold border-r border-slate-200 whitespace-nowrap" title="Nilai Kehadiran">
                    N.Hadir
                  </th>

                  {/* Partisipasi & Sikap */}
                  <th
                    rowSpan={2}
                    className="px-1 py-1.5 text-center font-semibold border-r border-slate-200 bg-amber-100/70 text-amber-950 leading-tight max-w-[74px]"
                    title="Keaktifan dan Partisipasi"
                  >
                    Keaktifan & Partisipasi
                  </th>
                  <th
                    rowSpan={2}
                    className="px-1 py-1.5 text-center font-semibold border-r border-slate-200 bg-amber-100/70 text-amber-950 leading-tight max-w-[68px]"
                    title="Sikap dan Perilaku"
                  >
                    Sikap & Perilaku
                  </th>

                  {/* Formatif Dinamis (Header TP & Jumlah KKTP) */}
                  {tpKeys.map((field, tpIdx) => {
                    const count = tpKktpCounts[tpIdx] ?? 1;
                    return (
                      <th
                        key={field}
                        colSpan={count > 1 ? count + 1 : 1}
                        className="px-1 py-1 text-center font-semibold border-r border-slate-200 whitespace-nowrap bg-sky-50/50 text-sky-900"
                        title={resolvedActiveSubject.tpLabels[tpIdx] || `Tujuan Pembelajaran ${tpIdx + 1}`}
                      >
                        <div>TP {tpIdx + 1}</div>
                        <div className="text-[9px] font-normal text-sky-700">{count} KKTP</div>
                      </th>
                    );
                  })}
                  <th rowSpan={2} className="px-1.5 py-2 text-center font-semibold border-r border-slate-200 whitespace-nowrap bg-sky-50/40 text-sky-900">
                    Rata-F
                  </th>

                  {/* Sumatif Dinamis */}
                  {slmKeys.map((field, slmIdx) => (
                    <th
                      rowSpan={2}
                      key={field}
                      className="px-1 py-2 text-center font-medium border-r border-slate-200 whitespace-nowrap"
                      title={`Sumatif Lingkup Materi ${slmIdx + 1}`}
                    >
                      SLM {slmIdx + 1}
                    </th>
                  ))}
                  <th rowSpan={2} className="px-1.5 py-2 text-center font-semibold border-r border-slate-200 whitespace-nowrap bg-teal-50/40 text-teal-900">
                    Rata-S
                  </th>

                  {/* Akhir */}
                  <th rowSpan={2} className="px-1.5 py-2 text-center font-semibold border-r border-slate-200 whitespace-nowrap bg-slate-100 text-slate-900">
                    Akhir
                  </th>
                  <th rowSpan={2} className="px-1 py-2 text-center font-semibold border-r border-slate-200 whitespace-nowrap bg-slate-100 text-slate-900">
                    Pred
                  </th>
                  <th rowSpan={2} className="px-1.5 py-2 text-center font-semibold whitespace-nowrap bg-slate-100 text-slate-900">
                    Rapor
                  </th>
                </tr>
                <tr className="bg-sky-50/30 border-b border-slate-200 text-[10px] text-slate-600">
                  {tpKeys.map((field, tpIdx) => {
                    const count = tpKktpCounts[tpIdx] ?? 1;
                    return (
                      <React.Fragment key={field}>
                        {Array.from({ length: count }, (_, kIdx) => (
                          <th
                            key={`${field}-k${kIdx}`}
                            className="px-1 py-1 text-center font-medium border-r border-slate-200 whitespace-nowrap"
                            title={`${resolvedActiveSubject.tpLabels[tpIdx] || `TP ${tpIdx + 1}`} · KKTP ${kIdx + 1}`}
                          >
                            K{kIdx + 1}
                          </th>
                        ))}
                        {count > 1 && (
                          <th
                            className="px-1 py-1 text-center font-semibold border-r border-slate-200 whitespace-nowrap bg-sky-100/50 text-sky-900"
                            title={`Rata-rata TP ${tpIdx + 1} dari ${count} KKTP`}
                          >
                            TP{tpIdx + 1}
                          </th>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {rowModels.map(({ student, record, summary }, index) => {
                  const predColor =
                    summary.predikat.kode === 'A'
                      ? 'text-emerald-700'
                      : summary.predikat.kode === 'B'
                        ? 'text-sky-700'
                        : summary.predikat.kode === 'C'
                          ? 'text-amber-700'
                          : summary.predikat.kode === 'D'
                            ? 'text-rose-700'
                            : 'text-slate-400';

                  return (
                    <tr
                      key={student.id}
                      data-testid={`grade-row-${student.nis}`}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td data-sticky-column="0" className="sticky z-10 px-1.5 py-1.5 text-center font-mono tabular-nums text-slate-500 border-r border-slate-200 w-9 bg-white group-hover:bg-slate-50/80">
                        {index + 1}
                      </td>
                      <td data-sticky-column="1" className="sticky z-10 px-2 py-1.5 font-mono tabular-nums text-slate-700 border-r border-slate-200 whitespace-nowrap w-24 bg-white group-hover:bg-slate-50/80">
                        {student.nis}
                      </td>
                      <td data-sticky-column="2" className="sticky z-10 px-2.5 py-1.5 font-medium text-slate-900 border-r border-slate-200 whitespace-nowrap w-[164px] bg-white group-hover:bg-slate-50/80">
                        {student.name}
                      </td>
                      <td data-sticky-column="3" className="sticky z-10 px-1 py-1.5 text-center text-slate-600 border-r border-slate-200 w-9 bg-white group-hover:bg-slate-50/80 shadow-[5px_0_8px_-4px_rgba(15,23,42,0.45)]">
                        {student.gender}
                      </td>

                      {/* Absensi inputs */}
                      {(['sakit', 'ijin', 'alfa'] as const).map((field) => {
                        const labelMap = { sakit: 'Sakit', ijin: 'Ijin', alfa: 'Alfa' };
                        return (
                          <td key={field} className="p-0.5 border-r border-slate-200 text-center">
                            <input
                              type="number"
                              min={0}
                              max={config.hariEfektif}
                              value={record.attendance[field]}
                              aria-label={`${labelMap[field]} - ${student.name}`}
                              onChange={(e) =>
                                handleAttendanceChange(record, field, e.target.value)
                              }
                              className="w-10 h-7 text-center font-mono tabular-nums text-xs bg-white border border-slate-200 rounded focus:outline-none focus:border-sky-700 focus:ring-1 focus:ring-sky-700"
                            />
                          </td>
                        );
                      })}

                      <td
                        data-testid={`hadir-${student.nis}`}
                        className="px-1.5 py-1.5 text-center font-mono tabular-nums text-slate-800 bg-slate-50/70 border-r border-slate-200"
                      >
                        {summary.hadir}
                      </td>
                      <td
                        data-testid={`nilai-hadir-${student.nis}`}
                        className="px-1.5 py-1.5 text-center font-mono tabular-nums font-semibold text-slate-900 bg-slate-50/70 border-r border-slate-200"
                      >
                        {summary.nilaiKehadiran}
                      </td>

                      {/* Keaktifan & Sikap inputs */}
                      <td className="p-0.5 border-r border-slate-200 bg-amber-50/35 text-center">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          placeholder="-"
                          value={record.participation?.keaktifan ?? ''}
                          aria-label={`Keaktifan dan Partisipasi - ${student.name}`}
                          onChange={(e) =>
                            handleParticipationChange(record, 'keaktifan', e.target.value)
                          }
                          className="w-11 h-7 text-center font-mono tabular-nums text-xs bg-amber-50/50 border border-amber-200/80 rounded placeholder:text-slate-300 focus:outline-none focus:bg-white focus:border-amber-600 focus:ring-1 focus:ring-amber-600"
                        />
                      </td>
                      <td className="p-0.5 border-r border-slate-200 bg-amber-50/35 text-center">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          placeholder="-"
                          value={record.participation?.sikap ?? ''}
                          aria-label={`Sikap dan Perilaku - ${student.name}`}
                          onChange={(e) =>
                            handleParticipationChange(record, 'sikap', e.target.value)
                          }
                          className="w-11 h-7 text-center font-mono tabular-nums text-xs bg-amber-50/50 border border-amber-200/80 rounded placeholder:text-slate-300 focus:outline-none focus:bg-white focus:border-amber-600 focus:ring-1 focus:ring-amber-600"
                        />
                      </td>

                      {/* Formatif inputs (KKTP dinamis per TP) */}
                      {tpKeys.map((field, tpIdx) => {
                        const count = tpKktpCounts[tpIdx] ?? 1;
                        const kktpVals = getKktpScoresForTp(record, field, count);
                        const tpAvg = calculateAverage(kktpVals);
                        return (
                          <React.Fragment key={field}>
                            {kktpVals.map((val, kIdx) => (
                              <td key={`${field}-k${kIdx}`} className="p-0.5 border-r border-slate-200 text-center">
                                <input
                                  type="number"
                                  min={0}
                                  max={100}
                                  placeholder="-"
                                  value={val ?? ''}
                                  aria-label={`Formatif TP ${tpIdx + 1} KKTP ${kIdx + 1} - ${student.name}`}
                                  onChange={(e) =>
                                    handleKktpChange(record, field, kIdx, count, e.target.value)
                                  }
                                  className="w-9 h-7 text-center font-mono tabular-nums text-xs bg-white border border-slate-200 rounded placeholder:text-slate-300 focus:outline-none focus:border-sky-700 focus:ring-1 focus:ring-sky-700"
                                />
                              </td>
                            ))}
                            {count > 1 && (
                              <td
                                title={`Rata-rata TP ${tpIdx + 1}`}
                                className="px-1 py-1.5 text-center font-mono tabular-nums font-semibold text-[11px] text-sky-900 bg-sky-50/50 border-r border-slate-200"
                              >
                                {tpAvg ?? '—'}
                              </td>
                            )}
                          </React.Fragment>
                        );
                      })}
                      <td
                        data-testid={`rata-formatif-${student.nis}`}
                        className="px-1.5 py-1.5 text-center font-mono tabular-nums font-semibold text-sky-900 bg-sky-50/40 border-r border-slate-200"
                      >
                        {summary.rataFormatif ?? '—'}
                      </td>

                      {/* Asesmen Sumatif (SLM 1..M) */}
                      {slmKeys.map((field) => (
                        <td key={field} className="p-0.5 border-r border-slate-200 text-center">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            placeholder="-"
                            value={record.summative[field] ?? ''}
                            aria-label={`${field.toUpperCase()} - ${student.name}`}
                            onChange={(e) =>
                              handleSummativeChange(record, field, e.target.value)
                            }
                            className="w-9 h-7 text-center font-mono tabular-nums text-xs bg-white border border-slate-200 rounded placeholder:text-slate-300 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
                          />
                        </td>
                      ))}
                      <td
                        data-testid={`rata-sumatif-${student.nis}`}
                        className="px-1.5 py-1.5 text-center font-mono tabular-nums font-semibold text-teal-900 bg-teal-50/40 border-r border-slate-200"
                      >
                        {summary.rataSumatif ?? '—'}
                      </td>

                      {/* SAS (Terpisah dari Asesmen Sumatif) */}
                      <td className="p-0.5 border-r border-slate-200 bg-indigo-50/35 text-center">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          placeholder="-"
                          value={record.summative.sas ?? ''}
                          aria-label={`SAS - ${student.name}`}
                          onChange={(e) =>
                            handleSummativeChange(record, 'sas', e.target.value)
                          }
                          className="w-10 h-7 text-center font-mono tabular-nums text-xs bg-indigo-50/50 border border-indigo-200/80 rounded placeholder:text-slate-300 focus:outline-none focus:bg-white focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
                        />
                      </td>

                      {/* Nilai Akhir Rapor */}
                      <td
                        data-testid={`nilai-rapor-${student.nis}`}
                        className="px-1.5 py-1.5 text-center font-mono tabular-nums font-bold text-slate-900 bg-slate-50 border-r border-slate-200"
                      >
                        {summary.nilaiRapor ?? '—'}
                      </td>
                      <td
                        className={`px-1 py-1.5 text-center font-semibold bg-slate-50 border-r border-slate-200 ${predColor}`}
                      >
                        {summary.predikat.kode}
                      </td>
                      <td className="px-1.5 py-1.5 text-center bg-slate-50">
                        <button
                          type="button"
                          onClick={() => onOpenStudentRapor(student.id)}
                          aria-label={`Lihat rapor ${student.name}`}
                          className="inline-flex items-center gap-1 px-1.5 py-1 text-xs font-medium text-sky-800 hover:text-sky-950 hover:bg-sky-100 rounded transition-colors whitespace-nowrap shrink-0"
                        >
                          <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                          PDF
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </AnimatedSection>
    </div>
  );
};
