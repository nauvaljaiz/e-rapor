import type {
  AssignmentLearningPlan,
  ClassAttendanceSession,
  GradeLevel,
  GradingConfig,
  PredikatInfo,
  RombelId,
  SchoolMemberRecord,
  Semester,
  Student,
  StudentRaporNote,
  StudentSubjectGrade,
  SubjectAttendanceSession,
  SubjectGroup,
  SubjectInfo,
  TeachingAssignment,
  TeachingSchedule,
} from '../types/rapor';
import { XLSX } from './xlsxLibrary';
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
import { resolveSubjectsForRombelWithPlans } from './teachingAssignments';

export interface AnalyticsScopeParams {
  students: Student[];
  subjects: SubjectInfo[];
  grades: Record<string, StudentSubjectGrade>;
  config?: GradingConfig;
  academicYear?: string;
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
  // Optional extended workspace datasets for deeper school-wide analytics
  notes?: Record<string, StudentRaporNote>;
  attendanceLogs?: Record<string, ClassAttendanceSession>;
  subjectAttendanceSessions?: Record<string, SubjectAttendanceSession>;
  teachingAssignments?: Record<string, TeachingAssignment>;
  learningPlans?: Record<string, AssignmentLearningPlan>;
  schedules?: Record<string, TeachingSchedule>;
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
  group: SubjectGroup;
  kkm: number;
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

export interface KktpMasteryItem {
  key: string;
  subjectId: string;
  subjectName: string;
  tpCode: string;
  kktpIndex: number;
  kktpCode: string;
  label: string;
  average: number | null;
  min: number | null;
  max: number | null;
  gradedCount: number;
  passedCount: number;
  remedialCount: number;
  passRate: number | null;
}

export interface SubjectGroupAnalyticsRow {
  group: SubjectGroup;
  subjectCount: number;
  expectedEntries: number;
  gradedEntries: number;
  completionRate: number;
  average: number | null;
  passRate: number | null;
  remedialEntries: number;
}

export interface AdvancedScoreStats {
  p10: number | null;
  q1: number | null;
  median: number | null;
  q3: number | null;
  p90: number | null;
  iqr: number | null;
  range: number | null;
  cvPct: number | null;
  skewness: number | null;
  skewnessLabel: string;
}

export interface MonthlyAttendancePoint {
  monthKey: string; // YYYY-MM
  label: string; // e.g. "Agu 26"
  sessionCount: number;
  hadirCount: number;
  sakitCount: number;
  ijinCount: number;
  alfaCount: number;
  totalRecords: number;
  attendanceRatePct: number | null;
}

export interface WeekdayAttendancePoint {
  day: 1 | 2 | 3 | 4 | 5 | 6;
  label: string;
  shortLabel: string;
  sessionCount: number;
  hadirCount: number;
  sakitCount: number;
  ijinCount: number;
  alfaCount: number;
  attendanceRatePct: number | null;
}

export interface DailyAttendanceAnalytics {
  totalClassSessions: number;
  totalSubjectSessions: number;
  lockedSubjectSessions: number;
  submittedSubjectSessions: number;
  draftSubjectSessions: number;
  monthlyTrend: MonthlyAttendancePoint[];
  weekdayPattern: WeekdayAttendancePoint[];
  highestAbsenceWeekday: WeekdayAttendancePoint | null;
  chronicAbsentCount: number;
}

export interface TeacherAnalyticsRow {
  teacherKey: string;
  teacherUid: string;
  teacherName: string;
  assignmentCount: number;
  subjectCount: number;
  rombelCount: number;
  totalJpPerWeek: number;
  expectedEntries: number;
  gradedEntries: number;
  completionRate: number;
  averageScore: number | null;
  passRate: number | null;
  remedialEntries: number;
  tpCount: number;
  kktpCount: number;
  resourceCount: number;
  planReadinessPct: number;
  subjectAttendanceCount: number;
}

export interface AssignmentReadinessRow {
  assignmentId: string;
  teacherUid: string;
  teacherName: string;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  rombel: RombelId;
  jpPerWeek: number;
  expectedEntries: number;
  gradedEntries: number;
  completionRate: number;
  averageScore: number | null;
  passRate: number | null;
  tpCount: number;
  kktpCount: number;
  resourceCount: number;
  hasLearningPlan: boolean;
  subjectAttendanceCount: number;
}

export interface RombelReadinessRow {
  rombel: RombelId;
  totalStudents: number;
  gradesCompleteCount: number;
  notesFilledCount: number;
  ekskulFilledCount: number;
  readyForPrintCount: number;
  readinessPct: number;
}

export interface ExtracurricularAnalyticsRow {
  name: string;
  participantCount: number;
  sangatBaikCount: number;
  baikCount: number;
  cukupCount: number;
  averageAcademicScore: number | null;
  passRate: number | null;
}

export interface RaporReadinessSummary {
  totalStudents: number;
  gradesCompleteCount: number;
  notesFilledCount: number;
  ekskulFilledCount: number;
  readyForPrintCount: number;
  overallReadinessPct: number;
  byRombel: RombelReadinessRow[];
  extracurricularBreakdown: ExtracurricularAnalyticsRow[];
  withEkskulAvgScore: number | null;
  withoutEkskulAvgScore: number | null;
}

export interface KkmSimulationSubjectDelta {
  subjectId: string;
  code: string;
  name: string;
  baselineKkm: number;
  baselinePassRate: number | null;
  simulatedPassRate: number | null;
  deltaPassRate: number | null;
}

export interface KkmSimulationRombelDelta {
  rombel: RombelId;
  baselinePassRate: number | null;
  simulatedPassRate: number | null;
  deltaPassRate: number | null;
}

export interface KkmSimulationResult {
  simulatedKkm: number;
  baselineKkm: number;
  totalGradedEntries: number;
  baselinePassedEntries: number;
  simulatedPassedEntries: number;
  newlyPassedEntries: number;
  newlyRemedialEntries: number;
  baselinePassRate: number | null;
  simulatedPassRate: number | null;
  passRateDelta: number | null;
  baselineRemedialStudents: number;
  simulatedRemedialStudents: number;
  studentDelta: number;
  bySubject: KkmSimulationSubjectDelta[];
  byRombel: KkmSimulationRombelDelta[];
}

export interface GradedEntrySnapshot {
  studentId: string;
  rombel: RombelId;
  subjectId: string;
  score: number;
  subjectKkm: number;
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

export type StudentRiskLevel = 'high' | 'medium' | 'stable' | 'enrichment' | 'ungraded';

export interface StudentSubjectDetailScore {
  subjectId: string;
  code: string;
  name: string;
  score: number | null;
  kkm: number;
  isPassed: boolean | null;
  formatif: number | null;
  sumatif: number | null;
  sas: number | null;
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
  riskLevel: StudentRiskLevel;
  riskReasons: string[];
  previousSemesterScore: number | null;
  semesterDelta: number | null;
  formatifToSasDelta: number | null;
  subjectDetails: StudentSubjectDetailScore[];
  hasCatatanWali: boolean;
  catatanWali: string;
  ekstrakurikuler: string;
  predikatEkskul: string;
  isRaporReady: boolean;
  isChronicAbsent: boolean;
}

export interface GradeLevelAnalyticsRow {
  gradeLevel: GradeLevel;
  label: string;
  rombelCount: number;
  totalStudents: number;
  gradedEntries: number;
  expectedEntries: number;
  completionRate: number;
  average: number | null;
  median: number | null;
  passRate: number | null;
  remedialEntries: number;
  attendancePct: number | null;
}

export interface SubjectRombelMatrixCell {
  rombel: RombelId;
  subjectId: string;
  average: number | null;
  passRate: number | null;
  gradedCount: number;
  totalCount: number;
  kkm: number;
  isAssigned: boolean;
}

export interface SemesterComparisonSummary {
  currentSemester: Semester;
  otherSemester: Semester;
  hasOtherSemesterData: boolean;
  otherMeanScore: number | null;
  meanDelta: number | null;
  otherPassRate: number | null;
  passRateDelta: number | null;
  otherAttendancePct: number | null;
  attendanceDelta: number | null;
  otherGradedEntries: number;
  improvedStudentsCount: number;
  stableStudentsCount: number;
  declinedStudentsCount: number;
  topImprovers: Array<{ studentId: string; name: string; rombel: RombelId; prev: number; curr: number; delta: number }>;
  sharpDecliners: Array<{ studentId: string; name: string; rombel: RombelId; prev: number; curr: number; delta: number }>;
}

export interface AssessmentConsistencySummary {
  avgFormatif: number | null;
  avgSumatif: number | null;
  avgSas: number | null;
  formatifVsSasGap: number | null;
  sasDropStudentsCount: number; // Formatif >= KKM but SAS dropped >= 12 points
  sasBoostStudentsCount: number; // SAS >= Formatif + 10 points
  consistentStudentsCount: number;
}

export interface RiskDistributionItem {
  level: Exclude<StudentRiskLevel, 'ungraded'>;
  label: string;
  description: string;
  count: number;
  percentage: number;
}

export interface AnalyticsInsightItem {
  id: string;
  tone: 'rose' | 'amber' | 'sky' | 'emerald';
  category: string;
  title: string;
  detail: string;
  actionHint?: string;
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
  gradeLevelBreakdown: GradeLevelAnalyticsRow[];
  subjectRombelMatrix: Record<RombelId, Record<string, SubjectRombelMatrixCell>>;
  genderBreakdown: GenderAnalyticsRow[];
  attendanceBrackets: AttendanceBracketRow[];

  // Deep Diagnostics & Comparisons
  advancedStats: AdvancedScoreStats;
  kktpMastery: KktpMasteryItem[];
  subjectGroupBreakdown: SubjectGroupAnalyticsRow[];
  dailyAttendance: DailyAttendanceAnalytics;
  teacherPerformance: TeacherAnalyticsRow[];
  assignmentReadiness: AssignmentReadinessRow[];
  raporReadiness: RaporReadinessSummary;
  semesterComparison: SemesterComparisonSummary;
  assessmentConsistency: AssessmentConsistencySummary;
  riskDistribution: RiskDistributionItem[];
  insights: AnalyticsInsightItem[];
  entryScores: GradedEntrySnapshot[];

  // Student lists
  studentRows: StudentAnalyticsRow[];
  remedialStudents: StudentAnalyticsRow[];
  highRiskStudents: StudentAnalyticsRow[];
  chronicAbsentStudents: StudentAnalyticsRow[];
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

const MONTH_SHORT_ID = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
] as const;

const WEEKDAY_META: Array<{ day: 1 | 2 | 3 | 4 | 5 | 6; label: string; shortLabel: string }> = [
  { day: 1, label: 'Senin', shortLabel: 'Sen' },
  { day: 2, label: 'Selasa', shortLabel: 'Sel' },
  { day: 3, label: 'Rabu', shortLabel: 'Rab' },
  { day: 4, label: 'Kamis', shortLabel: 'Kam' },
  { day: 5, label: 'Jumat', shortLabel: 'Jum' },
  { day: 6, label: 'Sabtu', shortLabel: 'Sab' },
];

function parseIsoDateLocal(isoDate: string): { year: number; month: number; day: number; isoWeekday: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((isoDate || '').trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const dt = new Date(year, month - 1, day);
  if (dt.getFullYear() !== year || dt.getMonth() !== month - 1 || dt.getDate() !== day) return null;
  const jsDay = dt.getDay(); // 0=Sun .. 6=Sat
  const isoWeekday = jsDay === 0 ? 7 : jsDay;
  return { year, month, day, isoWeekday };
}

function computeSkewness(values: number[], mean: number, stdDev: number | null): number | null {
  if (values.length < 3 || stdDev === null || stdDev === 0) return null;
  const n = values.length;
  const m3 = values.reduce((acc, v) => acc + ((v - mean) / stdDev) ** 3, 0) / n;
  return Math.round(m3 * 100) / 100;
}

function getSkewnessLabel(skewness: number | null): string {
  if (skewness === null) return 'Belum cukup data untuk analisis kemencengan';
  if (skewness <= -0.5) return 'Condong Tinggi — mayoritas nilai berada di atas rata-rata';
  if (skewness >= 0.5) return 'Condong Rendah — terdapat kelompok nilai di bawah rata-rata';
  return 'Simetris / Seimbang — sebaran nilai merata di sekitar rata-rata';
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
  const effectiveAdmin = isAdmin;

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

  const hasPlans =
    Boolean(params.teachingAssignments && Object.keys(params.teachingAssignments).length > 0) &&
    Boolean(params.learningPlans && Object.keys(params.learningPlans).length > 0);
  const resolvedSubjectsByRombel = new Map<RombelId, Map<string, SubjectInfo>>();
  if (hasPlans) {
    for (const r of activeRombels) {
      const list = resolveSubjectsForRombelWithPlans({
        subjects: activeSubjects,
        rombel: r,
        academicYear: params.academicYear || '',
        semester: params.semester,
        assignments: params.teachingAssignments,
        learningPlans: params.learningPlans,
      });
      resolvedSubjectsByRombel.set(r, new Map(list.map((s) => [s.id, s])));
    }
  }

  for (const student of studentsInScope) {
    const stuEntries: EvaluatedEntry[] = [];
    const rombelResolvedMap = resolvedSubjectsByRombel.get(student.rombel);
    for (const subject of activeSubjects) {
      // Only include pairs where this subject is taught in this student's rombel
      const assignedToRombel = isSubjectAssignedToRombel(
        subject.id,
        student.rombel,
        activeSubjects,
      );
      if (!assignedToRombel) continue;

      const baseResolvedSubject = resolveSubjectForRombel(subject, student.rombel);
      const planResolvedSubject = rombelResolvedMap?.get(subject.id);
      const resolvedSubject = planResolvedSubject?.gradingMethodConfig
        ? {
            ...baseResolvedSubject,
            gradingMethodConfig: planResolvedSubject.gradingMethodConfig,
          }
        : baseResolvedSubject;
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

  // Competency mastery per TP / SLM / SAS & granular KKTP indicators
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

  const kktpAccumulator = new Map<
    string,
    {
      key: string;
      subjectId: string;
      subjectName: string;
      tpCode: string;
      kktpIndex: number;
      kktpCode: string;
      label: string;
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
        const kktpVals = getKktpScoresForTp(e.record, tpKey, kktpCount);
        val = calculateAverage(kktpVals);
        const kktpLabels = e.resolvedSubject.tpKktpLabels?.[tpKey] || [];
        kktpVals.forEach((kv, kIdx) => {
          const kKey = `${e.subject.id}__${tpKey}__k${kIdx + 1}`;
          if (!kktpAccumulator.has(kKey)) {
            kktpAccumulator.set(kKey, {
              key: kKey,
              subjectId: e.subject.id,
              subjectName: e.subject.shortName || e.subject.name,
              tpCode: tpKey.toUpperCase(),
              kktpIndex: kIdx + 1,
              kktpCode: `KKTP ${kIdx + 1}`,
              label:
                (kktpLabels[kIdx] || '').trim() ||
                `${tpKey.toUpperCase()} — Indikator KKTP ${kIdx + 1}`,
              kkm: entryKkm,
              scores: [],
            });
          }
          if (kv !== null) {
            kktpAccumulator.get(kKey)!.scores.push(kv);
          }
        });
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

  const kktpMastery: KktpMasteryItem[] = Array.from(kktpAccumulator.values()).map((acc) => {
    const count = acc.scores.length;
    const avg =
      count > 0 ? roundOne(acc.scores.reduce((a, b) => a + b, 0) / count) : null;
    const passed = acc.scores.filter((s) => s >= acc.kkm).length;
    return {
      key: acc.key,
      subjectId: acc.subjectId,
      subjectName: acc.subjectName,
      tpCode: acc.tpCode,
      kktpIndex: acc.kktpIndex,
      kktpCode: acc.kktpCode,
      label: acc.label,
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
      group: sub.group || 'Wajib',
      kkm: subKkm,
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

  // Per-subject-group breakdown (Wajib, Muatan Lokal, Pilihan, P5, Ekstrakurikuler)
  const subjectGroupsPresent = Array.from(
    new Set(activeSubjects.map((s) => s.group || 'Wajib')),
  ) as SubjectGroup[];
  const subjectGroupBreakdown: SubjectGroupAnalyticsRow[] = subjectGroupsPresent.map((grp) => {
    const grpSubjects = activeSubjects.filter((s) => (s.group || 'Wajib') === grp);
    const grpSubIds = new Set(grpSubjects.map((s) => s.id));
    const grpEntries = entries.filter((e) => grpSubIds.has(e.subject.id));
    const grpGraded = grpEntries.filter((e) => e.summary.nilaiRapor !== null);
    const scores = grpGraded.map((e) => e.summary.nilaiRapor as number);
    const passed = grpGraded.filter(
      (e) => (e.summary.nilaiRapor as number) >= resolveSubjectKkm(e.subject, config.kkm),
    ).length;
    return {
      group: grp,
      subjectCount: grpSubjects.length,
      expectedEntries: grpEntries.length,
      gradedEntries: grpGraded.length,
      completionRate:
        grpEntries.length > 0 ? roundOne((grpGraded.length / grpEntries.length) * 100) : 0,
      average:
        scores.length > 0 ? roundOne(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
      passRate: scores.length > 0 ? roundOne((passed / scores.length) * 100) : null,
      remedialEntries: scores.length - passed,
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

  // Per-grade-level breakdown (Kelas 1..6)
  const gradeLevelList = Array.from(
    new Set(activeRombels.map((r) => (Number(r.charAt(0)) || 1) as GradeLevel)),
  ).sort((a, b) => a - b);

  const gradeLevelBreakdown: GradeLevelAnalyticsRow[] = gradeLevelList.map((lvl) => {
    const lvlRombels = activeRombels.filter((r) => (Number(r.charAt(0)) || 1) === lvl);
    const lvlRombelSet = new Set(lvlRombels);
    const lvlEntries = entries.filter((e) => lvlRombelSet.has(e.student.rombel));
    const lvlGraded = lvlEntries.filter((e) => e.summary.nilaiRapor !== null);
    const scores = lvlGraded.map((e) => e.summary.nilaiRapor as number).sort((a, b) => a - b);
    const avg =
      scores.length > 0 ? roundOne(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
    const passed = lvlGraded.filter(
      (e) => (e.summary.nilaiRapor as number) >= resolveSubjectKkm(e.subject, config.kkm),
    ).length;
    const attSource = lvlGraded.length > 0 ? lvlGraded : lvlEntries;
    const attPct =
      attSource.length > 0
        ? roundOne(
            (attSource.reduce((acc, e) => acc + e.summary.hadir, 0) /
              (attSource.length * hariEfektif)) *
              100,
          )
        : null;
    return {
      gradeLevel: lvl,
      label: `Kelas ${lvl}`,
      rombelCount: lvlRombels.length,
      totalStudents: studentsInScope.filter((s) => lvlRombelSet.has(s.rombel)).length,
      gradedEntries: lvlGraded.length,
      expectedEntries: lvlEntries.length,
      completionRate:
        lvlEntries.length > 0 ? roundOne((lvlGraded.length / lvlEntries.length) * 100) : 0,
      average: avg,
      median: computePercentile(scores, 0.5),
      passRate: scores.length > 0 ? roundOne((passed / scores.length) * 100) : null,
      remedialEntries: scores.length - passed,
      attendancePct: attPct,
    };
  });

  // Rombel × Subject Heatmap Matrix
  const subjectRombelMatrix: Record<RombelId, Record<string, SubjectRombelMatrixCell>> = {};
  for (const rombel of activeRombels) {
    subjectRombelMatrix[rombel] = {};
    const rombelEntriesAll = entriesByRombel.get(rombel) || [];
    for (const sub of activeSubjects) {
      const subKkm = resolveSubjectKkm(sub, config.kkm);
      const assigned = isSubjectAssignedToRombel(sub.id, rombel, activeSubjects);
      const cellEntries = rombelEntriesAll.filter((e) => e.subject.id === sub.id);
      const cellGraded = cellEntries.filter((e) => e.summary.nilaiRapor !== null);
      const scores = cellGraded.map((e) => e.summary.nilaiRapor as number);
      const avg =
        scores.length > 0 ? roundOne(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
      const passed = scores.filter((sc) => sc >= subKkm).length;
      subjectRombelMatrix[rombel][sub.id] = {
        rombel,
        subjectId: sub.id,
        average: avg,
        passRate: scores.length > 0 ? roundOne((passed / scores.length) * 100) : null,
        gradedCount: cellGraded.length,
        totalCount: cellEntries.length,
        kkm: subKkm,
        isAssigned: assigned,
      };
    }
  }

  // Other-semester comparison (Semester 1 <-> Semester 2) on exact same scoped students & subjects
  const otherSemester: Semester = params.semester === '1' ? '2' : '1';
  const otherScoresByStudent = new Map<string, number[]>();
  const otherAllScores: number[] = [];
  let otherPassedEntries = 0;
  let otherHadirSum = 0;
  let otherAttCount = 0;

  for (const student of studentsInScope) {
    for (const subject of activeSubjects) {
      if (!isSubjectAssignedToRombel(subject.id, student.rombel, activeSubjects)) continue;
      const otherKey = `${otherSemester}_${student.rombel}_${subject.id}_${student.id}`;
      const otherRec = params.grades[otherKey];
      if (!otherRec) continue;
      const resolvedSub = resolveSubjectForRombel(subject, student.rombel);
      const otherSum = computeGradeSummary(student.name, resolvedSub, otherRec, config);
      if (otherSum.nilaiRapor !== null) {
        otherAllScores.push(otherSum.nilaiRapor);
        if (otherSum.nilaiRapor >= resolveSubjectKkm(subject, config.kkm)) {
          otherPassedEntries++;
        }
        const arr = otherScoresByStudent.get(student.id) || [];
        arr.push(otherSum.nilaiRapor);
        otherScoresByStudent.set(student.id, arr);
        otherHadirSum += otherSum.hadir;
        otherAttCount++;
      }
    }
  }

  const otherMeanScore =
    otherAllScores.length > 0
      ? roundOne(otherAllScores.reduce((a, b) => a + b, 0) / otherAllScores.length)
      : null;
  const otherPassRate =
    otherAllScores.length > 0 ? roundOne((otherPassedEntries / otherAllScores.length) * 100) : null;
  const otherAttendancePct =
    otherAttCount > 0 ? roundOne((otherHadirSum / (otherAttCount * hariEfektif)) * 100) : null;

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

    const attSource = stuGraded.length > 0 ? stuGraded : stuEntries;
    let attendancePct: number | null = null;
    let totalSakit = 0;
    let totalIjin = 0;
    let totalAlfa = 0;
    if (attSource.length > 0) {
      const avgHadir =
        attSource.reduce((acc, e) => acc + e.summary.hadir, 0) / attSource.length;
      attendancePct = roundOne((avgHadir / hariEfektif) * 100);
      totalSakit = Math.max(...attSource.map((e) => e.record.attendance.sakit));
      totalIjin = Math.max(...attSource.map((e) => e.record.attendance.ijin));
      totalAlfa = Math.max(...attSource.map((e) => e.record.attendance.alfa));
    }

    const remedialSubjectNames = stuGraded
      .filter((e) => (e.summary.nilaiRapor as number) < resolveSubjectKkm(e.subject, config.kkm))
      .map((e) => e.subject.shortName || e.subject.name);

    let weakestSubject: { name: string; score: number } | null = null;
    let strongestSubject: { name: string; score: number } | null = null;
    const subjectDetails: StudentSubjectDetailScore[] = stuEntries.map((e) => {
      const sc = e.summary.nilaiRapor;
      const subKkm = resolveSubjectKkm(e.subject, config.kkm);
      const subName = e.subject.shortName || e.subject.name;
      if (sc !== null) {
        if (!weakestSubject || sc < weakestSubject.score) {
          weakestSubject = { name: subName, score: sc };
        }
        if (!strongestSubject || sc > strongestSubject.score) {
          strongestSubject = { name: subName, score: sc };
        }
      }
      return {
        subjectId: e.subject.id,
        code: e.subject.code,
        name: e.subject.name,
        score: sc,
        kkm: subKkm,
        isPassed: sc !== null ? sc >= subKkm : null,
        formatif: e.summary.rataFormatif,
        sumatif: e.summary.rataSumatif,
        sas: e.summary.sas,
      };
    });

    const roundedAvgForPredikat = averageScore !== null ? Math.round(averageScore) : null;
    const isPassed =
      averageScore !== null
        ? stuGraded.length > 0
          ? remedialSubjectNames.length === 0
          : averageScore >= kkm
        : null;

    // Cross-semester delta for this student
    const otherStuScores = otherScoresByStudent.get(student.id) || [];
    const previousSemesterScore =
      otherStuScores.length > 0
        ? roundOne(otherStuScores.reduce((a, b) => a + b, 0) / otherStuScores.length)
        : null;
    const semesterDelta =
      averageScore !== null && previousSemesterScore !== null
        ? roundOne(averageScore - previousSemesterScore)
        : null;

    const formatifToSasDelta =
      avgFormatif !== null && avgSas !== null ? roundOne(avgSas - avgFormatif) : null;

    // Early-warning risk classification
    const riskReasons: string[] = [];
    let riskLevel: StudentRiskLevel = 'ungraded';
    if (averageScore !== null) {
      if (remedialSubjectNames.length >= 2) {
        riskReasons.push(`${remedialSubjectNames.length} mapel di bawah KKM`);
      } else if (remedialSubjectNames.length === 1) {
        riskReasons.push(`1 mapel remedial (${remedialSubjectNames[0]})`);
      }
      if (averageScore < kkm - 10) {
        riskReasons.push(`Rata-rata jauh di bawah KKM (${averageScore} vs ${kkm})`);
      }
      if (attendancePct !== null && attendancePct < 90) {
        riskReasons.push(`Kehadiran rendah (${attendancePct}%)`);
      }
      if (totalAlfa >= 3) {
        riskReasons.push(`Tanpa keterangan (Alfa) ${totalAlfa} hari`);
      }
      if (formatifToSasDelta !== null && formatifToSasDelta <= -12) {
        riskReasons.push(`Anjlok saat SAS (${formatifToSasDelta} poin vs Formatif)`);
      }
      if (semesterDelta !== null && semesterDelta <= -8) {
        riskReasons.push(`Turun ${Math.abs(semesterDelta)} poin dibanding Sem ${otherSemester}`);
      }

      const isHighRisk =
        remedialSubjectNames.length >= 2 ||
        averageScore < kkm - 10 ||
        (isPassed === false && attendancePct !== null && attendancePct < 90) ||
        totalAlfa >= 5;
      if (isHighRisk) {
        riskLevel = 'high';
      } else if (
        isPassed === false ||
        remedialSubjectNames.length > 0 ||
        (formatifToSasDelta !== null && formatifToSasDelta <= -15)
      ) {
        riskLevel = 'medium';
      } else if (averageScore >= 90 && isPassed === true) {
        riskLevel = 'enrichment';
      } else {
        riskLevel = 'stable';
      }
    }

    const noteRecord = params.notes?.[`${params.semester}_${student.id}`];
    const catatanWali = (noteRecord?.catatanWali || '').trim();
    const ekstrakurikuler = (noteRecord?.ekstrakurikuler || '').trim();
    const predikatEkskul = (noteRecord?.predikatEkskul || '').trim();
    const hasCatatanWali = catatanWali.length > 0;
    const isRaporReady =
      stuEntries.length > 0 && stuGraded.length === stuEntries.length && hasCatatanWali;
    const isChronicAbsent =
      totalAlfa >= 3 || (attendancePct !== null && attendancePct < 88);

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
      riskLevel,
      riskReasons,
      previousSemesterScore,
      semesterDelta,
      formatifToSasDelta,
      subjectDetails,
      hasCatatanWali,
      catatanWali,
      ekstrakurikuler,
      predikatEkskul,
      isRaporReady,
      isChronicAbsent,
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

  const highRiskStudents = studentRows
    .filter((r) => r.riskLevel === 'high' || r.riskLevel === 'medium')
    .sort((a, b) => {
      const rank = (lvl: StudentRiskLevel) => (lvl === 'high' ? 0 : lvl === 'medium' ? 1 : 2);
      const diff = rank(a.riskLevel) - rank(b.riskLevel);
      if (diff !== 0) return diff;
      return (a.averageScore ?? 0) - (b.averageScore ?? 0);
    });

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

  // Semester comparison movers
  const deltaPairs = studentRows.filter(
    (r) => r.averageScore !== null && r.previousSemesterScore !== null && r.semesterDelta !== null,
  );
  const improvedStudentsCount = deltaPairs.filter((r) => (r.semesterDelta ?? 0) >= 2).length;
  const declinedStudentsCount = deltaPairs.filter((r) => (r.semesterDelta ?? 0) <= -2).length;
  const stableStudentsCount = deltaPairs.length - improvedStudentsCount - declinedStudentsCount;

  const topImprovers = [...deltaPairs]
    .filter((r) => (r.semesterDelta ?? 0) > 0)
    .sort((a, b) => (b.semesterDelta ?? 0) - (a.semesterDelta ?? 0))
    .slice(0, 5)
    .map((r) => ({
      studentId: r.student.id,
      name: r.student.name,
      rombel: r.student.rombel,
      prev: r.previousSemesterScore as number,
      curr: r.averageScore as number,
      delta: r.semesterDelta as number,
    }));

  const sharpDecliners = [...deltaPairs]
    .filter((r) => (r.semesterDelta ?? 0) < 0)
    .sort((a, b) => (a.semesterDelta ?? 0) - (b.semesterDelta ?? 0))
    .slice(0, 5)
    .map((r) => ({
      studentId: r.student.id,
      name: r.student.name,
      rombel: r.student.rombel,
      prev: r.previousSemesterScore as number,
      curr: r.averageScore as number,
      delta: r.semesterDelta as number,
    }));

  const semesterComparison: SemesterComparisonSummary = {
    currentSemester: params.semester,
    otherSemester,
    hasOtherSemesterData: otherAllScores.length > 0,
    otherMeanScore,
    meanDelta:
      meanScore !== null && otherMeanScore !== null ? roundOne(meanScore - otherMeanScore) : null,
    otherPassRate,
    passRateDelta:
      passRate !== null && otherPassRate !== null ? roundOne(passRate - otherPassRate) : null,
    otherAttendancePct,
    attendanceDelta:
      attendanceRatePct !== null && otherAttendancePct !== null
        ? roundOne(attendanceRatePct - otherAttendancePct)
        : null,
    otherGradedEntries: otherAllScores.length,
    improvedStudentsCount,
    stableStudentsCount,
    declinedStudentsCount,
    topImprovers,
    sharpDecliners,
  };

  // Assessment consistency (Formatif vs Sumatif vs SAS)
  const formComp = componentBreakdown.find((c) => c.id === 'formatif')?.average ?? null;
  const sumComp = componentBreakdown.find((c) => c.id === 'sumatif')?.average ?? null;
  const sasComp = componentBreakdown.find((c) => c.id === 'sas')?.average ?? null;
  const pairedFormatifSas = studentRows.filter(
    (r) => r.avgFormatif !== null && r.avgSas !== null,
  );
  const sasDropStudentsCount = pairedFormatifSas.filter(
    (r) => (r.avgFormatif as number) >= kkm && (r.formatifToSasDelta ?? 0) <= -12,
  ).length;
  const sasBoostStudentsCount = pairedFormatifSas.filter(
    (r) => (r.formatifToSasDelta ?? 0) >= 10,
  ).length;
  const consistentStudentsCount = Math.max(
    0,
    pairedFormatifSas.length - sasDropStudentsCount - sasBoostStudentsCount,
  );

  const assessmentConsistency: AssessmentConsistencySummary = {
    avgFormatif: formComp,
    avgSumatif: sumComp,
    avgSas: sasComp,
    formatifVsSasGap:
      formComp !== null && sasComp !== null ? roundOne(sasComp - formComp) : null,
    sasDropStudentsCount,
    sasBoostStudentsCount,
    consistentStudentsCount,
  };

  // Risk tier distribution across graded students
  const riskDefs: Array<{
    level: Exclude<StudentRiskLevel, 'ungraded'>;
    label: string;
    description: string;
  }> = [
    {
      level: 'high',
      label: 'Risiko Tinggi',
      description: '≥ 2 mapel remedial, nilai < KKM-10, atau kehadiran rendah',
    },
    {
      level: 'medium',
      label: 'Perlu Bimbingan',
      description: '1 mapel remedial atau penurunan tajam di SAS',
    },
    {
      level: 'stable',
      label: 'Tuntas Stabil',
      description: 'Seluruh mapel tuntas (KKM – 89)',
    },
    {
      level: 'enrichment',
      label: 'Pengayaan (Unggul)',
      description: 'Rata-rata ≥ 90 & seluruh mapel tuntas',
    },
  ];
  const riskDistribution: RiskDistributionItem[] = riskDefs.map((def) => {
    const count = studentRows.filter((r) => r.riskLevel === def.level).length;
    return {
      ...def,
      count,
      percentage: gradedStudentsCount > 0 ? roundOne((count / gradedStudentsCount) * 100) : 0,
    };
  });

  // Automated Actionable Insights
  const insights: AnalyticsInsightItem[] = [];
  const highRiskOnlyCount = studentRows.filter((r) => r.riskLevel === 'high').length;
  if (highRiskOnlyCount > 0) {
    insights.push({
      id: 'insight-high-risk',
      tone: 'rose',
      category: 'Deteksi Dini',
      title: `${highRiskOnlyCount} siswa masuk kategori Risiko Tinggi`,
      detail: `Memiliki ≥ 2 mapel di bawah KKM, nilai jauh di bawah KKM, atau ketidakhadiran tinggi. Prioritaskan pendampingan intensif bersama wali kelas.`,
      actionHint: 'Buka tab Analisis Siswa → filter Risiko Tinggi',
    });
  }

  const weakSubjects = subjectBreakdown
    .filter((s) => s.passRate !== null && s.passRate < 75)
    .sort((a, b) => (a.passRate ?? 100) - (b.passRate ?? 100));
  if (weakSubjects.length > 0) {
    const worst = weakSubjects[0];
    insights.push({
      id: 'insight-weak-subject',
      tone: 'amber',
      category: 'Mata Pelajaran',
      title: `${worst.name} memiliki ketuntasan terendah (${worst.passRate}%)`,
      detail: `Rata-rata ${worst.average} dengan ${worst.remedialCount} entri perlu remedial dari ${worst.gradedCount} siswa yang dinilai.`,
      actionHint: 'Tinjau TP/SLM terendah pada tab Kompetensi',
    });
  }

  const weakCompetencies = competencyMastery
    .filter((c) => c.gradedCount > 0 && c.passRate !== null && c.passRate < 75)
    .sort((a, b) => (a.passRate ?? 100) - (b.passRate ?? 100));
  if (weakCompetencies.length > 0) {
    const topWeak = weakCompetencies[0];
    insights.push({
      id: 'insight-weak-tp',
      tone: 'amber',
      category: 'Kompetensi (TP/SLM)',
      title: `${topWeak.code} (${topWeak.subjectName}) perlu remedial klasikal`,
      detail: `"${topWeak.label}" mencapai rata-rata ${topWeak.average} dengan ketuntasan ${topWeak.passRate}% (${topWeak.remedialCount} siswa belum tuntas).`,
    });
  }

  if (sasDropStudentsCount > 0) {
    insights.push({
      id: 'insight-sas-drop',
      tone: 'sky',
      category: 'Konsistensi Asesmen',
      title: `${sasDropStudentsCount} siswa tuntas di Formatif namun anjlok di SAS`,
      detail: `Nilai SAS turun ≥ 12 poin dibandingkan rata-rata Formatif harian. Disarankan latihan soal komprehensif sebelum evaluasi akhir.`,
    });
  }

  if (completionRate < 100 && totalExpectedEntries > 0) {
    const missing = totalExpectedEntries - totalGradedEntries;
    insights.push({
      id: 'insight-completion',
      tone: 'sky',
      category: 'Kelengkapan Input',
      title: `${missing} entri nilai belum terisi (${completionRate}% selesai)`,
      detail: `${ungradedStudentsCount} siswa belum memiliki nilai akhir pada cakupan filter saat ini.`,
      actionHint: 'Lengkapi melalui halaman Input Nilai',
    });
  }

  const topRombel = [...rombelBreakdown]
    .filter((r) => r.average !== null)
    .sort((a, b) => (b.average ?? 0) - (a.average ?? 0))[0];
  if (topRombel && (topRombel.passRate ?? 0) >= 80) {
    insights.push({
      id: 'insight-top-rombel',
      tone: 'emerald',
      category: 'Capaian Terbaik',
      title: `Kelas ${topRombel.rombel} memimpin capaian (Rata-rata ${topRombel.average})`,
      detail: `Ketuntasan mencapai ${topRombel.passRate}% dengan kehadiran ${topRombel.attendancePct ?? '—'}%. ${enrichmentStudentsCount} siswa layak program pengayaan (≥ 90).`,
    });
  }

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

  // Advanced distribution statistics (P10, Q1, Median, Q3, P90, IQR, Range, CV%, Skewness)
  const p10Score = computePercentile(allScores, 0.1);
  const p90Score = computePercentile(allScores, 0.9);
  const iqrScore =
    q1Score !== null && q3Score !== null ? roundOne(q3Score - q1Score) : null;
  const rangeScore =
    minScore !== null && maxScore !== null ? roundOne(maxScore - minScore) : null;
  const cvPct =
    meanScore !== null && meanScore > 0 && stdDevScore !== null
      ? roundOne((stdDevScore / meanScore) * 100)
      : null;
  const skewness =
    meanScore !== null ? computeSkewness(allScores, meanScore, stdDevScore) : null;

  const advancedStats: AdvancedScoreStats = {
    p10: p10Score,
    q1: q1Score,
    median: medianScore,
    q3: q3Score,
    p90: p90Score,
    iqr: iqrScore,
    range: rangeScore,
    cvPct,
    skewness,
    skewnessLabel: getSkewnessLabel(skewness),
  };

  // Exact graded entry snapshots (used for KKM What-If Simulator)
  const entryScores: GradedEntrySnapshot[] = gradedEntries.map((e) => ({
    studentId: e.student.id,
    rombel: e.student.rombel,
    subjectId: e.subject.id,
    score: e.summary.nilaiRapor as number,
    subjectKkm: resolveSubjectKkm(e.subject, config.kkm),
  }));

  // Chronic absentee list (Alfa >= 3 or Attendance < 88%)
  const chronicAbsentStudents = studentRows
    .filter((r) => r.isChronicAbsent)
    .sort((a, b) => {
      if (b.totalAlfa !== a.totalAlfa) return b.totalAlfa - a.totalAlfa;
      return (a.attendancePct ?? 100) - (b.attendancePct ?? 100);
    });

  // Daily Attendance Analytics (from real class attendanceLogs & subjectAttendanceSessions)
  const activeSubjectIdSet = new Set(activeSubjects.map((s) => s.id));
  const studentIdInScopeSet = new Set(studentsInScope.map((s) => s.id));

  const scopedClassSessions = Object.values(params.attendanceLogs || {}).filter(
    (sess) => sess.semester === params.semester && activeRombelSet.has(sess.rombel),
  );
  const scopedSubjectSessions = Object.values(params.subjectAttendanceSessions || {}).filter(
    (sess) =>
      sess.semester === params.semester &&
      activeRombelSet.has(sess.rombel) &&
      activeSubjectIdSet.has(sess.subjectId) &&
      (scopeMode !== 'teacher' ||
        !params.currentUserUid ||
        sess.teacherUid === params.currentUserUid ||
        activeSubjectIdSet.has(sess.subjectId)),
  );

  // Use class attendance sessions primarily for daily/monthly trends; fall back to subject sessions if class logs empty
  const trendSourceSessions: Array<{
    date: string;
    records: Record<string, { status: 'H' | 'S' | 'I' | 'A' }>;
  }> =
    scopedClassSessions.length > 0
      ? scopedClassSessions
      : scopedSubjectSessions;

  const monthlyMap = new Map<
    string,
    {
      monthKey: string;
      label: string;
      sessionCount: number;
      hadirCount: number;
      sakitCount: number;
      ijinCount: number;
      alfaCount: number;
    }
  >();

  const weekdayMap = new Map<
    1 | 2 | 3 | 4 | 5 | 6,
    {
      day: 1 | 2 | 3 | 4 | 5 | 6;
      label: string;
      shortLabel: string;
      sessionCount: number;
      hadirCount: number;
      sakitCount: number;
      ijinCount: number;
      alfaCount: number;
    }
  >();
  for (const wm of WEEKDAY_META) {
    weekdayMap.set(wm.day, {
      ...wm,
      sessionCount: 0,
      hadirCount: 0,
      sakitCount: 0,
      ijinCount: 0,
      alfaCount: 0,
    });
  }

  for (const sess of trendSourceSessions) {
    const parsed = parseIsoDateLocal(sess.date);
    if (!parsed) continue;
    const monthKey = `${parsed.year}-${String(parsed.month).padStart(2, '0')}`;
    const label = `${MONTH_SHORT_ID[parsed.month - 1]} ${String(parsed.year).slice(-2)}`;
    if (!monthlyMap.has(monthKey)) {
      monthlyMap.set(monthKey, {
        monthKey,
        label,
        sessionCount: 0,
        hadirCount: 0,
        sakitCount: 0,
        ijinCount: 0,
        alfaCount: 0,
      });
    }
    const mBucket = monthlyMap.get(monthKey)!;
    mBucket.sessionCount += 1;

    const wBucket =
      parsed.isoWeekday >= 1 && parsed.isoWeekday <= 6
        ? weekdayMap.get(parsed.isoWeekday as 1 | 2 | 3 | 4 | 5 | 6)
        : undefined;
    if (wBucket) {
      wBucket.sessionCount += 1;
    }

    for (const [stuId, rec] of Object.entries(sess.records || {})) {
      if (studentIdInScopeSet.size > 0 && !studentIdInScopeSet.has(stuId)) continue;
      if (rec.status === 'H') {
        mBucket.hadirCount += 1;
        if (wBucket) wBucket.hadirCount += 1;
      } else if (rec.status === 'S') {
        mBucket.sakitCount += 1;
        if (wBucket) wBucket.sakitCount += 1;
      } else if (rec.status === 'I') {
        mBucket.ijinCount += 1;
        if (wBucket) wBucket.ijinCount += 1;
      } else if (rec.status === 'A') {
        mBucket.alfaCount += 1;
        if (wBucket) wBucket.alfaCount += 1;
      }
    }
  }

  const monthlyTrend: MonthlyAttendancePoint[] = Array.from(monthlyMap.values())
    .sort((a, b) => a.monthKey.localeCompare(b.monthKey))
    .map((m) => {
      const total = m.hadirCount + m.sakitCount + m.ijinCount + m.alfaCount;
      return {
        ...m,
        totalRecords: total,
        attendanceRatePct: total > 0 ? roundOne((m.hadirCount / total) * 100) : null,
      };
    });

  const weekdayPattern: WeekdayAttendancePoint[] = WEEKDAY_META.map((wm) => {
    const w = weekdayMap.get(wm.day)!;
    const total = w.hadirCount + w.sakitCount + w.ijinCount + w.alfaCount;
    return {
      ...w,
      attendanceRatePct: total > 0 ? roundOne((w.hadirCount / total) * 100) : null,
    };
  });

  const populatedWeekdays = weekdayPattern.filter((w) => w.attendanceRatePct !== null);
  const highestAbsenceWeekday =
    populatedWeekdays.length > 0
      ? [...populatedWeekdays].sort(
          (a, b) => (a.attendanceRatePct ?? 100) - (b.attendanceRatePct ?? 100),
        )[0]
      : null;

  const dailyAttendance: DailyAttendanceAnalytics = {
    totalClassSessions: scopedClassSessions.length,
    totalSubjectSessions: scopedSubjectSessions.length,
    lockedSubjectSessions: scopedSubjectSessions.filter((s) => s.status === 'locked').length,
    submittedSubjectSessions: scopedSubjectSessions.filter((s) => s.status === 'submitted').length,
    draftSubjectSessions: scopedSubjectSessions.filter((s) => s.status === 'draft').length,
    monthlyTrend,
    weekdayPattern,
    highestAbsenceWeekday,
    chronicAbsentCount: chronicAbsentStudents.length,
  };

  // Teacher & Assignment Readiness Analytics
  const learningPlansMap = params.learningPlans || {};
  const allAssignments = Object.values(params.teachingAssignments || {}).filter(
    (a) =>
      a.status === 'active' &&
      a.semester === params.semester &&
      activeSubjectIdSet.has(a.subjectId) &&
      activeRombelSet.has(a.rombel) &&
      (scopeMode !== 'teacher' ||
        !params.currentUserUid ||
        a.teacherUid === params.currentUserUid),
  );

  // Index subject attendance counts by (rombel, subjectId)
  const subAttCountMap = new Map<string, number>();
  for (const sess of scopedSubjectSessions) {
    const k = `${sess.rombel}__${sess.subjectId}`;
    subAttCountMap.set(k, (subAttCountMap.get(k) || 0) + 1);
  }

  // Index schedule JP counts by (rombel, subjectId) as fallback if assignment jpPerWeek is unset
  const schedCountMap = new Map<string, number>();
  for (const sch of Object.values(params.schedules || {})) {
    if (!sch.isActive || sch.semester !== params.semester) continue;
    const k = `${sch.rombel}__${sch.subjectId}`;
    schedCountMap.set(k, (schedCountMap.get(k) || 0) + 1);
  }

  const subjectById = new Map(activeSubjects.map((s) => [s.id, s]));
  const assignmentReadiness: AssignmentReadinessRow[] = [];

  if (allAssignments.length > 0) {
    for (const asg of allAssignments) {
      const sub = subjectById.get(asg.subjectId);
      if (!sub) continue;
      const pairEntries = entries.filter(
        (e) => e.subject.id === asg.subjectId && e.student.rombel === asg.rombel,
      );
      const pairGraded = pairEntries.filter((e) => e.summary.nilaiRapor !== null);
      const scores = pairGraded.map((e) => e.summary.nilaiRapor as number);
      const subKkm = resolveSubjectKkm(sub, config.kkm);
      const passed = scores.filter((sc) => sc >= subKkm).length;
      const plan = learningPlansMap[asg.id];
      const tpCount = plan ? plan.learningTargets.length : sub.tpCount;
      const kktpCount = plan
        ? plan.learningTargets.reduce((sum, tp) => sum + tp.kktpItems.length, 0)
        : normalizeTpKktpCounts(sub.tpKktpCounts, sub.tpCount).reduce((a, b) => a + b, 0);
      const resourceCount = plan ? plan.learningResources.length : 0;
      const pairKey = `${asg.rombel}__${asg.subjectId}`;

      assignmentReadiness.push({
        assignmentId: asg.id,
        teacherUid: asg.teacherUid,
        teacherName: asg.teacherName || sub.teacherName || 'Belum ditugaskan',
        subjectId: sub.id,
        subjectCode: sub.code,
        subjectName: sub.name,
        rombel: asg.rombel,
        jpPerWeek: asg.jpPerWeek ?? sub.jpPerWeek ?? schedCountMap.get(pairKey) ?? 0,
        expectedEntries: pairEntries.length,
        gradedEntries: pairGraded.length,
        completionRate:
          pairEntries.length > 0 ? roundOne((pairGraded.length / pairEntries.length) * 100) : 0,
        averageScore:
          scores.length > 0 ? roundOne(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
        passRate: scores.length > 0 ? roundOne((passed / scores.length) * 100) : null,
        tpCount,
        kktpCount,
        resourceCount,
        hasLearningPlan: Boolean(plan && plan.learningTargets.length > 0),
        subjectAttendanceCount: subAttCountMap.get(pairKey) || 0,
      });
    }
  } else {
    // Fallback synthesis from activeSubjects × activeRombels when formal teachingAssignments haven't been created yet
    for (const sub of activeSubjects) {
      for (const rombel of activeRombels) {
        if (!isSubjectAssignedToRombel(sub.id, rombel, activeSubjects)) continue;
        const pairEntries = entries.filter(
          (e) => e.subject.id === sub.id && e.student.rombel === rombel,
        );
        const pairGraded = pairEntries.filter((e) => e.summary.nilaiRapor !== null);
        const scores = pairGraded.map((e) => e.summary.nilaiRapor as number);
        const subKkm = resolveSubjectKkm(sub, config.kkm);
        const passed = scores.filter((sc) => sc >= subKkm).length;
        const resolved = resolveSubjectForRombel(sub, rombel);
        const pairKey = `${rombel}__${sub.id}`;

        assignmentReadiness.push({
          assignmentId: `fallback_${sub.id}_${rombel}`,
          teacherUid: sub.authorId || '',
          teacherName: (resolved.teacherName || sub.teacherName || 'Belum diisi').trim(),
          subjectId: sub.id,
          subjectCode: sub.code,
          subjectName: sub.name,
          rombel,
          jpPerWeek: sub.jpPerWeek ?? schedCountMap.get(pairKey) ?? 0,
          expectedEntries: pairEntries.length,
          gradedEntries: pairGraded.length,
          completionRate:
            pairEntries.length > 0 ? roundOne((pairGraded.length / pairEntries.length) * 100) : 0,
          averageScore:
            scores.length > 0 ? roundOne(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
          passRate: scores.length > 0 ? roundOne((passed / scores.length) * 100) : null,
          tpCount: resolved.tpCount,
          kktpCount: normalizeTpKktpCounts(resolved.tpKktpCounts, resolved.tpCount).reduce(
            (a, b) => a + b,
            0,
          ),
          resourceCount: 0,
          hasLearningPlan: resolved.tpCount > 0,
          subjectAttendanceCount: subAttCountMap.get(pairKey) || 0,
        });
      }
    }
  }

  assignmentReadiness.sort(
    (a, b) =>
      a.teacherName.localeCompare(b.teacherName, 'id', { sensitivity: 'base' }) ||
      compareRombelIds(a.rombel, b.rombel) ||
      a.subjectName.localeCompare(b.subjectName, 'id', { sensitivity: 'base' }),
  );

  // Aggregate per teacher
  const teacherGroupMap = new Map<string, AssignmentReadinessRow[]>();
  for (const row of assignmentReadiness) {
    const key = row.teacherUid ? `uid:${row.teacherUid}` : `name:${row.teacherName.toLowerCase()}`;
    const list = teacherGroupMap.get(key) || [];
    list.push(row);
    teacherGroupMap.set(key, list);
  }

  const teacherPerformance: TeacherAnalyticsRow[] = Array.from(teacherGroupMap.entries())
    .map(([teacherKey, rows]) => {
      const first = rows[0];
      const subSet = new Set(rows.map((r) => r.subjectId));
      const rombelSet = new Set(rows.map((r) => r.rombel));
      const expectedEntries = rows.reduce((s, r) => s + r.expectedEntries, 0);
      const gradedEntriesCount = rows.reduce((s, r) => s + r.gradedEntries, 0);
      const totalJpPerWeek = rows.reduce((s, r) => s + r.jpPerWeek, 0);
      const tpCount = rows.reduce((s, r) => s + r.tpCount, 0);
      const kktpCount = rows.reduce((s, r) => s + r.kktpCount, 0);
      const resourceCount = rows.reduce((s, r) => s + r.resourceCount, 0);
      const subjectAttendanceCount = rows.reduce((s, r) => s + r.subjectAttendanceCount, 0);
      const plansReady = rows.filter((r) => r.hasLearningPlan).length;

      // Collect exact graded scores across this teacher's (subjectId, rombel) pairs
      const pairKeys = new Set(rows.map((r) => `${r.rombel}__${r.subjectId}`));
      const tEntries = gradedEntries.filter((e) =>
        pairKeys.has(`${e.student.rombel}__${e.subject.id}`),
      );
      const tScores = tEntries.map((e) => e.summary.nilaiRapor as number);
      const tPassed = tEntries.filter(
        (e) => (e.summary.nilaiRapor as number) >= resolveSubjectKkm(e.subject, config.kkm),
      ).length;

      return {
        teacherKey,
        teacherUid: first.teacherUid,
        teacherName: first.teacherName,
        assignmentCount: rows.length,
        subjectCount: subSet.size,
        rombelCount: rombelSet.size,
        totalJpPerWeek,
        expectedEntries,
        gradedEntries: gradedEntriesCount,
        completionRate:
          expectedEntries > 0 ? roundOne((gradedEntriesCount / expectedEntries) * 100) : 0,
        averageScore:
          tScores.length > 0
            ? roundOne(tScores.reduce((a, b) => a + b, 0) / tScores.length)
            : null,
        passRate: tScores.length > 0 ? roundOne((tPassed / tScores.length) * 100) : null,
        remedialEntries: tScores.length - tPassed,
        tpCount,
        kktpCount,
        resourceCount,
        planReadinessPct: rows.length > 0 ? roundOne((plansReady / rows.length) * 100) : 0,
        subjectAttendanceCount,
      };
    })
    .sort((a, b) => b.completionRate - a.completionRate || (b.averageScore ?? 0) - (a.averageScore ?? 0));

  // Rapor Readiness & Extracurricular Analytics
  const gradesCompleteCount = studentRows.filter(
    (r) => r.expectedSubjects > 0 && r.gradedSubjects === r.expectedSubjects,
  ).length;
  const notesFilledCount = studentRows.filter((r) => r.hasCatatanWali).length;
  const ekskulFilledCount = studentRows.filter((r) => r.ekstrakurikuler.length > 0).length;
  const readyForPrintCount = studentRows.filter((r) => r.isRaporReady).length;
  const overallReadinessPct =
    studentRows.length > 0 ? roundOne((readyForPrintCount / studentRows.length) * 100) : 0;

  const byRombelReadiness: RombelReadinessRow[] = activeRombels.map((rombel) => {
    const rRows = studentRows.filter((r) => r.student.rombel === rombel);
    const gDone = rRows.filter(
      (r) => r.expectedSubjects > 0 && r.gradedSubjects === r.expectedSubjects,
    ).length;
    const nDone = rRows.filter((r) => r.hasCatatanWali).length;
    const eDone = rRows.filter((r) => r.ekstrakurikuler.length > 0).length;
    const ready = rRows.filter((r) => r.isRaporReady).length;
    return {
      rombel,
      totalStudents: rRows.length,
      gradesCompleteCount: gDone,
      notesFilledCount: nDone,
      ekskulFilledCount: eDone,
      readyForPrintCount: ready,
      readinessPct: rRows.length > 0 ? roundOne((ready / rRows.length) * 100) : 0,
    };
  });

  const ekskulMap = new Map<string, StudentAnalyticsRow[]>();
  for (const row of studentRows) {
    if (!row.ekstrakurikuler) continue;
    const normalized = row.ekstrakurikuler.trim();
    const list = ekskulMap.get(normalized) || [];
    list.push(row);
    ekskulMap.set(normalized, list);
  }
  const extracurricularBreakdown: ExtracurricularAnalyticsRow[] = Array.from(ekskulMap.entries())
    .map(([name, rows]) => {
      const graded = rows.filter((r) => r.averageScore !== null);
      const passed = graded.filter((r) => r.isPassed === true).length;
      let sangatBaikCount = 0;
      let baikCount = 0;
      let cukupCount = 0;
      for (const r of rows) {
        const p = r.predikatEkskul.toLowerCase();
        if (p.includes('sangat') || p === 'a') sangatBaikCount++;
        else if (p.includes('baik') || p === 'b') baikCount++;
        else if (p) cukupCount++;
      }
      return {
        name,
        participantCount: rows.length,
        sangatBaikCount,
        baikCount,
        cukupCount,
        averageAcademicScore:
          graded.length > 0
            ? roundOne(
                graded.reduce((acc, r) => acc + (r.averageScore as number), 0) / graded.length,
              )
            : null,
        passRate: graded.length > 0 ? roundOne((passed / graded.length) * 100) : null,
      };
    })
    .sort((a, b) => b.participantCount - a.participantCount || a.name.localeCompare(b.name, 'id'));

  const withEkskulGraded = studentRows.filter(
    (r) => r.ekstrakurikuler.length > 0 && r.averageScore !== null,
  );
  const withoutEkskulGraded = studentRows.filter(
    (r) => r.ekstrakurikuler.length === 0 && r.averageScore !== null,
  );
  const withEkskulAvgScore =
    withEkskulGraded.length > 0
      ? roundOne(
          withEkskulGraded.reduce((s, r) => s + (r.averageScore as number), 0) /
            withEkskulGraded.length,
        )
      : null;
  const withoutEkskulAvgScore =
    withoutEkskulGraded.length > 0
      ? roundOne(
          withoutEkskulGraded.reduce((s, r) => s + (r.averageScore as number), 0) /
            withoutEkskulGraded.length,
        )
      : null;

  const raporReadiness: RaporReadinessSummary = {
    totalStudents: studentRows.length,
    gradesCompleteCount,
    notesFilledCount,
    ekskulFilledCount,
    readyForPrintCount,
    overallReadinessPct,
    byRombel: byRombelReadiness,
    extracurricularBreakdown,
    withEkskulAvgScore,
    withoutEkskulAvgScore,
  };

  if (chronicAbsentStudents.length > 0) {
    insights.push({
      id: 'insight-chronic-absent',
      tone: 'rose',
      category: 'Absensi Kronis',
      title: `${chronicAbsentStudents.length} siswa mengalami ketidakhadiran kronis`,
      detail: `Tercatat Alfa ≥ 3 hari atau kehadiran < 88%. Lakukan koordinasi dini bersama orang tua/wali dan bimbingan kelas.`,
      actionHint: 'Buka tab Kehadiran & Ekskul atau Analisis Siswa → filter Absensi Kronis',
    });
  }

  if (studentRows.length > 0 && overallReadinessPct < 100 && notesFilledCount < gradesCompleteCount) {
    const missingNotes = Math.max(0, studentRows.length - notesFilledCount);
    insights.push({
      id: 'insight-rapor-readiness',
      tone: 'sky',
      category: 'Kesiapan Rapor',
      title: `${readyForPrintCount}/${studentRows.length} siswa siap cetak rapor (${overallReadinessPct}%)`,
      detail: `Masih terdapat ${missingNotes} siswa yang belum memiliki Catatan Wali Kelas pada Semester ${params.semester}.`,
      actionHint: 'Pantau per rombel pada tab Kesiapan Rapor & Guru',
    });
  }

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
    gradeLevelBreakdown,
    subjectRombelMatrix,
    genderBreakdown,
    attendanceBrackets,

    advancedStats,
    kktpMastery,
    subjectGroupBreakdown,
    dailyAttendance,
    teacherPerformance,
    assignmentReadiness,
    raporReadiness,
    semesterComparison,
    assessmentConsistency,
    riskDistribution,
    insights,
    entryScores,

    studentRows,
    remedialStudents,
    highRiskStudents,
    chronicAbsentStudents,
    topStudents,
  };
}

/**
 * Pure What-If KKM Impact Simulator:
 * Evaluates how changing the school-wide KKM threshold (50–95) affects pass rates
 * and remedial student counts across all graded entries, subjects, and rombels
 * without mutating any persisted grading settings.
 */
export function simulateKkmImpact(
  report: AnalyticsReport,
  simulatedKkmRaw: number,
): KkmSimulationResult {
  const simulatedKkm = Math.max(50, Math.min(95, Math.round(simulatedKkmRaw)));
  const entries = report.entryScores;
  const total = entries.length;

  let baselinePassed = 0;
  let simulatedPassed = 0;
  let newlyPassed = 0;
  let newlyRemedial = 0;

  const baseRemedialStuSet = new Set<string>();
  const simRemedialStuSet = new Set<string>();

  for (const e of entries) {
    const baseOk = e.score >= e.subjectKkm;
    const simOk = e.score >= simulatedKkm;
    if (baseOk) baselinePassed++;
    else baseRemedialStuSet.add(e.studentId);

    if (simOk) simulatedPassed++;
    else simRemedialStuSet.add(e.studentId);

    if (!baseOk && simOk) newlyPassed++;
    if (baseOk && !simOk) newlyRemedial++;
  }

  const baselinePassRate = total > 0 ? roundOne((baselinePassed / total) * 100) : null;
  const simulatedPassRate = total > 0 ? roundOne((simulatedPassed / total) * 100) : null;

  const bySubject: KkmSimulationSubjectDelta[] = report.subjectBreakdown.map((sub) => {
    const subEntries = entries.filter((e) => e.subjectId === sub.subjectId);
    if (subEntries.length === 0) {
      return {
        subjectId: sub.subjectId,
        code: sub.code,
        name: sub.name,
        baselineKkm: sub.kkm,
        baselinePassRate: null,
        simulatedPassRate: null,
        deltaPassRate: null,
      };
    }
    const baseP = subEntries.filter((e) => e.score >= e.subjectKkm).length;
    const simP = subEntries.filter((e) => e.score >= simulatedKkm).length;
    const basePct = roundOne((baseP / subEntries.length) * 100);
    const simPct = roundOne((simP / subEntries.length) * 100);
    return {
      subjectId: sub.subjectId,
      code: sub.code,
      name: sub.name,
      baselineKkm: sub.kkm,
      baselinePassRate: basePct,
      simulatedPassRate: simPct,
      deltaPassRate: roundOne(simPct - basePct),
    };
  });

  const byRombel: KkmSimulationRombelDelta[] = report.rombelBreakdown.map((r) => {
    const rEntries = entries.filter((e) => e.rombel === r.rombel);
    if (rEntries.length === 0) {
      return {
        rombel: r.rombel,
        baselinePassRate: null,
        simulatedPassRate: null,
        deltaPassRate: null,
      };
    }
    const baseP = rEntries.filter((e) => e.score >= e.subjectKkm).length;
    const simP = rEntries.filter((e) => e.score >= simulatedKkm).length;
    const basePct = roundOne((baseP / rEntries.length) * 100);
    const simPct = roundOne((simP / rEntries.length) * 100);
    return {
      rombel: r.rombel,
      baselinePassRate: basePct,
      simulatedPassRate: simPct,
      deltaPassRate: roundOne(simPct - basePct),
    };
  });

  return {
    simulatedKkm,
    baselineKkm: report.kkm,
    totalGradedEntries: total,
    baselinePassedEntries: baselinePassed,
    simulatedPassedEntries: simulatedPassed,
    newlyPassedEntries: newlyPassed,
    newlyRemedialEntries: newlyRemedial,
    baselinePassRate,
    simulatedPassRate,
    passRateDelta:
      baselinePassRate !== null && simulatedPassRate !== null
        ? roundOne(simulatedPassRate - baselinePassRate)
        : null,
    baselineRemedialStudents: baseRemedialStuSet.size,
    simulatedRemedialStudents: simRemedialStuSet.size,
    studentDelta: simRemedialStuSet.size - baseRemedialStuSet.size,
    bySubject,
    byRombel,
  };
}

/**
 * Generates an 8-sheet Excel (.xlsx) analytics workbook covering:
 * 1. Ringkasan (KPI, Persentil P10-P90, Skewness, Lintas Semester, Kesiapan Rapor, Rekomendasi)
 * 2. Per Mata Pelajaran (incl. Kelompok Mapel & KKM)
 * 3. Per Rombel & Tingkat (incl. Kesiapan Rapor)
 * 4. Capaian TP SLM SAS (incl. Rincian Indikator KKTP)
 * 5. Kinerja Guru & Penugasan
 * 6. Kehadiran & Ekskul
 * 7. Analisis Siswa
 * 8. Daftar Tindak Lanjut (Siswa Risiko Tinggi, Remedial & Absensi Kronis)
 */
export function buildAnalyticsXlsxBytes(
  report: AnalyticsReport,
  schoolName: string,
  academicYear: string,
  semester: Semester,
): Uint8Array {
  const wb = XLSX.utils.book_new();
  const adv = report.advancedStats;

  // Sheet 1: Ringkasan & Rekomendasi
  const summaryRows: Array<Array<string | number>> = [
    [`LAPORAN ANALISIS CAPAIAN BELAJAR — ${schoolName.toUpperCase()}`],
    [`Tahun Ajaran ${academicYear} · Semester ${semester} · KKM ${report.kkm}`],
    [],
    ['Metrik Utama', 'Nilai', 'Keterangan'],
    ['Rata-rata Nilai Akhir', report.meanScore ?? '-', `Delta KKM: ${report.deltaFromKkm ?? '-'}`],
    ['Persentil (P10 / Q1 / Median / Q3 / P90)', adv.median ?? '-', `P10: ${adv.p10 ?? '-'} · Q1: ${adv.q1 ?? '-'} · Q3: ${adv.q3 ?? '-'} · P90: ${adv.p90 ?? '-'}`],
    ['Rentang, IQR & Simpangan Baku (σ)', report.minScore !== null ? `${report.minScore}–${report.maxScore}` : '-', `IQR: ${adv.iqr ?? '-'} · σ: ${report.stdDevScore ?? '-'} · CV: ${adv.cvPct ?? '-'}%`],
    ['Kemencengan Distribusi (Skewness)', adv.skewness ?? '-', adv.skewnessLabel],
    ['Ketuntasan Belajar (%)', report.passRate ?? '-', `${report.passedEntriesCount} tuntas · ${report.remedialEntriesCount} remedial`],
    ['Kelengkapan Penilaian (%)', report.completionRate, `${report.totalGradedEntries}/${report.totalExpectedEntries} entri`],
    ['Kesiapan Cetak Rapor (%)', report.raporReadiness.overallReadinessPct, `${report.raporReadiness.readyForPrintCount}/${report.raporReadiness.totalStudents} siswa siap cetak`],
    ['Rata-rata Kehadiran (%)', report.attendanceRatePct ?? '-', `S: ${report.totalSakit} · I: ${report.totalIjin} · A: ${report.totalAlfa}`],
    ['Korelasi Kehadiran-Nilai (r)', report.attendanceScoreCorrelation ?? '-', 'Indeks Pearson'],
    ['Siswa Risiko / Remedial / Kronis', report.remedialStudentsCount, `Pengayaan (≥ 90): ${report.enrichmentStudentsCount} · Absensi Kronis: ${report.chronicAbsentStudents.length}`],
    [],
    ['Temuan & Rekomendasi Otomatis', 'Kategori', 'Detail'],
    ...report.insights.map((ins) => [ins.title, ins.category, ins.detail]),
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 40 }, { wch: 22 }, { wch: 62 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Ringkasan');

  // Sheet 2: Per Mata Pelajaran & Kelompok
  const subjectRows: Array<Array<string | number>> = [
    ['Kode', 'Mata Pelajaran', 'Kelompok', 'KKM', 'Guru', 'Rombel', 'Dinilai', 'Total', 'Rata-rata', 'Median', 'Min', 'Maks', 'Std Dev', 'Tuntas', 'Remedial', 'Ketuntasan (%)', 'Kehadiran (%)'],
    ...report.subjectBreakdown.map((r) => [
      r.code,
      r.name,
      r.group,
      r.kkm,
      r.teacherName,
      r.rombelCount,
      r.gradedCount,
      r.totalStudents,
      r.average ?? '',
      r.median ?? '',
      r.min ?? '',
      r.max ?? '',
      r.stdDev ?? '',
      r.passedCount,
      r.remedialCount,
      r.passRate ?? '',
      r.attendanceAvg ?? '',
    ]),
    [],
    ['REKAP PER KELOMPOK MATA PELAJARAN'],
    ['Kelompok', 'Jumlah Mapel', 'Entri Dinilai', 'Target Entri', 'Kelengkapan (%)', 'Rata-rata', 'Ketuntasan (%)', 'Entri Remedial'],
    ...report.subjectGroupBreakdown.map((g) => [
      g.group,
      g.subjectCount,
      g.gradedEntries,
      g.expectedEntries,
      g.completionRate,
      g.average ?? '',
      g.passRate ?? '',
      g.remedialEntries,
    ]),
  ];
  const wsSub = XLSX.utils.aoa_to_sheet(subjectRows);
  wsSub['!cols'] = [{ wch: 10 }, { wch: 28 }, { wch: 15 }, { wch: 7 }, { wch: 24 }, { wch: 8 }, { wch: 9 }, { wch: 8 }, { wch: 11 }, { wch: 10 }, { wch: 7 }, { wch: 7 }, { wch: 9 }, { wch: 9 }, { wch: 10 }, { wch: 14 }, { wch: 14 }];
  XLSX.utils.book_append_sheet(wb, wsSub, 'Per Mata Pelajaran');

  // Sheet 3: Per Rombel & Tingkat (+ Kesiapan Rapor)
  const readinessByRombelMap = new Map(
    report.raporReadiness.byRombel.map((rr) => [rr.rombel, rr]),
  );
  const rombelRows: Array<Array<string | number>> = [
    ['PER ROMBONGAN BELAJAR'],
    ['Rombel', 'Tingkat', 'Siswa Dinilai', 'Total Siswa', 'Kelengkapan (%)', 'Rata-rata', 'Median', 'Min', 'Maks', 'Tuntas', 'Remedial', 'Ketuntasan (%)', 'Kehadiran (%)', 'Siap Cetak Rapor (%)'],
    ...report.rombelBreakdown.map((r) => [
      r.rombel,
      r.gradeLevel,
      r.gradedStudentCount,
      r.totalStudents,
      r.completionRate,
      r.average ?? '',
      r.median ?? '',
      r.min ?? '',
      r.max ?? '',
      r.passedEntries,
      r.remedialEntries,
      r.passRate ?? '',
      r.attendancePct ?? '',
      readinessByRombelMap.get(r.rombel)?.readinessPct ?? 0,
    ]),
    [],
    ['PER TINGKAT KELAS'],
    ['Tingkat', 'Jumlah Rombel', 'Total Siswa', 'Kelengkapan (%)', 'Rata-rata', 'Median', 'Ketuntasan (%)', 'Entri Remedial', 'Kehadiran (%)'],
    ...report.gradeLevelBreakdown.map((g) => [
      g.label,
      g.rombelCount,
      g.totalStudents,
      g.completionRate,
      g.average ?? '',
      g.median ?? '',
      g.passRate ?? '',
      g.remedialEntries,
      g.attendancePct ?? '',
    ]),
  ];
  const wsRombel = XLSX.utils.aoa_to_sheet(rombelRows);
  wsRombel['!cols'] = [{ wch: 14 }, { wch: 12 }, { wch: 13 }, { wch: 12 }, { wch: 15 }, { wch: 11 }, { wch: 10 }, { wch: 8 }, { wch: 8 }, { wch: 10 }, { wch: 11 }, { wch: 14 }, { wch: 14 }, { wch: 18 }];
  XLSX.utils.book_append_sheet(wb, wsRombel, 'Per Rombel & Tingkat');

  // Sheet 4: Capaian TP / SLM / SAS & Indikator KKTP
  const compRows: Array<Array<string | number>> = [
    ['Mata Pelajaran', 'Kode', 'Jenis', 'Topik / Tujuan Pembelajaran', 'Dinilai', 'Rata-rata', 'Min', 'Maks', 'Tuntas', 'Remedial', 'Ketuntasan (%)'],
    ...report.competencyMastery.map((c) => [
      c.subjectName,
      c.code,
      c.kind.toUpperCase(),
      c.label,
      c.gradedCount,
      c.average ?? '',
      c.min ?? '',
      c.max ?? '',
      c.passedCount,
      c.remedialCount,
      c.passRate ?? '',
    ]),
  ];
  if (report.kktpMastery.length > 0) {
    compRows.push(
      [],
      ['RINCIAN INDIKATOR KKTP'],
      ['Mata Pelajaran', 'TP', 'Indikator', 'Deskripsi KKTP', 'Dinilai', 'Rata-rata', 'Min', 'Maks', 'Tuntas', 'Remedial', 'Ketuntasan (%)'],
      ...report.kktpMastery.map((k) => [
        k.subjectName,
        k.tpCode,
        k.kktpCode,
        k.label,
        k.gradedCount,
        k.average ?? '',
        k.min ?? '',
        k.max ?? '',
        k.passedCount,
        k.remedialCount,
        k.passRate ?? '',
      ]),
    );
  }
  const wsComp = XLSX.utils.aoa_to_sheet(compRows);
  wsComp['!cols'] = [{ wch: 22 }, { wch: 8 }, { wch: 10 }, { wch: 42 }, { wch: 9 }, { wch: 11 }, { wch: 7 }, { wch: 7 }, { wch: 9 }, { wch: 10 }, { wch: 14 }];
  XLSX.utils.book_append_sheet(wb, wsComp, 'Capaian TP SLM SAS');

  // Sheet 5: Kinerja Guru & Penugasan
  const teacherRows: Array<Array<string | number>> = [
    ['RINGKASAN PROGRES PER GURU'],
    ['Nama Guru', 'Penugasan', 'Mapel', 'Rombel', 'JP/Pekan', 'Input Nilai (%)', 'Rata-rata', 'Ketuntasan (%)', 'Remedial', 'TP', 'KKTP', 'Materi', 'Sesi Absensi Mapel'],
    ...report.teacherPerformance.map((t) => [
      t.teacherName,
      t.assignmentCount,
      t.subjectCount,
      t.rombelCount,
      t.totalJpPerWeek,
      t.completionRate,
      t.averageScore ?? '',
      t.passRate ?? '',
      t.remedialEntries,
      t.tpCount,
      t.kktpCount,
      t.resourceCount,
      t.subjectAttendanceCount,
    ]),
    [],
    ['RINCIAN PER PENUGASAN (MAPEL × ROMBEL)'],
    ['Guru', 'Kode', 'Mata Pelajaran', 'Rombel', 'JP/Pekan', 'Dinilai', 'Target', 'Input (%)', 'Rata-rata', 'Ketuntasan (%)', 'TP', 'KKTP', 'Materi'],
    ...report.assignmentReadiness.map((a) => [
      a.teacherName,
      a.subjectCode,
      a.subjectName,
      a.rombel,
      a.jpPerWeek,
      a.gradedEntries,
      a.expectedEntries,
      a.completionRate,
      a.averageScore ?? '',
      a.passRate ?? '',
      a.tpCount,
      a.kktpCount,
      a.resourceCount,
    ]),
  ];
  const wsTeacher = XLSX.utils.aoa_to_sheet(teacherRows);
  wsTeacher['!cols'] = [{ wch: 26 }, { wch: 11 }, { wch: 24 }, { wch: 10 }, { wch: 10 }, { wch: 14 }, { wch: 10 }, { wch: 14 }, { wch: 10 }, { wch: 13 }, { wch: 7 }, { wch: 8 }, { wch: 16 }];
  XLSX.utils.book_append_sheet(wb, wsTeacher, 'Kinerja Guru');

  // Sheet 6: Tren Kehadiran & Ekstrakurikuler
  const attEkskulRows: Array<Array<string | number>> = [
    ['TREN KEHADIRAN BULANAN'],
    ['Bulan', 'Jumlah Sesi', 'Hadir', 'Sakit', 'Ijin', 'Alfa', 'Tingkat Kehadiran (%)'],
    ...report.dailyAttendance.monthlyTrend.map((m) => [
      m.label,
      m.sessionCount,
      m.hadirCount,
      m.sakitCount,
      m.ijinCount,
      m.alfaCount,
      m.attendanceRatePct ?? '',
    ]),
    [],
    ['POLA KEHADIRAN PER HARI'],
    ['Hari', 'Jumlah Sesi', 'Hadir', 'Sakit', 'Ijin', 'Alfa', 'Tingkat Kehadiran (%)'],
    ...report.dailyAttendance.weekdayPattern.map((w) => [
      w.label,
      w.sessionCount,
      w.hadirCount,
      w.sakitCount,
      w.ijinCount,
      w.alfaCount,
      w.attendanceRatePct ?? '',
    ]),
    [],
    ['PARTISIPASI EKSTRAKURIKULER'],
    ['Ekstrakurikuler', 'Peserta', 'Sangat Baik', 'Baik', 'Cukup', 'Rata-rata Akademik', 'Ketuntasan Akademik (%)'],
    ...report.raporReadiness.extracurricularBreakdown.map((ek) => [
      ek.name,
      ek.participantCount,
      ek.sangatBaikCount,
      ek.baikCount,
      ek.cukupCount,
      ek.averageAcademicScore ?? '',
      ek.passRate ?? '',
    ]),
  ];
  const wsAttEkskul = XLSX.utils.aoa_to_sheet(attEkskulRows);
  wsAttEkskul['!cols'] = [{ wch: 24 }, { wch: 13 }, { wch: 13 }, { wch: 10 }, { wch: 10 }, { wch: 18 }, { wch: 22 }];
  XLSX.utils.book_append_sheet(wb, wsAttEkskul, 'Kehadiran & Ekskul');

  // Sheet 7: Analisis Siswa & Risiko
  const riskLabelMap: Record<StudentRiskLevel, string> = {
    high: 'Risiko Tinggi',
    medium: 'Perlu Bimbingan',
    stable: 'Tuntas Stabil',
    enrichment: 'Pengayaan',
    ungraded: 'Belum Dinilai',
  };
  const stuRows: Array<Array<string | number>> = [
    ['Rank', 'NIS', 'Nama Siswa', 'JK', 'Rombel', 'Mapel Dinilai', 'Hadir (%)', 'S', 'I', 'A', 'Formatif', 'Sumatif', 'SAS', 'Nilai Akhir', 'Predikat', 'Delta Sem', 'Kategori Risiko', 'Ekstrakurikuler', 'Siap Rapor', 'Mapel Terkuat', 'Mapel Terlemah', 'Catatan Remedial / Risiko'],
    ...report.topStudents.map((r, idx) => [
      idx + 1,
      r.student.nis,
      r.student.name,
      r.student.gender,
      r.student.rombel,
      `${r.gradedSubjects}/${r.expectedSubjects}`,
      r.attendancePct ?? '',
      r.totalSakit,
      r.totalIjin,
      r.totalAlfa,
      r.avgFormatif ?? '',
      r.avgSumatif ?? '',
      r.avgSas ?? '',
      r.averageScore ?? '',
      r.predikat.kode,
      r.semesterDelta ?? '',
      riskLabelMap[r.riskLevel],
      r.ekstrakurikuler || '-',
      r.isRaporReady ? 'Siap' : 'Belum',
      r.strongestSubject ? `${r.strongestSubject.name} (${r.strongestSubject.score})` : '-',
      r.weakestSubject ? `${r.weakestSubject.name} (${r.weakestSubject.score})` : '-',
      r.riskReasons.join('; ') || r.remedialSubjectNames.join('; ') || '-',
    ]),
  ];
  const wsStu = XLSX.utils.aoa_to_sheet(stuRows);
  wsStu['!cols'] = [{ wch: 6 }, { wch: 14 }, { wch: 26 }, { wch: 5 }, { wch: 9 }, { wch: 13 }, { wch: 10 }, { wch: 5 }, { wch: 5 }, { wch: 5 }, { wch: 10 }, { wch: 10 }, { wch: 8 }, { wch: 11 }, { wch: 9 }, { wch: 10 }, { wch: 16 }, { wch: 20 }, { wch: 11 }, { wch: 22 }, { wch: 22 }, { wch: 36 }];
  XLSX.utils.book_append_sheet(wb, wsStu, 'Analisis Siswa');

  // Sheet 8: Daftar Tindak Lanjut (Prioritas Intervensi: Risiko Tinggi, Remedial, Absensi Kronis)
  const followUpMap = new Map<string, StudentAnalyticsRow>();
  for (const r of [...report.highRiskStudents, ...report.remedialStudents, ...report.chronicAbsentStudents]) {
    if (!followUpMap.has(r.student.id)) {
      followUpMap.set(r.student.id, r);
    }
  }
  const followUpRows: Array<Array<string | number>> = [
    ['DAFTAR PRIORITAS TINDAK LANJUT (REMEDIAL, RISIKO TINGGI & ABSENSI KRONIS)'],
    ['No', 'NIS', 'Nama Siswa', 'Rombel', 'Kategori Risiko', 'Nilai Akhir', 'Hadir (%)', 'Alfa', 'Mapel Remedial', 'Alasan & Rekomendasi Tindak Lanjut'],
    ...Array.from(followUpMap.values()).map((r, idx) => [
      idx + 1,
      r.student.nis,
      r.student.name,
      r.student.rombel,
      riskLabelMap[r.riskLevel],
      r.averageScore ?? '-',
      r.attendancePct ?? '-',
      r.totalAlfa,
      r.remedialSubjectNames.join(', ') || '-',
      r.riskReasons.join('; ') || (r.isChronicAbsent ? 'Absensi kronis' : 'Pendampingan belajar'),
    ]),
  ];
  const wsFollow = XLSX.utils.aoa_to_sheet(followUpRows);
  wsFollow['!cols'] = [{ wch: 5 }, { wch: 14 }, { wch: 26 }, { wch: 10 }, { wch: 16 }, { wch: 12 }, { wch: 11 }, { wch: 7 }, { wch: 28 }, { wch: 48 }];
  XLSX.utils.book_append_sheet(wb, wsFollow, 'Daftar Tindak Lanjut');

  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return new Uint8Array(out);
}

export function downloadAnalyticsXlsx(
  report: AnalyticsReport,
  schoolName: string,
  academicYear: string,
  semester: Semester,
  scopeSlug: string,
): string {
  const bytes = buildAnalyticsXlsxBytes(report, schoolName, academicYear, semester);
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const filename = `Analisis_Lengkap_${scopeSlug}_Smt${semester}_${academicYear.replace(/\//g, '-')}.xlsx`;
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
  return filename;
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
    'Peringkat,NIS,Nama Siswa,JK,Rombel,Mapel Dinilai,Kehadiran (%),Formatif,Sumatif,SAS,Nilai Akhir,Predikat,Delta Semester,Status,Catatan Remedial',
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
        row.semesterDelta ?? '',
        row.isPassed ? 'Tuntas' : 'Perlu Remedial',
        `"${row.remedialSubjectNames.join('; ').replace(/"/g, '""')}"`,
      ].join(','),
    ),
  ];

  return lines.join('\n');
}
