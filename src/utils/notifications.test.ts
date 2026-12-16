import assert from 'node:assert/strict';
import test from 'node:test';
import {
  classifyNoticeVariant,
  clearNotifications,
  dismissNotification,
  enqueueNotification,
  getNotificationsSnapshot,
  notifyError,
  notifyNotice,
  notifySuccess,
  notifyWarning,
  removeNotification,
  subscribeNotifications,
} from './notifications.ts';

test('classifyNoticeVariant distinguishes error, warning, info, and success notices', () => {
  assert.equal(classifyNoticeVariant('Gagal menyinkronkan ulang data dari Firestore.'), 'error');
  assert.equal(classifyNoticeVariant('Konflik ID mata pelajaran terdeteksi.'), 'error');
  assert.equal(
    classifyNoticeVariant('Perubahan tersimpan di lokal; sinkronisasi cloud tertunda.'),
    'warning',
  );
  assert.equal(classifyNoticeVariant('Menunggu penetapan mapel oleh Admin'), 'warning');
  assert.equal(classifyNoticeVariant('Menyinkronkan 12 siswa ke cloud...'), 'info');
  assert.equal(classifyNoticeVariant('Penugasan diperbarui (3 mapel)'), 'success');
  assert.equal(classifyNoticeVariant('Data cloud berhasil disinkronkan.'), 'success');
});

test('enqueueNotification ignores blank messages, deduplicates identical active pop-ups, and enforces max cap', () => {
  const empty = enqueueNotification([], { variant: 'success', message: '   ' });
  assert.equal(empty.length, 0);

  let list = enqueueNotification(
    [],
    { variant: 'error', message: 'Total Bobot harus 100%.' },
    { id: 'n1', now: 1000 },
  );
  assert.equal(list.length, 1);
  assert.equal(list[0].title, 'Gagal');
  assert.equal(list[0].count, 1);

  list = enqueueNotification(
    list,
    { variant: 'success', message: 'Nilai berhasil disimpan.' },
    { id: 'n2', now: 1100 },
  );
  assert.equal(list.length, 2);
  assert.equal(list[0].id, 'n2');

  // Repeat identical error moves it to top and increments count
  list = enqueueNotification(
    list,
    { variant: 'error', message: 'Total Bobot harus 100%.' },
    { id: 'n3', now: 1200 },
  );
  assert.equal(list.length, 2);
  assert.equal(list[0].id, 'n1');
  assert.equal(list[0].count, 2);
  assert.equal(list[0].updatedAt, 1200);

  // Enforce maxItems = 4
  list = enqueueNotification(list, { variant: 'info', message: 'Pesan 3' }, { id: 'n4', now: 1300 });
  list = enqueueNotification(list, { variant: 'warning', message: 'Pesan 4' }, { id: 'n5', now: 1400 });
  list = enqueueNotification(list, { variant: 'success', message: 'Pesan 5' }, { id: 'n6', now: 1500 });
  assert.equal(list.length, 4);
  assert.equal(list[0].id, 'n6');

  const afterRemove = removeNotification(list, 'n5');
  assert.equal(afterRemove.length, 3);
  assert.equal(afterRemove.some((item) => item.id === 'n5'), false);
});

test('store helpers notify subscribers and support dismissal/clearing', () => {
  clearNotifications();
  let calls = 0;
  const unsubscribe = subscribeNotifications(() => {
    calls += 1;
  });

  const successId = notifySuccess('Berhasil menyimpan 10 nilai siswa.');
  const errorId = notifyError('Nilai SAS harus bilangan bulat 0–100.');
  const warnId = notifyWarning('Sinkronisasi cloud tertunda.');
  const routedId = notifyNotice('Gagal memuat ulang daftar guru dari Firestore.');

  assert.ok(successId);
  assert.ok(errorId);
  assert.ok(warnId);
  assert.ok(routedId);
  assert.equal(calls, 4);

  const snapshot = getNotificationsSnapshot();
  assert.equal(snapshot.length, 4);
  assert.equal(snapshot[0].variant, 'error');
  assert.equal(snapshot[1].variant, 'warning');
  assert.equal(snapshot[2].variant, 'error');
  assert.equal(snapshot[3].variant, 'success');

  if (errorId) dismissNotification(errorId);
  assert.equal(getNotificationsSnapshot().length, 3);

  clearNotifications();
  assert.equal(getNotificationsSnapshot().length, 0);
  unsubscribe();
});
