import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AdminUserRecord,
  FormativeScores,
  GradeLevel,
  GradingConfig,
  RombelId,
  SchoolProfile,
  SchoolWorkspaceSummary,
  Semester,
  Student,
  StudentRaporNote,
  StudentSubjectGrade,
  SubjectGradeConfig,
  SubjectInfo,
  SummativeScores,
} from '../types/rapor';
import {
  ALL_ROMBELS,
  clampAttendanceCount,
  clampScore,
  clampSlmCount,
  clampTpCount,
  DEFAULT_GRADING_CONFIG,
  DEFAULT_SCHOOL_PROFILE,
  getEffectiveRombelsForSubject,
  isValidRombelId,
  SUBJECTS,
} from '../utils/grading';

const LOCAL_STORAGE_KEY = 'erapor_sd_workspace_v1';
export const PRIMARY_ADMIN_EMAIL = 'nauvaljaiz.hk@gmail.com';

export function isBootstrappedAdminEmail(email: string | null | undefined): boolean {
  return Boolean(email && email.trim().toLowerCase() === PRIMARY_ADMIN_EMAIL);
}

export interface RaporWorkspaceState {
  students: Student[];
  subjects: SubjectInfo[];
  grades: Record<string, StudentSubjectGrade>;
  notes: Record<string, StudentRaporNote>;
  config: GradingConfig;
  school: SchoolProfile;
}

function normalizeGradeConfigs(
  rawConfigs: unknown,
  fallbackTpCount: number,
  fallbackSlmCount: number,
  fallbackTpLabels: string[],
): Partial<Record<GradeLevel, SubjectGradeConfig>> | undefined {
  if (!rawConfigs || typeof rawConfigs !== 'object') return undefined;
  const record = rawConfigs as Record<string, unknown>;
  const out: Partial<Record<GradeLevel, SubjectGradeConfig>> = {};
  let hasAny = false;

  for (const lvl of [1, 2, 3, 4, 5, 6] as GradeLevel[]) {
    const entry = record[String(lvl)];
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Partial<SubjectGradeConfig>;
    const tpCount = clampTpCount(typeof obj.tpCount === 'number' ? obj.tpCount : fallbackTpCount);
    const slmCount = clampSlmCount(typeof obj.slmCount === 'number' ? obj.slmCount : fallbackSlmCount);
    const tpLabels = Array.from({ length: tpCount }, (_, i) => {
      const lbl = Array.isArray(obj.tpLabels) ? String(obj.tpLabels[i] || '').trim() : '';
      return (lbl || fallbackTpLabels[i] || `Tujuan Pembelajaran ${i + 1}`).slice(0, 80);
    });
    const teacherName =
      typeof obj.teacherName === 'string' ? obj.teacherName.trim().slice(0, 100) : '';
    out[lvl] = {
      tpCount,
      slmCount,
      tpLabels,
      ...(teacherName ? { teacherName } : {}),
    };
    hasAny = true;
  }

  return hasAny ? out : undefined;
}

function normalizeSubjectInfo(raw: Partial<SubjectInfo>, idx: number): SubjectInfo | null {
  if (!raw || typeof raw !== 'object') return null;
  const cleanId = String(raw.id || '')
    .toLowerCase()
    .replace(/[^a-z0-9_\-]/g, '')
    .slice(0, 32);
  const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 100) : '';
  if (!cleanId || !name) return null;

  const defaultMatch = SUBJECTS.find((s) => s.id === cleanId);
  const code =
    typeof raw.code === 'string' && raw.code.trim()
      ? raw.code.trim().toUpperCase().slice(0, 16)
      : `MP${idx + 1}`;
  const shortName =
    typeof raw.shortName === 'string' && raw.shortName.trim()
      ? raw.shortName.trim().slice(0, 40)
      : name.slice(0, 24);
  const teacherName =
    typeof raw.teacherName === 'string'
      ? raw.teacherName.trim().slice(0, 100)
      : defaultMatch?.teacherName || '';
  const tpCount = clampTpCount(raw.tpCount);
  const slmCount = clampSlmCount(raw.slmCount);
  const validRombels = Array.isArray(raw.rombels)
    ? raw.rombels.filter((r): r is RombelId => isValidRombelId(r))
    : undefined;
  const tpLabels = Array.isArray(raw.tpLabels)
    ? raw.tpLabels.map((l) => String(l || '').slice(0, 80)).slice(0, 10)
    : [];
  const gradeConfigs = normalizeGradeConfigs(raw.gradeConfigs, tpCount, slmCount, tpLabels);

  return {
    id: cleanId,
    code,
    name,
    shortName,
    teacherName,
    rombels: validRombels && validRombels.length > 0 ? validRombels : undefined,
    grades: Array.isArray(raw.grades) ? raw.grades : undefined,
    minGrade: raw.minGrade,
    tpCount,
    slmCount,
    tpLabels,
    ...(gradeConfigs ? { gradeConfigs } : {}),
  };
}

export function createDefaultWorkspaceState(): RaporWorkspaceState {
  return {
    students: [],
    subjects: [],
    grades: {},
    notes: {},
    config: { ...DEFAULT_GRADING_CONFIG },
    school: {
      ...DEFAULT_SCHOOL_PROFILE,
      homeroomTeachers: {},
    },
  };
}

export function loadLocalWorkspace(): RaporWorkspaceState {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) {
      return createDefaultWorkspaceState();
    }
    const parsed = JSON.parse(raw) as Partial<RaporWorkspaceState>;
    const fallback = createDefaultWorkspaceState();

    // Normalize subjects cleanly (allow empty list for clean production start)
    let normalizedSubjects: SubjectInfo[] = [];
    if (Array.isArray(parsed.subjects) && parsed.subjects.length > 0) {
      normalizedSubjects = parsed.subjects
        .map((s, idx) => normalizeSubjectInfo(s, idx))
        .filter((s): s is SubjectInfo => s !== null);
    }

    // Normalize existing localStorage grades so older saved objects gain participation & dynamic TP/SLM cleanly
    const rawGrades =
      parsed.grades && typeof parsed.grades === 'object' ? parsed.grades : {};
    const normalizedGrades: Record<string, StudentSubjectGrade> = {};
    for (const [k, g] of Object.entries(rawGrades)) {
      if (!g || typeof g !== 'object') continue;
      const seededDefault = { keaktifan: null, sikap: null };
      const formative: FormativeScores = {
        tp1: clampScore(g.formative?.tp1),
        tp2: clampScore(g.formative?.tp2),
        tp3: clampScore(g.formative?.tp3),
        tp4: clampScore(g.formative?.tp4),
      };
      for (let i = 5; i <= 10; i++) {
        const key = `tp${i}` as `tp${number}`;
        if (g.formative && key in g.formative) {
          formative[key] = clampScore(g.formative[key]);
        }
      }

      const summative: SummativeScores = {
        slm1: clampScore(g.summative?.slm1),
        slm2: clampScore(g.summative?.slm2),
        sas: clampScore(g.summative?.sas),
      };
      for (let i = 3; i <= 8; i++) {
        const key = `slm${i}` as `slm${number}`;
        if (g.summative && key in g.summative) {
          summative[key] = clampScore(g.summative[key]);
        }
      }

      normalizedGrades[k] = {
        ...g,
        participation: g.participation
          ? {
              keaktifan: clampScore(g.participation.keaktifan),
              sikap: clampScore(g.participation.sikap),
            }
          : seededDefault,
        formative,
        summative,
      };
    }

    // Normalize config when migrating from earlier versions (pre-participation or pre-separated-SAS)
    let mergedConfig = parsed.config ? { ...fallback.config, ...parsed.config } : fallback.config;
    if (
      parsed.config &&
      parsed.config.bobotKeaktifan === undefined &&
      parsed.config.bobotSikap === undefined &&
      parsed.config.bobotFormatif === 40 &&
      parsed.config.bobotSumatif === 50
    ) {
      mergedConfig = {
        ...fallback.config,
        ...parsed.config,
        bobotKehadiran: parsed.config.bobotKehadiran ?? 10,
        bobotKeaktifan: 10,
        bobotSikap: 10,
        bobotFormatif: 30,
        bobotSumatif: 20,
        bobotSas: 20,
      };
    } else if (parsed.config && parsed.config.bobotSas === undefined) {
      if (parsed.config.bobotSumatif === 40) {
        mergedConfig = {
          ...mergedConfig,
          bobotSumatif: 20,
          bobotSas: 20,
        };
      } else {
        mergedConfig = {
          ...mergedConfig,
          bobotSas: 0,
        };
      }
    }

    return {
      students:
        Array.isArray(parsed.students) && parsed.students.length > 0
          ? parsed.students
          : fallback.students,
      subjects: normalizedSubjects,
      grades: normalizedGrades,
      notes: parsed.notes && typeof parsed.notes === 'object' ? parsed.notes : fallback.notes,
      config: mergedConfig,
      school: parsed.school
        ? {
            ...fallback.school,
            ...parsed.school,
            homeroomTeachers: {
              ...fallback.school.homeroomTeachers,
              ...(parsed.school.homeroomTeachers || {}),
            },
          }
        : fallback.school,
    };
  } catch {
    return createDefaultWorkspaceState();
  }
}

export function saveLocalWorkspace(state: RaporWorkspaceState): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Gagal menyimpan state ke localStorage:', err);
  }
}

export function resetLocalWorkspace(): RaporWorkspaceState {
  const fresh = createDefaultWorkspaceState();
  try {
    localStorage.removeItem(LOCAL_STORAGE_KEY);
  } catch (err) {
    console.warn('Gagal membersihkan data lokal:', err);
  }
  return fresh;
}

function sanitizeHomeroomTeachers(
  raw: unknown,
): Record<RombelId, string> {
  if (!raw || typeof raw !== 'object') return {};
  const entries = Object.entries(raw as Record<string, unknown>);
  const out: Record<RombelId, string> = {};
  let count = 0;
  for (const [k, v] of entries) {
    if (count >= 60) break;
    if (!isValidRombelId(k) || typeof v !== 'string') continue;
    const clean = v.trim().slice(0, 100);
    if (clean) {
      out[k] = clean;
      count++;
    }
  }
  return out;
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
}

function sanitizeSubjectId(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9_\-]/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32) || 'mapel';
}

function getVerifiedActorUid(fallbackUid?: string): string {
  const current = auth.currentUser;
  if (current && current.emailVerified) {
    return current.uid;
  }
  return fallbackUid || '';
}

export async function checkIsAdminUser(): Promise<boolean> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) return false;
  if (isBootstrappedAdminEmail(currentUser.email)) return true;

  const adminId = sanitizeId(currentUser.uid);
  const path = `admins/${adminId}`;
  try {
    const snap = await getDoc(doc(db, 'admins', adminId));
    return snap.exists();
  } catch (error) {
    // Non-admin users may receive permission denied if rule restricts, though admins/{ownUid} allows self-get
    console.warn(`Admin status check skipped at ${path}:`, error);
    return false;
  }
}

export async function listAllCloudSchools(): Promise<SchoolWorkspaceSummary[]> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) return [];
  const path = 'schools';
  try {
    const snap = await getDocs(query(collection(db, path), limit(200)));
    const rows: SchoolWorkspaceSummary[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      rows.push({
        schoolId: docSnap.id,
        ownerId: String(d.ownerId || docSnap.id),
        ownerEmail: typeof d.ownerEmail === 'string' ? d.ownerEmail : '',
        ownerName: typeof d.ownerName === 'string' ? d.ownerName : '',
        schoolName: typeof d.schoolName === 'string' ? d.schoolName : 'Sekolah Dasar',
        academicYear: typeof d.academicYear === 'string' ? d.academicYear : '2025/2026',
        semester: d.semester === '2' ? '2' : '1',
      });
    });
    rows.sort((a, b) => a.schoolName.localeCompare(b.schoolName));
    return rows;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listCloudAdmins(): Promise<AdminUserRecord[]> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) return [];
  const path = 'admins';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    const list: AdminUserRecord[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      list.push({
        uid: String(d.uid || docSnap.id),
        email: String(d.email || ''),
        displayName: String(d.displayName || ''),
        addedBy: String(d.addedBy || ''),
      });
    });
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addCloudAdmin(
  targetUidRaw: string,
  emailRaw: string,
  displayNameRaw: string,
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) return;
  const adminId = sanitizeId(targetUidRaw.trim());
  const path = `admins/${adminId}`;
  const cleanEmail = emailRaw.trim().slice(0, 120);
  const cleanName = (displayNameRaw.trim() || cleanEmail || adminId).slice(0, 100);
  try {
    const ref = doc(db, 'admins', adminId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: adminId,
        email: cleanEmail,
        displayName: cleanName,
        addedBy: currentUser.uid,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        email: cleanEmail,
        displayName: cleanName,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeCloudAdmin(targetUidRaw: string): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) return;
  const adminId = sanitizeId(targetUidRaw.trim());
  const path = `admins/${adminId}`;
  try {
    await deleteDoc(doc(db, 'admins', adminId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Firestore Cloud Persistence (Only called when authenticated with verified email) ---
export async function ensureCloudSchoolDoc(
  targetSchoolIdRaw: string,
  school: SchoolProfile,
  config: GradingConfig,
): Promise<{ school: SchoolProfile; config: GradingConfig }> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const path = `schools/${schoolId}`;

  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) {
    return { school, config };
  }

  let snap;
  try {
    snap = await getDoc(doc(db, 'schools', schoolId));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (!snap.exists()) {
    const ownerEmail =
      schoolId === sanitizeId(currentUser.uid)
        ? (currentUser.email || '').trim().slice(0, 120)
        : (school.ownerEmail || '').trim().slice(0, 120);
    const ownerName =
      schoolId === sanitizeId(currentUser.uid)
        ? (currentUser.displayName || '').trim().slice(0, 100)
        : (school.ownerName || '').trim().slice(0, 100);
    try {
      await setDoc(doc(db, 'schools', schoolId), {
        ownerId: schoolId,
        ownerEmail,
        ownerName,
        schoolName: (school.schoolName.trim() || 'Sekolah Dasar').slice(0, 120),
        npsn: school.npsn.slice(0, 32),
        address: school.address.slice(0, 240),
        academicYear: (school.academicYear.trim() || '2025/2026').slice(0, 20),
        semester: school.semester === '2' ? '2' : '1',
        headmasterName: school.headmasterName.slice(0, 120),
        headmasterNip: school.headmasterNip.slice(0, 40),
        reportDate: school.reportDate.slice(0, 40),
        hariEfektif: Math.max(1, Math.min(365, Math.round(config.hariEfektif || 100))),
        potonganSakit: Math.max(0, Math.min(20, Math.round(config.potonganSakit || 0))),
        potonganIjin: Math.max(0, Math.min(20, Math.round(config.potonganIjin || 0))),
        potonganAlfa: Math.max(0, Math.min(20, Math.round(config.potonganAlfa || 0))),
        bobotKehadiran: Math.max(0, Math.min(100, Math.round(config.bobotKehadiran || 0))),
        bobotKeaktifan: Math.max(0, Math.min(100, Math.round(config.bobotKeaktifan || 0))),
        bobotSikap: Math.max(0, Math.min(100, Math.round(config.bobotSikap || 0))),
        bobotFormatif: Math.max(0, Math.min(100, Math.round(config.bobotFormatif || 0))),
        bobotSumatif: Math.max(0, Math.min(100, Math.round(config.bobotSumatif || 0))),
        bobotSas: Math.max(0, Math.min(100, Math.round(config.bobotSas || 0))),
        kkm: Math.max(0, Math.min(100, Math.round(config.kkm || 70))),
        homeroomTeachers: sanitizeHomeroomTeachers(school.homeroomTeachers),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return {
        school: {
          ...school,
          ownerEmail,
          ownerName,
        },
        config,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }

  const data = snap.data();
  const cloudHomeroom = sanitizeHomeroomTeachers(data.homeroomTeachers);
  return {
    school: {
      ...school,
      ownerEmail: typeof data.ownerEmail === 'string' ? data.ownerEmail : school.ownerEmail,
      ownerName: typeof data.ownerName === 'string' ? data.ownerName : school.ownerName,
      schoolName: typeof data.schoolName === 'string' ? data.schoolName : school.schoolName,
      npsn: typeof data.npsn === 'string' ? data.npsn : school.npsn,
      address: typeof data.address === 'string' ? data.address : school.address,
      academicYear: typeof data.academicYear === 'string' ? data.academicYear : school.academicYear,
      semester: data.semester === '2' ? '2' : '1',
      headmasterName:
        typeof data.headmasterName === 'string' ? data.headmasterName : school.headmasterName,
      headmasterNip:
        typeof data.headmasterNip === 'string' ? data.headmasterNip : school.headmasterNip,
      reportDate: typeof data.reportDate === 'string' ? data.reportDate : school.reportDate,
      homeroomTeachers:
        Object.keys(cloudHomeroom).length > 0 ? cloudHomeroom : school.homeroomTeachers,
    },
    config: {
      hariEfektif: typeof data.hariEfektif === 'number' ? data.hariEfektif : config.hariEfektif,
      potonganSakit:
        typeof data.potonganSakit === 'number' ? data.potonganSakit : config.potonganSakit,
      potonganIjin: typeof data.potonganIjin === 'number' ? data.potonganIjin : config.potonganIjin,
      potonganAlfa: typeof data.potonganAlfa === 'number' ? data.potonganAlfa : config.potonganAlfa,
      bobotKehadiran:
        typeof data.bobotKehadiran === 'number' ? data.bobotKehadiran : config.bobotKehadiran,
      bobotKeaktifan:
        typeof data.bobotKeaktifan === 'number' ? data.bobotKeaktifan : config.bobotKeaktifan,
      bobotSikap: typeof data.bobotSikap === 'number' ? data.bobotSikap : config.bobotSikap,
      bobotFormatif:
        typeof data.bobotFormatif === 'number' ? data.bobotFormatif : config.bobotFormatif,
      bobotSumatif:
        typeof data.bobotSas === 'number'
          ? (typeof data.bobotSumatif === 'number' ? data.bobotSumatif : config.bobotSumatif)
          : data.bobotSumatif === 40
            ? 20
            : (typeof data.bobotSumatif === 'number' ? data.bobotSumatif : config.bobotSumatif),
      bobotSas:
        typeof data.bobotSas === 'number'
          ? data.bobotSas
          : data.bobotSumatif === 40
            ? 20
            : 0,
      kkm: typeof data.kkm === 'number' ? data.kkm : config.kkm,
    },
  };
}

export async function loadCloudOverrides(targetSchoolIdRaw: string): Promise<{
  subjects: SubjectInfo[];
  students: Student[];
  grades: Record<string, StudentSubjectGrade>;
  notes: Record<string, StudentRaporNote>;
}> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const subjectsPath = `schools/${schoolId}/subjects`;
  const studentsPath = `schools/${schoolId}/students`;
  const gradesPath = `schools/${schoolId}/grades`;
  const notesPath = `schools/${schoolId}/notes`;

  const subjectRows: Array<{ sortOrder: number; subject: SubjectInfo }> = [];
  const students: Student[] = [];
  const grades: Record<string, StudentSubjectGrade> = {};
  const notes: Record<string, StudentRaporNote> = {};

  try {
    const subSnap = await getDocs(query(collection(db, subjectsPath), limit(100)));
    subSnap.forEach((docSnap) => {
      const d = docSnap.data();
      const rombels = Array.isArray(d.rombels)
        ? d.rombels.filter((r): r is RombelId => isValidRombelId(r))
        : [];
      const tpLabels = Array.isArray(d.tpLabels)
        ? d.tpLabels.map((l) => String(l || '').slice(0, 80))
        : [];
      const tpCount = clampTpCount(typeof d.tpCount === 'number' ? d.tpCount : 4);
      const slmCount = clampSlmCount(typeof d.slmCount === 'number' ? d.slmCount : 2);
      const gradeConfigs = normalizeGradeConfigs(d.gradeConfigs, tpCount, slmCount, tpLabels);
      const defaultMatch = SUBJECTS.find((s) => s.id === docSnap.id);
      subjectRows.push({
        sortOrder: typeof d.sortOrder === 'number' ? d.sortOrder : 99,
        subject: {
          id: docSnap.id,
          code: String(d.code || docSnap.id.toUpperCase()).slice(0, 16),
          name: String(d.name || docSnap.id).slice(0, 100),
          shortName: String(d.shortName || d.name || docSnap.id).slice(0, 40),
          teacherName:
            typeof d.teacherName === 'string'
              ? d.teacherName.trim().slice(0, 100)
              : defaultMatch?.teacherName || '',
          rombels: rombels.length > 0 ? rombels : ALL_ROMBELS,
          tpCount,
          slmCount,
          tpLabels,
          ...(gradeConfigs ? { gradeConfigs } : {}),
        },
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, subjectsPath);
  }

  subjectRows.sort((a, b) => a.sortOrder - b.sortOrder);
  const subjects = subjectRows.map((r) => r.subject);

  try {
    const sSnap = await getDocs(query(collection(db, studentsPath), limit(2000)));
    sSnap.forEach((docSnap) => {
      const d = docSnap.data();
      students.push({
        id: docSnap.id,
        nis: String(d.nis || ''),
        ...(typeof d.nik === 'string' && d.nik ? { nik: d.nik } : {}),
        name: String(d.name || ''),
        gender: d.gender === 'L' ? 'L' : 'P',
        rombel: (d.rombel || '1A') as RombelId,
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, studentsPath);
  }

  try {
    const gSnap = await getDocs(query(collection(db, gradesPath), limit(5000)));
    gSnap.forEach((docSnap) => {
      const d = docSnap.data();
      const formative: FormativeScores = {
        tp1: clampScore(d.tp1),
        tp2: clampScore(d.tp2),
        tp3: clampScore(d.tp3),
        tp4: clampScore(d.tp4),
      };
      for (let i = 5; i <= 10; i++) {
        const key = `tp${i}` as `tp${number}`;
        if (key in d && d[key] !== undefined) {
          formative[key] = clampScore(d[key]);
        }
      }

      const summative: SummativeScores = {
        slm1: clampScore(d.slm1),
        slm2: clampScore(d.slm2),
        sas: clampScore(d.sas),
      };
      for (let i = 3; i <= 8; i++) {
        const key = `slm${i}` as `slm${number}`;
        if (key in d && d[key] !== undefined) {
          summative[key] = clampScore(d[key]);
        }
      }

      grades[docSnap.id] = {
        id: docSnap.id,
        studentId: String(d.studentId || ''),
        rombel: (d.rombel || '1A') as RombelId,
        subjectId: String(d.subjectId || ''),
        semester: d.semester === '2' ? '2' : '1',
        attendance: {
          sakit: clampAttendanceCount(d.sakit),
          ijin: clampAttendanceCount(d.ijin),
          alfa: clampAttendanceCount(d.alfa),
        },
        participation: {
          keaktifan: clampScore(d.keaktifan),
          sikap: clampScore(d.sikap),
        },
        formative,
        summative,
        customDescription: typeof d.customDescription === 'string' ? d.customDescription : '',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, gradesPath);
  }

  try {
    const nSnap = await getDocs(query(collection(db, notesPath), limit(2000)));
    nSnap.forEach((docSnap) => {
      const d = docSnap.data();
      notes[docSnap.id] = {
        id: docSnap.id,
        studentId: String(d.studentId || ''),
        rombel: (d.rombel || '1A') as RombelId,
        semester: d.semester === '2' ? '2' : '1',
        catatanWali: String(d.catatanWali || ''),
        ekstrakurikuler: String(d.ekstrakurikuler || ''),
        predikatEkskul: String(d.predikatEkskul || ''),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, notesPath);
  }

  return { subjects, students, grades, notes };
}

export async function saveCloudSubjects(
  targetSchoolIdRaw: string,
  subjects: SubjectInfo[],
): Promise<void> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const actorUid = getVerifiedActorUid(schoolId);
  const subjectsPath = `schools/${schoolId}/subjects`;

  let existingIds = new Set<string>();
  try {
    const existingSnap = await getDocs(query(collection(db, subjectsPath), limit(100)));
    existingIds = new Set(existingSnap.docs.map((d) => d.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, subjectsPath);
  }

  const targetIds = new Set<string>();

  for (let idx = 0; idx < subjects.length; idx++) {
    const sub = subjects[idx];
    const subjectId = sanitizeSubjectId(sub.id);
    targetIds.add(subjectId);
    const docPath = `${subjectsPath}/${subjectId}`;
    const ref = doc(db, 'schools', schoolId, 'subjects', subjectId);

    const effectiveRombels = getEffectiveRombelsForSubject(sub).slice(0, 60);
    const safeRombels = effectiveRombels.length > 0 ? effectiveRombels : ALL_ROMBELS;
    const tpCount = clampTpCount(sub.tpCount);
    const slmCount = clampSlmCount(sub.slmCount);
    const tpLabels = Array.from({ length: tpCount }, (_, i) => {
      const lbl = sub.tpLabels?.[i]?.trim();
      return (lbl || `Tujuan Pembelajaran ${i + 1}`).slice(0, 80);
    });

    const normalizedGradeConfigs = normalizeGradeConfigs(
      sub.gradeConfigs,
      tpCount,
      slmCount,
      tpLabels,
    );
    const firestoreGradeConfigs: Record<string, SubjectGradeConfig> = {};
    if (normalizedGradeConfigs) {
      for (const lvl of [1, 2, 3, 4, 5, 6] as GradeLevel[]) {
        const cfg = normalizedGradeConfigs[lvl];
        if (cfg) {
          firestoreGradeConfigs[String(lvl)] = cfg;
        }
      }
    }

    const basePayload = {
      code: (sub.code.trim() || `MP${idx + 1}`).toUpperCase().slice(0, 16),
      name: (sub.name.trim() || 'Mata Pelajaran').slice(0, 100),
      shortName: (sub.shortName.trim() || sub.name.trim() || 'Mapel').slice(0, 40),
      teacherName: (sub.teacherName || '').trim().slice(0, 100),
      rombels: safeRombels,
      tpCount,
      slmCount,
      tpLabels,
      gradeConfigs: firestoreGradeConfigs,
      sortOrder: Math.max(0, Math.min(200, idx)),
      updatedAt: serverTimestamp(),
    };

    try {
      if (!existingIds.has(subjectId)) {
        await setDoc(ref, {
          ...basePayload,
          authorId: actorUid,
          createdAt: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, basePayload);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, docPath);
    }
  }

  for (const oldId of existingIds) {
    if (!targetIds.has(oldId)) {
      const docPath = `${subjectsPath}/${oldId}`;
      try {
        await deleteDoc(doc(db, 'schools', schoolId, 'subjects', oldId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, docPath);
      }
    }
  }
}

export async function saveCloudSchoolSettings(
  targetSchoolIdRaw: string,
  school: SchoolProfile,
  config: GradingConfig,
): Promise<void> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const path = `schools/${schoolId}`;
  const currentUser = auth.currentUser;
  const isOwnerSession = Boolean(currentUser && sanitizeId(currentUser.uid) === schoolId);
  try {
    await updateDoc(doc(db, 'schools', schoolId), {
      ...(isOwnerSession && currentUser?.email
        ? { ownerEmail: currentUser.email.trim().slice(0, 120) }
        : {}),
      ...(isOwnerSession && currentUser?.displayName
        ? { ownerName: currentUser.displayName.trim().slice(0, 100) }
        : {}),
      schoolName: (school.schoolName.trim() || 'Sekolah Dasar').slice(0, 120),
      npsn: school.npsn.slice(0, 32),
      address: school.address.slice(0, 240),
      academicYear: (school.academicYear.trim() || '2025/2026').slice(0, 20),
      semester: school.semester === '2' ? '2' : '1',
      headmasterName: school.headmasterName.slice(0, 120),
      headmasterNip: school.headmasterNip.slice(0, 40),
      reportDate: school.reportDate.slice(0, 40),
      hariEfektif: Math.max(1, Math.min(365, Math.round(config.hariEfektif || 100))),
      potonganSakit: Math.max(0, Math.min(20, Math.round(config.potonganSakit || 0))),
      potonganIjin: Math.max(0, Math.min(20, Math.round(config.potonganIjin || 0))),
      potonganAlfa: Math.max(0, Math.min(20, Math.round(config.potonganAlfa || 0))),
      bobotKehadiran: Math.max(0, Math.min(100, Math.round(config.bobotKehadiran || 0))),
      bobotKeaktifan: Math.max(0, Math.min(100, Math.round(config.bobotKeaktifan || 0))),
      bobotSikap: Math.max(0, Math.min(100, Math.round(config.bobotSikap || 0))),
      bobotFormatif: Math.max(0, Math.min(100, Math.round(config.bobotFormatif || 0))),
      bobotSumatif: Math.max(0, Math.min(100, Math.round(config.bobotSumatif || 0))),
      bobotSas: Math.max(0, Math.min(100, Math.round(config.bobotSas || 0))),
      kkm: Math.max(0, Math.min(100, Math.round(config.kkm || 70))),
      homeroomTeachers: sanitizeHomeroomTeachers(school.homeroomTeachers),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveCloudStudent(targetSchoolIdRaw: string, student: Student): Promise<void> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const actorUid = getVerifiedActorUid(schoolId);
  const studentId = sanitizeId(student.id);
  const path = `schools/${schoolId}/students/${studentId}`;
  try {
    const ref = doc(db, 'schools', schoolId, 'students', studentId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        nis: sanitizeId(student.nis).slice(0, 32),
        ...(student.nik ? { nik: student.nik.trim().slice(0, 40) } : {}),
        name: student.name.trim().slice(0, 120),
        gender: student.gender,
        rombel: student.rombel,
        authorId: actorUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        nis: sanitizeId(student.nis).slice(0, 32),
        ...(student.nik ? { nik: student.nik.trim().slice(0, 40) } : {}),
        name: student.name.trim().slice(0, 120),
        gender: student.gender,
        rombel: student.rombel,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncCloudStudentsRoster(
  targetSchoolIdRaw: string,
  nextStudents: Student[],
  replaceAll: boolean,
): Promise<void> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const actorUid = getVerifiedActorUid(schoolId);
  const studentsPath = `schools/${schoolId}/students`;

  let existingIds = new Set<string>();
  try {
    const existingSnap = await getDocs(query(collection(db, studentsPath), limit(2000)));
    existingIds = new Set(existingSnap.docs.map((d) => d.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, studentsPath);
  }

  const targetIds = new Set<string>();
  const batchItems: Array<{ type: 'set' | 'update' | 'delete'; studentId: string; student?: Student }> = [];

  for (const student of nextStudents) {
    const studentId = sanitizeId(student.id);
    targetIds.add(studentId);
    batchItems.push({
      type: existingIds.has(studentId) ? 'update' : 'set',
      studentId,
      student,
    });
  }

  if (replaceAll) {
    for (const oldId of existingIds) {
      if (!targetIds.has(oldId)) {
        batchItems.push({ type: 'delete', studentId: oldId });
      }
    }
  }

  const CHUNK_SIZE = 400;
  for (let i = 0; i < batchItems.length; i += CHUNK_SIZE) {
    const slice = batchItems.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const item of slice) {
      const ref = doc(db, 'schools', schoolId, 'students', item.studentId);
      if (item.type === 'delete') {
        batch.delete(ref);
      } else if (item.student) {
        const s = item.student;
        if (item.type === 'set') {
          batch.set(ref, {
            nis: sanitizeId(s.nis).slice(0, 32),
            ...(s.nik ? { nik: s.nik.trim().slice(0, 40) } : {}),
            name: s.name.trim().slice(0, 120),
            gender: s.gender,
            rombel: s.rombel,
            authorId: actorUid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.update(ref, {
            nis: sanitizeId(s.nis).slice(0, 32),
            ...(s.nik ? { nik: s.nik.trim().slice(0, 40) } : {}),
            name: s.name.trim().slice(0, 120),
            gender: s.gender,
            rombel: s.rombel,
            updatedAt: serverTimestamp(),
          });
        }
      }
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, studentsPath);
    }
  }
}

export async function deleteCloudStudent(targetSchoolIdRaw: string, studentIdRaw: string): Promise<void> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const studentId = sanitizeId(studentIdRaw);
  const path = `schools/${schoolId}/students/${studentId}`;
  try {
    await deleteDoc(doc(db, 'schools', schoolId, 'students', studentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCloudGrade(targetSchoolIdRaw: string, grade: StudentSubjectGrade): Promise<void> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const actorUid = getVerifiedActorUid(schoolId);
  const gradeId = sanitizeId(grade.id);
  const path = `schools/${schoolId}/grades/${gradeId}`;
  try {
    const ref = doc(db, 'schools', schoolId, 'grades', gradeId);
    const snap = await getDoc(ref);
    const payloadFields: Record<string, unknown> = {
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
      updatedAt: serverTimestamp(),
    };

    if (!snap.exists()) {
      await setDoc(ref, {
        studentId: sanitizeId(grade.studentId),
        rombel: grade.rombel,
        subjectId: sanitizeSubjectId(grade.subjectId),
        semester: grade.semester,
        ...payloadFields,
        authorId: actorUid,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, payloadFields);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveCloudRaporNote(
  targetSchoolIdRaw: string,
  note: StudentRaporNote,
  semester: Semester,
): Promise<void> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const actorUid = getVerifiedActorUid(schoolId);
  const noteId = sanitizeId(note.id);
  const path = `schools/${schoolId}/notes/${noteId}`;
  try {
    const ref = doc(db, 'schools', schoolId, 'notes', noteId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        studentId: sanitizeId(note.studentId),
        rombel: note.rombel,
        semester,
        catatanWali: note.catatanWali.slice(0, 600),
        ekstrakurikuler: note.ekstrakurikuler.slice(0, 120),
        predikatEkskul: note.predikatEkskul.slice(0, 40),
        authorId: actorUid,
        updatedBy: actorUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        catatanWali: note.catatanWali.slice(0, 600),
        ekstrakurikuler: note.ekstrakurikuler.slice(0, 120),
        predikatEkskul: note.predikatEkskul.slice(0, 40),
        updatedBy: actorUid,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
