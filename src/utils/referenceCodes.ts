import type {
  AssignmentLearningPlan,
  ClassAttendanceSession,
  ClassProfile,
  RombelId,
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
  ReferenceCodeAuditAction,
  ReferenceCodeAuditLog,
  ReferenceCodeConfig,
  ReferenceCodeCounterDoc,
  ReferenceCodeEntityInput,
  ReferenceCodeIndexEntry,
  ReferenceCodeMigrationStats,
  ReferenceCodeRegistryState,
  ReferenceCodeValidationResult,
  ReferenceEntityRuleConfig,
  ReferenceEntityType,
} from '../types/referenceCode';

// ============================================================
// STANDARD SUBJECT MNEMONIC DICTIONARY (Indonesian Curriculum)
// ============================================================

export const SUBJECT_MNEMONIC_DICTIONARY: ReadonlyArray<{
  patterns: RegExp[];
  mnemonic: string;
}> = [
  { patterns: [/\bmatematika\b/i, /\bmtk\b/i], mnemonic: 'MAT' },
  { patterns: [/\bbahasa\s+indonesia\b/i, /\bb\.?\s*indonesia\b/i, /\bbindo\b/i], mnemonic: 'BIN' },
  { patterns: [/\bbahasa\s+inggris\b/i, /\bb\.?\s*inggris\b/i, /\bbing\b/i], mnemonic: 'BIG' },
  { patterns: [/\bbahasa\s+arab\b/i, /\bb\.?\s*arab\b/i], mnemonic: 'BAR' },
  { patterns: [/\bbahasa\s+jawa\b/i, /\bb\.?\s*jawa\b/i], mnemonic: 'BJA' },
  { patterns: [/\bbahasa\s+sunda\b/i, /\bb\.?\s*sunda\b/i], mnemonic: 'BSU' },
  { patterns: [/\bbahasa\s+daerah\b/i, /\bb\.?\s*daerah\b/i], mnemonic: 'BDA' },
  { patterns: [/\bpendidikan\s+agama\s+islam\b/i, /\bpai\b/i, /\bpabp\b/i], mnemonic: 'PAI' },
  { patterns: [/\bpendidikan\s+agama\s+kristen\b/i, /\bpak\b/i], mnemonic: 'PAK' },
  { patterns: [/\bpendidikan\s+agama\s+katolik\b/i], mnemonic: 'PKT' },
  { patterns: [/\bpendidikan\s+agama\s+hindu\b/i], mnemonic: 'PAH' },
  { patterns: [/\bpendidikan\s+agama\s+buddha\b/i], mnemonic: 'PAB' },
  { patterns: [/\bpendidikan\s+pancasila\b/i, /\bppkn\b/i, /\bpkn\b/i], mnemonic: 'PPK' },
  { patterns: [/\bipas\b/i, /\bilmu\s+pengetahuan\s+alam\s*(?:dan|&)\s*sosial\b/i], mnemonic: 'IPA' },
  { patterns: [/\bilmu\s+pengetahuan\s+alam\b/i, /\bipa\b/i], mnemonic: 'IPA' },
  { patterns: [/\bilmu\s+pengetahuan\s+sosial\b/i, /\bips\b/i], mnemonic: 'IPS' },
  { patterns: [/\bpjok\b/i, /\bpendidikan\s+jasmani\b/i, /\bolahraga\b/i, /\bpenjas\b/i], mnemonic: 'PJOK' },
  { patterns: [/\bseni\s+budaya\b/i, /\bsbdp\b/i, /\bsbk\b/i, /\bseni\s+dan\s+budaya\b/i], mnemonic: 'SBK' },
  { patterns: [/\bseni\s+musik\b/i], mnemonic: 'SMK' },
  { patterns: [/\bseni\s+rupa\b/i], mnemonic: 'SRP' },
  { patterns: [/\bseni\s+tari\b/i], mnemonic: 'STR' },
  { patterns: [/\bseni\s+teater\b/i], mnemonic: 'STT' },
  { patterns: [/\binformatika\b/i, /\btik\b/i, /\bkomputer\b/i, /\bkoding\b/i], mnemonic: 'TIK' },
  { patterns: [/\btahfidz\b/i, /\btahfiz\b/i, /\bal[\s-]?qur'?an\b/i], mnemonic: 'THF' },
  { patterns: [/\bbtq\b/i, /\bbaca\s+tulis\s+qur'?an\b/i], mnemonic: 'BTQ' },
  { patterns: [/\bprakarya\b/i], mnemonic: 'PKY' },
  { patterns: [/\bpramuka\b/i], mnemonic: 'PRM' },
  { patterns: [/\bmuatan\s+lokal\b/i, /\bmulok\b/i], mnemonic: 'MLK' },
  { patterns: [/\bproyek\s+penguatan\b/i, /\bp5\b/i], mnemonic: 'P5' },
  { patterns: [/\bakidah\s+akhlak\b/i], mnemonic: 'AKD' },
  { patterns: [/\bfikih\b/i, /\bfiqih\b/i], mnemonic: 'FQH' },
  { patterns: [/\bsejarah\s+kebudayaan\s+islam\b/i, /\bski\b/i], mnemonic: 'SKI' },
];

const PERSON_PREFIX_TITLES = new Set([
  'BAPAK', 'IBU', 'PAK', 'BU', 'DRS', 'DRA', 'DR', 'PROF', 'IR', 'H', 'HJ',
  'UST', 'USTADZ', 'USTADZAH', 'KH', 'KYAI', 'NYAI', 'MR', 'MRS', 'MS',
]);

const PERSON_STOP_WORDS = new Set([
  'SPD', 'SPDI', 'MPD', 'SAG', 'SSI', 'SE', 'SH', 'SKOM', 'ST', 'MSI', 'MM',
  'GR', 'BIN', 'BINTI', 'AL',
]);

const SUBJECT_STOP_WORDS = new Set([
  'DAN', 'DI', 'KE', 'DARI', 'YANG', 'UNTUK', 'TENTANG', 'PENDIDIKAN', 'ILMU', 'MATA', 'PELAJARAN',
]);

// ============================================================
// CENTRALIZED DEFAULT CONFIGURATION
// ============================================================

export const DEFAULT_REFERENCE_CODE_RULES: Record<ReferenceEntityType, ReferenceEntityRuleConfig> = {
  teacher: {
    entityType: 'teacher',
    label: 'Guru & GTK',
    prefix: 'GUR',
    separator: '-',
    padLength: 3,
    mnemonicMode: 'person_name',
    mnemonicLength: 3,
    scope: 'global',
    enabled: true,
    example: 'GUR-AHM-001',
  },
  subject: {
    entityType: 'subject',
    label: 'Mata Pelajaran',
    prefix: 'MPL',
    separator: '-',
    padLength: 3,
    mnemonicMode: 'subject_dict',
    mnemonicLength: 3,
    scope: 'global',
    enabled: true,
    example: 'MPL-MAT-001',
  },
  grade_level: {
    entityType: 'grade_level',
    label: 'Tingkat Kelas',
    prefix: 'KLS',
    separator: '-',
    padLength: 0,
    mnemonicMode: 'deterministic',
    mnemonicLength: 2,
    scope: 'global',
    enabled: true,
    example: 'KLS-4',
  },
  rombel: {
    entityType: 'rombel',
    label: 'Rombongan Belajar',
    prefix: 'RBL',
    separator: '-',
    padLength: 0,
    mnemonicMode: 'rombel',
    mnemonicLength: 4,
    scope: 'academic_year',
    enabled: true,
    example: 'RBL-4A-2026',
  },
  student: {
    entityType: 'student',
    label: 'Peserta Didik',
    prefix: 'SIS',
    separator: '-',
    padLength: 4,
    mnemonicMode: 'year',
    mnemonicLength: 4,
    scope: 'academic_year',
    enabled: true,
    example: 'SIS-2026-0001',
  },
  academic_year: {
    entityType: 'academic_year',
    label: 'Tahun Ajaran',
    prefix: 'TA',
    separator: '-',
    padLength: 0,
    mnemonicMode: 'deterministic',
    mnemonicLength: 9,
    scope: 'global',
    enabled: true,
    example: 'TA-2026-2027',
  },
  semester: {
    entityType: 'semester',
    label: 'Semester',
    prefix: 'SEM',
    separator: '-',
    padLength: 0,
    mnemonicMode: 'deterministic',
    mnemonicLength: 6,
    scope: 'academic_year',
    enabled: true,
    example: 'SEM-2026-1',
  },
  teaching_assignment: {
    entityType: 'teaching_assignment',
    label: 'Penugasan Guru',
    prefix: 'TGS',
    separator: '-',
    padLength: 3,
    mnemonicMode: 'year',
    mnemonicLength: 4,
    scope: 'academic_year',
    enabled: true,
    example: 'TGS-2026-001',
  },
  schedule: {
    entityType: 'schedule',
    label: 'Jadwal Pelajaran',
    prefix: 'JDL',
    separator: '-',
    padLength: 3,
    mnemonicMode: 'year',
    mnemonicLength: 4,
    scope: 'academic_year',
    enabled: true,
    example: 'JDL-2026-001',
  },
  learning_target: {
    entityType: 'learning_target',
    label: 'Tujuan Pembelajaran (TP)',
    prefix: 'TP',
    separator: '-',
    padLength: 3,
    mnemonicMode: 'subject_code',
    mnemonicLength: 3,
    scope: 'global',
    enabled: true,
    example: 'TP-MAT-001',
  },
  kktp: {
    entityType: 'kktp',
    label: 'KKTP',
    prefix: 'KTP',
    separator: '-',
    padLength: 3,
    mnemonicMode: 'subject_code',
    mnemonicLength: 3,
    scope: 'global',
    enabled: true,
    example: 'KTP-MAT-001',
  },
  assessment: {
    entityType: 'assessment',
    label: 'Penilaian',
    prefix: 'NIL',
    separator: '-',
    padLength: 4,
    mnemonicMode: 'subject_code',
    mnemonicLength: 3,
    scope: 'academic_year',
    enabled: true,
    example: 'NIL-MAT-0001',
  },
  class_attendance: {
    entityType: 'class_attendance',
    label: 'Absensi Kelas',
    prefix: 'ABK',
    separator: '-',
    padLength: 3,
    mnemonicMode: 'rombel',
    mnemonicLength: 4,
    scope: 'academic_year',
    enabled: true,
    example: 'ABK-4A-001',
  },
  subject_attendance: {
    entityType: 'subject_attendance',
    label: 'Absensi Mapel',
    prefix: 'ABM',
    separator: '-',
    padLength: 3,
    mnemonicMode: 'subject_code',
    mnemonicLength: 3,
    scope: 'academic_year',
    enabled: true,
    example: 'ABM-MAT-001',
  },
  report_card: {
    entityType: 'report_card',
    label: 'Rapor',
    prefix: 'RPT',
    separator: '-',
    padLength: 3,
    mnemonicMode: 'year',
    mnemonicLength: 4,
    scope: 'academic_year',
    enabled: true,
    example: 'RPT-2026-001',
  },
  homeroom_assignment: {
    entityType: 'homeroom_assignment',
    label: 'Penugasan Wali Kelas',
    prefix: 'WLK',
    separator: '-',
    padLength: 0,
    mnemonicMode: 'rombel',
    mnemonicLength: 4,
    scope: 'academic_year',
    enabled: true,
    example: 'WLK-4A-2026',
  },
};

export const REFERENCE_ENTITY_TYPES: ReadonlyArray<ReferenceEntityType> = Object.keys(
  DEFAULT_REFERENCE_CODE_RULES,
) as ReferenceEntityType[];

export function createDefaultReferenceCodeConfig(): ReferenceCodeConfig {
  const rules = {} as Record<ReferenceEntityType, ReferenceEntityRuleConfig>;
  for (const key of REFERENCE_ENTITY_TYPES) {
    rules[key] = { ...DEFAULT_REFERENCE_CODE_RULES[key] };
  }
  return {
    version: 1,
    allowManualOverride: false,
    rules,
  };
}

export function createEmptyReferenceCodeRegistry(): ReferenceCodeRegistryState {
  return {
    counters: {},
    index: {},
    aliases: {},
  };
}

export function sanitizeReferencePrefix(raw: string, fallback: string): string {
  const cleaned = String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
  return cleaned.length >= 2 ? cleaned : fallback;
}

export function buildRuleExample(rule: ReferenceEntityRuleConfig): string {
  const sep = rule.separator || '-';
  const seq = rule.padLength > 0 ? '1'.padStart(rule.padLength, '0') : '';
  switch (rule.entityType) {
    case 'teacher':
      return `${rule.prefix}${sep}AHM${sep}${seq || '001'}`;
    case 'subject':
      return `${rule.prefix}${sep}MAT${sep}${seq || '001'}`;
    case 'grade_level':
      return `${rule.prefix}${sep}4`;
    case 'rombel':
      return `${rule.prefix}${sep}4A${sep}2026`;
    case 'academic_year':
      return `${rule.prefix}${sep}2026${sep}2027`;
    case 'semester':
      return `${rule.prefix}${sep}2026${sep}1`;
    case 'homeroom_assignment':
      return `${rule.prefix}${sep}4A${sep}2026`;
    case 'student':
    case 'teaching_assignment':
    case 'schedule':
    case 'report_card':
      return `${rule.prefix}${sep}2026${sep}${seq || '001'}`;
    case 'class_attendance':
      return `${rule.prefix}${sep}4A${sep}${seq || '001'}`;
    default:
      return `${rule.prefix}${sep}MAT${sep}${seq || '001'}`;
  }
}

export function normalizeReferenceCodeConfig(raw?: Partial<ReferenceCodeConfig> | null): ReferenceCodeConfig {
  const base = createDefaultReferenceCodeConfig();
  if (!raw || typeof raw !== 'object') return base;
  const rules = { ...base.rules };
  if (raw.rules && typeof raw.rules === 'object') {
    for (const key of REFERENCE_ENTITY_TYPES) {
      const candidate = raw.rules[key];
      if (!candidate || typeof candidate !== 'object') continue;
      const def = DEFAULT_REFERENCE_CODE_RULES[key];
      const separator: '-' | '_' | '/' =
        candidate.separator === '_' || candidate.separator === '/' ? candidate.separator : '-';
      const padLength =
        def.padLength === 0
          ? 0
          : Math.max(2, Math.min(6, Math.round(Number(candidate.padLength) || def.padLength)));
      const merged: ReferenceEntityRuleConfig = {
        ...def,
        prefix: sanitizeReferencePrefix(candidate.prefix, def.prefix),
        separator,
        padLength,
        mnemonicLength: Math.max(2, Math.min(6, Math.round(Number(candidate.mnemonicLength) || def.mnemonicLength))),
        scope: candidate.scope === 'global' || candidate.scope === 'academic_year' ? candidate.scope : def.scope,
        enabled: typeof candidate.enabled === 'boolean' ? candidate.enabled : def.enabled,
        example: def.example,
      };
      merged.example = buildRuleExample(merged);
      rules[key] = merged;
    }
  }
  return {
    version: typeof raw.version === 'number' && raw.version >= 1 ? raw.version : 1,
    allowManualOverride: Boolean(raw.allowManualOverride),
    rules,
    ...(typeof raw.updatedAt === 'string' ? { updatedAt: raw.updatedAt } : {}),
    ...(typeof raw.updatedBy === 'string' ? { updatedBy: raw.updatedBy } : {}),
  };
}

// ============================================================
// MNEMONIC & FORMAT HELPERS
// ============================================================

export function extractPrimaryYearFromAcademicYear(academicYear?: string): string {
  const match = String(academicYear || '').match(/\b(20\d{2})\b/);
  if (match) return match[1];
  return String(new Date().getFullYear());
}

export function formatAcademicYearParts(academicYear?: string): [string, string] {
  const matches = String(academicYear || '').match(/20\d{2}/g);
  if (matches && matches.length >= 2) {
    return [matches[0], matches[1]];
  }
  const y1 = matches?.[0] || String(new Date().getFullYear());
  return [y1, String(Number(y1) + 1)];
}

export function sanitizeRombelMnemonic(rombel?: string): string {
  const clean = String(rombel || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
  return clean || 'UMUM';
}

export function generatePersonMnemonic(rawName: string, length = 3): string {
  const withoutDegrees = String(rawName || '')
    .split(',')[0]
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z\s.]/g, ' ')
    .replace(/\./g, ' ')
    .trim();

  const tokens = withoutDegrees
    .split(/\s+/)
    .map((t) => t.toUpperCase().replace(/[^A-Z]/g, ''))
    .filter(Boolean);

  const meaningful = tokens.filter(
    (t) => !PERSON_PREFIX_TITLES.has(t) && !PERSON_STOP_WORDS.has(t),
  );
  const effective = meaningful.length > 0 ? meaningful : tokens;
  if (effective.length === 0) return 'GUR'.slice(0, length);

  const primary = effective[0];
  if (primary.length >= length) {
    return primary.slice(0, length);
  }
  // If first word is too short (e.g. "Al"), combine with following characters or return available
  const combined = effective.join('');
  return combined.slice(0, length) || primary;
}

export function generateSubjectMnemonic(rawName: string, fallbackCode?: string, length = 3): string {
  const text = String(rawName || '').trim();
  if (text) {
    for (const entry of SUBJECT_MNEMONIC_DICTIONARY) {
      if (entry.patterns.some((p) => p.test(text))) {
        return entry.mnemonic;
      }
    }
  }

  const normalized = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim();

  const words = normalized
    .split(/\s+/)
    .map((w) => w.toUpperCase().replace(/[^A-Z0-9]/g, ''))
    .filter(Boolean);

  const filtered = words.filter((w) => !SUBJECT_STOP_WORDS.has(w));
  const pool = filtered.length > 0 ? filtered : words;

  if (pool.length === 1) {
    return pool[0].slice(0, Math.max(length, 3));
  }
  if (pool.length >= 2) {
    // e.g. "Seni Kriya" -> "SKR", "Bahasa Jepang" -> "BJP", "Ilmu Falak" -> "FLK"
    if (pool.length >= 3) {
      const initials = pool.map((w) => w[0]).join('').slice(0, Math.max(length, 3));
      if (initials.length >= 3) return initials;
    }
    const combo = (pool[0][0] + pool[1].slice(0, Math.max(2, length - 1))).slice(0, Math.max(length, 3));
    if (combo.length >= 2) return combo;
  }

  const codeFallback = String(fallbackCode || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4);
  return codeFallback || 'MPL';
}

export function normalizeReferenceCode(code: string): string {
  return String(code || '').trim().toUpperCase();
}

export function isProvisionalOfflineCode(code?: string | null): boolean {
  return Boolean(code && /^TMP[-_/]/i.test(code.trim()));
}

export function matchesReferenceCodeSearch(
  query: string,
  referenceCode?: string | null,
  ...otherValues: Array<string | number | null | undefined>
): boolean {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return true;
  if (referenceCode && referenceCode.toLowerCase().includes(q)) return true;
  return otherValues.some((v) => v !== null && v !== undefined && String(v).toLowerCase().includes(q));
}

const DEVICE_NS_KEY = 'erapor_ref_device_ns_v1';

export function getOrCreateDeviceNamespace(): string {
  try {
    if (typeof localStorage !== 'undefined') {
      const existing = localStorage.getItem(DEVICE_NS_KEY);
      if (existing && /^[A-Z0-9]{4}$/.test(existing)) return existing;
      const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      let out = '';
      for (let i = 0; i < 4; i++) {
        out += chars[Math.floor(Math.random() * chars.length)];
      }
      localStorage.setItem(DEVICE_NS_KEY, out);
      return out;
    }
  } catch {
    // ignore SSR/Node test environment
  }
  return 'DEV1';
}

// ============================================================
// STORE ADAPTER INTERFACE (Supports In-Memory & Firestore Tx)
// ============================================================

export interface ReferenceCodeStoreTransaction {
  getCounter(counterKey: string): Promise<number>;
  setCounter(counter: ReferenceCodeCounterDoc): Promise<void>;
  getIndexEntry(code: string): Promise<ReferenceCodeIndexEntry | null>;
  setIndexEntry(entry: ReferenceCodeIndexEntry): Promise<void>;
  setAlias(oldCode: string, newCode: string): Promise<void>;
  appendAuditLog(log: ReferenceCodeAuditLog): Promise<void>;
}

export interface ReferenceCodeStoreAdapter {
  schoolId: string;
  getConfig(): Promise<ReferenceCodeConfig>;
  saveConfig(config: ReferenceCodeConfig): Promise<void>;
  runAtomic<T>(fn: (tx: ReferenceCodeStoreTransaction) => Promise<T>): Promise<T>;
  listIndexEntries(): Promise<ReferenceCodeIndexEntry[]>;
  listAuditLogs(): Promise<ReferenceCodeAuditLog[]>;
}

/**
 * Concurrency-safe in-memory store with serialized async lock queue.
 * Ideal for local state, offline mode, and deterministic concurrency testing.
 */
export class InMemoryReferenceCodeStore implements ReferenceCodeStoreAdapter {
  public readonly schoolId: string;
  private config: ReferenceCodeConfig;
  private registry: ReferenceCodeRegistryState;
  private auditLogs: ReferenceCodeAuditLog[];
  private lockChain: Promise<unknown> = Promise.resolve();

  constructor(options?: {
    schoolId?: string;
    config?: Partial<ReferenceCodeConfig>;
    registry?: Partial<ReferenceCodeRegistryState>;
    auditLogs?: ReferenceCodeAuditLog[];
  }) {
    this.schoolId = options?.schoolId || 'main_school';
    this.config = normalizeReferenceCodeConfig(options?.config);
    this.registry = {
      counters: { ...(options?.registry?.counters || {}) },
      index: { ...(options?.registry?.index || {}) },
      aliases: { ...(options?.registry?.aliases || {}) },
    };
    this.auditLogs = [...(options?.auditLogs || [])];
  }

  async getConfig(): Promise<ReferenceCodeConfig> {
    return normalizeReferenceCodeConfig(this.config);
  }

  async saveConfig(config: ReferenceCodeConfig): Promise<void> {
    this.config = normalizeReferenceCodeConfig(config);
  }

  async runAtomic<T>(fn: (tx: ReferenceCodeStoreTransaction) => Promise<T>): Promise<T> {
    let release!: () => void;
    const prev = this.lockChain;
    this.lockChain = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;

    // Stage changes on shallow copies for true all-or-nothing rollback on throw
    const countersCopy = { ...this.registry.counters };
    const indexCopy = { ...this.registry.index };
    const aliasesCopy = { ...this.registry.aliases };
    const stagedLogs: ReferenceCodeAuditLog[] = [];

    const tx: ReferenceCodeStoreTransaction = {
      getCounter: async (counterKey) => countersCopy[counterKey]?.lastSequence ?? 0,
      setCounter: async (counter) => {
        countersCopy[counter.key] = { ...counter };
      },
      getIndexEntry: async (code) => indexCopy[normalizeReferenceCode(code)] ?? null,
      setIndexEntry: async (entry) => {
        indexCopy[normalizeReferenceCode(entry.code)] = { ...entry };
      },
      setAlias: async (oldCode, newCode) => {
        aliasesCopy[normalizeReferenceCode(oldCode)] = normalizeReferenceCode(newCode);
      },
      appendAuditLog: async (log) => {
        stagedLogs.push(log);
      },
    };

    try {
      const result = await fn(tx);
      this.registry.counters = countersCopy;
      this.registry.index = indexCopy;
      this.registry.aliases = aliasesCopy;
      if (stagedLogs.length > 0) {
        this.auditLogs = [...stagedLogs.reverse(), ...this.auditLogs].slice(0, 500);
      }
      return result;
    } finally {
      release();
    }
  }

  async listIndexEntries(): Promise<ReferenceCodeIndexEntry[]> {
    return Object.values(this.registry.index);
  }

  async listAuditLogs(): Promise<ReferenceCodeAuditLog[]> {
    return [...this.auditLogs];
  }

  exportSnapshot(): {
    config: ReferenceCodeConfig;
    registry: ReferenceCodeRegistryState;
    auditLogs: ReferenceCodeAuditLog[];
  } {
    return {
      config: normalizeReferenceCodeConfig(this.config),
      registry: {
        counters: { ...this.registry.counters },
        index: { ...this.registry.index },
        aliases: { ...this.registry.aliases },
      },
      auditLogs: [...this.auditLogs],
    };
  }
}

// ============================================================
// CENTRALIZED REFERENCE CODE SERVICE
// ============================================================

const DEFAULT_SYSTEM_ACTOR: ReferenceCodeActor = {
  uid: 'system',
  name: 'Sistem',
  role: 'system',
};

function createAuditId(prefix = 'rcaud'): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export class ReferenceCodeService {
  private readonly store: ReferenceCodeStoreAdapter;
  private cachedConfig: ReferenceCodeConfig;
  private offlineLocalCounter = 0;

  constructor(store: ReferenceCodeStoreAdapter, initialConfig?: Partial<ReferenceCodeConfig>) {
    this.store = store;
    this.cachedConfig = normalizeReferenceCodeConfig(initialConfig);
  }

  public getSchoolId(): string {
    return this.store.schoolId;
  }

  public getConfigSnapshot(): ReferenceCodeConfig {
    return normalizeReferenceCodeConfig(this.cachedConfig);
  }

  public async refreshConfig(): Promise<ReferenceCodeConfig> {
    this.cachedConfig = await this.store.getConfig();
    return this.getConfigSnapshot();
  }

  public getRule(entityType: ReferenceEntityType): ReferenceEntityRuleConfig {
    return this.cachedConfig.rules[entityType] || DEFAULT_REFERENCE_CODE_RULES[entityType];
  }

  public getCodePrefix(entityType: ReferenceEntityType): string {
    return this.getRule(entityType).prefix;
  }

  public generateMnemonic(
    entityName: string,
    entityType: ReferenceEntityType = 'subject',
    extra?: ReferenceCodeEntityInput,
  ): string {
    const rule = this.getRule(entityType);
    switch (rule.mnemonicMode) {
      case 'person_name':
        return generatePersonMnemonic(entityName, rule.mnemonicLength);
      case 'subject_dict':
        return generateSubjectMnemonic(entityName, extra?.subjectCode, rule.mnemonicLength);
      case 'subject_code':
        return generateSubjectMnemonic(
          extra?.subjectName || entityName,
          extra?.subjectCode,
          rule.mnemonicLength,
        );
      case 'year':
        return extractPrimaryYearFromAcademicYear(extra?.academicYear);
      case 'rombel':
        return sanitizeRombelMnemonic(extra?.rombel || entityName);
      case 'deterministic': {
        if (entityType === 'grade_level') {
          const lvl = extra?.gradeLevel ?? Number(String(extra?.rombel || entityName).match(/[1-6]/)?.[0] || 1);
          return String(Math.max(1, Math.min(6, lvl)));
        }
        if (entityType === 'academic_year') {
          const [y1, y2] = formatAcademicYearParts(extra?.academicYear || entityName);
          return `${y1}${rule.separator}${y2}`;
        }
        if (entityType === 'semester') {
          const y1 = extractPrimaryYearFromAcademicYear(extra?.academicYear);
          const sem = extra?.semester === '2' ? '2' : '1';
          return `${y1}${rule.separator}${sem}`;
        }
        return sanitizeRombelMnemonic(entityName);
      }
      default:
        return '';
    }
  }

  public resolveScopeKey(entityType: ReferenceEntityType, input?: ReferenceCodeEntityInput): string {
    const rule = this.getRule(entityType);
    if (rule.scope === 'academic_year') {
      return extractPrimaryYearFromAcademicYear(input?.academicYear);
    }
    return 'global';
  }

  public buildCounterKey(entityType: ReferenceEntityType, scopeKey: string): string {
    return `${entityType}:${scopeKey}`;
  }

  /**
   * Atomically increments and returns the next sequence number.
   * Never computes COUNT(*) + 1, so deletions never reuse numbers.
   */
  public async getNextSequence(
    entityType: ReferenceEntityType,
    scopeKey = 'global',
  ): Promise<number> {
    const counterKey = this.buildCounterKey(entityType, scopeKey);
    return this.store.runAtomic(async (tx) => {
      const prev = await tx.getCounter(counterKey);
      const next = prev + 1;
      await tx.setCounter({
        key: counterKey,
        entityType,
        scopeKey,
        lastSequence: next,
        updatedAt: new Date().toISOString(),
      });
      return next;
    });
  }

  public composeCode(
    entityType: ReferenceEntityType,
    input: ReferenceCodeEntityInput,
    sequence?: number,
  ): string {
    const rule = this.getRule(entityType);
    const sep = rule.separator || '-';
    const prefix = rule.prefix;

    if (entityType === 'grade_level') {
      const lvl = this.generateMnemonic(input.name || '', 'grade_level', input);
      return `${prefix}${sep}${lvl}`;
    }
    if (entityType === 'academic_year') {
      const [y1, y2] = formatAcademicYearParts(input.academicYear || input.name);
      return `${prefix}${sep}${y1}${sep}${y2}`;
    }
    if (entityType === 'semester') {
      const y1 = extractPrimaryYearFromAcademicYear(input.academicYear);
      const sem = input.semester === '2' ? '2' : '1';
      return `${prefix}${sep}${y1}${sep}${sem}`;
    }
    if (entityType === 'rombel' || entityType === 'homeroom_assignment') {
      const rbl = sanitizeRombelMnemonic(input.rombel || input.name);
      const y1 = extractPrimaryYearFromAcademicYear(input.academicYear);
      if (sequence && sequence > 1) {
        return `${prefix}${sep}${rbl}${sep}${y1}${sep}${String(sequence).padStart(2, '0')}`;
      }
      return `${prefix}${sep}${rbl}${sep}${y1}`;
    }

    const mnemonic = this.generateMnemonic(
      input.subjectName || input.name || input.rombel || '',
      entityType,
      input,
    );
    const seqStr = String(sequence ?? 1).padStart(Math.max(1, rule.padLength || 3), '0');
    return mnemonic ? `${prefix}${sep}${mnemonic}${sep}${seqStr}` : `${prefix}${sep}${seqStr}`;
  }

  public validateCode(
    rawCode: string,
    entityType?: ReferenceEntityType,
  ): ReferenceCodeValidationResult {
    const normalized = normalizeReferenceCode(rawCode);
    if (!normalized) {
      return { valid: false, normalizedCode: '', reason: 'Kode referensi tidak boleh kosong.' };
    }
    if (normalized.length < 4 || normalized.length > 32) {
      return {
        valid: false,
        normalizedCode: normalized,
        reason: 'Panjang kode referensi harus antara 4 hingga 32 karakter.',
      };
    }
    if (!/^[A-Z0-9]+(?:[-_/][A-Z0-9]+)+$/.test(normalized)) {
      return {
        valid: false,
        normalizedCode: normalized,
        reason: 'Format kode hanya boleh berisi huruf kapital, angka, dan pemisah (-, _, /).',
      };
    }
    if (entityType) {
      const rule = this.getRule(entityType);
      const expectedStart = `${rule.prefix}${rule.separator}`;
      const anyPrefixMatch =
        normalized.startsWith(expectedStart) ||
        normalized.startsWith(`${rule.prefix}-`) ||
        normalized.startsWith(`${rule.prefix}_`) ||
        normalized.startsWith(`${rule.prefix}/`);
      if (!anyPrefixMatch && !isProvisionalOfflineCode(normalized)) {
        return {
          valid: false,
          normalizedCode: normalized,
          reason: `Kode harus diawali prefix "${rule.prefix}" untuk entitas ${rule.label}.`,
        };
      }
    }
    return { valid: true, normalizedCode: normalized };
  }

  /**
   * Generates a unique, atomic, concurrency-safe reference code and claims it in the index.
   * If `input.existingCode` is already valid & non-provisional, it is preserved (stability rule!).
   */
  public async generateCode(
    entityType: ReferenceEntityType,
    input: ReferenceCodeEntityInput,
    actor: ReferenceCodeActor = DEFAULT_SYSTEM_ACTOR,
    options?: {
      origin?: 'online' | 'offline' | 'migration';
      reservedCode?: string;
    },
  ): Promise<string> {
    await this.refreshConfig();

    // Stability guarantee: never overwrite an already valid final code
    if (input.existingCode && !isProvisionalOfflineCode(input.existingCode)) {
      const check = this.validateCode(input.existingCode);
      if (check.valid) {
        return check.normalizedCode;
      }
    }

    const rule = this.getRule(entityType);
    const scopeKey = this.resolveScopeKey(entityType, input);
    const counterKey = this.buildCounterKey(entityType, scopeKey);
    const entityId = input.entityId || `ent_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const now = new Date().toISOString();
    const origin = options?.origin || 'online';

    return this.store.runAtomic(async (tx) => {
      // 1. If a pre-reserved code was provided and is valid & still reserved for this entityType, consume it!
      if (options?.reservedCode) {
        const resNorm = normalizeReferenceCode(options.reservedCode);
        const existingRes = await tx.getIndexEntry(resNorm);
        if (
          existingRes &&
          existingRes.status === 'reserved' &&
          existingRes.entityType === entityType &&
          existingRes.schoolId === this.store.schoolId
        ) {
          await tx.setIndexEntry({
            ...existingRes,
            entityId,
            status: 'active',
            updatedAt: now,
            expiresAt: undefined,
          });
          await tx.appendAuditLog({
            id: createAuditId(),
            timestamp: now,
            schoolId: this.store.schoolId,
            entityType,
            entityId,
            action: 'generate',
            code: resNorm,
            actorUid: actor.uid,
            actorName: actor.name,
            actorRole: actor.role,
            origin,
            summary: `Kode reservasi ${resNorm} diaktifkan untuk ${rule.label} (${entityId}).`,
          });
          return resNorm;
        }
      }

      // 2. Deterministic entities (e.g., KLS-4, TA-2026-2027, RBL-4A-2026)
      if (rule.padLength === 0) {
        let attempt = 1;
        while (attempt <= 50) {
          const candidate = this.composeCode(entityType, input, attempt);
          const taken = await tx.getIndexEntry(candidate);
          if (!taken) {
            await tx.setIndexEntry({
              code: candidate,
              entityType,
              entityId,
              schoolId: this.store.schoolId,
              status: 'active',
              createdAt: now,
            });
            await tx.appendAuditLog({
              id: createAuditId(),
              timestamp: now,
              schoolId: this.store.schoolId,
              entityType,
              entityId,
              action: origin === 'migration' ? 'migration' : 'generate',
              code: candidate,
              actorUid: actor.uid,
              actorName: actor.name,
              actorRole: actor.role,
              origin,
              summary: `Kode ${candidate} dibuat otomatis untuk ${rule.label}.`,
            });
            return candidate;
          }
          // Same entity re-claiming its own deterministic code (idempotent)
          if (taken.entityId === entityId && taken.entityType === entityType) {
            return taken.code;
          }
          attempt++;
        }
        throw new Error(`Gagal menghasilkan kode unik deterministik untuk ${rule.label}.`);
      }

      // 3. Sequence-backed entities — atomic monotonic counter + collision retry
      let seq = await tx.getCounter(counterKey);
      let candidate = '';
      let attempts = 0;

      while (attempts < 500) {
        seq += 1;
        attempts += 1;
        candidate = this.composeCode(entityType, input, seq);
        const taken = await tx.getIndexEntry(candidate);
        if (!taken) {
          break;
        }
      }

      if (!candidate || attempts >= 500) {
        await tx.appendAuditLog({
          id: createAuditId(),
          timestamp: now,
          schoolId: this.store.schoolId,
          entityType,
          entityId,
          action: 'error',
          actorUid: actor.uid,
          actorName: actor.name,
          actorRole: actor.role,
          origin,
          summary: `Gagal membuat kode unik untuk ${rule.label} setelah ${attempts} percobaan.`,
        });
        throw new Error(`Gagal menghasilkan kode unik untuk ${rule.label}.`);
      }

      await tx.setCounter({
        key: counterKey,
        entityType,
        scopeKey,
        lastSequence: seq,
        updatedAt: now,
      });

      await tx.setIndexEntry({
        code: candidate,
        entityType,
        entityId,
        schoolId: this.store.schoolId,
        status: 'active',
        createdAt: now,
      });

      await tx.appendAuditLog({
        id: createAuditId(),
        timestamp: now,
        schoolId: this.store.schoolId,
        entityType,
        entityId,
        action: origin === 'migration' ? 'migration' : 'generate',
        code: candidate,
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        origin,
        summary: `Kode ${candidate} dibuat otomatis untuk ${rule.label} (${input.name || entityId}).`,
      });

      return candidate;
    });
  }

  /**
   * Reserves an authentic sequence-backed code before form submission so the previewed code
   * matches the saved code 100% without prediction drift.
   */
  public async reserveCode(
    entityType: ReferenceEntityType,
    input: ReferenceCodeEntityInput,
    actor: ReferenceCodeActor = DEFAULT_SYSTEM_ACTOR,
    ttlMinutes = 30,
  ): Promise<{ code: string; expiresAt: string }> {
    await this.refreshConfig();
    const rule = this.getRule(entityType);
    const scopeKey = this.resolveScopeKey(entityType, input);
    const counterKey = this.buildCounterKey(entityType, scopeKey);
    const now = new Date();
    const nowIso = now.toISOString();
    const expiresAt = new Date(now.getTime() + ttlMinutes * 60_000).toISOString();

    return this.store.runAtomic(async (tx) => {
      if (rule.padLength === 0) {
        const candidate = this.composeCode(entityType, input, 1);
        const existing = await tx.getIndexEntry(candidate);
        if (!existing) {
          await tx.setIndexEntry({
            code: candidate,
            entityType,
            entityId: input.entityId || `res_${Date.now()}`,
            schoolId: this.store.schoolId,
            status: 'reserved',
            createdAt: nowIso,
            expiresAt,
          });
        }
        return { code: candidate, expiresAt };
      }

      let seq = await tx.getCounter(counterKey);
      let candidate = '';
      for (let i = 0; i < 200; i++) {
        seq += 1;
        candidate = this.composeCode(entityType, input, seq);
        const taken = await tx.getIndexEntry(candidate);
        if (!taken) break;
      }

      await tx.setCounter({
        key: counterKey,
        entityType,
        scopeKey,
        lastSequence: seq,
        updatedAt: nowIso,
      });

      await tx.setIndexEntry({
        code: candidate,
        entityType,
        entityId: input.entityId || `res_${Date.now()}`,
        schoolId: this.store.schoolId,
        status: 'reserved',
        createdAt: nowIso,
        expiresAt,
      });

      await tx.appendAuditLog({
        id: createAuditId(),
        timestamp: nowIso,
        schoolId: this.store.schoolId,
        entityType,
        action: 'reserve',
        code: candidate,
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        origin: 'online',
        summary: `Kode ${candidate} direservasi untuk formulir ${rule.label}.`,
      });

      return { code: candidate, expiresAt };
    });
  }

  /**
   * Controlled Admin-only regeneration or manual correction.
   * Requires Admin role, validates uniqueness, preserves old code as alias, and records audit log.
   */
  public async regenerateCode(
    entityType: ReferenceEntityType,
    entityId: string,
    previousCode: string | undefined,
    entityData: ReferenceCodeEntityInput,
    actor: ReferenceCodeActor,
    options?: { customCode?: string; reason?: string },
  ): Promise<{ code: string; previousCode?: string }> {
    if (actor.role !== 'admin') {
      throw new Error('Akses ditolak: hanya Admin yang dapat mengubah atau meregenerasi kode referensi.');
    }
    await this.refreshConfig();
    const rule = this.getRule(entityType);
    const scopeKey = this.resolveScopeKey(entityType, entityData);
    const counterKey = this.buildCounterKey(entityType, scopeKey);
    const now = new Date().toISOString();
    const prevNorm = previousCode ? normalizeReferenceCode(previousCode) : undefined;

    return this.store.runAtomic(async (tx) => {
      let nextCode = '';

      if (options?.customCode) {
        const check = this.validateCode(options.customCode, entityType);
        if (!check.valid) {
          throw new Error(check.reason || 'Format kode kustom tidak valid.');
        }
        const conflict = await tx.getIndexEntry(check.normalizedCode);
        if (conflict && !(conflict.entityId === entityId && conflict.status === 'active')) {
          throw new Error(`Kode ${check.normalizedCode} sudah digunakan dan tidak dapat diduplikasi.`);
        }
        nextCode = check.normalizedCode;
      } else {
        let seq = await tx.getCounter(counterKey);
        for (let i = 0; i < 300; i++) {
          seq += 1;
          const candidate = this.composeCode(entityType, entityData, seq);
          const taken = await tx.getIndexEntry(candidate);
          if (!taken) {
            nextCode = candidate;
            await tx.setCounter({
              key: counterKey,
              entityType,
              scopeKey,
              lastSequence: seq,
              updatedAt: now,
            });
            break;
          }
        }
      }

      if (!nextCode) {
        throw new Error(`Gagal meregenerasi kode untuk ${rule.label}.`);
      }

      if (prevNorm && prevNorm !== nextCode) {
        const prevEntry = await tx.getIndexEntry(prevNorm);
        await tx.setIndexEntry({
          code: prevNorm,
          entityType,
          entityId,
          schoolId: this.store.schoolId,
          status: 'archived',
          createdAt: prevEntry?.createdAt || now,
          updatedAt: now,
          replacedByCode: nextCode,
        });
        await tx.setAlias(prevNorm, nextCode);
      }

      await tx.setIndexEntry({
        code: nextCode,
        entityType,
        entityId,
        schoolId: this.store.schoolId,
        status: 'active',
        createdAt: now,
        updatedAt: now,
      });

      await tx.appendAuditLog({
        id: createAuditId(),
        timestamp: now,
        schoolId: this.store.schoolId,
        entityType,
        entityId,
        action: 'regenerate',
        code: nextCode,
        previousCode: prevNorm,
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        origin: 'online',
        summary: `Kode ${rule.label} diperbarui dari ${prevNorm || '-'} menjadi ${nextCode}${options?.reason ? ` (${options.reason})` : ''}.`,
      });

      return { code: nextCode, previousCode: prevNorm };
    });
  }

  /**
   * Marks an entity's code as deleted so its sequence & string are NEVER reused.
   */
  public async markEntityDeleted(
    entityType: ReferenceEntityType,
    entityId: string,
    code: string | undefined,
    actor: ReferenceCodeActor,
  ): Promise<void> {
    if (!code) return;
    const norm = normalizeReferenceCode(code);
    const now = new Date().toISOString();
    await this.store.runAtomic(async (tx) => {
      const existing = await tx.getIndexEntry(norm);
      await tx.setIndexEntry({
        code: norm,
        entityType,
        entityId,
        schoolId: this.store.schoolId,
        status: 'deleted',
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      });
      await tx.appendAuditLog({
        id: createAuditId(),
        timestamp: now,
        schoolId: this.store.schoolId,
        entityType,
        entityId,
        action: 'delete_entity',
        code: norm,
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        origin: 'online',
        summary: `Entitas ${entityId} (${norm}) dihapus; kode dipertahankan di indeks agar tidak digunakan ulang.`,
      });
    });
  }

  /**
   * Admin-only centralized configuration update.
   * Validates unique prefixes across rules and never mutates existing saved codes.
   */
  public async updateConfig(
    nextRaw: ReferenceCodeConfig,
    actor: ReferenceCodeActor,
  ): Promise<ReferenceCodeConfig> {
    if (actor.role !== 'admin') {
      throw new Error('Akses ditolak: hanya Admin yang dapat mengubah konfigurasi kode referensi.');
    }
    const normalized = normalizeReferenceCodeConfig({
      ...nextRaw,
      version: (this.cachedConfig.version || 1) + 1,
      updatedAt: new Date().toISOString(),
      updatedBy: actor.name || actor.uid,
    });

    // Check duplicate prefixes across distinct enabled entity types
    const seenPrefixes = new Map<string, ReferenceEntityType>();
    for (const key of REFERENCE_ENTITY_TYPES) {
      const rule = normalized.rules[key];
      if (!rule.enabled) continue;
      const prevOwner = seenPrefixes.get(rule.prefix);
      if (prevOwner) {
        throw new Error(
          `Prefix "${rule.prefix}" bentrok antara ${normalized.rules[prevOwner].label} dan ${rule.label}. Gunakan prefix berbeda.`,
        );
      }
      seenPrefixes.set(rule.prefix, key);
    }

    await this.store.saveConfig(normalized);
    this.cachedConfig = normalized;

    await this.store.runAtomic(async (tx) => {
      await tx.appendAuditLog({
        id: createAuditId(),
        timestamp: new Date().toISOString(),
        schoolId: this.store.schoolId,
        entityType: 'system',
        action: 'config_update',
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        origin: 'online',
        summary: `Konfigurasi generator kode referensi diperbarui ke versi ${normalized.version}. Kode lama tetap dipertahankan.`,
      });
    });

    return this.getConfigSnapshot();
  }

  /**
   * Resets counter for future codes without altering or deleting any existing codes in index.
   * Because generateCode checks index uniqueness, it will automatically skip any already-taken numbers.
   */
  public async resetSequence(
    entityType: ReferenceEntityType,
    scopeKey: string,
    newLastSequence: number,
    actor: ReferenceCodeActor,
  ): Promise<void> {
    if (actor.role !== 'admin') {
      throw new Error('Akses ditolak: hanya Admin yang dapat mereset sequence kode referensi.');
    }
    const safeVal = Math.max(0, Math.floor(Number(newLastSequence) || 0));
    const counterKey = this.buildCounterKey(entityType, scopeKey);
    const now = new Date().toISOString();
    const rule = this.getRule(entityType);

    await this.store.runAtomic(async (tx) => {
      await tx.setCounter({
        key: counterKey,
        entityType,
        scopeKey,
        lastSequence: safeVal,
        updatedAt: now,
      });
      await tx.appendAuditLog({
        id: createAuditId(),
        timestamp: now,
        schoolId: this.store.schoolId,
        entityType,
        action: 'sequence_reset',
        actorUid: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        origin: 'online',
        summary: `Counter ${rule.label} (${scopeKey}) disetel ke ${safeVal}. Seluruh kode lama tetap utuh & dilindungi dari duplikasi.`,
      });
    });
  }

  /**
   * Offline-safe provisional code using device namespace so two offline devices never collide.
   */
  public generateOfflineSafeCode(
    entityType: ReferenceEntityType,
    deviceNamespace?: string,
  ): string {
    const ns = (deviceNamespace || getOrCreateDeviceNamespace())
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 4) || 'DEV1';
    const prefix = this.getCodePrefix(entityType);
    this.offlineLocalCounter += 1;
    const seq = `${Date.now().toString(36).slice(-3).toUpperCase()}${String(this.offlineLocalCounter).padStart(2, '0')}`;
    return `TMP-${prefix}-${ns}-${seq}`;
  }

  /**
   * Reconciles a provisional offline code into a final server-backed code during sync.
   * IMPORTANT: If the entity already has a valid final code, it is NEVER overwritten!
   */
  public async reconcileCodeOnSync(
    currentCode: string | undefined,
    entityType: ReferenceEntityType,
    input: ReferenceCodeEntityInput,
    actor: ReferenceCodeActor = DEFAULT_SYSTEM_ACTOR,
  ): Promise<string> {
    if (currentCode && !isProvisionalOfflineCode(currentCode)) {
      const check = this.validateCode(currentCode);
      if (check.valid) {
        // Ensure registered in index without altering the code
        await this.registerExistingCodeIfAbsent(entityType, input.entityId || currentCode, check.normalizedCode);
        return check.normalizedCode;
      }
    }
    return this.generateCode(
      entityType,
      { ...input, existingCode: undefined },
      actor,
      { origin: 'online' },
    );
  }

  public async registerExistingCodeIfAbsent(
    entityType: ReferenceEntityType,
    entityId: string,
    code: string,
  ): Promise<void> {
    const norm = normalizeReferenceCode(code);
    if (!norm) return;
    await this.store.runAtomic(async (tx) => {
      const existing = await tx.getIndexEntry(norm);
      if (!existing) {
        await tx.setIndexEntry({
          code: norm,
          entityType,
          entityId,
          schoolId: this.store.schoolId,
          status: 'active',
          createdAt: new Date().toISOString(),
        });
      }
    });
  }

  public async listAuditLogs(): Promise<ReferenceCodeAuditLog[]> {
    return this.store.listAuditLogs();
  }

  public async listIndexEntries(): Promise<ReferenceCodeIndexEntry[]> {
    return this.store.listIndexEntries();
  }

  /**
   * Idempotent, resumable legacy migration for all core school entities.
   * - Never alters primary keys (id / uid).
   * - Never overwrites valid existing referenceCodes.
   * - Registers existing codes into the uniqueness index first so new codes never collide.
   */
  public async migrateLegacyWorkspace(params: {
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
    actor?: ReferenceCodeActor;
  }): Promise<{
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
    stats: ReferenceCodeMigrationStats;
  }> {
    const actor = params.actor || DEFAULT_SYSTEM_ACTOR;
    const stats: ReferenceCodeMigrationStats = {
      totalChecked: 0,
      migratedCount: 0,
      skippedAlreadyCoded: 0,
      byEntity: {},
    };
    const bump = (type: ReferenceEntityType, migrated: boolean) => {
      stats.totalChecked += 1;
      if (migrated) {
        stats.migratedCount += 1;
        stats.byEntity[type] = (stats.byEntity[type] || 0) + 1;
      } else {
        stats.skippedAlreadyCoded += 1;
      }
    };

    const academicYear = params.school.academicYear || '2026/2027';
    const semester = params.school.semester || '1';

    // Pre-register all existing valid codes so newly generated codes never collide
    for (const m of params.schoolMembers) {
      if (m.referenceCode) await this.registerExistingCodeIfAbsent('teacher', m.uid, m.referenceCode);
    }
    for (const sub of params.subjects) {
      if (sub.referenceCode) await this.registerExistingCodeIfAbsent('subject', sub.id, sub.referenceCode);
    }
    for (const st of params.students) {
      if (st.referenceCode) await this.registerExistingCodeIfAbsent('student', st.id, st.referenceCode);
    }
    for (const asg of Object.values(params.teachingAssignments)) {
      if (asg.referenceCode) await this.registerExistingCodeIfAbsent('teaching_assignment', asg.id, asg.referenceCode);
    }
    for (const sch of Object.values(params.schedules)) {
      if (sch.referenceCode) await this.registerExistingCodeIfAbsent('schedule', sch.id, sch.referenceCode);
    }

    // 1. School Academic Year, Semester & ClassProfiles (Rombels)
    const nextSchool: SchoolProfile = { ...params.school };
    if (!nextSchool.academicYearCode) {
      nextSchool.academicYearCode = await this.generateCode(
        'academic_year',
        { entityId: `ta_${academicYear}`, academicYear },
        actor,
        { origin: 'migration' },
      );
      bump('academic_year', true);
    } else {
      bump('academic_year', false);
    }

    if (!nextSchool.semesterCode) {
      nextSchool.semesterCode = await this.generateCode(
        'semester',
        { entityId: `sem_${academicYear}_${semester}`, academicYear, semester },
        actor,
        { origin: 'migration' },
      );
      bump('semester', true);
    } else {
      bump('semester', false);
    }

    const rombelSet = new Set<RombelId>([
      ...Object.keys(nextSchool.classProfiles || {}),
      ...Object.keys(nextSchool.homeroomTeachers || {}),
      ...params.students.map((s) => s.rombel),
    ]);
    const nextClassProfiles: Record<RombelId, ClassProfile> = { ...(nextSchool.classProfiles || {}) };
    for (const rombel of Array.from(rombelSet).sort()) {
      const existingProfile = nextClassProfiles[rombel] || {
        rombel,
        homeroomTeacher: nextSchool.homeroomTeachers?.[rombel] || '',
      };
      const updatedProfile: ClassProfile = { ...existingProfile };
      if (!updatedProfile.referenceCode) {
        updatedProfile.referenceCode = await this.generateCode(
          'rombel',
          { entityId: `rbl_${rombel}_${academicYear}`, rombel, academicYear },
          actor,
          { origin: 'migration' },
        );
        bump('rombel', true);
      } else {
        bump('rombel', false);
      }
      if (!updatedProfile.gradeLevelCode) {
        const gradeNum = Number(rombel.match(/[1-6]/)?.[0] || 1);
        updatedProfile.gradeLevelCode = this.composeCode('grade_level', { gradeLevel: gradeNum });
      }
      if ((updatedProfile.homeroomTeacher || updatedProfile.homeroomTeacherUid) && !updatedProfile.homeroomAssignmentCode) {
        updatedProfile.homeroomAssignmentCode = await this.generateCode(
          'homeroom_assignment',
          { entityId: `wlk_${rombel}_${academicYear}`, rombel, academicYear },
          actor,
          { origin: 'migration' },
        );
        bump('homeroom_assignment', true);
      }
      nextClassProfiles[rombel] = updatedProfile;
    }
    nextSchool.classProfiles = nextClassProfiles;

    // 2. Teachers / School Members
    const nextMembers: SchoolMemberRecord[] = [];
    for (const member of params.schoolMembers) {
      if (member.referenceCode && !isProvisionalOfflineCode(member.referenceCode)) {
        bump('teacher', false);
        nextMembers.push(member);
      } else {
        const code = await this.generateCode(
          'teacher',
          { entityId: member.uid, name: member.displayName || member.email || member.uid },
          actor,
          { origin: 'migration' },
        );
        bump('teacher', true);
        nextMembers.push({ ...member, referenceCode: code });
      }
    }

    // 3. Master Subjects
    const nextSubjects: SubjectInfo[] = [];
    const subjectNameMap = new Map<string, SubjectInfo>();
    for (const sub of params.subjects) {
      if (sub.referenceCode && !isProvisionalOfflineCode(sub.referenceCode)) {
        bump('subject', false);
        nextSubjects.push(sub);
        subjectNameMap.set(sub.id, sub);
      } else {
        const code = await this.generateCode(
          'subject',
          { entityId: sub.id, name: sub.name, subjectName: sub.name, subjectCode: sub.code },
          actor,
          { origin: 'migration' },
        );
        bump('subject', true);
        const updated = { ...sub, referenceCode: code };
        nextSubjects.push(updated);
        subjectNameMap.set(sub.id, updated);
      }
    }

    // 4. Students
    const nextStudents: Student[] = [];
    for (const st of params.students) {
      if (st.referenceCode && !isProvisionalOfflineCode(st.referenceCode)) {
        bump('student', false);
        nextStudents.push(st);
      } else {
        const code = await this.generateCode(
          'student',
          { entityId: st.id, academicYear },
          actor,
          { origin: 'migration' },
        );
        bump('student', true);
        nextStudents.push({ ...st, referenceCode: code });
      }
    }

    // 5. Teaching Assignments
    const nextAssignments: Record<string, TeachingAssignment> = {};
    for (const [id, asg] of Object.entries(params.teachingAssignments)) {
      if (asg.referenceCode && !isProvisionalOfflineCode(asg.referenceCode)) {
        bump('teaching_assignment', false);
        nextAssignments[id] = asg;
      } else {
        const code = await this.generateCode(
          'teaching_assignment',
          { entityId: id, academicYear: asg.academicYear || academicYear },
          actor,
          { origin: 'migration' },
        );
        bump('teaching_assignment', true);
        nextAssignments[id] = { ...asg, referenceCode: code };
      }
    }

    // 6. Teaching Schedules
    const nextSchedules: Record<string, TeachingSchedule> = {};
    for (const [id, sch] of Object.entries(params.schedules)) {
      if (sch.referenceCode && !isProvisionalOfflineCode(sch.referenceCode)) {
        bump('schedule', false);
        nextSchedules[id] = sch;
      } else {
        const code = await this.generateCode(
          'schedule',
          { entityId: id, academicYear: sch.academicYear || academicYear },
          actor,
          { origin: 'migration' },
        );
        bump('schedule', true);
        nextSchedules[id] = { ...sch, referenceCode: code };
      }
    }

    // 7. Learning Plans (TP & KKTP)
    const nextLearningPlans: Record<string, AssignmentLearningPlan> = {};
    for (const [planId, plan] of Object.entries(params.learningPlans)) {
      const sub = subjectNameMap.get(plan.subjectId);
      let planChanged = false;
      const nextTargets = [];
      for (const tp of plan.learningTargets || []) {
        let tpRef = tp.referenceCode;
        if (!tpRef || isProvisionalOfflineCode(tpRef)) {
          tpRef = await this.generateCode(
            'learning_target',
            {
              entityId: `${planId}_${tp.id}`,
              subjectName: sub?.name || plan.subjectId,
              subjectCode: sub?.code,
              academicYear: plan.academicYear || academicYear,
            },
            actor,
            { origin: 'migration' },
          );
          bump('learning_target', true);
          planChanged = true;
        } else {
          bump('learning_target', false);
        }

        const nextKktps = [];
        for (const crit of tp.kktpItems || []) {
          let critRef = crit.referenceCode;
          if (!critRef || isProvisionalOfflineCode(critRef)) {
            critRef = await this.generateCode(
              'kktp',
              {
                entityId: `${planId}_${tp.id}_${crit.id}`,
                subjectName: sub?.name || plan.subjectId,
                subjectCode: sub?.code,
                academicYear: plan.academicYear || academicYear,
              },
              actor,
              { origin: 'migration' },
            );
            bump('kktp', true);
            planChanged = true;
          } else {
            bump('kktp', false);
          }
          nextKktps.push(critRef === crit.referenceCode ? crit : { ...crit, referenceCode: critRef });
        }

        nextTargets.push(
          tpRef === tp.referenceCode && !planChanged
            ? tp
            : { ...tp, referenceCode: tpRef, kktpItems: nextKktps },
        );
      }
      nextLearningPlans[planId] = planChanged ? { ...plan, learningTargets: nextTargets } : plan;
    }

    // 8. Class Attendance Sessions
    const nextAttendanceLogs: Record<string, ClassAttendanceSession> = {};
    for (const [id, session] of Object.entries(params.attendanceLogs)) {
      if (session.referenceCode && !isProvisionalOfflineCode(session.referenceCode)) {
        bump('class_attendance', false);
        nextAttendanceLogs[id] = session;
      } else {
        const code = await this.generateCode(
          'class_attendance',
          { entityId: id, rombel: session.rombel, academicYear: session.academicYear || academicYear },
          actor,
          { origin: 'migration' },
        );
        bump('class_attendance', true);
        nextAttendanceLogs[id] = { ...session, referenceCode: code };
      }
    }

    // 9. Subject Attendance Sessions
    const nextSubjAttendance: Record<string, SubjectAttendanceSession> = {};
    for (const [id, session] of Object.entries(params.subjectAttendanceSessions)) {
      if (session.referenceCode && !isProvisionalOfflineCode(session.referenceCode)) {
        bump('subject_attendance', false);
        nextSubjAttendance[id] = session;
      } else {
        const sub = subjectNameMap.get(session.subjectId);
        const code = await this.generateCode(
          'subject_attendance',
          {
            entityId: id,
            subjectName: sub?.name || session.subjectId,
            subjectCode: sub?.code,
            academicYear: session.academicYear || academicYear,
          },
          actor,
          { origin: 'migration' },
        );
        bump('subject_attendance', true);
        nextSubjAttendance[id] = { ...session, referenceCode: code };
      }
    }

    // 10. Rapor Notes (Report Cards)
    const nextNotes: Record<string, StudentRaporNote> = {};
    for (const [id, note] of Object.entries(params.notes)) {
      if (note.referenceCode && !isProvisionalOfflineCode(note.referenceCode)) {
        bump('report_card', false);
        nextNotes[id] = note;
      } else {
        const code = await this.generateCode(
          'report_card',
          { entityId: id, academicYear },
          actor,
          { origin: 'migration' },
        );
        bump('report_card', true);
        nextNotes[id] = { ...note, referenceCode: code };
      }
    }

    return {
      school: nextSchool,
      students: nextStudents,
      subjects: nextSubjects,
      schoolMembers: nextMembers,
      teachingAssignments: nextAssignments,
      schedules: nextSchedules,
      learningPlans: nextLearningPlans,
      attendanceLogs: nextAttendanceLogs,
      subjectAttendanceSessions: nextSubjAttendance,
      notes: nextNotes,
      stats,
    };
  }
}

export function buildAuditActionLabel(action: ReferenceCodeAuditAction): string {
  switch (action) {
    case 'generate':
      return 'Dibuat Otomatis';
    case 'reserve':
      return 'Reservasi Kode';
    case 'regenerate':
      return 'Koreksi / Regenerasi';
    case 'delete_entity':
      return 'Entitas Dihapus';
    case 'config_update':
      return 'Perubahan Konfigurasi';
    case 'sequence_reset':
      return 'Reset Sequence';
    case 'migration':
      return 'Migrasi Data Lama';
    case 'error':
      return 'Gagal Generate';
    default:
      return action;
  }
}
