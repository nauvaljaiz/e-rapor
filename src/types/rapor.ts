export type Gender = 'L' | 'P';

export type Semester = '1' | '2';

export type GradeLevel = 1 | 2 | 3 | 4 | 5 | 6;

export type RombelLetter = string;

export type RombelId = string;

export interface SubjectGradeConfig {
  tpCount: number;
  slmCount: number;
  tpLabels: string[];
  tpKktpCounts?: number[];
  tpKktpLabels?: Partial<Record<`tp${number}`, string[]>>;
  teacherName?: string;
}

export type SubjectGroup =
  | 'Wajib'
  | 'Pilihan'
  | 'Muatan Lokal'
  | 'P5'
  | 'Ekstrakurikuler';

export interface SubjectInfo {
  id: string;
  code: string;
  referenceCode?: string;
  previousReferenceCodes?: string[];
  name: string;
  shortName: string;
  group?: SubjectGroup;
  jenjang?: 'SD';
  curriculum?: string;
  jpPerWeek?: number;
  isActive?: boolean;
  description?: string;
  officialReferenceCode?: string;
  cpReference?: string;
  teacherName?: string;
  authorId?: string;
  kkm?: number;
  grades?: GradeLevel[];
  rombels?: RombelId[];
  minGrade?: GradeLevel;
  tpCount: number;
  slmCount: number;
  tpLabels: string[];
  tpKktpCounts?: number[];
  tpKktpLabels?: Partial<Record<`tp${number}`, string[]>>;
  gradeConfigs?: Partial<Record<GradeLevel, SubjectGradeConfig>>;
  gradingMethodConfig?: SubjectGradingMethodConfig;
}

export type TeachingAssignmentStatus = 'active' | 'inactive' | 'ended';

export interface TeachingAssignment {
  id: string;
  referenceCode?: string;
  teacherUid: string;
  teacherName: string;
  subjectId: string;
  rombel: RombelId;
  curriculum: string;
  academicYear: string;
  semester: Semester;
  jpPerWeek?: number;
  status: TeachingAssignmentStatus;
  startDate: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
  assignedByUid: string;
  assignedByName: string;
  allowCoTeaching?: boolean;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type TeachingAssignmentHistoryAction =
  | 'created'
  | 'reassigned'
  | 'updated'
  | 'deactivated'
  | 'reactivated'
  | 'ended';

export interface TeachingAssignmentHistoryEntry {
  id: string;
  assignmentId: string;
  action: TeachingAssignmentHistoryAction;
  subjectId: string;
  subjectName: string;
  rombel: RombelId;
  academicYear: string;
  semester: Semester;
  previousTeacherUid?: string;
  previousTeacherName?: string;
  newTeacherUid?: string;
  newTeacherName?: string;
  actorUid: string;
  actorName: string;
  summary: string;
  createdAt: string;
}

export interface LearningTargetCriterion {
  id: string;
  referenceCode?: string;
  order: number;
  title: string;
  description: string;
  indicator: string;
  assessmentType: 'Formatif' | 'Sumatif' | 'Unjuk Kerja' | 'Proyek' | 'Observasi';
  passingThreshold: number;
}

export interface LearningTargetItem {
  id: string;
  order: number;
  code: string;
  referenceCode?: string;
  title: string;
  description: string;
  unitOrTopic: string;
  kktpItems: LearningTargetCriterion[];
  updatedAt?: string;
}

export type LearningResourceKind = 'ATP' | 'Materi' | 'Modul Ajar' | 'Asesmen';

export interface LearningResourceItem {
  id: string;
  kind: LearningResourceKind;
  title: string;
  description: string;
  unitOrTopic: string;
  urlOrRef?: string;
  updatedAt?: string;
}

export interface LearningPlanHistoryEntry {
  id: string;
  timestamp: string;
  actorUid: string;
  actorName: string;
  section: 'TP' | 'KKTP' | 'Materi' | 'Pengaturan';
  summary: string;
}

export interface AssignmentLearningPlan {
  id: string; // matches assignmentId
  assignmentId: string;
  subjectId: string;
  rombel: RombelId;
  teacherUid: string;
  curriculum: string;
  academicYear: string;
  semester: Semester;
  slmCount: number;
  kkmOverride?: number;
  learningTargets: LearningTargetItem[];
  learningResources: LearningResourceItem[];
  gradingMethodConfig?: SubjectGradingMethodConfig;
  history: LearningPlanHistoryEntry[];
  updatedAt?: string;
  updatedBy?: string;
}

export interface Student {
  id: string;
  referenceCode?: string;
  previousReferenceCodes?: string[];
  nis: string;
  nik?: string;
  name: string;
  gender: Gender;
  rombel: RombelId;
}

export interface AttendanceRecord {
  sakit: number;
  ijin: number;
  alfa: number;
}

export type AttendanceStatus = 'H' | 'S' | 'I' | 'A';

export interface DailyStudentAttendanceEntry {
  status: AttendanceStatus;
  note?: string;
}

export interface ClassAttendanceSession {
  id: string; // `${semester}_${rombel}_${date}` or `${academicYearSanitized}_${semester}_${rombel}_${date}`
  referenceCode?: string;
  rombel: RombelId;
  semester: Semester;
  academicYear?: string;
  date: string; // YYYY-MM-DD
  records: Record<string, DailyStudentAttendanceEntry>;
  authorId?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export type IsoWeekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type SubjectAttendanceSessionStatus = 'draft' | 'submitted' | 'locked';

export interface TeachingSchedule {
  id: string;
  referenceCode?: string;
  rombel: RombelId;
  subjectId: string;
  teacherUid: string;
  teacherName: string;
  dayOfWeek: IsoWeekday; // 1=Senin .. 7=Minggu
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  semester: Semester;
  academicYear: string;
  effectiveFrom?: string; // YYYY-MM-DD
  effectiveTo?: string; // YYYY-MM-DD
  isActive: boolean;
  notes?: string;
  authorId?: string;
  updatedBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface SubjectAttendanceSession {
  id: string; // `${semester}_${rombel}_${subjectId}_${scheduleId}_${date}`
  referenceCode?: string;
  rombel: RombelId;
  subjectId: string;
  scheduleId: string;
  teacherUid: string;
  teacherName: string;
  semester: Semester;
  academicYear: string;
  date: string; // YYYY-MM-DD
  dayOfWeek: IsoWeekday;
  startTime?: string;
  endTime?: string;
  status: SubjectAttendanceSessionStatus;
  records: Record<string, DailyStudentAttendanceEntry>;
  authorId?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export type AttendanceAuditActorRole = 'admin' | 'homeroom' | 'subject_teacher';

export interface AttendanceAuditLog {
  id: string;
  attendanceType: 'class' | 'subject';
  sessionId: string;
  rombel: RombelId;
  subjectId?: string;
  scheduleId?: string;
  semester: Semester;
  academicYear: string;
  date: string;
  action: 'create' | 'update' | 'delete' | 'lock' | 'unlock';
  origin: 'online' | 'offline_sync';
  actorUid: string;
  actorName: string;
  actorRole: AttendanceAuditActorRole;
  summary: string;
  createdAt: string;
}

export type OfflineQueueStatus =
  | 'pending_sync'
  | 'syncing'
  | 'conflict'
  | 'rejected'
  | 'error';

export interface OfflineAttendanceQueueItem {
  queueId: string;
  kind: 'class' | 'subject';
  action?: 'save' | 'delete';
  schoolId?: string;
  sessionId: string;
  rombel: RombelId;
  subjectId?: string;
  scheduleId?: string;
  date: string;
  semester: Semester;
  academicYear: string;
  records: Record<string, DailyStudentAttendanceEntry>;
  sessionStatus?: SubjectAttendanceSessionStatus;
  startTime?: string;
  endTime?: string;
  actorUid: string;
  actorName?: string;
  baseUpdatedAt?: string;
  queuedAt: string;
  status: OfflineQueueStatus;
  statusReason?: string;
}

export interface FormativeScores {
  tp1: number | null;
  tp2: number | null;
  tp3: number | null;
  tp4: number | null;
  [key: `tp${number}`]: number | null | undefined;
}

export interface SummativeScores {
  slm1: number | null;
  slm2: number | null;
  sas: number | null;
  [key: `slm${number}`]: number | null | undefined;
}

export interface ParticipationAttitudeScores {
  keaktifan: number | null; // Keaktifan dan Partisipasi
  sikap: number | null;     // Sikap dan Perilaku
}

export interface StudentSubjectGrade {
  id: string; // `${semester}_${rombel}_${subjectId}_${studentId}`
  studentId: string;
  rombel: RombelId;
  subjectId: string;
  semester: Semester;
  attendance: AttendanceRecord;
  participation: ParticipationAttitudeScores;
  formative: FormativeScores;
  kktpScores?: Partial<Record<`tp${number}`, Array<number | null>>>;
  summative: SummativeScores;
  assessmentRecords?: StudentAssessmentRecord[];
  customDescription?: string;
  appliedGradingMethod?: GradingCalculationMethod;
  appliedGradingConfigVersion?: number;
  appliedGradingConfigId?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface StudentRaporNote {
  id: string; // `${semester}_${studentId}`
  referenceCode?: string;
  studentId: string;
  rombel: RombelId;
  semester: Semester;
  catatanWali: string;
  ekstrakurikuler: string;
  predikatEkskul: string;
  publishedMethodSnapshots?: Record<
    string,
    {
      configId: string;
      method: GradingCalculationMethod;
      version: number;
      nilaiRapor: number | null;
      predikat: string;
      publishedAt: string;
    }
  >;
  updatedAt?: string;
}

export interface GradingConfig {
  hariEfektif: number;
  potonganSakit: number;
  potonganIjin: number;
  potonganAlfa: number;
  bobotKehadiran: number;
  bobotKeaktifan: number;
  bobotSikap: number;
  bobotFormatif: number;
  bobotSumatif: number;
  bobotSas: number;
  kkm: number;
  /** Kebijakan Metode Pengolahan Nilai terpusat (hanya diubah oleh Admin Sekolah, berlaku untuk seluruh mapel & kelas). */
  gradingMethodConfig?: SubjectGradingMethodConfig;
}

export interface ClassProfile {
  rombel: RombelId;
  referenceCode?: string;
  gradeLevelCode?: string;
  homeroomAssignmentCode?: string;
  homeroomTeacher: string;
  homeroomTeacherUid?: string;
  homeroomTeacherNip?: string;
  assistantTeacher?: string;
  assistantTeacherNip?: string;
  assistantRole?: string;
  room?: string;
  capacity?: number;
  notes?: string;
}

export interface SchoolProfile {
  schoolName: string;
  npsn: string;
  address: string;
  academicYear: string;
  academicYearCode?: string;
  semester: Semester;
  semesterCode?: string;
  headmasterName: string;
  headmasterNip: string;
  reportDate: string;
  homeroomTeachers: Record<RombelId, string>;
  classProfiles?: Record<RombelId, ClassProfile>;
  ownerEmail?: string;
  ownerName?: string;
}

export interface SchoolWorkspaceSummary {
  schoolId: string;
  ownerId: string;
  ownerEmail: string;
  ownerName: string;
  schoolName: string;
  academicYear: string;
  semester: Semester;
}

export interface AdminUserRecord {
  uid: string;
  email: string;
  displayName: string;
  addedBy: string;
}

export interface SchoolMemberRecord {
  uid: string;
  referenceCode?: string;
  previousReferenceCodes?: string[];
  email?: string;
  displayName: string;
  role: 'admin' | 'teacher';
  assignedSubjectIds: string[];
  assignedRombels: RombelId[];
  homeroomRombels?: RombelId[];
  addedAt?: string;
}

export interface SchoolInviteRecord {
  id: string;
  email: string;
  schoolId: string;
  schoolName: string;
  role: 'admin' | 'teacher';
}

export interface PredikatInfo {
  kode: 'A' | 'B' | 'C' | 'D' | '-';
  label: string;
}

export interface ComputedGradeSummary {
  hadir: number;
  nilaiKehadiran: number;
  keaktifan: number | null;
  sikap: number | null;
  rataFormatif: number | null;
  rataSumatif: number | null;
  sas: number | null;
  nilaiRapor: number | null;
  predikat: PredikatInfo;
  deskripsi: string;
  gradingMethodMeta?: ComputedGradingMethodMeta;
}

// ============================================================
// Pemilihan Metode Pengolahan Nilai Rapor SD (Per Mapel/Kelas/Periode)
// ============================================================

export type GradingCalculationMethod =
  | 'average'
  | 'weighted_average'
  | 'highest_score'
  | 'latest_score'
  | 'tp_mastery';

export type TpAggregationMethod =
  | 'average'
  | 'weighted_average'
  | 'highest_score'
  | 'latest_score';

export type AssessmentItemStatus = 'final' | 'draft' | 'cancelled';

export type AssessmentCategory =
  | 'kehadiran'
  | 'keaktifan'
  | 'sikap'
  | 'formatif'
  | 'sumatif'
  | 'sas';

export type RemedialPolicy = 'highest' | 'latest' | 'average' | 'cap_kktp';

export type KktpMode = 'numeric' | 'descriptive' | 'hybrid';

export type ScoreConversionScaleType = 'scale_100' | 'scale_4' | 'category' | 'custom';

export interface AssessmentMetaConfig {
  sourceKey: string; // e.g., 'tp1', 'slm1', 'sas', 'keaktifan', 'sikap', 'kehadiran'
  label?: string;
  category: AssessmentCategory;
  tpKey?: string; // linked TP key e.g. 'tp1' (for TP Mastery method)
  assessmentDate?: string; // YYYY-MM-DD execution date (used by Latest Score)
  status: AssessmentItemStatus;
  weight?: number;
  isRemedial?: boolean;
  remedialTargetKey?: string;
}

export interface StudentAssessmentRecord {
  id: string;
  sourceKey: string; // e.g. 'tp1', 'slm1', 'sas', or custom 'asm_1'
  label: string;
  category: AssessmentCategory;
  tpKey?: string;
  score: number | null;
  assessmentDate?: string; // YYYY-MM-DD execution date
  status: AssessmentItemStatus;
  weight?: number;
  isRemedial?: boolean;
  remedialTargetKey?: string;
  notes?: string;
}

export interface KktpTpSetting {
  tpKey: string;
  tpLabel?: string;
  threshold: number; // 0-100
  descriptiveCriteria?: string;
}

export interface KktpConfig {
  enabled: boolean;
  mode: KktpMode;
  defaultThreshold: number;
  perTp: Record<string, KktpTpSetting>;
}

export interface ScoreConversionRange {
  min: number;
  max: number;
  outputValue: string;
  label: string;
}

export interface ScoreConversionConfig {
  enabled: boolean;
  scaleType: ScoreConversionScaleType;
  minScore: number;
  maxScore: number;
  decimalPrecision: 0 | 1 | 2;
  ranges: ScoreConversionRange[];
}

export interface PredicateBand {
  code: 'A' | 'B' | 'C' | 'D';
  label: string;
  min: number;
  max: number;
}

export interface PredicateConfig {
  enabled: boolean;
  bands: PredicateBand[];
}

export interface DescriptionConfig {
  enabled: boolean;
  includeAchievedTps: boolean;
  includeImprovementTps: boolean;
  highlightTopCompetency: boolean;
  requireAssessmentEvidence: boolean;
  allowManualEdit: boolean;
}

export interface ProgressAnalysisConfig {
  enabled: boolean;
  trackByPeriod: boolean;
  trackByTp: boolean;
  trackByCompetency: boolean;
  comparePreviousPeriod: boolean;
}

export interface GradingConfigHistoryEntry {
  version: number;
  timestamp: string;
  actorUid: string;
  actorName: string;
  previousMethod?: GradingCalculationMethod;
  nextMethod: GradingCalculationMethod;
  summary: string;
}

export interface SubjectGradingComponentFlags {
  kehadiran: boolean;
  keaktifan: boolean;
  sikap: boolean;
  formatif: boolean;
  sumatif: boolean;
  sas: boolean;
}

export interface SubjectGradingComponentWeights {
  kehadiran: number;
  keaktifan: number;
  sikap: number;
  formatif: number;
  sumatif: number;
  sas: number;
}

export interface SubjectGradingMethodConfig {
  id: string;
  academicYear: string;
  semester: Semester;
  rombel: RombelId;
  subjectId: string;
  teacherUid: string;
  method: GradingCalculationMethod;
  includeComponents: SubjectGradingComponentFlags;
  weights: SubjectGradingComponentWeights;
  normalizeWeights: boolean;
  itemWeights?: Record<string, number>;
  assessmentMeta: Record<string, AssessmentMetaConfig>;
  tpAggregationMethod: TpAggregationMethod;
  tpWeights: Record<string, number>;
  remedialPolicy: RemedialPolicy;
  kktp: KktpConfig;
  conversion: ScoreConversionConfig;
  predicates: PredicateConfig;
  description: DescriptionConfig;
  progressAnalysis: ProgressAnalysisConfig;
  version: number;
  updatedAt: string;
  updatedBy: string;
  updatedByName?: string;
  changeHistory: GradingConfigHistoryEntry[];
}

export interface EvaluatedAssessmentItem {
  id: string;
  sourceKey: string;
  label: string;
  category: AssessmentCategory;
  tpKey?: string;
  score: number | null;
  effectiveScore: number | null;
  weight: number;
  assessmentDate?: string;
  status: AssessmentItemStatus;
  included: boolean;
  excludedReason?: string;
  remedialApplied?: {
    originalScore: number;
    remedialScore: number;
    policy: RemedialPolicy;
    resolvedScore: number;
  };
}

export interface TpAchievementBreakdown {
  tpKey: string;
  tpLabel: string;
  score: number | null;
  kktpThreshold: number;
  descriptiveCriteria?: string;
  status: 'achieved' | 'needs_improvement' | 'not_assessed';
  assessmentCount: number;
  weight: number;
  latestDate?: string;
}

export interface StudentProgressAnalysisResult {
  enabled: boolean;
  trendDirection: 'improving' | 'declining' | 'stable' | 'insufficient_data';
  trendDelta: number | null;
  timelinePoints: Array<{
    label: string;
    date?: string;
    score: number;
    category: AssessmentCategory;
  }>;
  achievedTpCount: number;
  needsImprovementTpCount: number;
  unassessedTpCount: number;
  previousPeriodScore?: number | null;
  previousPeriodDelta?: number | null;
  summaryText: string;
}

export interface ComputedGradingMethodMeta {
  configId: string;
  method: GradingCalculationMethod;
  methodLabel: string;
  version: number;
  rawScore: number | null;
  convertedValue: string | null;
  convertedLabel: string | null;
  includedItems: EvaluatedAssessmentItem[];
  excludedItems: EvaluatedAssessmentItem[];
  tpBreakdowns: TpAchievementBreakdown[];
  uncomputableReason?: string;
  progressAnalysis?: StudentProgressAnalysisResult;
}

// ============================================================
// Penjadwalan Guru & Matriks Jadwal Pelajaran Sekolah
// ============================================================

export type TimetableDay = 1 | 2 | 3 | 4 | 5 | 6; // 1=Senin .. 6=Sabtu

export type TimetableSessionType =
  | 'lesson'
  | 'break'
  | 'ceremony'
  | 'school_activity'
  | 'special'
  | 'other';

export interface TimetablePeriodSlot {
  periodNo: number; // 1..24
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  durationMinutes?: number;
  sessionType?: TimetableSessionType;
  isBreak?: boolean;
  isActive?: boolean;
  label?: string; // e.g., "ISTIRAHAT 1", "ISTIRAHAT - SHOLAT"
}

export type TimetableCellKind = 'lesson' | 'activity';

export interface TimetableCellEntry {
  kind: TimetableCellKind;
  subjectId?: string;
  teacherUid?: string;
  teacherName?: string;
  assignmentId?: string;
  roomId?: string;
  roomName?: string;
  activityLabel?: string; // e.g., "UPACARA", "ISTIRAHAT", "SHOLAT JUMAT"
  notes?: string;
  startTimeOverride?: string; // Optional HH:mm override for custom time slots
  endTimeOverride?: string; // Optional HH:mm override
}

export interface TimetableTeacherLoadRow {
  id: string;
  teacherUid: string;
  teacherName: string;
  subjectId: string;
  hoursByRombel: Record<RombelId, number>;
}

export interface TimetablePrintMeta {
  wakaKurikulumName: string;
  wakaKurikulumNip?: string;
  scheduleDate: string; // e.g., "21 Desember 2026"
  district?: string;
  regency?: string;
}

export type TimetableRoomType =
  | 'classroom'
  | 'lab'
  | 'library'
  | 'hall'
  | 'field'
  | 'other';

export interface TimetableRoom {
  id: string;
  code: string;
  name: string;
  type: TimetableRoomType;
  capacity?: number;
  defaultRombel?: RombelId;
  allowConcurrentUse?: boolean;
  isActive: boolean;
  notes?: string;
}

export type TeacherTimePreference = 'any' | 'morning' | 'midday' | 'afternoon';

export interface TeacherAvailabilityProfile {
  teacherUid: string;
  availableDays: TimetableDay[]; // Hard constraint: days teacher can teach
  unavailableSlots: string[]; // Hard constraint: "${day}_${periodNo}"
  preferredDays?: TimetableDay[]; // Soft constraint
  preferredTimeOfDay?: TeacherTimePreference; // Soft constraint
  maxDailyJp?: number; // Soft constraint
  notes?: string;
}

export type TimetablePublicationStatus =
  | 'draft'
  | 'review'
  | 'valid'
  | 'published'
  | 'revised'
  | 'archived';

export interface TimetablePublicationRecord {
  version: number;
  status: TimetablePublicationStatus;
  publishedAt: string;
  publishedBy: string;
  publishedByName: string;
  effectiveFrom?: string;
  notes?: string;
}

export interface TimetableChangeLogEntry {
  id: string;
  timestamp: string;
  actorUid: string;
  actorName: string;
  action:
    | 'save'
    | 'publish'
    | 'status_change'
    | 'copy_schedule'
    | 'optimize_apply'
    | 'substitution'
    | 'cancellation'
    | 'request_decision'
    | 'sync_attendance';
  summary: string;
}

export type ScheduleRequestType =
  | 'reschedule'
  | 'swap'
  | 'session_change'
  | 'room_change';

export type ScheduleRequestStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'cancelled';

export interface ScheduleChangeRequest {
  id: string;
  timetableId: string;
  academicYear: string;
  semester: Semester;
  requesterUid: string;
  requesterName: string;
  requestType: ScheduleRequestType;
  sourceCellKey: string;
  sourceDay: TimetableDay;
  sourcePeriodNo: number;
  sourceRombel: RombelId;
  subjectId: string;
  proposedDay?: TimetableDay;
  proposedPeriodNo?: number;
  proposedRoomId?: string;
  proposedRoomName?: string;
  targetTeacherUid?: string;
  targetTeacherName?: string;
  reason: string;
  status: ScheduleRequestStatus;
  reviewedBy?: string;
  reviewedByName?: string;
  reviewNote?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ScheduleSubstitution {
  id: string;
  timetableId: string;
  date: string; // YYYY-MM-DD
  day: TimetableDay;
  periodNo: number;
  rombel: RombelId;
  subjectId: string;
  originalTeacherUid: string;
  originalTeacherName: string;
  substituteTeacherUid: string;
  substituteTeacherName: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  createdBy: string;
  createdByName?: string;
  approvedBy?: string;
  createdAt: string;
}

export interface ScheduleCancellation {
  id: string;
  timetableId: string;
  date: string; // YYYY-MM-DD
  day: TimetableDay;
  periodNo: number;
  rombel: RombelId;
  subjectId: string;
  teacherUid: string;
  teacherName: string;
  reason: string;
  status: 'approved' | 'reverted';
  requestedBy: string;
  approvedBy: string;
  createdAt: string;
}

export type ScheduleNotificationType =
  | 'published'
  | 'changed'
  | 'substitution'
  | 'cancellation'
  | 'request_approved'
  | 'request_rejected';

export interface ScheduleNotificationItem {
  id: string;
  timetableId: string;
  academicYear: string;
  semester: Semester;
  recipientUid: string; // specific teacher UID or 'all'
  type: ScheduleNotificationType;
  title: string;
  message: string;
  relatedCellKey?: string;
  createdBy: string;
  createdAt: string;
  readByUids: string[];
}

export interface SchoolTimetableConfig {
  id: string; // `${academicYearSanitized}_sem${semester}`
  academicYear: string;
  semester: Semester;
  status?: TimetablePublicationStatus;
  version?: number;
  publishedAt?: string;
  publishedBy?: string;
  publishedByName?: string;
  publicationNotes?: string;
  publications?: TimetablePublicationRecord[];
  meta: TimetablePrintMeta;
  activeDays: TimetableDay[];
  periods: TimetablePeriodSlot[];
  dayPeriodOverrides?: Partial<Record<TimetableDay, TimetablePeriodSlot[]>>;
  rooms?: TimetableRoom[];
  teacherAvailability?: Record<string, TeacherAvailabilityProfile>;
  curriculumTargetJp: Record<string, Record<RombelId, number>>; // subjectId -> rombel -> JP/pekan
  teacherLoads: TimetableTeacherLoadRow[];
  cells: Record<string, TimetableCellEntry>; // `${day}_${periodNo}_${rombel}`
  substitutions?: ScheduleSubstitution[];
  cancellations?: ScheduleCancellation[];
  changeLogs?: TimetableChangeLogEntry[];
  teacherCodeMap?: Record<string, number>; // teacherUid -> numeric code (1, 2, 3...)
  subjectCodeMap?: Record<string, string>; // subjectId -> Excel letter code (A, B, ..., Z, AA...)
  updatedAt?: string;
  updatedBy?: string;
}
