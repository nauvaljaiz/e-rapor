import test from 'node:test';
import assert from 'node:assert/strict';
import type { OfflineAttendanceQueueItem, TeachingSchedule } from '../types/rapor';
import type { AttendanceAccessContext } from './attendanceAccess';
import {
  removeOfflineQueueItem,
  revalidateOfflineQueueItem,
  upsertOfflineQueueItem,
} from './attendanceSync';

const activeSchedule: TeachingSchedule = {
  id: 'sch_5A_mtk_mon',
  rombel: '5A',
  subjectId: 'mtk',
  teacherUid: 'guru_a',
  teacherName: 'Guru A',
  dayOfWeek: 1,
  startTime: '07:30',
  endTime: '08:40',
  semester: '1',
  academicYear: '2026/2027',
  isActive: true,
};

const guruACtx: AttendanceAccessContext = {
  isAdmin: false,
  currentUserUid: 'guru_a',
  school: {
    academicYear: '2026/2027',
    homeroomTeachers: {},
    classProfiles: {},
  },
  schedules: [activeSchedule],
};

test('upsertOfflineQueueItem deduplicates repeated offline saves of the same session idempotently', () => {
  const item1: OfflineAttendanceQueueItem = {
    queueId: 'q1',
    kind: 'subject',
    sessionId: 'subatt_1',
    rombel: '5A',
    subjectId: 'mtk',
    scheduleId: 'sch_5A_mtk_mon',
    semester: '1',
    academicYear: '2026/2027',
    date: '2026-08-17',
    records: { '5A_101': { status: 'H' } },
    queuedAt: '2026-08-17T08:00:00.000Z',
    actorUid: 'guru_a',
    status: 'pending_sync',
  };
  const item2: OfflineAttendanceQueueItem = {
    ...item1,
    queueId: 'q2',
    records: { '5A_101': { status: 'S', note: 'Update offline' } },
    queuedAt: '2026-08-17T08:05:00.000Z',
  };

  let queue = upsertOfflineQueueItem([], item1);
  queue = upsertOfflineQueueItem(queue, item2);
  assert.equal(queue.length, 1);
  assert.equal(queue[0].records['5A_101'].status, 'S');

  queue = removeOfflineQueueItem(queue, 'q2');
  assert.equal(queue.length, 0);
});

test('revalidateOfflineQueueItem rejects offline drafts if permission/schedule changed or session locked, and detects conflicts', () => {
  const offlineSubjectItem: OfflineAttendanceQueueItem = {
    queueId: 'q_sub',
    kind: 'subject',
    sessionId: 'subatt_1',
    rombel: '5A',
    subjectId: 'mtk',
    scheduleId: 'sch_5A_mtk_mon',
    semester: '1',
    academicYear: '2026/2027',
    date: '2026-08-17', // Senin
    records: { '5A_101': { status: 'H' } },
    baseUpdatedAt: '2026-08-17T07:50:00.000Z',
    queuedAt: '2026-08-17T08:00:00.000Z',
    actorUid: 'guru_a',
    status: 'pending_sync',
  };

  // Valid against active schedule and older/equal server version
  assert.equal(
    revalidateOfflineQueueItem({
      item: offlineSubjectItem,
      accessCtx: guruACtx,
      latestSchedule: activeSchedule,
      serverSubjectSession: null,
    }).valid,
    true,
  );

  // Schedule reassigned to another teacher while offline -> rejected
  assert.equal(
    revalidateOfflineQueueItem({
      item: offlineSubjectItem,
      accessCtx: guruACtx,
      latestSchedule: { ...activeSchedule, teacherUid: 'guru_lain' },
    }).valid,
    false,
  );

  // Schedule deactivated while offline -> rejected
  assert.equal(
    revalidateOfflineQueueItem({
      item: offlineSubjectItem,
      accessCtx: guruACtx,
      latestSchedule: { ...activeSchedule, isActive: false },
    }).valid,
    false,
  );

  // Session locked on server while offline -> rejected
  assert.equal(
    revalidateOfflineQueueItem({
      item: offlineSubjectItem,
      accessCtx: guruACtx,
      latestSchedule: activeSchedule,
      serverSubjectSession: {
        id: 'subatt_1',
        rombel: '5A',
        subjectId: 'mtk',
        scheduleId: 'sch_5A_mtk_mon',
        teacherUid: 'guru_a',
        teacherName: 'Guru A',
        semester: '1',
        academicYear: '2026/2027',
        date: '2026-08-17',
        dayOfWeek: 1,
        status: 'locked',
        records: {},
      },
    }).valid,
    false,
  );

  // Server updated newer than baseUpdatedAt -> conflictDetected
  const conflictRes = revalidateOfflineQueueItem({
    item: offlineSubjectItem,
    accessCtx: guruACtx,
    latestSchedule: activeSchedule,
    serverSubjectSession: {
      id: 'subatt_1',
      rombel: '5A',
      subjectId: 'mtk',
      scheduleId: 'sch_5A_mtk_mon',
      teacherUid: 'guru_a',
      teacherName: 'Guru A',
      semester: '1',
      academicYear: '2026/2027',
      date: '2026-08-17',
      dayOfWeek: 1,
      status: 'submitted',
      records: {},
      updatedAt: '2026-08-17T08:10:00.000Z',
    },
  });
  assert.equal(conflictRes.valid, false);
  assert.equal(conflictRes.conflictDetected, true);

  // Force overwrite resolves conflict cleanly
  assert.equal(
    revalidateOfflineQueueItem({
      item: offlineSubjectItem,
      accessCtx: guruACtx,
      latestSchedule: activeSchedule,
      serverSubjectSession: {
        id: 'subatt_1',
        rombel: '5A',
        subjectId: 'mtk',
        scheduleId: 'sch_5A_mtk_mon',
        teacherUid: 'guru_a',
        teacherName: 'Guru A',
        semester: '1',
        academicYear: '2026/2027',
        date: '2026-08-17',
        dayOfWeek: 1,
        status: 'submitted',
        records: {},
        updatedAt: '2026-08-17T08:10:00.000Z',
      },
      forceOverwriteConflict: true,
    }).valid,
    true,
  );

  // Revoked homeroom role rejects offline class attendance draft
  const offlineClassItem: OfflineAttendanceQueueItem = {
    queueId: 'q_cls',
    kind: 'class',
    sessionId: '1_5A_2026-08-17',
    rombel: '5A',
    semester: '1',
    academicYear: '2026/2027',
    date: '2026-08-17',
    records: { '5A_101': { status: 'S' } },
    queuedAt: '2026-08-17T08:00:00.000Z',
    actorUid: 'guru_a',
    status: 'pending_sync',
  };
  assert.equal(
    revalidateOfflineQueueItem({
      item: offlineClassItem,
      accessCtx: guruACtx,
    }).valid,
    false,
  );
});
