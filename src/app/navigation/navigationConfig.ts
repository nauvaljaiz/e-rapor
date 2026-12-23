import type { AppModuleId } from '../routing/routeRegistry';
import { normalizePathname } from '../routing/routeRegistry';
import {
  canAccessRoutePermission,
  type RoutePermission,
  type UserAccessProfile,
} from '../../core/authorization/roleAccess';

export type NavIconName =
  | 'LayoutDashboard'
  | 'Database'
  | 'BookOpen'
  | 'CalendarCheck2'
  | 'FileText'
  | 'BarChart3'
  | 'Settings'
  | 'Building2'
  | 'Users'
  | 'UserCheck'
  | 'GraduationCap'
  | 'Landmark'
  | 'UsersRound'
  | 'Layers'
  | 'Briefcase'
  | 'CalendarDays'
  | 'Trophy'
  | 'Activity'
  | 'ShieldCheck'
  | 'FileSpreadsheet'
  | 'ClipboardList'
  | 'SlidersHorizontal'
  | 'ShieldAlert';

export interface NavChildItem {
  id: string;
  label: string;
  path: string;
  permission: RoutePermission;
  matchPrefixes?: string[];
  exact?: boolean;
}

export interface NavModuleItem {
  id: AppModuleId;
  label: string;
  icon: NavIconName;
  path: string;
  permission: RoutePermission;
  matchPrefixes: string[];
  children?: NavChildItem[];
}

export const NAVIGATION_TREE: NavModuleItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: 'LayoutDashboard',
    path: '/dashboard',
    permission: 'authenticated',
    matchPrefixes: ['/dashboard'],
  },
  {
    id: 'school_data',
    label: 'Data Pokok Sekolah',
    icon: 'Database',
    path: '/data-pokok',
    permission: 'admin_only',
    matchPrefixes: ['/data-pokok'],
    children: [
      {
        id: 'sd-dashboard',
        label: 'Ringkasan Data Pokok',
        path: '/data-pokok',
        permission: 'admin_only',
        exact: true,
      },
      {
        id: 'sd-profile',
        label: 'Profil Sekolah',
        path: '/data-pokok/profil-sekolah',
        permission: 'admin_only',
      },
      {
        id: 'sd-students-roster',
        label: 'Daftar & Impor Siswa',
        path: '/data-pokok/siswa',
        permission: 'admin_only',
      },
      {
        id: 'sd-pd',
        label: 'Peserta Didik (Dapodik)',
        path: '/data-pokok/peserta-didik',
        permission: 'admin_only',
        matchPrefixes: ['/data-pokok/peserta-didik'],
      },
      {
        id: 'sd-parents',
        label: 'Orang Tua & Wali',
        path: '/data-pokok/orang-tua',
        permission: 'admin_only',
      },
      {
        id: 'sd-gtk',
        label: 'Guru & Tendik (GTK)',
        path: '/data-pokok/gtk/guru',
        permission: 'admin_only',
        matchPrefixes: ['/data-pokok/gtk'],
      },
      {
        id: 'sd-sarpras',
        label: 'Sarana & Prasarana',
        path: '/data-pokok/sarpras/tanah-bangunan',
        permission: 'admin_only',
        matchPrefixes: ['/data-pokok/sarpras'],
      },
      {
        id: 'sd-rombel',
        label: 'Rombongan Belajar',
        path: '/data-pokok/rombongan-belajar',
        permission: 'admin_only',
        matchPrefixes: ['/data-pokok/rombongan-belajar'],
      },
      {
        id: 'sd-kurikulum',
        label: 'Kurikulum & Pembelajaran',
        path: '/data-pokok/kurikulum',
        permission: 'admin_only',
        matchPrefixes: ['/data-pokok/kurikulum', '/data-pokok/pembelajaran', '/data-pokok/penugasan-guru'],
      },
      {
        id: 'sd-jadwal',
        label: 'Jadwal & Ekstrakurikuler',
        path: '/data-pokok/jadwal',
        permission: 'admin_only',
        matchPrefixes: ['/data-pokok/jadwal', '/data-pokok/ekstrakurikuler'],
      },
      {
        id: 'sd-periodik',
        label: 'Data Periodik & Promosi',
        path: '/data-pokok/periodik',
        permission: 'admin_only',
        matchPrefixes: ['/data-pokok/periodik', '/data-pokok/riwayat-pendidikan'],
      },
      {
        id: 'sd-validasi',
        label: 'Validasi & Sinkronisasi',
        path: '/data-pokok/validasi',
        permission: 'admin_only',
        matchPrefixes: [
          '/data-pokok/validasi',
          '/data-pokok/validasi-pusat',
          '/data-pokok/sinkronisasi',
          '/data-pokok/tarik-data',
        ],
      },
      {
        id: 'sd-import-export',
        label: 'Import, Export & Referensi',
        path: '/data-pokok/import',
        permission: 'admin_only',
        matchPrefixes: [
          '/data-pokok/import',
          '/data-pokok/export',
          '/data-pokok/referensi',
          '/data-pokok/riwayat-perubahan',
          '/data-pokok/pesan',
          '/data-pokok/nilai',
          '/data-pokok/unduhan',
          '/data-pokok/profil',
          '/data-pokok/pengaturan',
          '/data-pokok/tentang',
        ],
      },
    ],
  },
  {
    id: 'academics',
    label: 'Akademik',
    icon: 'BookOpen',
    path: '/akademik/penilaian',
    permission: 'authenticated',
    matchPrefixes: ['/akademik'],
    children: [
      {
        id: 'ac-gradebook',
        label: 'Input Nilai',
        path: '/akademik/penilaian',
        permission: 'authenticated',
      },
      {
        id: 'ac-subjects',
        label: 'Katalog Mapel & Penugasan',
        path: '/akademik/mata-pelajaran',
        permission: 'authenticated',
      },
      {
        id: 'ac-scheduling',
        label: 'Penjadwalan Guru',
        path: '/akademik/jadwal',
        permission: 'authenticated',
      },
      {
        id: 'ac-admin-ledger',
        label: 'Leger & Panel Admin Nilai',
        path: '/akademik/rekap-admin',
        permission: 'admin_only',
      },
    ],
  },
  {
    id: 'classes',
    label: 'Kelas & Kehadiran',
    icon: 'CalendarCheck2',
    path: '/kelas',
    permission: 'classes_access',
    matchPrefixes: ['/kelas'],
  },
  {
    id: 'report_cards',
    label: 'Rapor',
    icon: 'FileText',
    path: '/rapor',
    permission: 'authenticated',
    matchPrefixes: ['/rapor'],
  },
  {
    id: 'reports',
    label: 'Laporan & Analitik',
    icon: 'BarChart3',
    path: '/laporan/analisis',
    permission: 'authenticated',
    matchPrefixes: ['/laporan'],
  },
  {
    id: 'settings',
    label: 'Pengaturan',
    icon: 'Settings',
    path: '/pengaturan/umum',
    permission: 'admin_only',
    matchPrefixes: ['/pengaturan'],
    children: [
      {
        id: 'set-general',
        label: 'Sekolah & Penilaian',
        path: '/pengaturan/umum',
        permission: 'admin_only',
      },
      {
        id: 'set-teachers',
        label: 'Manajemen Guru & Penugasan',
        path: '/pengaturan/guru',
        permission: 'admin_only',
      },
    ],
  },
];

export function getNavigationForUser(profile: UserAccessProfile): NavModuleItem[] {
  const result: NavModuleItem[] = [];
  for (const item of NAVIGATION_TREE) {
    if (!canAccessRoutePermission(item.permission, profile)) continue;
    if (item.children) {
      const visibleChildren = item.children
        .filter((c) => canAccessRoutePermission(c.permission, profile))
        .map((c) => {
          if (c.id === 'ac-subjects') {
            return {
              ...c,
              label: profile.isAdmin ? 'Katalog Mapel & Penugasan' : 'Mata Pelajaran Saya',
            };
          }
          if (c.id === 'ac-scheduling') {
            return {
              ...c,
              label: profile.isAdmin ? 'Penjadwalan Guru' : 'Jadwal Mengajar',
            };
          }
          return c;
        });
      if (visibleChildren.length === 0) continue;
      result.push({
        ...item,
        children: visibleChildren,
      });
    } else {
      result.push(item);
    }
  }
  return result;
}

export function isNavChildActive(child: NavChildItem, currentPathname: string): boolean {
  const current = normalizePathname(currentPathname);
  const target = normalizePathname(child.path);
  if (child.exact) {
    return current === target;
  }
  if (current === target) return true;
  const prefixes = child.matchPrefixes || [target];
  return prefixes.some((prefix) => {
    const norm = normalizePathname(prefix);
    return current === norm || current.startsWith(`${norm}/`);
  });
}

export function isNavModuleActive(item: NavModuleItem, currentPathname: string): boolean {
  const current = normalizePathname(currentPathname);
  return item.matchPrefixes.some((prefix) => {
    const norm = normalizePathname(prefix);
    return current === norm || current.startsWith(`${norm}/`);
  });
}
