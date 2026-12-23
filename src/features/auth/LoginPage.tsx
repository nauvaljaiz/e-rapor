import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogIn,
  Mail,
  MailCheck,
  User as UserIcon,
  UserPlus,
} from 'lucide-react';
import { EASE_SMOOTH } from '../../shared/components/MotionPrimitives';
import { validateLoginForm } from '../../utils/authHelpers';
import { notifyError, notifySuccess } from '../../utils/notifications';
import { formatTeacherNameWithTitles } from '../../utils/teacherName';

export type LoginMode = 'signin' | 'signup' | 'reset';

interface LoginPageProps {
  modeGate: 'login' | 'verify-email';
  pendingEmail?: string | null;
  isAuthenticating: boolean;
  externalError?: string | null;
  onEmailSignIn: (email: string, password: string) => Promise<string | null>;
  onEmailSignUp: (displayName: string, email: string, password: string) => Promise<string | null>;
  onPasswordReset: (email: string) => Promise<string | null>;
  onGoogleSignIn: () => Promise<string | null>;
  onResendVerification?: () => Promise<string | null>;
  onCheckVerification?: () => Promise<string | null>;
  onSignOutPending?: () => Promise<void>;
}

function GoogleLogoSvg() {
  return (
    <svg className="w-[18px] h-[18px] shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

function BrandEmblemSvg() {
  return (
    <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M5.5 6.75C5.5 5.78 6.28 5 7.25 5H11.5V18.5H7.25C6.28 18.5 5.5 17.72 5.5 16.75V6.75Z"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <path
        d="M18.5 6.75C18.5 5.78 17.72 5 16.75 5H12.5V18.5H16.75C17.72 18.5 18.5 17.72 18.5 16.75V6.75Z"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="11.75" r="2.2" fill="currentColor" />
    </svg>
  );
}

function SkyCloudsBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden select-none"
    >
      {/* Daylight pale blue sky base */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, #8ECAF6 0%, #B4DDFB 28%, #D7EEFC 56%, #EEF7FD 78%, #F8FBFF 100%)',
        }}
      />

      {/* Soft sunlit atmospheric radiance behind card */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 72% 48% at 50% 42%, rgba(255, 255, 255, 0.58) 0%, rgba(255, 255, 255, 0) 72%)',
        }}
      />

      {/* Subtle concentric orbital arcs behind centered card (responsive scaling for phone, tablet & desktop) */}
      <svg
        className="absolute left-1/2 top-[54%] sm:top-[56%] -translate-x-1/2 -translate-y-1/2 w-[580px] h-[580px] sm:w-[880px] sm:h-[880px] lg:w-[1120px] lg:h-[1120px] max-w-none opacity-85"
        viewBox="0 0 1120 1120"
        fill="none"
      >
        <defs>
          <radialGradient id="arcFade" cx="50%" cy="50%" r="50%">
            <stop offset="35%" stopColor="#FFFFFF" stopOpacity="0.62" />
            <stop offset="85%" stopColor="#FFFFFF" stopOpacity="0.26" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="560" cy="560" r="320" stroke="url(#arcFade)" strokeWidth="1.25" />
        <circle cx="560" cy="560" r="440" stroke="url(#arcFade)" strokeWidth="1.15" />
        <circle cx="560" cy="560" r="550" stroke="url(#arcFade)" strokeWidth="1.0" />
      </svg>

      {/* Soft billowing cumulus cloud deck across lower viewport */}
      <svg
        className="absolute inset-x-0 bottom-0 w-full h-[44%] sm:h-[52%] lg:h-[58%] min-h-[260px] sm:min-h-[340px]"
        viewBox="0 0 1440 520"
        preserveAspectRatio="xMidYMax slice"
        fill="none"
      >
        <defs>
          <filter id="cloudSoft" x="-15%" y="-25%" width="130%" height="150%">
            <feGaussianBlur stdDeviation="24" />
          </filter>
          <filter id="cloudMist" x="-15%" y="-25%" width="130%" height="150%">
            <feGaussianBlur stdDeviation="40" />
          </filter>
          <linearGradient id="cloudLit" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.98" />
            <stop offset="68%" stopColor="#F5FAFF" stopOpacity="0.92" />
            <stop offset="100%" stopColor="#E4F1FC" stopOpacity="0.88" />
          </linearGradient>
          <linearGradient id="cloudShade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#EAF4FD" stopOpacity="0.82" />
            <stop offset="100%" stopColor="#D4E8FA" stopOpacity="0.72" />
          </linearGradient>
        </defs>

        {/* Far soft cloud mist */}
        <g filter="url(#cloudMist)" opacity="0.88">
          <ellipse cx="140" cy="360" rx="310" ry="145" fill="#FFFFFF" />
          <ellipse cx="480" cy="395" rx="340" ry="135" fill="#F2F8FE" />
          <ellipse cx="960" cy="385" rx="360" ry="145" fill="#F4F9FF" />
          <ellipse cx="1320" cy="350" rx="320" ry="150" fill="#FFFFFF" />
        </g>

        {/* Mid cumulus puffs with delicate sky-blue underside depth */}
        <g filter="url(#cloudSoft)">
          <ellipse cx="60" cy="325" rx="200" ry="118" fill="url(#cloudLit)" />
          <ellipse cx="265" cy="390" rx="235" ry="115" fill="url(#cloudShade)" />
          <ellipse cx="520" cy="435" rx="240" ry="112" fill="url(#cloudLit)" />
          <ellipse cx="775" cy="425" rx="275" ry="120" fill="url(#cloudShade)" />
          <ellipse cx="1075" cy="392" rx="260" ry="125" fill="url(#cloudLit)" />
          <ellipse cx="1340" cy="355" rx="235" ry="130" fill="url(#cloudLit)" />
        </g>

        {/* Foreground bright sunlit cloud ridge */}
        <g filter="url(#cloudSoft)" opacity="0.96">
          <ellipse cx="180" cy="470" rx="290" ry="110" fill="#FFFFFF" />
          <ellipse cx="560" cy="495" rx="330" ry="108" fill="#FFFFFF" />
          <ellipse cx="980" cy="485" rx="350" ry="112" fill="#FFFFFF" />
          <ellipse cx="1320" cy="465" rx="290" ry="115" fill="#FFFFFF" />
        </g>
      </svg>
    </div>
  );
}

export function LoginLoadingScreen() {
  return (
    <div className="relative min-h-screen min-h-[100dvh] w-full overflow-hidden flex flex-col">
      <SkyCloudsBackdrop />
      <header className="relative z-10 px-4 pt-4 sm:px-8 sm:pt-7">
        <div className="inline-flex items-center gap-2.5 min-h-[44px] sm:min-h-0">
          <span className="w-8 h-8 rounded-[10px] bg-slate-900 text-white flex items-center justify-center shadow-[0_4px_12px_rgba(15,23,42,0.2)]">
            <BrandEmblemSvg />
          </span>
          <span className="font-display text-base sm:text-[17px] font-bold tracking-tight text-slate-900">
            e-Rapor SD
          </span>
        </div>
      </header>
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 pb-10 sm:px-6 sm:pb-12">
        <div
          className="w-full max-w-[340px] sm:max-w-[380px] rounded-3xl sm:rounded-[28px] border border-white/90 px-6 py-8 sm:px-8 sm:py-9 text-center backdrop-blur-xl shadow-[0_28px_70px_-18px_rgba(14,116,190,0.22),0_4px_18px_rgba(15,23,42,0.06)]"
          style={{
            background:
              'linear-gradient(180deg, rgba(209,241,254,0.92) 0%, rgba(238,249,255,0.96) 38%, rgba(255,255,255,0.99) 100%)',
          }}
        >
          <div className="w-12 h-12 mx-auto rounded-2xl bg-white shadow-[0_8px_22px_-6px_rgba(15,23,42,0.12)] flex items-center justify-center text-slate-700">
            <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
          </div>
          <p className="mt-4 font-display text-base font-semibold text-slate-900">
            Memeriksa sesi akun...
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Menyiapkan ruang kerja e-Rapor SD Anda
          </p>
        </div>
      </main>
    </div>
  );
}

export const LoginPage: React.FC<LoginPageProps> = ({
  modeGate,
  pendingEmail,
  isAuthenticating,
  externalError,
  onEmailSignIn,
  onEmailSignUp,
  onPasswordReset,
  onGoogleSignIn,
  onResendVerification,
  onCheckVerification,
  onSignOutPending,
}) => {
  const [mode, setMode] = useState<LoginMode>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const busy = submitting || isAuthenticating;
  const activeError = localError || externalError || null;

  const showError = (msg: string) => {
    setLocalError(msg);
    notifyError(msg);
  };

  const showSuccess = (msg: string) => {
    setSuccessMessage(msg);
    notifySuccess(msg);
  };

  useEffect(() => {
    if (externalError) {
      notifyError(externalError);
    }
  }, [externalError]);

  useEffect(() => {
    setLocalError(null);
    if (modeGate === 'login') {
      setPassword('');
    }
  }, [modeGate]);

  const switchMode = (nextMode: LoginMode) => {
    setMode(nextMode);
    setLocalError(null);
    setSuccessMessage(null);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setLocalError(null);
    setSuccessMessage(null);

    const validation = validateLoginForm(email, password, mode, displayName);
    if (!validation.valid) {
      showError(validation.error || 'Periksa kembali data yang Anda masukkan.');
      return;
    }

    setSubmitting(true);
    try {
      const normalizedEmail = email.trim();
      if (mode === 'signin') {
        const err = await onEmailSignIn(normalizedEmail, password);
        if (err) showError(err);
      } else if (mode === 'signup') {
        const formattedName = formatTeacherNameWithTitles(displayName.trim());
        const err = await onEmailSignUp(formattedName, normalizedEmail, password);
        if (err) {
          showError(err);
        } else {
          showSuccess(
            'Akun berhasil dibuat. Periksa kotak masuk email Anda untuk verifikasi.',
          );
        }
      } else {
        const err = await onPasswordReset(normalizedEmail);
        if (err) {
          showError(err);
        } else {
          showSuccess(
            'Tautan reset kata sandi telah dikirim ke email Anda. Periksa kotak masuk atau folder spam.',
          );
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleClick = async () => {
    if (busy) return;
    setLocalError(null);
    setSuccessMessage(null);
    const err = await onGoogleSignIn();
    if (err) showError(err);
  };

  const handleResendClick = async () => {
    if (busy || !onResendVerification) return;
    setLocalError(null);
    setSuccessMessage(null);
    setSubmitting(true);
    try {
      const err = await onResendVerification();
      if (err) {
        showError(err);
      } else {
        showSuccess('Email verifikasi baru telah dikirim. Silakan cek kotak masuk Anda.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckVerifiedClick = async () => {
    if (busy || !onCheckVerification) return;
    setLocalError(null);
    setSuccessMessage(null);
    setSubmitting(true);
    try {
      const err = await onCheckVerification();
      if (err) showError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const headerTitle =
    modeGate === 'verify-email'
      ? 'Verifikasi Email Anda'
      : mode === 'signin'
        ? 'Masuk dengan Email'
        : mode === 'signup'
          ? 'Daftar Akun Guru'
          : 'Reset Kata Sandi';

  const headerSubtitle =
    modeGate === 'verify-email'
      ? `Kami telah mengirim tautan verifikasi ke ${pendingEmail || 'email Anda'}. Konfirmasi email untuk membuka ruang kerja sekolah.`
      : mode === 'signin'
        ? 'Kelola penilaian siswa, analisis capaian, dan rapor Kurikulum Merdeka dalam satu ruang kerja.'
        : mode === 'signup'
          ? 'Buat akun guru atau admin sekolah untuk menyinkronkan data nilai secara aman.'
          : 'Masukkan alamat email terdaftar untuk menerima tautan pemulihan kata sandi.';

  const TopIcon =
    modeGate === 'verify-email'
      ? MailCheck
      : mode === 'signin'
        ? LogIn
        : mode === 'signup'
          ? UserPlus
          : KeyRound;

  return (
    <div
      data-testid="login-page"
      className="relative min-h-screen min-h-[100dvh] w-full overflow-x-hidden flex flex-col"
    >
      <SkyCloudsBackdrop />

      {/* Top-Left Brand Lockup (compact & touch-friendly on phone & tablet) */}
      <header className="relative z-10 w-full px-4 pt-3.5 sm:px-8 sm:pt-7 flex items-center justify-between">
        <a
          href="/login"
          onClick={(e) => {
            e.preventDefault();
            if (modeGate === 'login') switchMode('signin');
          }}
          className="inline-flex items-center gap-2.5 min-h-[44px] lg:min-h-0 pr-2 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 rounded-lg"
        >
          <span className="w-8 h-8 sm:w-8 sm:h-8 rounded-[10px] bg-slate-900 text-white flex items-center justify-center shadow-[0_4px_12px_rgba(15,23,42,0.22)] group-hover:bg-slate-800 transition-colors shrink-0">
            <BrandEmblemSvg />
          </span>
          <span className="font-display text-base sm:text-[17px] font-bold tracking-tight text-slate-900 whitespace-nowrap">
            e-Rapor SD
          </span>
        </a>
      </header>

      {/* Centered Frosted Sky-Gradient Glass Card (tuned for Phone, Tablet & Desktop) */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 pt-2 pb-[max(1.75rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-10">
        <motion.section
          initial={{ opacity: 0, y: 14, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.3, ease: EASE_SMOOTH }}
          aria-labelledby="login-heading"
          className="w-full max-w-[392px] sm:max-w-[420px] rounded-3xl sm:rounded-[28px] border border-white/90 px-5 py-7 sm:px-8 sm:py-8 backdrop-blur-xl shadow-[0_24px_60px_-16px_rgba(14,116,190,0.22),0_4px_16px_rgba(15,23,42,0.06)]"
          style={{
            background:
              'linear-gradient(180deg, rgba(209,241,254,0.92) 0%, rgba(238,249,255,0.96) 34%, rgba(255,255,255,0.98) 68%, rgba(255,255,255,0.99) 100%)',
          }}
        >
          {/* Floating White Square Icon Badge */}
          <div className="w-12 h-12 sm:w-14 sm:h-14 mx-auto rounded-2xl bg-white border border-white shadow-[0_10px_26px_-6px_rgba(15,23,42,0.12),0_2px_6px_rgba(15,23,42,0.04)] flex items-center justify-center text-slate-800">
            <TopIcon className="w-5 h-5 sm:w-6 sm:h-6" strokeWidth={1.9} aria-hidden="true" />
          </div>

          {/* Title & Subtitle */}
          <div className="mt-4 sm:mt-5 text-center">
            <h1
              id="login-heading"
              className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900 text-balance"
            >
              {headerTitle}
            </h1>
            <p className="mt-1.5 sm:mt-2 text-[13px] sm:text-[13.5px] leading-relaxed text-slate-500 max-w-[290px] sm:max-w-[320px] mx-auto text-balance">
              {headerSubtitle}
            </p>
          </div>

          {/* Feedback Alert */}
          <AnimatePresence mode="wait">
            {activeError && (
              <motion.div
                key="auth-error"
                role="alert"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: EASE_SMOOTH }}
                className="mt-5 rounded-xl bg-rose-50/95 border border-rose-200/90 px-3.5 py-2.5 flex items-start gap-2.5 text-xs leading-relaxed text-rose-800"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" aria-hidden="true" />
                <span>{activeError}</span>
              </motion.div>
            )}
            {!activeError && successMessage && (
              <motion.div
                key="auth-success"
                role="status"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: EASE_SMOOTH }}
                className="mt-5 rounded-xl bg-emerald-50/95 border border-emerald-200/90 px-3.5 py-2.5 flex items-start gap-2.5 text-xs leading-relaxed text-emerald-800"
              >
                <CheckCircle2
                  className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600"
                  aria-hidden="true"
                />
                <span>{successMessage}</span>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={modeGate === 'verify-email' ? 'verify-email' : mode}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: EASE_SMOOTH }}
            >
              {modeGate === 'verify-email' ? (
            <div className="mt-5 sm:mt-6 space-y-3">
              <button
                type="button"
                onClick={() => void handleCheckVerifiedClick()}
                disabled={busy}
                className="w-full h-12 rounded-xl text-sm font-semibold text-white bg-gradient-to-b from-[#2B303C] to-[#13161E] hover:from-[#343A48] hover:to-[#181C26] shadow-[0_12px_24px_-8px_rgba(15,23,42,0.45)] disabled:opacity-60 flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>Saya Sudah Verifikasi</span>
              </button>

              <button
                type="button"
                onClick={() => void handleResendClick()}
                disabled={busy}
                className="w-full h-12 rounded-xl bg-white hover:bg-slate-50 border border-slate-200/90 shadow-[0_2px_10px_rgba(15,23,42,0.04)] text-sm font-medium text-slate-700 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
              >
                Kirim Ulang Email Verifikasi
              </button>

              <div className="pt-1 text-center">
                <button
                  type="button"
                  onClick={() => void onSignOutPending?.()}
                  disabled={busy}
                  className="min-h-[44px] lg:min-h-0 inline-flex items-center justify-center text-xs font-medium text-slate-500 hover:text-slate-800 px-3 rounded-lg"
                >
                  Keluar dan ganti akun lain
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Email & Password Form (16px on mobile/tablet to prevent browser auto-zoom) */}
              <form onSubmit={handleSubmit} noValidate className="mt-5 sm:mt-6 space-y-2.5 sm:space-y-3">
                {mode === 'signup' && (
                  <div>
                    <label htmlFor="login-fullname" className="sr-only">
                      Nama Lengkap
                    </label>
                    <div className="h-12 px-3.5 rounded-xl bg-[#EFF2F6] hover:bg-[#E9EDF2] focus-within:bg-white border border-slate-200/80 focus-within:border-sky-600/70 focus-within:ring-2 focus-within:ring-sky-500/20 flex items-center gap-2.5 transition-colors">
                      <UserIcon className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                      <input
                        id="login-fullname"
                        type="text"
                        autoComplete="name"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        onBlur={() =>
                          setDisplayName((prev) =>
                            prev.trim() ? formatTeacherNameWithTitles(prev) : prev,
                          )
                        }
                        placeholder="Nama Lengkap & Gelar"
                        disabled={busy}
                        className="w-full bg-transparent text-base lg:text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label htmlFor="login-email" className="sr-only">
                    Email
                  </label>
                  <div className="h-12 px-3.5 rounded-xl bg-[#EFF2F6] hover:bg-[#E9EDF2] focus-within:bg-white border border-slate-200/80 focus-within:border-sky-600/70 focus-within:ring-2 focus-within:ring-sky-500/20 flex items-center gap-2.5 transition-colors">
                    <Mail className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                    <input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      inputMode="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Email"
                      disabled={busy}
                      className="w-full bg-transparent text-base lg:text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none"
                    />
                  </div>
                </div>

                {mode !== 'reset' && (
                  <div>
                    <label htmlFor="login-password" className="sr-only">
                      Kata Sandi
                    </label>
                    <div className="h-12 pl-3.5 pr-1 rounded-xl bg-[#EFF2F6] hover:bg-[#E9EDF2] focus-within:bg-white border border-slate-200/80 focus-within:border-sky-600/70 focus-within:ring-2 focus-within:ring-sky-500/20 flex items-center gap-2.5 transition-colors">
                      <Lock className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Kata sandi"
                        disabled={busy}
                        className="w-full bg-transparent text-base lg:text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                        className="w-11 h-11 lg:w-9 lg:h-9 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 shrink-0"
                      >
                        {showPassword ? (
                          <Eye className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <EyeOff className="w-4 h-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {mode === 'signin' && (
                  <div className="flex justify-end -my-1">
                    <button
                      type="button"
                      onClick={() => switchMode('reset')}
                      className="min-h-[36px] inline-flex items-center text-xs font-medium text-slate-600 hover:text-slate-900 px-2 -mr-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 cursor-pointer"
                    >
                      Lupa kata sandi?
                    </button>
                  </div>
                )}

                <div className={mode === 'signup' ? 'pt-2.5' : 'pt-1'}>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full h-12 rounded-xl text-sm font-semibold text-white bg-gradient-to-b from-[#2B303C] to-[#13161E] hover:from-[#343A48] hover:to-[#181C26] shadow-[0_12px_24px_-8px_rgba(15,23,42,0.45)] disabled:opacity-60 flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
                  >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                    <span>
                      {mode === 'signin'
                        ? 'Masuk'
                        : mode === 'signup'
                          ? 'Daftar Akun'
                          : 'Kirim Tautan Reset'}
                    </span>
                  </button>
                </div>
              </form>

              {mode === 'reset' ? (
                <div className="mt-4 sm:mt-5 text-center">
                  <button
                    type="button"
                    onClick={() => switchMode('signin')}
                    className="min-h-[44px] lg:min-h-0 inline-flex items-center justify-center text-xs font-medium text-slate-600 hover:text-slate-900 px-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
                  >
                    Kembali ke halaman masuk
                  </button>
                </div>
              ) : (
                <>
                  {/* Crisp Divider */}
                  <div className="my-4 sm:my-5 flex items-center gap-3">
                    <div className="flex-1 border-b border-slate-200" />
                    <span className="text-xs text-slate-500 whitespace-nowrap">
                      {mode === 'signup' ? 'Atau daftar dengan' : 'Atau masuk dengan'}
                    </span>
                    <div className="flex-1 border-b border-slate-200" />
                  </div>

                  {/* Working Google Auth Provider Button (uniform 48px height across all breakpoints) */}
                  <button
                    type="button"
                    onClick={() => void handleGoogleClick()}
                    disabled={busy}
                    className="w-full h-12 rounded-xl bg-white hover:bg-slate-50 border border-slate-200/90 shadow-[0_2px_10px_rgba(15,23,42,0.04)] flex items-center justify-center gap-2.5 text-sm font-medium text-slate-700 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 cursor-pointer"
                  >
                    {isAuthenticating && !submitting ? (
                      <Loader2 className="w-4 h-4 animate-spin text-slate-500" aria-hidden="true" />
                    ) : (
                      <GoogleLogoSvg />
                    )}
                    <span>Lanjutkan dengan Google</span>
                  </button>

                  {/* Clean Toggle Between Sign In and Sign Up */}
                  <p className="mt-4 text-center text-xs text-slate-600 flex items-center justify-center gap-1 flex-wrap">
                    {mode === 'signin' ? (
                      <>
                        <span>Belum punya akun?</span>
                        <button
                          type="button"
                          onClick={() => switchMode('signup')}
                          className="min-h-[36px] inline-flex items-center font-semibold text-slate-900 hover:text-sky-800 underline-offset-2 hover:underline px-2 -my-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 rounded-lg cursor-pointer"
                        >
                          Daftar sekarang
                        </button>
                      </>
                    ) : (
                      <>
                        <span>Sudah punya akun?</span>
                        <button
                          type="button"
                          onClick={() => switchMode('signin')}
                          className="min-h-[36px] inline-flex items-center font-semibold text-slate-900 hover:text-sky-800 underline-offset-2 hover:underline px-2 -my-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 rounded-lg cursor-pointer"
                        >
                          Masuk di sini
                        </button>
                      </>
                    )}
                  </p>
                </>
              )}
            </>
              )}
            </motion.div>
          </AnimatePresence>
        </motion.section>
      </main>
    </div>
  );
};
