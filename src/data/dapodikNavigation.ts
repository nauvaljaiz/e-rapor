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

export const DAPODIK_NAV_SECTIONS: Array<{
  id: 'utama' | 'administrasi' | 'lainnya';
  label: string;
}> = [
  { id: 'utama', label: 'Data Pokok Sekolah' },
  { id: 'administrasi', label: 'Administrasi Data' },
  { id: 'lainnya', label: 'Lainnya' },
];

export const DAPODIK_NAVIGATION_TREE: DapodikNavItem[] = [
  // 1. Data Pokok Sekolah
  { id: 'dashboard', label: 'Dashboard Data Pokok', icon: 'Monitor', section: 'utama' },
  { id: 'Sekolah', label: 'Profil Sekolah', icon: 'Building2', section: 'utama' },
  {
    id: 'pd-group',
    label: 'Peserta Didik',
    icon: 'Smile',
    section: 'utama',
    children: [
      { id: 'PesertaDidik', label: 'Peserta Didik Aktif', icon: 'Users' },
      { id: 'PesertaDidikKeluar', label: 'PD Keluar', icon: 'UserMinus', danger: true },
    ],
  },
  { id: 'OrangTuaWali', label: 'Orang Tua dan Wali', icon: 'UserCheck', section: 'utama' },
  {
    id: 'gtk-group',
    label: 'GTK',
    icon: 'GraduationCap',
    section: 'utama',
    children: [
      { id: 'Guru', label: 'Guru', icon: 'GraduationCap' },
      { id: 'Tendik', label: 'Tendik', icon: 'Briefcase' },
      { id: 'PtkNonAktif', label: 'GTK Non-Aktif', icon: 'UserX', danger: true },
    ],
  },
  {
    id: 'sarpras-group',
    label: 'Sarana dan Prasarana',
    icon: 'Landmark',
    section: 'utama',
    children: [
      { id: 'TanahBangunan', label: 'Tanah & Bangunan', icon: 'Building' },
      { id: 'Ruang', label: 'Ruang', icon: 'Home' },
      { id: 'AlatAngkutanBuku', label: 'Alat, Angkutan & Buku', icon: 'Package' },
    ],
  },
  {
    id: 'rombel-group',
    label: 'Rombongan Belajar',
    icon: 'UsersRound',
    section: 'utama',
    children: [
      { id: 'RombonganBelajar', label: 'Reguler', icon: 'Users', rombelType: 'Reguler' },
      { id: 'KelasRangkap', label: 'Kelas Rangkap', icon: 'GitMerge', rombelType: 'Rangkap' },
      { id: 'Ekstrakurikuler', label: 'Ekskul', icon: 'Trophy', rombelType: 'Ekskul' },
      { id: 'Wali', label: 'Wali', icon: 'UserCheck', rombelType: 'Wali' },
      { id: 'Pilihan', label: 'Matpel Pilihan', icon: 'ListChecks', rombelType: 'Matpel Pilihan' },
      { id: 'Sks', label: 'SKS', icon: 'Layers', rombelType: 'SKS' },
      { id: 'Teori', label: 'Teori', icon: 'BookOpen', rombelType: 'Teori' },
      { id: 'Praktek', label: 'Praktik', icon: 'Wrench', rombelType: 'Praktik' },
      { id: 'Daring', label: 'Daring', icon: 'Cloud', rombelType: 'Daring' },
      { id: 'Kursus', label: 'Kursus', icon: 'Sparkles', rombelType: 'Kursus' },
      { id: 'Keaksaraan', label: 'Keaksaraan', icon: 'BookMarked', rombelType: 'Keaksaraan' },
      { id: 'PJJ', label: 'PJJ', icon: 'Wifi', rombelType: 'PJJ' },
      { id: 'KebekerjaanLuarNegeri', label: 'Kebekerjaan LN', icon: 'Globe', rombelType: 'Kebekerjaan LN' },
    ],
  },
  { id: 'Kurikulum', label: 'Kurikulum', icon: 'Layers', section: 'utama' },
  { id: 'Pembelajaran', label: 'Pembelajaran', icon: 'BookOpen', section: 'utama' },
  { id: 'PenugasanGuru', label: 'Penugasan Guru', icon: 'Briefcase', section: 'utama' },
  { id: 'Jadwal', label: 'Jadwal Pendidikan', icon: 'CalendarDays', section: 'utama' },
  { id: 'EkskulMaster', label: 'Ekstrakurikuler', icon: 'Trophy', section: 'utama' },
  {
    id: 'periodik-group',
    label: 'Data Periodik',
    icon: 'Activity',
    section: 'utama',
    children: [
      { id: 'DataPeriodik', label: 'Ringkasan Periodik', icon: 'Activity' },
      { id: 'RiwayatPendidikan', label: 'Riwayat & Promosi', icon: 'History' },
    ],
  },

  // 2. Administrasi Data
  {
    id: 'validasi-group',
    label: 'Validasi Data',
    icon: 'ShieldCheck',
    section: 'administrasi',
    children: [
      { id: 'Validasi', label: 'Validasi Lokal', icon: 'CheckCircle2' },
      { id: 'ValidasiPusat', label: 'Rujukan Pusat', icon: 'RefreshCcw' },
    ],
  },
  { id: 'ImportData', label: 'Import Data', icon: 'FileSpreadsheet', section: 'administrasi' },
  { id: 'ExportData', label: 'Export Data', icon: 'Download', section: 'administrasi' },
  { id: 'Referensi', label: 'Referensi Pendidikan', icon: 'Database', section: 'administrasi' },
  { id: 'RiwayatPerubahan', label: 'Riwayat Perubahan', icon: 'History', section: 'administrasi' },
  { id: 'Sinkronisasi', label: 'Kompatibilitas Dapodik', icon: 'RefreshCw', section: 'administrasi' },

  // 3. Lainnya
  { id: 'pesan', label: 'Pesan & Pengumuman', icon: 'MessageSquare', section: 'lainnya' },
  {
    id: 'nilai-group',
    label: 'Nilai & Rapor',
    icon: 'ClipboardList',
    section: 'lainnya',
    children: [
      { id: 'Rapor', label: 'Rapor', icon: 'FileText' },
      { id: 'Usbn', label: 'US/USBN', icon: 'FileCheck' },
      { id: 'Ujikom', label: 'UKK', icon: 'Award' },
      { id: 'Upk', label: 'UPK', icon: 'CheckSquare' },
    ],
  },
  { id: 'Unduhan', label: 'Pusat Unduhan', icon: 'Download', section: 'lainnya' },
  { id: 'ProfilPengguna', label: 'Profil Pengguna', icon: 'User', section: 'lainnya' },
  { id: 'Pengaturan', label: 'Pengaturan', icon: 'Settings', section: 'lainnya' },
  { id: 'Tentang', label: 'Tentang', icon: 'Info', section: 'lainnya' },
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
