import type {
  ClassAttendanceSession,
  OfflineAttendanceQueueItem,
  SubjectAttendanceSession,
  TeachingSchedule,
} from '../types/rapor';
import {
  canEditClassAttendance,
  canEditSubjectAttendanceSession,
  type AttendanceAccessContext,
} from './attendanceAccess';
import { sanitizeDocIdSegment } from './grading';

const QUEUE_STORAGE_PREFIX = 'erapor_att_offline_queue_v1';

export function getOfflineQueueStorageKey(schoolId: string, actorUid: string): string {
  return `${QUEUE_STORAGE_PREFIX}_${sanitizeDocIdSegment(schoolId || 'default')}_${sanitizeDocIdSegment(actorUid || 'anon')}`;
}

export function loadOfflineAttendanceQueue(
  schoolId: string,
  actorUid: string,
): OfflineAttendanceQueueItem[] {
  if (!actorUid || typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(getOfflineQueueStorageKey(schoolId, actorUid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is OfflineAttendanceQueueItem =>
        Boolean(item && typeof item === 'object' && item.queueId && item.sessionId && item.kind),
    );
  } catch {
    return [];
  }
}

export function saveOfflineAttendanceQueue(
  schoolId: string,
  actorUid: string,
  items: ReadonlyArray<OfflineAttendanceQueueItem>,
): void {
  if (!actorUid || typeof localStorage === 'undefined') return;
  try {
    const key = getOfflineQueueStorageKey(schoolId, actorUid);
    if (items.length === 0) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, JSON.stringify(items));
    }
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Enqueues or replaces an existing pending queue entry for the exact same (kind, sessionId),
 * ensuring idempotent deduplication without generating duplicate attendance writes on sync.
 */
export function upsertOfflineQueueItem(
  queue: ReadonlyArray<OfflineAttendanceQueueItem>,
  incoming: OfflineAttendanceQueueItem,
): OfflineAttendanceQueueItem[] {
  const next = queue.filter(
    (item) => !(item.kind === incoming.kind && item.sessionId === incoming.sessionId),
  );
  next.push({
    ...incoming,
    status: 'pending_sync',
    statusReason: undefined,
  });
  return next.sort((a, b) => a.queuedAt.localeCompare(b.queuedAt));
}

export function removeOfflineQueueItem(
  queue: ReadonlyArray<OfflineAttendanceQueueItem>,
  queueId: string,
): OfflineAttendanceQueueItem[] {
  return queue.filter((item) => item.queueId !== queueId);
}

export function isLikelyNetworkOfflineError(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  const msg = (error instanceof Error ? error.message : String(error || '')).toLowerCase();
  return (
    msg.includes('offline') ||
    msg.includes('network') ||
    msg.includes('unavailable') ||
    msg.includes('failed to fetch') ||
    msg.includes('deadline-exceeded')
  );
}

export interface OfflineRevalidationResult {
  valid: boolean;
  reason?: string;
  conflictDetected?: boolean;
  serverUpdatedAt?: string;
}

/**
 * Re-validates a queued offline attendance mutation against fresh server state
 * (role/assignment, active teaching schedule, lock status, and updatedAt conflicts)
 * BEFORE pushing to Firestore.
 */
export function revalidateOfflineQueueItem(params: {
  item: OfflineAttendanceQueueItem;
  accessCtx: AttendanceAccessContext;
  latestSchedule?: TeachingSchedule | null;
  serverClassSession?: ClassAttendanceSession | null;
  serverSubjectSession?: SubjectAttendanceSession | null;
  forceOverwriteConflict?: boolean;
}): OfflineRevalidationResult {
  const {
    item,
    accessCtx,
    latestSchedule,
    serverClassSession,
    serverSubjectSession,
    forceOverwriteConflict = false,
  } = params;

  if (item.kind === 'class') {
    if (!canEditClassAttendance(accessCtx, item.rombel)) {
      return {
        valid: false,
        reason: `Hak akses wali kelas/admin untuk Kelas ${item.rombel} sudah dicabut. Draf lokal tidak dapat disinkronkan ke server.`,
      };
    }

    if (
      !forceOverwriteConflict &&
      item.baseUpdatedAt &&
      serverClassSession?.updatedAt &&
      serverClassSession.updatedAt > item.baseUpdatedAt
    ) {
      return {
        valid: false,
        conflictDetected: true,
        serverUpdatedAt: serverClassSession.updatedAt,
        reason:
          'Data absensi kelas di server telah diperbarui oleh pengguna lain setelah Anda offline. Pilih Timpa Server atau Buang Draf.',
      };
    }

    return { valid: true };
  }

  // Subject attendance re-validation
  const scheduleCheck = canEditSubjectAttendanceSession(accessCtx, {
    rombel: item.rombel,
    subjectId: item.subjectId || '',
    schedule: latestSchedule || null,
    date: item.date,
    semester: item.semester,
    academicYear: item.academicYear,
    existingSession: serverSubjectSession || null,
  });

  if (!scheduleCheck.allowed) {
    return {
      valid: false,
      reason:
        scheduleCheck.reason ||
        'Jadwal mengajar atau penugasan guru berubah di server. Perubahan offline diblokir.',
    };
  }

  if (
    !forceOverwriteConflict &&
    item.baseUpdatedAt &&
    serverSubjectSession?.updatedAt &&
    serverSubjectSession.updatedAt > item.baseUpdatedAt
  ) {
    return {
      valid: false,
      conflictDetected: true,
      serverUpdatedAt: serverSubjectSession.updatedAt,
      reason:
        'Catatan absensi mata pelajaran ini telah diperbarui di server setelah Anda offline. Pilih Timpa Server atau Buang Draf.',
    };
  }

  return { valid: true };
}
