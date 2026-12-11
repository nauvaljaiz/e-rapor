import type {
  CellStyle,
  Range,
  WorkSheet,
} from 'xlsx-js-style';
import type {
  ComputedGradeSummary,
  GradingConfig,
  RombelId,
  SchoolProfile,
  Semester,
  Student,
  StudentSubjectGrade,
  SubjectInfo,
} from '../types/rapor';
import { calculateAverage, getKktpScoresForTp } from './grading';
import { XLSX } from './xlsxLibrary';

interface GradebookXlsxRow {
  student: Student;
  record: StudentSubjectGrade;
  summary: ComputedGradeSummary;
}

interface GradebookXlsxParams {
  rows: GradebookXlsxRow[];
  subject: SubjectInfo;
  rombel: RombelId;
  semester: Semester;
  academicYear: SchoolProfile['academicYear'];
  config: GradingConfig;
  tpKeys: Array<`tp${number}`>;
  tpKktpCounts: number[];
  slmKeys: Array<`slm${number}`>;
}

type ColumnGroup =
  | 'identity'
  | 'attendance'
  | 'participation'
  | 'formative'
  | 'formativeAverage'
  | 'summative'
  | 'summativeAverage'
  | 'sas'
  | 'final'
  | 'report';

interface ExportColumn {
  label: string;
  group: ColumnGroup;
  width: number;
  value: (row: GradebookXlsxRow, index: number) => string | number;
  headerRowSpan?: 'all' | 'middle';
  tpHeader?: string;
  tpLeaf?: string;
}

const BORDER = {
  top: { style: 'thin' as const, color: { rgb: 'CBD5E1' } },
  bottom: { style: 'thin' as const, color: { rgb: 'CBD5E1' } },
  left: { style: 'thin' as const, color: { rgb: 'CBD5E1' } },
  right: { style: 'thin' as const, color: { rgb: 'CBD5E1' } },
};

const HEADER_COLORS: Record<ColumnGroup, { fill: string; text: string }> = {
  identity: { fill: 'F1F5F9', text: '334155' },
  attendance: { fill: 'F8FAFC', text: '334155' },
  participation: { fill: 'FEF3C7', text: '78350F' },
  formative: { fill: 'F0F9FF', text: '0C4A6E' },
  formativeAverage: { fill: 'E0F2FE', text: '075985' },
  summative: { fill: 'F8FAFC', text: '334155' },
  summativeAverage: { fill: 'CCFBF1', text: '134E4A' },
  sas: { fill: 'E0E7FF', text: '312E81' },
  final: { fill: 'F1F5F9', text: '0F172A' },
  report: { fill: 'F1F5F9', text: '0F172A' },
};

const DATA_COLORS: Record<ColumnGroup, string> = {
  identity: 'FFFFFF',
  attendance: 'FFFFFF',
  participation: 'FFFBEB',
  formative: 'FFFFFF',
  formativeAverage: 'F0F9FF',
  summative: 'FFFFFF',
  summativeAverage: 'F0FDFA',
  sas: 'EEF2FF',
  final: 'F8FAFC',
  report: 'FFFFFF',
};

function cellAddress(row: number, column: number): string {
  return XLSX.utils.encode_cell({ r: row, c: column });
}

function setStyle(
  worksheet: WorkSheet,
  row: number,
  column: number,
  style: CellStyle,
): void {
  const cell = worksheet[cellAddress(row, column)];
  if (cell) cell.s = style;
}

function setFormula(
  worksheet: WorkSheet,
  row: number,
  column: number,
  formula: string,
): void {
  const cell = worksheet[cellAddress(row, column)];
  if (!cell) {
    throw new Error(`Cannot set formula on missing XLSX cell ${cellAddress(row, column)}.`);
  }
  cell.f = formula;
}

function normalizedScore(reference: string): string {
  return `IF(ISNUMBER(${reference}),MAX(0,MIN(100,ROUND(${reference},0))),"")`;
}

function averageFormula(references: string[]): string {
  if (references.length === 0) return '"—"';
  const count = `COUNT(${references.join(',')})`;
  const total = references
    .map((reference) => `IF(ISNUMBER(${reference}),MAX(0,MIN(100,ROUND(${reference},0))),0)`)
    .join('+');
  return `IF(${count}=0,"—",ROUND((${total})/${count},0))`;
}

function merge(
  ranges: Range[],
  startRow: number,
  startColumn: number,
  endRow: number,
  endColumn: number,
): void {
  if (startRow === endRow && startColumn === endColumn) return;
  ranges.push({
    s: { r: startRow, c: startColumn },
    e: { r: endRow, c: endColumn },
  });
}

function headerStyle(group: ColumnGroup, fontSize = 10): CellStyle {
  const colors = HEADER_COLORS[group];
  return {
    fill: { patternType: 'solid', fgColor: { rgb: colors.fill } },
    font: { name: 'Arial', sz: fontSize, bold: true, color: { rgb: colors.text } },
    alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
    border: BORDER,
  };
}

function sanitizeFilenamePart(raw: string): string {
  return raw
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
    .replace(/\s+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
}

export function buildGradebookXlsx({
  rows,
  subject,
  rombel,
  semester,
  academicYear,
  config,
  tpKeys,
  tpKktpCounts,
  slmKeys,
}: GradebookXlsxParams): { bytes: ArrayBuffer; filename: string } {
  const columns: ExportColumn[] = [
    { label: 'No', group: 'identity', width: 6, headerRowSpan: 'all', value: (_row, index) => index + 1 },
    { label: 'Nomor Induk', group: 'identity', width: 15, headerRowSpan: 'all', value: (row) => row.student.nis },
    { label: 'Nama Murid', group: 'identity', width: 28, headerRowSpan: 'all', value: (row) => row.student.name },
    { label: 'JK', group: 'identity', width: 6, headerRowSpan: 'all', value: (row) => row.student.gender },
    { label: 'S', group: 'attendance', width: 7, headerRowSpan: 'middle', value: (row) => row.record.attendance.sakit },
    { label: 'I', group: 'attendance', width: 7, headerRowSpan: 'middle', value: (row) => row.record.attendance.ijin },
    { label: 'A', group: 'attendance', width: 7, headerRowSpan: 'middle', value: (row) => row.record.attendance.alfa },
    { label: 'Hadir', group: 'attendance', width: 9, headerRowSpan: 'middle', value: (row) => row.summary.hadir },
    { label: 'N.Hadir', group: 'attendance', width: 10, headerRowSpan: 'middle', value: (row) => row.summary.nilaiKehadiran },
    {
      label: 'Keaktifan & Partisipasi',
      group: 'participation',
      width: 20,
      headerRowSpan: 'middle',
      value: (row) => row.record.participation?.keaktifan ?? '-',
    },
    {
      label: 'Sikap & Perilaku',
      group: 'participation',
      width: 18,
      headerRowSpan: 'middle',
      value: (row) => row.record.participation?.sikap ?? '-',
    },
  ];

  tpKeys.forEach((key, tpIndex) => {
    const count = tpKktpCounts[tpIndex] ?? 1;
    const tpHeader = `TP ${tpIndex + 1}`;
    for (let kktpIndex = 0; kktpIndex < count; kktpIndex++) {
      columns.push({
        label: `K${kktpIndex + 1}`,
        group: 'formative',
        width: 9,
        tpHeader,
        tpLeaf: `K${kktpIndex + 1}`,
        value: (row) => getKktpScoresForTp(row.record, key, count)[kktpIndex] ?? '-',
      });
    }
    if (count > 1) {
      columns.push({
        label: tpHeader.replace(' ', ''),
        group: 'formativeAverage',
        width: 10,
        tpHeader,
        tpLeaf: tpHeader.replace(' ', ''),
        value: (row) => {
          const scores = getKktpScoresForTp(row.record, key, count);
          return calculateAverage(scores) ?? '—';
        },
      });
    }
  });

  columns.push({
    label: 'Rata-F',
    group: 'formativeAverage',
    width: 10,
    headerRowSpan: 'middle',
    value: (row) => row.summary.rataFormatif ?? '—',
  });
  slmKeys.forEach((_key, index) => {
    const key = `slm${index + 1}` as `slm${number}`;
    columns.push({
      label: `SLM ${index + 1}`,
      group: 'summative',
      width: 10,
      headerRowSpan: 'middle',
      value: (row) => row.record.summative[key] ?? '-',
    });
  });
  columns.push({
    label: 'Rata-S',
    group: 'summativeAverage',
    width: 10,
    headerRowSpan: 'middle',
    value: (row) => row.summary.rataSumatif ?? '—',
  });
  columns.push(
    {
      label: 'SAS',
      group: 'sas',
      width: 10,
      headerRowSpan: 'all',
      value: (row) => row.record.summative.sas ?? '-',
    },
    {
      label: 'Akhir',
      group: 'final',
      width: 10,
      headerRowSpan: 'middle',
      value: (row) => row.summary.nilaiRapor ?? '—',
    },
    {
      label: 'Pred',
      group: 'final',
      width: 9,
      headerRowSpan: 'middle',
      value: (row) => row.summary.predikat.kode,
    },
    {
      label: 'Rapor',
      group: 'report',
      width: 10,
      headerRowSpan: 'middle',
      value: () => 'PDF',
    },
  );

  const dataStartRow = 6;
  const groupRow = 3;
  const middleHeaderRow = 4;
  const leafHeaderRow = 5;
  const lastColumn = columns.length - 1;
  const additionalStart = 4;
  const additionalEnd = columns.findIndex((column) => column.label === 'Rata-F');
  const summativeStart = additionalEnd + 1;
  const summativeEnd = columns.findIndex((column) => column.label === 'Rata-S');
  const finalStart = columns.findIndex((column) => column.label === 'Akhir');
  const worksheetRows: Array<Array<string | number>> = [
    [`INPUT NILAI — KELAS ${rombel} — ${subject.name}`, ...Array(columns.length - 1).fill('')],
    [
      `Guru Mapel: ${subject.teacherName || '-'}   |   Semester ${semester}   |   Tahun Ajaran ${academicYear || '-'}   |   Hari Efektif: ${config.hariEfektif}`,
      ...Array(columns.length - 1).fill(''),
    ],
    Array(columns.length).fill(''),
    Array(columns.length).fill(''),
    Array(columns.length).fill(''),
    Array(columns.length).fill(''),
    ...rows.map((row, index) => columns.map((column) => column.value(row, index))),
  ];
  const worksheet = XLSX.utils.aoa_to_sheet(worksheetRows);
  const merges: Range[] = [];
  const columnIndex = (label: string): number => {
    const index = columns.findIndex((column) => column.label === label);
    if (index < 0) throw new Error(`Cannot find XLSX column "${label}".`);
    return index;
  };
  const referenceAt = (row: number, column: number): string =>
    cellAddress(row, column);
  const columnIndexes = (predicate: (column: ExportColumn) => boolean): number[] =>
    columns.flatMap((column, index) => (predicate(column) ? [index] : []));
  const attendanceColumns = ['S', 'I', 'A'].map(columnIndex);
  const attendanceReferences = (row: number) =>
    attendanceColumns.map((column) => referenceAt(row, column));
  const attendanceCounts = (row: number) =>
    attendanceReferences(row).map(
      (reference) =>
        `IF(ISNUMBER(${reference}),MIN(365,MAX(0,ROUND(${reference},0))),0)`,
    );
  const formativeAverageIndex = columnIndex('Rata-F');
  const summativeAverageIndex = columnIndex('Rata-S');
  const sasIndex = columnIndex('SAS');
  const participationIndexes = [
    columnIndex('Keaktifan & Partisipasi'),
    columnIndex('Sikap & Perilaku'),
  ];
  const summativeIndexes = columnIndexes((column) => column.group === 'summative');
  const formativeIndexesForTp = (tpHeader: string) =>
    columnIndexes(
      (column) => column.group === 'formative' && column.tpHeader === tpHeader,
    );
  const formativeAverageIndexes = tpKeys.map((_key, index) => {
    const tpHeader = `TP ${index + 1}`;
    const averageIndex = columns.findIndex(
      (column) =>
        column.group === 'formativeAverage' && column.tpHeader === tpHeader,
    );
    return averageIndex >= 0
      ? averageIndex
      : formativeIndexesForTp(tpHeader)[0];
  });
  const gradeAssessmentIndexes = [
    ...participationIndexes,
    formativeAverageIndex,
    summativeAverageIndex,
    sasIndex,
  ];
  const positiveWeights = [
    { column: columnIndex('N.Hadir'), weight: config.bobotKehadiran, always: true },
    { column: participationIndexes[0], weight: config.bobotKeaktifan },
    { column: participationIndexes[1], weight: config.bobotSikap },
    { column: formativeAverageIndex, weight: config.bobotFormatif },
    { column: summativeAverageIndex, weight: config.bobotSumatif },
    { column: sasIndex, weight: config.bobotSas },
  ].filter(({ weight }) => weight > 0);

  rows.forEach((_row, rowIndex) => {
    const worksheetRow = dataStartRow + rowIndex;
    const countExpressions = attendanceCounts(worksheetRow);
    const attendanceScoreIndex = columnIndex('N.Hadir');
    const hadirFormula =
      `MAX(0,MAX(1,${config.hariEfektif})-(${countExpressions.join('+')}))`;
    const attendanceDeduction = countExpressions
      .map((count, index) => `${count}*${[
        config.potonganSakit,
        config.potonganIjin,
        config.potonganAlfa,
      ][index]}`)
      .join('+');
    const attendanceScoreFormula =
      `MAX(0,MIN(100,ROUND(100-(${attendanceDeduction}),0)))`;
    setFormula(worksheet, worksheetRow, columnIndex('Hadir'), hadirFormula);
    setFormula(worksheet, worksheetRow, attendanceScoreIndex, attendanceScoreFormula);

    tpKeys.forEach((_key, tpIndex) => {
      const tpHeader = `TP ${tpIndex + 1}`;
      const averageIndex = columns.findIndex(
        (column) =>
          column.group === 'formativeAverage' && column.tpHeader === tpHeader,
      );
      if (averageIndex >= 0) {
        const references = formativeIndexesForTp(tpHeader).map((column) =>
          referenceAt(worksheetRow, column),
        );
        setFormula(
          worksheet,
          worksheetRow,
          averageIndex,
          averageFormula(references),
        );
      }
    });

    const formativeReferences = formativeAverageIndexes
      .filter((index) => index >= 0)
      .map((index) => referenceAt(worksheetRow, index));
    setFormula(
      worksheet,
      worksheetRow,
      formativeAverageIndex,
      averageFormula(formativeReferences),
    );
    setFormula(
      worksheet,
      worksheetRow,
      summativeAverageIndex,
      averageFormula(
        summativeIndexes.map((column) => referenceAt(worksheetRow, column)),
      ),
    );

    const weightedNumerator = positiveWeights.map(({ column, weight, always }) => {
      const reference = referenceAt(worksheetRow, column);
      return always
        ? `${reference}*${weight}`
        : `IF(COUNT(${reference})>0,${normalizedScore(reference)}*${weight},0)`;
    });
    const weightedDenominator = positiveWeights.map(({ column, weight, always }) => {
      if (always) return String(weight);
      const reference = referenceAt(worksheetRow, column);
      return `IF(COUNT(${reference})>0,${weight},0)`;
    });
    const finalIndex = columnIndex('Akhir');
    const assessmentReferences = gradeAssessmentIndexes.map((column) =>
      referenceAt(worksheetRow, column),
    );
    const finalFormula =
      `IF(COUNT(${assessmentReferences.join(',')})=0,"—",IF((${weightedDenominator.join('+') || '0'})>0,MAX(0,MIN(100,ROUND((${weightedNumerator.join('+') || '0'})/(${weightedDenominator.join('+') || '0'}),0))),"—"))`;
    setFormula(worksheet, worksheetRow, finalIndex, finalFormula);

    const predicateIndex = columnIndex('Pred');
    const finalReference = referenceAt(worksheetRow, finalIndex);
    setFormula(
      worksheet,
      worksheetRow,
      predicateIndex,
      `IF(ISNUMBER(${finalReference}),IF(${finalReference}>=90,"A",IF(${finalReference}>=80,"B",IF(${finalReference}>=70,"C","D"))),"-")`,
    );
  });

  merge(merges, 0, 0, 0, lastColumn);
  merge(merges, 1, 0, 1, lastColumn);

  columns.forEach((column, index) => {
    if (column.headerRowSpan === 'all') {
      worksheet[cellAddress(groupRow, index)].v = column.label;
      merge(merges, groupRow, index, leafHeaderRow, index);
    } else if (column.headerRowSpan === 'middle') {
      worksheet[cellAddress(middleHeaderRow, index)].v = column.label;
      merge(merges, middleHeaderRow, index, leafHeaderRow, index);
    } else {
      worksheet[cellAddress(middleHeaderRow, index)].v = column.tpHeader || '';
      worksheet[cellAddress(leafHeaderRow, index)].v = column.tpLeaf || '';
    }
  });

  worksheet[cellAddress(groupRow, additionalStart)].v =
    `Nilai Tambahan\nAbsensi & Kehadiran · Partisipasi & Sikap · Asesmen Formatif (${subject.shortName} · ${tpKeys.length} TP)`;
  merge(merges, groupRow, additionalStart, groupRow, additionalEnd);
  worksheet[cellAddress(groupRow, summativeStart)].v =
    `Asesmen Sumatif (${slmKeys.length} SLM)`;
  merge(merges, groupRow, summativeStart, groupRow, summativeEnd);
  worksheet[cellAddress(groupRow, finalStart)].v = 'Nilai Akhir Rapor';
  merge(merges, groupRow, finalStart, groupRow, finalStart + 2);

  for (let column = additionalStart; column <= additionalEnd;) {
    const tpHeader = columns[column].tpHeader;
    if (!tpHeader) {
      column++;
      continue;
    }
    let endColumn = column;
    while (columns[endColumn + 1]?.tpHeader === tpHeader) {
      endColumn++;
    }
    merge(merges, middleHeaderRow, column, middleHeaderRow, endColumn);
    column = endColumn + 1;
  }

  worksheet['!merges'] = merges;
  worksheet['!cols'] = columns.map(({ width }) => ({ wch: width }));
  worksheet['!rows'] = [
    { hpt: 30 },
    { hpt: 24 },
    { hpt: 8 },
    { hpt: 38 },
    { hpt: 34 },
    { hpt: 24 },
    ...rows.map(() => ({ hpt: 22 })),
  ];

  const titleStyle: CellStyle = {
    fill: { patternType: 'solid', fgColor: { rgb: '0F172A' } },
    font: { name: 'Arial', sz: 15, bold: true, color: { rgb: 'FFFFFF' } },
    alignment: { horizontal: 'left', vertical: 'center' },
  };
  const subtitleStyle: CellStyle = {
    fill: { patternType: 'solid', fgColor: { rgb: 'F8FAFC' } },
    font: { name: 'Arial', sz: 10, color: { rgb: '475569' } },
    alignment: { horizontal: 'left', vertical: 'center' },
  };
  for (let column = 0; column <= lastColumn; column++) {
    setStyle(worksheet, 0, column, titleStyle);
    setStyle(worksheet, 1, column, subtitleStyle);
  }

  columns.forEach((column, index) => {
    const groupStyle = headerStyle(column.group);
    const isTopGroup = column.headerRowSpan === undefined;
    setStyle(worksheet, groupRow, index, groupStyle);
    setStyle(worksheet, middleHeaderRow, index, headerStyle(column.group));
    setStyle(
      worksheet,
      leafHeaderRow,
      index,
      headerStyle(column.group, 9),
    );
    if (column.group === 'identity' || column.group === 'sas') {
      setStyle(worksheet, groupRow, index, headerStyle(column.group));
    }
    if (isTopGroup) {
      setStyle(worksheet, middleHeaderRow, index, headerStyle(column.group));
    }
  });
  for (let column = additionalStart; column <= additionalEnd; column++) {
    setStyle(worksheet, groupRow, column, {
      fill: { patternType: 'solid', fgColor: { rgb: 'EDE9FE' } },
      font: { name: 'Arial', sz: 10, bold: true, color: { rgb: '2E1065' } },
      alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
      border: BORDER,
    });
  }
  for (let column = summativeStart; column <= summativeEnd; column++) {
    setStyle(worksheet, groupRow, column, {
      fill: { patternType: 'solid', fgColor: { rgb: 'F0FDFA' } },
      font: { name: 'Arial', sz: 10, bold: true, color: { rgb: '134E4A' } },
      alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
      border: BORDER,
    });
  }
  for (let column = finalStart; column <= finalStart + 2; column++) {
    setStyle(worksheet, groupRow, column, {
      fill: { patternType: 'solid', fgColor: { rgb: '1E293B' } },
      font: { name: 'Arial', sz: 10, bold: true, color: { rgb: 'FFFFFF' } },
      alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
      border: BORDER,
    });
  }

  const dataStyleForColumn = (
    column: ExportColumn,
    row: GradebookXlsxRow,
  ): CellStyle => {
    const predictionColor: Record<string, string> = {
      A: '047857',
      B: '0369A1',
      C: 'B45309',
      D: 'BE123C',
      '-': '94A3B8',
    };
    const isMonospace =
      column.group !== 'identity' ||
      column.label === 'No' ||
      column.label === 'Nomor Induk';
    const color =
      column.label === 'Pred'
        ? predictionColor[row.summary.predikat.kode] || '0F172A'
        : column.group === 'report'
          ? '075985'
          : '0F172A';

    return {
      fill: { patternType: 'solid', fgColor: { rgb: DATA_COLORS[column.group] } },
      font: {
        name: isMonospace ? 'Consolas' : 'Arial',
        sz: 10,
        bold: ['formativeAverage', 'summativeAverage', 'final', 'report'].includes(column.group),
        color: { rgb: color },
      },
      alignment: {
        horizontal:
          column.group === 'identity' &&
          column.label !== 'No' &&
          column.label !== 'Nomor Induk' &&
          column.label !== 'JK'
            ? 'left'
            : 'center',
        vertical: 'center',
        wrapText: column.group === 'participation',
      },
      border: BORDER,
    };
  };

  rows.forEach((row, rowIndex) => {
    const worksheetRow = dataStartRow + rowIndex;
    columns.forEach((column, columnIndex) => {
      setStyle(worksheet, worksheetRow, columnIndex, dataStyleForColumn(column, row));
    });
  });

  const workbook = XLSX.utils.book_new();
  workbook.Props = {
    Title: `Input Nilai Kelas ${rombel} - ${subject.name}`,
    Subject: `Semester ${semester} Tahun Ajaran ${academicYear || '-'}`,
  };
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Input Nilai');

  const bytes = XLSX.write(workbook, {
    bookType: 'xlsx',
    type: 'array',
    cellStyles: true,
    compression: true,
  }) as ArrayBuffer;
  const safeSubjectCode = sanitizeFilenamePart(subject.code) || 'Mapel';
  return {
    bytes,
    filename: `Input_Nilai_${sanitizeFilenamePart(rombel)}_${safeSubjectCode}_Smt${semester}.xlsx`,
  };
}

export function downloadGradebookXlsx(params: GradebookXlsxParams): string {
  const { bytes, filename } = buildGradebookXlsx(params);
  const blob = new Blob([bytes], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}
