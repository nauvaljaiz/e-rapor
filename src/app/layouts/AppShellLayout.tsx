import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronRight, LogOut, Menu, RefreshCw } from 'lucide-react';
import { APP_CONFIG } from '../configuration/appConfig';
import { useWorkspace } from '../providers/WorkspaceContext';
import { useAppRouter } from '../routing/RouterContext';
import { ASSISTANT_TAB_TO_PATH } from '../routing/routeRegistry';
import { SidebarNavigation } from '../navigation/SidebarNavigation';
import { EASE_SMOOTH } from '../../shared/components';
import { TeacherAssistantChat } from '../../features/assistant/TeacherAssistantChat';
import type { AssistantContext, AssistantTabId } from '../../utils/assistantKnowledge';

function loadSidebarCollapsed(): boolean {
  try {
    return localStorage.getItem(APP_CONFIG.sidebarCollapsedStorageKey) === '1';
  } catch {
    return false;
  }
}

export const AppShellLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    workspace,
    schoolRombels,
    selectedRombel,
    selectedSubjectId,
    selectedSemester,
    user,
    currentMember,
    verifiedAdmin,
    authGateState,
    isAuthenticating,
    isSyncingCloud,
    visibleSubjects,
    userAccessProfile,
    handleManualCloudSync,
    handleGoogleAuth,
  } = useWorkspace();
  const { pathname, matched, navigate } = useAppRouter();

  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(loadSidebarCollapsed);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const toggleSidebarCollapse = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(APP_CONFIG.sidebarCollapsedStorageKey, next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileMenuOpen]);

  const userInitials = (() => {
    const raw = (currentMember?.displayName || user?.displayName || user?.email || 'GR').trim();
    const parts = raw.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return raw.slice(0, 2).toUpperCase();
  })();

  const userShortName =
    currentMember?.displayName?.split(' ')[0] ||
    user?.displayName?.split(' ')[0] ||
    'Guru';

  const assistantContext: AssistantContext = {
    screen: 'workspace',
    activeTab: matched.route?.assistantTab || 'gradebook',
    role: verifiedAdmin ? 'admin' : 'teacher',
    userName: currentMember?.displayName || user?.displayName || undefined,
    schoolName: workspace.school.schoolName,
    selectedRombel: selectedRombel || undefined,
    selectedSubjectName:
      visibleSubjects.find((s) => s.id === selectedSubjectId)?.name || undefined,
    selectedSemester,
    studentCount: workspace.students.length,
    subjectCount: visibleSubjects.length,
    userId: authGateState === 'authenticated' ? user?.uid : undefined,
  };

  const handleAssistantNavigateTab = (targetTab: AssistantTabId) => {
    const targetPath = ASSISTANT_TAB_TO_PATH[targetTab] || '/dashboard';
    navigate(targetPath);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Persistent Collapsible Desktop Sidebar (lg+) */}
      <aside
        className={`no-print hidden lg:flex flex-col shrink-0 border-r border-slate-200/80 bg-white sticky top-0 z-40 h-screen transition-[width] duration-200 ease-out ${
          sidebarCollapsed ? 'w-[68px]' : 'w-[252px]'
        }`}
      >
        <SidebarNavigation
          currentPathname={pathname}
          userAccessProfile={userAccessProfile}
          schoolName={workspace.school.schoolName}
          academicYear={workspace.school.academicYear}
          selectedSemester={selectedSemester}
          schoolRombels={schoolRombels}
          studentCount={workspace.students.length}
          collapsed={sidebarCollapsed}
          onToggleCollapse={toggleSidebarCollapse}
          onNavigate={navigate}
        />
      </aside>

      {/* Responsive Mobile & Tablet Drawer (< lg) */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="no-print lg:hidden fixed inset-0 z-50 flex">
            <motion.div
              key="mobile-drawer-panel"
              id="mobile-hamburger-menu"
              data-testid="mobile-hamburger-menu"
              initial={{ x: -280, opacity: 0.9 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -280, opacity: 0.9 }}
              transition={{ duration: 0.2, ease: EASE_SMOOTH }}
              className="w-[276px] max-w-[85vw] h-full bg-white border-r border-slate-200 shadow-xl z-10 flex flex-col"
            >
              <SidebarNavigation
                currentPathname={pathname}
                userAccessProfile={userAccessProfile}
                schoolName={workspace.school.schoolName}
                academicYear={workspace.school.academicYear}
                selectedSemester={selectedSemester}
                schoolRombels={schoolRombels}
                studentCount={workspace.students.length}
                collapsed={false}
                onToggleCollapse={() => {}}
                onNavigate={navigate}
                mobile
                onCloseMobile={() => setMobileMenuOpen(false)}
              />
            </motion.div>
            <motion.div
              key="mobile-drawer-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16, ease: EASE_SMOOTH }}
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
              className="flex-1 bg-slate-900/35 backdrop-blur-[1px]"
            />
          </div>
        )}
      </AnimatePresence>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        {/* Clean Contextual Top Bar */}
        <header className="no-print sticky top-0 z-40 h-14 bg-white/95 backdrop-blur-sm border-b border-slate-200/80 px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label={mobileMenuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-hamburger-menu"
              data-testid="hamburger-menu-button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200/80 bg-white text-slate-700 hover:text-slate-900 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 shrink-0 cursor-pointer"
            >
              <Menu className="w-4 h-4" aria-hidden="true" />
            </button>

            {/* Breadcrumb Navigation */}
            <nav aria-label="Breadcrumb" className="min-w-0 flex items-center gap-1.5 text-xs">
              {matched.breadcrumbs.map((crumb, idx) => {
                const isLast = idx === matched.breadcrumbs.length - 1;
                return (
                  <React.Fragment key={`${crumb.label}-${idx}`}>
                    {idx > 0 && (
                      <ChevronRight
                        className="w-3.5 h-3.5 text-slate-300 shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    {crumb.path && !isLast ? (
                      <button
                        type="button"
                        onClick={() => navigate(crumb.path!)}
                        className="text-slate-500 hover:text-sky-900 font-medium truncate transition-colors cursor-pointer"
                      >
                        {crumb.label}
                      </button>
                    ) : (
                      <span
                        className={`truncate ${
                          isLast ? 'text-slate-900 font-semibold' : 'text-slate-500 font-medium'
                        }`}
                      >
                        {crumb.label}
                      </span>
                    )}
                  </React.Fragment>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {user && user.emailVerified && (
              <button
                type="button"
                onClick={() => void handleManualCloudSync()}
                disabled={isSyncingCloud}
                className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 sm:px-3 py-1.5 text-xs font-medium text-sky-900 bg-white border border-slate-200 rounded-lg hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isSyncingCloud ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">
                  {isSyncingCloud ? 'Menyinkronkan...' : 'Sinkronkan Cloud'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleGoogleAuth()}
              disabled={isAuthenticating}
              className="inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 disabled:opacity-60"
            >
              <span className="w-6 h-6 rounded-md bg-sky-900 text-white text-[10px] font-semibold inline-flex items-center justify-center shrink-0">
                {userInitials}
              </span>
              <span className="hidden md:inline">Keluar ({userShortName})</span>
              <LogOut className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Main Workspace Canvas */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-5 sm:py-6">
          {children}
        </main>
      </div>

      <TeacherAssistantChat
        context={assistantContext}
        onNavigateTab={handleAssistantNavigateTab}
      />
    </div>
  );
};
