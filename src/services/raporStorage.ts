import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AdminUserRecord,
  FormativeScores,
  GradeLevel,
  GradingConfig,
  RombelId,
  SchoolInviteRecord,
  SchoolMemberRecord,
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
  buildSubjectGradeCloudFields,
  buildSubjectGradeUpdatePayload,
  clampAttendanceCount,
  clampScore,
  clampSlmCount,
  clampSubjectKkm,
  clampTpCount,
  DEFAULT_GRADING_CONFIG,
  DEFAULT_SCHOOL_PROFILE,
  getEffectiveRombelsForSubject,
  isValidRombelId,
  normalizeTpKktpCounts,
  normalizeTpKktpLabels,
  sanitizeDocIdSegment,
  sanitizeKktpScores,
  sanitizeSubjectId,
  sortStudentsAlphabetically,
  SUBJECTS,
  validateCloudActorUid,
} from '../utils/grading';

const LOCAL_STORAGE_KEY = 'erapor_sd_workspace_v1';
const LOCAL_OWNER_KEY = 'erapor_sd_workspace_owner_v1';
export const PRIMARY_ADMIN_EMAIL = 'nauvaljaiz.hk@gmail.com';
export const SINGLE_SCHOOL_ID = 'main_school';

export function getLocalWorkspaceOwnerUid(): string {
  try {
    return localStorage.getItem(LOCAL_OWNER_KEY) || '';
  } catch {
    return '';
  }
}

export function setLocalWorkspaceOwnerUid(uid: string): void {
  try {
    if (uid) {
      localStorage.setItem(LOCAL_OWNER_KEY, uid);
    } else {
      localStorage.removeItem(LOCAL_OWNER_KEY);
    }
  } catch {
    // ignore
  }
}

export function getManualLinkedSchoolId(uid: string): string {
  try {
    return localStorage.getItem(`erapor_linked_school_${uid}`) || '';
  } catch {
    return '';
  }
}

export function setManualLinkedSchoolId(uid: string, schoolId: string): void {
  try {
    if (schoolId) {
      localStorage.setItem(`erapor_linked_school_${uid}`, schoolId);
    } else {
      localStorage.removeItem(`erapor_linked_school_${uid}`);
    }
  } catch {
    // ignore
  }
}

export function getAdminLastSchoolId(uid: string): string {
  try {
    return localStorage.getItem(`erapor_admin_last_school_${uid}`) || '';
  } catch {
    return '';
  }
}

export function setAdminLastSchoolId(uid: string, schoolId: string): void {
  try {
    if (schoolId) {
      localStorage.setItem(`erapor_admin_last_school_${uid}`, schoolId);
    } else {
      localStorage.removeItem(`erapor_admin_last_school_${uid}`);
    }
  } catch {
    // ignore
  }
}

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

// sanitizeKktpScores imported from ../utils/grading

function normalizeGradeConfigs(
  rawConfigs: unknown,
  fallbackTpCount: number,
  fallbackSlmCount: number,
  fallbackTpLabels: string[],
  fallbackTpKktpCounts?: number[],
  fallbackTpKktpLabels?: Partial<Record<`tp${number}`, string[]>>,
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
    const tpKktpCounts = normalizeTpKktpCounts(obj.tpKktpCounts, tpCount, fallbackTpKktpCounts);
    const tpKktpLabels = normalizeTpKktpLabels(
      obj.tpKktpLabels,
      tpCount,
      tpKktpCounts,
      fallbackTpKktpLabels,
      { trim: true, omitEmpty: true },
    );
    const teacherName =
      typeof obj.teacherName === 'string' ? obj.teacherName.trim().slice(0, 100) : '';
    out[lvl] = {
      tpCount,
      slmCount,
      tpLabels,
      tpKktpCounts,
      ...(Object.keys(tpKktpLabels).length > 0 ? { tpKktpLabels } : {}),
      ...(teacherName ? { teacherName } : {}),
    };
    hasAny = true;
  }

  return hasAny ? out : undefined;
}

function normalizeSubjectInfo(raw: Partial<SubjectInfo>, idx: number): SubjectInfo | null {
  if (!raw || typeof raw !== 'object') return null;
  const rawId = String(raw.id || '').trim();
  const cleanId = /^[a-zA-Z0-9_\-]{1,64}$/.test(rawId)
    ? rawId
    : rawId
        .replace(/[^a-zA-Z0-9_\-]/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 64);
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
  const tpKktpCounts = normalizeTpKktpCounts(raw.tpKktpCounts, tpCount);
  const tpKktpLabels = normalizeTpKktpLabels(raw.tpKktpLabels, tpCount, tpKktpCounts, undefined, {
    trim: true,
    omitEmpty: true,
  });
  const gradeConfigs = normalizeGradeConfigs(
    raw.gradeConfigs,
    tpCount,
    slmCount,
    tpLabels,
    tpKktpCounts,
    tpKktpLabels,
  );

  const authorId =
    typeof raw.authorId === 'string' && raw.authorId.trim()
      ? raw.authorId.trim().slice(0, 128)
      : undefined;

  return {
    id: cleanId,
    code,
    name,
    shortName,
    teacherName,
    ...(authorId ? { authorId } : {}),
    kkm: clampSubjectKkm(raw.kkm, 70),
    rombels: validRombels && validRombels.length > 0 ? validRombels : undefined,
    grades: Array.isArray(raw.grades) ? raw.grades : undefined,
    minGrade: raw.minGrade,
    tpCount,
    slmCount,
    tpLabels,
    tpKktpCounts,
    ...(Object.keys(tpKktpLabels).length > 0 ? { tpKktpLabels } : {}),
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

      const kktpScores = sanitizeKktpScores(g.kktpScores);
      normalizedGrades[k] = {
        ...g,
        participation: g.participation
          ? {
              keaktifan: clampScore(g.participation.keaktifan),
              sikap: clampScore(g.participation.sikap),
            }
          : seededDefault,
        formative,
        ...(kktpScores ? { kktpScores } : {}),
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
          ? sortStudentsAlphabetically(parsed.students)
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
    localStorage.removeItem(LOCAL_OWNER_KEY);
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
  return sanitizeDocIdSegment(raw);
}

export { sanitizeSubjectId };

function requireVerifiedActorUid(): string {
  const current = auth.currentUser;
  if (!current || !current.emailVerified || !current.uid) {
    throw new Error(
      'Sesi akun belum terverifikasi atau telah berakhir. Silakan login ulang dengan email terverifikasi.',
    );
  }
  return validateCloudActorUid(current.uid);
}

async function refreshVerifiedActorUid(): Promise<string> {
  const current = auth.currentUser;
  if (!current || !current.uid) {
    throw new Error(
      'Sesi akun belum terverifikasi atau telah berakhir. Silakan login ulang dengan email terverifikasi.',
    );
  }

  let tokenVerified = false;
  try {
    const tokenResult = await current.getIdTokenResult();
    tokenVerified = tokenResult.claims?.email_verified === true;
  } catch {
    tokenVerified = false;
  }

  if (!current.emailVerified || !tokenVerified) {
    try {
      await current.reload();
      const refreshed = await current.getIdTokenResult(true);
      tokenVerified = refreshed.claims?.email_verified === true;
    } catch {
      // Fallback to current state check below
    }
  }

  if (!current.emailVerified || !tokenVerified) {
    throw new Error(
      'Sesi akun belum terverifikasi atau telah berakhir. Silakan login ulang dengan email terverifikasi.',
    );
  }
  return validateCloudActorUid(current.uid);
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
  try {
    const memberRef = doc(db, 'schools', SINGLE_SCHOOL_ID, 'members', adminId);
    const memberSnap = await getDoc(memberRef);
    if (memberSnap.exists() && memberSnap.data().role === 'admin') {
      await updateDoc(memberRef, {
        role: 'teacher',
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // ignore optional member role demotion failure
  }
}

// --- Firestore Cloud Persistence (Only called when authenticated with verified email) ---
export async function ensureCloudSchoolDoc(
  targetSchoolIdRaw: string,
  school: SchoolProfile,
  config: GradingConfig,
  canCreateIfMissing = true,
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
    if (!canCreateIfMissing) {
      return { school, config };
    }
    const ownerUid = sanitizeId(currentUser.uid);
    const ownerEmail = (currentUser.email || school.ownerEmail || '').trim().slice(0, 120);
    const ownerName = (currentUser.displayName || school.ownerName || '').trim().slice(0, 100);
    try {
      await setDoc(doc(db, 'schools', schoolId), {
        ownerId: ownerUid,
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

export async function loadCloudOverrides(
  targetSchoolIdRaw: string,
  options?: {
    assignedSubjectIds?: string[];
    authorUid?: string;
  },
): Promise<{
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
      const tpKktpCounts = normalizeTpKktpCounts(d.tpKktpCounts, tpCount);
      const tpKktpLabels = normalizeTpKktpLabels(d.tpKktpLabels, tpCount, tpKktpCounts, undefined, {
        trim: true,
        omitEmpty: true,
      });
      const gradeConfigs = normalizeGradeConfigs(
        d.gradeConfigs,
        tpCount,
        slmCount,
        tpLabels,
        tpKktpCounts,
        tpKktpLabels,
      );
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
            authorId: typeof d.authorId === 'string' ? d.authorId : undefined,
            kkm: clampSubjectKkm(typeof d.kkm === 'number' ? d.kkm : undefined, 70),
            rombels: rombels.length > 0 ? rombels : ALL_ROMBELS,
          tpCount,
          slmCount,
          tpLabels,
          tpKktpCounts,
          ...(Object.keys(tpKktpLabels).length > 0 ? { tpKktpLabels } : {}),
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

  const assignedSubjectIds = options?.assignedSubjectIds;
  const authorUid = options?.authorUid;
  const shouldScopeGrades = Array.isArray(assignedSubjectIds);
  const scopedSubjectIds = shouldScopeGrades
    ? Array.from(
        new Set([
          ...(assignedSubjectIds || []),
          ...(authorUid ? subjects.filter((s) => s.authorId === authorUid).map((s) => s.id) : []),
        ]),
      )
    : [];

  const mapGradeDoc = (docId: string, d: Record<string, unknown>) => {
    const formative: FormativeScores = {
      tp1: clampScore(d.tp1 as number | null | undefined),
      tp2: clampScore(d.tp2 as number | null | undefined),
      tp3: clampScore(d.tp3 as number | null | undefined),
      tp4: clampScore(d.tp4 as number | null | undefined),
    };
    for (let i = 5; i <= 10; i++) {
      const key = `tp${i}` as `tp${number}`;
      if (key in d && d[key] !== undefined) {
        formative[key] = clampScore(d[key] as number | null | undefined);
      }
    }

    const summative: SummativeScores = {
      slm1: clampScore(d.slm1 as number | null | undefined),
      slm2: clampScore(d.slm2 as number | null | undefined),
      sas: clampScore(d.sas as number | null | undefined),
    };
    for (let i = 3; i <= 8; i++) {
      const key = `slm${i}` as `slm${number}`;
      if (key in d && d[key] !== undefined) {
        summative[key] = clampScore(d[key] as number | null | undefined);
      }
    }

    const attSakit = typeof d.sakit === 'number' ? d.sakit : undefined;
    const attIjin = typeof d.ijin === 'number' ? d.ijin : undefined;
    const attAlfa = typeof d.alfa === 'number' ? d.alfa : undefined;

    const kktpScores = sanitizeKktpScores(d.kktpScores);
    grades[docId] = {
      id: docId,
      studentId: String(d.studentId || ''),
      rombel: (d.rombel || '1A') as RombelId,
      subjectId: String(d.subjectId || ''),
      semester: d.semester === '2' ? '2' : '1',
      attendance: {
        sakit: clampAttendanceCount(attSakit),
        ijin: clampAttendanceCount(attIjin),
        alfa: clampAttendanceCount(attAlfa),
      },
      participation: {
        keaktifan: clampScore(d.keaktifan as number | null | undefined),
        sikap: clampScore(d.sikap as number | null | undefined),
      },
      formative,
      ...(kktpScores ? { kktpScores } : {}),
      summative,
      customDescription: typeof d.customDescription === 'string' ? d.customDescription : '',
    };
  };

  if (!shouldScopeGrades) {
    try {
      const gSnap = await getDocs(query(collection(db, gradesPath), limit(5000)));
      gSnap.forEach((docSnap) => {
        mapGradeDoc(docSnap.id, docSnap.data());
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, gradesPath);
    }
  } else if (scopedSubjectIds.length > 0) {
    for (const sid of scopedSubjectIds) {
      const cleanSid = sanitizeSubjectId(sid);
      try {
        const gSnap = await getDocs(
          query(collection(db, gradesPath), where('subjectId', '==', cleanSid), limit(2500)),
        );
        gSnap.forEach((docSnap) => {
          mapGradeDoc(docSnap.id, docSnap.data());
        });
      } catch (error) {
        console.warn(`Gagal memuat nilai mapel ${cleanSid}:`, error);
      }
    }
  }

  if (!shouldScopeGrades || scopedSubjectIds.length > 0) {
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
      if (!shouldScopeGrades) {
        handleFirestoreError(error, OperationType.LIST, notesPath);
      }
      console.warn('Catatan rapor dilewati:', error);
    }
  }

  return { subjects, students: sortStudentsAlphabetically(students), grades, notes };
}

export async function saveCloudSubjects(
  targetSchoolIdRaw: string,
  subjects: SubjectInfo[],
  ownedByUid?: string,
  assignedSubjectIds?: string[],
): Promise<void> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const actorUid = requireVerifiedActorUid();
  const subjectsPath = `schools/${schoolId}/subjects`;
  const assignedSet = new Set(
    (assignedSubjectIds || []).map((id) => sanitizeSubjectId(id)).filter((id) => id.length > 0),
  );

  const existingAuthorMap = new Map<string, string>();
  try {
    const existingSnap = await getDocs(query(collection(db, subjectsPath), limit(100)));
    existingSnap.docs.forEach((d) => {
      existingAuthorMap.set(d.id, String(d.data().authorId || ''));
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, subjectsPath);
  }

  const targetIds = new Set<string>();

  for (let idx = 0; idx < subjects.length; idx++) {
    const sub = subjects[idx];
    const subjectId = sanitizeSubjectId(sub.id);
    targetIds.add(subjectId);
    const existingOwner = existingAuthorMap.get(subjectId);
    const isAssignedToUser = assignedSet.has(subjectId);
    if (
      ownedByUid &&
      existingAuthorMap.has(subjectId) &&
      existingOwner !== ownedByUid &&
      !isAssignedToUser
    ) {
      throw new Error(
        `Konflik ID mata pelajaran: "${sub.name}" bukan milik akun Anda. Muat ulang halaman, lalu tambahkan mata pelajaran kembali.`,
      );
    }
    if (ownedByUid && sub.authorId && sub.authorId !== ownedByUid && !isAssignedToUser) {
      throw new Error(
        `Akses ditolak: Anda tidak berhak mengubah mata pelajaran "${sub.name}" milik guru lain.`,
      );
    }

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
    const tpKktpCounts = normalizeTpKktpCounts(sub.tpKktpCounts, tpCount);
    const tpKktpLabels = normalizeTpKktpLabels(sub.tpKktpLabels, tpCount, tpKktpCounts, undefined, {
      trim: true,
      omitEmpty: true,
    });

    const normalizedGradeConfigs = normalizeGradeConfigs(
      sub.gradeConfigs,
      tpCount,
      slmCount,
      tpLabels,
      tpKktpCounts,
      tpKktpLabels,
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
      kkm: clampSubjectKkm(sub.kkm, 70),
      rombels: safeRombels,
      tpCount,
      slmCount,
      tpLabels,
      tpKktpCounts,
      tpKktpLabels,
      gradeConfigs: firestoreGradeConfigs,
      sortOrder: Math.max(0, Math.min(200, idx)),
      ...(actorUid ? { updatedBy: actorUid } : {}),
      updatedAt: serverTimestamp(),
    };

    try {
      if (!existingAuthorMap.has(subjectId)) {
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

  for (const [oldId, oldOwner] of existingAuthorMap.entries()) {
    if (!targetIds.has(oldId)) {
      if (ownedByUid && oldOwner !== ownedByUid) {
        continue;
      }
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
  const actorUid = requireVerifiedActorUid();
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
        ...(student.nik !== undefined ? { nik: student.nik.trim().slice(0, 40) } : {}),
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
  const actorUid = requireVerifiedActorUid();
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
    if (!isValidRombelId(student.rombel)) continue;
    const studentId = sanitizeId(student.id || `${student.rombel}_${student.nis}`);
    if (!studentId) continue;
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
        const cleanNis = sanitizeId(s.nis || item.studentId).slice(0, 32) || 'SISWA';
        const cleanNik = typeof s.nik === 'string' ? s.nik.trim().slice(0, 40) : '';
        const cleanName = (s.name || '').trim().slice(0, 120) || 'Siswa';
        const cleanGender = s.gender === 'L' ? 'L' : 'P';
        if (item.type === 'set') {
          batch.set(ref, {
            nis: cleanNis,
            ...(cleanNik ? { nik: cleanNik } : {}),
            name: cleanName,
            gender: cleanGender,
            rombel: s.rombel,
            authorId: actorUid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.update(ref, {
            nis: cleanNis,
            ...(cleanNik ? { nik: cleanNik } : {}),
            name: cleanName,
            gender: cleanGender,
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

export function subscribeCloudStudents(
  targetSchoolIdRaw: string,
  onStudents: (students: Student[]) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const q = query(collection(db, 'schools', schoolId, 'students'), limit(2000));
  return onSnapshot(
    q,
    (snap) => {
      const next: Student[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        next.push({
          id: docSnap.id,
          nis: String(d.nis || ''),
          ...(typeof d.nik === 'string' && d.nik ? { nik: d.nik } : {}),
          name: String(d.name || ''),
          gender: d.gender === 'L' ? 'L' : 'P',
          rombel: (d.rombel || '1A') as RombelId,
        });
      });
      onStudents(sortStudentsAlphabetically(next));
    },
    (err) => {
      if (onError) onError(err);
    },
  );
}

export function subscribeCloudSubjects(
  targetSchoolIdRaw: string,
  onSubjects: (subjects: SubjectInfo[]) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const q = query(collection(db, 'schools', schoolId, 'subjects'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const rows: Array<{ sortOrder: number; subject: SubjectInfo }> = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        const rombels = Array.isArray(d.rombels)
          ? d.rombels.filter((r): r is RombelId => isValidRombelId(r))
          : [];
        const tpLabels = Array.isArray(d.tpLabels)
          ? d.tpLabels.map((l) => String(l || '').slice(0, 80))
          : [];
        const tpCount = clampTpCount(typeof d.tpCount === 'number' ? d.tpCount : 4);
        const slmCount = clampSlmCount(typeof d.slmCount === 'number' ? d.slmCount : 2);
        const tpKktpCounts = normalizeTpKktpCounts(d.tpKktpCounts, tpCount);
        const tpKktpLabels = normalizeTpKktpLabels(d.tpKktpLabels, tpCount, tpKktpCounts, undefined, {
          trim: true,
          omitEmpty: true,
        });
        const gradeConfigs = normalizeGradeConfigs(
          d.gradeConfigs,
          tpCount,
          slmCount,
          tpLabels,
          tpKktpCounts,
          tpKktpLabels,
        );
        const defaultMatch = SUBJECTS.find((s) => s.id === docSnap.id);
        rows.push({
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
            authorId: typeof d.authorId === 'string' ? d.authorId : undefined,
            kkm: clampSubjectKkm(typeof d.kkm === 'number' ? d.kkm : undefined, 70),
            rombels: rombels.length > 0 ? rombels : ALL_ROMBELS,
            tpCount,
            slmCount,
            tpLabels,
            tpKktpCounts,
            ...(Object.keys(tpKktpLabels).length > 0 ? { tpKktpLabels } : {}),
            ...(gradeConfigs ? { gradeConfigs } : {}),
          },
        });
      });
      rows.sort((a, b) => a.sortOrder - b.sortOrder);
      onSubjects(rows.map((r) => r.subject));
    },
    (err) => {
      if (onError) onError(err);
    },
  );
}

function parseMemberRecord(id: string, d: Record<string, unknown>): SchoolMemberRecord {
  const assignedSubjectIds = Array.isArray(d.assignedSubjectIds)
    ? d.assignedSubjectIds.map((s) => String(s || '').trim()).filter((s) => s.length > 0)
    : [];
  const assignedRombels = Array.isArray(d.assignedRombels)
    ? d.assignedRombels.filter((r): r is RombelId => isValidRombelId(r))
    : [];
  return {
    uid: String(d.uid || id),
    email: typeof d.email === 'string' ? d.email : undefined,
    displayName: String(d.displayName || d.email || d.uid || id),
    role: d.role === 'admin' ? 'admin' : 'teacher',
    assignedSubjectIds,
    assignedRombels,
  };
}

export function subscribeTeacherMember(
  targetSchoolIdRaw: string,
  memberUidRaw: string,
  onMember: (member: SchoolMemberRecord | null) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const memberId = sanitizeId(memberUidRaw);
  return onSnapshot(
    doc(db, 'schools', schoolId, 'members', memberId),
    (docSnap) => {
      if (!docSnap.exists()) {
        onMember(null);
        return;
      }
      onMember(parseMemberRecord(docSnap.id, docSnap.data()));
    },
    (err) => {
      if (onError) onError(err);
    },
  );
}

export async function ensureCurrentTeacherMember(
  targetSchoolIdRaw: string,
  userUidRaw: string,
  userEmailRaw: string | null | undefined,
  userDisplayNameRaw: string | null | undefined,
  isAdmin: boolean,
): Promise<SchoolMemberRecord> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const memberId = sanitizeId(userUidRaw);
  const cleanEmail = (userEmailRaw || '').trim().toLowerCase().slice(0, 120);
  const cleanName = (userDisplayNameRaw || cleanEmail || memberId).trim().slice(0, 100);
  const memberPath = `schools/${schoolId}/members/${memberId}`;
  const ref = doc(db, 'schools', schoolId, 'members', memberId);

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, memberPath);
  }

  if (!snap.exists()) {
    const role: 'admin' | 'teacher' = isAdmin ? 'admin' : 'teacher';
    try {
      await setDoc(ref, {
        uid: memberId,
        ...(cleanEmail ? { email: cleanEmail } : {}),
        displayName: cleanName,
        role,
        assignedSubjectIds: [],
        assignedRombels: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, memberPath);
    }
    return {
      uid: memberId,
      ...(cleanEmail ? { email: cleanEmail } : {}),
      displayName: cleanName,
      role,
      assignedSubjectIds: [],
      assignedRombels: [],
    };
  }

  const existing = parseMemberRecord(snap.id, snap.data());
  const shouldDemoteStaleAdminRole = !isAdmin && existing.role === 'admin';
  if (
    shouldDemoteStaleAdminRole ||
    (cleanName && existing.displayName !== cleanName) ||
    (cleanEmail && existing.email !== cleanEmail)
  ) {
    try {
      await updateDoc(ref, {
        ...(shouldDemoteStaleAdminRole ? { role: 'teacher' } : {}),
        displayName: cleanName,
        ...(cleanEmail ? { email: cleanEmail } : {}),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // ignore optional profile/role sync failure
    }
  }
  return {
    ...existing,
    role: shouldDemoteStaleAdminRole ? 'teacher' : existing.role,
    displayName: cleanName || existing.displayName,
    email: cleanEmail || existing.email,
  };
}

export async function updateSchoolMemberAssignment(
  targetSchoolIdRaw: string,
  memberUidRaw: string,
  assignedSubjectIds: string[],
  assignedRombels: RombelId[],
  role?: 'admin' | 'teacher',
): Promise<void> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const memberId = sanitizeId(memberUidRaw);
  const ref = doc(db, 'schools', schoolId, 'members', memberId);
  const cleanSubjects = Array.from(
    new Set(assignedSubjectIds.map((s) => sanitizeSubjectId(s)).filter((s) => s.length > 0)),
  ).slice(0, 50);
  const cleanRombels = Array.from(
    new Set(assignedRombels.filter((r) => isValidRombelId(r))),
  ).slice(0, 60);

  await updateDoc(ref, {
    ...(role ? { role } : {}),
    assignedSubjectIds: cleanSubjects,
    assignedRombels: cleanRombels,
    updatedAt: serverTimestamp(),
  });
}

async function deleteMatchingDocuments(
  collectionPath: string,
  fieldName?: string,
  fieldValue?: string,
): Promise<number> {
  let deletedCount = 0;
  while (true) {
    let snapshot;
    try {
      const source = collection(db, collectionPath);
      snapshot = fieldName
        ? await getDocs(query(source, where(fieldName, '==', fieldValue), limit(400)))
        : await getDocs(query(source, limit(400)));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, collectionPath);
    }

    if (snapshot.empty) return deletedCount;
    const batch = writeBatch(db);
    snapshot.docs.forEach((docSnap) => batch.delete(docSnap.ref));
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, collectionPath);
    }
    deletedCount += snapshot.size;
  }
}

export interface ResetSchoolDataResult {
  students: number;
  subjects: number;
  grades: number;
  notes: number;
  membersUpdated: number;
}

export async function resetSchoolCloudData(
  targetSchoolIdRaw: string,
): Promise<ResetSchoolDataResult> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const currentUser = auth.currentUser;
  if (!currentUser?.emailVerified || !(await checkIsAdminUser())) {
    throw new Error('Reset data cloud hanya dapat dilakukan Admin dengan email terverifikasi.');
  }
  if (schoolId !== SINGLE_SCHOOL_ID) {
    throw new Error('Reset data cloud hanya diizinkan untuk workspace sekolah utama.');
  }

  const prefix = `schools/${schoolId}`;
  const membersPath = `${prefix}/members`;
  let membersSnapshot;
  try {
    membersSnapshot = await getDocs(collection(db, membersPath));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, membersPath);
  }

  const assignedMembers = membersSnapshot.docs.filter((member) => {
    const data = member.data();
    return (
      (Array.isArray(data.assignedSubjectIds) && data.assignedSubjectIds.length > 0) ||
      (Array.isArray(data.assignedRombels) && data.assignedRombels.length > 0)
    );
  });
  for (let i = 0; i < assignedMembers.length; i += 400) {
    const batch = writeBatch(db);
    assignedMembers.slice(i, i + 400).forEach((member) => {
      batch.update(member.ref, {
        assignedSubjectIds: [],
        assignedRombels: [],
        updatedAt: serverTimestamp(),
      });
    });
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, membersPath);
    }
  }

  const result: ResetSchoolDataResult = {
    grades: await deleteMatchingDocuments(`${prefix}/grades`),
    notes: await deleteMatchingDocuments(`${prefix}/notes`),
    subjects: await deleteMatchingDocuments(`${prefix}/subjects`),
    students: await deleteMatchingDocuments(`${prefix}/students`),
    membersUpdated: assignedMembers.length,
  };
  await saveCloudSchoolSettings(schoolId, DEFAULT_SCHOOL_PROFILE, DEFAULT_GRADING_CONFIG);
  return result;
}

export async function ensureSingleSchoolMigratedForAdmin(
  adminUidRaw: string,
): Promise<boolean> {
  const adminUid = sanitizeId(adminUidRaw);
  const mainRef = doc(db, 'schools', SINGLE_SCHOOL_ID);
  const mainSnap = await getDoc(mainRef);
  const mainStudentsSnap = await getDocs(
    query(collection(db, `schools/${SINGLE_SCHOOL_ID}/students`), limit(1)),
  );
  if (mainSnap.exists() && !mainStudentsSnap.empty) {
    return false;
  }

  const allSchools = await listAllCloudSchools();
  const candidates = allSchools
    .filter((ws) => ws.schoolId !== SINGLE_SCHOOL_ID)
    .sort((a, b) => {
      if (a.schoolId === adminUid) return -1;
      if (b.schoolId === adminUid) return 1;
      const aPri = a.ownerEmail.toLowerCase() === PRIMARY_ADMIN_EMAIL ? 0 : 1;
      const bPri = b.ownerEmail.toLowerCase() === PRIMARY_ADMIN_EMAIL ? 0 : 1;
      return aPri - bPri;
    });

  let sourceSchoolId = '';
  let sourceOverrides: Awaited<ReturnType<typeof loadCloudOverrides>> | null = null;
  let sourceMeta: { school: SchoolProfile; config: GradingConfig } | null = null;

  for (const cand of candidates) {
    const stuSnap = await getDocs(
      query(collection(db, `schools/${cand.schoolId}/students`), limit(1)),
    );
    if (!stuSnap.empty) {
      sourceSchoolId = cand.schoolId;
      const defaults = createDefaultWorkspaceState();
      sourceMeta = await ensureCloudSchoolDoc(cand.schoolId, defaults.school, DEFAULT_GRADING_CONFIG, false);
      sourceOverrides = await loadCloudOverrides(cand.schoolId);
      break;
    }
  }

  if (!sourceSchoolId || !sourceOverrides || !sourceMeta) {
    return false;
  }

  if (!mainSnap.exists()) {
    await ensureCloudSchoolDoc(SINGLE_SCHOOL_ID, sourceMeta.school, sourceMeta.config, true);
  }
  if (sourceOverrides.students.length > 0) {
    await syncCloudStudentsRoster(SINGLE_SCHOOL_ID, sourceOverrides.students, false);
  }
  if (sourceOverrides.subjects.length > 0) {
    await saveCloudSubjects(SINGLE_SCHOOL_ID, sourceOverrides.subjects);
  }
  for (const g of Object.values(sourceOverrides.grades)) {
    await saveCloudGrade(SINGLE_SCHOOL_ID, g);
  }
  for (const n of Object.values(sourceOverrides.notes)) {
    await saveCloudRaporNote(SINGLE_SCHOOL_ID, n, n.semester);
  }
  return true;
}

export async function listSchoolMembers(targetSchoolIdRaw: string): Promise<SchoolMemberRecord[]> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) return [];
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const path = `schools/${schoolId}/members`;
  try {
    const snap = await getDocs(query(collection(db, path), limit(200)));
    const list: SchoolMemberRecord[] = [];
    snap.forEach((docSnap) => {
      list.push(parseMemberRecord(docSnap.id, docSnap.data()));
    });
    list.sort((a, b) => a.displayName.localeCompare(b.displayName));
    return list;
  } catch (error) {
    console.warn(`Gagal memuat anggota sekolah ${schoolId}:`, error);
    return [];
  }
}

export async function addSchoolMemberAndLink(
  targetSchoolIdRaw: string,
  memberUidRaw: string,
  displayNameRaw: string,
  role: 'admin' | 'teacher' = 'teacher',
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) return;
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const memberId = sanitizeId(memberUidRaw.trim());
  if (!schoolId || !memberId) return;
  const cleanName = (displayNameRaw.trim() || memberId).slice(0, 100);
  const memberRef = doc(db, 'schools', schoolId, 'members', memberId);
  const memberSnap = await getDoc(memberRef);
  if (!memberSnap.exists()) {
    await setDoc(memberRef, {
      uid: memberId,
      displayName: cleanName,
      role,
      createdAt: serverTimestamp(),
    });
  } else {
    await updateDoc(memberRef, {
      displayName: cleanName,
      role,
    });
  }

  try {
    await setDoc(doc(db, 'userWorkspaces', memberId), {
      uid: memberId,
      schoolId,
      role,
      updatedBy: currentUser.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    // Safe fallback if Firestore rules for userWorkspaces haven't been deployed yet
    console.warn('Tautan otomatis userWorkspaces belum tersedia di rules:', err);
  }
}

export async function removeSchoolMemberAndLink(
  targetSchoolIdRaw: string,
  memberUidRaw: string,
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser?.emailVerified || !(await checkIsAdminUser())) {
    throw new Error('Hanya Admin terverifikasi yang dapat menghapus anggota sekolah.');
  }
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const memberId = sanitizeId(memberUidRaw.trim());
  if (!schoolId || !memberId) {
    throw new Error('ID sekolah dan anggota wajib diisi untuk proses penghapusan.');
  }
  if (memberId === currentUser.uid) {
    throw new Error('Admin tidak dapat menghapus keanggotaannya sendiri melalui menu ini.');
  }

  const subjectPath = `schools/${schoolId}/subjects`;
  let ownedSubjects;
  try {
    ownedSubjects = await getDocs(
      query(collection(db, subjectPath), where('authorId', '==', memberId)),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, subjectPath);
  }

  const gradesPath = `schools/${schoolId}/grades`;
  for (const subject of ownedSubjects.docs) {
    await deleteMatchingDocuments(gradesPath, 'subjectId', subject.id);
  }
  await deleteMatchingDocuments(gradesPath, 'authorId', memberId);

  for (let i = 0; i < ownedSubjects.docs.length; i += 400) {
    const batch = writeBatch(db);
    ownedSubjects.docs.slice(i, i + 400).forEach((subject) => batch.delete(subject.ref));
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, subjectPath);
    }
  }

  const memberPath = `schools/${schoolId}/members/${memberId}`;
  try {
    await deleteDoc(doc(db, 'schools', schoolId, 'members', memberId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, memberPath);
  }

  const linkPath = `userWorkspaces/${memberId}`;
  let linkSnap;
  try {
    const linkRef = doc(db, 'userWorkspaces', memberId);
    linkSnap = await getDoc(linkRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, linkPath);
  }
  if (linkSnap.exists() && linkSnap.data().schoolId === schoolId) {
    try {
      await deleteDoc(doc(db, 'userWorkspaces', memberId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, linkPath);
    }
  }
}

export async function listSchoolInvites(targetSchoolIdRaw: string): Promise<SchoolInviteRecord[]> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) return [];
  const schoolId = sanitizeId(targetSchoolIdRaw);
  try {
    const snap = await getDocs(
      query(collection(db, 'invites'), where('schoolId', '==', schoolId), limit(200)),
    );
    const list: SchoolInviteRecord[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      list.push({
        id: docSnap.id,
        email: String(d.email || ''),
        schoolId: String(d.schoolId || schoolId),
        schoolName: String(d.schoolName || 'Sekolah Dasar'),
        role: d.role === 'admin' ? 'admin' : 'teacher',
      });
    });
    return list;
  } catch (error) {
    console.warn('Gagal memuat daftar undangan sekolah:', error);
    return [];
  }
}

export async function createSchoolInvite(
  targetSchoolIdRaw: string,
  schoolNameRaw: string,
  emailRaw: string,
  role: 'admin' | 'teacher' = 'teacher',
): Promise<SchoolInviteRecord> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) {
    throw new Error('Akun belum login atau email belum terverifikasi.');
  }
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const cleanEmail = emailRaw.trim().toLowerCase().slice(0, 120);
  const cleanSchoolName = (schoolNameRaw.trim() || 'Sekolah Dasar').slice(0, 120);
  const inviteId = sanitizeId(`inv_${schoolId.slice(0, 32)}_${cleanEmail}`).slice(0, 128);
  await setDoc(doc(db, 'invites', inviteId), {
    email: cleanEmail,
    schoolId,
    schoolName: cleanSchoolName,
    role,
    invitedBy: currentUser.uid,
    createdAt: serverTimestamp(),
  });
  return {
    id: inviteId,
    email: cleanEmail,
    schoolId,
    schoolName: cleanSchoolName,
    role,
  };
}

export async function deleteSchoolInvite(inviteIdRaw: string): Promise<void> {
  const inviteId = sanitizeId(inviteIdRaw);
  if (!inviteId) return;
  await deleteDoc(doc(db, 'invites', inviteId));
}

export async function linkManualSchoolForCurrentUser(targetSchoolIdRaw: string): Promise<string> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) {
    throw new Error('Silakan masuk dengan akun Google terlebih dahulu.');
  }
  const schoolId = sanitizeId(targetSchoolIdRaw.trim());
  if (!schoolId) {
    throw new Error('ID Sekolah tidak valid.');
  }
  const snap = await getDoc(doc(db, 'schools', schoolId));
  if (!snap.exists()) {
    throw new Error('Ruang kerja sekolah dengan ID tersebut tidak ditemukan.');
  }
  setManualLinkedSchoolId(currentUser.uid, schoolId);
  try {
    await setDoc(doc(db, 'userWorkspaces', sanitizeId(currentUser.uid)), {
      uid: sanitizeId(currentUser.uid),
      schoolId,
      role: 'teacher',
      updatedBy: currentUser.uid,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Manual local link still persists even if userWorkspaces rules aren't deployed
  }
  return schoolId;
}

export async function pushStudentsRosterToSchool(
  targetSchoolIdRaw: string,
  students: Student[],
  replaceAll: boolean,
  subjects?: SubjectInfo[],
): Promise<void> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  if (!schoolId) return;
  await syncCloudStudentsRoster(schoolId, students, replaceAll);
  if (subjects && subjects.length > 0) {
    try {
      const existingSubjectsSnap = await getDocs(
        query(collection(db, `schools/${schoolId}/subjects`), limit(1)),
      );
      if (existingSubjectsSnap.empty) {
        await saveCloudSubjects(schoolId, subjects);
      }
    } catch {
      // ignore optional subject seed failure
    }
  }
}

export async function resolveUserTargetSchoolId(
  userUidRaw: string,
  userEmailRaw: string | null | undefined,
  userDisplayNameRaw: string | null | undefined,
  isAdmin: boolean,
): Promise<{
  schoolId: string;
  linkMode: 'own' | 'shared' | 'invited' | 'admin';
}> {
  const userUid = sanitizeId(userUidRaw);
  const cleanEmail = (userEmailRaw || '').trim().toLowerCase();
  const cleanName = (userDisplayNameRaw || cleanEmail || userUid).trim().slice(0, 100);

  if (isAdmin) {
    const lastAdminSchool = getAdminLastSchoolId(userUid);
    if (lastAdminSchool) {
      try {
        const lastSnap = await getDoc(doc(db, 'schools', lastAdminSchool));
        if (lastSnap.exists()) {
          return { schoolId: lastAdminSchool, linkMode: 'admin' };
        }
      } catch {
        // ignore
      }
    }

    try {
      const ownStudentsSnap = await getDocs(
        query(collection(db, `schools/${userUid}/students`), limit(1)),
      );
      if (!ownStudentsSnap.empty) {
        return { schoolId: userUid, linkMode: 'own' };
      }
      const allSchools = await listAllCloudSchools();
      const ordered = [...allSchools].sort((a, b) => {
        const aPri = a.ownerEmail.toLowerCase() === PRIMARY_ADMIN_EMAIL ? 0 : 1;
        const bPri = b.ownerEmail.toLowerCase() === PRIMARY_ADMIN_EMAIL ? 0 : 1;
        return aPri - bPri;
      });
      for (const candidate of ordered) {
        if (candidate.schoolId === userUid) continue;
        const stuSnap = await getDocs(
          query(collection(db, `schools/${candidate.schoolId}/students`), limit(1)),
        );
        if (!stuSnap.empty) {
          setAdminLastSchoolId(userUid, candidate.schoolId);
          return { schoolId: candidate.schoolId, linkMode: 'admin' };
        }
      }
    } catch {
      // ignore fallback to own
    }
    return { schoolId: userUid, linkMode: 'own' };
  }

  // Non-admin teacher: 1) Check userWorkspaces/{uid}
  try {
    const linkSnap = await getDoc(doc(db, 'userWorkspaces', userUid));
    if (linkSnap.exists()) {
      const linkedSchoolId = sanitizeId(String(linkSnap.data().schoolId || ''));
      if (linkedSchoolId) {
        const schoolSnap = await getDoc(doc(db, 'schools', linkedSchoolId));
        if (schoolSnap.exists()) {
          return { schoolId: linkedSchoolId, linkMode: 'shared' };
        }
      }
    }
  } catch {
    // userWorkspaces may not exist or rules may not be deployed yet
  }

  // 2) Check pending email invite in /invites
  if (cleanEmail) {
    try {
      const inviteSnap = await getDocs(
        query(collection(db, 'invites'), where('email', '==', cleanEmail), limit(5)),
      );
      if (!inviteSnap.empty) {
        const firstDoc = inviteSnap.docs[0];
        const inv = firstDoc.data();
        const targetSchoolId = sanitizeId(String(inv.schoolId || ''));
        const role = inv.role === 'admin' ? 'admin' : 'teacher';
        if (targetSchoolId) {
          const memberRef = doc(db, 'schools', targetSchoolId, 'members', userUid);
          const memberSnap = await getDoc(memberRef);
          if (!memberSnap.exists()) {
            await setDoc(memberRef, {
              uid: userUid,
              displayName: cleanName,
              role,
              inviteId: firstDoc.id,
              createdAt: serverTimestamp(),
            });
          }
          await setDoc(doc(db, 'userWorkspaces', userUid), {
            uid: userUid,
            schoolId: targetSchoolId,
            role,
            updatedBy: userUid,
            updatedAt: serverTimestamp(),
          });
          try {
            await deleteDoc(doc(db, 'invites', firstDoc.id));
          } catch {
            // optional cleanup
          }
          return { schoolId: targetSchoolId, linkMode: 'invited' };
        }
      }
    } catch (err) {
      console.warn('Pemeriksaan undangan sekolah dilewati:', err);
    }
  }

  // 3) Check manual linked schoolId stored in localStorage
  const manualLinkedId = getManualLinkedSchoolId(userUid);
  if (manualLinkedId) {
    try {
      const schoolSnap = await getDoc(doc(db, 'schools', manualLinkedId));
      if (schoolSnap.exists()) {
        return { schoolId: manualLinkedId, linkMode: 'shared' };
      }
    } catch {
      // clear invalid/unlinked manual school id
      setManualLinkedSchoolId(userUid, '');
    }
  }

  return { schoolId: userUid, linkMode: 'own' };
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

function isPermissionDeniedFailure(error: unknown): boolean {
  const raw = error instanceof Error ? error.message : String(error || '');
  const lower = raw.toLowerCase();
  return lower.includes('permission') || lower.includes('insufficient');
}

function describeCreatePayloadSummary(
  createIdentityFields: Record<string, unknown>,
  mutableFields: Record<string, unknown>,
  actorUid?: string,
): string {
  const merged = { ...createIdentityFields, ...mutableFields };
  const keys = Object.keys(merged);
  const kktpKeys =
    merged.kktpScores && typeof merged.kktpScores === 'object'
      ? Object.keys(merged.kktpScores as Record<string, unknown>).join(',')
      : 'none';
  return `createPayload(keys=${keys.length}, uid="${actorUid || ''}", author="${String(merged.authorId || '')}", updBy="${String(merged.updatedBy || '')}", studentId="${String(merged.studentId || '')}", sem="${String(merged.semester || '')}", rombel="${String(merged.rombel || '')}", sakit=${typeof merged.sakit}:${String(merged.sakit)}, kktp=[${kktpKeys}])`;
}

function describeUpdatePayloadSummary(
  existingData: Record<string, unknown>,
  updateFields: Record<string, unknown>,
  needsCreatedAtBackfill: boolean,
  actorUid?: string,
): string {
  const sentKeys = [
    ...Object.keys(updateFields),
    ...(needsCreatedAtBackfill ? ['createdAt'] : []),
    'updatedAt',
  ];
  return `updatePayload(keys=${sentKeys.length}:[${sentKeys.join(',')}], uid="${actorUid || ''}", existingAuthor="${String(existingData.authorId ?? '')}", hasCreatedAt=${Boolean(existingData.createdAt)}, existingSubj="${String(existingData.subjectId ?? '')}", existingRombel="${String(existingData.rombel ?? '')}", existingSem="${String(existingData.semester ?? '')}")`;
}

async function diagnoseGradePermissionDenial(
  schoolId: string,
  subjectId: string,
  rombel: RombelId,
  actorUid: string,
  gradeId?: string,
  payloadSummary?: string,
  gradeForUpdateDiff?: StudentSubjectGrade,
): Promise<string> {
  try {
    const cleanSubjectId = sanitizeSubjectId(subjectId);
    const current = auth.currentUser;
    let claimVerified: string = 'unknown';
    if (current) {
      try {
        const tokenRes = await current.getIdTokenResult();
        claimVerified = String(tokenRes.claims?.email_verified === true);
      } catch {
        claimVerified = 'error';
      }
    }
    if (claimVerified === 'false') {
      return `Token autentikasi belum memiliki klaim email_verified=true (silakan keluar lalu masuk kembali).`;
    }

    const [subjectSnap, memberSnap, gradeSnap] = await Promise.all([
      getDoc(doc(db, 'schools', schoolId, 'subjects', cleanSubjectId)),
      getDoc(doc(db, 'schools', schoolId, 'members', actorUid)),
      gradeId ? getDoc(doc(db, 'schools', schoolId, 'grades', gradeId)).catch(() => null) : Promise.resolve(null),
    ]);

    let effectiveSummary = payloadSummary;
    if (gradeSnap && gradeSnap.exists()) {
      const gData = gradeSnap.data() as Record<string, unknown>;
      const docSubjectId = typeof gData.subjectId === 'string' ? gData.subjectId.trim() : '';
      const docRombel = typeof gData.rombel === 'string' ? gData.rombel.trim() : '';
      if (docSubjectId && docSubjectId !== cleanSubjectId) {
        return `Dokumen nilai di server memiliki subjectId="${docSubjectId}" (berbeda dari "${cleanSubjectId}").`;
      }
      if (docRombel && docRombel !== rombel) {
        return `Dokumen nilai di server memiliki rombel="${docRombel}" (berbeda dari "${rombel}").`;
      }
      if (gradeForUpdateDiff) {
        const built = buildSubjectGradeCloudFields(gradeForUpdateDiff, actorUid);
        const { updateFields, needsCreatedAtBackfill } = buildSubjectGradeUpdatePayload(
          gData,
          built.createIdentityFields,
          built.mutableFields,
        );
        effectiveSummary = describeUpdatePayloadSummary(
          gData,
          updateFields,
          needsCreatedAtBackfill,
          actorUid,
        );
      }
    }

    if (!subjectSnap.exists()) {
      return `Dokumen mapel "${cleanSubjectId}" belum ada di server Firestore (simpan ulang di menu Mata Pelajaran).`;
    }

    const subjectData = subjectSnap.data();
    const subjectAuthor = typeof subjectData.authorId === 'string' ? subjectData.authorId : '';
    const subjectRombels = Array.isArray(subjectData.rombels)
      ? subjectData.rombels.filter((r): r is string => typeof r === 'string')
      : [];

    if (subjectRombels.length > 0 && !subjectRombels.includes(rombel)) {
      return `Rombel "${rombel}" belum terdaftar di dokumen mapel "${cleanSubjectId}" di server Firestore.`;
    }

    const isAuthor = Boolean(subjectAuthor && subjectAuthor === actorUid);
    if (isAuthor) {
      const extra = effectiveSummary ? ` [${effectiveSummary}]` : '';
      return `Data mapel "${cleanSubjectId}" di server sudah cocok (authorId="${subjectAuthor}", rombel "${rombel}"), namun aturan Firestore server menolak tulis${extra}.`;
    }

    if (!memberSnap.exists()) {
      return `Akun Anda (${actorUid}) bukan pembuat mapel (authorId="${subjectAuthor || 'kosong'}") dan dokumen keanggotaan belum tercatat di sekolah ini.`;
    }

    const memberData = memberSnap.data();
    const assignedSubjects = Array.isArray(memberData.assignedSubjectIds)
      ? memberData.assignedSubjectIds.map((s) => String(s || ''))
      : [];
    const assignedRombels = Array.isArray(memberData.assignedRombels)
      ? memberData.assignedRombels.map((r) => String(r || ''))
      : [];

    if (!assignedSubjects.includes(cleanSubjectId)) {
      return `Akun Anda (${actorUid}) bukan pembuat mapel (authorId="${subjectAuthor || 'kosong'}") dan "${cleanSubjectId}" belum ada di assignedSubjectIds server.`;
    }

    if (assignedRombels.length > 0 && !assignedRombels.includes(rombel)) {
      return `Penugasan guru di server membatasi rombel ke [${assignedRombels.join(', ')}], tidak termasuk "${rombel}".`;
    }

    const extra = effectiveSummary ? ` [${effectiveSummary}]` : '';
    return `Penugasan mapel "${cleanSubjectId}" & rombel "${rombel}" di server sudah cocok, namun aturan Firestore server menolak tulis${extra}.`;
  } catch {
    return '';
  }
}

export function formatCloudErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error || '');
  let detail = raw;
  let pathInfo = '';
  try {
    const parsed = JSON.parse(raw) as {
      error?: string;
      operationType?: string;
      path?: string | null;
    };
    if (parsed && typeof parsed.error === 'string' && parsed.error) {
      detail = parsed.error;
    }
    if (parsed?.operationType || parsed?.path) {
      pathInfo = ` [${[parsed.operationType, parsed.path].filter(Boolean).join(' ')}]`;
    }
  } catch {
    // plain error string
  }
  const lower = detail.toLowerCase();
  if (lower.includes('permission') || lower.includes('insufficient')) {
    return `Izin Firestore ditolak${pathInfo}: ${detail}. Pastikan aturan Firestore terbaru sudah ter-deploy lewat "npm run deploy:firebase".`;
  }
  if (lower.includes('offline') || lower.includes('network') || lower.includes('unavailable')) {
    return `Koneksi ke server cloud terganggu / offline${pathInfo}. Nilai tersimpan di perangkat ini.`;
  }
  return `${detail || 'Terjadi kesalahan saat menyinkronkan ke cloud.'}${pathInfo}`;
}

export async function saveCloudGrade(
  targetSchoolIdRaw: string,
  grade: StudentSubjectGrade,
  options?: { skipPermissionDiagnosis?: boolean; verifiedActorUid?: string },
): Promise<void> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const actorUid = options?.verifiedActorUid || await refreshVerifiedActorUid();
  const { gradeId, createIdentityFields, mutableFields } = buildSubjectGradeCloudFields(
    grade,
    actorUid,
  );
  const path = `schools/${schoolId}/grades/${gradeId}`;
  const ref = doc(db, 'schools', schoolId, 'grades', gradeId);

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    if (!options?.skipPermissionDiagnosis && isPermissionDeniedFailure(error)) {
      const hint = await diagnoseGradePermissionDenial(
        schoolId,
        createIdentityFields.subjectId,
        createIdentityFields.rombel,
        actorUid,
      );
      if (hint) {
        const msg = error instanceof Error ? error.message : String(error);
        handleFirestoreError(new Error(`${msg} (${hint})`), OperationType.GET, path);
      }
    }
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (!snap.exists()) {
    try {
      await setDoc(ref, {
        ...createIdentityFields,
        ...mutableFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      if (!options?.skipPermissionDiagnosis && isPermissionDeniedFailure(error)) {
        const hint = await diagnoseGradePermissionDenial(
          schoolId,
          createIdentityFields.subjectId,
          createIdentityFields.rombel,
          actorUid,
          gradeId,
          describeCreatePayloadSummary(createIdentityFields, mutableFields, actorUid),
        );
        if (hint) {
          const msg = error instanceof Error ? error.message : String(error);
          handleFirestoreError(new Error(`${msg} (${hint})`), OperationType.CREATE, path);
        }
      }
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  } else {
    const existingData = (snap.data() || {}) as Record<string, unknown>;
    const { updateFields, needsCreatedAtBackfill } = buildSubjectGradeUpdatePayload(
      existingData,
      createIdentityFields,
      mutableFields,
    );
    try {
      await updateDoc(ref, {
        ...updateFields,
        ...(needsCreatedAtBackfill ? { createdAt: serverTimestamp() } : {}),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      if (!options?.skipPermissionDiagnosis && isPermissionDeniedFailure(error)) {
        const hint = await diagnoseGradePermissionDenial(
          schoolId,
          createIdentityFields.subjectId,
          createIdentityFields.rombel,
          actorUid,
          gradeId,
          describeUpdatePayloadSummary(existingData, updateFields, needsCreatedAtBackfill, actorUid),
        );
        if (hint) {
          const msg = error instanceof Error ? error.message : String(error);
          handleFirestoreError(new Error(`${msg} (${hint})`), OperationType.UPDATE, path);
        }
      }
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }
}

export async function saveCloudGradesBatch(
  targetSchoolIdRaw: string,
  gradesList: StudentSubjectGrade[],
): Promise<void> {
  if (gradesList.length === 0) return;
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const actorUid = await refreshVerifiedActorUid();
  const CHUNK_SIZE = 6;
  const failures: Array<{ gradeId: string; grade: StudentSubjectGrade; error: string }> = [];
  for (let i = 0; i < gradesList.length; i += CHUNK_SIZE) {
    const slice = gradesList.slice(i, i + CHUNK_SIZE);
    const results = await Promise.allSettled(
      slice.map((g) =>
        saveCloudGrade(targetSchoolIdRaw, g, {
          skipPermissionDiagnosis: true,
          verifiedActorUid: actorUid,
        }),
      ),
    );
    for (let index = 0; index < results.length; index++) {
      const result = results[index];
      if (result.status === 'rejected') {
        const firstErrMsg =
          result.reason instanceof Error ? result.reason.message : String(result.reason);
        // Retry once for transient non-permission errors during large batch updates
        if (!isPermissionDeniedFailure(firstErrMsg)) {
          try {
            await saveCloudGrade(targetSchoolIdRaw, slice[index], {
              skipPermissionDiagnosis: true,
              verifiedActorUid: actorUid,
            });
            continue;
          } catch (retryErr) {
            failures.push({
              gradeId: sanitizeId(slice[index].id),
              grade: slice[index],
              error: retryErr instanceof Error ? retryErr.message : String(retryErr),
            });
            continue;
          }
        }
        failures.push({
          gradeId: sanitizeId(slice[index].id),
          grade: slice[index],
          error: firstErrMsg,
        });
      }
    }
  }

  if (failures.length > 0) {
    let firstFailure: { error?: string; operationType?: string; path?: string | null } = {};
    try {
      firstFailure = JSON.parse(failures[0].error);
    } catch {
      firstFailure = { error: failures[0].error };
    }

    let diagnosticHint = '';
    if (isPermissionDeniedFailure(firstFailure.error || failures[0].error)) {
      const firstBuilt = buildSubjectGradeCloudFields(failures[0].grade, actorUid);
      const isUpdateFailure = firstFailure.operationType === OperationType.UPDATE;
      diagnosticHint = await diagnoseGradePermissionDenial(
        schoolId,
        failures[0].grade.subjectId,
        failures[0].grade.rombel,
        actorUid,
        failures[0].gradeId,
        describeCreatePayloadSummary(firstBuilt.createIdentityFields, firstBuilt.mutableFields, actorUid),
        isUpdateFailure ? failures[0].grade : undefined,
      );
    }

    const failedIds = failures.slice(0, 10).map(({ gradeId }) => gradeId).join(', ');
    const moreFailures = failures.length > 10 ? `, dan ${failures.length - 10} lainnya` : '';
    const detailSuffix = diagnosticHint ? ` — ${diagnosticHint}` : '';
    throw new Error(
      JSON.stringify({
        error: `${failures.length} dari ${gradesList.length} nilai gagal; ID: ${failedIds}${moreFailures}. ${firstFailure.error || 'Periksa detail kesalahan di konsol.'}${detailSuffix}`,
        operationType: firstFailure.operationType || 'BATCH',
        path: firstFailure.path || null,
      }),
    );
  }
}

export async function saveCloudRaporNote(
  targetSchoolIdRaw: string,
  note: StudentRaporNote,
  semester: Semester,
): Promise<void> {
  const schoolId = sanitizeId(targetSchoolIdRaw);
  const actorUid = requireVerifiedActorUid();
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
