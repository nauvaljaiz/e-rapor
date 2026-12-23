import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getNavigationForUser,
  isNavChildActive,
  isNavModuleActive,
  NAVIGATION_TREE,
} from './navigationConfig';
import { matchAppRoute } from '../routing/routeRegistry';
import {
  canAccessRoutePermission,
  resolveUserAccessProfile,
} from '../../core/authorization/roleAccess';

const adminProfile = resolveUserAccessProfile({
  isAuthenticated: true,
  isAdmin: true,
  attendanceAccessCtx: { isAdmin: true, currentUserUid: 'admin-1' },
});

const homeroomProfile = resolveUserAccessProfile({
  isAuthenticated: true,
  isAdmin: false,
  attendanceAccessCtx: {
    isAdmin: false,
    currentUserUid: 'wali-1',
    currentMember: {
      uid: 'wali-1',
      displayName: 'Ibu Sari',
      role: 'teacher',
      assignedSubjectIds: ['mtk'],
      assignedRombels: ['5A'],
      homeroomRombels: ['5A'],
    },
    schedules: [],
  },
});

const subjectTeacherNoSchedule = resolveUserAccessProfile({
  isAuthenticated: true,
  isAdmin: false,
  attendanceAccessCtx: {
    isAdmin: false,
    currentUserUid: 'guru-1',
    currentMember: {
      uid: 'guru-1',
      displayName: 'Pak Budi',
      role: 'teacher',
      assignedSubjectIds: ['pjok'],
      assignedRombels: ['5A'],
      homeroomRombels: [],
    },
    schedules: [],
  },
});

test('every navigation item points to a valid matched route with no duplicate child paths', () => {
  const seenChildPaths = new Set<string>();
  for (const mod of NAVIGATION_TREE) {
    assert.equal(matchAppRoute(mod.path).status, 'matched', `Module ${mod.id} path must match`);
    for (const child of mod.children || []) {
      assert.equal(matchAppRoute(child.path).status, 'matched', `Child ${child.id} path must match`);
      assert.equal(seenChildPaths.has(child.path), false, `Duplicate child path: ${child.path}`);
      seenChildPaths.add(child.path);
    }
  }
});

test('Admin sees all 7 modules including Data Pokok and Pengaturan', () => {
  const nav = getNavigationForUser(adminProfile);
  assert.deepEqual(
    nav.map((m) => m.id),
    ['dashboard', 'school_data', 'academics', 'classes', 'report_cards', 'reports', 'settings'],
  );
  const academics = nav.find((m) => m.id === 'academics');
  assert.equal(academics?.children?.length, 4);
  assert.equal(
    academics?.children?.find((c) => c.id === 'ac-subjects')?.label,
    'Katalog Mapel & Penugasan',
  );
  assert.equal(
    academics?.children?.find((c) => c.id === 'ac-scheduling')?.label,
    'Penjadwalan Guru',
  );
});

test('Wali Kelas sees Dashboard, Akademik (without Admin Ledger), Kelas & Kehadiran, Rapor, Laporan — no Admin menus', () => {
  assert.equal(homeroomProfile.role, 'homeroom_teacher');
  const nav = getNavigationForUser(homeroomProfile);
  assert.deepEqual(
    nav.map((m) => m.id),
    ['dashboard', 'academics', 'classes', 'report_cards', 'reports'],
  );
  const academics = nav.find((m) => m.id === 'academics');
  assert.deepEqual(
    academics?.children?.map((c) => c.id),
    ['ac-gradebook', 'ac-subjects', 'ac-scheduling'],
  );
  assert.equal(
    academics?.children?.find((c) => c.id === 'ac-subjects')?.label,
    'Mata Pelajaran Saya',
  );
  assert.equal(
    academics?.children?.find((c) => c.id === 'ac-scheduling')?.label,
    'Jadwal Mengajar',
  );
  assert.equal(canAccessRoutePermission('admin_only', homeroomProfile), false);
});

test('Guru Mapel without schedules does not see Kelas & Kehadiran or Admin menus', () => {
  assert.equal(subjectTeacherNoSchedule.role, 'subject_teacher');
  const nav = getNavigationForUser(subjectTeacherNoSchedule);
  assert.deepEqual(
    nav.map((m) => m.id),
    ['dashboard', 'academics', 'report_cards', 'reports'],
  );
  assert.equal(canAccessRoutePermission('classes_access', subjectTeacherNoSchedule), false);
});

test('active route matching accurately highlights parent and exact child on nested URLs', () => {
  const schoolData = NAVIGATION_TREE.find((m) => m.id === 'school_data')!;
  assert.equal(isNavModuleActive(schoolData, '/data-pokok/gtk/tendik'), true);
  assert.equal(isNavModuleActive(schoolData, '/akademik/penilaian'), false);

  const dashboardChild = schoolData.children!.find((c) => c.id === 'sd-dashboard')!;
  const gtkChild = schoolData.children!.find((c) => c.id === 'sd-gtk')!;
  assert.equal(isNavChildActive(dashboardChild, '/data-pokok'), true);
  assert.equal(isNavChildActive(dashboardChild, '/data-pokok/gtk/tendik'), false);
  assert.equal(isNavChildActive(gtkChild, '/data-pokok/gtk/tendik'), true);

  const academics = NAVIGATION_TREE.find((m) => m.id === 'academics')!;
  const mySubjectsChild = academics.children!.find((c) => c.id === 'ac-subjects')!;
  assert.equal(
    isNavChildActive(mySubjectsChild, '/akademik/mata-pelajaran/2026_2027_1_4A_mtk_guru-1'),
    true,
  );
});
