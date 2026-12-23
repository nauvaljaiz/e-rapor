import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canAccessRoutePermission,
  resolveUserAccessProfile,
} from './roleAccess';

test('resolveUserAccessProfile classifies guest, admin, homeroom_teacher, and subject_teacher accurately', () => {
  const guest = resolveUserAccessProfile({
    isAuthenticated: false,
    isAdmin: false,
    attendanceAccessCtx: { isAdmin: false, currentUserUid: null },
  });
  assert.equal(guest.role, 'guest');
  assert.equal(canAccessRoutePermission('public', guest), true);
  assert.equal(canAccessRoutePermission('authenticated', guest), false);
  assert.equal(canAccessRoutePermission('classes_access', guest), false);
  assert.equal(canAccessRoutePermission('admin_only', guest), false);

  const admin = resolveUserAccessProfile({
    isAuthenticated: true,
    isAdmin: true,
    attendanceAccessCtx: { isAdmin: true, currentUserUid: 'adm-1' },
  });
  assert.equal(admin.role, 'admin');
  assert.equal(canAccessRoutePermission('admin_only', admin), true);
  assert.equal(canAccessRoutePermission('classes_access', admin), true);

  const wali = resolveUserAccessProfile({
    isAuthenticated: true,
    isAdmin: false,
    attendanceAccessCtx: {
      isAdmin: false,
      currentUserUid: 'wali-1',
      currentMember: {
        uid: 'wali-1',
        displayName: 'Bu Ani',
        role: 'teacher',
        assignedSubjectIds: [],
        assignedRombels: [],
        homeroomRombels: ['3A'],
      },
      schedules: [],
    },
  });
  assert.equal(wali.role, 'homeroom_teacher');
  assert.deepEqual(wali.homeroomRombels, ['3A']);
  assert.equal(canAccessRoutePermission('authenticated', wali), true);
  assert.equal(canAccessRoutePermission('classes_access', wali), true);
  assert.equal(canAccessRoutePermission('admin_only', wali), false);

  const scheduledTeacher = resolveUserAccessProfile({
    isAuthenticated: true,
    isAdmin: false,
    attendanceAccessCtx: {
      isAdmin: false,
      currentUserUid: 'guru-1',
      currentMember: {
        uid: 'guru-1',
        displayName: 'Pak Dedi',
        role: 'teacher',
        assignedSubjectIds: ['mtk'],
        assignedRombels: ['4A'],
      },
      schedules: [
        {
          id: 'sch-1',
          rombel: '4A',
          subjectId: 'mtk',
          teacherUid: 'guru-1',
          teacherName: 'Pak Dedi',
          dayOfWeek: 1,
          startTime: '07:30',
          endTime: '09:00',
          semester: '1',
          academicYear: '2025/2026',
          isActive: true,
        },
      ],
    },
  });
  assert.equal(scheduledTeacher.role, 'subject_teacher');
  assert.equal(scheduledTeacher.hasTeachingSchedules, true);
  assert.equal(canAccessRoutePermission('classes_access', scheduledTeacher), true);
  assert.equal(canAccessRoutePermission('admin_only', scheduledTeacher), false);
});
