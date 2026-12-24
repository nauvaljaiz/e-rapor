import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ASSISTANT_TAB_TO_PATH,
  buildAssignmentRoutePath,
  buildClassRoutePath,
  buildRaporRoutePath,
  CANONICAL_ROUTES,
  DAPODIK_ROUTE_TO_PATH,
  getDapodikRoutePath,
  LEGACY_REDIRECTS,
  matchAppRoute,
  normalizePathname,
} from './routeRegistry';
import { DAPODIK_NAVIGATION_TREE } from '../../data/dapodikNavigation';
import type { DapodikRouteId } from '../../types/dapodik';

test('normalizePathname removes trailing slashes, duplicate slashes, and query/hash', () => {
  assert.equal(normalizePathname('/'), '/');
  assert.equal(normalizePathname('/akademik/penilaian/'), '/akademik/penilaian');
  assert.equal(normalizePathname('//data-pokok///gtk/guru?foo=1#bar'), '/data-pokok/gtk/guru');
});

test('all canonical routes match cleanly with valid breadcrumbs', () => {
  for (const route of CANONICAL_ROUTES) {
    const matched = matchAppRoute(route.path);
    assert.equal(matched.status, 'matched', `Expected ${route.path} to match`);
    assert.equal(matched.route?.view, route.view);
    assert.ok(matched.breadcrumbs.length >= 1);
  }
});

test('legacy redirects resolve to valid canonical routes', () => {
  for (const [legacy, target] of Object.entries(LEGACY_REDIRECTS)) {
    const res = matchAppRoute(legacy);
    assert.equal(res.status, 'redirect', `Expected ${legacy} to redirect`);
    assert.equal(res.redirectTo, target);
    const resolved = matchAppRoute(target);
    assert.equal(resolved.status, 'matched', `Redirect target ${target} must resolve`);
  }

  const dapodikLegacy = matchAppRoute('/dapodik/profil-sekolah');
  assert.equal(dapodikLegacy.status, 'redirect');
  assert.equal(dapodikLegacy.redirectTo, '/data-pokok/profil-sekolah');

  const teachersMerged = matchAppRoute('/pengaturan/guru');
  assert.equal(teachersMerged.status, 'redirect');
  assert.equal(teachersMerged.redirectTo, '/data-pokok/gtk/guru');
});

test('every Dapodik navigation route maps bidirectionally to a valid /data-pokok/* URL', () => {
  const allDapodikIds: DapodikRouteId[] = [];
  for (const item of DAPODIK_NAVIGATION_TREE) {
    if (item.children) {
      for (const child of item.children) {
        allDapodikIds.push(child.id as DapodikRouteId);
      }
    } else {
      allDapodikIds.push(item.id as DapodikRouteId);
    }
  }

  for (const id of allDapodikIds) {
    const path = getDapodikRoutePath(id);
    assert.ok(path.startsWith('/data-pokok'), `Expected ${id} path (${path}) under /data-pokok`);
    const matched = matchAppRoute(path);
    assert.equal(matched.status, 'matched', `Path ${path} for ${id} should match`);
    assert.equal(matched.dapodikRoute, id, `Path ${path} should round-trip to ${id}`);
  }

  assert.equal(Object.keys(DAPODIK_ROUTE_TO_PATH).length >= allDapodikIds.length, true);
});

test('nested /kelas/:classId and /kelas/:classId/:subView match accurately', () => {
  const detail = matchAppRoute(buildClassRoutePath('5A', 'info'));
  assert.equal(detail.status, 'matched');
  assert.equal(detail.classId, '5A');
  assert.equal(detail.classSubView, 'info');

  const classAtt = matchAppRoute(buildClassRoutePath('5A', 'class_attendance'));
  assert.equal(classAtt.status, 'matched');
  assert.equal(classAtt.pathname, '/kelas/5A/absensi');
  assert.equal(classAtt.classId, '5A');
  assert.equal(classAtt.classSubView, 'class_attendance');

  const subjAtt = matchAppRoute(buildClassRoutePath('5A', 'subject_attendance'));
  assert.equal(subjAtt.status, 'matched');
  assert.equal(subjAtt.pathname, '/kelas/5A/absensi-mapel');
  assert.equal(subjAtt.classSubView, 'subject_attendance');

  const settings = matchAppRoute(buildClassRoutePath('5A', 'settings'));
  assert.equal(settings.status, 'matched');
  assert.equal(settings.pathname, '/kelas/5A/pengaturan');
  assert.equal(settings.classSubView, 'settings');
});

test('nested /rapor/:rombel/:studentId matches accurately', () => {
  const m = matchAppRoute(buildRaporRoutePath('4B', '4B_1024'));
  assert.equal(m.status, 'matched');
  assert.equal(m.raporRombel, '4B');
  assert.equal(m.raporStudentId, '4B_1024');
});

test('nested /akademik/mata-pelajaran/:assignmentId matches accurately and redirects legacy alias', () => {
  const path = buildAssignmentRoutePath('2026_2027_1_4A_mtk_guru-1');
  assert.equal(path, '/akademik/mata-pelajaran/2026_2027_1_4A_mtk_guru-1');
  const matched = matchAppRoute(path);
  assert.equal(matched.status, 'matched');
  assert.equal(matched.route?.view, 'subjects');
  assert.equal(matched.assignmentId, '2026_2027_1_4A_mtk_guru-1');

  const legacyAlias = matchAppRoute('/mata-pelajaran-saya');
  assert.equal(legacyAlias.status, 'redirect');
  assert.equal(legacyAlias.redirectTo, '/akademik/mata-pelajaran');

  const scheduling = matchAppRoute('/akademik/jadwal');
  assert.equal(scheduling.status, 'matched');
  assert.equal(scheduling.route?.view, 'scheduling');

  const legacyJadwal = matchAppRoute('/jadwal');
  assert.equal(legacyJadwal.status, 'redirect');
  assert.equal(legacyJadwal.redirectTo, '/akademik/jadwal');

  const legacyPenjadwalan = matchAppRoute('/penjadwalan');
  assert.equal(legacyPenjadwalan.status, 'redirect');
  assert.equal(legacyPenjadwalan.redirectTo, '/akademik/jadwal');
});

test('every AssistantTabId maps to a valid canonical route', () => {
  for (const [tabId, path] of Object.entries(ASSISTANT_TAB_TO_PATH)) {
    const matched = matchAppRoute(path);
    assert.equal(matched.status, 'matched', `AssistantTabId ${tabId} -> ${path} must match`);
  }
});

test('unknown paths return not_found (404)', () => {
  assert.equal(matchAppRoute('/halaman-tidak-ada').status, 'not_found');
  assert.equal(matchAppRoute('/data-pokok/tidak-dikenal').status, 'not_found');
  assert.equal(matchAppRoute('/kelas/5A/sub-tidak-valid').status, 'not_found');
});
