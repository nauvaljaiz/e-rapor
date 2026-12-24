import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSubjectGradeWithMethod,
  createDefaultSchoolGradingMethodConfig,
  createDefaultSubjectGradingMethodConfig,
  DEFAULT_CONVERSION_PRESETS,
  DEFAULT_PREDICATE_BANDS,
  resolveRemedialScore,
  validateGradingMethodConfig,
  validateRangeCoverage,
} from './gradingMethods';
import {
  buildAdminLedgerRows,
  computeGradeSummary,
  DEFAULT_GRADING_CONFIG,
  DEFAULT_SCHOOL_PROFILE,
  SUBJECTS,
} from './grading';
import {
  canAccessTeachingAssignment,
  createInitialLearningPlanForAssignment,
  resolveSubjectsForRombelWithPlans,
} from './teachingAssignments';
import { buildAllStudentsRecapWorkbook } from './xlsxExport';
import { buildAnalyticsReport } from './analytics';
import { XLSX } from './xlsxLibrary';
import type {
  AssignmentLearningPlan,
  FormativeScores,
  Student,
  StudentSubjectGrade,
  SubjectGradingMethodConfig,
  SubjectInfo,
  TeachingAssignment,
} from '../types/rapor';

const BASE_SUBJECT: SubjectInfo = {
  ...SUBJECTS.find((s) => s.id === 'mtk')!,
  id: 'mtk',
  code: 'MTK',
  name: 'Matematika',
  shortName: 'MTK',
  kkm: 75,
  rombels: ['4A', '4B'],
  tpCount: 3,
  slmCount: 2,
  tpLabels: ['Bilangan Cacah', 'Pecahan Senilai', 'Bangun Datar'],
};

const BASE_SUBJECT_IPA: SubjectInfo = {
  ...SUBJECTS.find((s) => s.id === 'ipas')!,
  id: 'ipas',
  code: 'IPAS',
  name: 'IPAS',
  shortName: 'IPAS',
  kkm: 70,
  rombels: ['4A', '4B'],
  tpCount: 2,
  slmCount: 1,
  tpLabels: ['Tumbuhan', 'Energi'],
};

function makeFormative(partial: Partial<FormativeScores>): FormativeScores {
  return {
    tp1: null,
    tp2: null,
    tp3: null,
    tp4: null,
    ...partial,
  };
}

function makeConfig(
  overrides: Partial<SubjectGradingMethodConfig> = {},
): SubjectGradingMethodConfig {
  const base = createDefaultSubjectGradingMethodConfig({
    academicYear: '2025/2026',
    semester: '1',
    rombel: '4A',
    teacherUid: 'guru_1',
    subject: BASE_SUBJECT,
    schoolConfig: DEFAULT_GRADING_CONFIG,
    actorUid: 'guru_1',
    actorName: 'Ibu Sari',
  });
  return {
    ...base,
    includeComponents: {
      kehadiran: false,
      keaktifan: false,
      sikap: false,
      formatif: true,
      sumatif: true,
      sas: true,
    },
    ...overrides,
  };
}

function makeGrade(
  overrides: Partial<StudentSubjectGrade> = {},
): StudentSubjectGrade {
  return {
    id: '1_4A_mtk_s1',
    studentId: 's1',
    rombel: '4A',
    subjectId: 'mtk',
    semester: '1',
    attendance: { sakit: 0, ijin: 0, alfa: 0 },
    participation: { keaktifan: null, sikap: null },
    formative: makeFormative({ tp1: 80, tp2: 90, tp3: 85 }),
    summative: { slm1: null, slm2: null, sas: null },
    ...overrides,
  };
}

// ============================================================
// 1. UNIT TESTS — ALL 5 PRIMARY CALCULATION METHODS
// ============================================================

test('Method A (average): calculates exact arithmetic mean of valid final assessments', () => {
  const cfg = makeConfig({ method: 'average' });
  const grade = makeGrade({
    formative: makeFormative({ tp1: 80, tp2: 90, tp3: 85 }),
    summative: { slm1: null, slm2: null, sas: null },
  });

  const result = computeSubjectGradeWithMethod({
    studentName: 'Budi Santoso',
    subject: BASE_SUBJECT,
    grade,
    methodConfig: cfg,
    schoolConfig: DEFAULT_GRADING_CONFIG,
  });

  assert.equal(result.nilaiRapor, 85);
  assert.equal(result.gradingMethodMeta?.method, 'average');
  assert.equal(result.gradingMethodMeta?.includedItems.length, 3);
  assert.equal(result.gradingMethodMeta?.uncomputableReason, undefined);
});

test('Method B (weighted_average): applies category/item weights, excludes zero-weight from denominator, and supports normalization', () => {
  // Explicit item weights matching spec example: 80*20% + 90*20% + 85*60% = 85
  const cfg = makeConfig({
    method: 'weighted_average',
    normalizeWeights: false,
    weights: {
      kehadiran: 0,
      keaktifan: 0,
      sikap: 0,
      formatif: 40,
      sumatif: 0,
      sas: 60,
    },
    itemWeights: {
      tp1: 20,
      tp2: 20,
      tp3: 0, // zero weight MUST be excluded from denominator!
      sas: 60,
    },
  });
  const grade = makeGrade({
    formative: makeFormative({ tp1: 80, tp2: 90, tp3: 10 }),
    summative: { slm1: null, slm2: null, sas: 85 },
  });

  const result = computeSubjectGradeWithMethod({
    studentName: 'Budi Santoso',
    subject: BASE_SUBJECT,
    grade,
    methodConfig: cfg,
    schoolConfig: DEFAULT_GRADING_CONFIG,
  });

  assert.equal(result.nilaiRapor, 85);
  const excludedTp3 = result.gradingMethodMeta?.excludedItems.find((i) => i.sourceKey === 'tp3');
  assert.ok(excludedTp3, 'zero-weight item should appear in excludedItems');
  assert.match(excludedTp3.excludedReason || '', /bobot.*0/i);

  // Normalization test: weights sum to 50 (formatif 20 + sas 30), normalizeWeights = true -> 80*(20/50) + 90*(30/50) = 86
  const cfgNorm = makeConfig({
    method: 'weighted_average',
    normalizeWeights: true,
    weights: {
      kehadiran: 0,
      keaktifan: 0,
      sikap: 0,
      formatif: 20,
      sumatif: 0,
      sas: 30,
    },
  });
  const validationNorm = validateGradingMethodConfig(cfgNorm);
  assert.equal(validationNorm.valid, true);

  const resultNorm = computeSubjectGradeWithMethod({
    studentName: 'Budi Santoso',
    subject: BASE_SUBJECT,
    grade: makeGrade({
      formative: makeFormative({ tp1: 80 }),
      summative: { slm1: null, slm2: null, sas: 90 },
    }),
    methodConfig: cfgNorm,
    schoolConfig: DEFAULT_GRADING_CONFIG,
  });
  assert.equal(resultNorm.nilaiRapor, 86);
});

test('Method B validation flags invalid/negative weights and non-100 total when normalization disabled', () => {
  const invalidSum = makeConfig({
    method: 'weighted_average',
    normalizeWeights: false,
    weights: {
      kehadiran: 0,
      keaktifan: 0,
      sikap: 0,
      formatif: 30,
      sumatif: 20,
      sas: 20, // total 70 != 100
    },
  });
  const resSum = validateGradingMethodConfig(invalidSum);
  assert.equal(resSum.valid, false);
  assert.ok(resSum.errors.some((e) => e.includes('100')));

  const negativeWeight = makeConfig({
    method: 'weighted_average',
    normalizeWeights: true,
    weights: {
      kehadiran: 0,
      keaktifan: 0,
      sikap: 0,
      formatif: -10,
      sumatif: 50,
      sas: 60,
    },
  });
  const resNeg = validateGradingMethodConfig(negativeWeight);
  assert.equal(resNeg.valid, false);
  assert.ok(resNeg.errors.some((e) => /negatif/i.test(e)));
});

test('Method C (highest_score): picks maximum valid final assessment score', () => {
  const cfg = makeConfig({ method: 'highest_score' });
  const grade = makeGrade({
    formative: makeFormative({ tp1: 70, tp2: 85, tp3: 95 }),
    summative: { slm1: null, slm2: null, sas: null },
  });

  const result = computeSubjectGradeWithMethod({
    studentName: 'Siti Aminah',
    subject: BASE_SUBJECT,
    grade,
    methodConfig: cfg,
    schoolConfig: DEFAULT_GRADING_CONFIG,
  });
  assert.equal(result.nilaiRapor, 95);
});

test('Method D (latest_score): selects latest by assessmentDate (not edit order), skipping draft & cancelled', () => {
  const cfg = makeConfig({
    method: 'latest_score',
    assessmentMeta: {
      tp1: { sourceKey: 'tp1', category: 'formatif', assessmentDate: '2026-01-10', status: 'final' },
      tp2: { sourceKey: 'tp2', category: 'formatif', assessmentDate: '2026-01-30', status: 'final' },
      tp3: { sourceKey: 'tp3', category: 'formatif', assessmentDate: '2026-01-20', status: 'final' },
      slm1: { sourceKey: 'slm1', category: 'sumatif', assessmentDate: '2026-02-05', status: 'draft' },
      slm2: { sourceKey: 'slm2', category: 'sumatif', assessmentDate: '2026-02-10', status: 'cancelled' },
    },
  });

  // tp2 is dated Jan 30 (latest final -> 90), while slm1 (Feb 5 draft) and slm2 (Feb 10 cancelled) are newer but excluded!
  const grade = makeGrade({
    formative: makeFormative({ tp1: 70, tp2: 90, tp3: 80 }),
    summative: { slm1: 100, slm2: 99, sas: null },
  });

  const result = computeSubjectGradeWithMethod({
    studentName: 'Siti Aminah',
    subject: BASE_SUBJECT,
    grade,
    methodConfig: cfg,
    schoolConfig: DEFAULT_GRADING_CONFIG,
  });

  assert.equal(result.nilaiRapor, 90);
  const excludedKeys = new Set(result.gradingMethodMeta?.excludedItems.map((i) => i.sourceKey));
  assert.equal(excludedKeys.has('slm1'), true);
  assert.equal(excludedKeys.has('slm2'), true);
});

test('Method E (tp_mastery): computes per-TP mastery, supports all 4 TP aggregations, and marks unassessed TP as not_assessed (never 0)', () => {
  // TP1 = 80, TP2 = 90, TP3 = null (unassessed)
  const grade = makeGrade({
    formative: makeFormative({ tp1: 80, tp2: 90 }),
    summative: { slm1: null, slm2: null, sas: null },
  });

  // 1) TP Average -> (80 + 90) / 2 = 85 (NOT (80 + 90 + 0) / 3 = 57!)
  const resAvg = computeSubjectGradeWithMethod({
    studentName: 'Ani',
    subject: BASE_SUBJECT,
    grade,
    methodConfig: makeConfig({ method: 'tp_mastery', tpAggregationMethod: 'average' }),
    schoolConfig: DEFAULT_GRADING_CONFIG,
  });
  assert.equal(resAvg.nilaiRapor, 85);
  const tp3Breakdown = resAvg.gradingMethodMeta?.tpBreakdowns.find((b) => b.tpKey === 'tp3');
  assert.equal(tp3Breakdown?.status, 'not_assessed');
  assert.equal(tp3Breakdown?.score, null);

  // 2) TP Weighted Average: TP1 weight 25, TP2 weight 75 -> (80*25 + 90*75)/100 = 87.5 -> 88
  const resWeighted = computeSubjectGradeWithMethod({
    studentName: 'Ani',
    subject: BASE_SUBJECT,
    grade,
    methodConfig: makeConfig({
      method: 'tp_mastery',
      tpAggregationMethod: 'weighted_average',
      tpWeights: { tp1: 25, tp2: 75, tp3: 50 },
    }),
    schoolConfig: DEFAULT_GRADING_CONFIG,
  });
  assert.equal(resWeighted.nilaiRapor, 88);

  // 3) TP Highest -> 90
  const resHigh = computeSubjectGradeWithMethod({
    studentName: 'Ani',
    subject: BASE_SUBJECT,
    grade,
    methodConfig: makeConfig({ method: 'tp_mastery', tpAggregationMethod: 'highest_score' }),
    schoolConfig: DEFAULT_GRADING_CONFIG,
  });
  assert.equal(resHigh.nilaiRapor, 90);

  // 4) TP Latest by assessmentDate (TP1 is Feb 20, TP2 is Jan 10 -> latest is TP1 = 80)
  const resLatest = computeSubjectGradeWithMethod({
    studentName: 'Ani',
    subject: BASE_SUBJECT,
    grade,
    methodConfig: makeConfig({
      method: 'tp_mastery',
      tpAggregationMethod: 'latest_score',
      assessmentMeta: {
        tp1: { sourceKey: 'tp1', category: 'formatif', tpKey: 'tp1', assessmentDate: '2026-02-20', status: 'final' },
        tp2: { sourceKey: 'tp2', category: 'formatif', tpKey: 'tp2', assessmentDate: '2026-01-10', status: 'final' },
      },
    }),
    schoolConfig: DEFAULT_GRADING_CONFIG,
  });
  assert.equal(resLatest.nilaiRapor, 80);
});

// ============================================================
// 2. EDGE CASES: EMPTY VS ZERO, DUPLICATES, REMEDIAL, NO NaN
// ============================================================

test('Empty values are excluded (not 0), while explicit 0 score IS counted as valid', () => {
  const cfg = makeConfig({ method: 'average' });

  // All empty -> nilaiRapor = null + uncomputableReason, never NaN or 0
  const allEmpty = computeSubjectGradeWithMethod({
    studentName: 'Dedi',
    subject: BASE_SUBJECT,
    grade: makeGrade({ formative: makeFormative({}) }),
    methodConfig: cfg,
    schoolConfig: DEFAULT_GRADING_CONFIG,
  });
  assert.equal(allEmpty.nilaiRapor, null);
  assert.ok(allEmpty.gradingMethodMeta?.uncomputableReason);
  assert.equal(Number.isNaN(allEmpty.nilaiRapor), false);

  // Explicit 0 and 100 -> average = 50 (0 is counted!), tp3 null is NOT counted
  const withZero = computeSubjectGradeWithMethod({
    studentName: 'Dedi',
    subject: BASE_SUBJECT,
    grade: makeGrade({ formative: makeFormative({ tp1: 0, tp2: 100 }) }),
    methodConfig: cfg,
    schoolConfig: DEFAULT_GRADING_CONFIG,
  });
  assert.equal(withZero.nilaiRapor, 50);
  assert.equal(withZero.gradingMethodMeta?.includedItems.length, 2);
});

test('Duplicate assessments are deduplicated and never double-counted', () => {
  const cfg = makeConfig({ method: 'average' });
  const grade = makeGrade({
    formative: makeFormative({}),
    assessmentRecords: [
      {
        id: 'asm_1',
        sourceKey: 'asm_1',
        label: 'Ulangan 1',
        category: 'formatif',
        score: 80,
        assessmentDate: '2026-01-10',
        status: 'final',
      },
      {
        id: 'asm_1', // exact duplicate ID!
        sourceKey: 'asm_1',
        label: 'Ulangan 1 Duplikat',
        category: 'formatif',
        score: 80,
        assessmentDate: '2026-01-10',
        status: 'final',
      },
      {
        id: 'asm_2',
        sourceKey: 'asm_2',
        label: 'Ulangan 2',
        category: 'formatif',
        score: 100,
        assessmentDate: '2026-01-20',
        status: 'final',
      },
    ],
  });

  const result = computeSubjectGradeWithMethod({
    studentName: 'Rina',
    subject: BASE_SUBJECT,
    grade,
    methodConfig: cfg,
    schoolConfig: DEFAULT_GRADING_CONFIG,
  });

  // If double-counted, (80+80+100)/3 = 87; properly deduplicated -> (80+100)/2 = 90
  assert.equal(result.nilaiRapor, 90);
  assert.equal(result.gradingMethodMeta?.includedItems.length, 2);
  assert.ok(
    result.gradingMethodMeta?.excludedItems.some((e) => /duplikat/i.test(e.excludedReason || '')),
  );
});

test('Remedial policies (highest, latest, average, cap_kktp) work accurately', () => {
  assert.equal(resolveRemedialScore({ originalScore: 60, remedialScore: 88, policy: 'highest', kktpThreshold: 75 }), 88);
  assert.equal(resolveRemedialScore({ originalScore: 80, remedialScore: 70, policy: 'highest', kktpThreshold: 75 }), 80);
  assert.equal(resolveRemedialScore({ originalScore: 80, remedialScore: 70, policy: 'latest', kktpThreshold: 75 }), 70);
  assert.equal(resolveRemedialScore({ originalScore: 60, remedialScore: 80, policy: 'average', kktpThreshold: 75 }), 70);
  assert.equal(resolveRemedialScore({ originalScore: 60, remedialScore: 92, policy: 'cap_kktp', kktpThreshold: 75 }), 75);
  assert.equal(resolveRemedialScore({ originalScore: 60, remedialScore: 72, policy: 'cap_kktp', kktpThreshold: 75 }), 72);

  // Full compute with remedial record targeting tp1
  const cfg = makeConfig({
    method: 'average',
    remedialPolicy: 'cap_kktp',
    kktp: {
      enabled: true,
      mode: 'numeric',
      defaultThreshold: 75,
      perTp: { tp1: { tpKey: 'tp1', threshold: 75 } },
    },
  });
  const grade = makeGrade({
    formative: makeFormative({ tp1: 60, tp2: 85 }),
    assessmentRecords: [
      {
        id: 'rem_tp1',
        sourceKey: 'rem_tp1',
        label: 'Remedial TP 1',
        category: 'formatif',
        tpKey: 'tp1',
        score: 95,
        assessmentDate: '2026-01-25',
        status: 'final',
        isRemedial: true,
        remedialTargetKey: 'tp1',
      },
    ],
  });

  const result = computeSubjectGradeWithMethod({
    studentName: 'Tono',
    subject: BASE_SUBJECT,
    grade,
    methodConfig: cfg,
    schoolConfig: DEFAULT_GRADING_CONFIG,
  });
  // tp1 capped at KKTP 75, tp2 = 85 -> average = 80
  assert.equal(result.nilaiRapor, 80);
  const tp1Item = result.gradingMethodMeta?.includedItems.find((i) => i.sourceKey === 'tp1');
  assert.equal(tp1Item?.remedialApplied?.resolvedScore, 75);
});

// ============================================================
// 3. SUPPORTING SETTINGS: KKTP, CONVERSION, PREDICATES, DESCRIPTION, PROGRESS
// ============================================================

test('Range coverage validator detects overlapping and gap ranges for conversion & predicates', () => {
  // Valid default predicates (0..100 continuous, no overlap)
  const defaultCov = validateRangeCoverage(DEFAULT_PREDICATE_BANDS, 0, 100);
  assert.equal(defaultCov.valid, true);
  assert.deepEqual(defaultCov.errors, []);

  // Overlapping ranges
  const overlapCov = validateRangeCoverage(
    [
      { min: 0, max: 70 },
      { min: 65, max: 100 },
    ],
    0,
    100,
  );
  assert.equal(overlapCov.valid, false);
  assert.ok(overlapCov.errors.some((e) => /tumpang tindih/i.test(e)));

  // Gap in ranges
  const gapCov = validateRangeCoverage(
    [
      { min: 0, max: 60 },
      { min: 70, max: 100 },
    ],
    0,
    100,
  );
  assert.equal(gapCov.valid, false);
  assert.ok(gapCov.errors.some((e) => /celah/i.test(e)));
});

test('Score conversion (scale_4, decimalPrecision) and custom predicates apply without altering raw validity', () => {
  const cfg = makeConfig({
    method: 'average',
    conversion: {
      enabled: true,
      scaleType: 'scale_4',
      minScore: 0,
      maxScore: 100,
      decimalPrecision: 1,
      ranges: DEFAULT_CONVERSION_PRESETS.scale_4,
    },
    predicates: {
      enabled: true,
      bands: [
        { code: 'A', label: 'Sangat Baik', min: 88, max: 100 },
        { code: 'B', label: 'Baik', min: 75, max: 87 },
        { code: 'C', label: 'Cukup', min: 60, max: 74 },
        { code: 'D', label: 'Perlu Bimbingan', min: 0, max: 59 },
      ],
    },
  });

  const grade = makeGrade({ formative: makeFormative({ tp1: 90, tp2: 92, tp3: 89 }) }); // avg 90.333 -> 90.3
  const result = computeSubjectGradeWithMethod({
    studentName: 'Lina',
    subject: BASE_SUBJECT,
    grade,
    methodConfig: cfg,
    schoolConfig: DEFAULT_GRADING_CONFIG,
  });

  assert.equal(result.nilaiRapor, 90.3);
  assert.equal(result.predikat.kode, 'A');
  assert.equal(result.predikat.label, 'Sangat Baik');
  assert.equal(result.gradingMethodMeta?.convertedValue, '4.00');
});

test('Changing KKTP threshold updates TP mastery status & evidence-based description; manual override is preserved', () => {
  const grade = makeGrade({
    formative: makeFormative({ tp1: 78, tp2: 68 }),
  });

  // With KKTP = 75: tp1 (78) achieved, tp2 (68) needs improvement, tp3 not_assessed (must NOT be claimed!)
  const cfg75 = makeConfig({
    method: 'tp_mastery',
    kktp: {
      enabled: true,
      mode: 'hybrid',
      defaultThreshold: 75,
      perTp: {
        tp1: { tpKey: 'tp1', threshold: 75 },
        tp2: { tpKey: 'tp2', threshold: 75 },
        tp3: { tpKey: 'tp3', threshold: 75 },
      },
    },
  });
  const res75 = computeSubjectGradeWithMethod({
    studentName: 'Fajar',
    subject: BASE_SUBJECT,
    grade,
    methodConfig: cfg75,
    schoolConfig: DEFAULT_GRADING_CONFIG,
  });
  assert.equal(res75.gradingMethodMeta?.tpBreakdowns[0].status, 'achieved');
  assert.equal(res75.gradingMethodMeta?.tpBreakdowns[1].status, 'needs_improvement');
  assert.equal(res75.gradingMethodMeta?.tpBreakdowns[2].status, 'not_assessed');
  assert.match(res75.deskripsi, /Bilangan Cacah/i);
  assert.match(res75.deskripsi, /Pecahan Senilai/i);
  assert.doesNotMatch(res75.deskripsi, /Bangun Datar/i); // no claim without evidence!

  // Raise KKTP of tp1 to 85 -> tp1 now needs_improvement
  const cfg85 = makeConfig({
    ...cfg75,
    kktp: {
      ...cfg75.kktp,
      perTp: {
        ...cfg75.kktp.perTp,
        tp1: { tpKey: 'tp1', threshold: 85 },
      },
    },
  });
  const res85 = computeSubjectGradeWithMethod({
    studentName: 'Fajar',
    subject: BASE_SUBJECT,
    grade,
    methodConfig: cfg85,
    schoolConfig: DEFAULT_GRADING_CONFIG,
  });
  assert.equal(res85.gradingMethodMeta?.tpBreakdowns[0].status, 'needs_improvement');

  // Manual teacher override respected
  const gradeManual = makeGrade({
    formative: makeFormative({ tp1: 78, tp2: 68 }),
    customDescription: 'Ananda menunjukkan kemajuan sangat baik dalam kerja kelompok.',
  });
  const resManual = computeSubjectGradeWithMethod({
    studentName: 'Fajar',
    subject: BASE_SUBJECT,
    grade: gradeManual,
    methodConfig: cfg75,
    schoolConfig: DEFAULT_GRADING_CONFIG,
  });
  assert.equal(resManual.deskripsi, 'Ananda menunjukkan kemajuan sangat baik dalam kerja kelompok.');
});

test('Progress analysis is informational only and never alters nilaiRapor', () => {
  const grade = makeGrade({
    formative: makeFormative({ tp1: 70, tp2: 80, tp3: 90 }),
  });
  const baseCfg = makeConfig({
    method: 'average',
    assessmentMeta: {
      tp1: { sourceKey: 'tp1', category: 'formatif', assessmentDate: '2026-01-10', status: 'final' },
      tp2: { sourceKey: 'tp2', category: 'formatif', assessmentDate: '2026-01-20', status: 'final' },
      tp3: { sourceKey: 'tp3', category: 'formatif', assessmentDate: '2026-01-30', status: 'final' },
    },
  });

  const withProgress = computeSubjectGradeWithMethod({
    studentName: 'Budi',
    subject: BASE_SUBJECT,
    grade,
    methodConfig: { ...baseCfg, progressAnalysis: { ...baseCfg.progressAnalysis, enabled: true } },
    schoolConfig: DEFAULT_GRADING_CONFIG,
  });
  const withoutProgress = computeSubjectGradeWithMethod({
    studentName: 'Budi',
    subject: BASE_SUBJECT,
    grade,
    methodConfig: { ...baseCfg, progressAnalysis: { ...baseCfg.progressAnalysis, enabled: false } },
    schoolConfig: DEFAULT_GRADING_CONFIG,
  });

  assert.equal(withProgress.nilaiRapor, withoutProgress.nilaiRapor);
  assert.equal(withProgress.gradingMethodMeta?.progressAnalysis?.trendDirection, 'improving');
  assert.equal(withProgress.gradingMethodMeta?.progressAnalysis?.trendDelta, 20);
});

// ============================================================
// 4. INTEGRATION TESTS — PER-SUBJECT / PER-CLASS -> RAPOR, LEDGER, ANALYTICS, EXCEL & RBAC
// ============================================================

test('End-to-end integration: different subjects/classes use independent grading methods across Gradebook, Ledger, Analytics, and Excel Recap without mutating historical scores', () => {
  const students: Student[] = [
    { id: 's1', nis: '1001', name: 'Alya Putri', gender: 'P', rombel: '4A' },
    { id: 's2', nis: '1002', name: 'Bima Pratama', gender: 'L', rombel: '4B' },
  ];

  const asgMtk4A: TeachingAssignment = {
    id: 'asg_mtk_4a',
    academicYear: '2025/2026',
    semester: '1',
    rombel: '4A',
    subjectId: 'mtk',
    teacherUid: 'guru_mtk',
    teacherName: 'Pak Andi',
    curriculum: 'Kurikulum Merdeka',
    status: 'active',
    startDate: '2025-07-10',
    assignedByUid: 'admin_1',
    assignedByName: 'Admin Sekolah',
    createdAt: '2025-07-10T00:00:00.000Z',
    updatedAt: '2025-07-10T00:00:00.000Z',
  };

  const asgMtk4B: TeachingAssignment = {
    ...asgMtk4A,
    id: 'asg_mtk_4b',
    rombel: '4B',
    teacherUid: 'guru_mtk_b',
    teacherName: 'Bu Dewi',
  };

  const asgIpas4A: TeachingAssignment = {
    ...asgMtk4A,
    id: 'asg_ipas_4a',
    subjectId: 'ipas',
    teacherUid: 'guru_ipas',
    teacherName: 'Bu Rini',
  };

  const planMtk4A: AssignmentLearningPlan = {
    ...createInitialLearningPlanForAssignment(asgMtk4A, BASE_SUBJECT),
    gradingMethodConfig: makeConfig({
      id: 'gmc_2025_2026_s1_4A_mtk',
      rombel: '4A',
      subjectId: 'mtk',
      teacherUid: 'guru_mtk',
      method: 'highest_score',
      version: 2,
    }),
  };

  const planMtk4B: AssignmentLearningPlan = {
    ...createInitialLearningPlanForAssignment(asgMtk4B, BASE_SUBJECT),
    gradingMethodConfig: makeConfig({
      id: 'gmc_2025_2026_s1_4B_mtk',
      rombel: '4B',
      subjectId: 'mtk',
      teacherUid: 'guru_mtk_b',
      method: 'average',
      version: 1,
    }),
  };

  const planIpas4A: AssignmentLearningPlan = {
    ...createInitialLearningPlanForAssignment(asgIpas4A, BASE_SUBJECT_IPA),
    gradingMethodConfig: makeConfig({
      id: 'gmc_2025_2026_s1_4A_ipas',
      rombel: '4A',
      subjectId: 'ipas',
      teacherUid: 'guru_ipas',
      method: 'latest_score',
      assessmentMeta: {
        tp1: { sourceKey: 'tp1', category: 'formatif', assessmentDate: '2026-01-10', status: 'final' },
        tp2: { sourceKey: 'tp2', category: 'formatif', assessmentDate: '2026-02-01', status: 'final' },
      },
      version: 3,
    }),
  };

  const teachingAssignments = {
    [asgMtk4A.id]: asgMtk4A,
    [asgMtk4B.id]: asgMtk4B,
    [asgIpas4A.id]: asgIpas4A,
  };
  const learningPlans = {
    [planMtk4A.assignmentId]: planMtk4A,
    [planMtk4B.assignmentId]: planMtk4B,
    [planIpas4A.assignmentId]: planIpas4A,
  };

  // Identical raw scores for MTK in 4A & 4B: TP1=70, TP2=80, TP3=96
  // 4A uses highest_score -> 96
  // 4B uses average -> 82
  // IPAS 4A uses latest_score: TP1=95 (Jan 10), TP2=78 (Feb 1) -> 78
  const grades: Record<string, StudentSubjectGrade> = {
    '1_4A_mtk_s1': makeGrade({
      id: '1_4A_mtk_s1',
      studentId: 's1',
      rombel: '4A',
      subjectId: 'mtk',
      formative: makeFormative({ tp1: 70, tp2: 80, tp3: 96 }),
    }),
    '1_4B_mtk_s2': makeGrade({
      id: '1_4B_mtk_s2',
      studentId: 's2',
      rombel: '4B',
      subjectId: 'mtk',
      formative: makeFormative({ tp1: 70, tp2: 80, tp3: 96 }),
    }),
    '1_4A_ipas_s1': makeGrade({
      id: '1_4A_ipas_s1',
      studentId: 's1',
      rombel: '4A',
      subjectId: 'ipas',
      formative: makeFormative({ tp1: 95, tp2: 78 }),
    }),
  };

  const rawSnapshotBefore = JSON.stringify(grades);

  // 1) Resolve subjects per rombel & verify computeGradeSummary
  const subjects4A = resolveSubjectsForRombelWithPlans({
    subjects: [BASE_SUBJECT, BASE_SUBJECT_IPA],
    rombel: '4A',
    academicYear: '2025/2026',
    semester: '1',
    assignments: teachingAssignments,
    learningPlans,
  });
  const subjects4B = resolveSubjectsForRombelWithPlans({
    subjects: [BASE_SUBJECT, BASE_SUBJECT_IPA],
    rombel: '4B',
    academicYear: '2025/2026',
    semester: '1',
    assignments: teachingAssignments,
    learningPlans,
  });

  const sumMtk4A = computeGradeSummary(
    students[0].name,
    subjects4A.find((s) => s.id === 'mtk')!,
    grades['1_4A_mtk_s1'],
    DEFAULT_GRADING_CONFIG,
  );
  const sumMtk4B = computeGradeSummary(
    students[1].name,
    subjects4B.find((s) => s.id === 'mtk')!,
    grades['1_4B_mtk_s2'],
    DEFAULT_GRADING_CONFIG,
  );
  const sumIpas4A = computeGradeSummary(
    students[0].name,
    subjects4A.find((s) => s.id === 'ipas')!,
    grades['1_4A_ipas_s1'],
    DEFAULT_GRADING_CONFIG,
  );

  assert.equal(sumMtk4A.nilaiRapor, 96);
  assert.equal(sumMtk4A.gradingMethodMeta?.version, 2);
  assert.equal(sumMtk4B.nilaiRapor, 82);
  assert.equal(sumMtk4B.gradingMethodMeta?.version, 1);
  assert.equal(sumIpas4A.nilaiRapor, 78);
  assert.equal(sumIpas4A.gradingMethodMeta?.version, 3);

  // 2) Admin Ledger with per-rombel resolver
  const ledger = buildAdminLedgerRows(
    students,
    [BASE_SUBJECT, BASE_SUBJECT_IPA],
    grades,
    DEFAULT_GRADING_CONFIG,
    'ALL',
    '1',
    '',
    (sub, rombel) => {
      const resolved = rombel === '4A' ? subjects4A : subjects4B;
      return resolved.find((s) => s.id === sub.id) || sub;
    },
  );
  const rowAlya = ledger.find((r) => r.student.id === 's1')!;
  const rowBima = ledger.find((r) => r.student.id === 's2')!;
  assert.equal(rowAlya.cells.find((c) => c.subject.id === 'mtk')?.summary.nilaiRapor, 96);
  assert.equal(rowAlya.cells.find((c) => c.subject.id === 'ipas')?.summary.nilaiRapor, 78);
  assert.equal(rowBima.cells.find((c) => c.subject.id === 'mtk')?.summary.nilaiRapor, 82);

  // 3) Analytics report with teachingAssignments + learningPlans
  const analytics = buildAnalyticsReport({
    students,
    subjects: [BASE_SUBJECT, BASE_SUBJECT_IPA],
    grades,
    config: DEFAULT_GRADING_CONFIG,
    academicYear: '2025/2026',
    semester: '1',
    isAdmin: true,
    isSignedIn: true,
    teachingAssignments,
    learningPlans,
  });
  const alyaRowAnalytics = analytics.studentRows.find((r) => r.student.id === 's1')!;
  const bimaRowAnalytics = analytics.studentRows.find((r) => r.student.id === 's2')!;
  // Alya: (96 + 78) / 2 = 87, Bima: 82
  assert.equal(alyaRowAnalytics.averageScore, 87);
  assert.equal(bimaRowAnalytics.averageScore, 82);

  // 4) Excel Recap Workbook export uses per-rombel resolved methods
  const { workbook } = buildAllStudentsRecapWorkbook({
    students,
    subjects: [BASE_SUBJECT, BASE_SUBJECT_IPA],
    grades,
    notes: {},
    config: DEFAULT_GRADING_CONFIG,
    school: DEFAULT_SCHOOL_PROFILE,
    semester: '1',
    teachingAssignments,
    learningPlans,
  });
  const sheet4A = workbook.Sheets['Kelas 4A'];
  const sheet4B = workbook.Sheets['Kelas 4B'];
  assert.ok(sheet4A && sheet4B);
  const rows4A = XLSX.utils.sheet_to_json<Array<string | number>>(sheet4A, { header: 1 });
  const rows4B = XLSX.utils.sheet_to_json<Array<string | number>>(sheet4B, { header: 1 });
  const alyaRowXlsx = rows4A.find((r) => r.includes('Alya Putri'))!;
  const bimaRowXlsx = rows4B.find((r) => r.includes('Bima Pratama'))!;
  assert.ok(alyaRowXlsx.includes(96), 'Kelas 4A sheet should have MTK highest_score = 96');
  assert.ok(alyaRowXlsx.includes(78), 'Kelas 4A sheet should have IPAS latest_score = 78');
  assert.ok(bimaRowXlsx.includes(82), 'Kelas 4B sheet should have MTK average = 82');

  // 5) Historical raw scores MUST remain completely untouched
  assert.equal(JSON.stringify(grades), rawSnapshotBefore);

  // 6) RBAC: Admin can access all, Teacher can access own assignment only, Wali Kelas / other teacher cannot edit
  assert.equal(canAccessTeachingAssignment(asgMtk4A, 'admin_1', true), true);
  assert.equal(canAccessTeachingAssignment(asgMtk4A, 'guru_mtk', false), true);
  assert.equal(canAccessTeachingAssignment(asgMtk4A, 'guru_mtk_b', false), false);
  assert.equal(canAccessTeachingAssignment(asgMtk4A, 'wali_kelas_4a', false), false);
});

test('Admin-only school-wide grading method applies uniformly across ALL subjects, rombels, Ledger, Analytics, and Excel Recap (overrides any per-subject config)', () => {
  const students: Student[] = [
    { id: 's1', nis: '1001', name: 'Alya Putri', gender: 'P', rombel: '4A' },
    { id: 's2', nis: '1002', name: 'Bima Pratama', gender: 'L', rombel: '4B' },
  ];

  // Admin selects school-wide method = highest_score
  const schoolMethodConfig = {
    ...createDefaultSchoolGradingMethodConfig({
      academicYear: '2025/2026',
      semester: '1',
      schoolConfig: DEFAULT_GRADING_CONFIG,
      actorUid: 'admin_1',
      actorName: 'Admin Sekolah',
    }),
    method: 'highest_score' as const,
    includeComponents: {
      kehadiran: false,
      keaktifan: false,
      sikap: false,
      formatif: true,
      sumatif: true,
      sas: true,
    },
    version: 2,
  };

  const adminSchoolConfig = {
    ...DEFAULT_GRADING_CONFIG,
    gradingMethodConfig: schoolMethodConfig,
  };

  // Even if a subject carries a stale per-subject config (average), Admin's school-wide method MUST win!
  const subjectMtkWithStaleConfig: SubjectInfo = {
    ...BASE_SUBJECT,
    gradingMethodConfig: makeConfig({ method: 'average', version: 1 }),
  };

  const grades: Record<string, StudentSubjectGrade> = {
    '1_4A_mtk_s1': makeGrade({
      id: '1_4A_mtk_s1',
      studentId: 's1',
      rombel: '4A',
      subjectId: 'mtk',
      formative: makeFormative({ tp1: 70, tp2: 80, tp3: 96 }), // highest = 96, avg = 82
    }),
    '1_4A_ipas_s1': makeGrade({
      id: '1_4A_ipas_s1',
      studentId: 's1',
      rombel: '4A',
      subjectId: 'ipas',
      formative: makeFormative({ tp1: 68, tp2: 92 }), // highest = 92, avg = 80
    }),
    '1_4B_mtk_s2': makeGrade({
      id: '1_4B_mtk_s2',
      studentId: 's2',
      rombel: '4B',
      subjectId: 'mtk',
      formative: makeFormative({ tp1: 60, tp2: 75, tp3: 90 }), // highest = 90, avg = 75
    }),
  };

  // 1) computeGradeSummary follows Admin's school-wide highest_score for ALL subjects & rombels
  const sumMtk4A = computeGradeSummary(
    students[0].name,
    subjectMtkWithStaleConfig,
    grades['1_4A_mtk_s1'],
    adminSchoolConfig,
  );
  const sumIpas4A = computeGradeSummary(
    students[0].name,
    BASE_SUBJECT_IPA,
    grades['1_4A_ipas_s1'],
    adminSchoolConfig,
  );
  const sumMtk4B = computeGradeSummary(
    students[1].name,
    subjectMtkWithStaleConfig,
    grades['1_4B_mtk_s2'],
    adminSchoolConfig,
  );

  assert.equal(sumMtk4A.nilaiRapor, 96);
  assert.equal(sumIpas4A.nilaiRapor, 92);
  assert.equal(sumMtk4B.nilaiRapor, 90);
  // Each subject preserves its own authentic TP labels in descriptions!
  assert.match(sumMtk4A.deskripsi, /Bangun Datar|Pecahan Senilai|Bilangan Cacah/i);
  assert.match(sumIpas4A.deskripsi, /Energi|Tumbuhan/i);

  // 2) Admin Ledger follows Admin's school-wide method uniformly
  const ledger = buildAdminLedgerRows(
    students,
    [subjectMtkWithStaleConfig, BASE_SUBJECT_IPA],
    grades,
    adminSchoolConfig,
    'ALL',
    '1',
  );
  assert.equal(
    ledger.find((r) => r.student.id === 's1')?.cells.find((c) => c.subject.id === 'mtk')?.summary.nilaiRapor,
    96,
  );
  assert.equal(
    ledger.find((r) => r.student.id === 's1')?.cells.find((c) => c.subject.id === 'ipas')?.summary.nilaiRapor,
    92,
  );
  assert.equal(
    ledger.find((r) => r.student.id === 's2')?.cells.find((c) => c.subject.id === 'mtk')?.summary.nilaiRapor,
    90,
  );

  // 3) Analytics follows Admin's school-wide method uniformly
  const analytics = buildAnalyticsReport({
    students,
    subjects: [subjectMtkWithStaleConfig, BASE_SUBJECT_IPA],
    grades,
    config: adminSchoolConfig,
    academicYear: '2025/2026',
    semester: '1',
    isAdmin: true,
    isSignedIn: true,
  });
  // Alya: (96 + 92) / 2 = 94, Bima: 90
  assert.equal(analytics.studentRows.find((r) => r.student.id === 's1')?.averageScore, 94);
  assert.equal(analytics.studentRows.find((r) => r.student.id === 's2')?.averageScore, 90);

  // 4) Excel Recap follows Admin's school-wide method uniformly
  const { workbook } = buildAllStudentsRecapWorkbook({
    students,
    subjects: [subjectMtkWithStaleConfig, BASE_SUBJECT_IPA],
    grades,
    notes: {},
    config: adminSchoolConfig,
    school: DEFAULT_SCHOOL_PROFILE,
    semester: '1',
  });
  const rows4A = XLSX.utils.sheet_to_json<Array<string | number>>(workbook.Sheets['Kelas 4A'], {
    header: 1,
  });
  const rows4B = XLSX.utils.sheet_to_json<Array<string | number>>(workbook.Sheets['Kelas 4B'], {
    header: 1,
  });
  const alyaXlsx = rows4A.find((r) => r.includes('Alya Putri'))!;
  const bimaXlsx = rows4B.find((r) => r.includes('Bima Pratama'))!;
  assert.ok(alyaXlsx.includes(96));
  assert.ok(alyaXlsx.includes(92));
  assert.ok(bimaXlsx.includes(90));
});
