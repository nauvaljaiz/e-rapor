import { useEffect } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { RouterProvider, useAppRouter } from './app/routing/RouterContext';
import { WorkspaceProvider, useWorkspace } from './app/providers/WorkspaceContext';
import { AppShellLayout } from './app/layouts/AppShellLayout';
import { AppRoutes } from './app/routing/AppRoutes';
import { resolveAuthRedirectPath } from './core/auth';
import {
  EASE_SMOOTH,
  ErrorBoundary,
  GlobalTooltipEnhancer,
  NotificationViewport,
  SelectDropdownEnhancer,
} from './shared/components';
import { LoginLoadingScreen, LoginPage } from './features/auth/LoginPage';
import { TeacherAssistantChat } from './features/assistant/TeacherAssistantChat';
import type { AssistantContext } from './utils/assistantKnowledge';

function AuthGateApp() {
  const { pathname, navigate } = useAppRouter();
  const {
    workspace,
    selectedRombel,
    selectedSubjectId,
    selectedSemester,
    user,
    isAuthenticating,
    authGateState,
    visibleSubjects,
    handleEmailSignIn,
    handleEmailSignUp,
    handlePasswordReset,
    handleGoogleSignInForLogin,
    handleResendVerification,
    handleCheckVerification,
    handleSignOutOnly,
  } = useWorkspace();

  useEffect(() => {
    const targetPath = resolveAuthRedirectPath(authGateState, pathname);
    if (targetPath) {
      navigate(targetPath === '/' ? '/dashboard' : targetPath, { replace: true });
    }
  }, [authGateState, pathname, navigate]);

  const unauthAssistantContext: AssistantContext = {
    screen: authGateState === 'verify-email' ? 'verify-email' : 'login',
    role: 'guest',
    schoolName: workspace.school.schoolName,
    selectedRombel: selectedRombel || undefined,
    selectedSubjectName:
      visibleSubjects.find((s) => s.id === selectedSubjectId)?.name || undefined,
    selectedSemester,
    studentCount: workspace.students.length,
    subjectCount: visibleSubjects.length,
  };

  const authViewKey =
    authGateState === 'loading'
      ? 'gate-loading'
      : authGateState === 'authenticated'
        ? 'gate-authenticated'
        : 'gate-login';

  return (
    <AnimatePresence mode="wait" initial={false}>
      {authGateState === 'loading' ? (
        <motion.div
          key={authViewKey}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: EASE_SMOOTH }}
        >
          <LoginLoadingScreen />
        </motion.div>
      ) : authGateState === 'login' || authGateState === 'verify-email' ? (
        <motion.div
          key={authViewKey}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2, ease: EASE_SMOOTH }}
        >
          <LoginPage
            modeGate={authGateState}
            pendingEmail={user?.email}
            isAuthenticating={isAuthenticating}
            onEmailSignIn={handleEmailSignIn}
            onEmailSignUp={handleEmailSignUp}
            onPasswordReset={handlePasswordReset}
            onGoogleSignIn={handleGoogleSignInForLogin}
            onResendVerification={handleResendVerification}
            onCheckVerification={handleCheckVerification}
            onSignOutPending={handleSignOutOnly}
          />
          <TeacherAssistantChat context={unauthAssistantContext} />
        </motion.div>
      ) : (
        <motion.div
          key={authViewKey}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: EASE_SMOOTH }}
        >
          <AppShellLayout>
            <AppRoutes />
          </AppShellLayout>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function AppWithProviders() {
  const { navigate } = useAppRouter();
  return (
    <WorkspaceProvider onFirstTimeAdminSetup={() => navigate('/akademik/mata-pelajaran')}>
      <AuthGateApp />
    </WorkspaceProvider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <RouterProvider>
          <AppWithProviders />
        </RouterProvider>
        <NotificationViewport />
        <SelectDropdownEnhancer />
        <GlobalTooltipEnhancer />
      </MotionConfig>
    </ErrorBoundary>
  );
}
