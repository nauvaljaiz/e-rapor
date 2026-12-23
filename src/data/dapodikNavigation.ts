import type { DapodikNavItem, DapodikRombelJenis, DapodikRouteId, DapodikNilaiJenis } from '../types/dapodik';

export const DAPODIK_ROMBEL_ROUTE_MAP: Partial<Record<DapodikRouteId, DapodikRombelJenis>> = {
  RombonganBelajar: 'Reguler',
  Sks: 'SKS',
  Teori: 'Teori',
  Praktek: 'Praktik',
  Ekstrakurikuler: 'Ekskul',
  Daring: 'Daring',
  Kursus: 'Kursus',
  Pilihan: 'Matpel Pilihan',
  Wali: 'Wali',
  Keaksaraan: 'Keaksaraan',
  KelasRangkap: 'Rangkap',
  PJJ: 'PJJ',
  KebekerjaanLuarNegeri: 'Kebekerjaan LN',
};

export const DAPODIK_NILAI_ROUTE_MAP: Partial<Record<DapodikRouteId, DapodikNilaiJenis>> = {
  Rapor: 'Rapor',
  Usbn: 'US/USBN',
  Ujikom: 'UKK',
  Upk: 'UPK',
};

export const DAPODIK_NAVIGATION_TREE: DapodikNavItem[] = [
  { id: 'dashboard', label: 'Beranda', icon: 'Monitor' },
  { id: 'pesan', label: 'Pesan', icon: 'MessageSquare' },
  { id: 'Sekolah', label: 'Sekolah', icon: 'Building2' },
  {
    id: 'sarpras-group',
    label: 'Sarpras',
    icon: 'Landmark',
    badge: 'NEW',
    children: [
      { id: 'TanahBangunan', label: 'Tanah & Bangunan', icon: 'Building', badge: 'NEW' },
      { id: 'Ruang', label: 'Ruang', icon: 'Home', badge: 'NEW' },
      { id: 'AlatAngkutanBuku', label: 'Alat, Angkutan & Buku', icon: 'Package' },
    ],
  },
  {
    id: 'gtk-group',
    label: 'GTK',
    icon: 'GraduationCap',
    children: [
      { id: 'Guru', label: 'Guru', icon: 'GraduationCap' },
      { id: 'Tendik', label: 'Tendik', icon: 'Briefcase' },
      { id: 'PtkNonAktif', label: 'GTK Non-Aktif', icon: 'UserX', danger: true },
    ],
  },
  {
    id: 'pd-group',
    label: 'Peserta Didik',
    icon: 'Smile',
    children: [
      { id: 'PesertaDidik', label: 'Peserta Didik', icon: 'Users' },
      { id: 'PesertaDidikKeluar', label: 'PD Keluar', icon: 'UserMinus', danger: true },
    ],
  },
  {
    id: 'rombel-group',
    label: 'Rombongan Belajar',
    icon: 'UsersRound',
    children: [
      { id: 'RombonganBelajar', label: 'Reguler', icon: 'Users', rombelType: 'Reguler' },
      { id: 'Sks', label: 'SKS', icon: 'Layers', rombelType: 'SKS' },
      { id: 'Teori', label: 'Teori', icon: 'BookOpen', rombelType: 'Teori' },
      { id: 'Praktek', label: 'Praktik', icon: 'Wrench', rombelType: 'Praktik' },
      { id: 'Ekstrakurikuler', label: 'Ekskul', icon: 'Trophy', rombelType: 'Ekskul' },
      { id: 'Daring', label: 'Daring', icon: 'Cloud', rombelType: 'Daring' },
      { id: 'Kursus', label: 'Kursus', icon: 'Sparkles', rombelType: 'Kursus' },
      { id: 'Pilihan', label: 'Matpel Pilihan', icon: 'ListChecks', badge: 'NEW', rombelType: 'Matpel Pilihan' },
      { id: 'Wali', label: 'Wali', icon: 'UserCheck', badge: 'NEW', rombelType: 'Wali' },
      { id: 'Keaksaraan', label: 'Keaksaraan', icon: 'BookMarked', badge: 'NEW', rombelType: 'Keaksaraan' },
      { id: 'KelasRangkap', label: 'Rangkap', icon: 'GitMerge', badge: 'NEW', rombelType: 'Rangkap' },
      { id: 'PJJ', label: 'PJJ', icon: 'Wifi', badge: 'NEW', rombelType: 'PJJ' },
      { id: 'KebekerjaanLuarNegeri', label: 'Kebekerjaan LN', icon: 'Globe', badge: 'NEW', rombelType: 'Kebekerjaan LN' },
    ],
  },
  {
    id: 'nilai-group',
    label: 'Nilai',
    icon: 'ClipboardList',
    children: [
      { id: 'Rapor', label: 'Rapor', icon: 'FileText' },
      { id: 'Usbn', label: 'US/USBN', icon: 'FileCheck' },
      { id: 'Ujikom', label: 'UKK', icon: 'Award' },
      { id: 'Upk', label: 'UPK', icon: 'CheckSquare' },
    ],
  },
  { id: 'Jadwal', label: 'Jadwal', icon: 'CalendarDays' },
  {
    id: 'validasi-group',
    label: 'Validasi',
    icon: 'ShieldCheck',
    children: [
      { id: 'Validasi', label: 'Validasi Lokal', icon: 'CheckCircle2' },
      { id: 'ValidasiPusat', label: 'Validasi Pusat', icon: 'RefreshCcw' },
    ],
  },
  { id: 'Sinkronisasi', label: 'Sinkronisasi', icon: 'RefreshCw' },
  { id: 'TarikData', label: 'Tarik Data', icon: 'ArrowDownCircle' },
  { id: 'Unduhan', label: 'Pusat Unduhan', icon: 'Download' },
  { id: 'ProfilPengguna', label: 'Profil Pengguna', icon: 'User' },
  { id: 'Pengaturan', label: 'Pengaturan', icon: 'Settings' },
  { id: 'Tentang', label: 'Tentang', icon: 'Info' },
];

export const DAPODIK_CHANGELOG = [
  {
    version: 'versi 2027',
    date: 'Semester Gasal 2026/2027',
    items: [
      { type: 'Pembaruan' as const, text: 'Penambahan sub menu Rombongan Belajar Keaksaraan bagi satuan pendidikan jenjang PKBM/SKB.' },
      { type: 'Pembaruan' as const, text: 'Penambahan sub menu Rombongan Belajar Pembelajaran Jarak Jauh (PJJ) bagi satuan pendidikan jenjang SMA.' },
      { type: 'Pembaruan' as const, text: 'Penambahan sub menu Rombongan Belajar Kebekerjaan Luar Negeri bagi satuan pendidikan jenjang SMK.' },
      { type: 'Pembaruan' as const, text: 'Penambahan sub menu Rombongan Belajar Kelas Rangkap bagi satuan pendidikan jenjang SD.' },
      { type: 'Pembaruan' as const, text: 'Penyesuaian tampilan formulir penginputan Jenis Alat pada menu Alat.' },
      { type: 'Pembaruan' as const, text: 'Penambahan isian Status Hidup Ayah dan Status Hidup Ibu pada formulir Peserta Didik.' },
      { type: 'Perbaikan' as const, text: 'Penonaktifan seluruh fitur penginputan data terkait Program Indonesia Pintar (PIP).' },
      { type: 'Perbaikan' as const, text: 'Pembaruan informasi Implementasi Kurikulum pada halaman Beranda.' },
      { type: 'Perbaikan' as const, text: 'Penyesuaian mekanisme Validasi Lokal untuk meningkatkan kualitas dan konsistensi data.' },
    ],
  },
  {
    version: 'versi 2026.d',
    date: 'Patch 2026',
    items: [
      { type: 'Perbaikan' as const, text: 'Penutupan penambahan, perubahan, dan penghapusan di Menu Tanah.' },
      { type: 'Perbaikan' as const, text: 'Penutupan penambahan, perubahan, dan penghapusan di Menu Bangunan.' },
      { type: 'Perbaikan' as const, text: 'Perbaikan bugs validasi PKL bagi jenjang SMK.' },
      { type: 'Perbaikan' as const, text: 'Perubahan validasi Warning untuk rasio rombongan belajar terhadap peserta didik bagi sekolah swasta.' },
    ],
  },
  {
    version: 'versi 2026.c',
    date: 'Patch 2026',
    items: [
      { type: 'Perbaikan' as const, text: 'Perbaikan bug pada saat menyimpan pembelajaran.' },
      { type: 'Perbaikan' as const, text: 'Perbaikan validasi NIP, TMT PNS/CPNS ASN menjadi Warning.' },
      { type: 'Pembaruan' as const, text: 'Pengaktifan fitur lanjutkan semester bagi rombongan belajar wali, ekstrakurikuler dan mata pilihan.' },
    ],
  },
];
