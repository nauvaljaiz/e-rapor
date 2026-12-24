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
  | 'OrangTuaWali'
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
  | 'Kurikulum'
  | 'Pembelajaran'
  | 'PenugasanGuru'
  | 'EkskulMaster'
  | 'DataPeriodik'
  | 'RiwayatPendidikan'
  | 'Rapor'
  | 'Usbn'
  | 'Ujikom'
  | 'Upk'
  | 'Jadwal'
  | 'Validasi'
  | 'ValidasiPusat'
  | 'Sinkronisasi'
  | 'TarikData'
  | 'ImportExport'
  | 'ImportData'
  | 'ExportData'
  | 'Referensi'
  | 'RiwayatPerubahan'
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

export type DapodikValidationLevel =
  | 'invalid'
  | 'warning'
  | 'valid'
  | 'incomplete'
  | 'pending_verification'
  | 'not_applicable'
  | 'unchecked';

export type DapodikValidationCategory =
  | 'Sekolah'
  | 'Sarpras'
  | 'Peserta Didik'
  | 'GTK'
  | 'Rombel'
  | 'Pembelajaran'
  | 'Jadwal'
  | 'Kurikulum'
  | 'Pengecekan sistem';

export type DapodikFieldClassification =
  | 'wajib'
  | 'opsional'
  | 'kondisional'
  | 'tidak_berlaku_sd'
  | 'dikelola_sekolah'
  | 'verifikasi_pihak_lain'
  | 'referensi_pusat';

export type DapodikCompatibilityStatus =
  | 'Mapped'
  | 'Partially mapped'
  | 'Not mapped'
  | 'Not applicable'
  | 'Needs verification';

export type DapodikPipelineStage =
  | 'Belum lengkap'
  | 'Siap diperiksa'
  | 'Lolos validasi internal'
  | 'Menunggu verifikasi eksternal'
  | 'Siap diekspor'
  | 'Berhasil diekspor'
  | 'Gagal diekspor'
  | 'Menunggu proses resmi';

export interface DapodikNavItem {
  id: string;
  label: string;
  icon: string;
  section?: 'utama' | 'administrasi' | 'lainnya';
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
  provider_internet?: string;
  bandwidth_mbps?: number;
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
  tahun_berdiri?: string;
  status_operasional?: string;
  sistem_penyelenggaraan?: string;
  program_sekolah?: string;
  komite_sekolah?: string;
  pendidikan_inklusif?: string;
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
  fax?: string;
  email: string;
  website: string;
  sk_pendirian: string;
  tgl_sk_pendirian: string;
  sk_izin_operasional: string;
  tgl_sk_izin_operasional?: string;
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
  lokasi?: string;
}

export type DapodikKondisi = 'Baik' | 'Rusak Ringan' | 'Rusak Sedang' | 'Rusak Berat';

export interface DapodikBangunanItem {
  id: string;
  nama: string;
  kode: string;
  jenis?: string;
  lantai: number;
  luas: number;
  tahun: number;
  kondisi: DapodikKondisi;
  kerusakan: number;
  tanah_id: string;
  status_kepemilikan?: string;
  riwayat_perbaikan?: string;
}

export interface DapodikRuangItem {
  id: string;
  kode?: string;
  nama: string;
  jenis: string;
  bangunan: string;
  bangunan_id?: string;
  lantai: number;
  luas: number;
  panjang?: number;
  lebar?: number;
  kapasitas: number;
  kondisi: DapodikKondisi;
  status_penggunaan?: string;
}

export type DapodikSaranaKategori = 'Alat' | 'Angkutan' | 'Buku';

export interface DapodikSaranaItem {
  id: string;
  kategori: DapodikSaranaKategori;
  kode_referensi?: string;
  nama: string;
  jenis: string;
  ruang: string;
  ruang_id?: string;
  jumlah: number;
  layak: number;
  tahun_pengadaan?: number;
  kondisi?: DapodikKondisi;
  sumber: string;
  isbn?: string;
  mapel?: string;
  tingkat_kelas?: string;
  kurikulum?: string;
}

export interface DapodikPtkEducation {
  jenjang_terakhir: string;
  program_studi: string;
  perguruan_tinggi: string;
  tahun_lulus: string;
  no_ijazah?: string;
}

export interface DapodikPtkCompetency {
  bidang_sertifikasi: string;
  tahun_sertifikasi?: string;
  no_sertifikat?: string;
  riwayat_pelatihan?: string;
  lisensi_tambahan?: string;
}

export interface DapodikPtkAssignmentHistory {
  id: string;
  peran: string;
  unit_atau_rombel: string;
  no_sk?: string;
  tgl_mulai: string;
  tgl_selesai?: string;
  status: 'Aktif' | 'Selesai';
}

export interface DapodikPtkItem {
  id: string;
  memberUid?: string;
  referenceCode?: string;
  nama: string;
  nik: string;
  nuptk: string;
  nip: string;
  jk: 'L' | 'P';
  tempat_lahir?: string;
  tgl_lahir?: string;
  agama?: string;
  alamat?: string;
  telepon?: string;
  kategori: 'Guru' | 'Tendik';
  status_kepegawaian: string;
  jenis_ptk: string;
  pangkat?: string;
  golongan?: string;
  tmt_tugas?: string;
  unit_kerja?: string;
  mapel: string;
  tmt_pns: string;
  sertifikasi: string;
  email: string;
  aktif: boolean;
  alasan_keluar?: string;
  tgl_keluar?: string;
  pendidikan?: DapodikPtkEducation;
  kompetensi?: DapodikPtkCompetency;
  penugasanHistory?: DapodikPtkAssignmentHistory[];
}

export type DapodikStatusHidup = 'Masih Hidup' | 'Meninggal Dunia' | 'Tidak Diketahui';

export interface DapodikParentProfile {
  nama: string;
  nik: string;
  tahun_lahir: string;
  pendidikan: string;
  pekerjaan: string;
  penghasilan: string;
  status_hidup?: DapodikStatusHidup;
  kebutuhan_khusus?: string;
  telepon?: string;
  alamat?: string;
  hubungan?: string;
}

export interface DapodikPdPeriodikEntry {
  id: string;
  tahun_ajaran: string;
  semester: '1' | '2';
  tinggi_cm: number;
  berat_kg: number;
  lingkar_kepala_cm?: number;
  jarak_rumah_km: number;
  waktu_tempuh_menit: number;
  jumlah_saudara: number;
  catatan?: string;
  updated_at: string;
}

export interface DapodikPdRegistrasi {
  tgl_masuk: string;
  jenis_pendaftaran: string;
  status_pendaftaran: string;
  sekolah_asal: string;
  npsn_sekolah_asal: string;
  tgl_keluar?: string;
  alasan_keluar?: string;
  sekolah_tujuan?: string;
  no_ijazah?: string;
}

export interface DapodikPdHistoryEntry {
  id: string;
  tanggal: string;
  tahun_ajaran: string;
  semester: '1' | '2';
  jenis: 'Kenaikan Kelas' | 'Pindah Kelas' | 'Mutasi Masuk' | 'Mutasi Keluar' | 'Lulus' | 'Perubahan Status';
  dari: string;
  ke: string;
  keterangan: string;
}

export interface DapodikPdPrestasiEntry {
  id: string;
  jenis: string;
  tingkat: string;
  nama_kegiatan: string;
  tahun: string;
  penyelenggara: string;
  peringkat: string;
}

export interface DapodikPdExtended {
  studentId: string;
  nisn: string;
  no_kk?: string;
  nama_panggilan?: string;
  tempat_lahir: string;
  tgl_lahir: string;
  agama: string;
  kewarganegaraan?: string;
  negara?: string;
  kebutuhan_khusus?: string;
  alamat: string;
  rt?: string;
  rw?: string;
  desa_kelurahan?: string;
  kecamatan?: string;
  kabupaten_kota?: string;
  provinsi?: string;
  kode_pos?: string;
  tempat_tinggal?: string;
  transportasi?: string;
  jarak_rumah_km?: number;
  waktu_tempuh_menit?: number;
  anak_ke?: number;
  jumlah_saudara?: number;
  status_tinggal?: string;
  nama_ayah: string;
  status_hidup_ayah: DapodikStatusHidup;
  nama_ibu: string;
  status_hidup_ibu: DapodikStatusHidup;
  ayah?: DapodikParentProfile;
  ibu?: DapodikParentProfile;
  wali?: DapodikParentProfile;
  periodikHistory?: DapodikPdPeriodikEntry[];
  registrasi?: DapodikPdRegistrasi;
  riwayatPendidikan?: DapodikPdHistoryEntry[];
  prestasi?: DapodikPdPrestasiEntry[];
  bantuanNote?: string;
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

export interface DapodikRombelMemberHistory {
  id: string;
  studentId: string;
  nama: string;
  tgl_masuk: string;
  tgl_keluar?: string;
  status: 'Aktif' | 'Pindah' | 'Lulus';
}

export interface DapodikRombelItem {
  id: string;
  nama: string;
  jenis: DapodikRombelJenis;
  tingkat: string;
  kurikulum: string;
  tahun_ajaran?: string;
  semester?: '1' | '2';
  wali_kelas: string;
  ruang: string;
  ruang_id?: string;
  jumlah_anggota: number;
  kapasitas: number;
  status_rombel?: 'Aktif' | 'Ditutup' | 'Arsip';
  riwayat_anggota?: DapodikRombelMemberHistory[];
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
  ruang_id?: string;
  semester?: '1' | '2';
  tahun_ajaran?: string;
}

export interface DapodikKurikulumMapelItem {
  id: string;
  kode_mapel: string;
  nama_mapel: string;
  kelompok: 'Wajib' | 'Muatan Lokal' | 'Kokurikuler / P5' | 'Pilihan';
  alokasi_jp: number;
  tingkat: string;
  status: 'Aktif' | 'Non-Aktif';
}

export interface DapodikKurikulumItem {
  id: string;
  nama: string;
  versi: string;
  jenjang: 'SD' | 'SMP' | 'SMA' | 'SMK';
  tingkat_berlaku: string;
  tahun_penggunaan: string;
  status: 'Aktif' | 'Transisi' | 'Arsip';
  sumber_referensi: string;
  mata_pelajaran: DapodikKurikulumMapelItem[];
}

export interface DapodikPembelajaranItem {
  id: string;
  tahun_ajaran: string;
  semester: '1' | '2';
  rombel: string;
  subject_id?: string;
  kode_mapel: string;
  nama_mapel: string;
  kurikulum: string;
  guru_nama: string;
  ptk_id?: string;
  ruang: string;
  alokasi_jp: number;
  status: 'Aktif' | 'Non-Aktif';
}

export interface DapodikPenugasanItem {
  id: string;
  ptk_id: string;
  ptk_nama: string;
  jenis_penugasan:
    | 'Guru Kelas'
    | 'Guru Mata Pelajaran'
    | 'Wali Kelas'
    | 'Kepala Sekolah'
    | 'Operator Sekolah'
    | 'Pembina Ekstrakurikuler'
    | 'Tugas Tambahan';
  target_rombel_atau_mapel: string;
  no_sk: string;
  tgl_mulai: string;
  tgl_selesai?: string;
  jam_per_minggu: number;
  status: 'Aktif' | 'Berakhir';
}

export interface DapodikEkskulPrestasi {
  id: string;
  judul: string;
  tingkat: string;
  tahun: string;
  peringkat: string;
}

export interface DapodikEkskulMasterItem {
  id: string;
  nama: string;
  kategori: 'Wajib' | 'Pilihan';
  pembina_ptk_id?: string;
  pembina_nama: string;
  jadwal: string;
  ruang: string;
  anggota_ids: string[];
  prestasi: DapodikEkskulPrestasi[];
  status: 'Aktif' | 'Non-Aktif';
}

export interface DapodikReferensiItem {
  id: string;
  group: string;
  kode: string;
  label: string;
  sumber: string;
  versi: string;
  berlaku_mulai: string;
  status: 'Aktif' | 'Legacy' | 'Non-Aktif';
  is_pusat: boolean;
}

export interface DapodikAuditLogItem {
  id: string;
  waktu: string;
  modul: string;
  aksi: 'Tambah' | 'Ubah' | 'Hapus' | 'Promosi' | 'Import' | 'Export' | 'Validasi';
  entitas: string;
  record_id?: string;
  ringkasan: string;
  aktor: string;
}

export interface DapodikImportExportJobItem {
  id: string;
  waktu: string;
  jenis: 'Import' | 'Export';
  entitas: string;
  format: 'XLSX' | 'CSV' | 'JSON';
  nama_file: string;
  total_baris: number;
  berhasil: number;
  gagal: number;
  aktor: string;
  catatan: string;
}

export interface DapodikCompatibilityMappingItem {
  id: string;
  entitas: string;
  field_lokal: string;
  field_dapodik: string;
  klasifikasi: DapodikFieldClassification;
  status: DapodikCompatibilityStatus;
  sumber_referensi: string;
  versi: string;
  catatan: string;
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
  jenis:
    | 'Sinkronisasi'
    | 'Tarik Data'
    | 'Sinkron Cloud e-Rapor'
    | 'Pemeriksaan Kesiapan'
    | 'Ekspor Paket Dapodik';
  status: 'Berhasil' | 'Gagal' | 'Menunggu Proses Resmi';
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
  kurikulum: DapodikKurikulumItem[];
  pembelajaran: DapodikPembelajaranItem[];
  penugasan: DapodikPenugasanItem[];
  ekskulMaster: DapodikEkskulMasterItem[];
  referensi: DapodikReferensiItem[];
  auditLogs: DapodikAuditLogItem[];
  importExportJobs: DapodikImportExportJobItem[];
  pesan: DapodikPesanItem[];
  syncLogs: DapodikSyncLogItem[];
  settings: DapodikSettings;
}

export interface DapodikValidationItem {
  id: string;
  kode?: string;
  namaAturan?: string;
  kategori: DapodikValidationCategory;
  level: DapodikValidationLevel;
  entitas?: string;
  recordId?: string;
  judul: string;
  pesan: string;
  rekomendasi?: string;
  statusPenyelesaian?: 'Terbuka' | 'Dalam Perbaikan' | 'Selesai';
  waktuPemeriksaan?: string;
  versiAturan?: string;
  route: DapodikRouteId;
}

export interface DapodikValidationCategorySummary {
  items: DapodikValidationItem[];
  invalid: number;
  warning: number;
  valid: number;
  incomplete: number;
  pendingVerification: number;
  notApplicable: number;
  unchecked: number;
}

export interface DapodikValidationResult {
  items: DapodikValidationItem[];
  invalidCount: number;
  warningCount: number;
  validCount: number;
  incompleteCount: number;
  pendingVerificationCount: number;
  notApplicableCount: number;
  uncheckedCount: number;
  checkedAt: string;
  rulesVersion: string;
  byCategory: Record<DapodikValidationCategory, DapodikValidationCategorySummary>;
}
