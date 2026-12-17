import type {
  ComputedGradeSummary,
  RombelId,
  Semester,
  Student,
  StudentSubjectGrade,
} from '../types/rapor';
import {
  applyKktpScoreUpdate,
  calculateAverage,
  getKktpScoresForTp,
  sanitizeSubjectId,
} from './grading';

export interface CellCoord {
  row: number;
  col: number;
}

export interface CellRange {
  minRow: number;
  maxRow: number;
  minCol: number;
  maxCol: number;
  rowCount: number;
  colCount: number;
  cellCount: number;
}

export interface SelectionEdgeFlags {
  isSelected: boolean;
  isAnchor: boolean;
  isFocus: boolean;
  top: boolean;
  bottom: boolean;
  left: boolean;
  right: boolean;
}

export interface GradebookGridRowInput {
  student: Pick<Student, 'nis' | 'name' | 'gender'>;
  record: StudentSubjectGrade;
  summary: Pick<
    ComputedGradeSummary,
    'hadir' | 'nilaiKehadiran' | 'rataFormatif' | 'rataSumatif' | 'nilaiRapor' | 'predikat'
  >;
}

export type EditableGridCellTarget =
  | { kind: 'attendance'; field: 'sakit' | 'ijin' | 'alfa' }
  | { kind: 'participation'; field: 'keaktifan' | 'sikap' }
  | { kind: 'formative'; field: `tp${number}`; kktpIdx: number; kktpCount: number }
  | { kind: 'summative'; field: `slm${number}` | 'sas' };

export function getGradebookEditableTargets(
  tpKeys: `tp${number}`[],
  tpKktpCounts: number[],
  slmKeys: `slm${number}`[],
): Array<EditableGridCellTarget | null> {
  const targets: Array<EditableGridCellTarget | null> = [
    null, // No
    null, // NIS
    null, // Nama Murid
    null, // JK
    { kind: 'attendance', field: 'sakit' },
    { kind: 'attendance', field: 'ijin' },
    { kind: 'attendance', field: 'alfa' },
    null, // Hadir
    null, // Nilai Kehadiran
    { kind: 'participation', field: 'keaktifan' },
    { kind: 'participation', field: 'sikap' },
  ];

  tpKeys.forEach((field, tpIdx) => {
    const count = tpKktpCounts[tpIdx] ?? 1;
    for (let kIdx = 0; kIdx < count; kIdx += 1) {
      targets.push({ kind: 'formative', field, kktpIdx: kIdx, kktpCount: count });
    }
    if (count > 1) {
      targets.push(null); // TPx rata-rata
    }
  });

  targets.push(null); // Rata-F

  slmKeys.forEach((field) => {
    targets.push({ kind: 'summative', field });
  });

  targets.push(null); // Rata-S
  targets.push({ kind: 'summative', field: 'sas' });
  targets.push(null); // Akhir
  targets.push(null); // Pred

  return targets;
}

export function countEditableCellsInRange(
  range: CellRange | null,
  rowCount: number,
  editableTargets: Array<EditableGridCellTarget | null>,
): number {
  if (!range || rowCount <= 0 || editableTargets.length === 0) return 0;
  const maxRow = Math.min(range.maxRow, rowCount - 1);
  const maxCol = Math.min(range.maxCol, editableTargets.length - 1);
  const minRow = Math.max(0, range.minRow);
  const minCol = Math.max(0, range.minCol);
  if (maxRow < minRow || maxCol < minCol) return 0;

  let editableCols = 0;
  for (let c = minCol; c <= maxCol; c += 1) {
    if (editableTargets[c]) editableCols += 1;
  }
  return editableCols * (maxRow - minRow + 1);
}

export function clearGradebookSelectionRange(
  rows: Array<{ record: StudentSubjectGrade }>,
  range: CellRange,
  tpKeys: `tp${number}`[],
  tpKktpCounts: number[],
  slmKeys: `slm${number}`[],
): {
  updatedRecords: StudentSubjectGrade[];
  clearedCellCount: number;
  editableCellCount: number;
} {
  if (rows.length === 0) {
    return { updatedRecords: [], clearedCellCount: 0, editableCellCount: 0 };
  }

  const targets = getGradebookEditableTargets(tpKeys, tpKktpCounts, slmKeys);
  const minRow = Math.max(0, range.minRow);
  const maxRow = Math.min(range.maxRow, rows.length - 1);
  const minCol = Math.max(0, range.minCol);
  const maxCol = Math.min(range.maxCol, targets.length - 1);

  if (maxRow < minRow || maxCol < minCol) {
    return { updatedRecords: [], clearedCellCount: 0, editableCellCount: 0 };
  }

  const updatedRecords: StudentSubjectGrade[] = [];
  let clearedCellCount = 0;
  let editableCellCount = 0;

  for (let r = minRow; r <= maxRow; r += 1) {
    const baseRecord = rows[r]?.record;
    if (!baseRecord) continue;

    let currentRecord = baseRecord;
    let rowChanged = false;

    for (let c = minCol; c <= maxCol; c += 1) {
      const target = targets[c];
      if (!target) continue;
      editableCellCount += 1;

      if (target.kind === 'attendance') {
        if (currentRecord.attendance[target.field] !== 0) {
          currentRecord = {
            ...currentRecord,
            attendance: {
              ...currentRecord.attendance,
              [target.field]: 0,
            },
          };
          rowChanged = true;
          clearedCellCount += 1;
        }
      } else if (target.kind === 'participation') {
        const existing = currentRecord.participation?.[target.field] ?? null;
        if (existing !== null) {
          currentRecord = {
            ...currentRecord,
            participation: {
              ...(currentRecord.participation || { keaktifan: null, sikap: null }),
              [target.field]: null,
            },
          };
          rowChanged = true;
          clearedCellCount += 1;
        }
      } else if (target.kind === 'formative') {
        const kktpVals = getKktpScoresForTp(currentRecord, target.field, target.kktpCount);
        const existing = kktpVals[target.kktpIdx] ?? null;
        if (existing !== null) {
          const nextFormative = applyKktpScoreUpdate(
            currentRecord,
            target.field,
            target.kktpIdx,
            target.kktpCount,
            null,
          );
          currentRecord = {
            ...currentRecord,
            formative: nextFormative.formative,
            kktpScores: nextFormative.kktpScores,
          };
          rowChanged = true;
          clearedCellCount += 1;
        }
      } else if (target.kind === 'summative') {
        const existing = currentRecord.summative[target.field] ?? null;
        if (existing !== null) {
          currentRecord = {
            ...currentRecord,
            summative: {
              ...currentRecord.summative,
              [target.field]: null,
            },
          };
          rowChanged = true;
          clearedCellCount += 1;
        }
      }
    }

    if (rowChanged) {
      updatedRecords.push(currentRecord);
    }
  }

  return { updatedRecords, clearedCellCount, editableCellCount };
}

export function normalizeSelectionRange(anchor: CellCoord, focus: CellCoord): CellRange {
  const minRow = Math.min(anchor.row, focus.row);
  const maxRow = Math.max(anchor.row, focus.row);
  const minCol = Math.min(anchor.col, focus.col);
  const maxCol = Math.max(anchor.col, focus.col);
  const rowCount = maxRow - minRow + 1;
  const colCount = maxCol - minCol + 1;

  return {
    minRow,
    maxRow,
    minCol,
    maxCol,
    rowCount,
    colCount,
    cellCount: rowCount * colCount,
  };
}

export function isCellInRange(row: number, col: number, range: CellRange | null): boolean {
  if (!range) return false;
  return row >= range.minRow && row <= range.maxRow && col >= range.minCol && col <= range.maxCol;
}

export function getSelectionEdgeFlags(
  row: number,
  col: number,
  range: CellRange | null,
  anchor: CellCoord | null,
  focus: CellCoord | null,
): SelectionEdgeFlags {
  const isSelected = isCellInRange(row, col, range);
  const isAnchor = Boolean(anchor && anchor.row === row && anchor.col === col);
  const isFocus = Boolean(focus && focus.row === row && focus.col === col);

  if (!isSelected || !range) {
    return {
      isSelected: false,
      isAnchor,
      isFocus,
      top: false,
      bottom: false,
      left: false,
      right: false,
    };
  }

  return {
    isSelected: true,
    isAnchor,
    isFocus,
    top: row === range.minRow,
    bottom: row === range.maxRow,
    left: col === range.minCol,
    right: col === range.maxCol,
  };
}

export function clampCoord(coord: CellCoord, rowCount: number, colCount: number): CellCoord {
  const maxRow = Math.max(0, rowCount - 1);
  const maxCol = Math.max(0, colCount - 1);
  return {
    row: Math.min(Math.max(0, coord.row), maxRow),
    col: Math.min(Math.max(0, coord.col), maxCol),
  };
}

export function moveCoord(
  coord: CellCoord,
  direction: 'up' | 'down' | 'left' | 'right',
  rowCount: number,
  colCount: number,
): CellCoord {
  const deltaRow = direction === 'up' ? -1 : direction === 'down' ? 1 : 0;
  const deltaCol = direction === 'left' ? -1 : direction === 'right' ? 1 : 0;
  return clampCoord(
    { row: coord.row + deltaRow, col: coord.col + deltaCol },
    rowCount,
    colCount,
  );
}

export function getGradebookValueColCount(
  tpCount: number,
  tpKktpCounts: number[],
  slmCount: number,
): number {
  let formatifCols = 0;
  for (let i = 0; i < tpCount; i += 1) {
    const kktpCount = tpKktpCounts[i] ?? 1;
    formatifCols += kktpCount > 1 ? kktpCount + 1 : 1;
  }
  // Identity (4: No, NIS, Nama, JK) + Kehadiran (5: S, I, A, Hadir, Nilai)
  // + Sikap & Keaktifan (2) + Formatif (formatifCols + 1 Rata-F)
  // + Sumatif (slmCount + 1 Rata-S) + SAS (1) + Nilai Akhir (2: Akhir, Pred)
  return 4 + 5 + 2 + formatifCols + 1 + slmCount + 1 + 1 + 2;
}

function formatNullableScore(value: number | null | undefined): string {
  return value === null || value === undefined ? '' : String(value);
}

export function getGradebookRowGridValues(
  row: GradebookGridRowInput,
  rowIndex: number,
  tpKeys: `tp${number}`[],
  tpKktpCounts: number[],
  slmKeys: `slm${number}`[],
): string[] {
  const { student, record, summary } = row;
  const cells: string[] = [
    String(rowIndex + 1),
    student.nis,
    student.name,
    student.gender,
    String(record.attendance.sakit),
    String(record.attendance.ijin),
    String(record.attendance.alfa),
    String(summary.hadir),
    String(summary.nilaiKehadiran),
    formatNullableScore(record.participation?.keaktifan),
    formatNullableScore(record.participation?.sikap),
  ];

  tpKeys.forEach((field, tpIdx) => {
    const count = tpKktpCounts[tpIdx] ?? 1;
    const kktpVals = getKktpScoresForTp(record, field, count);
    kktpVals.forEach((val) => {
      cells.push(formatNullableScore(val));
    });
    if (count > 1) {
      cells.push(formatNullableScore(calculateAverage(kktpVals)));
    }
  });

  cells.push(formatNullableScore(summary.rataFormatif));

  slmKeys.forEach((field) => {
    cells.push(formatNullableScore(record.summative[field]));
  });

  cells.push(formatNullableScore(summary.rataSumatif));
  cells.push(formatNullableScore(record.summative.sas));
  cells.push(formatNullableScore(summary.nilaiRapor));
  cells.push(summary.predikat.kode === '-' ? '' : summary.predikat.kode);

  return cells;
}

function sanitizeTsvCell(raw: string): string {
  return raw.replace(/[\t\r\n]+/g, ' ').trim();
}

export function buildSelectionTsv(gridValues: string[][], range: CellRange): string {
  if (gridValues.length === 0) return '';
  const maxRow = Math.min(range.maxRow, gridValues.length - 1);
  const lines: string[] = [];

  for (let r = Math.max(0, range.minRow); r <= maxRow; r += 1) {
    const row = gridValues[r] || [];
    const maxCol = Math.min(range.maxCol, row.length - 1);
    const cols: string[] = [];
    for (let c = Math.max(0, range.minCol); c <= maxCol; c += 1) {
      cols.push(sanitizeTsvCell(row[c] ?? ''));
    }
    lines.push(cols.join('\t'));
  }

  return lines.join('\n');
}

export function formatSelectionSummary(range: CellRange): string {
  return `${range.cellCount} sel (${range.rowCount}×${range.colCount})`;
}

export function getSelectionCellBoxShadow(
  flags: SelectionEdgeFlags,
  stickyShadow?: string,
): string | undefined {
  if (!flags.isSelected) return stickyShadow;

  const shadows: string[] = [];
  if (flags.top) shadows.push('inset 0 2px 0 0 #0369a1');
  if (flags.bottom) shadows.push('inset 0 -2px 0 0 #0369a1');
  if (flags.left) shadows.push('inset 2px 0 0 0 #0369a1');
  if (flags.right) shadows.push('inset -2px 0 0 0 #0369a1');
  if (stickyShadow) shadows.push(stickyShadow);

  return shadows.length > 0 ? shadows.join(', ') : undefined;
}

export function filterActiveContextDrafts(
  draftGrades: Record<string, StudentSubjectGrade>,
  rombel: RombelId,
  subjectId: string | null | undefined,
  semester: Semester,
): StudentSubjectGrade[] {
  if (!rombel || !subjectId) return [];
  const cleanTargetSubjectId = sanitizeSubjectId(subjectId);
  return Object.values(draftGrades).filter(
    (rec) =>
      rec.rombel === rombel &&
      rec.semester === semester &&
      sanitizeSubjectId(rec.subjectId) === cleanTargetSubjectId,
  );
}
