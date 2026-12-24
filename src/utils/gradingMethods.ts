import type {
  AssessmentCategory,
  AssessmentItemStatus,
  AssessmentMetaConfig,
  AssignmentLearningPlan,
  ComputedGradeSummary,
  ComputedGradingMethodMeta,
  DescriptionConfig,
  EvaluatedAssessmentItem,
  FormativeScores,
  GradingCalculationMethod,
  GradingConfig,
  KktpConfig,
  ParticipationAttitudeScores,
  PredicateBand,
  PredicateConfig,
  PredikatInfo,
  ProgressAnalysisConfig,
  RemedialPolicy,
  RombelId,
  ScoreConversionConfig,
  ScoreConversionRange,
  Semester,
  StudentAssessmentRecord,
  StudentProgressAnalysisResult,
  StudentSubjectGrade,
  SubjectGradingMethodConfig,
  SubjectInfo,
  TpAchievementBreakdown,
  TpAggregationMethod,
} from '../types/rapor';
import {
  calculateAttendance,
  calculateAverage,
  clampScore,
  DEFAULT_GRADING_CONFIG,
  getKktpScoresForTp,
  getSlmKeys,
  getTpKeys,
  normalizeTpKktpCounts,
  resolveSubjectKkm,
  sanitizeDocIdSegment,
} from './grading';

// ============================================================
// METHOD METADATA & PRESETS
// ============================================================

export interface GradingMethodCatalogItem {
  id: GradingCalculationMethod;
  name: string;
  shortName: string;
  description: string;
  howItWorks: string;
  formulaLabel: string;
  exampleLines: string[];
  exampleResult: string;
}

export const GRADING_METHOD_CATALOG: GradingMethodCatalogItem[] = [
  {
    id: 'average',
    name: 'Rata-rata (Average)',
    shortName: 'Rata-rata',
    description: 'Menghitung rata-rata seluruh nilai asesmen final yang memenuhi kriteria.',
    howItWorks:
      'Semua asesmen aktif yang sudah dinilai dijumlahkan lalu dibagi jumlah asesmen yang terisi. Nilai kosong, draft, atau dibatalkan tidak ikut membagi.',
    formulaLabel: 'Nilai Akhir = Jumlah Seluruh Nilai / Jumlah Asesmen',
    exampleLines: ['Asesmen 1: 80', 'Asesmen 2: 90', 'Asesmen 3: 85'],
    exampleResult: 'Hasil: 85',
  },
  {
    id: 'weighted_average',
    name: 'Rata-rata Berbobot (Weighted Average)',
    shortName: 'Rata-rata Berbobot',
    description: 'Setiap kategori atau asesmen memiliki persentase bobot yang diatur guru.',
    howItWorks:
      'Mengalikan setiap nilai dengan bobotnya lalu membagi dengan total bobot komponen yang terisi. Bobot 0 tidak masuk penyebut.',
    formulaLabel: 'Nilai Akhir = Σ (Nilai × Bobot) / Σ Bobot',
    exampleLines: ['Formatif: 80 × 30%', 'Sumatif: 90 × 30%', 'SAS: 85 × 40%'],
    exampleResult: 'Hasil: 85',
  },
  {
    id: 'highest_score',
    name: 'Nilai Tertinggi (Highest Score)',
    shortName: 'Nilai Tertinggi',
    description: 'Mengambil capaian nilai tertinggi dari seluruh asesmen final yang dipilih.',
    howItWorks:
      'Cocok untuk asesmen berbasis penguasaan bertahap (mastery) agar capaian terbaik siswa menjadi representasi kompetensi akhirnya.',
    formulaLabel: 'Nilai Akhir = Maksimum(Seluruh Nilai Asesmen Final)',
    exampleLines: ['Asesmen 1: 70', 'Asesmen 2: 85', 'Asesmen 3: 95'],
    exampleResult: 'Hasil: 95',
  },
  {
    id: 'latest_score',
    name: 'Nilai Terakhir (Latest Score)',
    shortName: 'Nilai Terakhir',
    description: 'Mengambil nilai asesmen terbaru berdasarkan tanggal pelaksanaan asesmen.',
    howItWorks:
      'Mengurutkan asesmen berdasarkan tanggal pelaksanaan (bukan tanggal edit) dan mengambil asesmen final paling mutakhir. Draft & dibatalkan dilewati.',
    formulaLabel: 'Nilai Akhir = Nilai Asesmen Final Tanggal Terbaru',
    exampleLines: ['10 Januari: 70', '20 Januari: 80', '30 Januari: 90'],
    exampleResult: 'Hasil: 90',
  },
  {
    id: 'tp_mastery',
    name: 'Berdasarkan Ketercapaian TP',
    shortName: 'Ketercapaian TP',
    description: 'Mengolah capaian tiap Tujuan Pembelajaran (TP) terpisah lalu merekap nilainya.',
    howItWorks:
      'Setiap asesmen dihubungkan ke TP, status ketercapaian dihitung terhadap KKTP masing-masing TP, lalu TP yang sudah dinilai digabung sesuai aturan agregasi. TP tanpa nilai ditandai "Belum Dinilai", bukan 0.',
    formulaLabel: 'Nilai Akhir = Agregasi(Nilai TP yang Dinilai)',
    exampleLines: ['TP 1: 84 (Tercapai)', 'TP 2: 90 (Tercapai)', 'TP 3: Belum Dinilai'],
    exampleResult: 'Hasil: 87 (dari 2 TP dinilai)',
  },
];

export const GRADING_METHOD_LABELS: Record<GradingCalculationMethod, string> = {
  average: 'Rata-rata',
  weighted_average: 'Rata-rata Berbobot',
  highest_score: 'Nilai Tertinggi',
  latest_score: 'Nilai Terakhir',
  tp_mastery: 'Ketercapaian TP',
};

export const REMEDIAL_POLICY_LABELS: Record<RemedialPolicy, { label: string; desc: string }> = {
  highest: {
    label: 'Ambil Nilai Tertinggi',
    desc: 'Menggunakan nilai tertinggi antara nilai awal dan nilai remedial.',
  },
  latest: {
    label: 'Gunakan Nilai Remedial Terbaru',
    desc: 'Nilai hasil remedial menggantikan nilai awal secara langsung.',
  },
  average: {
    label: 'Rata-rata Awal & Remedial',
    desc: 'Mengambil rata-rata antara nilai awal dan nilai remedial.',
  },
  cap_kktp: {
    label: 'Maksimal Sebesar KKTP',
    desc: 'Jika lulus remedial, nilai dibatasi paling tinggi sebesar batas KKTP/KKM (tidak menurunkan nilai awal).',
  },
};

export const DEFAULT_PREDICATE_BANDS: PredicateBand[] = [
  { code: 'A', label: 'Sangat Baik', min: 90, max: 100 },
  { code: 'B', label: 'Baik', min: 80, max: 89 },
  { code: 'C', label: 'Cukup', min: 70, max: 79 },
  { code: 'D', label: 'Perlu Bimbingan', min: 0, max: 69 },
];

export const DEFAULT_CONVERSION_PRESETS: Record<
  Exclude<ScoreConversionConfig['scaleType'], 'custom'>,
  ScoreConversionRange[]
> = {
  scale_100: [
    { min: 90, max: 100, outputValue: '90–100', label: 'Sangat Baik' },
    { min: 80, max: 89, outputValue: '80–89', label: 'Baik' },
    { min: 70, max: 79, outputValue: '70–79', label: 'Cukup' },
    { min: 0, max: 69, outputValue: '0–69', label: 'Perlu Bimbingan' },
  ],
  scale_4: [
    { min: 90, max: 100, outputValue: '4.00', label: 'Sangat Baik (A)' },
    { min: 80, max: 89, outputValue: '3.33', label: 'Baik (B)' },
    { min: 70, max: 79, outputValue: '2.67', label: 'Cukup (C)' },
    { min: 0, max: 69, outputValue: '1.67', label: 'Perlu Bimbingan (D)' },
  ],
  category: [
    { min: 90, max: 100, outputValue: 'Mahir', label: 'Sangat Berkembang' },
    { min: 80, max: 89, outputValue: 'Cakap', label: 'Berkembang Sesuai Harapan' },
    { min: 70, max: 79, outputValue: 'Layak', label: 'Mulai Berkembang' },
    { min: 0, max: 69, outputValue: 'Perlu Bimbingan', label: 'Belum Berkembang' },
  ],
};

// ============================================================
// CONFIG BUILDER & VALIDATION
// ============================================================

export function buildGradingMethodConfigId(params: {
  academicYear: string;
  semester: Semester;
  rombel: RombelId;
  subjectId: string;
}): string {
  const yr = sanitizeDocIdSegment(params.academicYear.replace(/\//g, '-')).slice(0, 14);
  const sem = params.semester === '2' ? '2' : '1';
  const rmb = sanitizeDocIdSegment(params.rombel).slice(0, 16);
  const sub = sanitizeDocIdSegment(params.subjectId).slice(0, 28);
  return `gmc_${yr}_s${sem}_${rmb}_${sub}`.slice(0, 100);
}

export function createDefaultSchoolGradingMethodConfig(params: {
  academicYear: string;
  semester: Semester;
  schoolConfig?: GradingConfig;
  actorUid?: string;
  actorName?: string;
}): SubjectGradingMethodConfig {
  const {
    academicYear,
    semester,
    schoolConfig = DEFAULT_GRADING_CONFIG,
    actorUid = 'admin',
    actorName = 'Admin Sekolah',
  } = params;
  const dummySubject: SubjectInfo = {
    id: 'ALL',
    code: 'ALL',
    name: 'Seluruh Mata Pelajaran',
    shortName: 'Semua Mapel',
    kkm: schoolConfig.kkm ?? 70,
    rombels: [],
    tpCount: 4,
    slmCount: 2,
    tpLabels: [
      'Tujuan Pembelajaran 1',
      'Tujuan Pembelajaran 2',
      'Tujuan Pembelajaran 3',
      'Tujuan Pembelajaran 4',
    ],
  };
  const base = createDefaultSubjectGradingMethodConfig({
    academicYear,
    semester,
    rombel: 'ALL',
    subject: dummySubject,
    teacherUid: 'school_admin',
    schoolConfig,
    actorUid,
    actorName,
  });
  return {
    ...base,
    id: 'school_global_grading_method',
    rombel: 'ALL',
    subjectId: 'ALL',
    teacherUid: 'school_admin',
  };
}

export function createDefaultSubjectGradingMethodConfig(params: {
  academicYear: string;
  semester: Semester;
  rombel: RombelId;
  subject: SubjectInfo;
  teacherUid: string;
  schoolConfig?: GradingConfig;
  learningPlan?: AssignmentLearningPlan | null;
  actorUid?: string;
  actorName?: string;
}): SubjectGradingMethodConfig {
  const {
    academicYear,
    semester,
    rombel,
    subject,
    teacherUid,
    schoolConfig = DEFAULT_GRADING_CONFIG,
    learningPlan,
    actorUid = teacherUid,
    actorName = 'Sistem',
  } = params;

  const defaultKkm = learningPlan?.kkmOverride ?? resolveSubjectKkm(subject, schoolConfig.kkm);
  const tpKeys = getTpKeys(subject.tpCount);
  const slmKeys = getSlmKeys(subject.slmCount);

  const perTp: KktpConfig['perTp'] = {};
  const tpWeights: Record<string, number> = {};
  const assessmentMeta: Record<string, AssessmentMetaConfig> = {};

  tpKeys.forEach((tpKey, idx) => {
    const planTp = learningPlan?.learningTargets?.[idx];
    const tpLabel = planTp?.title?.trim() || subject.tpLabels?.[idx]?.trim() || `TP ${idx + 1}`;
    const tpThreshold =
      planTp?.kktpItems?.[0]?.passingThreshold ?? defaultKkm;
    const descriptive = planTp?.kktpItems
      ?.map((k) => k.title.trim())
      .filter(Boolean)
      .join('; ');

    perTp[tpKey] = {
      tpKey,
      tpLabel,
      threshold: Math.max(0, Math.min(100, Math.round(tpThreshold))),
      descriptiveCriteria: descriptive || `Mampu menguasai ${tpLabel.toLowerCase()}`,
    };
    tpWeights[tpKey] = Math.round(100 / Math.max(1, tpKeys.length));
    assessmentMeta[tpKey] = {
      sourceKey: tpKey,
      label: `Formatif ${tpKey.toUpperCase()} — ${tpLabel}`,
      category: 'formatif',
      tpKey,
      status: 'final',
    };
  });

  slmKeys.forEach((slmKey, idx) => {
    assessmentMeta[slmKey] = {
      sourceKey: slmKey,
      label: `Sumatif Lingkup Materi ${idx + 1}`,
      category: 'sumatif',
      tpKey: tpKeys[idx % tpKeys.length],
      status: 'final',
    };
  });

  assessmentMeta.sas = {
    sourceKey: 'sas',
    label: 'Sumatif Akhir Semester (SAS)',
    category: 'sas',
    status: 'final',
  };
  assessmentMeta.keaktifan = {
    sourceKey: 'keaktifan',
    label: 'Keaktifan & Partisipasi',
    category: 'keaktifan',
    status: 'final',
  };
  assessmentMeta.sikap = {
    sourceKey: 'sikap',
    label: 'Sikap & Perilaku',
    category: 'sikap',
    status: 'final',
  };
  assessmentMeta.kehadiran = {
    sourceKey: 'kehadiran',
    label: 'Kehadiran',
    category: 'kehadiran',
    status: 'final',
  };

  return {
    id: buildGradingMethodConfigId({
      academicYear,
      semester,
      rombel,
      subjectId: subject.id,
    }),
    academicYear,
    semester,
    rombel,
    subjectId: subject.id,
    teacherUid,
    method: 'weighted_average',
    includeComponents: {
      kehadiran: schoolConfig.bobotKehadiran > 0,
      keaktifan: schoolConfig.bobotKeaktifan > 0,
      sikap: schoolConfig.bobotSikap > 0,
      formatif: schoolConfig.bobotFormatif > 0,
      sumatif: schoolConfig.bobotSumatif > 0,
      sas: schoolConfig.bobotSas > 0,
    },
    weights: {
      kehadiran: schoolConfig.bobotKehadiran,
      keaktifan: schoolConfig.bobotKeaktifan,
      sikap: schoolConfig.bobotSikap,
      formatif: schoolConfig.bobotFormatif,
      sumatif: schoolConfig.bobotSumatif,
      sas: schoolConfig.bobotSas,
    },
    normalizeWeights: true,
    assessmentMeta,
    tpAggregationMethod: 'average',
    tpWeights,
    remedialPolicy: 'cap_kktp',
    kktp: {
      enabled: true,
      mode: 'hybrid',
      defaultThreshold: defaultKkm,
      perTp,
    },
    conversion: {
      enabled: false,
      scaleType: 'scale_100',
      minScore: 0,
      maxScore: 100,
      decimalPrecision: 0,
      ranges: DEFAULT_CONVERSION_PRESETS.scale_100.map((r) => ({ ...r })),
    },
    predicates: {
      enabled: true,
      bands: DEFAULT_PREDICATE_BANDS.map((b) => ({ ...b })),
    },
    description: {
      enabled: true,
      includeAchievedTps: true,
      includeImprovementTps: true,
      highlightTopCompetency: true,
      requireAssessmentEvidence: true,
      allowManualEdit: true,
    },
    progressAnalysis: {
      enabled: true,
      trackByPeriod: true,
      trackByTp: true,
      trackByCompetency: true,
      comparePreviousPeriod: true,
    },
    version: 1,
    updatedAt: new Date().toISOString(),
    updatedBy: actorUid,
    updatedByName: actorName,
    changeHistory: [],
  };
}

export interface RangeCoverageValidation {
  valid: boolean;
  errors: string[];
}

/**
 * Validates that a list of numeric `[min, max]` integer/continuous bands covers `[domainMin, domainMax]`
 * with NO overlaps and NO undefined gaps.
 */
export function validateRangeCoverage(
  ranges: ReadonlyArray<{ min: number; max: number; label?: string }>,
  domainMin = 0,
  domainMax = 100,
  entityLabel = 'Rentang',
): RangeCoverageValidation {
  const errors: string[] = [];
  if (ranges.length === 0) {
    return { valid: false, errors: [`${entityLabel} tidak boleh kosong.`] };
  }

  for (let i = 0; i < ranges.length; i++) {
    const r = ranges[i];
    if (!Number.isFinite(r.min) || !Number.isFinite(r.max)) {
      errors.push(`${entityLabel} #${i + 1} memiliki nilai batas tidak valid.`);
      continue;
    }
    if (r.min > r.max) {
      errors.push(
        `${entityLabel} "${r.label || `#${i + 1}`}" memiliki batas bawah (${r.min}) lebih besar dari batas atas (${r.max}).`,
      );
    }
    if (r.min < domainMin || r.max > domainMax) {
      errors.push(
        `${entityLabel} "${r.label || `#${i + 1}`}" (${r.min}–${r.max}) berada di luar skala ${domainMin}–${domainMax}.`,
      );
    }
  }
  if (errors.length > 0) return { valid: false, errors };

  const sorted = [...ranges].sort((a, b) => a.min - b.min || a.max - b.max);
  if (sorted[0].min > domainMin) {
    errors.push(
      `${entityLabel} belum mencakup rentang bawah ${domainMin}–${sorted[0].min - 1}.`,
    );
  }

  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const curr = sorted[i];
    if (curr.min <= prev.max) {
      errors.push(
        `${entityLabel} "${prev.label || prev.min + '-' + prev.max}" dan "${curr.label || curr.min + '-' + curr.max}" saling tumpang tindih pada nilai ${curr.min}.`,
      );
    } else if (curr.min > prev.max + 1) {
      errors.push(
        `Terdapat celah rentang yang belum terdefinisi antara ${prev.max + 1} sampai ${curr.min - 1}.`,
      );
    }
  }

  const last = sorted[sorted.length - 1];
  if (last.max < domainMax) {
    errors.push(
      `${entityLabel} belum mencakup rentang atas ${last.max + 1}–${domainMax}.`,
    );
  }

  return { valid: errors.length === 0, errors };
}

export interface GradingMethodValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  activeWeightTotal: number;
}

export function validateGradingMethodConfig(
  cfg: SubjectGradingMethodConfig,
): GradingMethodValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // 1. Weights validation
  const weightEntries: Array<[keyof SubjectGradingMethodConfig['weights'], number]> = [
    ['kehadiran', cfg.weights.kehadiran],
    ['keaktifan', cfg.weights.keaktifan],
    ['sikap', cfg.weights.sikap],
    ['formatif', cfg.weights.formatif],
    ['sumatif', cfg.weights.sumatif],
    ['sas', cfg.weights.sas],
  ];

  let activeWeightTotal = 0;
  for (const [key, val] of weightEntries) {
    if (!Number.isFinite(val) || val < 0) {
      errors.push(`Bobot komponen "${key}" tidak boleh negatif atau tidak valid.`);
      continue;
    }
    if (cfg.includeComponents[key]) {
      activeWeightTotal += val;
    }
  }

  if (cfg.method === 'weighted_average') {
    if (activeWeightTotal <= 0) {
      errors.push('Minimal satu komponen aktif harus memiliki bobot lebih dari 0%.');
    } else if (activeWeightTotal !== 100) {
      if (!cfg.normalizeWeights) {
        errors.push(
          `Total bobot komponen aktif harus tepat 100% (saat ini ${activeWeightTotal}%), atau aktifkan opsi Normalisasi Bobot.`,
        );
      } else {
        warnings.push(
          `Total bobot komponen aktif saat ini ${activeWeightTotal}%. Nilai akan dinormalisasi otomatis secara proporsional.`,
        );
      }
    }
  }

  // 2. TP Mastery weighted aggregation validation
  if (cfg.method === 'tp_mastery' && cfg.tpAggregationMethod === 'weighted_average') {
    const tpWeightValues = Object.values(cfg.tpWeights || {});
    const anyNeg = tpWeightValues.some((v) => !Number.isFinite(v) || v < 0);
    if (anyNeg) {
      errors.push('Bobot antar-TP tidak boleh bernilai negatif.');
    }
    const tpSum = tpWeightValues.reduce((acc, v) => acc + (Number.isFinite(v) ? v : 0), 0);
    if (tpWeightValues.length > 0 && tpSum <= 0) {
      errors.push('Total bobot antar-TP harus lebih dari 0.');
    }
  }

  // 3. KKTP thresholds validation
  if (cfg.kktp.enabled) {
    if (
      !Number.isFinite(cfg.kktp.defaultThreshold) ||
      cfg.kktp.defaultThreshold < 0 ||
      cfg.kktp.defaultThreshold > 100
    ) {
      errors.push('Ambang batas KKTP default harus berada pada rentang 0–100.');
    }
    for (const [tpKey, item] of Object.entries(cfg.kktp.perTp || {})) {
      if (!Number.isFinite(item.threshold) || item.threshold < 0 || item.threshold > 100) {
        errors.push(`Ambang batas KKTP untuk ${tpKey.toUpperCase()} harus berada pada rentang 0–100.`);
      }
    }
  }

  // 4. Score Conversion validation (no overlap, no gaps)
  if (cfg.conversion.enabled) {
    if (
      !Number.isFinite(cfg.conversion.minScore) ||
      !Number.isFinite(cfg.conversion.maxScore) ||
      cfg.conversion.minScore >= cfg.conversion.maxScore
    ) {
      errors.push('Skala konversi nilai (min–max) tidak valid.');
    } else {
      const cov = validateRangeCoverage(
        cfg.conversion.ranges,
        cfg.conversion.minScore,
        cfg.conversion.maxScore,
        'Rentang Konversi Nilai',
      );
      errors.push(...cov.errors);
    }
  }

  // 5. Predicates validation (no overlap, no gaps on 0..100)
  if (cfg.predicates.enabled) {
    const predCov = validateRangeCoverage(
      cfg.predicates.bands,
      0,
      100,
      'Rentang Predikat',
    );
    errors.push(...predCov.errors);
  }

  // 6. Active component check for non-TP methods
  const hasAnyComponent = Object.values(cfg.includeComponents).some(Boolean);
  if (cfg.method !== 'tp_mastery' && !hasAnyComponent) {
    errors.push('Aktifkan minimal satu komponen asesmen yang diikutsertakan dalam perhitungan.');
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    activeWeightTotal,
  };
}

// ============================================================
// SCORE HELPERS: ROUNDING, REMEDIAL, CONVERSION, PREDICATE
// ============================================================

export function roundWithPrecision(val: number, precision: 0 | 1 | 2): number {
  if (!Number.isFinite(val)) return 0;
  const factor = 10 ** precision;
  return Math.round(val * factor) / factor;
}

export function clampToScale(val: number, minScore = 0, maxScore = 100): number {
  if (!Number.isFinite(val)) return minScore;
  return Math.max(minScore, Math.min(maxScore, val));
}

export function resolveRemedialScore(params: {
  originalScore: number;
  remedialScore: number;
  policy: RemedialPolicy;
  kktpThreshold: number;
}): number {
  const { originalScore, remedialScore, policy, kktpThreshold } = params;
  const orig = clampToScale(originalScore, 0, 100);
  const rem = clampToScale(remedialScore, 0, 100);
  switch (policy) {
    case 'highest':
      return Math.max(orig, rem);
    case 'latest':
      return rem;
    case 'average':
      return (orig + rem) / 2;
    case 'cap_kktp': {
      const capped = Math.min(rem, clampToScale(kktpThreshold, 0, 100));
      return Math.max(orig, capped);
    }
  }
}

export function resolvePredicateWithConfig(
  score: number | null,
  predicateConfig?: PredicateConfig,
): PredikatInfo {
  if (score === null || !Number.isFinite(score)) {
    return { kode: '-', label: 'Belum Dinilai' };
  }
  const roundedForBand = Math.round(clampToScale(score, 0, 100));
  const bands =
    predicateConfig?.enabled && predicateConfig.bands.length > 0
      ? predicateConfig.bands
      : DEFAULT_PREDICATE_BANDS;

  for (const b of bands) {
    if (roundedForBand >= b.min && roundedForBand <= b.max) {
      return { kode: b.code, label: b.label };
    }
  }
  // Safe fallback if custom band edges had decimal rounding
  const sorted = [...bands].sort((a, b) => b.min - a.min);
  for (const b of sorted) {
    if (score >= b.min) return { kode: b.code, label: b.label };
  }
  const lowest = sorted[sorted.length - 1];
  return lowest ? { kode: lowest.code, label: lowest.label } : { kode: 'D', label: 'Perlu Bimbingan' };
}

export function resolveScoreConversion(
  score: number | null,
  conversionConfig?: ScoreConversionConfig,
): { convertedValue: string | null; convertedLabel: string | null } {
  if (score === null || !Number.isFinite(score)) {
    return { convertedValue: null, convertedLabel: null };
  }
  if (!conversionConfig?.enabled) {
    return { convertedValue: String(score), convertedLabel: null };
  }
  const rounded = Math.round(
    clampToScale(score, conversionConfig.minScore, conversionConfig.maxScore),
  );
  const ranges = Array.isArray(conversionConfig.ranges) ? conversionConfig.ranges : [];
  const match = ranges.find((r) => rounded >= r.min && rounded <= r.max);
  if (match) {
    return {
      convertedValue: match.outputValue,
      convertedLabel: match.label,
    };
  }
  return {
    convertedValue: String(roundWithPrecision(score, conversionConfig.decimalPrecision)),
    convertedLabel: null,
  };
}

// ============================================================
// ASSESSMENT EXTRACTION, DEDUPLICATION, REMEDIAL & EXCLUSION
// ============================================================

function parseIsoDateOrder(dateStr?: string): number {
  if (!dateStr) return -1;
  const clean = dateStr.trim();
  if (!/^\d{4}-\d{2}-\d{2}/.test(clean)) return -1;
  const ts = Date.parse(clean.slice(0, 10));
  return Number.isFinite(ts) ? ts : -1;
}

export function extractNormalizedAssessments(params: {
  subject: SubjectInfo;
  grade: Pick<
    StudentSubjectGrade,
    'attendance' | 'formative' | 'kktpScores' | 'summative' | 'customDescription' | 'assessmentRecords'
  > & {
    participation?: ParticipationAttitudeScores;
  };
  methodConfig: SubjectGradingMethodConfig;
  schoolConfig: GradingConfig;
}): {
  allItems: EvaluatedAssessmentItem[];
  includedItems: EvaluatedAssessmentItem[];
  excludedItems: EvaluatedAssessmentItem[];
  effectiveFormative: FormativeScores;
  rataFormatif: number | null;
  rataSumatif: number | null;
  sas: number | null;
  keaktifan: number | null;
  sikap: number | null;
  hadir: number;
  nilaiKehadiran: number;
} {
  const { subject, grade, methodConfig, schoolConfig } = params;
  const { hadir, nilaiKehadiran } = calculateAttendance(grade.attendance, schoolConfig);
  const keaktifan = clampScore(grade.participation?.keaktifan ?? null);
  const sikap = clampScore(grade.participation?.sikap ?? null);

  const tpKeys = getTpKeys(subject.tpCount);
  const slmKeys = getSlmKeys(subject.slmCount);
  const resolvedTpKktpCounts = normalizeTpKktpCounts(subject.tpKktpCounts, subject.tpCount);

  const effectiveFormative: FormativeScores = { ...grade.formative };
  if (grade.kktpScores) {
    tpKeys.forEach((key, idx) => {
      const kktpVals = grade.kktpScores?.[key];
      if (Array.isArray(kktpVals)) {
        const activeVals = kktpVals
          .slice(0, resolvedTpKktpCounts[idx])
          .map((v) => clampScore(v ?? null));
        const avg = calculateAverage(activeVals);
        if (avg !== null) {
          effectiveFormative[key] = avg;
        } else if (activeVals.length > 0) {
          effectiveFormative[key] = null;
        }
      }
    });
  }

  // Collect raw candidates with deterministic deduplication by unique `id`
  interface RawCandidate {
    id: string;
    sourceKey: string;
    label: string;
    category: AssessmentCategory;
    tpKey?: string;
    score: number | null;
    assessmentDate?: string;
    status: AssessmentItemStatus;
    weight?: number;
    isRemedial?: boolean;
    remedialTargetKey?: string;
  }

  const candidateMap = new Map<string, RawCandidate>();
  const remedialCandidates: RawCandidate[] = [];
  const duplicateExcluded: EvaluatedAssessmentItem[] = [];

  const registerCandidate = (c: RawCandidate) => {
    if (c.isRemedial && c.remedialTargetKey) {
      // Deduplicate remedial by id
      if (!remedialCandidates.some((r) => r.id === c.id)) {
        remedialCandidates.push(c);
      }
      return;
    }
    // Deduplicate: never double-count the same assessment id/sourceKey!
    if (!candidateMap.has(c.id)) {
      candidateMap.set(c.id, c);
    } else {
      duplicateExcluded.push({
        id: `${c.id}_dup_${duplicateExcluded.length + 1}`,
        sourceKey: c.sourceKey,
        label: c.label,
        category: c.category,
        tpKey: c.tpKey,
        score: c.score,
        effectiveScore: null,
        weight: 0,
        assessmentDate: c.assessmentDate,
        status: c.status,
        included: false,
        excludedReason: 'Duplikat asesmen (tidak dihitung ganda)',
      });
    }
  };

  // 1. Custom/explicit student assessmentRecords take precedence on matching sourceKey
  const overriddenSourceKeys = new Set<string>();
  for (const rec of grade.assessmentRecords || []) {
    if (!rec.id) continue;
    const meta = methodConfig.assessmentMeta?.[rec.sourceKey];
    const cleanScore = clampScore(rec.score ?? null);
    if (!rec.isRemedial) {
      overriddenSourceKeys.add(rec.sourceKey);
    }
    registerCandidate({
      id: rec.isRemedial ? rec.id : rec.sourceKey || rec.id,
      sourceKey: rec.sourceKey,
      label: rec.label || meta?.label || rec.sourceKey.toUpperCase(),
      category: rec.category || meta?.category || 'formatif',
      tpKey: rec.tpKey || meta?.tpKey,
      score: cleanScore,
      assessmentDate: rec.assessmentDate || meta?.assessmentDate,
      status: rec.status || meta?.status || 'final',
      weight: rec.weight ?? methodConfig.itemWeights?.[rec.sourceKey] ?? meta?.weight,
      isRemedial: rec.isRemedial,
      remedialTargetKey: rec.remedialTargetKey,
    });
  }

  // 2. Standard TP formative assessments (tp1..tpN)
  tpKeys.forEach((tpKey, idx) => {
    if (overriddenSourceKeys.has(tpKey)) return;
    const meta = methodConfig.assessmentMeta?.[tpKey];
    const tpLabel =
      methodConfig.kktp.perTp?.[tpKey]?.tpLabel ||
      subject.tpLabels?.[idx]?.trim() ||
      `TP ${idx + 1}`;
    registerCandidate({
      id: tpKey,
      sourceKey: tpKey,
      label: meta?.label || `Formatif ${tpKey.toUpperCase()} (${tpLabel})`,
      category: 'formatif',
      tpKey: meta?.tpKey || tpKey,
      score: clampScore(effectiveFormative[tpKey] ?? null),
      assessmentDate: meta?.assessmentDate,
      status: meta?.status || 'final',
      weight: methodConfig.itemWeights?.[tpKey] ?? meta?.weight,
    });
  });

  // 3. Standard Summative Lingkup Materi (slm1..slmM)
  slmKeys.forEach((slmKey, idx) => {
    if (overriddenSourceKeys.has(slmKey)) return;
    const meta = methodConfig.assessmentMeta?.[slmKey];
    registerCandidate({
      id: slmKey,
      sourceKey: slmKey,
      label: meta?.label || `Sumatif Lingkup Materi ${idx + 1}`,
      category: 'sumatif',
      tpKey: meta?.tpKey,
      score: clampScore(grade.summative?.[slmKey] ?? null),
      assessmentDate: meta?.assessmentDate,
      status: meta?.status || 'final',
      weight: methodConfig.itemWeights?.[slmKey] ?? meta?.weight,
    });
  });

  // 4. SAS
  if (!overriddenSourceKeys.has('sas')) {
    const meta = methodConfig.assessmentMeta?.sas;
    registerCandidate({
      id: 'sas',
      sourceKey: 'sas',
      label: meta?.label || 'Sumatif Akhir Semester (SAS)',
      category: 'sas',
      tpKey: meta?.tpKey,
      score: clampScore(grade.summative?.sas ?? null),
      assessmentDate: meta?.assessmentDate,
      status: meta?.status || 'final',
      weight: methodConfig.itemWeights?.sas ?? meta?.weight,
    });
  }

  // 5. Participation & Attitude
  if (!overriddenSourceKeys.has('keaktifan')) {
    const meta = methodConfig.assessmentMeta?.keaktifan;
    registerCandidate({
      id: 'keaktifan',
      sourceKey: 'keaktifan',
      label: meta?.label || 'Keaktifan & Partisipasi',
      category: 'keaktifan',
      score: keaktifan,
      assessmentDate: meta?.assessmentDate,
      status: meta?.status || 'final',
      weight: methodConfig.itemWeights?.keaktifan ?? meta?.weight,
    });
  }
  if (!overriddenSourceKeys.has('sikap')) {
    const meta = methodConfig.assessmentMeta?.sikap;
    registerCandidate({
      id: 'sikap',
      sourceKey: 'sikap',
      label: meta?.label || 'Sikap & Perilaku',
      category: 'sikap',
      score: sikap,
      assessmentDate: meta?.assessmentDate,
      status: meta?.status || 'final',
      weight: methodConfig.itemWeights?.sikap ?? meta?.weight,
    });
  }

  // 6. Attendance (only included when non-attendance assessment exists or explicitly enabled in weighted mode)
  const hasAcademicAssessment = Array.from(candidateMap.values()).some(
    (c) => c.category !== 'kehadiran' && c.status === 'final' && c.score !== null,
  );
  if (!overriddenSourceKeys.has('kehadiran')) {
    const meta = methodConfig.assessmentMeta?.kehadiran;
    registerCandidate({
      id: 'kehadiran',
      sourceKey: 'kehadiran',
      label: meta?.label || 'Kehadiran',
      category: 'kehadiran',
      score: hasAcademicAssessment ? nilaiKehadiran : null,
      assessmentDate: meta?.assessmentDate,
      status: meta?.status || 'final',
      weight: methodConfig.itemWeights?.kehadiran ?? meta?.weight,
    });
  }

  // Group valid final remedials by target sourceKey (pick latest by assessmentDate if multiple)
  const remedialByTarget = new Map<string, RawCandidate>();
  for (const rem of remedialCandidates) {
    if (rem.status !== 'final' || rem.score === null || !rem.remedialTargetKey) continue;
    const prev = remedialByTarget.get(rem.remedialTargetKey);
    if (!prev || parseIsoDateOrder(rem.assessmentDate) >= parseIsoDateOrder(prev.assessmentDate)) {
      remedialByTarget.set(rem.remedialTargetKey, rem);
    }
  }

  // Evaluate inclusion / exclusion with explicit Indonesian reasons
  const allItems: EvaluatedAssessmentItem[] = [...duplicateExcluded];
  for (const c of candidateMap.values()) {
    const isComponentEnabled =
      methodConfig.method === 'tp_mastery'
        ? c.category === 'formatif' || c.category === 'sumatif' || c.category === 'sas'
        : methodConfig.includeComponents[c.category];

    const categoryWeight = methodConfig.weights[c.category] ?? 0;
    const effectiveWeight = c.weight !== undefined ? c.weight : categoryWeight;

    let effectiveScore = c.score;
    let remedialApplied: EvaluatedAssessmentItem['remedialApplied'];

    const matchedRem = remedialByTarget.get(c.sourceKey);
    if (matchedRem && matchedRem.score !== null && c.score !== null && c.status === 'final') {
      const kktpLimit =
        (c.tpKey && methodConfig.kktp.perTp?.[c.tpKey]?.threshold) ||
        methodConfig.kktp.defaultThreshold ||
        schoolConfig.kkm;
      const resolved = resolveRemedialScore({
        originalScore: c.score,
        remedialScore: matchedRem.score,
        policy: methodConfig.remedialPolicy,
        kktpThreshold: kktpLimit,
      });
      effectiveScore = resolved;
      remedialApplied = {
        originalScore: c.score,
        remedialScore: matchedRem.score,
        policy: methodConfig.remedialPolicy,
        resolvedScore: resolved,
      };
    }

    let included = true;
    let excludedReason: string | undefined;

    if (c.status === 'cancelled') {
      included = false;
      excludedReason = 'Asesmen dibatalkan';
    } else if (c.status === 'draft') {
      included = false;
      excludedReason = 'Asesmen masih berstatus draft / belum selesai';
    } else if (!isComponentEnabled) {
      included = false;
      excludedReason = `Komponen "${c.category}" tidak diikutsertakan`;
    } else if (effectiveScore === null) {
      included = false;
      excludedReason = 'Nilai kosong (belum dinilai)';
    } else if (methodConfig.method === 'weighted_average' && effectiveWeight <= 0) {
      included = false;
      excludedReason = 'Bobot bernilai 0 (tidak masuk penyebut)';
    }

    allItems.push({
      id: c.id,
      sourceKey: c.sourceKey,
      label: c.label,
      category: c.category,
      tpKey: c.tpKey,
      score: c.score,
      effectiveScore,
      weight: effectiveWeight,
      assessmentDate: c.assessmentDate,
      status: c.status,
      included,
      excludedReason,
      remedialApplied,
    });
  }

  // Also list excluded draft/cancelled remedial entries for full transparency in simulation
  for (const rem of remedialCandidates) {
    if (rem.status === 'draft' || rem.status === 'cancelled' || rem.score === null) {
      allItems.push({
        id: rem.id,
        sourceKey: rem.sourceKey,
        label: `${rem.label} (Remedial)`,
        category: rem.category,
        tpKey: rem.tpKey,
        score: rem.score,
        effectiveScore: null,
        weight: 0,
        assessmentDate: rem.assessmentDate,
        status: rem.status,
        included: false,
        excludedReason:
          rem.status === 'cancelled'
            ? 'Remedial dibatalkan'
            : rem.status === 'draft'
              ? 'Remedial masih draft'
              : 'Nilai remedial kosong',
      });
    }
  }

  const includedItems = allItems.filter((it) => it.included && it.effectiveScore !== null);
  const excludedItems = allItems.filter((it) => !it.included);

  // Sync formative scores with remedial-resolved values for TP breakdown & summary
  for (const it of includedItems) {
    if (it.sourceKey.startsWith('tp') && it.effectiveScore !== null) {
      effectiveFormative[it.sourceKey as `tp${number}`] = it.effectiveScore;
    }
  }

  const formatifScores = includedItems
    .filter((i) => i.category === 'formatif')
    .map((i) => i.effectiveScore);
  const sumatifScores = includedItems
    .filter((i) => i.category === 'sumatif')
    .map((i) => i.effectiveScore);
  const sasItem = includedItems.find((i) => i.category === 'sas');

  return {
    allItems,
    includedItems,
    excludedItems,
    effectiveFormative,
    rataFormatif: calculateAverage(formatifScores),
    rataSumatif: calculateAverage(sumatifScores),
    sas: sasItem ? sasItem.effectiveScore : clampScore(grade.summative?.sas ?? null),
    keaktifan,
    sikap,
    hadir,
    nilaiKehadiran,
  };
}

// ============================================================
// TP MASTERY BREAKDOWN
// ============================================================

export function computeTpBreakdowns(params: {
  subject: SubjectInfo;
  includedItems: ReadonlyArray<EvaluatedAssessmentItem>;
  methodConfig: SubjectGradingMethodConfig;
  schoolConfig: GradingConfig;
}): TpAchievementBreakdown[] {
  const { subject, includedItems, methodConfig, schoolConfig } = params;
  const tpKeys = getTpKeys(subject.tpCount);
  const isSchoolGlobal = methodConfig.subjectId === 'ALL' || methodConfig.rombel === 'ALL';
  const defaultThreshold = isSchoolGlobal
    ? resolveSubjectKkm(subject, methodConfig.kktp?.defaultThreshold ?? schoolConfig.kkm)
    : (methodConfig.kktp?.defaultThreshold ?? resolveSubjectKkm(subject, schoolConfig.kkm));

  return tpKeys.map((tpKey, idx) => {
    const kktpItem = methodConfig.kktp?.perTp?.[tpKey];
    const subjectTpLabel = subject.tpLabels?.[idx]?.trim();
    const tpLabel = isSchoolGlobal
      ? (subjectTpLabel || kktpItem?.tpLabel || `TP ${idx + 1}`)
      : (kktpItem?.tpLabel || subjectTpLabel || `TP ${idx + 1}`);
    const threshold =
      kktpItem?.threshold !== undefined && !isSchoolGlobal
        ? kktpItem.threshold
        : (kktpItem?.threshold ?? defaultThreshold);
    const linked = includedItems.filter(
      (it) => (it.tpKey === tpKey || it.sourceKey === tpKey) && it.effectiveScore !== null,
    );

    if (linked.length === 0) {
      return {
        tpKey,
        tpLabel,
        score: null,
        kktpThreshold: threshold,
        descriptiveCriteria: kktpItem?.descriptiveCriteria,
        status: 'not_assessed',
        assessmentCount: 0,
        weight: methodConfig.tpWeights?.[tpKey] ?? Math.round(100 / Math.max(1, tpKeys.length)),
      };
    }

    const avg =
      linked.reduce((sum, it) => sum + (it.effectiveScore as number), 0) / linked.length;
    const rounded = roundWithPrecision(avg, methodConfig.conversion.decimalPrecision);
    const latestDate = linked
      .map((i) => i.assessmentDate)
      .filter((d): d is string => Boolean(d))
      .sort()
      .pop();

    return {
      tpKey,
      tpLabel,
      score: rounded,
      kktpThreshold: threshold,
      descriptiveCriteria: kktpItem?.descriptiveCriteria,
      status: rounded >= threshold ? 'achieved' : 'needs_improvement',
      assessmentCount: linked.length,
      weight: methodConfig.tpWeights?.[tpKey] ?? Math.round(100 / Math.max(1, tpKeys.length)),
      latestDate,
    };
  });
}

// ============================================================
// EVIDENCE-BASED DESCRIPTION GENERATOR
// ============================================================

export function generateEvidenceBasedDescription(params: {
  studentName: string;
  subject: SubjectInfo;
  nilaiRapor: number | null;
  predikat: PredikatInfo;
  tpBreakdowns: ReadonlyArray<TpAchievementBreakdown>;
  descConfig: DescriptionConfig;
}): string {
  const { studentName, subject, nilaiRapor, predikat, tpBreakdowns, descConfig } = params;
  const firstName = studentName.trim().split(/\s+/)[0] || 'Siswa';

  if (nilaiRapor === null) {
    return 'Belum memiliki data asesmen yang cukup untuk menyusun deskripsi capaian kompetensi.';
  }

  const assessedTps = tpBreakdowns.filter(
    (tp) => tp.status !== 'not_assessed' && tp.score !== null,
  );

  // Never make competency claims without actual assessment evidence!
  if (assessedTps.length === 0) {
    if (descConfig.requireAssessmentEvidence) {
      return `${firstName} memperoleh capaian ${predikat.label.toLowerCase()} pada mata pelajaran ${subject.name} berdasarkan hasil asesmen yang tersedia.`;
    }
    return `${firstName} menunjukkan capaian ${predikat.label.toLowerCase()} pada mata pelajaran ${subject.name}.`;
  }

  const achievedTps = assessedTps
    .filter((tp) => tp.status === 'achieved')
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  const improvementTps = assessedTps
    .filter((tp) => tp.status === 'needs_improvement')
    .sort((a, b) => (a.score ?? 0) - (b.score ?? 0));

  const sentences: string[] = [];

  if (descConfig.includeAchievedTps && achievedTps.length > 0) {
    const top = achievedTps[0];
    if (descConfig.highlightTopCompetency && achievedTps.length > 1) {
      const others = achievedTps
        .slice(1, 3)
        .map((t) => t.tpLabel.toLowerCase())
        .join(' dan ');
      sentences.push(
        `${firstName} menunjukkan penguasaan menonjol dalam ${top.tpLabel.toLowerCase()} serta telah mencapai ketercapaian pada ${others}.`,
      );
    } else {
      sentences.push(
        `${firstName} menunjukkan penguasaan ${predikat.label.toLowerCase()} dalam ${top.tpLabel.toLowerCase()}.`,
      );
    }
  }

  if (descConfig.includeImprovementTps && improvementTps.length > 0) {
    const targets = improvementTps
      .slice(0, 2)
      .map((t) => t.tpLabel.toLowerCase())
      .join(' dan ');
    sentences.push(
      `Perlu bimbingan dan penguatan lebih lanjut dalam ${targets} agar mencapai KKTP.`,
    );
  }

  if (sentences.length === 0) {
    const best = [...assessedTps].sort((a, b) => (b.score ?? 0) - (a.score ?? 0))[0];
    return `${firstName} menunjukkan capaian ${predikat.label.toLowerCase()} pada mata pelajaran ${subject.name}, khususnya dalam ${best.tpLabel.toLowerCase()}.`;
  }

  return sentences.join(' ');
}

// ============================================================
// PROGRESS ANALYSIS (INFORMATIONAL ONLY — DOES NOT AFFECT GRADE)
// ============================================================

export function computeProgressAnalysis(params: {
  includedItems: ReadonlyArray<EvaluatedAssessmentItem>;
  tpBreakdowns: ReadonlyArray<TpAchievementBreakdown>;
  config: ProgressAnalysisConfig;
  previousPeriodScore?: number | null;
  currentFinalScore: number | null;
}): StudentProgressAnalysisResult | undefined {
  const { includedItems, tpBreakdowns, config, previousPeriodScore, currentFinalScore } = params;
  if (!config.enabled) return undefined;

  const academicItems = includedItems.filter(
    (it) =>
      it.effectiveScore !== null &&
      (it.category === 'formatif' || it.category === 'sumatif' || it.category === 'sas'),
  );

  // Order chronologically by assessmentDate if available, otherwise natural curriculum sequence
  const ordered = [...academicItems].sort((a, b) => {
    const da = parseIsoDateOrder(a.assessmentDate);
    const db = parseIsoDateOrder(b.assessmentDate);
    if (da >= 0 && db >= 0 && da !== db) return da - db;
    if (da >= 0 && db < 0) return -1;
    if (da < 0 && db >= 0) return 1;
    return 0;
  });

  const timelinePoints = ordered.map((it) => ({
    label: it.label,
    date: it.assessmentDate,
    score: it.effectiveScore as number,
    category: it.category,
  }));

  let trendDirection: StudentProgressAnalysisResult['trendDirection'] = 'insufficient_data';
  let trendDelta: number | null = null;
  if (timelinePoints.length >= 2) {
    const first = timelinePoints[0].score;
    const last = timelinePoints[timelinePoints.length - 1].score;
    trendDelta = Math.round((last - first) * 10) / 10;
    if (trendDelta >= 3) trendDirection = 'improving';
    else if (trendDelta <= -3) trendDirection = 'declining';
    else trendDirection = 'stable';
  }

  const achievedTpCount = tpBreakdowns.filter((t) => t.status === 'achieved').length;
  const needsImprovementTpCount = tpBreakdowns.filter(
    (t) => t.status === 'needs_improvement',
  ).length;
  const unassessedTpCount = tpBreakdowns.filter((t) => t.status === 'not_assessed').length;

  const previousPeriodDelta =
    config.comparePreviousPeriod &&
    previousPeriodScore !== undefined &&
    previousPeriodScore !== null &&
    currentFinalScore !== null
      ? Math.round((currentFinalScore - previousPeriodScore) * 10) / 10
      : null;

  let summaryText = 'Data pengukuran belum cukup untuk analisis tren.';
  if (trendDirection === 'improving') {
    summaryText = `Tren perkembangan meningkat (+${trendDelta} poin dari asesmen awal ke asesmen terbaru).`;
  } else if (trendDirection === 'declining') {
    summaryText = `Tren pengukuran menurun (${trendDelta} poin) — disarankan tindak lanjut penguatan materi.`;
  } else if (trendDirection === 'stable') {
    summaryText = `Capaian relatif stabil (${trendDelta !== null && trendDelta >= 0 ? '+' : ''}${trendDelta ?? 0} poin antarpengukuran).`;
  }

  return {
    enabled: true,
    trendDirection,
    trendDelta,
    timelinePoints,
    achievedTpCount,
    needsImprovementTpCount,
    unassessedTpCount,
    previousPeriodScore: previousPeriodScore ?? null,
    previousPeriodDelta,
    summaryText,
  };
}

// ============================================================
// CORE AGGREGATION ENGINE FOR ALL 5 METHODS
// ============================================================

function aggregateTpValues(
  assessedTps: ReadonlyArray<TpAchievementBreakdown>,
  aggregationMethod: TpAggregationMethod,
  normalizeWeights: boolean,
): { score: number | null; reason?: string } {
  if (assessedTps.length === 0) {
    return {
      score: null,
      reason: 'Belum ada Tujuan Pembelajaran (TP) yang memiliki nilai asesmen final.',
    };
  }

  const scores = assessedTps.map((t) => t.score as number);
  switch (aggregationMethod) {
    case 'average': {
      const sum = scores.reduce((a, b) => a + b, 0);
      return { score: sum / scores.length };
    }
    case 'weighted_average': {
      let weightedSum = 0;
      let totalWeight = 0;
      for (const tp of assessedTps) {
        const w = Number.isFinite(tp.weight) && tp.weight > 0 ? tp.weight : 0;
        if (w <= 0) continue; // Zero weight excluded from denominator
        weightedSum += (tp.score as number) * w;
        totalWeight += w;
      }
      if (totalWeight <= 0) {
        return {
          score: null,
          reason: 'Seluruh TP yang dinilai memiliki bobot 0 sehingga rata-rata berbobot tidak dapat dihitung.',
        };
      }
      if (!normalizeWeights && totalWeight !== 100) {
        return { score: weightedSum / 100 };
      }
      return { score: weightedSum / totalWeight };
    }
    case 'highest_score':
      return { score: Math.max(...scores) };
    case 'latest_score': {
      // Sort by latestDate if present, otherwise by last TP index
      const withDates = assessedTps.filter((t) => parseIsoDateOrder(t.latestDate) >= 0);
      if (withDates.length > 0) {
        const sorted = [...withDates].sort(
          (a, b) => parseIsoDateOrder(a.latestDate) - parseIsoDateOrder(b.latestDate),
        );
        return { score: sorted[sorted.length - 1].score };
      }
      return { score: assessedTps[assessedTps.length - 1].score };
    }
  }
}

export function computeSubjectGradeWithMethod(params: {
  studentName: string;
  subject: SubjectInfo;
  grade: Pick<
    StudentSubjectGrade,
    'attendance' | 'formative' | 'kktpScores' | 'summative' | 'customDescription' | 'assessmentRecords'
  > & {
    participation?: ParticipationAttitudeScores;
  };
  methodConfig: SubjectGradingMethodConfig;
  schoolConfig?: GradingConfig;
  previousPeriodScore?: number | null;
}): ComputedGradeSummary {
  const {
    studentName,
    subject,
    grade,
    methodConfig,
    schoolConfig = DEFAULT_GRADING_CONFIG,
    previousPeriodScore,
  } = params;

  const extracted = extractNormalizedAssessments({
    subject,
    grade,
    methodConfig,
    schoolConfig,
  });

  const tpBreakdowns = computeTpBreakdowns({
    subject,
    includedItems: extracted.includedItems,
    methodConfig,
    schoolConfig,
  });

  const minScale = methodConfig.conversion.minScore ?? 0;
  const maxScale = methodConfig.conversion.maxScore ?? 100;
  const precision = methodConfig.conversion.decimalPrecision ?? 0;

  let rawScore: number | null = null;
  let uncomputableReason: string | undefined;

  const validIncluded = extracted.includedItems;

  if (methodConfig.method === 'tp_mastery') {
    const assessedTps = tpBreakdowns.filter(
      (tp) => tp.status !== 'not_assessed' && tp.score !== null,
    );
    const agg = aggregateTpValues(
      assessedTps,
      methodConfig.tpAggregationMethod,
      methodConfig.normalizeWeights,
    );
    rawScore = agg.score;
    uncomputableReason = agg.reason;
  } else if (validIncluded.length === 0) {
    uncomputableReason =
      'Belum ada nilai asesmen final yang memenuhi kriteria perhitungan (kosong, draft, dibatalkan, atau bobot 0).';
  } else {
    switch (methodConfig.method) {
      case 'average': {
        const sum = validIncluded.reduce((acc, it) => acc + (it.effectiveScore as number), 0);
        rawScore = sum / validIncluded.length;
        break;
      }
      case 'weighted_average': {
        // Compute category-level weighted average when using standard category weights,
        // or per-item weighted average when itemWeights are explicitly configured.
        const hasExplicitItemWeights =
          methodConfig.itemWeights &&
          Object.values(methodConfig.itemWeights).some((v) => typeof v === 'number' && v > 0);

        if (hasExplicitItemWeights) {
          let wSum = 0;
          let wTotal = 0;
          for (const it of validIncluded) {
            if (it.weight <= 0) continue; // Zero weight never enters denominator
            wSum += (it.effectiveScore as number) * it.weight;
            wTotal += it.weight;
          }
          if (wTotal > 0) {
            rawScore = methodConfig.normalizeWeights ? wSum / wTotal : wSum / 100;
          } else {
            uncomputableReason = 'Total bobot asesmen aktif bernilai 0.';
          }
        } else {
          // Group by category and average within category (preserving exact e-Rapor SD category semantics)
          const byCategory = new Map<AssessmentCategory, number[]>();
          for (const it of validIncluded) {
            const arr = byCategory.get(it.category) || [];
            arr.push(it.effectiveScore as number);
            byCategory.set(it.category, arr);
          }

          let wSum = 0;
          let wTotal = 0;
          for (const [cat, scores] of byCategory.entries()) {
            const catWeight = methodConfig.weights[cat] ?? 0;
            if (catWeight <= 0 || scores.length === 0) continue;
            const catAvg = scores.reduce((a, b) => a + b, 0) / scores.length;
            wSum += catAvg * catWeight;
            wTotal += catWeight;
          }
          if (wTotal > 0) {
            rawScore = methodConfig.normalizeWeights ? wSum / wTotal : wSum / 100;
          } else {
            uncomputableReason = 'Total bobot komponen aktif bernilai 0.';
          }
        }
        break;
      }
      case 'highest_score': {
        const academicOnly = validIncluded.filter((i) => i.category !== 'kehadiran');
        const pool = academicOnly.length > 0 ? academicOnly : validIncluded;
        rawScore = Math.max(...pool.map((i) => i.effectiveScore as number));
        break;
      }
      case 'latest_score': {
        const academicOnly = validIncluded.filter((i) => i.category !== 'kehadiran');
        const pool = academicOnly.length > 0 ? academicOnly : validIncluded;
        // Pick latest strictly by execution date (`assessmentDate`), never by `updatedAt`!
        const withValidDates = pool.filter((i) => parseIsoDateOrder(i.assessmentDate) >= 0);
        if (withValidDates.length > 0) {
          const sorted = [...withValidDates].sort(
            (a, b) => parseIsoDateOrder(a.assessmentDate) - parseIsoDateOrder(b.assessmentDate),
          );
          rawScore = sorted[sorted.length - 1].effectiveScore;
        } else {
          // Fallback order: last completed assessment in sequence when no dates were entered yet
          rawScore = pool[pool.length - 1].effectiveScore;
        }
        break;
      }
    }
  }

  let nilaiRapor: number | null = null;
  if (rawScore !== null && Number.isFinite(rawScore)) {
    const clamped = clampToScale(rawScore, minScale, maxScale);
    nilaiRapor = roundWithPrecision(clamped, precision);
  } else if (!uncomputableReason) {
    uncomputableReason = 'Hasil perhitungan tidak dapat ditentukan dari data asesmen saat ini.';
  }

  const predikat = resolvePredicateWithConfig(nilaiRapor, methodConfig.predicates);
  const { convertedValue, convertedLabel } = resolveScoreConversion(
    nilaiRapor,
    methodConfig.conversion,
  );

  const autoDescription = generateEvidenceBasedDescription({
    studentName,
    subject,
    nilaiRapor,
    predikat,
    tpBreakdowns,
    descConfig: methodConfig.description,
  });

  const deskripsi =
    methodConfig.description.allowManualEdit &&
    grade.customDescription &&
    grade.customDescription.trim().length > 0
      ? grade.customDescription.trim()
      : autoDescription;

  const progressAnalysis = computeProgressAnalysis({
    includedItems: extracted.includedItems,
    tpBreakdowns,
    config: methodConfig.progressAnalysis,
    previousPeriodScore,
    currentFinalScore: nilaiRapor,
  });

  const gradingMethodMeta: ComputedGradingMethodMeta = {
    configId: methodConfig.id,
    method: methodConfig.method,
    methodLabel: GRADING_METHOD_LABELS[methodConfig.method],
    version: methodConfig.version,
    rawScore: rawScore !== null && Number.isFinite(rawScore) ? roundWithPrecision(rawScore, 2) : null,
    convertedValue,
    convertedLabel,
    includedItems: extracted.includedItems,
    excludedItems: extracted.excludedItems,
    tpBreakdowns,
    uncomputableReason,
    progressAnalysis,
  };

  return {
    hadir: extracted.hadir,
    nilaiKehadiran: extracted.nilaiKehadiran,
    keaktifan: extracted.keaktifan,
    sikap: extracted.sikap,
    rataFormatif: extracted.rataFormatif,
    rataSumatif: extracted.rataSumatif,
    sas: extracted.sas,
    nilaiRapor,
    predikat,
    deskripsi,
    gradingMethodMeta,
  };
}
