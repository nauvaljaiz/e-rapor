import type {
  GradeLevel,
  GradingConfig,
  PredikatInfo,
  RombelId,
  SchoolMemberRecord,
  Semester,
  Student,
  StudentSubjectGrade,
  SubjectInfo,
} from '../types/rapor';
import {
  ALL_ROMBELS,
  calculateAverage,
  clampScore,
  compareRombelIds,
  computeGradeSummary,
  createEmptyGrade,
  DEFAULT_GRADING_CONFIG,
  filterSubjectsForTeacher,
  getEffectiveRombelsForSubject,
  getKktpScoresForTp,
  getPredikat,
  getSchoolRombelsFromStudents,
  getSlmKeys,
  getTpKeys,
  isSubjectAssignedToRombel,
  normalizeTpKktpCounts,
  resolveSubjectForRombel,
  resolveSubjectKkm,
} from './grading';

export interface AnalyticsScopeParams {
  students: Student[];
  subjects: SubjectInfo[];
  grades: Record<string, StudentSubjectGrade>;
  config?: GradingConfig;
  semester: Semester;
  isAdmin: boolean;
  isSignedIn: boolean;
  currentMember?: Pick<
    SchoolMemberRecord,
    'role' | 'assignedSubjectIds' | 'assignedRombels'
  > | null;
  currentUserUid?: string;
  subjectFilter?: string; // 'ALL' | subjectId
  gradeLevelFilter?: GradeLevel | 'ALL';
  rombelFilter?: RombelId | 'ALL';
}

export interface PredikatDistributionItem {
  kode: 'A' | 'B' | 'C' | 'D';
  label: string;
  rangeLabel: string;
  count: number;
  percentage: number;
}

export interface ScoreHistogramBucket {
  id: string;
  label: string;
  min: number;
  max: number;
  count: number;
  percentage: number;
  isBelowKkm: boolean;
}

export interface ComponentAnalyticsItem {
  id: 'kehadiran' | 'keaktifan' | 'sikap' | 'formatif' | 'sumatif' | 'sas';
  label: string;
  shortLabel: string;
  weight: number;
  average: number | null;
  min: number | null;
  max: number | null;
  filledCount: number;
  totalEntries: number;
}

export interface CompetencyMasteryItem {
  key: string;
  code: string;
  label: string;
  kind: 'tp' | 'slm' | 'sas';
  subjectId: string;
  subjectName: string;
  average: number | null;
  min: number | null;
  max: number | null;
  gradedCount: number;
  passedCount: number;
  remedialCount: number;
  passRate: number | null;
}

export interface SubjectAnalyticsRow {
  subjectId: string;
  code: string;
  name: string;
  teacherName: string;
  rombelCount: number;
  totalStudents: number;
  gradedCount: number;
  completionRate: number;
  average: number | null;
  median: number | null;
  min: number | null;
  max: number | null;
  stdDev: number | null;
  passedCount: number;
  remedialCount: number;
  passRate: number | null;
  attendanceAvg: number | null;
}

export interface RombelAnalyticsRow {
  rombel: RombelId;
  gradeLevel: GradeLevel;
  totalStudents: number;
  gradedStudentCount: number;
  totalGradedEntries: number;
  expectedEntries: number;
  completionRate: number;
  average: number | null;
  median: number | null;
  min: number | null;
  max: number | null;
  passedEntries: number;
  remedialEntries: number;
  passRate: number | null;
  attendancePct: number | null;
}

export interface GenderAnalyticsRow {
  gender: 'L' | 'P';
  label: string;
  studentCount: number;
  gradedCount: number;
  average: number | null;
  passRate: number | null;
  attendancePct: number | null;
}

export interface AttendanceBracketRow {
  id: 'perfect' | 'high' | 'attention';
  label: string;
  rangeLabel: string;
  studentCount: number;
  averageScore: number | null;
  passRate: number | null;
}

export interface StudentAnalyticsRow {
  student: Student;
  gradedSubjects: number;
  expectedSubjects: number;
  averageScore: number | null;
  minScore: number | null;
  maxScore: number | null;
  avgFormatif: number | null;
  avgSumatif: number | null;
  avgSas: number | null;
  avgKeaktifan: number | null;
  avgSikap: number | null;
  attendancePct: number | null;
  totalSakit: number;
  totalIjin: number;
  totalAlfa: number;
  predikat: PredikatInfo;
  isPassed: boolean | null;
  remedialSubjectNames: string[];
  weakestSubject: { name: string; score: number } | null;
  strongestSubject: { name: string; score: number } | null;
}

export interface AnalyticsReport {
  scopeMode: 'admin' | 'teacher' | 'local';
  accessibleSubjects: SubjectInfo[];
  accessibleRombels: RombelId[];
  activeSubjects: SubjectInfo[];
  activeRombels: RombelId[];
  kkm: number;

  // Core counts
  totalStudentsInScope: number;
  gradedStudentsCount: number;
  ungradedStudentsCount: number;
  totalExpectedEntries: number;
  totalGradedEntries: number;
  completionRate: number;

  // Score statistics (across graded entries)
  meanScore: number | null;
  medianScore: number | null;
  q1Score: number | null;
  q3Score: number | null;
  minScore: number | null;
  maxScore: number | null;
  stdDevScore: number | null;
  deltaFromKkm: number | null;

  // Mastery & intervention counts
  passedEntriesCount: number;
  remedialEntriesCount: number;
  passRate: number | null;
  remedialStudentsCount: number;
  enrichmentStudentsCount: number; // average >= 90

  // Attendance summary
  attendanceRatePct: number | null;
  avgNilaiKehadiran: number | null;
  totalSakit: number;
  totalIjin: number;
  totalAlfa: number;
  attendanceScoreCorrelation: number | null;

  // Breakdowns
  predikatDistribution: PredikatDistributionItem[];
  scoreHistogram: ScoreHistogramBucket[];
  componentBreakdown: ComponentAnalyticsItem[];
  strongestComponent: ComponentAnalyticsItem | null;
  weakestComponent: ComponentAnalyticsItem | null;
  competencyMastery: CompetencyMasteryItem[];
  subjectBreakdown: SubjectAnalyticsRow[];
  rombelBreakdown: RombelAnalyticsRow[];
  genderBreakdown: GenderAnalyticsRow[];
  attendanceBrackets: AttendanceBracketRow[];

  // Student lists
  studentRows: StudentAnalyticsRow[];
  remedialStudents: StudentAnalyticsRow[];
  topStudents: StudentAnalyticsRow[];
}

function roundOne(val: number): number {
  return Math.round(val * 10) / 10;
}

function computePercentile(sortedAsc: number[], p: number): number | null {
  if (sortedAsc.length === 0) return null;
  if (sortedAsc.length === 1) return sortedAsc[0];
  const idx = (sortedAsc.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sortedAsc[lo];
  return roundOne(sortedAsc[lo] + (sortedAsc[hi] - sortedAsc[lo]) * (idx - lo));
}

function computeStdDev(values: number[], mean: number): number | null {
  if (values.length === 0) return null;
  if (values.length === 1) return 0;
  const variance = values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / values.length;
  return roundOne(Math.sqrt(variance));
}

function computePearsonCorrelation(xs: number[], ys: number[]): number | null {
  if (xs.length !== ys.length || xs.length < 3) return null;
  const n = xs.length;
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  if (denX === 0 || denY === 0) return null;
  return Math.round((num / Math.sqrt(denX * denY)) * 100) / 100;
}

/**
 * Resolves which subjects and rombels a user is allowed to analyze.
 * - Admin (or unsigned local workspace): all subjects and rombels.
 * - Signed-in teacher: ONLY subjects assigned to their account or authored by them,
 *   restricted to their assigned rombels when applicable.
 */
export function resolveAnalyticsAccess(
  students: Student[],
  subjects: SubjectInfo[],
  isAdmin: boolean,
  isSignedIn: boolean,
  currentMember?: Pick<
    SchoolMemberRecord,
    'role' | 'assignedSubjectIds' | 'assignedRombels'
  > | null,
  currentUserUid?: string,
): {
  scopeMode: 'admin' | 'teacher' | 'local';
  accessibleSubjects: SubjectInfo[];
  accessibleRombels: RombelId[];
} {
  const schoolRombels = getSchoolRombelsFromStudents(students);
  const poolRombels = schoolRombels.length > 0 ? schoolRombels : ALL_ROMBELS;
  const effectiveAdmin = isAdmin || currentMember?.role === 'admin';

  if (!isSignedIn) {
    const rombelSet = new Set<RombelId>(schoolRombels);
    for (const sub of subjects) {
      for (const r of getEffectiveRombelsForSubject(sub, poolRombels)) {
        if (schoolRombels.length === 0 || schoolRombels.includes(r)) {
          rombelSet.add(r);
        }
      }
    }
    return {
      scopeMode: 'local',
      accessibleSubjects: subjects,
      accessibleRombels: Array.from(rombelSet).sort(compareRombelIds),
    };
  }

  if (effectiveAdmin) {
    const rombelSet = new Set<RombelId>(schoolRombels);
    for (const sub of subjects) {
      for (const r of getEffectiveRombelsForSubject(sub, poolRombels)) {
        if (schoolRombels.length === 0 || schoolRombels.includes(r)) {
          rombelSet.add(r);
        }
      }
    }
    return {
      scopeMode: 'admin',
      accessibleSubjects: subjects,
      accessibleRombels: Array.from(rombelSet).sort(compareRombelIds),
    };
  }

  const scopedSubjects = filterSubjectsForTeacher(
    subjects,
    false,
    currentMember,
    poolRombels,
    currentUserUid,
  );

  const rombelSet = new Set<RombelId>();
  for (const sub of scopedSubjects) {
    for (const r of getEffectiveRombelsForSubject(sub, poolRombels)) {
      if (schoolRombels.length === 0 || schoolRombels.includes(r)) {
        rombelSet.add(r);
      }
    }
  }

  return {
    scopeMode: 'teacher',
    accessibleSubjects: scopedSubjects,
    accessibleRombels: Array.from(rombelSet).sort(compareRombelIds),
  };
}

interface EvaluatedEntry {
  student: Student;
  subject: SubjectInfo;
  resolvedSubject: SubjectInfo;
  record: StudentSubjectGrade;
  summary: ReturnType<typeof computeGradeSummary>;
}

/**
 * Builds a complete, role-scoped grade analytics report for Kurikulum Merdeka SD.
 */
export function buildAnalyticsReport(params: AnalyticsScopeParams): AnalyticsReport {
  const config = params.config || DEFAULT_GRADING_CONFIG;
  const hariEfektif = Math.max(1, config.hariEfektif || 100);

  const { scopeMode, accessibleSubjects, accessibleRombels } = resolveAnalyticsAccess(
    params.students,
    params.subjects,
    params.isAdmin,
    params.isSignedIn,
    params.currentMember,
    params.currentUserUid,
  );

  // Filter subjects by UI subjectFilter (strictly within accessibleSubjects)
  const subjectFilter = params.subjectFilter || 'ALL';
  const activeSubjects =
    subjectFilter === 'ALL'
      ? accessibleSubjects
      : accessibleSubjects.filter((s) => s.id === subjectFilter);
  const kkm =
    subjectFilter !== 'ALL' && activeSubjects.length === 1
      ? resolveSubjectKkm(activeSubjects[0], config.kkm)
      : config.kkm;

  // Determine valid rombels for the activeSubjects
  const schoolRombels = getSchoolRombelsFromStudents(params.students);
  const poolRombels = schoolRombels.length > 0 ? schoolRombels : ALL_ROMBELS;
  const subjectScopedRombelsSet = new Set<RombelId>();
  for (const sub of activeSubjects) {
    for (const r of getEffectiveRombelsForSubject(sub, poolRombels)) {
      if (accessibleRombels.includes(r)) {
        subjectScopedRombelsSet.add(r);
      }
    }
  }
  // If admin/local has students even when no subjects exist yet, preserve accessibleRombels
  const baseRombels =
    activeSubjects.length > 0
      ? Array.from(subjectScopedRombelsSet).sort(compareRombelIds)
      : accessibleRombels;

  const gradeLevelFilter = params.gradeLevelFilter || 'ALL';
  const rombelFilter = params.rombelFilter || 'ALL';

  const activeRombels = baseRombels.filter((r) => {
    if (gradeLevelFilter !== 'ALL' && Number(r.charAt(0)) !== gradeLevelFilter) {
      return false;
    }
    if (rombelFilter !== 'ALL' && r !== rombelFilter) {
      return false;
    }
    return true;
  });

  const activeRombelSet = new Set(activeRombels);
  const studentsInScope = params.students
    .filter((s) => activeRombelSet.has(s.rombel))
    .sort((a, b) => {
      const rCmp = compareRombelIds(a.rombel, b.rombel);
      if (rCmp !== 0) return rCmp;
      return a.name.localeCompare(b.name, 'id', { sensitivity: 'base' });
    });

  // Evaluate every valid (student, subject) pair within scope
  const entries: EvaluatedEntry[] = [];
  const entriesByStudent = new Map<string, EvaluatedEntry[]>();
  const entriesBySubject = new Map<string, EvaluatedEntry[]>();
  const entriesByRombel = new Map<RombelId, EvaluatedEntry[]>();

  for (const sub of activeSubjects) {
    entriesBySubject.set(sub.id, []);
  }
  for (const r of activeRombels) {
    entriesByRombel.set(r, []);
  }

  for (const student of studentsInScope) {
    const stuEntries: EvaluatedEntry[] = [];
    for (const subject of activeSubjects) {
      // Only include pairs where this subject is taught in this student's rombel
      const assignedToRombel = isSubjectAssignedToRombel(
        subject.id,
        student.rombel,
        activeSubjects,
      );
      if (!assignedToRombel) continue;

      const resolvedSubject = resolveSubjectForRombel(subject, student.rombel);
      const gradeKey = `${params.semester}_${student.rombel}_${subject.id}_${student.id}`;
      const record =
        params.grades[gradeKey] ||
        createEmptyGrade(student.id, student.rombel, subject.id, params.semester);
      const summary = computeGradeSummary(student.name, resolvedSubject, record, config);

      const entry: EvaluatedEntry = {
        student,
        subject,
        resolvedSubject,
        record,
        summary,
      };
      entries.push(entry);
      stuEntries.push(entry);
      entriesBySubject.get(subject.id)?.push(entry);
      entriesByRombel.get(student.rombel)?.push(entry);
    }
    entriesByStudent.set(student.id, stuEntries);
  }

  // Core graded entries & overall descriptive statistics
  const gradedEntries = entries.filter((e) => e.summary.nilaiRapor !== null);
  const allScores = gradedEntries
    .map((e) => e.summary.nilaiRapor as number)
    .sort((a, b) => a - b);

  const totalExpectedEntries = entries.length;
  const totalGradedEntries = gradedEntries.length;
  const completionRate =
    totalExpectedEntries > 0
      ? roundOne((totalGradedEntries / totalExpectedEntries) * 100)
      : 0;

  const meanScore =
    allScores.length > 0
      ? roundOne(allScores.reduce((acc, v) => acc + v, 0) / allScores.length)
      : null;
  const medianScore = computePercentile(allScores, 0.5);
  const q1Score = computePercentile(allScores, 0.25);
  const q3Score = computePercentile(allScores, 0.75);
  const minScore = allScores.length > 0 ? allScores[0] : null;
  const maxScore = allScores.length > 0 ? allScores[allScores.length - 1] : null;
  const stdDevScore = meanScore !== null ? computeStdDev(allScores, meanScore) : null;
  const deltaFromKkm = meanScore !== null ? roundOne(meanScore - kkm) : null;

  const passedEntriesCount = gradedEntries.filter(
    (e) => (e.summary.nilaiRapor as number) >= resolveSubjectKkm(e.subject, config.kkm),
  ).length;
  const remedialEntriesCount = gradedEntries.length - passedEntriesCount;
  const passRate =
    gradedEntries.length > 0 ? roundOne((passedEntriesCount / gradedEntries.length) * 100) : null;

  // Predikat distribution (A, B, C, D)
  const predikatDefs: Array<{ kode: 'A' | 'B' | 'C' | 'D'; label: string; rangeLabel: string }> = [
    { kode: 'A', label: 'Sangat Baik', rangeLabel: '90–100' },
    { kode: 'B', label: 'Baik', rangeLabel: '80–89' },
    { kode: 'C', label: 'Cukup', rangeLabel: '70–79' },
    { kode: 'D', label: 'Perlu Bimbingan', rangeLabel: '< 70' },
  ];
  const predikatCounts: Record<'A' | 'B' | 'C' | 'D', number> = { A: 0, B: 0, C: 0, D: 0 };
  for (const e of gradedEntries) {
    const k = e.summary.predikat.kode;
    if (k === 'A' || k === 'B' || k === 'C' || k === 'D') {
      predikatCounts[k]++;
    }
  }
  const predikatDistribution: PredikatDistributionItem[] = predikatDefs.map((def) => ({
    ...def,
    count: predikatCounts[def.kode],
    percentage:
      allScores.length > 0 ? roundOne((predikatCounts[def.kode] / allScores.length) * 100) : 0,
  }));

  // 6-band score histogram
  const bucketDefs = [
    { id: 'lt60', label: '< 60', min: 0, max: 59 },
    { id: '60_69', label: '60–69', min: 60, max: 69 },
    { id: '70_79', label: '70–79', min: 70, max: 79 },
    { id: '80_89', label: '80–89', min: 80, max: 89 },
    { id: '90_94', label: '90–94', min: 90, max: 94 },
    { id: '95_100', label: '95–100', min: 95, max: 100 },
  ];
  const scoreHistogram: ScoreHistogramBucket[] = bucketDefs.map((b) => {
    const count = allScores.filter((s) => s >= b.min && s <= b.max).length;
    return {
      ...b,
      count,
      percentage: allScores.length > 0 ? roundOne((count / allScores.length) * 100) : 0,
      isBelowKkm: b.max < kkm,
    };
  });

  // 6-component breakdown
  const compMeta: Array<{
    id: ComponentAnalyticsItem['id'];
    label: string;
    shortLabel: string;
    weight: number;
    extract: (e: EvaluatedEntry) => number | null;
  }> = [
    {
      id: 'kehadiran',
      label: 'Kehadiran',
      shortLabel: 'Hadir',
      weight: config.bobotKehadiran,
      extract: (e) => (e.summary.nilaiRapor !== null ? e.summary.nilaiKehadiran : null),
    },
    {
      id: 'keaktifan',
      label: 'Keaktifan & Partisipasi',
      shortLabel: 'Aktif',
      weight: config.bobotKeaktifan,
      extract: (e) => e.summary.keaktifan,
    },
    {
      id: 'sikap',
      label: 'Sikap & Perilaku',
      shortLabel: 'Sikap',
      weight: config.bobotSikap,
      extract: (e) => e.summary.sikap,
    },
    {
      id: 'formatif',
      label: 'Asesmen Formatif (TP)',
      shortLabel: 'Formatif',
      weight: config.bobotFormatif,
      extract: (e) => e.summary.rataFormatif,
    },
    {
      id: 'sumatif',
      label: 'Asesmen Sumatif (SLM)',
      shortLabel: 'Sumatif',
      weight: config.bobotSumatif,
      extract: (e) => e.summary.rataSumatif,
    },
    {
      id: 'sas',
      label: 'Sumatif Akhir Semester',
      shortLabel: 'SAS',
      weight: config.bobotSas,
      extract: (e) => e.summary.sas,
    },
  ];

  const componentBreakdown: ComponentAnalyticsItem[] = compMeta.map((c) => {
    const vals = entries
      .map(c.extract)
      .filter((v): v is number => v !== null && !Number.isNaN(v));
    const avg =
      vals.length > 0 ? roundOne(vals.reduce((acc, v) => acc + v, 0) / vals.length) : null;
    return {
      id: c.id,
      label: c.label,
      shortLabel: c.shortLabel,
      weight: c.weight,
      average: avg,
      min: vals.length > 0 ? Math.min(...vals) : null,
      max: vals.length > 0 ? Math.max(...vals) : null,
      filledCount: vals.length,
      totalEntries: totalExpectedEntries,
    };
  });

  const populatedComponents = componentBreakdown.filter((c) => c.average !== null);
  const strongestComponent =
    populatedComponents.length > 0
      ? [...populatedComponents].sort((a, b) => (b.average ?? 0) - (a.average ?? 0))[0]
      : null;
  const weakestComponent =
    populatedComponents.length > 0
      ? [...populatedComponents].sort((a, b) => (a.average ?? 0) - (b.average ?? 0))[0]
      : null;

  // Competency mastery per TP / SLM / SAS
  const competencyAccumulator = new Map<
    string,
    {
      key: string;
      code: string;
      label: string;
      kind: 'tp' | 'slm' | 'sas';
      subjectId: string;
      subjectName: string;
      kkm: number;
      scores: number[];
    }
  >();

  for (const e of entries) {
    const entryKkm = resolveSubjectKkm(e.subject, config.kkm);
    const tpKeys = getTpKeys(e.resolvedSubject.tpCount);
    const tpKktpCounts = normalizeTpKktpCounts(
      e.resolvedSubject.tpKktpCounts,
      e.resolvedSubject.tpCount,
    );

    tpKeys.forEach((tpKey, idx) => {
      const kktpCount = tpKktpCounts[idx] ?? 1;
      let val: number | null = null;
      if (kktpCount > 1 && e.record.kktpScores?.[tpKey]) {
        val = calculateAverage(getKktpScoresForTp(e.record, tpKey, kktpCount));
      } else {
        val = clampScore(e.record.formative[tpKey] ?? null);
      }
      const mapKey = `${e.subject.id}__${tpKey}`;
      if (!competencyAccumulator.has(mapKey)) {
        competencyAccumulator.set(mapKey, {
          key: mapKey,
          code: tpKey.toUpperCase(),
          label: e.resolvedSubject.tpLabels[idx] || `Tujuan Pembelajaran ${idx + 1}`,
          kind: 'tp',
          subjectId: e.subject.id,
          subjectName: e.subject.shortName || e.subject.name,
          kkm: entryKkm,
          scores: [],
        });
      }
      if (val !== null) {
        competencyAccumulator.get(mapKey)!.scores.push(val);
      }
    });

    const slmKeys = getSlmKeys(e.resolvedSubject.slmCount);
    slmKeys.forEach((slmKey, idx) => {
      const val = clampScore(e.record.summative[slmKey] ?? null);
      const mapKey = `${e.subject.id}__${slmKey}`;
      if (!competencyAccumulator.has(mapKey)) {
        competencyAccumulator.set(mapKey, {
          key: mapKey,
          code: slmKey.toUpperCase(),
          label: `Sumatif Lingkup Materi ${idx + 1}`,
          kind: 'slm',
          subjectId: e.subject.id,
          subjectName: e.subject.shortName || e.subject.name,
          kkm: entryKkm,
          scores: [],
        });
      }
      if (val !== null) {
        competencyAccumulator.get(mapKey)!.scores.push(val);
      }
    });

    const sasVal = clampScore(e.record.summative.sas ?? null);
    const sasKey = `${e.subject.id}__sas`;
    if (!competencyAccumulator.has(sasKey)) {
      competencyAccumulator.set(sasKey, {
        key: sasKey,
        code: 'SAS',
        label: 'Sumatif Akhir Semester',
        kind: 'sas',
        subjectId: e.subject.id,
        subjectName: e.subject.shortName || e.subject.name,
        kkm: entryKkm,
        scores: [],
      });
    }
    if (sasVal !== null) {
      competencyAccumulator.get(sasKey)!.scores.push(sasVal);
    }
  }

  const competencyMastery: CompetencyMasteryItem[] = Array.from(
    competencyAccumulator.values(),
  ).map((acc) => {
    const count = acc.scores.length;
    const avg =
      count > 0 ? roundOne(acc.scores.reduce((a, b) => a + b, 0) / count) : null;
    const passed = acc.scores.filter((s) => s >= acc.kkm).length;
    return {
      key: acc.key,
      code: acc.code,
      label: acc.label,
      kind: acc.kind,
      subjectId: acc.subjectId,
      subjectName: acc.subjectName,
      average: avg,
      min: count > 0 ? Math.min(...acc.scores) : null,
      max: count > 0 ? Math.max(...acc.scores) : null,
      gradedCount: count,
      passedCount: passed,
      remedialCount: count - passed,
      passRate: count > 0 ? roundOne((passed / count) * 100) : null,
    };
  });

  // Per-subject breakdown
  const subjectBreakdown: SubjectAnalyticsRow[] = activeSubjects.map((sub) => {
    const subEntries = entriesBySubject.get(sub.id) || [];
    const subGraded = subEntries.filter((e) => e.summary.nilaiRapor !== null);
    const scores = subGraded
      .map((e) => e.summary.nilaiRapor as number)
      .sort((a, b) => a - b);
    const avg =
      scores.length > 0
        ? roundOne(scores.reduce((a, b) => a + b, 0) / scores.length)
        : null;
    const subKkm = resolveSubjectKkm(sub, config.kkm);
    const passed = scores.filter((s) => s >= subKkm).length;
    const attEntries = subGraded.length > 0 ? subGraded : subEntries;
    const attAvg =
      attEntries.length > 0
        ? roundOne(
            (attEntries.reduce((acc, e) => acc + e.summary.hadir, 0) /
              (attEntries.length * hariEfektif)) *
              100,
          )
        : null;
    const rombelSet = new Set(subEntries.map((e) => e.student.rombel));

    return {
      subjectId: sub.id,
      code: sub.code,
      name: sub.name,
      teacherName: sub.teacherName?.trim() || 'Belum diisi',
      rombelCount: rombelSet.size,
      totalStudents: subEntries.length,
      gradedCount: subGraded.length,
      completionRate:
        subEntries.length > 0 ? roundOne((subGraded.length / subEntries.length) * 100) : 0,
      average: avg,
      median: computePercentile(scores, 0.5),
      min: scores.length > 0 ? scores[0] : null,
      max: scores.length > 0 ? scores[scores.length - 1] : null,
      stdDev: avg !== null ? computeStdDev(scores, avg) : null,
      passedCount: passed,
      remedialCount: scores.length - passed,
      passRate: scores.length > 0 ? roundOne((passed / scores.length) * 100) : null,
      attendanceAvg: attAvg,
    };
  });

  // Per-rombel breakdown
  const rombelBreakdown: RombelAnalyticsRow[] = activeRombels.map((rombel) => {
    const rombelEntries = entriesByRombel.get(rombel) || [];
    const rombelStudents = studentsInScope.filter((s) => s.rombel === rombel);
    const graded = rombelEntries.filter((e) => e.summary.nilaiRapor !== null);
    const scores = graded
      .map((e) => e.summary.nilaiRapor as number)
      .sort((a, b) => a - b);
    const avg =
      scores.length > 0
        ? roundOne(scores.reduce((a, b) => a + b, 0) / scores.length)
        : null;
    const passed = graded.filter(
      (e) => (e.summary.nilaiRapor as number) >= resolveSubjectKkm(e.subject, config.kkm),
    ).length;
    const gradedStuSet = new Set(graded.map((e) => e.student.id));
    const attEntries = graded.length > 0 ? graded : rombelEntries;
    const attPct =
      attEntries.length > 0
        ? roundOne(
            (attEntries.reduce((acc, e) => acc + e.summary.hadir, 0) /
              (attEntries.length * hariEfektif)) *
              100,
          )
        : null;

    return {
      rombel,
      gradeLevel: (Number(rombel.charAt(0)) || 1) as GradeLevel,
      totalStudents: rombelStudents.length,
      gradedStudentCount: gradedStuSet.size,
      totalGradedEntries: graded.length,
      expectedEntries: rombelEntries.length,
      completionRate:
        rombelEntries.length > 0
          ? roundOne((graded.length / rombelEntries.length) * 100)
          : 0,
      average: avg,
      median: computePercentile(scores, 0.5),
      min: scores.length > 0 ? scores[0] : null,
      max: scores.length > 0 ? scores[scores.length - 1] : null,
      passedEntries: passed,
      remedialEntries: scores.length - passed,
      passRate: scores.length > 0 ? roundOne((passed / scores.length) * 100) : null,
      attendancePct: attPct,
    };
  });

  // Student-level aggregated rows
  const studentRows: StudentAnalyticsRow[] = studentsInScope.map((student) => {
    const stuEntries = entriesByStudent.get(student.id) || [];
    const stuGraded = stuEntries.filter((e) => e.summary.nilaiRapor !== null);
    const scores = stuGraded.map((e) => e.summary.nilaiRapor as number);

    const averageScore =
      scores.length > 0
        ? roundOne(scores.reduce((a, b) => a + b, 0) / scores.length)
        : null;
    const avgFormatif = calculateAverage(stuEntries.map((e) => e.summary.rataFormatif));
    const avgSumatif = calculateAverage(stuEntries.map((e) => e.summary.rataSumatif));
    const avgSas = calculateAverage(stuEntries.map((e) => e.summary.sas));
    const avgKeaktifan = calculateAverage(stuEntries.map((e) => e.summary.keaktifan));
    const avgSikap = calculateAverage(stuEntries.map((e) => e.summary.sikap));

    // Average attendance across student's entries (taking worst/average per entry)
    const attSource = stuGraded.length > 0 ? stuGraded : stuEntries;
    let attendancePct: number | null = null;
    let totalSakit = 0;
    let totalIjin = 0;
    let totalAlfa = 0;
    if (attSource.length > 0) {
      const avgHadir =
        attSource.reduce((acc, e) => acc + e.summary.hadir, 0) / attSource.length;
      attendancePct = roundOne((avgHadir / hariEfektif) * 100);
      // Max per-subject absence reflects student's semester absences without double-counting across subjects
      totalSakit = Math.max(...attSource.map((e) => e.record.attendance.sakit));
      totalIjin = Math.max(...attSource.map((e) => e.record.attendance.ijin));
      totalAlfa = Math.max(...attSource.map((e) => e.record.attendance.alfa));
    }

    const remedialSubjectNames = stuGraded
      .filter((e) => (e.summary.nilaiRapor as number) < resolveSubjectKkm(e.subject, config.kkm))
      .map((e) => e.subject.shortName || e.subject.name);

    let weakestSubject: { name: string; score: number } | null = null;
    let strongestSubject: { name: string; score: number } | null = null;
    for (const e of stuGraded) {
      const sc = e.summary.nilaiRapor as number;
      const subName = e.subject.shortName || e.subject.name;
      if (!weakestSubject || sc < weakestSubject.score) {
        weakestSubject = { name: subName, score: sc };
      }
      if (!strongestSubject || sc > strongestSubject.score) {
        strongestSubject = { name: subName, score: sc };
      }
    }

    const roundedAvgForPredikat = averageScore !== null ? Math.round(averageScore) : null;
    const isPassed =
      averageScore !== null
        ? stuGraded.length > 0
          ? remedialSubjectNames.length === 0
          : averageScore >= kkm
        : null;

    return {
      student,
      gradedSubjects: stuGraded.length,
      expectedSubjects: stuEntries.length,
      averageScore,
      minScore: scores.length > 0 ? Math.min(...scores) : null,
      maxScore: scores.length > 0 ? Math.max(...scores) : null,
      avgFormatif,
      avgSumatif,
      avgSas,
      avgKeaktifan,
      avgSikap,
      attendancePct,
      totalSakit,
      totalIjin,
      totalAlfa,
      predikat: getPredikat(roundedAvgForPredikat),
      isPassed,
      remedialSubjectNames,
      weakestSubject,
      strongestSubject,
    };
  });

  const gradedStudentsCount = studentRows.filter((r) => r.averageScore !== null).length;
  const ungradedStudentsCount = studentsInScope.length - gradedStudentsCount;

  const remedialStudents = studentRows
    .filter(
      (r) =>
        r.averageScore !== null &&
        (r.isPassed === false || r.remedialSubjectNames.length > 0),
    )
    .sort((a, b) => (a.averageScore ?? 0) - (b.averageScore ?? 0));

  const topStudents = studentRows
    .filter((r) => r.averageScore !== null)
    .sort((a, b) => {
      const diff = (b.averageScore ?? 0) - (a.averageScore ?? 0);
      if (diff !== 0) return diff;
      return (b.attendancePct ?? 0) - (a.attendancePct ?? 0);
    });

  const enrichmentStudentsCount = studentRows.filter(
    (r) => r.averageScore !== null && r.averageScore >= 90,
  ).length;

  // Overall attendance metrics (student-deduplicated so multi-subject doesn't inflate S/I/A totals)
  const studentsWithAtt = studentRows.filter((r) => r.attendancePct !== null);
  const attendanceRatePct =
    studentsWithAtt.length > 0
      ? roundOne(
          studentsWithAtt.reduce((acc, r) => acc + (r.attendancePct as number), 0) /
            studentsWithAtt.length,
        )
      : null;
  const totalSakit = studentsWithAtt.reduce((acc, r) => acc + r.totalSakit, 0);
  const totalIjin = studentsWithAtt.reduce((acc, r) => acc + r.totalIjin, 0);
  const totalAlfa = studentsWithAtt.reduce((acc, r) => acc + r.totalAlfa, 0);
  const avgNilaiKehadiran =
    gradedEntries.length > 0
      ? roundOne(
          gradedEntries.reduce((acc, e) => acc + e.summary.nilaiKehadiran, 0) /
            gradedEntries.length,
        )
      : null;

  // Pearson correlation between student attendance % and average final score
  const corrPairs = studentRows.filter(
    (r) => r.attendancePct !== null && r.averageScore !== null,
  );
  const attendanceScoreCorrelation = computePearsonCorrelation(
    corrPairs.map((r) => r.attendancePct as number),
    corrPairs.map((r) => r.averageScore as number),
  );

  // Gender breakdown
  const genderBreakdown: GenderAnalyticsRow[] = (['L', 'P'] as const).map((g) => {
    const group = studentRows.filter((r) => r.student.gender === g);
    const gradedGroup = group.filter((r) => r.averageScore !== null);
    const avg =
      gradedGroup.length > 0
        ? roundOne(
            gradedGroup.reduce((acc, r) => acc + (r.averageScore as number), 0) /
              gradedGroup.length,
          )
        : null;
    const passed = gradedGroup.filter((r) => r.isPassed === true).length;
    const attGroup = group.filter((r) => r.attendancePct !== null);
    const attAvg =
      attGroup.length > 0
        ? roundOne(
            attGroup.reduce((acc, r) => acc + (r.attendancePct as number), 0) /
              attGroup.length,
          )
        : null;
    return {
      gender: g,
      label: g === 'L' ? 'Laki-laki' : 'Perempuan',
      studentCount: group.length,
      gradedCount: gradedGroup.length,
      average: avg,
      passRate:
        gradedGroup.length > 0 ? roundOne((passed / gradedGroup.length) * 100) : null,
      attendancePct: attAvg,
    };
  });

  // Attendance brackets vs score
  const bracketDefs: Array<{
    id: AttendanceBracketRow['id'];
    label: string;
    rangeLabel: string;
    match: (pct: number) => boolean;
  }> = [
    {
      id: 'perfect',
      label: 'Kehadiran Penuh',
      rangeLabel: '100%',
      match: (pct) => pct >= 100,
    },
    {
      id: 'high',
      label: 'Kehadiran Baik',
      rangeLabel: '95% – 99.9%',
      match: (pct) => pct >= 95 && pct < 100,
    },
    {
      id: 'attention',
      label: 'Perlu Perhatian',
      rangeLabel: '< 95%',
      match: (pct) => pct < 95,
    },
  ];
  const attendanceBrackets: AttendanceBracketRow[] = bracketDefs.map((b) => {
    const group = corrPairs.filter((r) => b.match(r.attendancePct as number));
    const avg =
      group.length > 0
        ? roundOne(
            group.reduce((acc, r) => acc + (r.averageScore as number), 0) / group.length,
          )
        : null;
    const passed = group.filter((r) => r.isPassed === true).length;
    return {
      id: b.id,
      label: b.label,
      rangeLabel: b.rangeLabel,
      studentCount: group.length,
      averageScore: avg,
      passRate: group.length > 0 ? roundOne((passed / group.length) * 100) : null,
    };
  });

  return {
    scopeMode,
    accessibleSubjects,
    accessibleRombels,
    activeSubjects,
    activeRombels,
    kkm,

    totalStudentsInScope: studentsInScope.length,
    gradedStudentsCount,
    ungradedStudentsCount,
    totalExpectedEntries,
    totalGradedEntries,
    completionRate,

    meanScore,
    medianScore,
    q1Score,
    q3Score,
    minScore,
    maxScore,
    stdDevScore,
    deltaFromKkm,

    passedEntriesCount,
    remedialEntriesCount,
    passRate,
    remedialStudentsCount: remedialStudents.length,
    enrichmentStudentsCount,

    attendanceRatePct,
    avgNilaiKehadiran,
    totalSakit,
    totalIjin,
    totalAlfa,
    attendanceScoreCorrelation,

    predikatDistribution,
    scoreHistogram,
    componentBreakdown,
    strongestComponent,
    weakestComponent,
    competencyMastery,
    subjectBreakdown,
    rombelBreakdown,
    genderBreakdown,
    attendanceBrackets,

    studentRows,
    remedialStudents,
    topStudents,
  };
}

/**
 * Generates a UTF-8 CSV report string for the active analytics view.
 */
export function buildAnalyticsCsv(
  report: AnalyticsReport,
  schoolName: string,
  academicYear: string,
  semester: Semester,
): string {
  const lines: string[] = [
    `Laporan Analisis Nilai - ${schoolName}`,
    `Tahun Ajaran,${academicYear},Semester,${semester},KKM,${report.kkm}`,
    `Mode Akses,${report.scopeMode === 'admin' ? 'Admin (Seluruh Nilai)' : report.scopeMode === 'teacher' ? 'Guru (Mapel Tanggung Jawab)' : 'Lokal'}`,
    `Rata-rata,${report.meanScore ?? '-'},Median,${report.medianScore ?? '-'},Min,${report.minScore ?? '-'},Maks,${report.maxScore ?? '-'},Std Dev,${report.stdDevScore ?? '-'},Ketuntasan (%),${report.passRate ?? '-'}`,
    '',
    'Ringkasan per Mata Pelajaran',
    'Kode,Mata Pelajaran,Guru,Dinilai,Total,Rata-rata,Median,Min,Maks,Std Dev,Tuntas,Remedial,Ketuntasan (%)',
    ...report.subjectBreakdown.map((row) =>
      [
        row.code,
        `"${row.name.replace(/"/g, '""')}"`,
        `"${row.teacherName.replace(/"/g, '""')}"`,
        row.gradedCount,
        row.totalStudents,
        row.average ?? '',
        row.median ?? '',
        row.min ?? '',
        row.max ?? '',
        row.stdDev ?? '',
        row.passedCount,
        row.remedialCount,
        row.passRate ?? '',
      ].join(','),
    ),
    '',
    'Daftar Analisis Siswa',
    'Peringkat,NIS,Nama Siswa,JK,Rombel,Mapel Dinilai,Kehadiran (%),Formatif,Sumatif,SAS,Nilai Akhir,Predikat,Status,Catatan Remedial',
    ...report.topStudents.map((row, idx) =>
      [
        idx + 1,
        row.student.nis,
        `"${row.student.name.replace(/"/g, '""')}"`,
        row.student.gender,
        row.student.rombel,
        `${row.gradedSubjects}/${row.expectedSubjects}`,
        row.attendancePct ?? '',
        row.avgFormatif ?? '',
        row.avgSumatif ?? '',
        row.avgSas ?? '',
        row.averageScore ?? '',
        row.predikat.kode,
        row.isPassed ? 'Tuntas' : 'Perlu Remedial',
        `"${row.remedialSubjectNames.join('; ').replace(/"/g, '""')}"`,
      ].join(','),
    ),
  ];

  return lines.join('\n');
}
