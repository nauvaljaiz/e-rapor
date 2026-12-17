import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSelectionTsv,
  clearGradebookSelectionRange,
  countEditableCellsInRange,
  formatSelectionSummary,
  getGradebookEditableTargets,
  getGradebookRowGridValues,
  getGradebookValueColCount,
  getSelectionCellBoxShadow,
  getSelectionEdgeFlags,
  moveCoord,
  normalizeSelectionRange,
} from './gradebookSelection';
import { DEFAULT_GRADING_CONFIG, computeGradeSummary, createEmptyGrade } from './grading';
import type { SubjectInfo } from '../types/rapor';

const SUBJECT: SubjectInfo = {
  id: 'mtk',
  code: 'MTK',
  name: 'Matematika',
  shortName: 'Matematika',
  tpCount: 2,
  tpLabels: ['Bilangan Cacah', 'Pengukuran'],
  tpKktpCounts: [2, 1],
  slmCount: 2,
};

test('normalizeSelectionRange computes bounds regardless of drag direction', () => {
  const forward = normalizeSelectionRange({ row: 1, col: 4 }, { row: 3, col: 7 });
  assert.deepEqual(forward, {
    minRow: 1,
    maxRow: 3,
    minCol: 4,
    maxCol: 7,
    rowCount: 3,
    colCount: 4,
    cellCount: 12,
  });

  const reverse = normalizeSelectionRange({ row: 3, col: 7 }, { row: 1, col: 4 });
  assert.deepEqual(reverse, forward);
  assert.equal(formatSelectionSummary(reverse), '12 sel (3×4)');
});

test('getSelectionEdgeFlags marks perimeter edges and anchor cell accurately', () => {
  const anchor = { row: 2, col: 5 };
  const focus = { row: 0, col: 3 };
  const range = normalizeSelectionRange(anchor, focus);

  const topLeft = getSelectionEdgeFlags(0, 3, range, anchor, focus);
  assert.equal(topLeft.isSelected, true);
  assert.equal(topLeft.top, true);
  assert.equal(topLeft.left, true);
  assert.equal(topLeft.bottom, false);
  assert.equal(topLeft.right, false);
  assert.equal(topLeft.isAnchor, false);

  const middle = getSelectionEdgeFlags(1, 4, range, anchor, focus);
  assert.equal(middle.isSelected, true);
  assert.equal(middle.top, false);
  assert.equal(middle.bottom, false);
  assert.equal(middle.left, false);
  assert.equal(middle.right, false);

  const bottomRightAnchor = getSelectionEdgeFlags(2, 5, range, anchor, focus);
  assert.equal(bottomRightAnchor.isSelected, true);
  assert.equal(bottomRightAnchor.bottom, true);
  assert.equal(bottomRightAnchor.right, true);
  assert.equal(bottomRightAnchor.isAnchor, true);

  const boxShadow = getSelectionCellBoxShadow(bottomRightAnchor);
  assert.match(boxShadow || '', /inset 0 -2px 0 0 #0369a1/);
  assert.match(boxShadow || '', /inset -2px 0 0 0 #0369a1/);
});

test('moveCoord clamps keyboard range extension inside grid bounds', () => {
  assert.deepEqual(moveCoord({ row: 0, col: 0 }, 'up', 5, 10), { row: 0, col: 0 });
  assert.deepEqual(moveCoord({ row: 0, col: 0 }, 'left', 5, 10), { row: 0, col: 0 });
  assert.deepEqual(moveCoord({ row: 4, col: 9 }, 'down', 5, 10), { row: 4, col: 9 });
  assert.deepEqual(moveCoord({ row: 4, col: 9 }, 'right', 5, 10), { row: 4, col: 9 });
  assert.deepEqual(moveCoord({ row: 2, col: 3 }, 'right', 5, 10), { row: 2, col: 4 });
});

test('getGradebookRowGridValues aligns with table columns and buildSelectionTsv exports Excel-ready TSV', () => {
  const tpKeys: `tp${number}`[] = ['tp1', 'tp2'];
  const tpKktpCounts = [2, 1];
  const slmKeys: `slm${number}`[] = ['slm1', 'slm2'];

  const rec1 = createEmptyGrade('s1', '4A', 'mtk', '1');
  rec1.attendance = { sakit: 1, ijin: 0, alfa: 0 };
  rec1.participation = { keaktifan: 88, sikap: 90 };
  rec1.kktpScores = { tp1: [80, 90], tp2: [85] };
  rec1.formative = { ...rec1.formative, tp1: 85, tp2: 85 };
  rec1.summative = { ...rec1.summative, slm1: 84, slm2: null, sas: 86 };

  const rec2 = createEmptyGrade('s2', '4A', 'mtk', '1');
  rec2.kktpScores = { tp1: [70, null], tp2: [null] };
  rec2.formative = { ...rec2.formative, tp1: 70, tp2: null };

  const row1 = getGradebookRowGridValues(
    {
      student: { nis: '001', name: 'Ahmad\tFauzan', gender: 'L' },
      record: rec1,
      summary: computeGradeSummary('Ahmad Fauzan', SUBJECT, rec1, DEFAULT_GRADING_CONFIG),
    },
    0,
    tpKeys,
    tpKktpCounts,
    slmKeys,
  );
  const row2 = getGradebookRowGridValues(
    {
      student: { nis: '002', name: 'Bunga', gender: 'P' },
      record: rec2,
      summary: computeGradeSummary('Bunga', SUBJECT, rec2, DEFAULT_GRADING_CONFIG),
    },
    1,
    tpKeys,
    tpKktpCounts,
    slmKeys,
  );

  const expectedCols = getGradebookValueColCount(2, tpKktpCounts, 2);
  assert.equal(row1.length, expectedCols);
  assert.equal(row2.length, expectedCols);

  // Columns 11..15 are TP1 K1, TP1 K2, TP1 avg, TP2 K1, Rata-F
  const range = normalizeSelectionRange({ row: 0, col: 11 }, { row: 1, col: 15 });
  const tsv = buildSelectionTsv([row1, row2], range);
  assert.equal(tsv, '80\t90\t85\t85\t85\n70\t\t70\t\t70');

  // Identity columns sanitize tabs/newlines and partial graded student exports numeric Akhir & Pred
  const idToEnd = normalizeSelectionRange({ row: 1, col: 2 }, { row: 1, col: expectedCols - 1 });
  const row2Tsv = buildSelectionTsv([row1, row2], idToEnd);
  assert.ok(row2Tsv.startsWith('Bunga\tP\t0\t0\t0\t100\t100'));
  assert.match(row2Tsv, /\t\d+\t[A-D]$/);

  // Completely ungraded student exports empty string for Akhir and Pred (not '-' or '—')
  const rec3 = createEmptyGrade('s3', '4A', 'mtk', '1');
  const row3 = getGradebookRowGridValues(
    {
      student: { nis: '003', name: 'Cahyo', gender: 'L' },
      record: rec3,
      summary: computeGradeSummary('Cahyo', SUBJECT, rec3, DEFAULT_GRADING_CONFIG),
    },
    2,
    tpKeys,
    tpKktpCounts,
    slmKeys,
  );
  const ungradedEnd = normalizeSelectionRange({ row: 2, col: expectedCols - 2 }, { row: 2, col: expectedCols - 1 });
  assert.equal(buildSelectionTsv([row1, row2, row3], ungradedEnd), '\t');
});

test('clearGradebookSelectionRange clears editable scores & attendance across multi-cell range and skips read-only columns', () => {
  const tpKeys: `tp${number}`[] = ['tp1', 'tp2'];
  const tpKktpCounts = [2, 1];
  const slmKeys: `slm${number}`[] = ['slm1', 'slm2'];

  const targets = getGradebookEditableTargets(tpKeys, tpKktpCounts, slmKeys);
  assert.equal(targets.length, getGradebookValueColCount(2, tpKktpCounts, 2));

  const rec1 = createEmptyGrade('s1', '4A', 'mtk', '1');
  rec1.attendance = { sakit: 2, ijin: 1, alfa: 0 };
  rec1.participation = { keaktifan: 85, sikap: 90 };
  rec1.kktpScores = { tp1: [80, 90], tp2: [88] };
  rec1.formative = { ...rec1.formative, tp1: 85, tp2: 88 };
  rec1.summative = { ...rec1.summative, slm1: 84, slm2: 86, sas: 92 };

  const rec2 = createEmptyGrade('s2', '4A', 'mtk', '1');
  rec2.attendance = { sakit: 0, ijin: 0, alfa: 0 };
  rec2.participation = { keaktifan: 78, sikap: null };
  rec2.kktpScores = { tp1: [70, null], tp2: [null] };
  rec2.formative = { ...rec2.formative, tp1: 70, tp2: null };

  // Read-only selection (No..JK) -> 0 editable cells
  const readOnlyRange = normalizeSelectionRange({ row: 0, col: 0 }, { row: 1, col: 3 });
  assert.equal(countEditableCellsInRange(readOnlyRange, 2, targets), 0);
  const readOnlyResult = clearGradebookSelectionRange(
    [{ record: rec1 }, { record: rec2 }],
    readOnlyRange,
    tpKeys,
    tpKktpCounts,
    slmKeys,
  );
  assert.equal(readOnlyResult.editableCellCount, 0);
  assert.equal(readOnlyResult.clearedCellCount, 0);
  assert.equal(readOnlyResult.updatedRecords.length, 0);

  // Mixed selection spanning TP1 K1 (col 11) through Rata-F (col 15) across both rows
  // Col 11: TP1 K1, Col 12: TP1 K2, Col 13: TP1 avg (read-only), Col 14: TP2 K1, Col 15: Rata-F (read-only)
  const formatifRange = normalizeSelectionRange({ row: 0, col: 11 }, { row: 1, col: 15 });
  assert.equal(countEditableCellsInRange(formatifRange, 2, targets), 6); // 3 editable cols * 2 rows
  const clearedFormatif = clearGradebookSelectionRange(
    [{ record: rec1 }, { record: rec2 }],
    formatifRange,
    tpKeys,
    tpKktpCounts,
    slmKeys,
  );
  assert.equal(clearedFormatif.editableCellCount, 6);
  assert.equal(clearedFormatif.clearedCellCount, 4); // rec1: 80,90,88 + rec2: 70
  assert.equal(clearedFormatif.updatedRecords.length, 2);
  assert.deepEqual(clearedFormatif.updatedRecords[0].kktpScores?.tp1, [null, null]);
  assert.equal(clearedFormatif.updatedRecords[0].formative.tp1, null);
  assert.equal(clearedFormatif.updatedRecords[0].formative.tp2, null);
  assert.equal(clearedFormatif.updatedRecords[0].summative.sas, 92); // untouched
  assert.deepEqual(clearedFormatif.updatedRecords[1].kktpScores?.tp1, [null, null]);
  assert.equal(clearedFormatif.updatedRecords[1].formative.tp1, null);

  // Attendance & SAS range
  const attRange = normalizeSelectionRange({ row: 0, col: 4 }, { row: 1, col: 5 }); // S, I
  const clearedAtt = clearGradebookSelectionRange(
    [{ record: rec1 }, { record: rec2 }],
    attRange,
    tpKeys,
    tpKktpCounts,
    slmKeys,
  );
  assert.equal(clearedAtt.clearedCellCount, 2); // only rec1 had S=2, I=1; rec2 already 0,0
  assert.equal(clearedAtt.updatedRecords.length, 1);
  assert.deepEqual(clearedAtt.updatedRecords[0].attendance, { sakit: 0, ijin: 0, alfa: 0 });
});

test('filterActiveContextDrafts isolates unsaved drafts to active rombel, sanitized subjectId, and semester', async () => {
  const { filterActiveContextDrafts } = await import('./gradebookSelection');

  const matchActive = createEmptyGrade('s1', '6A', 'mapel_1_mxinpim3_fa7gn0', '1');
  const matchUnsanitized = createEmptyGrade('s2', '6A', 'mapel_1_mxinpim3_fa7gn0 ', '1');
  const otherRombel = createEmptyGrade('s3', '6B', 'mapel_1_mxinpim3_fa7gn0', '1');
  const otherSubject = createEmptyGrade('s4', '6A', 'mapel_lain', '1');
  const otherSemester = createEmptyGrade('s5', '6A', 'mapel_1_mxinpim3_fa7gn0', '2');

  const drafts = {
    [matchActive.id]: matchActive,
    draft_space: matchUnsanitized,
    [otherRombel.id]: otherRombel,
    [otherSubject.id]: otherSubject,
    [otherSemester.id]: otherSemester,
  };

  const filtered = filterActiveContextDrafts(
    drafts,
    '6A',
    'mapel_1_mxinpim3_fa7gn0',
    '1',
  );
  assert.deepEqual(
    filtered.map((r) => r.studentId),
    ['s1', 's2'],
  );

  assert.deepEqual(filterActiveContextDrafts(drafts, '6A', '', '1'), []);
  assert.deepEqual(filterActiveContextDrafts(drafts, '6A', undefined, '1'), []);
});

