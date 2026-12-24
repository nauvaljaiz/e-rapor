import type {
  AttendanceRecord,
  ClassProfile,
  ComputedGradeSummary,
  FormativeScores,
  Gender,
  GradeLevel,
  GradingConfig,
  ParticipationAttitudeScores,
  PredikatInfo,
  RombelId,
  SchoolProfile,
  Semester,
  Student,
  StudentSubjectGrade,
  SubjectInfo,
  SummativeScores,
} from '../types/rapor';
import { computeSubjectGradeWithMethod } from './gradingMethods';

export const DEFAULT_SCHOOL_PROFILE: SchoolProfile = {
  schoolName: 'Sekolah Dasar',
  npsn: '',
  address: '',
  academicYear: '2025/2026',
  semester: '1',
  headmasterName: '',
  headmasterNip: '',
  reportDate: '',
  homeroomTeachers: {},
  classProfiles: {},
};

export const DEFAULT_GRADING_CONFIG: GradingConfig = {
  hariEfektif: 100,
  potonganSakit: 0,
  potonganIjin: 1,
  potonganAlfa: 3,
  bobotKehadiran: 10,
  bobotKeaktifan: 10,
  bobotSikap: 10,
  bobotFormatif: 30,
  bobotSumatif: 20,
  bobotSas: 20,
  kkm: 70,
};

export const ALL_ROMBELS: RombelId[] = [
  '1A', '1B', '1C', '1D',
  '2A', '2B', '2C', '2D',
  '3A', '3B', '3C', '3D',
  '4A', '4B', '4C', '4D',
  '5A', '5B', '5C', '5D',
  '6A', '6B', '6C', '6D',
];

export const SUBJECTS: SubjectInfo[] = [
  {
    id: 'pai',
    code: 'PAI',
    name: 'Pendidikan Agama dan Budi Pekerti',
    shortName: 'Agama & Budi Pekerti',
    teacherName: '',
    tpCount: 4,
    slmCount: 2,
    tpLabels: ['Akhlak Mulia', 'Ibadah Harian', 'Pemahaman Kitab', 'Sikap Sosial'],
  },
  {
    id: 'pancasila',
    code: 'PP',
    name: 'Pendidikan Pancasila',
    shortName: 'Pend. Pancasila',
    teacherName: '',
    tpCount: 4,
    slmCount: 2,
    tpLabels: ['Nilai Pancasila', 'Aturan & Norma', 'Bhinneka Tunggal Ika', 'Gotong Royong'],
  },
  {
    id: 'bindo',
    code: 'BIN',
    name: 'Bahasa Indonesia',
    shortName: 'Bahasa Indonesia',
    teacherName: '',
    tpCount: 4,
    slmCount: 2,
    tpLabels: ['Menyimak Cerita', 'Membaca Pemahaman', 'Berbicara Santun', 'Menulis Kalimat'],
  },
  {
    id: 'mtk',
    code: 'MTK',
    name: 'Matematika',
    shortName: 'Matematika',
    teacherName: '',
    tpCount: 4,
    slmCount: 2,
    tpLabels: ['Bilangan & Hitung', 'Pengukuran', 'Bangun Datar/Ruang', 'Pemecahan Masalah'],
  },
  {
    id: 'ipas',
    code: 'IPAS',
    name: 'Ilmu Pengetahuan Alam dan Sosial',
    shortName: 'IPAS',
    teacherName: '',
    minGrade: 3,
    grades: [3, 4, 5, 6],
    tpCount: 4,
    slmCount: 2,
    tpLabels: ['Makhluk Hidup', 'Energi & Materi', 'Lingkungan Sekitar', 'Keragaman Budaya'],
  },
  {
    id: 'pjok',
    code: 'PJOK',
    name: 'Pendidikan Jasmani, Olahraga, dan Kesehatan',
    shortName: 'PJOK',
    teacherName: '',
    tpCount: 4,
    slmCount: 2,
    tpLabels: ['Gerak Dasar', 'Kebugaran Jasmani', 'Permainan Bola', 'Pola Hidup Sehat'],
  },
  {
    id: 'seni',
    code: 'SBdP',
    name: 'Seni Budaya dan Prakarya',
    shortName: 'Seni Budaya',
    teacherName: '',
    tpCount: 4,
    slmCount: 2,
    tpLabels: ['Seni Rupa', 'Seni Musik', 'Seni Tari', 'Karya Kreatif'],
  },
  {
    id: 'bing',
    code: 'BIG',
    name: 'Bahasa Inggris',
    shortName: 'Bahasa Inggris',
    teacherName: '',
    tpCount: 4,
    slmCount: 2,
    tpLabels: ['Kosakata Dasar', 'Listening', 'Speaking', 'Reading & Writing'],
  },
  {
    id: 'mulok',
    code: 'MLK',
    name: 'Muatan Lokal (Bahasa Daerah)',
    shortName: 'Muatan Lokal',
    teacherName: '',
    tpCount: 4,
    slmCount: 2,
    tpLabels: ['Kosakata Daerah', 'Tata Krama', 'Membaca Aksara', 'Bercerita'],
  },
];

export function clampTpCount(val: number | undefined): number {
  if (val === undefined || Number.isNaN(val)) return 4;
  return Math.max(1, Math.min(10, Math.round(val)));
}

export function clampKktpCount(val: number | undefined): number {
  if (val === undefined || Number.isNaN(val)) return 1;
  return Math.max(1, Math.min(8, Math.round(val)));
}

export function normalizeTpKktpCounts(
  rawCounts: unknown,
  tpCount: number,
  fallbackCounts?: number[],
): number[] {
  const count = clampTpCount(tpCount);
  const arr = Array.isArray(rawCounts) ? rawCounts : [];
  return Array.from({ length: count }, (_, idx) => {
    const candidate = arr[idx];
    if (typeof candidate === 'number' && !Number.isNaN(candidate)) {
      return clampKktpCount(candidate);
    }
    const fb = fallbackCounts?.[idx];
    if (typeof fb === 'number' && !Number.isNaN(fb)) {
      return clampKktpCount(fb);
    }
    return 1;
  });
}

export function getKktpScoresForTp(
  grade: Pick<StudentSubjectGrade, 'formative' | 'kktpScores'> | undefined,
  tpKey: `tp${number}`,
  kktpCount = 1,
): Array<number | null> {
  const count = clampKktpCount(kktpCount);
  const existing = grade?.kktpScores?.[tpKey];
  if (Array.isArray(existing)) {
    return Array.from({ length: count }, (_, idx) => clampScore(existing[idx] ?? null));
  }
  const legacyVal = clampScore(grade?.formative?.[tpKey] ?? null);
  return Array.from({ length: count }, (_, idx) => (idx === 0 ? legacyVal : null));
}

export function applyKktpScoreUpdate(
  grade: Pick<StudentSubjectGrade, 'formative' | 'kktpScores'> | undefined,
  tpKey: `tp${number}`,
  kktpIndex: number,
  kktpCount: number,
  newValue: number | null,
): {
  formative: FormativeScores;
  kktpScores: Partial<Record<`tp${number}`, Array<number | null>>>;
} {
  const count = clampKktpCount(kktpCount);
  const currentArr = getKktpScoresForTp(grade, tpKey, count);
  if (kktpIndex >= 0 && kktpIndex < count) {
    currentArr[kktpIndex] = clampScore(newValue);
  }
  const nextKktpScores: Partial<Record<`tp${number}`, Array<number | null>>> = {
    ...(grade?.kktpScores || {}),
    [tpKey]: currentArr,
  };
  const nextFormative: FormativeScores = {
    tp1: null,
    tp2: null,
    tp3: null,
    tp4: null,
    ...(grade?.formative || {}),
    [tpKey]: calculateAverage(currentArr),
  };
  return {
    formative: nextFormative,
    kktpScores: nextKktpScores,
  };
}

export function clampSlmCount(val: number | undefined): number {
  if (val === undefined || Number.isNaN(val)) return 2;
  return Math.max(0, Math.min(8, Math.round(val)));
}

export function getTpKeys(tpCount = 4): Array<`tp${number}`> {
  const count = clampTpCount(tpCount);
  const keys: Array<`tp${number}`> = [];
  for (let i = 1; i <= count; i++) {
    keys.push(`tp${i}`);
  }
  return keys;
}

export function getSlmKeys(slmCount = 2): Array<`slm${number}`> {
  const count = clampSlmCount(slmCount);
  const keys: Array<`slm${number}`> = [];
  for (let i = 1; i <= count; i++) {
    keys.push(`slm${i}`);
  }
  return keys;
}

export function getSubjectsForRombel(
  rombel: RombelId,
  subjects: SubjectInfo[] = SUBJECTS,
): SubjectInfo[] {
  const grade = Number(rombel.charAt(0)) as GradeLevel;
  return subjects.filter((s) => {
    if (s.rombels && s.rombels.length > 0) {
      return s.rombels.includes(rombel);
    }
    if (s.grades && s.grades.length > 0) {
      return s.grades.includes(grade);
    }
    return !s.minGrade || grade >= s.minGrade;
  });
}

export function normalizeRombelLabel(raw: string): RombelId | null {
  if (!raw || typeof raw !== 'string') return null;
  let cleaned = raw
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .toUpperCase();
  if (!cleaned) return null;

  // Strip common prefixes like "ROMBEL KELAS", "KELAS", "KLS", "ROMBEL", "TINGKAT"
  cleaned = cleaned
    .replace(/^(ROMBEL\s+KELAS|KELAS|KLS|ROMBEL|TINGKAT)\s*[:.\-]?\s*/i, '')
    .trim();

  // Convert leading Roman numerals (VI, IV, V, III, II, I) to Arabic grade 1..6
  cleaned = cleaned
    .replace(/^VI(?=[\s.\-/A-Z0-9]|$)/, '6')
    .replace(/^IV(?=[\s.\-/A-Z0-9]|$)/, '4')
    .replace(/^V(?=[\s.\-/A-Z0-9]|$)/, '5')
    .replace(/^III(?=[\s.\-/A-Z0-9]|$)/, '3')
    .replace(/^II(?=[\s.\-/A-Z0-9]|$)/, '2')
    .replace(/^I(?=[\s.\-/A-Z0-9]|$)/, '1');

  // Remove spaces, hyphens, dots, slashes
  cleaned = cleaned.replace(/[\s.\-_/]+/g, '');

  // Single digit 1..6 without suffix defaults to e.g. 1A
  if (/^[1-6]$/.test(cleaned)) {
    return `${cleaned}A`;
  }

  if (/^[1-6][A-Z0-9]{1,9}$/.test(cleaned)) {
    return cleaned;
  }
  return null;
}

export function sortStudentsAlphabetically(students: Student[]): Student[] {
  return [...students].sort((a, b) => {
    const rCmp = compareRombelIds(a.rombel, b.rombel);
    if (rCmp !== 0) return rCmp;
    const nCmp = a.name.localeCompare(b.name, 'id', { sensitivity: 'base' });
    if (nCmp !== 0) return nCmp;
    return a.nis.localeCompare(b.nis, undefined, { numeric: true });
  });
}

export function compareRombelIds(a: string, b: string): number {
  const gradeA = Number(a.charAt(0)) || 0;
  const gradeB = Number(b.charAt(0)) || 0;
  if (gradeA !== gradeB) return gradeA - gradeB;
  return a.slice(1).localeCompare(b.slice(1), undefined, { numeric: true });
}

export function isValidRombelId(val: unknown): val is RombelId {
  return typeof val === 'string' && /^[1-6][A-Z0-9]{1,9}$/.test(val);
}

export function getSchoolRombelsFromStudents(students: Student[]): RombelId[] {
  const set = new Set<RombelId>();
  for (const s of students) {
    if (s.rombel && isValidRombelId(s.rombel)) {
      set.add(s.rombel);
    }
  }
  return Array.from(set).sort(compareRombelIds);
}

export function formatRombelRangeLabel(rombels: RombelId[]): string {
  if (rombels.length === 0) return 'Belum ada rombel';
  if (rombels.length === 1) return `1 Rombel (${rombels[0]})`;
  return `${rombels.length} Rombel (${rombels[0]}–${rombels[rombels.length - 1]})`;
}

export function getEffectiveRombelsForSubject(
  subject: SubjectInfo,
  availableRombels: RombelId[] = ALL_ROMBELS,
): RombelId[] {
  if (subject.rombels && subject.rombels.length > 0) {
    return [...subject.rombels].sort(compareRombelIds);
  }
  if (subject.grades && subject.grades.length > 0) {
    return availableRombels
      .filter((r) => subject.grades!.includes(Number(r.charAt(0)) as GradeLevel))
      .sort(compareRombelIds);
  }
  if (subject.minGrade) {
    return availableRombels
      .filter((r) => Number(r.charAt(0)) >= subject.minGrade!)
      .sort(compareRombelIds);
  }
  return [...availableRombels].sort(compareRombelIds);
}

export function getAssignedRombels(
  subjects: SubjectInfo[],
  availableRombels?: RombelId[],
): RombelId[] {
  const pool =
    availableRombels !== undefined
      ? availableRombels.length > 0
        ? availableRombels
        : []
      : ALL_ROMBELS;
  const assignedSet = new Set<RombelId>();
  for (const subject of subjects) {
    for (const r of getEffectiveRombelsForSubject(subject, pool.length > 0 ? pool : ALL_ROMBELS)) {
      assignedSet.add(r);
    }
  }
  if (availableRombels && availableRombels.length > 0) {
    const filtered = availableRombels.filter((r) => assignedSet.has(r));
    return (filtered.length > 0 ? filtered : [...availableRombels]).sort(compareRombelIds);
  }
  return Array.from(assignedSet).sort(compareRombelIds);
}

export function syncSubjectsToAvailableRombels(
  subjects: SubjectInfo[],
  nextAvailableRombels: RombelId[],
  previousAvailableRombels?: RombelId[],
): SubjectInfo[] {
  const targetPool =
    nextAvailableRombels.length > 0
      ? [...nextAvailableRombels].sort(compareRombelIds)
      : [...ALL_ROMBELS];
  const prevPool =
    previousAvailableRombels && previousAvailableRombels.length > 0
      ? previousAvailableRombels
      : ALL_ROMBELS;

  return subjects.map((subject) => {
    const currentEffective = getEffectiveRombelsForSubject(subject, prevPool);
    const minGrade =
      subject.minGrade ?? (subject.id === 'ipas' ? (3 as GradeLevel) : undefined);

    const expectedFullForSubject = prevPool.filter((r) => {
      const grade = Number(r.charAt(0)) as GradeLevel;
      if (subject.grades && subject.grades.length > 0) {
        return subject.grades.includes(grade);
      }
      if (minGrade) {
        return grade >= minGrade;
      }
      return true;
    });

    const coveredAllPrevious =
      expectedFullForSubject.length > 0 &&
      expectedFullForSubject.every((r) => currentEffective.includes(r));

    if (coveredAllPrevious) {
      const matched = targetPool.filter((r) => {
        const grade = Number(r.charAt(0)) as GradeLevel;
        if (subject.grades && subject.grades.length > 0) {
          return subject.grades.includes(grade);
        }
        if (minGrade) {
          return grade >= minGrade;
        }
        return true;
      });
      return {
        ...subject,
        rombels: matched.length > 0 ? matched : currentEffective,
      };
    }

    const activeGrades = new Set(
      currentEffective.map((r) => Number(r.charAt(0)) as GradeLevel),
    );
    const matchedByGrade = targetPool.filter((r) =>
      activeGrades.has(Number(r.charAt(0)) as GradeLevel),
    );
    return {
      ...subject,
      rombels: matchedByGrade.length > 0 ? matchedByGrade : currentEffective,
    };
  });
}

export function isSubjectAssignedToRombel(
  subjectId: string,
  rombel: RombelId,
  subjects: SubjectInfo[],
): boolean {
  const found = subjects.find((s) => s.id === subjectId);
  if (!found) return false;
  return getEffectiveRombelsForSubject(found).includes(rombel);
}

export function formatRombelsListSummary(
  active: RombelId[],
  availableRombels: RombelId[] = ALL_ROMBELS,
): string {
  const sorted = [...active].sort(compareRombelIds);
  if (sorted.length === 0) return 'Belum dipilih';

  const pool = availableRombels.length > 0 ? [...availableRombels].sort(compareRombelIds) : ALL_ROMBELS;
  if (sorted.length === pool.length && pool.every((r) => sorted.includes(r))) {
    return pool.length === 1
      ? `Semua Kelas (${pool[0]})`
      : `Semua Kelas (${pool[0]}–${pool[pool.length - 1]})`;
  }

  const parts: string[] = [];
  for (const lvl of [1, 2, 3, 4, 5, 6] as GradeLevel[]) {
    const forLevel = sorted.filter((r) => Number(r.charAt(0)) === lvl);
    const poolLevel = pool.filter((r) => Number(r.charAt(0)) === lvl);
    if (forLevel.length > 0 && poolLevel.length >= 2 && forLevel.length === poolLevel.length) {
      parts.push(`Kls ${lvl}`);
    } else if (forLevel.length > 0) {
      parts.push(forLevel.join(', '));
    }
  }
  return parts.join(', ');
}

export function formatSubjectRombelsSummary(
  subject: SubjectInfo,
  availableRombels: RombelId[] = ALL_ROMBELS,
): string {
  return formatRombelsListSummary(
    getEffectiveRombelsForSubject(subject, availableRombels),
    availableRombels,
  );
}

export function getGradeLevelFromRombel(rombelOrGrade: RombelId | GradeLevel): GradeLevel {
  if (typeof rombelOrGrade === 'number') {
    return rombelOrGrade;
  }
  const parsed = Number(rombelOrGrade.charAt(0));
  if (parsed >= 1 && parsed <= 6) return parsed as GradeLevel;
  return 1;
}

export function resolveSubjectForRombel(
  subject: SubjectInfo,
  rombelOrGrade: RombelId | GradeLevel,
): SubjectInfo {
  const grade = getGradeLevelFromRombel(rombelOrGrade);
  const gradeCfg = subject.gradeConfigs?.[grade];
  const baseTeacher = subject.teacherName?.trim() || '';
  if (!gradeCfg) {
    const baseTpCount = clampTpCount(subject.tpCount);
    const baseKktpCounts = normalizeTpKktpCounts(subject.tpKktpCounts, baseTpCount);
    const tpKktpLabels = normalizeTpKktpLabels(subject.tpKktpLabels, baseTpCount, baseKktpCounts);
    return {
      ...subject,
      tpCount: baseTpCount,
      slmCount: clampSlmCount(subject.slmCount),
      tpLabels: [...(subject.tpLabels || [])],
      tpKktpCounts: baseKktpCounts,
      tpKktpLabels,
      teacherName: baseTeacher,
    };
  }
  const tpCount = clampTpCount(gradeCfg.tpCount);
  const slmCount = clampSlmCount(gradeCfg.slmCount);
  const fallbackLabels = subject.tpLabels || [];
  const tpLabels = Array.from({ length: tpCount }, (_, idx) => {
    const lbl = gradeCfg.tpLabels?.[idx]?.trim() || fallbackLabels[idx]?.trim();
    return lbl || `Tujuan Pembelajaran ${idx + 1}`;
  });
  const tpKktpCounts = normalizeTpKktpCounts(
    gradeCfg.tpKktpCounts,
    tpCount,
    subject.tpKktpCounts,
  );
  const tpKktpLabels = normalizeTpKktpLabels(
    gradeCfg.tpKktpLabels,
    tpCount,
    tpKktpCounts,
    subject.tpKktpLabels,
  );
  const teacherName = gradeCfg.teacherName?.trim() || baseTeacher;
  return {
    ...subject,
    tpCount,
    slmCount,
    tpLabels,
    tpKktpCounts,
    tpKktpLabels,
    teacherName,
  };
}

export function getSubjectActiveGrades(subject: SubjectInfo): GradeLevel[] {
  const rombels = getEffectiveRombelsForSubject(subject);
  const set = new Set<GradeLevel>();
  for (const r of rombels) {
    set.add(getGradeLevelFromRombel(r));
  }
  const list = ([1, 2, 3, 4, 5, 6] as GradeLevel[]).filter((g) => set.has(g));
  return list.length > 0 ? list : [1, 2, 3, 4, 5, 6];
}

export function formatSubjectTpSlmSummary(subject: SubjectInfo): string {
  const activeGrades = getSubjectActiveGrades(subject);
  const resolvedList = activeGrades.map((g) => resolveSubjectForRombel(subject, g));
  const tps = resolvedList.map((r) => r.tpCount);
  const slms = resolvedList.map((r) => r.slmCount);
  const minTp = Math.min(...tps);
  const maxTp = Math.max(...tps);
  const minSlm = Math.min(...slms);
  const maxSlm = Math.max(...slms);

  if (minTp === maxTp && minSlm === maxSlm) {
    return `${minTp} TP · ${minSlm} SLM`;
  }
  const tpPart = minTp === maxTp ? `${minTp} TP` : `${minTp}–${maxTp} TP`;
  const slmPart = minSlm === maxSlm ? `${minSlm} SLM` : `${minSlm}–${maxSlm} SLM`;
  return `${tpPart} · ${slmPart} (tiap tingkat)`;
}

export function clampScore(val: number | null | undefined): number | null {
  if (val === null || val === undefined || Number.isNaN(val)) return null;
  return Math.max(0, Math.min(100, Math.round(val)));
}

export function clampAttendanceCount(val: number | undefined): number {
  if (val === undefined || Number.isNaN(val)) return 0;
  return Math.max(0, Math.min(365, Math.round(val)));
}

export function calculateAttendance(
  attendance: AttendanceRecord,
  config: GradingConfig = DEFAULT_GRADING_CONFIG,
): { hadir: number; nilaiKehadiran: number } {
  const s = clampAttendanceCount(attendance.sakit);
  const i = clampAttendanceCount(attendance.ijin);
  const a = clampAttendanceCount(attendance.alfa);
  const hariEfektif = Math.max(1, config.hariEfektif);

  const hadir = Math.max(0, hariEfektif - (s + i + a));
  const deduction =
    s * config.potonganSakit +
    i * config.potonganIjin +
    a * config.potonganAlfa;
  const nilaiKehadiran = Math.max(0, Math.min(100, Math.round(100 - deduction)));

  return { hadir, nilaiKehadiran };
}

export function calculateAverage(values: Array<number | null | undefined>): number | null {
  const valid = values.filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));
  if (valid.length === 0) return null;
  const sum = valid.reduce((acc, n) => acc + n, 0);
  return Math.round(sum / valid.length);
}

export function getPredikat(score: number | null): PredikatInfo {
  if (score === null) return { kode: '-', label: 'Belum Dinilai' };
  if (score >= 90) return { kode: 'A', label: 'Sangat Baik' };
  if (score >= 80) return { kode: 'B', label: 'Baik' };
  if (score >= 70) return { kode: 'C', label: 'Cukup' };
  return { kode: 'D', label: 'Perlu Bimbingan' };
}

export function generateCapaianKompetensi(
  studentName: string,
  subject: SubjectInfo,
  formative: FormativeScores,
  nilaiRapor: number | null,
): string {
  if (nilaiRapor === null) {
    return 'Penilaian mata pelajaran ini belum dilengkapi.';
  }

  const firstName = studentName.trim().split(/\s+/)[0] || studentName;
  const tpKeys = getTpKeys(subject.tpCount);
  const tpEntries: Array<{ label: string; score: number }> = tpKeys
    .map((key, idx) => {
      const score = formative[key];
      if (typeof score !== 'number' || Number.isNaN(score)) return null;
      const label = subject.tpLabels[idx]?.trim() || `TP ${idx + 1}`;
      return { label, score };
    })
    .filter((entry): entry is { label: string; score: number } => entry !== null);

  if (tpEntries.length === 0) {
    const pred = getPredikat(nilaiRapor);
    return `${firstName} menunjukkan capaian ${pred.label.toLowerCase()} pada mata pelajaran ${subject.name}.`;
  }

  const sorted = [...tpEntries].sort((a, b) => b.score - a.score);
  const best = sorted[0];
  const lowest = sorted[sorted.length - 1];

  if (nilaiRapor >= 90) {
    return `${firstName} sangat baik dalam memahami ${best.label.toLowerCase()} serta konsisten menguasai seluruh kompetensi ${subject.shortName}.`;
  }
  if (nilaiRapor >= 80) {
    if (sorted.length > 1 && best.label !== lowest.label && lowest.score < 85) {
      return `${firstName} baik dalam menguasai ${best.label.toLowerCase()}, namun perlu penguatan lanjutan pada materi ${lowest.label.toLowerCase()}.`;
    }
    return `${firstName} menunjukkan penguasaan yang baik pada materi ${best.label.toLowerCase()} dan capaian kompetensi ${subject.shortName}.`;
  }
  if (nilaiRapor >= 70) {
    return `${firstName} cukup menguasai ${best.label.toLowerCase()}, dan perlu bimbingan bertahap dalam ${lowest.label.toLowerCase()}.`;
  }
  return `${firstName} memerlukan pendampingan khusus terutama dalam memahami ${lowest.label.toLowerCase()} pada mata pelajaran ${subject.shortName}.`;
}

export function computeGradeSummary(
  studentName: string,
  subject: SubjectInfo,
  grade: Pick<
    StudentSubjectGrade,
    'attendance' | 'formative' | 'kktpScores' | 'summative' | 'customDescription' | 'assessmentRecords'
  > & {
    participation?: ParticipationAttitudeScores;
  },
  config: GradingConfig = DEFAULT_GRADING_CONFIG,
  rombelOrGrade?: RombelId | GradeLevel,
): ComputedGradeSummary {
  const effectiveSubject = rombelOrGrade ? resolveSubjectForRombel(subject, rombelOrGrade) : subject;
  const activeMethodConfig = config.gradingMethodConfig || effectiveSubject.gradingMethodConfig;
  if (activeMethodConfig) {
    return computeSubjectGradeWithMethod({
      studentName,
      subject: effectiveSubject,
      grade,
      methodConfig: activeMethodConfig,
      schoolConfig: config,
    });
  }
  const { hadir, nilaiKehadiran } = calculateAttendance(grade.attendance, config);

  const keaktifan = clampScore(grade.participation?.keaktifan ?? null);
  const sikap = clampScore(grade.participation?.sikap ?? null);

  const tpKeys = getTpKeys(effectiveSubject.tpCount);
  const resolvedTpKktpCounts = normalizeTpKktpCounts(
    effectiveSubject.tpKktpCounts,
    effectiveSubject.tpCount,
  );
  const effectiveFormative: FormativeScores = { ...grade.formative };
  if (grade.kktpScores) {
    tpKeys.forEach((key, idx) => {
      const kktpVals = grade.kktpScores?.[key];
      if (Array.isArray(kktpVals)) {
        const activeVals = kktpVals.slice(0, resolvedTpKktpCounts[idx]).map((v) => clampScore(v ?? null));
        const avg = calculateAverage(activeVals);
        if (avg !== null) {
          effectiveFormative[key] = avg;
        } else if (activeVals.length > 0) {
          effectiveFormative[key] = null;
        }
      }
    });
  }
  const rataFormatif = calculateAverage(tpKeys.map((key) => effectiveFormative[key] ?? null));

  const slmKeys = getSlmKeys(effectiveSubject.slmCount);
  const rataSumatif = calculateAverage(slmKeys.map((key) => grade.summative[key] ?? null));
  const sas = clampScore(grade.summative.sas ?? null);

  const hasAnyAssessment =
    keaktifan !== null ||
    sikap !== null ||
    rataFormatif !== null ||
    rataSumatif !== null ||
    sas !== null;

  let nilaiRapor: number | null = null;
  if (hasAnyAssessment) {
    let weightedSum = 0;
    let totalWeight = 0;

    if (config.bobotKehadiran > 0) {
      weightedSum += nilaiKehadiran * config.bobotKehadiran;
      totalWeight += config.bobotKehadiran;
    }
    if (keaktifan !== null && config.bobotKeaktifan > 0) {
      weightedSum += keaktifan * config.bobotKeaktifan;
      totalWeight += config.bobotKeaktifan;
    }
    if (sikap !== null && config.bobotSikap > 0) {
      weightedSum += sikap * config.bobotSikap;
      totalWeight += config.bobotSikap;
    }
    if (rataFormatif !== null && config.bobotFormatif > 0) {
      weightedSum += rataFormatif * config.bobotFormatif;
      totalWeight += config.bobotFormatif;
    }
    if (rataSumatif !== null && config.bobotSumatif > 0) {
      weightedSum += rataSumatif * config.bobotSumatif;
      totalWeight += config.bobotSumatif;
    }
    if (sas !== null && config.bobotSas > 0) {
      weightedSum += sas * config.bobotSas;
      totalWeight += config.bobotSas;
    }

    if (totalWeight > 0) {
      nilaiRapor = Math.max(0, Math.min(100, Math.round(weightedSum / totalWeight)));
    }
  }

  const predikat = getPredikat(nilaiRapor);
  const deskripsi =
    grade.customDescription && grade.customDescription.trim().length > 0
      ? grade.customDescription.trim()
      : generateCapaianKompetensi(studentName, effectiveSubject, effectiveFormative, nilaiRapor);

  return {
    hadir,
    nilaiKehadiran,
    keaktifan,
    sikap,
    rataFormatif,
    rataSumatif,
    sas,
    nilaiRapor,
    predikat,
    deskripsi,
  };
}

export interface ClassAttendanceStats {
  totalStudents: number;
  totalSakit: number;
  totalIjin: number;
  totalAlfa: number;
  totalHadir: number;
  hadirPct: number;
  sakitPct: number;
  ijinPct: number;
  alfaPct: number;
  avgNilaiKehadiran: number;
}

export function calculateClassAttendanceStats(
  attendances: AttendanceRecord[],
  config: GradingConfig = DEFAULT_GRADING_CONFIG,
): ClassAttendanceStats {
  if (attendances.length === 0) {
    return {
      totalStudents: 0,
      totalSakit: 0,
      totalIjin: 0,
      totalAlfa: 0,
      totalHadir: 0,
      hadirPct: 100,
      sakitPct: 0,
      ijinPct: 0,
      alfaPct: 0,
      avgNilaiKehadiran: 100,
    };
  }

  let totalSakit = 0;
  let totalIjin = 0;
  let totalAlfa = 0;
  let totalHadir = 0;
  let sumNilaiKehadiran = 0;

  for (const att of attendances) {
    const s = clampAttendanceCount(att.sakit);
    const i = clampAttendanceCount(att.ijin);
    const a = clampAttendanceCount(att.alfa);
    const { hadir, nilaiKehadiran } = calculateAttendance({ sakit: s, ijin: i, alfa: a }, config);
    totalSakit += s;
    totalIjin += i;
    totalAlfa += a;
    totalHadir += hadir;
    sumNilaiKehadiran += nilaiKehadiran;
  }

  const grandTotal = totalHadir + totalSakit + totalIjin + totalAlfa;
  const pct = (part: number) => (grandTotal > 0 ? Math.round((part / grandTotal) * 100) : 0);

  return {
    totalStudents: attendances.length,
    totalSakit,
    totalIjin,
    totalAlfa,
    totalHadir,
    hadirPct: pct(totalHadir),
    sakitPct: pct(totalSakit),
    ijinPct: pct(totalIjin),
    alfaPct: pct(totalAlfa),
    avgNilaiKehadiran: Math.round(sumNilaiKehadiran / attendances.length),
  };
}

export interface ParsedCsvRow {
  nis: string;
  name: string;
  gender: Gender;
  attendance: AttendanceRecord;
}

export function parseAttendanceCsv(csvText: string): ParsedCsvRow[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const rows: ParsedCsvRow[] = [];
  for (const line of lines) {
    const cols = line.split(',').map((c) => c.trim());
    // Skip headers or non-numeric row numbers
    const rowNo = Number(cols[0]);
    if (!Number.isInteger(rowNo) || rowNo <= 0) continue;

    const nis = cols[1] || '';
    const name = cols[2] || '';
    const jkRaw = (cols[3] || '').toUpperCase();
    const gender: Gender = jkRaw === 'L' ? 'L' : 'P';

    if (!nis || !name) continue;

    const sakit = cols[4] !== undefined && cols[4] !== '' ? clampAttendanceCount(Number(cols[4])) : 0;
    const ijin = cols[5] !== undefined && cols[5] !== '' ? clampAttendanceCount(Number(cols[5])) : 0;
    const alfa = cols[6] !== undefined && cols[6] !== '' ? clampAttendanceCount(Number(cols[6])) : 0;

    rows.push({
      nis,
      name,
      gender,
      attendance: { sakit, ijin, alfa },
    });
  }

  return rows;
}

export function sanitizeDocIdSegment(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
}

export function validateCloudActorUid(rawUid: string | null | undefined): string {
  const uid = typeof rawUid === 'string' ? rawUid.trim() : '';
  if (!/^[a-zA-Z0-9_\-]{1,128}$/.test(uid)) {
    throw new Error(
      'UID akun tidak valid untuk penyimpanan cloud. Silakan logout lalu login ulang.',
    );
  }
  return uid;
}

export function buildGradeRecordId(
  semester: '1' | '2',
  rombel: RombelId,
  subjectId: string,
  studentId: string,
): string {
  const raw = `${semester}_${rombel}_${subjectId}_${studentId}`;
  return sanitizeDocIdSegment(raw);
}

export function findGradeRecordForStudent(
  grades: Record<string, StudentSubjectGrade>,
  studentId: string,
  rombel: RombelId,
  subjectId: string,
  semester: '1' | '2',
): StudentSubjectGrade | undefined {
  const rawKey = `${semester}_${rombel}_${subjectId}_${studentId}`;
  if (grades[rawKey]) return grades[rawKey];
  const safeKey = sanitizeDocIdSegment(rawKey);
  if (grades[safeKey]) return grades[safeKey];
  const cleanSubjectId = sanitizeSubjectId(subjectId);
  const cleanStudentId = sanitizeDocIdSegment(studentId);
  for (const candidate of Object.values(grades)) {
    if (
      candidate.semester === semester &&
      candidate.rombel === rombel &&
      sanitizeSubjectId(candidate.subjectId) === cleanSubjectId &&
      (candidate.studentId === studentId || sanitizeDocIdSegment(candidate.studentId) === cleanStudentId)
    ) {
      return candidate;
    }
  }
  return undefined;
}

export function sanitizeKktpScores(
  rawKktp: unknown,
): Partial<Record<`tp${number}`, Array<number | null>>> | undefined {
  if (!rawKktp || typeof rawKktp !== 'object' || Array.isArray(rawKktp)) return undefined;
  const out: Partial<Record<`tp${number}`, Array<number | null>>> = {};
  let hasAny = false;
  for (let i = 1; i <= 10; i++) {
    const key = `tp${i}` as `tp${number}`;
    const arr = (rawKktp as Record<string, unknown>)[key];
    if (Array.isArray(arr)) {
      out[key] = arr.slice(0, 8).map((v) => clampScore(typeof v === 'number' ? v : null));
      hasAny = true;
    }
  }
  return hasAny ? out : undefined;
}

export function buildSubjectGradeCloudFields(
  grade: StudentSubjectGrade,
  actorUid: string,
): {
  gradeId: string;
  createIdentityFields: {
    studentId: string;
    rombel: RombelId;
    subjectId: string;
    semester: '1' | '2';
    authorId: string;
  };
  mutableFields: Record<string, unknown>;
} {
  const cleanStudentId = sanitizeDocIdSegment(grade.studentId);
  const cleanSubjectId = sanitizeSubjectId(grade.subjectId);
  const cleanSemester: '1' | '2' = grade.semester === '2' ? '2' : '1';
  const gradeId = sanitizeDocIdSegment(
    grade.id || `${cleanSemester}_${grade.rombel}_${cleanSubjectId}_${cleanStudentId}`,
  );
  const kktpScores = sanitizeKktpScores(grade.kktpScores);

  const mutableFields: Record<string, unknown> = {
    sakit: clampAttendanceCount(grade.attendance.sakit),
    ijin: clampAttendanceCount(grade.attendance.ijin),
    alfa: clampAttendanceCount(grade.attendance.alfa),
    keaktifan: clampScore(grade.participation?.keaktifan),
    sikap: clampScore(grade.participation?.sikap),
    tp1: clampScore(grade.formative.tp1),
    tp2: clampScore(grade.formative.tp2),
    tp3: clampScore(grade.formative.tp3),
    tp4: clampScore(grade.formative.tp4),
    tp5: clampScore(grade.formative.tp5),
    tp6: clampScore(grade.formative.tp6),
    tp7: clampScore(grade.formative.tp7),
    tp8: clampScore(grade.formative.tp8),
    tp9: clampScore(grade.formative.tp9),
    tp10: clampScore(grade.formative.tp10),
    ...(kktpScores ? { kktpScores } : {}),
    slm1: clampScore(grade.summative.slm1),
    slm2: clampScore(grade.summative.slm2),
    slm3: clampScore(grade.summative.slm3),
    slm4: clampScore(grade.summative.slm4),
    slm5: clampScore(grade.summative.slm5),
    slm6: clampScore(grade.summative.slm6),
    slm7: clampScore(grade.summative.slm7),
    slm8: clampScore(grade.summative.slm8),
    sas: clampScore(grade.summative.sas),
    customDescription: (grade.customDescription || '').slice(0, 500),
    updatedBy: actorUid,
  };

  return {
    gradeId,
    createIdentityFields: {
      studentId: cleanStudentId,
      rombel: grade.rombel,
      subjectId: cleanSubjectId,
      semester: cleanSemester,
      authorId: actorUid,
    },
    mutableFields,
  };
}

function areCloudFieldValuesEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') {
    return false;
  }
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

function isMissingLegacyStringField(data: Record<string, unknown>, key: string): boolean {
  if (!(key in data)) return true;
  const val = data[key];
  return val === null || val === undefined || (typeof val === 'string' && val.trim() === '');
}

export function buildSubjectGradeUpdatePayload(
  existingData: Record<string, unknown>,
  createIdentityFields: {
    studentId: string;
    rombel: RombelId;
    subjectId: string;
    semester: '1' | '2';
    authorId: string;
  },
  mutableFields: Record<string, unknown>,
): {
  updateFields: Record<string, unknown>;
  needsCreatedAtBackfill: boolean;
} {
  const updateFields: Record<string, unknown> = {};

  // Backfill legacy docs when the identity/audit key is absent, null, or empty string
  if (isMissingLegacyStringField(existingData, 'studentId')) {
    updateFields.studentId = createIdentityFields.studentId;
  }
  if (isMissingLegacyStringField(existingData, 'rombel')) {
    updateFields.rombel = createIdentityFields.rombel;
  }
  if (isMissingLegacyStringField(existingData, 'subjectId')) {
    updateFields.subjectId = createIdentityFields.subjectId;
  }
  if (isMissingLegacyStringField(existingData, 'semester')) {
    updateFields.semester = createIdentityFields.semester;
  }
  if (isMissingLegacyStringField(existingData, 'authorId')) {
    updateFields.authorId = createIdentityFields.authorId;
  }

  for (const [key, nextVal] of Object.entries(mutableFields)) {
    if (key === 'updatedBy') {
      if (existingData.updatedBy !== nextVal) {
        updateFields.updatedBy = nextVal;
      }
      continue;
    }
    const hasExisting = key in existingData;
    const prevVal = hasExisting ? existingData[key] : undefined;
    if (!hasExisting && nextVal === null) {
      continue;
    }
    if (!hasExisting || !areCloudFieldValuesEqual(prevVal, nextVal)) {
      updateFields[key] = nextVal;
    }
  }

  // Clear previously stored kktpScores if all KKTP values were removed
  if (
    !('kktpScores' in mutableFields) &&
    'kktpScores' in existingData &&
    existingData.kktpScores !== null
  ) {
    updateFields.kktpScores = null;
  }

  return {
    updateFields,
    needsCreatedAtBackfill:
      !('createdAt' in existingData) || existingData.createdAt === null || existingData.createdAt === undefined,
  };
}

export function createEmptyGrade(
  studentId: string,
  rombel: RombelId,
  subjectId: string,
  semester: '1' | '2',
): StudentSubjectGrade {
  return {
    id: buildGradeRecordId(semester, rombel, subjectId, studentId),
    studentId,
    rombel,
    subjectId,
    semester,
    attendance: { sakit: 0, ijin: 0, alfa: 0 },
    participation: { keaktifan: null, sikap: null },
    formative: { tp1: null, tp2: null, tp3: null, tp4: null },
    summative: { slm1: null, slm2: null, sas: null },
  };
}

export function makeDefaultParticipation(): ParticipationAttitudeScores {
  return { keaktifan: null, sikap: null };
}

export function makeDefaultFormative(): FormativeScores {
  return { tp1: null, tp2: null, tp3: null, tp4: null };
}

export function makeDefaultSummative(): SummativeScores {
  return { slm1: null, slm2: null, sas: null };
}

export function canEditSubjectGrade(
  subjectId: string,
  rombel: RombelId,
  subjects: SubjectInfo[],
  isAdmin: boolean,
  teacherMember?: {
    role?: 'admin' | 'teacher';
    assignedSubjectIds?: string[];
    assignedRombels?: RombelId[];
  } | null,
  currentUserUid?: string,
): boolean {
  if (!isSubjectAssignedToRombel(subjectId, rombel, subjects)) {
    return false;
  }
  if (isAdmin) {
    return Boolean(subjectId && rombel);
  }
  if (teacherMember === undefined && currentUserUid === undefined) {
    return true;
  }
  if (!teacherMember) {
    return false;
  }
  const allowedSubjects = teacherMember.assignedSubjectIds || [];
  if (!allowedSubjects.includes(subjectId)) {
    return false;
  }
  const allowedRombels = teacherMember.assignedRombels || [];
  if (allowedRombels.length > 0 && !allowedRombels.includes(rombel)) {
    return false;
  }
  return true;
}

export function canManageSubject(
  _subject: Pick<SubjectInfo, 'id' | 'authorId'>,
  isAdmin: boolean,
  _teacherMember?: {
    role?: 'admin' | 'teacher';
    assignedSubjectIds?: string[];
  } | null,
  _currentUserUid?: string,
): boolean {
  // Master mata pelajaran hanya boleh dikelola oleh Operator/Admin sekolah.
  // Guru biasa mengelola perangkat pembelajaran (TP/KKTP/Materi) pada ruang lingkup penugasan resminya.
  return Boolean(isAdmin);
}

export function canDeleteSubject(
  _subject: Pick<SubjectInfo, 'authorId'>,
  isAdmin: boolean,
  _currentUserUid?: string,
): boolean {
  // Penghapusan / penonaktifan master mata pelajaran hanya boleh dilakukan Operator/Admin sekolah.
  return Boolean(isAdmin);
}

export function sanitizeSubjectId(raw: string): string {
  const trimmed = raw.trim();
  if (/^[a-zA-Z0-9_\-]{1,64}$/.test(trimmed)) {
    return trimmed;
  }
  return (
    trimmed
      .replace(/[^a-zA-Z0-9_\-]/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 64) || 'mapel'
  );
}

export function filterSubjectsForTeacher(
  subjects: SubjectInfo[],
  isAdmin: boolean,
  teacherMember?: {
    role?: 'admin' | 'teacher';
    assignedSubjectIds?: string[];
    assignedRombels?: RombelId[];
  } | null,
  availableRombels: RombelId[] = ALL_ROMBELS,
  _currentUserUid?: string,
): SubjectInfo[] {
  if (isAdmin) {
    return subjects;
  }
  const assignedSubIds = new Set(teacherMember?.assignedSubjectIds || []);
  if (assignedSubIds.size === 0) {
    return [];
  }
  const assignedRombels = teacherMember?.assignedRombels || [];
  const hasRombelRestriction = assignedRombels.length > 0;

  const filtered: SubjectInfo[] = [];
  for (const subject of subjects) {
    if (!assignedSubIds.has(subject.id)) continue;
    if (!hasRombelRestriction) {
      filtered.push(subject);
      continue;
    }
    const effective = getEffectiveRombelsForSubject(subject, availableRombels);
    const intersected = effective.filter((r) => assignedRombels.includes(r));
    if (intersected.length > 0) {
      filtered.push({
        ...subject,
        rombels: intersected,
      });
    }
  }
  return filtered;
}

export function filterGradesForTeacher<
  T extends { subjectId: string; rombel: RombelId },
>(
  grades: Record<string, T>,
  isAdmin: boolean,
  teacherMember?: {
    role?: 'admin' | 'teacher';
    assignedSubjectIds?: string[];
    assignedRombels?: RombelId[];
  } | null,
  _subjects: SubjectInfo[] = [],
  _currentUserUid?: string,
): Record<string, T> {
  if (isAdmin) {
    return grades;
  }
  const assignedSubIds = new Set(teacherMember?.assignedSubjectIds || []);
  if (assignedSubIds.size === 0) {
    return {};
  }
  const assignedRombels = teacherMember?.assignedRombels || [];
  const hasRombelRestriction = assignedRombels.length > 0;
  const out: Record<string, T> = {};
  for (const [k, g] of Object.entries(grades)) {
    if (!assignedSubIds.has(g.subjectId)) continue;
    if (hasRombelRestriction && !assignedRombels.includes(g.rombel)) continue;
    out[k] = g;
  }
  return out;
}

export function getEffectiveAdminRombels(
  students: Student[],
  subjects: SubjectInfo[],
  school?: Pick<SchoolProfile, 'homeroomTeachers' | 'classProfiles'> | null,
): RombelId[] {
  const schoolRombels = getEffectiveSchoolRombels(students, school);
  const assigned = getAssignedRombels(subjects, schoolRombels);
  const combined = new Set<RombelId>([...schoolRombels, ...assigned]);
  return Array.from(combined).sort(compareRombelIds);
}

export interface AdminLedgerCell {
  subject: SubjectInfo;
  resolvedSubject: SubjectInfo;
  record: StudentSubjectGrade;
  summary: ComputedGradeSummary;
  isAssignedToRombel: boolean;
}

export interface AdminLedgerRow {
  student: Student;
  cells: AdminLedgerCell[];
  gradedCount: number;
  averageFinal: number | null;
}

export function buildAdminLedgerRows(
  students: Student[],
  subjects: SubjectInfo[],
  grades: Record<string, StudentSubjectGrade>,
  config: GradingConfig,
  rombelFilter: RombelId | 'ALL',
  semester: '1' | '2',
  searchQuery = '',
  resolveSubjectOverride?: (subject: SubjectInfo, rombel: RombelId) => SubjectInfo,
): AdminLedgerRow[] {
  const q = searchQuery.trim().toLowerCase();
  const filteredStudents = students
    .filter((s) => (rombelFilter === 'ALL' ? true : s.rombel === rombelFilter))
    .filter((s) => {
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.nis.toLowerCase().includes(q) ||
        Boolean(s.nik && s.nik.toLowerCase().includes(q)) ||
        s.rombel.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      const rCmp = compareRombelIds(a.rombel, b.rombel);
      if (rCmp !== 0) return rCmp;
      const nCmp = a.name.localeCompare(b.name, 'id', { sensitivity: 'base' });
      if (nCmp !== 0) return nCmp;
      return a.nis.localeCompare(b.nis, undefined, { numeric: true });
    });

  return filteredStudents.map((student) => {
    const cells: AdminLedgerCell[] = subjects.map((subject) => {
      const resolvedSubject = resolveSubjectOverride
        ? resolveSubjectOverride(subject, student.rombel)
        : resolveSubjectForRombel(subject, student.rombel);
      const gradeKey = `${semester}_${student.rombel}_${resolvedSubject.id}_${student.id}`;
      const record =
        grades[gradeKey] ||
        createEmptyGrade(student.id, student.rombel, resolvedSubject.id, semester);
      const summary = computeGradeSummary(student.name, resolvedSubject, record, config);
      const assigned = isSubjectAssignedToRombel(subject.id, student.rombel, subjects);
      return {
        subject,
        resolvedSubject,
        record,
        summary,
        isAssignedToRombel: assigned,
      };
    });

    const scoredValues = cells
      .map((c) => c.summary.nilaiRapor)
      .filter((n): n is number => n !== null);
    const averageFinal =
      scoredValues.length > 0
        ? Math.round(scoredValues.reduce((acc, v) => acc + v, 0) / scoredValues.length)
        : null;

    return {
      student,
      cells,
      gradedCount: scoredValues.length,
      averageFinal,
    };
  });
}

export interface GradebookColumnAverages {
  sakit: number | null;
  ijin: number | null;
  alfa: number | null;
  hadir: number | null;
  nilaiKehadiran: number | null;
  keaktifan: number | null;
  sikap: number | null;
  tpKktp: Array<Array<number | null>>;
  tpAvg: Array<number | null>;
  rataFormatif: number | null;
  slm: Array<number | null>;
  rataSumatif: number | null;
  sas: number | null;
  nilaiRapor: number | null;
  predikat: PredikatInfo;
}

export function computeGradebookColumnAverages(
  rows: ReadonlyArray<{
    record: Pick<StudentSubjectGrade, 'attendance' | 'participation' | 'formative' | 'kktpScores' | 'summative'>;
    summary: ComputedGradeSummary;
  }>,
  tpKeys: ReadonlyArray<`tp${number}`>,
  tpKktpCounts: ReadonlyArray<number>,
  slmKeys: ReadonlyArray<`slm${number}`>,
): GradebookColumnAverages {
  if (rows.length === 0) {
    return {
      sakit: null,
      ijin: null,
      alfa: null,
      hadir: null,
      nilaiKehadiran: null,
      keaktifan: null,
      sikap: null,
      tpKktp: tpKeys.map((_, idx) => Array.from({ length: tpKktpCounts[idx] ?? 1 }, () => null)),
      tpAvg: tpKeys.map(() => null),
      rataFormatif: null,
      slm: slmKeys.map(() => null),
      rataSumatif: null,
      sas: null,
      nilaiRapor: null,
      predikat: getPredikat(null),
    };
  }

  const tpKktp = tpKeys.map((field, tpIdx) => {
    const count = tpKktpCounts[tpIdx] ?? 1;
    return Array.from({ length: count }, (_, kIdx) =>
      calculateAverage(
        rows.map((r) => getKktpScoresForTp(r.record, field, count)[kIdx] ?? null),
      ),
    );
  });

  const tpAvg = tpKeys.map((field, tpIdx) => {
    const count = tpKktpCounts[tpIdx] ?? 1;
    return calculateAverage(
      rows.map((r) => calculateAverage(getKktpScoresForTp(r.record, field, count))),
    );
  });

  const slm = slmKeys.map((field) =>
    calculateAverage(rows.map((r) => clampScore(r.record.summative[field] ?? null))),
  );

  const nilaiRapor = calculateAverage(rows.map((r) => r.summary.nilaiRapor));

  return {
    sakit: calculateAverage(rows.map((r) => clampAttendanceCount(r.record.attendance.sakit))),
    ijin: calculateAverage(rows.map((r) => clampAttendanceCount(r.record.attendance.ijin))),
    alfa: calculateAverage(rows.map((r) => clampAttendanceCount(r.record.attendance.alfa))),
    hadir: calculateAverage(rows.map((r) => r.summary.hadir)),
    nilaiKehadiran: calculateAverage(rows.map((r) => r.summary.nilaiKehadiran)),
    keaktifan: calculateAverage(rows.map((r) => r.summary.keaktifan)),
    sikap: calculateAverage(rows.map((r) => r.summary.sikap)),
    tpKktp,
    tpAvg,
    rataFormatif: calculateAverage(rows.map((r) => r.summary.rataFormatif)),
    slm,
    rataSumatif: calculateAverage(rows.map((r) => r.summary.rataSumatif)),
    sas: calculateAverage(rows.map((r) => r.summary.sas)),
    nilaiRapor,
    predikat: getPredikat(nilaiRapor),
  };
}

export function getSubjectTeacherSearchNames(
  subject: Pick<SubjectInfo, 'teacherName' | 'gradeConfigs'>,
): string[] {
  const names: string[] = [];
  const primary = subject.teacherName?.trim();
  if (primary) {
    names.push(primary);
  }
  if (subject.gradeConfigs) {
    for (const cfg of Object.values(subject.gradeConfigs)) {
      const gradeTeacher = cfg?.teacherName?.trim();
      if (gradeTeacher && !names.some((n) => n.toLowerCase() === gradeTeacher.toLowerCase())) {
        names.push(gradeTeacher);
      }
    }
  }
  return names;
}

export function filterSubjectsByQuery<
  T extends Pick<SubjectInfo, 'code' | 'referenceCode' | 'name' | 'shortName' | 'teacherName' | 'gradeConfigs'>,
>(subjects: T[], query: string): T[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return subjects;
  const terms = normalized.split(/\s+/).filter(Boolean);
  return subjects.filter((subject) => {
    const teacherNames = getSubjectTeacherSearchNames(subject);
    const haystack = [
      subject.code || '',
      subject.referenceCode || '',
      subject.name || '',
      subject.shortName || '',
      ...teacherNames,
    ]
      .join(' ')
      .toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}

export const DEFAULT_SUBJECT_KKM = 70;

export function clampSubjectKkm(
  val: number | null | undefined,
  fallback: number = DEFAULT_SUBJECT_KKM,
): number {
  const safeFallback =
    typeof fallback === 'number' && !Number.isNaN(fallback)
      ? Math.max(0, Math.min(100, Math.round(fallback)))
      : DEFAULT_SUBJECT_KKM;
  if (val === null || val === undefined || typeof val !== 'number' || Number.isNaN(val)) {
    return safeFallback;
  }
  return Math.max(0, Math.min(100, Math.round(val)));
}

export function resolveSubjectKkm(
  subject?: Pick<SubjectInfo, 'kkm'> | null,
  fallbackKkm: number = DEFAULT_SUBJECT_KKM,
): number {
  return clampSubjectKkm(subject?.kkm, fallbackKkm);
}

export function normalizeTpKktpLabels(
  rawLabels: unknown,
  tpCount: number,
  tpKktpCounts?: number[],
  fallbackLabels?: Partial<Record<`tp${number}`, string[]>>,
  options?: { trim?: boolean; omitEmpty?: boolean },
): Partial<Record<`tp${number}`, string[]>> {
  const count = clampTpCount(tpCount);
  const counts = normalizeTpKktpCounts(tpKktpCounts, count);
  const src =
    rawLabels && typeof rawLabels === 'object' ? (rawLabels as Record<string, unknown>) : null;
  const out: Partial<Record<`tp${number}`, string[]>> = {};

  for (let idx = 0; idx < count; idx++) {
    const key = `tp${idx + 1}` as `tp${number}`;
    const kktpCount = counts[idx] ?? 1;
    const rawArr = Array.isArray(src?.[key])
      ? (src![key] as unknown[])
      : Array.isArray(fallbackLabels?.[key])
        ? (fallbackLabels![key] as unknown[])
        : [];
    const normalizedArr = Array.from({ length: kktpCount }, (_, kIdx) => {
      const val = rawArr[kIdx];
      const str = typeof val === 'string' ? val : val != null ? String(val) : '';
      return (options?.trim ? str.trim() : str).slice(0, 100);
    });
    if (!options?.omitEmpty || normalizedArr.some((item) => item.trim().length > 0)) {
      out[key] = normalizedArr;
    }
  }

  return out;
}

export function getKktpLabelForTp(
  subject: Pick<SubjectInfo, 'tpKktpLabels'> | null | undefined,
  tpIndex: number,
  kktpIndex: number,
): string {
  const key = `tp${tpIndex + 1}` as `tp${number}`;
  const raw = subject?.tpKktpLabels?.[key]?.[kktpIndex];
  return typeof raw === 'string' ? raw.trim() : '';
}

export function getKurikulumMerdekaPhase(
  rombelOrGrade: RombelId | GradeLevel,
): { phase: 'A' | 'B' | 'C'; label: string } {
  const grade = getGradeLevelFromRombel(rombelOrGrade);
  if (grade <= 2) {
    return { phase: 'A', label: 'Fase A (Kelas 1–2)' };
  }
  if (grade <= 4) {
    return { phase: 'B', label: 'Fase B (Kelas 3–4)' };
  }
  return { phase: 'C', label: 'Fase C (Kelas 5–6)' };
}

export function clampClassCapacity(val: unknown): number | undefined {
  if (val === null || val === undefined || val === '') return undefined;
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num) || num <= 0) return undefined;
  return Math.max(1, Math.min(100, Math.round(num)));
}

export function normalizeClassProfile(
  rombel: RombelId,
  raw?: Partial<ClassProfile> | null,
  fallbackHomeroom?: string,
): ClassProfile {
  const homeroomRaw =
    typeof raw?.homeroomTeacher === 'string'
      ? raw.homeroomTeacher
      : typeof fallbackHomeroom === 'string'
        ? fallbackHomeroom
        : '';
  const homeroomTeacher = homeroomRaw.trim().slice(0, 100);
  const homeroomTeacherUid =
    typeof raw?.homeroomTeacherUid === 'string' && raw.homeroomTeacherUid.trim()
      ? sanitizeDocIdSegment(raw.homeroomTeacherUid.trim())
      : '';
  const homeroomTeacherNip =
    typeof raw?.homeroomTeacherNip === 'string' ? raw.homeroomTeacherNip.trim().slice(0, 40) : '';
  const assistantTeacher =
    typeof raw?.assistantTeacher === 'string' ? raw.assistantTeacher.trim().slice(0, 100) : '';
  const assistantTeacherNip =
    typeof raw?.assistantTeacherNip === 'string' ? raw.assistantTeacherNip.trim().slice(0, 40) : '';
  const assistantRole =
    typeof raw?.assistantRole === 'string' ? raw.assistantRole.trim().slice(0, 60) : '';
  const room = typeof raw?.room === 'string' ? raw.room.trim().slice(0, 60) : '';
  const capacity = clampClassCapacity(raw?.capacity);
  const notes = typeof raw?.notes === 'string' ? raw.notes.trim().slice(0, 300) : '';
  const referenceCode =
    typeof raw?.referenceCode === 'string' && raw.referenceCode.trim()
      ? raw.referenceCode.trim().toUpperCase().slice(0, 40)
      : '';
  const gradeLevelCode =
    typeof raw?.gradeLevelCode === 'string' && raw.gradeLevelCode.trim()
      ? raw.gradeLevelCode.trim().toUpperCase().slice(0, 24)
      : '';
  const homeroomAssignmentCode =
    typeof raw?.homeroomAssignmentCode === 'string' && raw.homeroomAssignmentCode.trim()
      ? raw.homeroomAssignmentCode.trim().toUpperCase().slice(0, 40)
      : '';

  return {
    rombel,
    ...(referenceCode ? { referenceCode } : {}),
    ...(gradeLevelCode ? { gradeLevelCode } : {}),
    ...(homeroomAssignmentCode ? { homeroomAssignmentCode } : {}),
    homeroomTeacher,
    ...(homeroomTeacherUid ? { homeroomTeacherUid } : {}),
    ...(homeroomTeacherNip ? { homeroomTeacherNip } : {}),
    ...(assistantTeacher ? { assistantTeacher } : {}),
    ...(assistantTeacherNip ? { assistantTeacherNip } : {}),
    ...(assistantRole ? { assistantRole } : {}),
    ...(room ? { room } : {}),
    ...(capacity !== undefined ? { capacity } : {}),
    ...(notes ? { notes } : {}),
  };
}

export function sanitizeClassProfiles(
  raw: unknown,
  legacyHomeroomTeachers?: Record<string, string>,
): Record<RombelId, ClassProfile> {
  const out: Record<RombelId, ClassProfile> = {};
  const keys = new Set<RombelId>();

  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const key of Object.keys(raw as Record<string, unknown>)) {
      if (isValidRombelId(key)) keys.add(key);
    }
  }
  if (legacyHomeroomTeachers && typeof legacyHomeroomTeachers === 'object') {
    for (const [key, val] of Object.entries(legacyHomeroomTeachers)) {
      if (isValidRombelId(key) && typeof val === 'string' && val.trim().length > 0) {
        keys.add(key);
      }
    }
  }

  const sortedKeys = Array.from(keys).sort(compareRombelIds).slice(0, 60);
  const rawMap =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, Partial<ClassProfile>>)
      : {};

  for (const rombel of sortedKeys) {
    const entry = rawMap[rombel];
    const fallbackHomeroom = legacyHomeroomTeachers?.[rombel];
    out[rombel] = normalizeClassProfile(rombel, entry, fallbackHomeroom);
  }

  return out;
}

export function syncHomeroomTeachersAndClassProfiles(school: SchoolProfile): SchoolProfile {
  const sanitizedProfiles = sanitizeClassProfiles(school.classProfiles, school.homeroomTeachers);
  const nextHomeroomTeachers: Record<RombelId, string> = {};

  for (const [rombel, rawName] of Object.entries(school.homeroomTeachers || {})) {
    if (!isValidRombelId(rombel) || typeof rawName !== 'string') continue;
    const clean = rawName.trim().slice(0, 100);
    if (clean) {
      nextHomeroomTeachers[rombel] = clean;
      if (sanitizedProfiles[rombel] && !sanitizedProfiles[rombel].homeroomTeacher) {
        sanitizedProfiles[rombel] = {
          ...sanitizedProfiles[rombel],
          homeroomTeacher: clean,
        };
      }
    }
  }

  for (const [rombel, profile] of Object.entries(sanitizedProfiles)) {
    const cleanTeacher = profile.homeroomTeacher.trim().slice(0, 100);
    if (cleanTeacher) {
      nextHomeroomTeachers[rombel] = cleanTeacher;
    } else if (!profile.homeroomTeacher) {
      delete nextHomeroomTeachers[rombel];
    }
  }

  return {
    ...school,
    homeroomTeachers: nextHomeroomTeachers,
    classProfiles: sanitizedProfiles,
  };
}

export function setHomeroomTeacherInSchool(
  school: SchoolProfile,
  rombel: RombelId,
  teacherName: string,
): SchoolProfile {
  if (!isValidRombelId(rombel)) return school;
  const cleanName = teacherName.slice(0, 100);
  const existingProfiles = sanitizeClassProfiles(school.classProfiles, school.homeroomTeachers);
  const existingProfile = existingProfiles[rombel] || normalizeClassProfile(rombel);

  const nextHomeroomTeachers = {
    ...(school.homeroomTeachers || {}),
    [rombel]: cleanName,
  };

  const nextProfiles = {
    ...existingProfiles,
    [rombel]: {
      ...existingProfile,
      rombel,
      homeroomTeacher: cleanName,
    },
  };

  return {
    ...school,
    homeroomTeachers: nextHomeroomTeachers,
    classProfiles: nextProfiles,
  };
}

export function getEffectiveSchoolRombels(
  students: Student[],
  school?: Pick<SchoolProfile, 'homeroomTeachers' | 'classProfiles'> | null,
): RombelId[] {
  const set = new Set<RombelId>(getSchoolRombelsFromStudents(students));
  if (school?.classProfiles) {
    for (const key of Object.keys(school.classProfiles)) {
      if (isValidRombelId(key)) {
        set.add(key);
      }
    }
  }
  if (school?.homeroomTeachers) {
    for (const [key, val] of Object.entries(school.homeroomTeachers)) {
      if (isValidRombelId(key) && typeof val === 'string' && val.trim().length > 0) {
        set.add(key);
      }
    }
  }
  return Array.from(set).sort(compareRombelIds);
}

export interface ClassDirectorySummary {
  rombel: RombelId;
  gradeLevel: GradeLevel;
  phase: 'A' | 'B' | 'C';
  phaseLabel: string;
  profile: ClassProfile;
  totalStudents: number;
  maleCount: number;
  femaleCount: number;
  subjectCount: number;
  assignedTeachers: string[];
  gradedStudentCount: number;
  averageScore: number | null;
  occupancyPct: number | null;
}

export function computeClassDirectorySummaries(params: {
  rombels: RombelId[];
  students: Student[];
  subjects: SubjectInfo[];
  grades: Record<string, StudentSubjectGrade>;
  school: Pick<SchoolProfile, 'homeroomTeachers' | 'classProfiles'>;
  config: GradingConfig;
  semester: Semester;
}): ClassDirectorySummary[] {
  const { rombels, students, subjects, grades, school, config, semester } = params;
  const sanitizedProfiles = sanitizeClassProfiles(school.classProfiles, school.homeroomTeachers);
  const sortedRombels = Array.from(new Set(rombels.filter(isValidRombelId))).sort(compareRombelIds);

  return sortedRombels.map((rombel) => {
    const gradeLevel = getGradeLevelFromRombel(rombel);
    const phaseInfo = getKurikulumMerdekaPhase(gradeLevel);
    const profile =
      sanitizedProfiles[rombel] ||
      normalizeClassProfile(rombel, undefined, school.homeroomTeachers?.[rombel]);

    const classStudents = students.filter((s) => s.rombel === rombel);
    const maleCount = classStudents.filter((s) => s.gender === 'L').length;
    const femaleCount = classStudents.filter((s) => s.gender === 'P').length;
    const totalStudents = classStudents.length;

    const rombelSubjects = getSubjectsForRombel(rombel, subjects);
    const teacherSet = new Set<string>();
    for (const sub of rombelSubjects) {
      const resolved = resolveSubjectForRombel(sub, rombel);
      const tName = resolved.teacherName?.trim();
      if (tName) teacherSet.add(tName);
    }

    const studentAverages: number[] = [];
    for (const student of classStudents) {
      const scores: number[] = [];
      for (const sub of rombelSubjects) {
        const resolved = resolveSubjectForRombel(sub, rombel);
        const rec = findGradeRecordForStudent(
          grades,
          student.id,
          rombel,
          resolved.id,
          semester,
        );
        if (!rec) continue;
        const summary = computeGradeSummary(student.name, resolved, rec, config);
        if (summary.nilaiRapor !== null) {
          scores.push(summary.nilaiRapor);
        }
      }
      if (scores.length > 0) {
        const avg = calculateAverage(scores);
        if (avg !== null) studentAverages.push(avg);
      }
    }

    const occupancyPct =
      profile.capacity && profile.capacity > 0
        ? Math.round((totalStudents / profile.capacity) * 100)
        : null;

    return {
      rombel,
      gradeLevel,
      phase: phaseInfo.phase,
      phaseLabel: phaseInfo.label,
      profile,
      totalStudents,
      maleCount,
      femaleCount,
      subjectCount: rombelSubjects.length,
      assignedTeachers: Array.from(teacherSet),
      gradedStudentCount: studentAverages.length,
      averageScore: calculateAverage(studentAverages),
      occupancyPct,
    };
  });
}

