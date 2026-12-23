import type {
  ClassAttendanceSession,
  OfflineAttendanceQueueItem,
  SubjectAttendanceSession,
} from '../types/rapor';
import {
  resolveAttendanceAuditActorRole,
  type AttendanceAccessContext,
} from '../utils/attendanceAccess';
import {
  isLikelyNetworkOfflineError,
  loadOfflineAttendanceQueue,
  revalidateOfflineQueueItem,
  saveOfflineAttendanceQueue,
} from '../utils/attendanceSync';
import {
  loadCloudClassAttendanceSessionById,
  loadCloudScheduleById,
  loadCloudSubjectAttendanceSessionById,
  saveCloudAttendanceSession,
  saveCloudSubjectAttendanceSession,
} from './raporStorage';

export interface OfflineQueueSyncSummary {
  remainingQueue: OfflineAttendanceQueueItem[];
  syncedClassSessions: ClassAttendanceSession[];
  syncedSubjectSessions: SubjectAttendanceSession[];
  syncedCount: number;
  conflictCount: number;
  rejectedCount: number;
}

export async function processOfflineAttendanceQueue(params: {
  schoolId: string;
  actorUid: string;
  actorName: string;
  accessCtx: AttendanceAccessContext;
  forceOverwriteQueueId?: string;
}): Promise<OfflineQueueSyncSummary> {
  const { schoolId, actorUid, actorName, accessCtx, forceOverwriteQueueId } = params;
  const currentQueue = loadOfflineAttendanceQueue(schoolId, actorUid);
  if (currentQueue.length === 0) {
    return {
      remainingQueue: [],
      syncedClassSessions: [],
      syncedSubjectSessions: [],
      syncedCount: 0,
      conflictCount: 0,
      rejectedCount: 0,
    };
  }

  const remainingQueue: OfflineAttendanceQueueItem[] = [];
  const syncedClassSessions: ClassAttendanceSession[] = [];
  const syncedSubjectSessions: SubjectAttendanceSession[] = [];
  let syncedCount = 0;
  let conflictCount = 0;
  let rejectedCount = 0;

  for (const item of currentQueue) {
    if (item.status === 'rejected') {
      remainingQueue.push(item);
      rejectedCount++;
      continue;
    }

    const forceOverwrite = Boolean(forceOverwriteQueueId && item.queueId === forceOverwriteQueueId);
    if (item.status === 'conflict' && !forceOverwrite) {
      remainingQueue.push(item);
      conflictCount++;
      continue;
    }

    try {
      if (item.kind === 'class') {
        const serverClass = await loadCloudClassAttendanceSessionById(schoolId, item.sessionId);
        const check = revalidateOfflineQueueItem({
          item,
          accessCtx,
          serverClassSession: serverClass,
          forceOverwriteConflict: forceOverwrite,
        });

        if (!check.valid) {
          if (check.conflictDetected) conflictCount++;
          else rejectedCount++;
          remainingQueue.push({
            ...item,
            status: check.conflictDetected ? 'conflict' : 'rejected',
            statusReason: check.reason,
          });
          continue;
        }

        const saved = await saveCloudAttendanceSession(
          schoolId,
          {
            id: item.sessionId,
            rombel: item.rombel,
            semester: item.semester,
            academicYear: item.academicYear,
            date: item.date,
            records: item.records,
          },
          {
            origin: 'offline_sync',
            actorName,
            actorRole: resolveAttendanceAuditActorRole(accessCtx, 'class', item.rombel),
            baseUpdatedAt: item.baseUpdatedAt,
            forceOverwrite,
          },
        );
        syncedClassSessions.push(saved);
        syncedCount++;
      } else {
        const [latestSchedule, serverSubject] = await Promise.all([
          item.scheduleId ? loadCloudScheduleById(schoolId, item.scheduleId) : Promise.resolve(null),
          loadCloudSubjectAttendanceSessionById(schoolId, item.sessionId),
        ]);
        const check = revalidateOfflineQueueItem({
          item,
          accessCtx,
          latestSchedule,
          serverSubjectSession: serverSubject,
          forceOverwriteConflict: forceOverwrite,
        });

        if (!check.valid) {
          if (check.conflictDetected) conflictCount++;
          else rejectedCount++;
          remainingQueue.push({
            ...item,
            status: check.conflictDetected ? 'conflict' : 'rejected',
            statusReason: check.reason,
          });
          continue;
        }

        const saved = await saveCloudSubjectAttendanceSession(
          schoolId,
          {
            id: item.sessionId,
            rombel: item.rombel,
            subjectId: item.subjectId || latestSchedule?.subjectId || '',
            scheduleId: item.scheduleId || latestSchedule?.id || '',
            teacherUid: latestSchedule?.teacherUid || actorUid,
            teacherName: latestSchedule?.teacherName || actorName,
            semester: item.semester,
            academicYear: item.academicYear,
            date: item.date,
            startTime: item.startTime || latestSchedule?.startTime,
            endTime: item.endTime || latestSchedule?.endTime,
            status: item.sessionStatus || 'submitted',
            records: item.records,
          },
          {
            origin: 'offline_sync',
            actorName,
            actorRole: resolveAttendanceAuditActorRole(accessCtx, 'subject', item.rombel),
            baseUpdatedAt: item.baseUpdatedAt,
            forceOverwrite,
            isAdmin: accessCtx.isAdmin,
          },
        );
        syncedSubjectSessions.push(saved);
        syncedCount++;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.startsWith('CONFLICT:')) {
        conflictCount++;
        remainingQueue.push({
          ...item,
          status: 'conflict',
          statusReason: msg.replace(/^CONFLICT:\s*/, ''),
        });
      } else if (isLikelyNetworkOfflineError(err)) {
        remainingQueue.push({
          ...item,
          status: 'pending_sync',
          statusReason: 'Menunggu koneksi internet kembali stabil.',
        });
      } else {
        rejectedCount++;
        remainingQueue.push({
          ...item,
          status: 'rejected',
          statusReason: msg,
        });
      }
    }
  }

  saveOfflineAttendanceQueue(schoolId, actorUid, remainingQueue);
  return {
    remainingQueue,
    syncedClassSessions,
    syncedSubjectSessions,
    syncedCount,
    conflictCount,
    rejectedCount,
  };
}
