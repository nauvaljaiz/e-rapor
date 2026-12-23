import type { DapodikRouteId } from '../../types/dapodik';
import type { AssistantTabId } from '../../utils/assistantKnowledge';
import type { RoutePermission } from '../../core/authorization/roleAccess';

export type AppModuleId =
  | 'dashboard'
  | 'school_data'
  | 'academics'
  | 'classes'
  | 'report_cards'
  | 'reports'
  | 'settings'
  | 'auth'
  | 'system';

export type ClassesSubView = 'info' | 'class_attendance' | 'subject_attendance' | 'settings';

export type RouteViewId =
  | 'login'
  | 'dashboard'
  | 'students_roster'
  | 'dapodik'
  | 'gradebook'
  | 'subjects'
  | 'scheduling'
  | 'admin_grades'
  | 'classes'
  | 'rapor'
  | 'analytics'
  | 'settings_general'
  | 'settings_teachers'
  | 'not_found';

export interface RouteDefinition {
  id: string;
  path: string;
  view: RouteViewId;
  module: AppModuleId;
  title: string;
  description: string;
  breadcrumbParent?: string;
  permission: RoutePermission;
  assistantTab?: AssistantTabId;
  dapodikRoute?: DapodikRouteId;
}

export interface BreadcrumbItem {
  label: string;
  path?: string;
}

export interface MatchedRoute {
  status: 'matched' | 'redirect' | 'not_found';
  pathname: string;
  redirectTo?: string;
  route?: RouteDefinition;
  params: Record<string, string>;
  breadcrumbs: BreadcrumbItem[];
  dapodikRoute?: DapodikRouteId;
  classId?: string;
  classSubView?: ClassesSubView;
  raporRombel?: string;
  raporStudentId?: string;
  assignmentId?: string;
}

export const DAPODIK_SLUG_TO_ROUTE: Record<string, { routeId: DapodikRouteId; label: string; group?: string }> = {
  '': { routeId: 'dashboard', label: 'Dashboard Data Pokok' },
  dashboard: { routeId: 'dashboard', label: 'Dashboard Data Pokok' },
  'profil-sekolah': { routeId: 'Sekolah', label: 'Profil Sekolah' },
  'peserta-didik': { routeId: 'PesertaDidik', label: 'Peserta Didik Aktif', group: 'Peserta Didik' },
  'peserta-didik/keluar': { routeId: 'PesertaDidikKeluar', label: 'Peserta Didik Keluar', group: 'Peserta Didik' },
  'orang-tua': { routeId: 'OrangTuaWali', label: 'Orang Tua & Wali' },
  gtk: { routeId: 'Guru', label: 'Guru', group: 'GTK' },
  'gtk/guru': { routeId: 'Guru', label: 'Guru', group: 'GTK' },
  'gtk/tendik': { routeId: 'Tendik', label: 'Tenaga Kependidikan', group: 'GTK' },
  'gtk/non-aktif': { routeId: 'PtkNonAktif', label: 'GTK Non-Aktif', group: 'GTK' },
  sarpras: { routeId: 'TanahBangunan', label: 'Tanah & Bangunan', group: 'Sarana & Prasarana' },
  'sarpras/tanah-bangunan': { routeId: 'TanahBangunan', label: 'Tanah & Bangunan', group: 'Sarana & Prasarana' },
  'sarpras/ruang': { routeId: 'Ruang', label: 'Ruang', group: 'Sarana & Prasarana' },
  'sarpras/alat': { routeId: 'AlatAngkutanBuku', label: 'Alat, Angkutan & Buku', group: 'Sarana & Prasarana' },
  'rombongan-belajar': { routeId: 'RombonganBelajar', label: 'Reguler', group: 'Rombongan Belajar' },
  'rombongan-belajar/reguler': { routeId: 'RombonganBelajar', label: 'Reguler', group: 'Rombongan Belajar' },
  'rombongan-belajar/kelas-rangkap': { routeId: 'KelasRangkap', label: 'Kelas Rangkap', group: 'Rombongan Belajar' },
  'rombongan-belajar/ekskul': { routeId: 'Ekstrakurikuler', label: 'Ekskul', group: 'Rombongan Belajar' },
  'rombongan-belajar/wali': { routeId: 'Wali', label: 'Wali', group: 'Rombongan Belajar' },
  'rombongan-belajar/pilihan': { routeId: 'Pilihan', label: 'Matpel Pilihan', group: 'Rombongan Belajar' },
  'rombongan-belajar/sks': { routeId: 'Sks', label: 'SKS', group: 'Rombongan Belajar' },
  'rombongan-belajar/teori': { routeId: 'Teori', label: 'Teori', group: 'Rombongan Belajar' },
  'rombongan-belajar/praktik': { routeId: 'Praktek', label: 'Praktik', group: 'Rombongan Belajar' },
  'rombongan-belajar/daring': { routeId: 'Daring', label: 'Daring', group: 'Rombongan Belajar' },
  'rombongan-belajar/kursus': { routeId: 'Kursus', label: 'Kursus', group: 'Rombongan Belajar' },
  'rombongan-belajar/keaksaraan': { routeId: 'Keaksaraan', label: 'Keaksaraan', group: 'Rombongan Belajar' },
  'rombongan-belajar/pjj': { routeId: 'PJJ', label: 'PJJ', group: 'Rombongan Belajar' },
  'rombongan-belajar/kebekerjaan-ln': { routeId: 'KebekerjaanLuarNegeri', label: 'Kebekerjaan LN', group: 'Rombongan Belajar' },
  kurikulum: { routeId: 'Kurikulum', label: 'Kurikulum' },
  pembelajaran: { routeId: 'Pembelajaran', label: 'Pembelajaran' },
  'penugasan-guru': { routeId: 'PenugasanGuru', label: 'Penugasan Guru' },
  jadwal: { routeId: 'Jadwal', label: 'Jadwal Pendidikan' },
  ekstrakurikuler: { routeId: 'EkskulMaster', label: 'Ekstrakurikuler' },
  periodik: { routeId: 'DataPeriodik', label: 'Ringkasan Periodik', group: 'Data Periodik' },
  'riwayat-pendidikan': { routeId: 'RiwayatPendidikan', label: 'Riwayat & Promosi', group: 'Data Periodik' },
  validasi: { routeId: 'Validasi', label: 'Validasi Lokal', group: 'Validasi Data' },
  'validasi-pusat': { routeId: 'ValidasiPusat', label: 'Rujukan Pusat', group: 'Validasi Data' },
  import: { routeId: 'ImportData', label: 'Import Data', group: 'Import & Export' },
  export: { routeId: 'ExportData', label: 'Export Data', group: 'Import & Export' },
  referensi: { routeId: 'Referensi', label: 'Referensi Pendidikan' },
  'riwayat-perubahan': { routeId: 'RiwayatPerubahan', label: 'Riwayat Perubahan' },
  sinkronisasi: { routeId: 'Sinkronisasi', label: 'Kompatibilitas Dapodik' },
  'tarik-data': { routeId: 'TarikData', label: 'Tarik Data', group: 'Kompatibilitas Dapodik' },
  pesan: { routeId: 'pesan', label: 'Pesan & Pengumuman', group: 'Lainnya' },
  'nilai/rapor': { routeId: 'Rapor', label: 'Arsip Nilai Rapor', group: 'Arsip Nilai' },
  'nilai/usbn': { routeId: 'Usbn', label: 'Arsip Nilai US/USBN', group: 'Arsip Nilai' },
  'nilai/ukk': { routeId: 'Ujikom', label: 'Arsip Nilai UKK', group: 'Arsip Nilai' },
  'nilai/upk': { routeId: 'Upk', label: 'Arsip Nilai UPK', group: 'Arsip Nilai' },
  unduhan: { routeId: 'Unduhan', label: 'Pusat Unduhan', group: 'Lainnya' },
  profil: { routeId: 'ProfilPengguna', label: 'Profil Pengguna', group: 'Lainnya' },
  pengaturan: { routeId: 'Pengaturan', label: 'Pengaturan Data Pokok', group: 'Lainnya' },
  tentang: { routeId: 'Tentang', label: 'Tentang Data Pokok', group: 'Lainnya' },
};

export const DAPODIK_ROUTE_TO_PATH: Record<DapodikRouteId, string> = {
  dashboard: '/data-pokok',
  Sekolah: '/data-pokok/profil-sekolah',
  PesertaDidik: '/data-pokok/peserta-didik',
  PesertaDidikKeluar: '/data-pokok/peserta-didik/keluar',
  OrangTuaWali: '/data-pokok/orang-tua',
  Guru: '/data-pokok/gtk/guru',
  Tendik: '/data-pokok/gtk/tendik',
  PtkNonAktif: '/data-pokok/gtk/non-aktif',
  TanahBangunan: '/data-pokok/sarpras/tanah-bangunan',
  Ruang: '/data-pokok/sarpras/ruang',
  AlatAngkutanBuku: '/data-pokok/sarpras/alat',
  RombonganBelajar: '/data-pokok/rombongan-belajar',
  KelasRangkap: '/data-pokok/rombongan-belajar/kelas-rangkap',
  Ekstrakurikuler: '/data-pokok/rombongan-belajar/ekskul',
  Wali: '/data-pokok/rombongan-belajar/wali',
  Pilihan: '/data-pokok/rombongan-belajar/pilihan',
  Sks: '/data-pokok/rombongan-belajar/sks',
  Teori: '/data-pokok/rombongan-belajar/teori',
  Praktek: '/data-pokok/rombongan-belajar/praktik',
  Daring: '/data-pokok/rombongan-belajar/daring',
  Kursus: '/data-pokok/rombongan-belajar/kursus',
  Keaksaraan: '/data-pokok/rombongan-belajar/keaksaraan',
  PJJ: '/data-pokok/rombongan-belajar/pjj',
  KebekerjaanLuarNegeri: '/data-pokok/rombongan-belajar/kebekerjaan-ln',
  Kurikulum: '/data-pokok/kurikulum',
  Pembelajaran: '/data-pokok/pembelajaran',
  PenugasanGuru: '/data-pokok/penugasan-guru',
  Jadwal: '/data-pokok/jadwal',
  EkskulMaster: '/data-pokok/ekstrakurikuler',
  DataPeriodik: '/data-pokok/periodik',
  RiwayatPendidikan: '/data-pokok/riwayat-pendidikan',
  Validasi: '/data-pokok/validasi',
  ValidasiPusat: '/data-pokok/validasi-pusat',
  ImportExport: '/data-pokok/import',
  ImportData: '/data-pokok/import',
  ExportData: '/data-pokok/export',
  Referensi: '/data-pokok/referensi',
  RiwayatPerubahan: '/data-pokok/riwayat-perubahan',
  Sinkronisasi: '/data-pokok/sinkronisasi',
  TarikData: '/data-pokok/tarik-data',
  pesan: '/data-pokok/pesan',
  Rapor: '/data-pokok/nilai/rapor',
  Usbn: '/data-pokok/nilai/usbn',
  Ujikom: '/data-pokok/nilai/ukk',
  Upk: '/data-pokok/nilai/upk',
  Unduhan: '/data-pokok/unduhan',
  ProfilPengguna: '/data-pokok/profil',
  Pengaturan: '/data-pokok/pengaturan',
  Tentang: '/data-pokok/tentang',
};

export const CANONICAL_ROUTES: RouteDefinition[] = [
  {
    id: 'login',
    path: '/login',
    view: 'login',
    module: 'auth',
    title: 'Masuk Akun',
    description: 'Autentikasi akun guru dan admin sekolah.',
    permission: 'public',
  },
  {
    id: 'dashboard',
    path: '/dashboard',
    view: 'dashboard',
    module: 'dashboard',
    title: 'Dashboard',
    description: 'Ringkasan aktivitas sekolah, progres penilaian, dan akses cepat sesuai peran.',
    permission: 'authenticated',
    assistantTab: 'gradebook',
  },
  {
    id: 'school_data_students',
    path: '/data-pokok/siswa',
    view: 'students_roster',
    module: 'school_data',
    title: 'Daftar & Impor Siswa',
    description: 'Kelola daftar peserta didik aktif, tambah/edit cepat, serta impor Excel/CSV.',
    breadcrumbParent: 'Data Pokok Sekolah',
    permission: 'admin_only',
    assistantTab: 'students',
  },
  {
    id: 'school_data_hub',
    path: '/data-pokok',
    view: 'dapodik',
    module: 'school_data',
    title: 'Data Pokok Sekolah',
    description: 'Pusat identitas sekolah, peserta didik, GTK, sarana prasarana, rombel, dan validasi.',
    breadcrumbParent: 'Data Pokok Sekolah',
    permission: 'admin_only',
    assistantTab: 'dapodik',
    dapodikRoute: 'dashboard',
  },
  {
    id: 'academics_gradebook',
    path: '/akademik/penilaian',
    view: 'gradebook',
    module: 'academics',
    title: 'Input Nilai',
    description: 'Pengisian nilai harian (TP/KKTP), sumatif (SLM/SAS), kehadiran, dan sikap siswa.',
    breadcrumbParent: 'Akademik',
    permission: 'authenticated',
    assistantTab: 'gradebook',
  },
  {
    id: 'academics_subjects',
    path: '/akademik/mata-pelajaran',
    view: 'subjects',
    module: 'academics',
    title: 'Mata Pelajaran & Penugasan',
    description: 'Kelola master mata pelajaran dan penugasan guru (Admin) atau perangkat pembelajaran TP/KKTP pada mapel yang ditugaskan (Guru).',
    breadcrumbParent: 'Akademik',
    permission: 'authenticated',
    assistantTab: 'subjects',
  },
  {
    id: 'academics_scheduling',
    path: '/akademik/jadwal',
    view: 'scheduling',
    module: 'academics',
    title: 'Penjadwalan Guru',
    description: 'Susun matriks jadwal pelajaran sekolah, pembagian jam guru, deteksi bentrok, dan cetak jadwal per guru/kelas.',
    breadcrumbParent: 'Akademik',
    permission: 'authenticated',
    assistantTab: 'subjects',
  },
  {
    id: 'academics_admin_ledger',
    path: '/akademik/rekap-admin',
    view: 'admin_grades',
    module: 'academics',
    title: 'Leger & Panel Admin Nilai',
    description: 'Pantau kelengkapan nilai lintas rombel dan kelola akun administrator sekolah.',
    breadcrumbParent: 'Akademik',
    permission: 'admin_only',
    assistantTab: 'admin',
  },
  {
    id: 'classes_index',
    path: '/kelas',
    view: 'classes',
    module: 'classes',
    title: 'Kelas & Kehadiran',
    description: 'Administrasi rombongan belajar, absensi kelas wali kelas, dan absensi mata pelajaran.',
    breadcrumbParent: 'Kelas & Kehadiran',
    permission: 'classes_access',
    assistantTab: 'classes',
  },
  {
    id: 'report_cards',
    path: '/rapor',
    view: 'rapor',
    module: 'report_cards',
    title: 'Preview & Cetak Rapor',
    description: 'Catatan wali kelas, ekstrakurikuler, pratinjau rapor siswa, dan unduh PDF/Excel.',
    breadcrumbParent: 'Rapor',
    permission: 'authenticated',
    assistantTab: 'rapor',
  },
  {
    id: 'reports_analytics',
    path: '/laporan/analisis',
    view: 'analytics',
    module: 'reports',
    title: 'Analisis Nilai & Capaian',
    description: 'Distribusi predikat, pemetaan remedial, korelasi kehadiran, dan ekspor laporan.',
    breadcrumbParent: 'Laporan & Analitik',
    permission: 'authenticated',
    assistantTab: 'analytics',
  },
  {
    id: 'settings_general',
    path: '/pengaturan/umum',
    view: 'settings_general',
    module: 'settings',
    title: 'Pengaturan Sekolah & Penilaian',
    description: 'Identitas sekolah, tahun ajaran, bobot penilaian, KKM standar, dan sinkronisasi.',
    breadcrumbParent: 'Pengaturan',
    permission: 'admin_only',
    assistantTab: 'settings',
  },
  {
    id: 'settings_teachers',
    path: '/pengaturan/guru',
    view: 'settings_teachers',
    module: 'settings',
    title: 'Manajemen Guru & Penugasan',
    description: 'Kelola akun guru, penetapan mata pelajaran, rombel, dan wali kelas.',
    breadcrumbParent: 'Pengaturan',
    permission: 'admin_only',
    assistantTab: 'teachers',
  },
];

export const LEGACY_REDIRECTS: Record<string, string> = {
  '/': '/dashboard',
  '/home': '/dashboard',
  '/beranda': '/dashboard',
  '/gradebook': '/akademik/penilaian',
  '/input-nilai': '/akademik/penilaian',
  '/akademik': '/akademik/penilaian',
  '/subjects': '/akademik/mata-pelajaran',
  '/mapel': '/akademik/mata-pelajaran',
  '/atur-mapel': '/akademik/mata-pelajaran',
  '/mata-pelajaran-saya': '/akademik/mata-pelajaran',
  '/penugasan-mapel': '/akademik/mata-pelajaran',
  '/jadwal': '/akademik/jadwal',
  '/jadwal-guru': '/akademik/jadwal',
  '/penjadwalan': '/akademik/jadwal',
  '/admin': '/akademik/rekap-admin',
  '/panel-admin': '/akademik/rekap-admin',
  '/analytics': '/laporan/analisis',
  '/analisis': '/laporan/analisis',
  '/laporan': '/laporan/analisis',
  '/classes': '/kelas',
  '/absensi': '/kelas',
  '/rapor-pdf': '/rapor',
  '/students': '/data-pokok/siswa',
  '/siswa': '/data-pokok/siswa',
  '/dapodik': '/data-pokok',
  '/settings': '/pengaturan/umum',
  '/pengaturan': '/pengaturan/umum',
  '/teachers': '/pengaturan/guru',
  '/kelola-guru': '/pengaturan/guru',
  '/guru': '/pengaturan/guru',
};

export const ASSISTANT_TAB_TO_PATH: Record<AssistantTabId, string> = {
  gradebook: '/akademik/penilaian',
  analytics: '/laporan/analisis',
  subjects: '/akademik/mata-pelajaran',
  rapor: '/rapor',
  students: '/data-pokok/siswa',
  classes: '/kelas',
  dapodik: '/data-pokok',
  settings: '/pengaturan/umum',
  teachers: '/pengaturan/guru',
  admin: '/akademik/rekap-admin',
};

export function normalizePathname(rawPathname: string): string {
  const withoutQuery = rawPathname.split('?')[0].split('#')[0] || '/';
  const collapsed = withoutQuery.replace(/\/+/g, '/');
  if (collapsed.length > 1 && collapsed.endsWith('/')) {
    return collapsed.slice(0, -1);
  }
  return collapsed || '/';
}

export function buildClassRoutePath(rombel?: string, subView?: ClassesSubView): string {
  const cleanRombel = rombel?.trim();
  if (!cleanRombel) return '/kelas';
  const encoded = encodeURIComponent(cleanRombel);
  switch (subView) {
    case 'class_attendance':
      return `/kelas/${encoded}/absensi`;
    case 'subject_attendance':
      return `/kelas/${encoded}/absensi-mapel`;
    case 'settings':
      return `/kelas/${encoded}/pengaturan`;
    case 'info':
    default:
      return `/kelas/${encoded}`;
  }
}

export function buildRaporRoutePath(rombel?: string, studentId?: string | null): string {
  const cleanRombel = rombel?.trim();
  if (!cleanRombel) return '/rapor';
  const encodedRombel = encodeURIComponent(cleanRombel);
  const cleanStudentId = studentId?.trim();
  if (!cleanStudentId) return `/rapor/${encodedRombel}`;
  return `/rapor/${encodedRombel}/${encodeURIComponent(cleanStudentId)}`;
}

export function buildAssignmentRoutePath(assignmentId?: string | null): string {
  const clean = assignmentId?.trim();
  if (!clean) return '/akademik/mata-pelajaran';
  return `/akademik/mata-pelajaran/${encodeURIComponent(clean)}`;
}

export function getDapodikRoutePath(routeId: DapodikRouteId): string {
  return DAPODIK_ROUTE_TO_PATH[routeId] || '/data-pokok';
}

const ROUTE_BY_PATH = new Map<string, RouteDefinition>(
  CANONICAL_ROUTES.map((r) => [r.path, r]),
);

const CLASS_SUBVIEW_SEGMENTS: Record<string, ClassesSubView> = {
  absensi: 'class_attendance',
  'absensi-kelas': 'class_attendance',
  'absensi-mapel': 'subject_attendance',
  pengaturan: 'settings',
  info: 'info',
};

const CLASS_SUBVIEW_LABELS: Record<ClassesSubView, string> = {
  info: 'Detail Kelas',
  class_attendance: 'Absensi Kelas',
  subject_attendance: 'Absensi Mata Pelajaran',
  settings: 'Pengaturan Kelas',
};

export function matchAppRoute(rawPathname: string): MatchedRoute {
  const pathname = normalizePathname(rawPathname);

  // 1. Legacy redirect exact match
  if (pathname in LEGACY_REDIRECTS) {
    return {
      status: 'redirect',
      pathname,
      redirectTo: LEGACY_REDIRECTS[pathname],
      params: {},
      breadcrumbs: [],
    };
  }

  // 2. Legacy /dapodik/* prefix redirect -> /data-pokok/*
  if (pathname.startsWith('/dapodik/')) {
    const rest = pathname.slice('/dapodik/'.length);
    return {
      status: 'redirect',
      pathname,
      redirectTo: `/data-pokok/${rest}`,
      params: {},
      breadcrumbs: [],
    };
  }

  // 3. Exact canonical route match
  const exact = ROUTE_BY_PATH.get(pathname);
  if (exact) {
    const breadcrumbs: BreadcrumbItem[] =
      exact.module === 'dashboard'
        ? [{ label: 'Dashboard' }]
        : exact.breadcrumbParent && exact.breadcrumbParent !== exact.title
          ? [
              { label: exact.breadcrumbParent },
              { label: exact.title, path: exact.path },
            ]
          : [{ label: exact.title, path: exact.path }];

    return {
      status: 'matched',
      pathname,
      route: exact,
      params: {},
      breadcrumbs,
      dapodikRoute: exact.dapodikRoute,
    };
  }

  // 4. Nested Data Pokok routes: /data-pokok/<slug>
  if (pathname.startsWith('/data-pokok/')) {
    const slug = pathname.slice('/data-pokok/'.length).toLowerCase();
    const mapped = DAPODIK_SLUG_TO_ROUTE[slug];
    if (mapped) {
      const baseRoute = ROUTE_BY_PATH.get('/data-pokok')!;
      const breadcrumbs: BreadcrumbItem[] = [
        { label: 'Data Pokok Sekolah', path: '/data-pokok' },
      ];
      if (mapped.group) {
        breadcrumbs.push({ label: mapped.group });
      }
      breadcrumbs.push({ label: mapped.label, path: pathname });
      return {
        status: 'matched',
        pathname,
        route: {
          ...baseRoute,
          path: pathname,
          title: mapped.label,
          dapodikRoute: mapped.routeId,
        },
        params: { slug },
        breadcrumbs,
        dapodikRoute: mapped.routeId,
      };
    }
  }

  // 5. Nested Kelas routes: /kelas/:classId and /kelas/:classId/:subView
  if (pathname.startsWith('/kelas/')) {
    const segments = pathname.slice('/kelas/'.length).split('/').filter(Boolean);
    if (segments.length >= 1 && segments.length <= 2) {
      const classId = decodeURIComponent(segments[0]).trim();
      const subSegment = segments[1]?.toLowerCase();
      const subView: ClassesSubView | undefined = subSegment
        ? CLASS_SUBVIEW_SEGMENTS[subSegment]
        : 'info';

      if (classId && subView) {
        const baseRoute = ROUTE_BY_PATH.get('/kelas')!;
        const breadcrumbs: BreadcrumbItem[] = [
          { label: 'Kelas & Kehadiran', path: '/kelas' },
          { label: `Kelas ${classId}`, path: buildClassRoutePath(classId, 'info') },
        ];
        if (subSegment && subView !== 'info') {
          breadcrumbs.push({ label: CLASS_SUBVIEW_LABELS[subView], path: pathname });
        }
        return {
          status: 'matched',
          pathname,
          route: {
            ...baseRoute,
            path: pathname,
            title:
              subView === 'info'
                ? `Kelas ${classId}`
                : `${CLASS_SUBVIEW_LABELS[subView]} · ${classId}`,
          },
          params: { classId, ...(subSegment ? { subView } : {}) },
          breadcrumbs,
          classId,
          classSubView: subView,
        };
      }
    }
  }

  // 6. Nested Rapor routes: /rapor/:rombel and /rapor/:rombel/:studentId
  if (pathname.startsWith('/rapor/')) {
    const segments = pathname.slice('/rapor/'.length).split('/').filter(Boolean);
    if (segments.length >= 1 && segments.length <= 2) {
      const rombel = decodeURIComponent(segments[0]).trim();
      const studentId = segments[1] ? decodeURIComponent(segments[1]).trim() : undefined;
      if (rombel) {
        const baseRoute = ROUTE_BY_PATH.get('/rapor')!;
        const breadcrumbs: BreadcrumbItem[] = [
          { label: 'Rapor', path: '/rapor' },
          { label: `Kelas ${rombel}`, path: buildRaporRoutePath(rombel) },
        ];
        if (studentId) {
          breadcrumbs.push({ label: 'Pratinjau Siswa', path: pathname });
        }
        return {
          status: 'matched',
          pathname,
          route: {
            ...baseRoute,
            path: pathname,
          },
          params: { rombel, ...(studentId ? { studentId } : {}) },
          breadcrumbs,
          raporRombel: rombel,
          raporStudentId: studentId,
        };
      }
    }
  }

  // 7. Nested Assignment Learning Workspace: /akademik/mata-pelajaran/:assignmentId
  if (pathname.startsWith('/akademik/mata-pelajaran/')) {
    const segments = pathname.slice('/akademik/mata-pelajaran/'.length).split('/').filter(Boolean);
    if (segments.length === 1) {
      const assignmentId = decodeURIComponent(segments[0]).trim();
      if (assignmentId) {
        const baseRoute = ROUTE_BY_PATH.get('/akademik/mata-pelajaran')!;
        return {
          status: 'matched',
          pathname,
          route: {
            ...baseRoute,
            path: pathname,
            title: 'Pengelolaan Pembelajaran',
          },
          params: { assignmentId },
          breadcrumbs: [
            { label: 'Akademik' },
            { label: 'Mata Pelajaran Saya', path: '/akademik/mata-pelajaran' },
            { label: 'Detail Pembelajaran', path: pathname },
          ],
          assignmentId,
        };
      }
    }
  }

  // 8. Unknown route -> 404
  return {
    status: 'not_found',
    pathname,
    params: {},
    breadcrumbs: [{ label: 'Halaman Tidak Ditemukan' }],
  };
}
