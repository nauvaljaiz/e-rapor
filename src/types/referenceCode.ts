export type ReferenceEntityType =
  | 'teacher'
  | 'subject'
  | 'grade_level'
  | 'rombel'
  | 'student'
  | 'academic_year'
  | 'semester'
  | 'teaching_assignment'
  | 'schedule'
  | 'learning_target'
  | 'kktp'
  | 'assessment'
  | 'class_attendance'
  | 'subject_attendance'
  | 'report_card'
  | 'homeroom_assignment';

export type ReferenceSequenceScope = 'global' | 'academic_year';

export type ReferenceMnemonicMode =
  | 'none'
  | 'person_name'
  | 'subject_dict'
  | 'year'
  | 'rombel'
  | 'subject_code'
  | 'deterministic';

export interface ReferenceEntityRuleConfig {
  entityType: ReferenceEntityType;
  label: string;
  prefix: string;
  separator: '-' | '_' | '/';
  padLength: number; // 0 = no sequence (deterministic), 3..6 = zero-padded seq
  mnemonicMode: ReferenceMnemonicMode;
  mnemonicLength: number;
  scope: ReferenceSequenceScope;
  enabled: boolean;
  example: string;
}

export interface ReferenceCodeConfig {
  version: number;
  allowManualOverride: boolean; // default false — Admin-only controlled regeneration
  rules: Record<ReferenceEntityType, ReferenceEntityRuleConfig>;
  updatedAt?: string;
  updatedBy?: string;
}

export interface ReferenceCodeCounterDoc {
  key: string; // e.g., "teacher:global" or "student:2026"
  entityType: ReferenceEntityType;
  scopeKey: string;
  lastSequence: number;
  updatedAt: string;
}

export interface ReferenceCodeIndexEntry {
  code: string;
  entityType: ReferenceEntityType;
  entityId: string;
  schoolId: string;
  status: 'active' | 'reserved' | 'archived' | 'deleted';
  createdAt: string;
  updatedAt?: string;
  replacedByCode?: string;
  expiresAt?: string; // only for reservations
}

export type ReferenceCodeAuditAction =
  | 'generate'
  | 'reserve'
  | 'regenerate'
  | 'delete_entity'
  | 'config_update'
  | 'sequence_reset'
  | 'migration'
  | 'error';

export interface ReferenceCodeAuditLog {
  id: string;
  timestamp: string;
  schoolId: string;
  entityType: ReferenceEntityType | 'system';
  entityId?: string;
  action: ReferenceCodeAuditAction;
  code?: string;
  previousCode?: string;
  actorUid: string;
  actorName: string;
  actorRole: 'admin' | 'teacher' | 'system';
  origin: 'online' | 'offline' | 'migration';
  summary: string;
  metadata?: Record<string, string | number | boolean>;
}

export interface ReferenceCodeRegistryState {
  counters: Record<string, ReferenceCodeCounterDoc>;
  index: Record<string, ReferenceCodeIndexEntry>;
  aliases: Record<string, string>; // oldCode -> currentCode
}

export interface ReferenceCodeEntityInput {
  entityId?: string;
  name?: string;
  subjectName?: string;
  subjectCode?: string;
  rombel?: string;
  gradeLevel?: number;
  academicYear?: string;
  semester?: string;
  existingCode?: string;
}

export interface ReferenceCodeActor {
  uid: string;
  name: string;
  role: 'admin' | 'teacher' | 'system';
}

export interface ReferenceCodeValidationResult {
  valid: boolean;
  normalizedCode: string;
  reason?: string;
}

export interface ReferenceCodeMigrationStats {
  totalChecked: number;
  migratedCount: number;
  skippedAlreadyCoded: number;
  byEntity: Partial<Record<ReferenceEntityType, number>>;
}
