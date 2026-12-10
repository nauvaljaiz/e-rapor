export type AuthGateState = 'loading' | 'login' | 'verify-email' | 'authenticated';

export interface AuthGateInput {
  authReady: boolean;
  hasUser: boolean;
  emailVerified: boolean;
}

/**
 * Determines which screen the application should render based on Firebase auth state.
 * Unauthenticated users are always gated to the login page; email/password users who
 * have not yet verified their email are prompted inside the login experience.
 */
export function resolveAuthGateState(input: AuthGateInput): AuthGateState {
  if (!input.authReady) return 'loading';
  if (!input.hasUser) return 'login';
  if (!input.emailVerified) return 'verify-email';
  return 'authenticated';
}

/**
 * Resolves the target browser pathname when syncing auth state with the URL.
 * Returns null if the current pathname already matches the expected route.
 */
export function resolveAuthRedirectPath(
  gateState: AuthGateState,
  currentPathname: string,
): string | null {
  if (gateState === 'loading') return null;

  const normalizedPath = currentPathname.replace(/\/+$/, '') || '/';
  const isLoginPath = normalizedPath === '/login';

  if (gateState === 'login' || gateState === 'verify-email') {
    return isLoginPath ? null : '/login';
  }

  // Authenticated & verified user should leave /login and return to workspace root
  return isLoginPath ? '/' : null;
}

export interface EmailPasswordValidationResult {
  valid: boolean;
  error?: string;
}

const SIMPLE_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateLoginForm(
  email: string,
  password: string,
  mode: 'signin' | 'signup' | 'reset',
  displayName = '',
): EmailPasswordValidationResult {
  const trimmedEmail = email.trim();
  if (!trimmedEmail) {
    return { valid: false, error: 'Masukkan alamat email Anda terlebih dahulu.' };
  }
  if (!SIMPLE_EMAIL_REGEX.test(trimmedEmail)) {
    return { valid: false, error: 'Format alamat email belum valid.' };
  }
  if (mode === 'reset') {
    return { valid: true };
  }
  if (mode === 'signup' && displayName.trim().length < 2) {
    return { valid: false, error: 'Masukkan nama lengkap Anda (minimal 2 karakter).' };
  }
  if (!password) {
    return { valid: false, error: 'Masukkan kata sandi Anda terlebih dahulu.' };
  }
  if (mode === 'signup' && password.length < 6) {
    return { valid: false, error: 'Kata sandi minimal terdiri dari 6 karakter.' };
  }
  return { valid: true };
}

export function mapFirebaseAuthError(error: unknown): string {
  const code = (error as { code?: string })?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email atau kata sandi tidak sesuai. Periksa kembali atau masuk dengan Google.';
    case 'auth/invalid-email':
      return 'Format alamat email tidak valid.';
    case 'auth/email-already-in-use':
      return 'Email ini sudah terdaftar. Silakan masuk atau gunakan Lupa kata sandi.';
    case 'auth/weak-password':
      return 'Kata sandi terlalu lemah. Gunakan minimal 6 karakter.';
    case 'auth/too-many-requests':
      return 'Terlalu banyak percobaan login. Mohon tunggu beberapa saat lalu coba lagi.';
    case 'auth/operation-not-allowed':
      return 'Login email & kata sandi belum diaktifkan di server. Silakan masuk dengan Google.';
    case 'auth/popup-closed-by-user':
      return 'Jendela login Google ditutup sebelum selesai.';
    case 'auth/cancelled-popup-request':
      return '';
    case 'auth/popup-blocked':
      return 'Pop-up login terblokir oleh browser. Izinkan pop-up lalu coba lagi.';
    case 'auth/network-request-failed':
      return 'Gagal terhubung ke jaringan. Periksa koneksi internet Anda.';
    case 'auth/user-disabled':
      return 'Akun ini telah dinonaktifkan oleh administrator sekolah.';
    default:
      return 'Proses masuk tidak dapat diselesaikan. Silakan coba kembali.';
  }
}
