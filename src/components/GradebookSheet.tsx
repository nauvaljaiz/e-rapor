import React, { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, FileText, Search, SlidersHorizontal } from 'lucide-react';
import type {
  GradeLevel,
  GradingConfig,
  RombelId,
  SchoolProfile,
  Semester,
  Student,
  StudentSubjectGrade,
  SubjectInfo,
} from '../types/rapor';
import {
  calculateClassAttendanceStats,
  canEditSubjectGrade,
  clampAttendanceCount,
  clampScore,
  computeGradeSummary,
  createEmptyGrade,
  formatRombelsListSummary,
  getAssignedRombels,
  getEffectiveAdminRombels,
  getSchoolRombelsFromStudents,
  getSlmKeys,
  getSubjectsForRombel,
  getTpKeys,
  isSubjectAssignedToRombel,
  resolveSubjectForRombel,
} from '../utils/grading';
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
  onOpenStudentRapor: (studentId: string) => void;
  onOpenSubjectModal: () => void;
  onOpenSettings: () => void;
  isAdmin?: boolean;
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
  onOpenStudentRapor,
  onOpenSubjectModal,
  onOpenSettings,
  isAdmin = false,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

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
    () => (isAdmin ? subjects : getSubjectsForRombel(selectedRombel, subjects)),
    [isAdmin, selectedRombel, subjects],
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
    return canEditSubjectGrade(activeSubject.id, selectedRombel, subjects, isAdmin);
  }, [activeSubject, selectedRombel, subjects, isAdmin]);

  const tpKeys = useMemo(
    () => getTpKeys(resolvedActiveSubject?.tpCount ?? 4),
    [resolvedActiveSubject?.tpCount],
  );
  const slmKeys = useMemo(
    () => getSlmKeys(resolvedActiveSubject?.slmCount ?? 2),
    [resolvedActiveSubject?.slmCount],
  );

  const classStudents = useMemo(() => {
    return students.filter((s) => s.rombel === selectedRombel);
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
        grades[key] ||
        createEmptyGrade(student.id, selectedRombel, resolvedActiveSubject.id, selectedSemester);
      const summary = computeGradeSummary(student.name, resolvedActiveSubject, record, config);
      return { student, record, summary };
    });
  }, [filteredStudents, grades, selectedSemester, selectedRombel, resolvedActiveSubject, config]);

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
        grades[key] ||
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
  }, [classStudents, grades, selectedSemester, selectedRombel, resolvedActiveSubject, config]);

  const handleAttendanceChange = (
    record: StudentSubjectGrade,
    field: 'sakit' | 'ijin' | 'alfa',
    raw: string,
  ) => {
    const parsed = raw === '' ? 0 : clampAttendanceCount(Number(raw));
    onUpdateGrade({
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
    const parsed = raw === '' ? null : clampScore(Number(raw));
    onUpdateGrade({
      ...record,
      participation: {
        ...(record.participation || { keaktifan: null, sikap: null }),
        [field]: parsed,
      },
    });
  };

  const handleFormativeChange = (
    record: StudentSubjectGrade,
    field: `tp${number}`,
    raw: string,
  ) => {
    const parsed = raw === '' ? null : clampScore(Number(raw));
    onUpdateGrade({
      ...record,
      formative: {
        ...record.formative,
        [field]: parsed,
      },
    });
  };

  const handleSummativeChange = (
    record: StudentSubjectGrade,
    field: `slm${number}` | 'sas',
    raw: string,
  ) => {
    const parsed = raw === '' ? null : clampScore(Number(raw));
    onUpdateGrade({
      ...record,
      summative: {
        ...record.summative,
        [field]: parsed,
      },
    });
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
      ...tpKeys.map((k) => k.toUpperCase()),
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
          grades[key] ||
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
          ...tpKeys.map((k) => g.formative[k] ?? ''),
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
      grades,
    );
    setFeedbackMessage(`PDF ${filename} berhasil dibuat.`);
  };

  return (
    <div className="space-y-5">
      {/* Workspace Filter Bar: Rombel (1A-6D), Mata Pelajaran, Semester */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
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
            <div className="flex flex-wrap items-center gap-2">
              <div
                role="group"
                aria-label="Tingkat Kelas"
                className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg"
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
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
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
                  className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg"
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
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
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

          <div className="flex flex-wrap sm:flex-nowrap items-end gap-3">
            <div className="min-w-[240px] flex-1 sm:w-[380px] sm:flex-initial">
              <div className="flex items-center justify-between gap-2 mb-1">
                <label
                  htmlFor="select-mapel"
                  className="block text-xs font-medium text-slate-600"
                >
                  Mata Pelajaran
                </label>
                {resolvedActiveSubject && (
                  <span className="text-[11px] font-mono text-sky-800 font-semibold">
                    {resolvedActiveSubject.tpCount} TP · {resolvedActiveSubject.slmCount} SLM
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <select
                  id="select-mapel"
                  value={resolvedActiveSubject?.id || ''}
                  onChange={(e) => onChangeSubject(e.target.value)}
                  disabled={availableSubjects.length === 0}
                  className="flex-1 min-w-0 h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-700 disabled:bg-slate-100"
                >
                  {availableSubjects.length === 0 ? (
                    <option value="">Belum ada mapel di kelas {selectedRombel}</option>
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
                <button
                  type="button"
                  onClick={onOpenSubjectModal}
                  className="inline-flex items-center gap-1.5 h-10 px-3 text-xs font-medium text-sky-900 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 transition-colors whitespace-nowrap shrink-0"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                  Atur Mapel
                </button>
              </div>
            </div>

            <div className="w-32 shrink-0">
              <label
                htmlFor="select-semester"
                className="block text-xs font-medium text-slate-600 mb-1"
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
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-0 lg:divide-x lg:divide-slate-200/80">
            <div className="lg:pr-5">
              <div className="text-xs font-medium text-slate-500">Rombongan Belajar</div>
              <div className="text-lg font-semibold text-slate-900 tabular-nums mt-1">
                {selectedRombel ? `Kelas ${selectedRombel}` : 'Belum Dipilih'} ({classStudents.length} Siswa)
              </div>
              <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {config.hariEfektif} Hari Efektif Belajar
              </div>
            </div>

            <div className="lg:px-5">
              <div className="text-xs font-medium text-slate-500">Persentase Kehadiran</div>
              <div className="text-lg font-semibold text-emerald-700 tabular-nums mt-1">
                {classStudents.length > 0 ? `${classStats.hadirPct}% Hadir` : 'Belum Ada Data'}
              </div>
              <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {classStudents.length > 0
                  ? `Sakit ${classStats.sakitPct}% · Ijin ${classStats.ijinPct}% · Alfa ${classStats.alfaPct}%`
                  : 'Menunggu data siswa'}
              </div>
            </div>

            <div className="lg:px-5">
              <div className="text-xs font-medium text-slate-500">Kelengkapan Penilaian</div>
              <div className="text-lg font-semibold text-slate-900 tabular-nums mt-1">
                {classStats.gradedCount} dari {classStudents.length} Siswa
              </div>
              <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {classStudents.length === 0
                  ? 'Belum ada siswa di rombel ini'
                  : classStudents.length - classStats.gradedCount === 0
                    ? 'Semua siswa sudah dinilai'
                    : `${classStudents.length - classStats.gradedCount} siswa belum dinilai`}
              </div>
            </div>

            <div className="lg:pl-5">
              <div className="text-xs font-medium text-slate-500">Rata-rata Nilai Akhir</div>
              <div className="text-lg font-semibold text-sky-800 tabular-nums mt-1">
                {classStats.avgFinal !== null ? `${classStats.avgFinal}` : 'Belum Ada Nilai'}
              </div>
              <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                Kriteria Ketercapaian Minimal: {config.kkm}
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200/80">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <span className="text-xs font-semibold text-slate-700">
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
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 lg:gap-0 lg:divide-x lg:divide-slate-200/80">
              <div className="lg:pr-4">
                <div className="text-xs text-slate-600">Kehadiran</div>
                <div className="text-base font-semibold text-slate-900 tabular-nums mt-0.5">
                  {config.bobotKehadiran}%
                </div>
              </div>
              <div className="lg:px-4">
                <div className="text-xs text-slate-600">Keaktifan &amp; Partisipasi</div>
                <div className="text-base font-semibold text-slate-900 tabular-nums mt-0.5">
                  {config.bobotKeaktifan}%
                </div>
              </div>
              <div className="lg:px-4">
                <div className="text-xs text-slate-600">Sikap &amp; Perilaku</div>
                <div className="text-base font-semibold text-slate-900 tabular-nums mt-0.5">
                  {config.bobotSikap}%
                </div>
              </div>
              <div className="lg:px-4">
                <div className="text-xs text-slate-600">Asesmen Formatif</div>
                <div className="text-base font-semibold text-slate-900 tabular-nums mt-0.5">
                  {config.bobotFormatif}%
                </div>
              </div>
              <div className="lg:px-4">
                <div className="text-xs text-slate-600">Asesmen Sumatif</div>
                <div className="text-base font-semibold text-slate-900 tabular-nums mt-0.5">
                  {config.bobotSumatif}%
                </div>
              </div>
              <div className="lg:pl-4">
                <div className="text-xs text-slate-600">Sumatif Akhir Semester</div>
                <div className="text-base font-semibold text-slate-900 tabular-nums mt-0.5">
                  {config.bobotSas}%
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Toolbar & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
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

        <div className="flex flex-wrap items-center gap-2">
          {feedbackMessage && (
            <span className="text-xs text-emerald-700 font-medium mr-2" role="status">
              {feedbackMessage}
            </span>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!activeSubject}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
            Unduh CSV
          </button>
          <button
            type="button"
            onClick={handleExportRekapPdf}
            disabled={!activeSubject}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            Cetak Rekap PDF
          </button>
        </div>
      </div>

      {/* Spreadsheet Gradebook Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {students.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-900">
              Belum Ada Data Siswa di Sekolah Ini
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Impor seluruh data siswa dari file Excel (.XLSX) atau tambahkan siswa secara manual, lalu atur mata pelajaran untuk mulai mengisi nilai.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900"
              >
                <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
                Impor / Tambah Siswa
              </button>
              <button
                type="button"
                onClick={onOpenSubjectModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-sky-900 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100"
              >
                <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
                Atur Mapel &amp; Kelas
              </button>
            </div>
          </div>
        ) : !resolvedActiveSubject || !canGradeCurrentSelection ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-medium text-slate-800">
              {selectedRombel
                ? `Rombel ${selectedRombel} atau mata pelajaran ini belum ditetapkan sebagai tanggung jawab mengajar.`
                : 'Belum ada mata pelajaran aktif yang ditetapkan.'}
            </p>
            <p className="text-xs text-slate-500">
              Guru hanya dapat mengisi nilai pada mapel dan kelas yang ditugaskan. Atur daftar mata pelajaran untuk mulai mengisi nilai.
            </p>
            <button
              type="button"
              onClick={onOpenSubjectModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-sky-800 rounded-lg hover:bg-sky-900"
            >
              <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
              Atur Mapel & Kelas
            </button>
          </div>
        ) : rowModels.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-medium text-slate-800">
              Tidak ada siswa ditemukan di Rombel {selectedRombel}.
            </p>
            <p className="text-xs text-slate-500">
              Ubah kata kunci pencarian atau tambahkan siswa baru di menu Siswa & Pengaturan.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-200 text-slate-700">
                  <th
                    rowSpan={2}
                    className="px-1.5 py-2.5 text-center font-semibold border-r border-slate-200 w-8"
                  >
                    No
                  </th>
                  <th
                    rowSpan={2}
                    className="px-2 py-2.5 text-left font-semibold border-r border-slate-200 whitespace-nowrap"
                  >
                    Nomor Induk
                  </th>
                  <th
                    rowSpan={2}
                    className="px-2.5 py-2.5 text-left font-semibold border-r border-slate-200 min-w-[164px]"
                  >
                    Nama Murid
                  </th>
                  <th
                    rowSpan={2}
                    className="px-1 py-2.5 text-center font-semibold border-r border-slate-200 w-8"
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
                    colSpan={tpKeys.length + 1}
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
                    rowSpan={2}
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
                  <th className="px-1 py-2 text-center font-medium border-r border-slate-200 w-9 whitespace-nowrap" title="Sakit">
                    S
                  </th>
                  <th className="px-1 py-2 text-center font-medium border-r border-slate-200 w-9 whitespace-nowrap" title="Ijin">
                    I
                  </th>
                  <th className="px-1 py-2 text-center font-medium border-r border-slate-200 w-9 whitespace-nowrap" title="Alfa">
                    A
                  </th>
                  <th className="px-1 py-2 text-center font-semibold border-r border-slate-200 whitespace-nowrap" title="Hadir (Hari)">
                    Hadir
                  </th>
                  <th className="px-1 py-2 text-center font-semibold border-r border-slate-200 whitespace-nowrap" title="Nilai Kehadiran">
                    N.Hadir
                  </th>

                  {/* Partisipasi & Sikap */}
                  <th
                    className="px-1 py-1.5 text-center font-semibold border-r border-slate-200 bg-amber-100/70 text-amber-950 leading-tight max-w-[74px]"
                    title="Keaktifan dan Partisipasi"
                  >
                    Keaktifan & Partisipasi
                  </th>
                  <th
                    className="px-1 py-1.5 text-center font-semibold border-r border-slate-200 bg-amber-100/70 text-amber-950 leading-tight max-w-[68px]"
                    title="Sikap dan Perilaku"
                  >
                    Sikap & Perilaku
                  </th>

                  {/* Formatif Dinamis */}
                  {tpKeys.map((field, tpIdx) => (
                    <th
                      key={field}
                      className="px-1 py-2 text-center font-medium border-r border-slate-200 whitespace-nowrap"
                      title={resolvedActiveSubject.tpLabels[tpIdx] || `Tujuan Pembelajaran ${tpIdx + 1}`}
                    >
                      TP {tpIdx + 1}
                    </th>
                  ))}
                  <th className="px-1.5 py-2 text-center font-semibold border-r border-slate-200 whitespace-nowrap bg-sky-50/40 text-sky-900">
                    Rata-F
                  </th>

                  {/* Sumatif Dinamis */}
                  {slmKeys.map((field, slmIdx) => (
                    <th
                      key={field}
                      className="px-1 py-2 text-center font-medium border-r border-slate-200 whitespace-nowrap"
                      title={`Sumatif Lingkup Materi ${slmIdx + 1}`}
                    >
                      SLM {slmIdx + 1}
                    </th>
                  ))}
                  <th className="px-1.5 py-2 text-center font-semibold border-r border-slate-200 whitespace-nowrap bg-teal-50/40 text-teal-900">
                    Rata-S
                  </th>

                  {/* Akhir */}
                  <th className="px-1.5 py-2 text-center font-semibold border-r border-slate-200 whitespace-nowrap bg-slate-100 text-slate-900">
                    Akhir
                  </th>
                  <th className="px-1 py-2 text-center font-semibold border-r border-slate-200 whitespace-nowrap bg-slate-100 text-slate-900">
                    Pred
                  </th>
                  <th className="px-1.5 py-2 text-center font-semibold whitespace-nowrap bg-slate-100 text-slate-900">
                    Rapor
                  </th>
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
                      <td className="px-1.5 py-1.5 text-center font-mono tabular-nums text-slate-500 border-r border-slate-200">
                        {index + 1}
                      </td>
                      <td className="px-2 py-1.5 font-mono tabular-nums text-slate-700 border-r border-slate-200 whitespace-nowrap">
                        {student.nis}
                      </td>
                      <td className="px-2.5 py-1.5 font-medium text-slate-900 border-r border-slate-200 whitespace-nowrap">
                        {student.name}
                      </td>
                      <td className="px-1 py-1.5 text-center text-slate-600 border-r border-slate-200">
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

                      {/* Formatif inputs */}
                      {tpKeys.map((field, tpIdx) => (
                        <td key={field} className="p-0.5 border-r border-slate-200 text-center">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            placeholder="-"
                            value={record.formative[field] ?? ''}
                            aria-label={`Formatif TP ${tpIdx + 1} - ${student.name}`}
                            onChange={(e) =>
                              handleFormativeChange(record, field, e.target.value)
                            }
                            className="w-9 h-7 text-center font-mono tabular-nums text-xs bg-white border border-slate-200 rounded placeholder:text-slate-300 focus:outline-none focus:border-sky-700 focus:ring-1 focus:ring-sky-700"
                          />
                        </td>
                      ))}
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
      </section>
    </div>
  );
};
