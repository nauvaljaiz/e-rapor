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
