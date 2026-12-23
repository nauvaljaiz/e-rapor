export type DapodikRouteId =
  | 'dashboard'
  | 'pesan'
  | 'Sekolah'
  | 'TanahBangunan'
  | 'Ruang'
  | 'AlatAngkutanBuku'
  | 'Guru'
  | 'Tendik'
  | 'PtkNonAktif'
  | 'PesertaDidik'
  | 'PesertaDidikKeluar'
  | 'RombonganBelajar'
  | 'Sks'
  | 'Teori'
  | 'Praktek'
  | 'Ekstrakurikuler'
  | 'Daring'
  | 'Kursus'
  | 'Pilihan'
  | 'Wali'
  | 'Keaksaraan'
  | 'KelasRangkap'
  | 'PJJ'
  | 'KebekerjaanLuarNegeri'
  | 'Rapor'
  | 'Usbn'
  | 'Ujikom'
  | 'Upk'
  | 'Jadwal'
  | 'Validasi'
  | 'ValidasiPusat'
  | 'Sinkronisasi'
  | 'TarikData'
  | 'Unduhan'
  | 'ProfilPengguna'
  | 'Pengaturan'
  | 'Tentang';

export type DapodikRombelJenis =
  | 'Reguler'
  | 'SKS'
  | 'Teori'
  | 'Praktik'
  | 'Ekskul'
  | 'Daring'
  | 'Kursus'
  | 'Matpel Pilihan'
  | 'Wali'
  | 'Keaksaraan'
  | 'Rangkap'
  | 'PJJ'
  | 'Kebekerjaan LN';

export type DapodikNilaiJenis = 'Rapor' | 'US/USBN' | 'UKK' | 'UPK';

export type DapodikValidationLevel = 'invalid' | 'warning' | 'valid';

export type DapodikValidationCategory =
  | 'Sekolah'
  | 'Sarpras'
  | 'Peserta Didik'
  | 'GTK'
  | 'Pengecekan sistem';

export interface DapodikNavItem {
  id: string;
  label: string;
  icon: string;
  badge?: string;
  danger?: boolean;
  rombelType?: DapodikRombelJenis;
  children?: DapodikNavItem[];
}

export interface DapodikRoleProfile {
  id: string;
  nama: string;
  email: string;
  peran_id_str: string;
  status: string;
}

export interface DapodikSekolahPeriodik {
  waktu_penyelenggaraan: string;
  sumber_listrik: string;
  daya_listrik: number;
  status_listrik: string;
  akses_internet: string;
  internet_alternatif: string;
  menerima_bos: string;
  sertifikasi_iso: string;
  luas_tanah_milik: number;
  luas_tanah_bukan_milik: number;
}

export interface DapodikSekolahSanitasi {
  sumber_air: string;
  ketersediaan_air: string;
  kecukupan_air: string;
  jamban_laki_baik: number;
  jamban_laki_rusak: number;
  jamban_perempuan_baik: number;
  jamban_perempuan_rusak: number;
  jamban_bersama: number;
  tempat_cuci_tangan: number;
  sabun_air_mengalir: string;
  memproses_air_limbah: string;
}

export interface DapodikKepanitiaan {
  id: string;
  nama: string;
  unsur: string;
  sk: string;
  ketua: string;
  anggota: number;
  status: string;
}

export interface DapodikEkskulItem {
  id: string;
  nama: string;
  pembina: string;
  jadwal: string;
  peserta: number;
}

export interface DapodikBlockgrantItem {
  id: string;
  nama: string;
  tahun: string;
  sumber: string;
  nominal: number;
  status: string;
}

export interface DapodikLayananKhusus {
  id: string;
  nama: string;
  jenis: string;
  keterangan: string;
}

export interface DapodikInklusiItem {
  id: string;
  program: string;
  jumlah_pd: number;
  pembimbing: string;
}

export interface DapodikUnitUsaha {
  id: string;
  nama: string;
  bidang: string;
  omset_bulanan: string;
  mitra: string;
}

export interface DapodikSekolahData {
  bentuk_pendidikan: string;
  status_sekolah: string;
  akreditasi: string;
  kurikulum: string;
  rt: string;
  rw: string;
  desa_kelurahan: string;
  kecamatan: string;
  kabupaten_kota: string;
  provinsi: string;
  kode_pos: string;
  lintang: string;
  bujur: string;
  telepon: string;
  email: string;
  website: string;
  sk_pendirian: string;
  tgl_sk_pendirian: string;
  sk_izin_operasional: string;
  status_kepemilikan: string;
  npwp: string;
  operator: string;
  periodik: DapodikSekolahPeriodik;
  sanitasi: DapodikSekolahSanitasi;
  kepanitiaan: DapodikKepanitiaan[];
  ekskul: DapodikEkskulItem[];
  blockgrant: DapodikBlockgrantItem[];
  layananKhusus: DapodikLayananKhusus[];
  inklusi: DapodikInklusiItem[];
  unitUsaha: DapodikUnitUsaha[];
}

export interface DapodikTanahItem {
  id: string;
  nama: string;
  no_sertifikat: string;
  luas: number;
  luas_tersedia: number;
  kepemilikan: string;
  ket_tanah: string;
}

export type DapodikKondisi = 'Baik' | 'Rusak Ringan' | 'Rusak Sedang' | 'Rusak Berat';

export interface DapodikBangunanItem {
  id: string;
  nama: string;
  kode: string;
  lantai: number;
  luas: number;
  tahun: number;
  kondisi: DapodikKondisi;
  kerusakan: number;
  tanah_id: string;
}

export interface DapodikRuangItem {
  id: string;
  nama: string;
  jenis: string;
  bangunan: string;
  lantai: number;
  luas: number;
  kapasitas: number;
  kondisi: DapodikKondisi;
}

export type DapodikSaranaKategori = 'Alat' | 'Angkutan' | 'Buku';

export interface DapodikSaranaItem {
  id: string;
  kategori: DapodikSaranaKategori;
  nama: string;
  jenis: string;
  ruang: string;
  jumlah: number;
  layak: number;
  sumber: string;
}

export interface DapodikPtkItem {
  id: string;
  nama: string;
  nik: string;
  nuptk: string;
  nip: string;
  jk: 'L' | 'P';
  kategori: 'Guru' | 'Tendik';
  status_kepegawaian: string;
  jenis_ptk: string;
  mapel: string;
  tmt_pns: string;
  sertifikasi: string;
  email: string;
  aktif: boolean;
  alasan_keluar?: string;
  tgl_keluar?: string;
}

export type DapodikStatusHidup = 'Masih Hidup' | 'Meninggal Dunia' | 'Tidak Diketahui';

export interface DapodikPdExtended {
  studentId: string;
  nisn: string;
  tempat_lahir: string;
  tgl_lahir: string;
  agama: string;
  nama_ayah: string;
  status_hidup_ayah: DapodikStatusHidup;
  nama_ibu: string;
  status_hidup_ibu: DapodikStatusHidup;
  alamat: string;
}

export interface DapodikPdKeluarItem {
  id: string;
  studentId?: string;
  nama: string;
  nisn: string;
  nik: string;
  jk: 'L' | 'P';
  tempat_lahir: string;
  tgl_lahir: string;
  agama: string;
  rombel: string;
  alasan_keluar: string;
  tgl_keluar: string;
  keterangan_keluar: string;
}

export interface DapodikRombelItem {
  id: string;
  nama: string;
  jenis: DapodikRombelJenis;
  tingkat: string;
  kurikulum: string;
  wali_kelas: string;
  ruang: string;
  jumlah_anggota: number;
  kapasitas: number;
}

export interface DapodikNilaiItem {
  id: string;
  jenis: Exclude<DapodikNilaiJenis, 'Rapor'>;
  nisn: string;
  nama: string;
  rombel: string;
  mapel: string;
  pengetahuan: number;
  keterampilan: number;
  predikat: string;
}

export interface DapodikJadwalItem {
  id: string;
  hari: 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat';
  jam: string;
  rombel: string;
  mapel: string;
  guru: string;
  ruang: string;
}

export interface DapodikPesanItem {
  id: string;
  judul: string;
  dari: string;
  tanggal: string;
  kategori: 'Pengumuman' | 'Penting' | 'Informasi';
  dibaca: boolean;
  isi: string;
}

export interface DapodikSyncLogItem {
  id: string;
  waktu: string;
  jenis: 'Sinkronisasi' | 'Tarik Data' | 'Sinkron Cloud e-Rapor';
  status: 'Berhasil' | 'Gagal';
  durasi: string;
  catatan: string;
}

export interface DapodikSettings {
  mode: 'demo' | 'cloud';
  proxyUrl: string;
  webServiceToken: string;
  webServicePort: string;
  lockTanahBangunan: boolean;
  allowPipEdit: boolean;
  autoSaveLocal: boolean;
  customKopDataUrl?: string;
}

export interface DapodikState {
  appVersion: string;
  lastSync: string;
  activeRolePreviewId: string;
  roles: DapodikRoleProfile[];
  sekolah: DapodikSekolahData;
  tanah: DapodikTanahItem[];
  bangunan: DapodikBangunanItem[];
  ruang: DapodikRuangItem[];
  sarana: DapodikSaranaItem[];
  ptk: DapodikPtkItem[];
  pdExtended: Record<string, DapodikPdExtended>;
  pdKeluar: DapodikPdKeluarItem[];
  rombel: DapodikRombelItem[];
  nilai: DapodikNilaiItem[];
  jadwal: DapodikJadwalItem[];
  pesan: DapodikPesanItem[];
  syncLogs: DapodikSyncLogItem[];
  settings: DapodikSettings;
}

export interface DapodikValidationItem {
  id: string;
  kategori: DapodikValidationCategory;
  level: DapodikValidationLevel;
  judul: string;
  pesan: string;
  route: DapodikRouteId;
}

export interface DapodikValidationCategorySummary {
  items: DapodikValidationItem[];
  invalid: number;
  warning: number;
  valid: number;
}

export interface DapodikValidationResult {
  items: DapodikValidationItem[];
  invalidCount: number;
  warningCount: number;
  validCount: number;
  byCategory: Record<DapodikValidationCategory, DapodikValidationCategorySummary>;
}
