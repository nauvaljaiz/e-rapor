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

export interface SubjectInfo {
  id: string;
  code: string;
  name: string;
  shortName: string;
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
}

export interface Student {
  id: string;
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
  customDescription?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface StudentRaporNote {
  id: string; // `${semester}_${studentId}`
  studentId: string;
  rombel: RombelId;
  semester: Semester;
  catatanWali: string;
  ekstrakurikuler: string;
  predikatEkskul: string;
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
}

export interface ClassProfile {
  rombel: RombelId;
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
  semester: Semester;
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
}
