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
} from '../types/rapor';
import type { WorkBook, WorkSheet } from 'xlsx-js-style';
import { XLSX } from './xlsxLibrary';
import {
  buildAdminLedgerRows,
  calculateAttendance,
  compareRombelIds,
  getPredikat,
  getSubjectsForRombel,
  type AdminLedgerRow,
} from './grading';
import { resolveSubjectsForRombelWithPlans } from './teachingAssignments';

export interface AllStudentsRecapExportParams {
  students: Student[];
  subjects: SubjectInfo[];
  grades: Record<string, StudentSubjectGrade>;
  notes: Record<string, StudentRaporNote>;
  config: GradingConfig;
  school: SchoolProfile;
  semester: Semester;
  teachingAssignments?: Record<string, TeachingAssignment>;
  learningPlans?: Record<string, AssignmentLearningPlan>;
}

export interface AllStudentsRecapExportResult {
  filename: string;
  studentCount: number;
  rombelCount: number;
  sheetNames: string[];
}

function sanitizeSheetName(raw: string, used: Set<string>): string {
  const cleaned = raw
    .replace(/[\\/?*[\]:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 31) || 'Rekap';

  let candidate = cleaned;
  let suffix = 2;
  while (used.has(candidate)) {
    const tag = ` (${suffix})`;
    candidate = `${cleaned.slice(0, Math.max(1, 31 - tag.length))}${tag}`;
    suffix++;
  }
  used.add(candidate);
  return candidate;
}

function sanitizeFilenamePart(raw: string): string {
  return raw
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
}

export function buildAllStudentsRecapFilename(
  school: SchoolProfile,
  semester: Semester,
): string {
  const schoolSlug = sanitizeFilenamePart(school.schoolName || 'Sekolah_Dasar');
  const yearSlug = sanitizeFilenamePart((school.academicYear || '2025-2026').replace(/\//g, '-'));
  return `Rekap_Nilai_Seluruh_Siswa_${schoolSlug || 'eRapor'}_Sem${semester}_${yearSlug || 'TA'}.xlsx`;
}

function getStudentAttendanceSummary(row: AdminLedgerRow, config: GradingConfig) {
  let sakit = 0;
  let ijin = 0;
  let alfa = 0;
  for (const cell of row.cells) {
    if (!cell.isAssignedToRombel) continue;
    const sum =
      cell.record.attendance.sakit + cell.record.attendance.ijin + cell.record.attendance.alfa;
    if (sum > sakit + ijin + alfa) {
      sakit = cell.record.attendance.sakit;
      ijin = cell.record.attendance.ijin;
      alfa = cell.record.attendance.alfa;
    }
  }
  const calc = calculateAttendance({ sakit, ijin, alfa }, config);
  return { sakit, ijin, alfa, ...calc };
}

function formatSubjectColumnHeader(subject: SubjectInfo): string {
  const code = subject.code.trim();
  const label = (subject.shortName || subject.name).trim();
  if (code && label && code.toLowerCase() !== label.toLowerCase()) {
    return `${code} (${label})`;
  }
  return code || label || subject.id;
}

function buildWorksheetForRows(
  title: string,
  subtitle: string,
  rows: AdminLedgerRow[],
  columnsSubjects: SubjectInfo[],
  notes: Record<string, StudentRaporNote>,
  config: GradingConfig,
  semester: Semester,
  includeRombelColumn: boolean,
): WorkSheet {
  const sheetData: Array<Array<string | number>> = [
    [title],
    [subtitle],
    [],
  ];

  const headers: string[] = ['No'];
  if (includeRombelColumn) {
    headers.push('Rombel');
  }
  headers.push('NIS', 'Nama Murid', 'JK');
  for (const sub of columnsSubjects) {
    headers.push(formatSubjectColumnHeader(sub));
  }
  headers.push(
    'Mapel Dinilai',
    'Rata-rata',
    'Predikat',
    'Sakit (S)',
    'Ijin (I)',
    'Alfa (A)',
    'Hadir',
    'Kehadiran (%)',
    'Ekstrakurikuler',
    'Predikat Ekskul',
    'Catatan Wali Kelas',
  );
  sheetData.push(headers);

  const subjectScoreTotals = columnsSubjects.map(() => ({ sum: 0, count: 0 }));
  let avgTotal = 0;
  let avgCount = 0;

  rows.forEach((ledgerRow, index) => {
    const cellBySubjectId = new Map(ledgerRow.cells.map((c) => [c.subject.id, c]));
    const attendance = getStudentAttendanceSummary(ledgerRow, config);
    const note = notes[`${semester}_${ledgerRow.student.id}`];

    const assignedCells = columnsSubjects
      .map((sub) => cellBySubjectId.get(sub.id))
      .filter((c): c is NonNullable<typeof c> => Boolean(c && c.isAssignedToRombel));

    const scoredValues = assignedCells
      .map((c) => c.summary.nilaiRapor)
      .filter((n): n is number => n !== null);
    const studentAvg =
      scoredValues.length > 0
        ? Math.round(scoredValues.reduce((acc, v) => acc + v, 0) / scoredValues.length)
        : null;
    const studentPredikat = getPredikat(studentAvg);

    if (studentAvg !== null) {
      avgTotal += studentAvg;
      avgCount += 1;
    }

    const dataRow: Array<string | number> = [index + 1];
    if (includeRombelColumn) {
      dataRow.push(`Kelas ${ledgerRow.student.rombel}`);
    }
    dataRow.push(ledgerRow.student.nis, ledgerRow.student.name, ledgerRow.student.gender);

    columnsSubjects.forEach((sub, subIdx) => {
      const cell = cellBySubjectId.get(sub.id);
      if (!cell || !cell.isAssignedToRombel) {
        dataRow.push('-');
        return;
      }
      const score = cell.summary.nilaiRapor;
      if (score === null) {
        dataRow.push('');
      } else {
        dataRow.push(score);
        subjectScoreTotals[subIdx].sum += score;
        subjectScoreTotals[subIdx].count += 1;
      }
    });

    dataRow.push(
      `${scoredValues.length}/${assignedCells.length}`,
      studentAvg ?? '',
      studentPredikat.kode !== '-' ? `${studentPredikat.kode} (${studentPredikat.label})` : '-',
      attendance.sakit,
      attendance.ijin,
      attendance.alfa,
      attendance.hadir,
      attendance.nilaiKehadiran,
      note?.ekstrakurikuler || '',
      note?.predikatEkskul || '',
      note?.catatanWali || '',
    );

    sheetData.push(dataRow);
  });

  if (rows.length > 0) {
    const summaryRow: Array<string | number> = [''];
    if (includeRombelColumn) {
      summaryRow.push('');
    }
    summaryRow.push('', 'Rata-rata', '');
    for (const total of subjectScoreTotals) {
      summaryRow.push(total.count > 0 ? Math.round(total.sum / total.count) : '');
    }
    summaryRow.push(
      '',
      avgCount > 0 ? Math.round(avgTotal / avgCount) : '',
      avgCount > 0 ? getPredikat(Math.round(avgTotal / avgCount)).kode : '-',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
    );
    sheetData.push(summaryRow);
  }

  const ws = XLSX.utils.aoa_to_sheet(sheetData);
  const cols: Array<{ wch: number }> = [{ wch: 5 }];
  if (includeRombelColumn) {
    cols.push({ wch: 11 });
  }
  cols.push({ wch: 16 }, { wch: 28 }, { wch: 5 });
  for (const sub of columnsSubjects) {
    cols.push({ wch: Math.max(12, Math.min(20, formatSubjectColumnHeader(sub).length + 2)) });
  }
  cols.push(
    { wch: 13 },
    { wch: 11 },
    { wch: 18 },
    { wch: 10 },
    { wch: 9 },
    { wch: 9 },
    { wch: 9 },
    { wch: 14 },
    { wch: 22 },
    { wch: 16 },
    { wch: 36 },
  );
  ws['!cols'] = cols;
  return ws;
}

export function buildAllStudentsRecapWorkbook(params: AllStudentsRecapExportParams): {
  workbook: WorkBook;
  meta: AllStudentsRecapExportResult;
} {
  const {
    students,
    subjects,
    grades,
    notes,
    config,
    school,
    semester,
    teachingAssignments,
    learningPlans,
  } = params;
  const wb = XLSX.utils.book_new();
  const usedSheetNames = new Set<string>();

  const hasPlans =
    Boolean(teachingAssignments && Object.keys(teachingAssignments).length > 0) ||
    Boolean(learningPlans && Object.keys(learningPlans).length > 0);

  const rombelSet = new Set<RombelId>(students.map((s) => s.rombel));
  const sortedRombels = Array.from(rombelSet).sort(compareRombelIds);

  const rowsByRombel = new Map<RombelId, AdminLedgerRow[]>();
  const resolvedSubjectsByRombel = new Map<RombelId, SubjectInfo[]>();
  const allLedgerRows: AdminLedgerRow[] = [];

  if (hasPlans && sortedRombels.length > 0) {
    for (const rombel of sortedRombels) {
      const scopedSubjects = resolveSubjectsForRombelWithPlans({
        subjects,
        rombel,
        academicYear: school.academicYear,
        semester,
        assignments: teachingAssignments,
        learningPlans,
      });
      resolvedSubjectsByRombel.set(rombel, scopedSubjects);
      const rRows = buildAdminLedgerRows(students, scopedSubjects, grades, config, rombel, semester);
      rowsByRombel.set(rombel, rRows);
      allLedgerRows.push(...rRows);
    }
  } else {
    const baseRows = buildAdminLedgerRows(students, subjects, grades, config, 'ALL', semester);
    allLedgerRows.push(...baseRows);
    for (const rombel of sortedRombels) {
      rowsByRombel.set(
        rombel,
        baseRows.filter((r) => r.student.rombel === rombel),
      );
      resolvedSubjectsByRombel.set(rombel, subjects);
    }
  }

  const schoolLabel = (school.schoolName || 'Sekolah Dasar').trim();
  const semesterLabel = semester === '1' ? 'Semester 1 (Ganjil)' : 'Semester 2 (Genap)';
  const subtitle = `Tahun Ajaran ${school.academicYear || '-'} · ${semesterLabel} · ${allLedgerRows.length} Siswa · ${sortedRombels.length} Rombel · KKM ${config.kkm}`;

  const mainSheetName = sanitizeSheetName('Rekap Seluruh Siswa', usedSheetNames);
  const mainSheet = buildWorksheetForRows(
    `REKAPITULASI NILAI SELURUH SISWA — ${schoolLabel.toUpperCase()}`,
    subtitle,
    allLedgerRows,
    subjects,
    notes,
    config,
    semester,
    true,
  );
  XLSX.utils.book_append_sheet(wb, mainSheet, mainSheetName);

  for (const rombel of sortedRombels) {
    const rombelRows = rowsByRombel.get(rombel) || [];
    const scopedAllSubjects = resolvedSubjectsByRombel.get(rombel) || subjects;
    const rombelSubjects = getSubjectsForRombel(rombel, scopedAllSubjects);
    const homeroomTeacher = school.homeroomTeachers[rombel] || `Wali Kelas ${rombel}`;
    const rombelSheetName = sanitizeSheetName(`Kelas ${rombel}`, usedSheetNames);
    const rombelSubtitle = `Tahun Ajaran ${school.academicYear || '-'} · ${semesterLabel} · Wali Kelas: ${homeroomTeacher} · ${rombelRows.length} Siswa · KKM ${config.kkm}`;

    const ws = buildWorksheetForRows(
      `REKAPITULASI NILAI KELAS ${rombel} — ${schoolLabel.toUpperCase()}`,
      rombelSubtitle,
      rombelRows,
      rombelSubjects,
      notes,
      config,
      semester,
      false,
    );
    XLSX.utils.book_append_sheet(wb, ws, rombelSheetName);
  }

  return {
    workbook: wb,
    meta: {
      filename: buildAllStudentsRecapFilename(school, semester),
      studentCount: allLedgerRows.length,
      rombelCount: sortedRombels.length,
      sheetNames: [...wb.SheetNames],
    },
  };
}

export function buildAllStudentsRecapBytes(params: AllStudentsRecapExportParams): {
  bytes: Uint8Array;
  meta: AllStudentsRecapExportResult;
} {
  const { workbook, meta } = buildAllStudentsRecapWorkbook(params);
  const out = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return {
    bytes: new Uint8Array(out),
    meta,
  };
}

export function downloadAllStudentsRecapXlsx(
  params: AllStudentsRecapExportParams,
): AllStudentsRecapExportResult {
  const { bytes, meta } = buildAllStudentsRecapBytes(params);
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = meta.filename;
  link.click();
  URL.revokeObjectURL(url);
  return meta;
}
