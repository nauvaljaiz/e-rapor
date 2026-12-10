import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mapFirebaseAuthError,
  resolveAuthGateState,
  resolveAuthRedirectPath,
  validateLoginForm,
} from './authHelpers';

test('resolveAuthGateState gates unauthenticated and unverified users cleanly', () => {
  assert.equal(
    resolveAuthGateState({ authReady: false, hasUser: false, emailVerified: false }),
    'loading',
  );
  assert.equal(
    resolveAuthGateState({ authReady: true, hasUser: false, emailVerified: false }),
    'login',
  );
  assert.equal(
    resolveAuthGateState({ authReady: true, hasUser: true, emailVerified: false }),
    'verify-email',
  );
  assert.equal(
    resolveAuthGateState({ authReady: true, hasUser: true, emailVerified: true }),
    'authenticated',
  );
});

test('resolveAuthRedirectPath automatically redirects unauthenticated users to /login and signed-in users back to /', () => {
  assert.equal(resolveAuthRedirectPath('loading', '/'), null);
  assert.equal(resolveAuthRedirectPath('login', '/'), '/login');
  assert.equal(resolveAuthRedirectPath('login', '/analytics'), '/login');
  assert.equal(resolveAuthRedirectPath('login', '/login'), null);
  assert.equal(resolveAuthRedirectPath('verify-email', '/'), '/login');
  assert.equal(resolveAuthRedirectPath('verify-email', '/login'), null);
  assert.equal(resolveAuthRedirectPath('authenticated', '/login'), '/');
  assert.equal(resolveAuthRedirectPath('authenticated', '/login/'), '/');
  assert.equal(resolveAuthRedirectPath('authenticated', '/'), null);
});

test('validateLoginForm validates signin, signup, and reset forms cleanly', () => {
  assert.equal(validateLoginForm('', '123456', 'signin').valid, false);
  assert.equal(validateLoginForm('bukan-email', '123456', 'signin').valid, false);
  assert.equal(validateLoginForm('guru@sdn.sch.id', '', 'signin').valid, false);
  assert.equal(validateLoginForm('guru@sdn.sch.id', 'secret123', 'signin').valid, true);

  assert.equal(validateLoginForm('guru@sdn.sch.id', '12345', 'signup', 'Budi Santoso').valid, false);
  assert.equal(validateLoginForm('guru@sdn.sch.id', '123456', 'signup', '').valid, false);
  assert.equal(validateLoginForm('guru@sdn.sch.id', '123456', 'signup', 'Budi Santoso').valid, true);

  assert.equal(validateLoginForm('guru@sdn.sch.id', '', 'reset').valid, true);
  assert.equal(validateLoginForm('', '', 'reset').valid, false);
});

test('mapFirebaseAuthError returns readable Indonesian messages', () => {
  assert.match(mapFirebaseAuthError({ code: 'auth/invalid-credential' }), /tidak sesuai/i);
  assert.match(mapFirebaseAuthError({ code: 'auth/operation-not-allowed' }), /Google/i);
  assert.match(mapFirebaseAuthError({ code: 'auth/popup-blocked' }), /Pop-up/i);
  assert.equal(mapFirebaseAuthError({ code: 'auth/cancelled-popup-request' }), '');
});
