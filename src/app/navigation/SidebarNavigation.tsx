import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  CalendarCheck2,
  ChevronDown,
  ChevronRight,
  Database,
  FileText,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  X,
} from 'lucide-react';
import { APP_CONFIG } from '../configuration/appConfig';
import {
  getNavigationForUser,
  isNavChildActive,
  isNavModuleActive,
  type NavIconName,
  type NavModuleItem,
} from './navigationConfig';
import type { UserAccessProfile } from '../../core/authorization/roleAccess';
import { formatRombelRangeLabel } from '../../utils/grading';
import type { RombelId, Semester } from '../../types/rapor';

const NAV_ICON_MAP: Record<NavIconName, React.ComponentType<{ className?: string }>> = {
  LayoutDashboard,
  Database,
  BookOpen,
  CalendarCheck2,
  FileText,
  BarChart3,
  Settings,
  Building2: Database,
  Users: Database,
  UserCheck: Database,
  GraduationCap: Database,
  Landmark: Database,
  UsersRound: Database,
  Layers: Database,
  Briefcase: Database,
  CalendarDays: CalendarCheck2,
  Trophy: Database,
  Activity: BarChart3,
  ShieldCheck: Settings,
  FileSpreadsheet: FileText,
  ClipboardList: BookOpen,
  SlidersHorizontal: Settings,
  ShieldAlert: Settings,
};

interface SidebarNavigationProps {
  currentPathname: string;
  userAccessProfile: UserAccessProfile;
  schoolName: string;
  academicYear: string;
  selectedSemester: Semester;
  schoolRombels: RombelId[];
  studentCount: number;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onNavigate: (path: string) => void;
  mobile?: boolean;
  onCloseMobile?: () => void;
}

function loadExpandedGroups(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(APP_CONFIG.sidebarExpandedGroupsStorageKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed as Record<string, boolean>;
    }
  } catch {
    // ignore storage errors
  }
  return { academics: true, school_data: false, settings: false };
}

export const SidebarNavigation: React.FC<SidebarNavigationProps> = ({
  currentPathname,
  userAccessProfile,
  schoolName,
  academicYear,
  selectedSemester,
  schoolRombels,
  studentCount,
  collapsed,
  onToggleCollapse,
  onNavigate,
  mobile = false,
  onCloseMobile,
}) => {
  const navModules = useMemo(
    () => getNavigationForUser(userAccessProfile),
    [userAccessProfile],
  );

  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(loadExpandedGroups);

  // Auto-expand the active parent module whenever route changes
  useEffect(() => {
    const activeParent = navModules.find(
      (mod) => mod.children && isNavModuleActive(mod, currentPathname),
    );
    if (activeParent && !expandedGroups[activeParent.id]) {
      setExpandedGroups((prev) => {
        const next = { ...prev, [activeParent.id]: true };
        try {
          localStorage.setItem(APP_CONFIG.sidebarExpandedGroupsStorageKey, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPathname, navModules]);

  const toggleGroup = (id: string) => {
    setExpandedGroups((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        localStorage.setItem(APP_CONFIG.sidebarExpandedGroupsStorageKey, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleModuleClick = (item: NavModuleItem) => {
    const hasChildren = Boolean(item.children && item.children.length > 0);
    if (!hasChildren) {
      onNavigate(item.path);
      onCloseMobile?.();
      return;
    }
    if (!mobile && collapsed) {
      onNavigate(item.path);
      return;
    }
    toggleGroup(item.id);
  };

  const isCompact = !mobile && collapsed;

  return (
    <div className="flex flex-col h-full bg-white text-slate-700 select-none">
      {/* Brand header */}
      <div
        className={`h-14 border-b border-slate-200/80 flex items-center shrink-0 ${
          isCompact ? 'justify-center px-2' : 'justify-between px-4 gap-2'
        }`}
      >
        <a
          href="/dashboard"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('/dashboard');
            onCloseMobile?.();
          }}
          title={APP_CONFIG.name}
          className="inline-flex items-center gap-2.5 min-w-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700"
        >
          <span className="w-7 h-7 rounded-lg bg-sky-900 text-white inline-flex items-center justify-center shrink-0">
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="w-3.5 h-3.5">
              <path
                d="M4.5 6.25C4.5 5.28 5.28 4.5 6.25 4.5H11V19.5H6.25C5.28 19.5 4.5 18.72 4.5 17.75V6.25Z"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinejoin="round"
              />
              <path
                d="M19.5 6.25C19.5 5.28 18.72 4.5 17.75 4.5H13V19.5H17.75C18.72 19.5 19.5 18.72 19.5 17.75V6.25Z"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinejoin="round"
              />
              <path
                d="M15.25 9.25H17.25M15.25 12.75H17.25"
                stroke="#7dd3fc"
                strokeWidth="1.75"
                strokeLinecap="round"
              />
            </svg>
          </span>
          {!isCompact && (
            <span className="font-display text-[15px] font-bold tracking-tight text-slate-900 truncate">
              {APP_CONFIG.name}
            </span>
          )}
        </a>

        {mobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Tutup menu navigasi"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        ) : (
          !isCompact && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title="Ciutkan sidebar"
              aria-label="Ciutkan sidebar"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
            >
              <PanelLeftClose className="w-4 h-4" aria-hidden="true" />
            </button>
          )
        )}
      </div>

      {/* School context summary (expanded only) */}
      {!isCompact && (
        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/50 shrink-0">
          <div className="text-xs font-semibold text-slate-900 truncate" title={schoolName}>
            {schoolName}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500 tabular-nums">
            <span>TA {academicYear}</span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span>Sem {selectedSemester}</span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span>{formatRombelRangeLabel(schoolRombels)}</span>
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-sky-50 text-sky-900 font-medium">
              {userAccessProfile.roleLabel}
            </span>
            {userAccessProfile.isAdmin && (
              <span className="text-slate-400 tabular-nums">{studentCount} siswa</span>
            )}
          </div>
        </div>
      )}

      {/* Navigation tree */}
      <nav
        aria-label={mobile ? 'Navigasi Mobile' : 'Navigasi Utama'}
        className={`flex-1 overflow-y-auto py-3 space-y-1 ${isCompact ? 'px-2' : 'px-2.5'}`}
      >
        {navModules.map((item) => {
          const Icon = NAV_ICON_MAP[item.icon] || LayoutDashboard;
          const hasChildren = Boolean(item.children && item.children.length > 0);
          const moduleActive = isNavModuleActive(item, currentPathname);
          const isOpen = !isCompact && Boolean(expandedGroups[item.id]);

          return (
            <div key={item.id} className="space-y-0.5">
              <button
                type="button"
                title={isCompact ? item.label : undefined}
                aria-expanded={hasChildren && !isCompact ? isOpen : undefined}
                onClick={() => handleModuleClick(item)}
                className={`w-full flex items-center rounded-lg text-[13px] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 ${
                  isCompact ? 'justify-center h-10 px-2' : 'gap-2.5 px-2.5 py-2'
                } ${
                  moduleActive && !hasChildren
                    ? 'bg-sky-50 text-sky-900 font-semibold border border-sky-200/80'
                    : moduleActive
                      ? 'bg-slate-100/90 text-sky-900 font-semibold border border-transparent'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 font-medium border border-transparent'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    moduleActive ? 'text-sky-800' : 'text-slate-400'
                  }`}
                />
                {!isCompact && (
                  <>
                    <span className="flex-1 text-left truncate">{item.label}</span>
                    {hasChildren &&
                      (isOpen ? (
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                      ))}
                  </>
                )}
              </button>

              {hasChildren && isOpen && (
                <div className="ml-4 pl-2.5 border-l border-slate-200/90 space-y-0.5 py-0.5">
                  {item.children!.map((child) => {
                    const childActive = isNavChildActive(child, currentPathname);
                    return (
                      <button
                        key={child.id}
                        type="button"
                        onClick={() => {
                          onNavigate(child.path);
                          onCloseMobile?.();
                        }}
                        className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 ${
                          childActive
                            ? 'bg-sky-50 text-sky-900 font-semibold border border-sky-200/70'
                            : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 font-medium border border-transparent'
                        }`}
                      >
                        <span className="truncate">{child.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Expand button when collapsed */}
      {isCompact && (
        <div className="p-2 border-t border-slate-200/80 flex justify-center shrink-0">
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Perluas sidebar"
            aria-label="Perluas sidebar"
            className="w-10 h-10 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
          >
            <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
};
