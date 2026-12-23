import type { AttendanceAccessContext } from '../../utils/attendanceAccess';
import {
  canAccessClassesPage,
  getHomeroomRombelsForUser,
  getTeacherSchedulesForUser,
} from '../../utils/attendanceAccess';
import type { RombelId } from '../../types/rapor';

export type UserAccessRole = 'guest' | 'admin' | 'homeroom_teacher' | 'subject_teacher';

export type RoutePermission =
  | 'public'
  | 'authenticated'
  | 'classes_access'
  | 'admin_only';

export interface UserAccessProfile {
  role: UserAccessRole;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isHomeroomTeacher: boolean;
  hasTeachingSchedules: boolean;
  canOpenClasses: boolean;
  homeroomRombels: RombelId[];
  roleLabel: string;
}

export function resolveUserAccessProfile(params: {
  isAuthenticated: boolean;
  isAdmin: boolean;
  attendanceAccessCtx: AttendanceAccessContext;
}): UserAccessProfile {
  const { isAuthenticated, isAdmin, attendanceAccessCtx } = params;

  if (!isAuthenticated) {
    return {
      role: 'guest',
      isAuthenticated: false,
      isAdmin: false,
      isHomeroomTeacher: false,
      hasTeachingSchedules: false,
      canOpenClasses: false,
      homeroomRombels: [],
      roleLabel: 'Tamu',
    };
  }

  if (isAdmin) {
    return {
      role: 'admin',
      isAuthenticated: true,
      isAdmin: true,
      isHomeroomTeacher: false,
      hasTeachingSchedules: true,
      canOpenClasses: true,
      homeroomRombels: [],
      roleLabel: 'Admin Sekolah',
    };
  }

  const homeroomRombels = getHomeroomRombelsForUser(attendanceAccessCtx);
  const isHomeroomTeacher = homeroomRombels.length > 0;
  const hasTeachingSchedules = getTeacherSchedulesForUser(attendanceAccessCtx).length > 0;
  const canOpenClasses = canAccessClassesPage(attendanceAccessCtx);

  if (isHomeroomTeacher) {
    return {
      role: 'homeroom_teacher',
      isAuthenticated: true,
      isAdmin: false,
      isHomeroomTeacher: true,
      hasTeachingSchedules,
      canOpenClasses,
      homeroomRombels,
      roleLabel: 'Wali Kelas',
    };
  }

  return {
    role: 'subject_teacher',
    isAuthenticated: true,
    isAdmin: false,
    isHomeroomTeacher: false,
    hasTeachingSchedules,
    canOpenClasses,
    homeroomRombels: [],
    roleLabel: 'Guru Mapel',
  };
}

export function canAccessRoutePermission(
  permission: RoutePermission,
  profile: UserAccessProfile,
): boolean {
  switch (permission) {
    case 'public':
      return true;
    case 'authenticated':
      return profile.isAuthenticated;
    case 'classes_access':
      return profile.isAuthenticated && (profile.isAdmin || profile.canOpenClasses);
    case 'admin_only':
      return profile.isAuthenticated && profile.isAdmin;
    default:
      return false;
  }
}
