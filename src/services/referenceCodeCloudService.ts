import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase';
import type {
  AssignmentLearningPlan,
  ClassAttendanceSession,
  SchoolMemberRecord,
  SchoolProfile,
  Student,
  StudentRaporNote,
  SubjectAttendanceSession,
  SubjectInfo,
  TeachingAssignment,
  TeachingSchedule,
} from '../types/rapor';
import type {
  ReferenceCodeActor,
  ReferenceCodeAuditLog,
  ReferenceCodeConfig,
  ReferenceCodeCounterDoc,
  ReferenceCodeIndexEntry,
  ReferenceCodeRegistryState,
} from '../types/referenceCode';
import {
  createDefaultReferenceCodeConfig,
  createEmptyReferenceCodeRegistry,
  InMemoryReferenceCodeStore,
  normalizeReferenceCode,
  normalizeReferenceCodeConfig,
  ReferenceCodeService,
  type ReferenceCodeStoreAdapter,
  type ReferenceCodeStoreTransaction,
} from '../utils/referenceCodes';
import { isLikelyNetworkOfflineError } from '../utils/attendanceSync';

const LOCAL_REF_CONFIG_KEY = 'erapor_ref_code_config_v1';
const LOCAL_REF_REGISTRY_KEY = 'erapor_ref_code_registry_v1';
const LOCAL_REF_AUDIT_KEY = 'erapor_ref_code_audit_v1';

function sanitizeDocKey(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_\-]/g, '_')
    .slice(0, 96);
}

export function loadLocalReferenceCodeState(): {
  config: ReferenceCodeConfig;
  registry: ReferenceCodeRegistryState;
  auditLogs: ReferenceCodeAuditLog[];
} {
  try {
    const rawConfig = localStorage.getItem(LOCAL_REF_CONFIG_KEY);
    const rawRegistry = localStorage.getItem(LOCAL_REF_REGISTRY_KEY);
    const rawAudit = localStorage.getItem(LOCAL_REF_AUDIT_KEY);
    return {
      config: rawConfig ? normalizeReferenceCodeConfig(JSON.parse(rawConfig)) : createDefaultReferenceCodeConfig(),
      registry: rawRegistry
        ? { ...createEmptyReferenceCodeRegistry(), ...JSON.parse(rawRegistry) }
        : createEmptyReferenceCodeRegistry(),
      auditLogs: rawAudit ? (JSON.parse(rawAudit) as ReferenceCodeAuditLog[]).slice(0, 300) : [],
    };
  } catch {
    return {
      config: createDefaultReferenceCodeConfig(),
      registry: createEmptyReferenceCodeRegistry(),
      auditLogs: [],
    };
  }
}

export function saveLocalReferenceCodeState(snapshot: {
  config: ReferenceCodeConfig;
  registry: ReferenceCodeRegistryState;
  auditLogs: ReferenceCodeAuditLog[];
}): void {
  try {
    localStorage.setItem(LOCAL_REF_CONFIG_KEY, JSON.stringify(snapshot.config));
    localStorage.setItem(LOCAL_REF_REGISTRY_KEY, JSON.stringify(snapshot.registry));
    localStorage.setItem(LOCAL_REF_AUDIT_KEY, JSON.stringify(snapshot.auditLogs.slice(0, 300)));
  } catch {
    // ignore quota errors
  }
}

/**
 * Concurrency-safe Firestore adapter using Firestore runTransaction
 * across referenceCodeCounters + referenceCodeIndex + referenceCodeAuditLogs.
 * Each school tenant is strictly isolated under `schools/{schoolId}/...`.
 */
export class FirestoreReferenceCodeStore implements ReferenceCodeStoreAdapter {
  public readonly schoolId: string;
  private readonly fallbackStore: InMemoryReferenceCodeStore;

  constructor(schoolId: string, initialLocal?: ReturnType<typeof loadLocalReferenceCodeState>) {
    this.schoolId = sanitizeDocKey(schoolId) || 'main_school';
    const local = initialLocal || loadLocalReferenceCodeState();
    this.fallbackStore = new InMemoryReferenceCodeStore({
      schoolId: this.schoolId,
      config: local.config,
      registry: local.registry,
      auditLogs: local.auditLogs,
    });
  }

  private configRef() {
    return doc(db, 'schools', this.schoolId, 'referenceCodeConfig', 'default');
  }

  private counterRef(counterKey: string) {
    return doc(db, 'schools', this.schoolId, 'referenceCodeCounters', sanitizeDocKey(counterKey));
  }

  private indexRef(code: string) {
    return doc(db, 'schools', this.schoolId, 'referenceCodeIndex', sanitizeDocKey(normalizeReferenceCode(code)));
  }

  private auditRef(logId: string) {
    return doc(db, 'schools', this.schoolId, 'referenceCodeAuditLogs', sanitizeDocKey(logId));
  }

  async getConfig(): Promise<ReferenceCodeConfig> {
    try {
      const snap = await getDoc(this.configRef());
      if (snap.exists()) {
        const normalized = normalizeReferenceCodeConfig(snap.data() as Partial<ReferenceCodeConfig>);
        await this.fallbackStore.saveConfig(normalized);
        saveLocalReferenceCodeState(this.fallbackStore.exportSnapshot());
        return normalized;
      }
    } catch {
      // offline or permission fallback to cached local config
    }
    return this.fallbackStore.getConfig();
  }

  async saveConfig(config: ReferenceCodeConfig): Promise<void> {
    const normalized = normalizeReferenceCodeConfig(config);
    await setDoc(
      this.configRef(),
      {
        ...normalized,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
    await this.fallbackStore.saveConfig(normalized);
    saveLocalReferenceCodeState(this.fallbackStore.exportSnapshot());
  }

  async runAtomic<T>(fn: (tx: ReferenceCodeStoreTransaction) => Promise<T>): Promise<T> {
    try {
      const result = await runTransaction(db, async (fsTx) => {
        // Buffer writes so all Firestore reads happen before writes (Firestore transaction requirement!)
        const pendingCounterWrites = new Map<string, ReferenceCodeCounterDoc>();
        const pendingIndexWrites = new Map<string, ReferenceCodeIndexEntry>();
        const pendingLogs: ReferenceCodeAuditLog[] = [];

        const adapterTx: ReferenceCodeStoreTransaction = {
          getCounter: async (counterKey) => {
            const buffered = pendingCounterWrites.get(counterKey);
            if (buffered) return buffered.lastSequence;
            const snap = await fsTx.get(this.counterRef(counterKey));
            if (!snap.exists()) return 0;
            const val = Number(snap.data().lastSequence);
            return Number.isFinite(val) ? val : 0;
          },
          setCounter: async (counter) => {
            pendingCounterWrites.set(counter.key, counter);
          },
          getIndexEntry: async (code) => {
            const norm = normalizeReferenceCode(code);
            const buffered = pendingIndexWrites.get(norm);
            if (buffered) return buffered;
            const snap = await fsTx.get(this.indexRef(norm));
            if (!snap.exists()) return null;
            return snap.data() as ReferenceCodeIndexEntry;
          },
          setIndexEntry: async (entry) => {
            pendingIndexWrites.set(normalizeReferenceCode(entry.code), entry);
          },
          setAlias: async () => {
            // Alias stored via archived index entry's replacedByCode
          },
          appendAuditLog: async (log) => {
            pendingLogs.push(log);
          },
        };

        const out = await fn(adapterTx);

        // Flush all writes atomically inside the same Firestore transaction
        for (const counter of pendingCounterWrites.values()) {
          fsTx.set(
            this.counterRef(counter.key),
            {
              ...counter,
              updatedAt: counter.updatedAt,
            },
            { merge: true },
          );
        }
        for (const entry of pendingIndexWrites.values()) {
          const payload: Record<string, unknown> = {
            code: entry.code,
            entityType: entry.entityType,
            entityId: entry.entityId,
            schoolId: entry.schoolId,
            status: entry.status,
            createdAt: entry.createdAt,
            ...(entry.updatedAt ? { updatedAt: entry.updatedAt } : {}),
            ...(entry.replacedByCode ? { replacedByCode: entry.replacedByCode } : {}),
            ...(entry.expiresAt ? { expiresAt: entry.expiresAt } : {}),
          };
          fsTx.set(this.indexRef(entry.code), payload, { merge: true });
        }
        for (const log of pendingLogs) {
          fsTx.set(this.auditRef(log.id), {
            ...log,
            createdAtServer: serverTimestamp(),
          });
        }

        return { out, pendingCounterWrites, pendingIndexWrites, pendingLogs };
      });

      // Mirror committed writes into local cache snapshot
      await this.fallbackStore.runAtomic(async (localTx) => {
        for (const c of result.pendingCounterWrites.values()) await localTx.setCounter(c);
        for (const e of result.pendingIndexWrites.values()) await localTx.setIndexEntry(e);
        for (const l of result.pendingLogs) await localTx.appendAuditLog(l);
      });
      saveLocalReferenceCodeState(this.fallbackStore.exportSnapshot());

      return result.out;
    } catch (error) {
      if (isLikelyNetworkOfflineError(error)) {
        const localOut = await this.fallbackStore.runAtomic(fn);
        saveLocalReferenceCodeState(this.fallbackStore.exportSnapshot());
        return localOut;
      }
      // Permission or Firestore transaction fallback to local store for read-only/guest contexts
      const msg = error instanceof Error ? error.message.toLowerCase() : '';
      if (msg.includes('permission') || msg.includes('unauthenticated')) {
        const localOut = await this.fallbackStore.runAtomic(fn);
        saveLocalReferenceCodeState(this.fallbackStore.exportSnapshot());
        return localOut;
      }
      throw error;
    }
  }

  async listIndexEntries(): Promise<ReferenceCodeIndexEntry[]> {
    try {
      const snap = await getDocs(
        query(collection(db, 'schools', this.schoolId, 'referenceCodeIndex'), limit(1500)),
      );
      return snap.docs.map((d) => d.data() as ReferenceCodeIndexEntry);
    } catch {
      return this.fallbackStore.listIndexEntries();
    }
  }

  async listAuditLogs(): Promise<ReferenceCodeAuditLog[]> {
    try {
      const snap = await getDocs(
        query(
          collection(db, 'schools', this.schoolId, 'referenceCodeAuditLogs'),
          orderBy('timestamp', 'desc'),
          limit(200),
        ),
      );
      const remote = snap.docs.map((d) => d.data() as ReferenceCodeAuditLog);
      if (remote.length > 0) return remote;
    } catch {
      // fallback to local logs
    }
    return this.fallbackStore.listAuditLogs();
  }

  exportLocalSnapshot() {
    return this.fallbackStore.exportSnapshot();
  }
}

export function createReferenceCodeServiceForSchool(
  schoolId: string | null | undefined,
  isCloudEnabled: boolean,
): {
  service: ReferenceCodeService;
  persistLocal: () => void;
} {
  const local = loadLocalReferenceCodeState();
  if (isCloudEnabled && schoolId) {
    const store = new FirestoreReferenceCodeStore(schoolId, local);
    const service = new ReferenceCodeService(store, local.config);
    return {
      service,
      persistLocal: () => saveLocalReferenceCodeState(store.exportLocalSnapshot()),
    };
  }
  const store = new InMemoryReferenceCodeStore({
    schoolId: schoolId || 'local_school',
    config: local.config,
    registry: local.registry,
    auditLogs: local.auditLogs,
  });
  const service = new ReferenceCodeService(store, local.config);
  return {
    service,
    persistLocal: () => saveLocalReferenceCodeState(store.exportSnapshot()),
  };
}

/**
 * Persists migrated referenceCode fields to Firestore in safe chunks (<= 400 ops/batch).
 * Only updates documents that did not previously have a valid referenceCode.
 * Never alters document IDs or foreign keys.
 */
export async function persistMigratedReferenceCodesToCloud(params: {
  schoolId: string;
  before: {
    school: SchoolProfile;
    students: Student[];
    subjects: SubjectInfo[];
    schoolMembers: SchoolMemberRecord[];
    teachingAssignments: Record<string, TeachingAssignment>;
    schedules: Record<string, TeachingSchedule>;
    learningPlans: Record<string, AssignmentLearningPlan>;
    attendanceLogs: Record<string, ClassAttendanceSession>;
    subjectAttendanceSessions: Record<string, SubjectAttendanceSession>;
    notes: Record<string, StudentRaporNote>;
  };
  after: {
    school: SchoolProfile;
    students: Student[];
    subjects: SubjectInfo[];
    schoolMembers: SchoolMemberRecord[];
    teachingAssignments: Record<string, TeachingAssignment>;
    schedules: Record<string, TeachingSchedule>;
    learningPlans: Record<string, AssignmentLearningPlan>;
    attendanceLogs: Record<string, ClassAttendanceSession>;
    subjectAttendanceSessions: Record<string, SubjectAttendanceSession>;
    notes: Record<string, StudentRaporNote>;
  };
  actor: ReferenceCodeActor;
}): Promise<number> {
  const schoolId = sanitizeDocKey(params.schoolId);
  if (!schoolId) return 0;

  type BatchOp = { path: [string, ...string[]]; data: Record<string, unknown> };
  const ops: BatchOp[] = [];

  // School doc (academicYearCode, semesterCode, classProfiles with referenceCode)
  if (
    params.after.school.academicYearCode !== params.before.school.academicYearCode ||
    params.after.school.semesterCode !== params.before.school.semesterCode ||
    JSON.stringify(params.after.school.classProfiles || {}) !==
      JSON.stringify(params.before.school.classProfiles || {})
  ) {
    ops.push({
      path: ['schools', schoolId],
      data: {
        ...(params.after.school.academicYearCode
          ? { academicYearCode: params.after.school.academicYearCode }
          : {}),
        ...(params.after.school.semesterCode
          ? { semesterCode: params.after.school.semesterCode }
          : {}),
        ...(params.after.school.classProfiles
          ? { classProfiles: params.after.school.classProfiles }
          : {}),
        updatedAt: serverTimestamp(),
      },
    });
  }

  const prevMemberByUid = new Map(params.before.schoolMembers.map((m) => [m.uid, m]));
  for (const m of params.after.schoolMembers) {
    if (m.referenceCode && m.referenceCode !== prevMemberByUid.get(m.uid)?.referenceCode) {
      ops.push({
        path: ['schools', schoolId, 'members', sanitizeDocKey(m.uid)],
        data: { referenceCode: m.referenceCode, updatedAt: serverTimestamp() },
      });
    }
  }

  const prevSubById = new Map(params.before.subjects.map((s) => [s.id, s]));
  for (const s of params.after.subjects) {
    if (s.referenceCode && s.referenceCode !== prevSubById.get(s.id)?.referenceCode) {
      ops.push({
        path: ['schools', schoolId, 'subjects', sanitizeDocKey(s.id)],
        data: { referenceCode: s.referenceCode, updatedBy: params.actor.uid, updatedAt: serverTimestamp() },
      });
    }
  }

  const prevStudentById = new Map(params.before.students.map((s) => [s.id, s]));
  for (const st of params.after.students) {
    if (st.referenceCode && st.referenceCode !== prevStudentById.get(st.id)?.referenceCode) {
      ops.push({
        path: ['schools', schoolId, 'students', sanitizeDocKey(st.id)],
        data: { referenceCode: st.referenceCode, updatedBy: params.actor.uid, updatedAt: serverTimestamp() },
      });
    }
  }

  for (const [id, asg] of Object.entries(params.after.teachingAssignments)) {
    if (asg.referenceCode && asg.referenceCode !== params.before.teachingAssignments[id]?.referenceCode) {
      ops.push({
        path: ['schools', schoolId, 'teachingAssignments', sanitizeDocKey(id)],
        data: { referenceCode: asg.referenceCode, updatedAt: serverTimestamp() },
      });
    }
  }

  for (const [id, sch] of Object.entries(params.after.schedules)) {
    if (sch.referenceCode && sch.referenceCode !== params.before.schedules[id]?.referenceCode) {
      ops.push({
        path: ['schools', schoolId, 'schedules', sanitizeDocKey(id)],
        data: { referenceCode: sch.referenceCode, updatedBy: params.actor.uid, updatedAt: serverTimestamp() },
      });
    }
  }

  for (const [id, plan] of Object.entries(params.after.learningPlans)) {
    if (
      JSON.stringify(plan.learningTargets || []) !==
      JSON.stringify(params.before.learningPlans[id]?.learningTargets || [])
    ) {
      ops.push({
        path: ['schools', schoolId, 'learningPlans', sanitizeDocKey(id)],
        data: { learningTargets: plan.learningTargets, updatedBy: params.actor.uid, updatedAt: serverTimestamp() },
      });
    }
  }

  for (const [id, att] of Object.entries(params.after.attendanceLogs)) {
    if (att.referenceCode && att.referenceCode !== params.before.attendanceLogs[id]?.referenceCode) {
      ops.push({
        path: ['schools', schoolId, 'attendance', sanitizeDocKey(id)],
        data: { referenceCode: att.referenceCode, updatedAt: serverTimestamp() },
      });
    }
  }

  for (const [id, sess] of Object.entries(params.after.subjectAttendanceSessions)) {
    if (
      sess.referenceCode &&
      sess.referenceCode !== params.before.subjectAttendanceSessions[id]?.referenceCode
    ) {
      ops.push({
        path: ['schools', schoolId, 'subjectAttendanceSessions', sanitizeDocKey(id)],
        data: { referenceCode: sess.referenceCode, updatedAt: serverTimestamp() },
      });
    }
  }

  for (const [id, note] of Object.entries(params.after.notes)) {
    if (note.referenceCode && note.referenceCode !== params.before.notes[id]?.referenceCode) {
      ops.push({
        path: ['schools', schoolId, 'notes', sanitizeDocKey(id)],
        data: { referenceCode: note.referenceCode, updatedAt: serverTimestamp() },
      });
    }
  }

  const CHUNK_SIZE = 350;
  let written = 0;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const chunk = ops.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const op of chunk) {
      const [first, ...rest] = op.path;
      batch.set(doc(db, first, ...rest), op.data, { merge: true });
    }
    await batch.commit();
    written += chunk.length;
  }

  return written;
}
