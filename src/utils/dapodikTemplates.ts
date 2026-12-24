import type { CellStyle, Range, WorkBook, WorkSheet } from 'xlsx-js-style';
import type { GradeLevel, RombelId, SchoolProfile, Semester, Student } from '../types/rapor';
import type { DapodikPdExtended, DapodikRombelItem } from '../types/dapodik';
import { compareRombelIds, normalizeRombelLabel } from './grading';
import { XLSX } from './xlsxLibrary';

export type DapodikImportEntityKey =
  | 'Periodik'
  | 'Siswa'
  | 'GTK'
  | 'Sarpras'
  | 'Rombel'
  | 'Jadwal';

export type ImportScopeMode = 'all' | 'tingkat' | 'kelas';

export interface ImportScopeSelection {
  mode: ImportScopeMode;
  grade?: GradeLevel; // 1..6 when mode === 'tingkat'
  rombel?: RombelId; // e.g. '5A' when mode === 'kelas'
}

export interface TemplateColumnSpec {
  key: string;
  label: string;
  width: number;
  required?: boolean;
  align?: 'left' | 'center' | 'right';
  group?: 'identity' | 'editable' | 'meta';
  formatHint: string;
  example: string;
  aliases: string[];
}

export interface EntityTemplateSchema {
  key: DapodikImportEntityKey;
  title: string;
  shortLabel: string;
  supportsScope: boolean;
  uniqueField: string | null;
  columns: TemplateColumnSpec[];
  instructionSummary: string;
  tips: string[];
}

export const DAPODIK_IMPORT_ENTITY_SCHEMAS: Record<DapodikImportEntityKey, EntityTemplateSchema> = {
  Periodik: {
    key: 'Periodik',
    title: 'DATA PERIODIK PESERTA DIDIK (TINGGI & BERAT BADAN)',
    shortLabel: 'Data Periodik Siswa (TB & BB)',
    supportsScope: true,
    uniqueField: null,
    instructionSummary:
      'Kolom abu-abu berisi identitas siswa aktif (jangan ubah NIS/Nama). Isi angka TB (cm), BB (kg), dan data periodik pada kolom berwarna putih/hijau muda.',
    tips: [
      'Gunakan angka desimal dengan koma (23,5) atau titik (23.5) — keduanya terbaca otomatis.',
      'Baris siswa yang TB, BB, dan Lingkar Kepala-nya dibiarkan kosong akan dilewati dengan aman saat impor.',
      'Template Per Tingkat menyediakan sheet terpisah untuk setiap rombel di tingkat tersebut dan dapat diunggah sekaligus.',
      'Data diimpor berdasarkan Tahun Ajaran & Semester tanpa menimpa riwayat semester sebelumnya.',
    ],
    columns: [
      {
        key: 'no',
        label: 'No',
        width: 6,
        align: 'center',
        group: 'identity',
        formatHint: 'Nomor urut otomatis',
        example: '1',
        aliases: ['no', 'no.', 'nomor'],
      },
      {
        key: 'nis',
        label: 'NIS *',
        width: 15,
        required: true,
        align: 'center',
        group: 'identity',
        formatHint: 'Nomor Induk Siswa (pencocokan utama)',
        example: '262701001',
        aliases: ['nis', 'nipd', 'nomor induk', 'nisn'],
      },
      {
        key: 'nama',
        label: 'Nama Siswa *',
        width: 30,
        required: true,
        align: 'left',
        group: 'identity',
        formatHint: 'Nama lengkap peserta didik',
        example: 'Aisyah Putri Rahmawati',
        aliases: ['nama', 'nama siswa', 'nama lengkap', 'peserta didik'],
      },
      {
        key: 'jk',
        label: 'L/P',
        width: 7,
        align: 'center',
        group: 'identity',
        formatHint: 'L atau P',
        example: 'P',
        aliases: ['jk', 'l/p', 'jenis kelamin'],
      },
      {
        key: 'rombel',
        label: 'Rombel',
        width: 11,
        align: 'center',
        group: 'identity',
        formatHint: 'Kode kelas (misal: 1A, 5B)',
        example: '5A',
        aliases: ['rombel', 'kelas', 'kls'],
      },
      {
        key: 'tahun_ajaran',
        label: 'Tahun Ajaran',
        width: 14,
        align: 'center',
        group: 'meta',
        formatHint: 'Format YYYY/YYYY',
        example: '2026/2027',
        aliases: ['tahun_ajaran', 'tahun ajaran', 'ta'],
      },
      {
        key: 'semester',
        label: 'Semester',
        width: 11,
        align: 'center',
        group: 'meta',
        formatHint: '1 (Ganjil) atau 2 (Genap)',
        example: '1',
        aliases: ['semester', 'sem'],
      },
      {
        key: 'tinggi_cm',
        label: 'Tinggi Badan (cm)',
        width: 19,
        align: 'center',
        group: 'editable',
        formatHint: 'Angka 0–250 (satuan cm)',
        example: '134,5',
        aliases: ['tinggi_cm', 'tinggi badan', 'tinggi badan (cm)', 'tb', 'tb (cm)'],
      },
      {
        key: 'berat_kg',
        label: 'Berat Badan (kg)',
        width: 18,
        align: 'center',
        group: 'editable',
        formatHint: 'Angka 0–200 (satuan kg)',
        example: '29,4',
        aliases: ['berat_kg', 'berat badan', 'berat badan (kg)', 'bb', 'bb (kg)'],
      },
      {
        key: 'lingkar_kepala_cm',
        label: 'Lingkar Kepala (cm)',
        width: 20,
        align: 'center',
        group: 'editable',
        formatHint: 'Angka 0–100 (opsional)',
        example: '51',
        aliases: ['lingkar_kepala_cm', 'lingkar kepala', 'lingkar kepala (cm)', 'lk'],
      },
      {
        key: 'jarak_rumah_km',
        label: 'Jarak Rumah (km)',
        width: 18,
        align: 'center',
        group: 'editable',
        formatHint: 'Angka dalam km (opsional)',
        example: '1,5',
        aliases: ['jarak_rumah_km', 'jarak rumah', 'jarak rumah (km)', 'jarak'],
      },
      {
        key: 'waktu_tempuh_menit',
        label: 'Waktu Tempuh (mnt)',
        width: 20,
        align: 'center',
        group: 'editable',
        formatHint: 'Angka dalam menit (opsional)',
        example: '15',
        aliases: ['waktu_tempuh_menit', 'waktu tempuh', 'waktu tempuh (mnt)'],
      },
      {
        key: 'jumlah_saudara',
        label: 'Jml Saudara',
        width: 14,
        align: 'center',
        group: 'editable',
        formatHint: 'Bilangan bulat >= 0',
        example: '2',
        aliases: ['jumlah_saudara', 'jml saudara', 'jumlah saudara'],
      },
      {
        key: 'catatan',
        label: 'Catatan',
        width: 26,
        align: 'left',
        group: 'editable',
        formatHint: 'Catatan kesehatan/pengukuran (opsional)',
        example: 'Kondisi sehat',
        aliases: ['catatan', 'keterangan'],
      },
    ],
  },
  Siswa: {
    key: 'Siswa',
    title: 'DATA PESERTA DIDIK BARU / MUTASI MASUK',
    shortLabel: 'Peserta Didik (Siswa)',
    supportsScope: true,
    uniqueField: 'nis',
    instructionSummary:
      'Kolom bertanda (*) wajib diisi. Pada template Per Kelas / Per Tingkat, kolom Rombel sudah disiapkan sesuai cakupan.',
    tips: [
      'NIS harus unik dan tidak boleh sama dengan siswa yang sudah terdaftar.',
      'Jenis Kelamin isi dengan huruf L (Laki-laki) atau P (Perempuan).',
      'NIK (16 digit) dan NISN (10 digit) opsional namun disarankan untuk kelengkapan Dapodik.',
      'Baris kosong di bawah data tidak perlu dihapus; sistem otomatis hanya membaca baris yang terisi.',
    ],
    columns: [
      {
        key: 'no',
        label: 'No',
        width: 6,
        align: 'center',
        group: 'identity',
        formatHint: 'Nomor urut',
        example: '1',
        aliases: ['no', 'no.', 'nomor'],
      },
      {
        key: 'nis',
        label: 'NIS *',
        width: 16,
        required: true,
        align: 'center',
        group: 'editable',
        formatHint: 'Nomor Induk Siswa (unik)',
        example: '262705001',
        aliases: ['nis', 'nipd', 'nomor induk'],
      },
      {
        key: 'nama',
        label: 'Nama Lengkap Siswa *',
        width: 32,
        required: true,
        align: 'left',
        group: 'editable',
        formatHint: 'Nama lengkap sesuai akta/KK',
        example: 'Muhammad Rafi Pratama',
        aliases: ['nama', 'nama siswa', 'nama lengkap', 'nama lengkap siswa', 'name'],
      },
      {
        key: 'jk',
        label: 'JK (L/P) *',
        width: 12,
        required: true,
        align: 'center',
        group: 'editable',
        formatHint: 'Isi L atau P',
        example: 'L',
        aliases: ['jk', 'l/p', 'jk (l/p)', 'jenis kelamin', 'gender'],
      },
      {
        key: 'rombel',
        label: 'Rombel / Kelas *',
        width: 16,
        required: true,
        align: 'center',
        group: 'meta',
        formatHint: 'Contoh: 1A, 2B, 5A, 6C',
        example: '5A',
        aliases: ['rombel', 'kelas', 'rombel / kelas', 'rombongan belajar'],
      },
      {
        key: 'nisn',
        label: 'NISN (10 Digit)',
        width: 18,
        align: 'center',
        group: 'editable',
        formatHint: '10 digit angka (opsional)',
        example: '0154321987',
        aliases: ['nisn', 'nisn (10 digit)'],
      },
      {
        key: 'nik',
        label: 'NIK (16 Digit)',
        width: 22,
        align: 'center',
        group: 'editable',
        formatHint: '16 digit angka sesuai KK (opsional)',
        example: '3201012305150002',
        aliases: ['nik', 'nik (16 digit)', 'no nik'],
      },
    ],
  },
  Rombel: {
    key: 'Rombel',
    title: 'DATA ROMBONGAN BELAJAR (KELAS)',
    shortLabel: 'Rombongan Belajar',
    supportsScope: true,
    uniqueField: 'nama',
    instructionSummary:
      'Kolom bertanda (*) wajib diisi. Nama rombel reguler menggunakan format tingkat + huruf, misalnya 1A, 4B, 6A.',
    tips: [
      'Nama rombel harus unik dan belum terdaftar pada periode aktif.',
      'Tingkat diisi angka 1 s.d. 6 untuk jenjang SD.',
      'Wali Kelas & Ruang akan otomatis disinkronkan ke modul Kelas & Kehadiran dan Rapor.',
    ],
    columns: [
      {
        key: 'no',
        label: 'No',
        width: 6,
        align: 'center',
        group: 'identity',
        formatHint: 'Nomor urut',
        example: '1',
        aliases: ['no', 'no.'],
      },
      {
        key: 'nama',
        label: 'Nama Rombel *',
        width: 18,
        required: true,
        align: 'center',
        group: 'editable',
        formatHint: 'Kode kelas (misal: 5A, 5B)',
        example: '5A',
        aliases: ['nama', 'nama rombel', 'rombel', 'kelas'],
      },
      {
        key: 'tingkat',
        label: 'Tingkat *',
        width: 13,
        required: true,
        align: 'center',
        group: 'meta',
        formatHint: 'Angka 1 sampai 6',
        example: '5',
        aliases: ['tingkat', 'tingkat kelas', 'grade'],
      },
      {
        key: 'kurikulum',
        label: 'Kurikulum',
        width: 24,
        align: 'left',
        group: 'meta',
        formatHint: 'Kurikulum Merdeka / Kurikulum 2013',
        example: 'Kurikulum Merdeka',
        aliases: ['kurikulum', 'curriculum'],
      },
      {
        key: 'wali_kelas',
        label: 'Wali Kelas',
        width: 28,
        align: 'left',
        group: 'editable',
        formatHint: 'Nama lengkap wali kelas',
        example: 'Sari Dewi, S.Pd.',
        aliases: ['wali_kelas', 'wali kelas', 'guru kelas'],
      },
      {
        key: 'ruang',
        label: 'Ruang Kelas',
        width: 22,
        align: 'left',
        group: 'editable',
        formatHint: 'Nama ruang kelas',
        example: 'Ruang Kelas 5A',
        aliases: ['ruang', 'ruang kelas', 'ruangan'],
      },
      {
        key: 'kapasitas',
        label: 'Kapasitas',
        width: 14,
        align: 'center',
        group: 'editable',
        formatHint: 'Maksimal siswa (default 28)',
        example: '28',
        aliases: ['kapasitas', 'daya tampung', 'maks siswa'],
      },
    ],
  },
  Jadwal: {
    key: 'Jadwal',
    title: 'DATA JADWAL PEMBELAJARAN SEKOLAH',
    shortLabel: 'Jadwal Pendidikan',
    supportsScope: true,
    uniqueField: null,
    instructionSummary:
      'Kolom bertanda (*) wajib diisi. Format Jam menggunakan rentang HH:MM - HH:MM (contoh: 07:30 - 09:00).',
    tips: [
      'Hari valid: Senin, Selasa, Rabu, Kamis, atau Jumat.',
      'Pada template Per Kelas / Per Tingkat, kolom Rombel sudah terisi sesuai cakupan kelas.',
      'Sistem akan otomatis mendeteksi bentrok guru, rombel, atau ruangan setelah diimpor.',
    ],
    columns: [
      {
        key: 'no',
        label: 'No',
        width: 6,
        align: 'center',
        group: 'identity',
        formatHint: 'Nomor urut',
        example: '1',
        aliases: ['no', 'no.'],
      },
      {
        key: 'hari',
        label: 'Hari *',
        width: 14,
        required: true,
        align: 'center',
        group: 'editable',
        formatHint: 'Senin / Selasa / Rabu / Kamis / Jumat',
        example: 'Senin',
        aliases: ['hari', 'day'],
      },
      {
        key: 'jam',
        label: 'Jam Pelajaran *',
        width: 19,
        required: true,
        align: 'center',
        group: 'editable',
        formatHint: 'Format HH:MM - HH:MM',
        example: '07:30 - 09:00',
        aliases: ['jam', 'jam pelajaran', 'waktu', 'pukul'],
      },
      {
        key: 'rombel',
        label: 'Rombel *',
        width: 14,
        required: true,
        align: 'center',
        group: 'meta',
        formatHint: 'Kode kelas (misal: 5A)',
        example: '5A',
        aliases: ['rombel', 'kelas'],
      },
      {
        key: 'mapel',
        label: 'Mata Pelajaran *',
        width: 28,
        required: true,
        align: 'left',
        group: 'editable',
        formatHint: 'Nama mata pelajaran',
        example: 'Matematika',
        aliases: ['mapel', 'mata pelajaran', 'pelajaran'],
      },
      {
        key: 'guru',
        label: 'Guru Pengampu',
        width: 28,
        align: 'left',
        group: 'editable',
        formatHint: 'Nama lengkap guru pengampu',
        example: 'Ahmad Fauzi, S.Pd.',
        aliases: ['guru', 'guru pengampu', 'nama guru', 'pengampu'],
      },
      {
        key: 'ruang',
        label: 'Ruang',
        width: 20,
        align: 'left',
        group: 'editable',
        formatHint: 'Ruang belajar / Lab / Lapangan',
        example: 'Ruang Kelas 5A',
        aliases: ['ruang', 'ruangan', 'lokasi'],
      },
    ],
  },
  GTK: {
    key: 'GTK',
    title: 'DATA GURU & TENAGA KEPENDIDIKAN (GTK)',
    shortLabel: 'Guru & Tenaga Kependidikan',
    supportsScope: false,
    uniqueField: 'nik',
    instructionSummary:
      'Kolom bertanda (*) wajib diisi. Data Guru aktif yang diimpor akan otomatis tersinkron ke seluruh modul aplikasi.',
    tips: [
      'NIK harus unik (16 digit angka); awali teks panjang dengan format teks agar tidak menjadi angka ilmiah di Excel.',
      'Kategori isi dengan "Guru" atau "Tendik".',
      'Status Kepegawaian: PNS, PPPK, GTY/PTY, Guru Honor Sekolah, atau Tenaga Honor Sekolah.',
      'Email guru digunakan untuk penautan otomatis saat guru login ke aplikasi.',
    ],
    columns: [
      {
        key: 'no',
        label: 'No',
        width: 6,
        align: 'center',
        group: 'identity',
        formatHint: 'Nomor urut',
        example: '1',
        aliases: ['no', 'no.'],
      },
      {
        key: 'nama',
        label: 'Nama Lengkap & Gelar *',
        width: 30,
        required: true,
        align: 'left',
        group: 'editable',
        formatHint: 'Nama lengkap beserta gelar',
        example: 'Ahmad Fauzi, S.Pd.',
        aliases: ['nama', 'nama lengkap', 'nama lengkap & gelar', 'nama guru', 'nama gtk'],
      },
      {
        key: 'nik',
        label: 'NIK (16 Digit) *',
        width: 22,
        required: true,
        align: 'center',
        group: 'editable',
        formatHint: '16 digit angka unik',
        example: '3201011205850001',
        aliases: ['nik', 'nik (16 digit)'],
      },
      {
        key: 'nuptk',
        label: 'NUPTK',
        width: 20,
        align: 'center',
        group: 'editable',
        formatHint: '16 digit NUPTK (opsional)',
        example: '1844763664130122',
        aliases: ['nuptk'],
      },
      {
        key: 'nip',
        label: 'NIP (ASN)',
        width: 22,
        align: 'center',
        group: 'editable',
        formatHint: '18 digit NIP bagi PNS/PPPK',
        example: '198505122010011004',
        aliases: ['nip', 'nip (asn)'],
      },
      {
        key: 'jk',
        label: 'JK (L/P)',
        width: 11,
        align: 'center',
        group: 'editable',
        formatHint: 'L atau P',
        example: 'L',
        aliases: ['jk', 'l/p', 'jk (l/p)', 'jenis kelamin'],
      },
      {
        key: 'kategori',
        label: 'Kategori GTK',
        width: 15,
        align: 'center',
        group: 'meta',
        formatHint: 'Guru atau Tendik',
        example: 'Guru',
        aliases: ['kategori', 'kategori gtk'],
      },
      {
        key: 'status_kepegawaian',
        label: 'Status Kepegawaian',
        width: 22,
        align: 'left',
        group: 'editable',
        formatHint: 'PNS / PPPK / GTY / Honor',
        example: 'PNS',
        aliases: ['status_kepegawaian', 'status kepegawaian', 'status'],
      },
      {
        key: 'jenis_ptk',
        label: 'Jenis GTK',
        width: 22,
        align: 'left',
        group: 'editable',
        formatHint: 'Guru Kelas / Guru Mapel / Tendik',
        example: 'Guru Kelas',
        aliases: ['jenis_ptk', 'jenis gtk', 'jenis ptk'],
      },
      {
        key: 'email',
        label: 'Email Aktif',
        width: 28,
        align: 'left',
        group: 'editable',
        formatHint: 'Email login akun sekolah',
        example: 'ahmad.fauzi@sekolah.sch.id',
        aliases: ['email', 'email aktif', 'surel'],
      },
    ],
  },
  Sarpras: {
    key: 'Sarpras',
    title: 'DATA RUANGAN & PRASARANA SEKOLAH',
    shortLabel: 'Ruangan Prasarana',
    supportsScope: false,
    uniqueField: null,
    instructionSummary:
      'Kolom bertanda (*) wajib diisi. Kondisi valid: Baik, Rusak Ringan, Rusak Sedang, atau Rusak Berat.',
    tips: [
      'Pastikan nama Bangunan sesuai dengan data Bangunan pada modul Sarpras.',
      'Luas (m²) dan Kapasitas diisi angka positif.',
    ],
    columns: [
      {
        key: 'no',
        label: 'No',
        width: 6,
        align: 'center',
        group: 'identity',
        formatHint: 'Nomor urut',
        example: '1',
        aliases: ['no', 'no.'],
      },
      {
        key: 'kode',
        label: 'Kode Ruang',
        width: 15,
        align: 'center',
        group: 'editable',
        formatHint: 'Kode inventaris ruang',
        example: 'R-KLS-5A',
        aliases: ['kode', 'kode ruang'],
      },
      {
        key: 'nama',
        label: 'Nama Ruang *',
        width: 26,
        required: true,
        align: 'left',
        group: 'editable',
        formatHint: 'Nama ruangan',
        example: 'Ruang Kelas 5A',
        aliases: ['nama', 'nama ruang', 'ruang'],
      },
      {
        key: 'jenis',
        label: 'Jenis Ruang *',
        width: 24,
        required: true,
        align: 'left',
        group: 'editable',
        formatHint: 'Ruang Teori/Kelas, Lab, Perpustakaan, dll.',
        example: 'Ruang Teori/Kelas',
        aliases: ['jenis', 'jenis ruang'],
      },
      {
        key: 'bangunan',
        label: 'Nama Bangunan',
        width: 22,
        align: 'left',
        group: 'editable',
        formatHint: 'Gedung/Bangunan induk',
        example: 'Gedung Utama A',
        aliases: ['bangunan', 'nama bangunan', 'gedung'],
      },
      {
        key: 'lantai',
        label: 'Lantai',
        width: 10,
        align: 'center',
        group: 'editable',
        formatHint: 'Angka lantai (1, 2, ...)',
        example: '1',
        aliases: ['lantai'],
      },
      {
        key: 'luas',
        label: 'Luas (m²)',
        width: 13,
        align: 'center',
        group: 'editable',
        formatHint: 'Luas dalam m²',
        example: '56',
        aliases: ['luas', 'luas (m2)', 'luas (m²)'],
      },
      {
        key: 'kapasitas',
        label: 'Kapasitas',
        width: 13,
        align: 'center',
        group: 'editable',
        formatHint: 'Jumlah kursi/siswa',
        example: '28',
        aliases: ['kapasitas'],
      },
      {
        key: 'kondisi',
        label: 'Kondisi',
        width: 17,
        align: 'center',
        group: 'meta',
        formatHint: 'Baik / Rusak Ringan / Rusak Sedang / Rusak Berat',
        example: 'Baik',
        aliases: ['kondisi', 'kondisi ruang'],
      },
    ],
  },
};

// ============================================================
// COLOR & STYLE PALETTE (Clean Indonesian School Admin Theme)
// ============================================================

const THIN_BORDER = {
  top: { style: 'thin' as const, color: { rgb: 'CBD5E1' } },
  bottom: { style: 'thin' as const, color: { rgb: 'CBD5E1' } },
  left: { style: 'thin' as const, color: { rgb: 'CBD5E1' } },
  right: { style: 'thin' as const, color: { rgb: 'CBD5E1' } },
};

const EDITABLE_BORDER = {
  top: { style: 'thin' as const, color: { rgb: '93C5FD' } },
  bottom: { style: 'thin' as const, color: { rgb: '93C5FD' } },
  left: { style: 'thin' as const, color: { rgb: '93C5FD' } },
  right: { style: 'thin' as const, color: { rgb: '93C5FD' } },
};

const STYLE_TITLE_BANNER: CellStyle = {
  fill: { patternType: 'solid', fgColor: { rgb: '0F3D5E' } },
  font: { name: 'Arial', sz: 13, bold: true, color: { rgb: 'FFFFFF' } },
  alignment: { horizontal: 'left', vertical: 'center', wrapText: true },
};

const STYLE_META_BAR: CellStyle = {
  fill: { patternType: 'solid', fgColor: { rgb: 'E0F2FE' } },
  font: { name: 'Arial', sz: 9.5, bold: true, color: { rgb: '0C4A6E' } },
  alignment: { horizontal: 'left', vertical: 'center', wrapText: true },
  border: {
    bottom: { style: 'thin', color: { rgb: 'BAE6FD' } },
  },
};

const STYLE_HINT_BAR: CellStyle = {
  fill: { patternType: 'solid', fgColor: { rgb: 'FFFBEB' } },
  font: { name: 'Arial', sz: 9, italic: true, color: { rgb: '92400E' } },
  alignment: { horizontal: 'left', vertical: 'center', wrapText: true },
  border: {
    bottom: { style: 'thin', color: { rgb: 'FDE68A' } },
  },
};

function makeHeaderCellStyle(group?: TemplateColumnSpec['group'], required?: boolean): CellStyle {
  let fill = '0369A1';
  if (group === 'identity') fill = '334155';
  else if (group === 'meta') fill = '1D4ED8';
  else if (group === 'editable') fill = required ? '0F766E' : '0284C7';
  return {
    fill: { patternType: 'solid', fgColor: { rgb: fill } },
    font: { name: 'Arial', sz: 10, bold: true, color: { rgb: 'FFFFFF' } },
    alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
    border: {
      top: { style: 'thin', color: { rgb: '0F172A' } },
      bottom: { style: 'medium', color: { rgb: '0F172A' } },
      left: { style: 'thin', color: { rgb: '64748B' } },
      right: { style: 'thin', color: { rgb: '64748B' } },
    },
  };
}

function makeDataCellStyle(params: {
  rowIdx: number;
  align: 'left' | 'center' | 'right';
  group?: TemplateColumnSpec['group'];
  isPeriodikPrefilled?: boolean;
}): CellStyle {
  const { rowIdx, align, group, isPeriodikPrefilled } = params;
  const isZebra = rowIdx % 2 === 1;
  let fillRgb = isZebra ? 'F8FAFC' : 'FFFFFF';
  let fontColor = '0F172A';
  let border = THIN_BORDER;

  if (isPeriodikPrefilled) {
    if (group === 'identity') {
      fillRgb = isZebra ? 'F1F5F9' : 'F8FAFC';
      fontColor = '334155';
    } else if (group === 'editable') {
      fillRgb = isZebra ? 'F0FDF4' : 'FFFFFF';
      border = EDITABLE_BORDER;
    }
  } else if (group === 'identity') {
    fillRgb = 'F8FAFC';
    fontColor = '64748B';
  } else if (group === 'meta') {
    fillRgb = isZebra ? 'EFF6FF' : 'F8FAFC';
    fontColor = '1E3A8A';
  }

  return {
    fill: { patternType: 'solid', fgColor: { rgb: fillRgb } },
    font: { name: 'Arial', sz: 10, color: { rgb: fontColor } },
    alignment: { horizontal: align, vertical: 'center', wrapText: false },
    border,
  };
}

function sanitizeSheetName(raw: string, used: Set<string>): string {
  const cleaned =
    raw
      .replace(/[\\/?*[\]:]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 31) || 'Data';
  let candidate = cleaned;
  let i = 2;
  while (used.has(candidate)) {
    const suffix = ` (${i})`;
    candidate = `${cleaned.slice(0, Math.max(1, 31 - suffix.length))}${suffix}`;
    i++;
  }
  used.add(candidate);
  return candidate;
}

function sanitizeFilenamePart(raw: string): string {
  return raw
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
}

export function extractGradeFromRombel(rombel: string | undefined | null): GradeLevel | null {
  const clean = normalizeRombelLabel(String(rombel || '')) || String(rombel || '').trim().toUpperCase();
  const match = clean.match(/^([1-6])/);
  if (!match) return null;
  return Number(match[1]) as GradeLevel;
}

export function formatScopeLabel(scope: ImportScopeSelection): string {
  if (scope.mode === 'kelas' && scope.rombel) {
    const g = extractGradeFromRombel(scope.rombel);
    return g ? `Kelas ${scope.rombel} (Tingkat ${g})` : `Kelas ${scope.rombel}`;
  }
  if (scope.mode === 'tingkat' && scope.grade) {
    return `Tingkat ${scope.grade} (Kelas ${scope.grade})`;
  }
  return 'Semua Kelas (Seluruh Sekolah)';
}

export function buildTemplateFilename(params: {
  entity: DapodikImportEntityKey;
  scope: ImportScopeSelection;
  school?: SchoolProfile;
  format: 'xlsx' | 'csv';
}): string {
  const { entity, scope, school, format } = params;
  const schema = DAPODIK_IMPORT_ENTITY_SCHEMAS[entity];
  const schoolSlug = sanitizeFilenamePart(school?.schoolName || '');
  let scopeSlug = 'Semua';
  if (schema.supportsScope) {
    if (scope.mode === 'kelas' && scope.rombel) {
      scopeSlug = `Kelas_${sanitizeFilenamePart(scope.rombel)}`;
    } else if (scope.mode === 'tingkat' && scope.grade) {
      scopeSlug = `Tingkat_${scope.grade}`;
    }
  } else {
    scopeSlug = 'Sekolah';
  }
  const parts = ['Template', entity, scopeSlug, schoolSlug || 'DataPokok'].filter(Boolean);
  return `${parts.join('_')}.${format}`;
}

function getScopedRombelsForGrade(
  grade: GradeLevel,
  availableRombels: ReadonlyArray<RombelId>,
): RombelId[] {
  const matching = availableRombels
    .filter((r) => extractGradeFromRombel(r) === grade)
    .slice()
    .sort(compareRombelIds);
  if (matching.length > 0) return matching;
  return [`${grade}A`];
}

function applyStyledSheetLayout(params: {
  title: string;
  metaLine: string;
  hintLine: string;
  columns: TemplateColumnSpec[];
  dataRows: Array<Array<string | number>>;
  isPeriodikPrefilled?: boolean;
}): WorkSheet {
  const { title, metaLine, hintLine, columns, dataRows, isPeriodikPrefilled } = params;
  const colCount = columns.length;
  const emptyBannerTail = Array(Math.max(0, colCount - 1)).fill('');

  const aoa: Array<Array<string | number>> = [
    [title, ...emptyBannerTail],
    [metaLine, ...emptyBannerTail],
    [hintLine, ...emptyBannerTail],
    Array(colCount).fill(''),
    columns.map((c) => c.label),
    ...dataRows,
  ];

  const ws = XLSX.utils.aoa_to_sheet(aoa);

  const merges: Range[] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: colCount - 1 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: colCount - 1 } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: colCount - 1 } },
  ];
  ws['!merges'] = merges;
  ws['!cols'] = columns.map((c) => ({ wch: c.width }));
  ws['!rows'] = [
    { hpt: 30 },
    { hpt: 22 },
    { hpt: 21 },
    { hpt: 8 },
    { hpt: 28 },
    ...dataRows.map(() => ({ hpt: 22 })),
  ];

  const lastColLetter = XLSX.utils.encode_col(colCount - 1);
  ws['!autofilter'] = { ref: `A5:${lastColLetter}${5 + Math.max(1, dataRows.length)}` };

  // Style banner rows across all columns so borders/fills look solid everywhere
  for (let c = 0; c < colCount; c++) {
    const addr0 = XLSX.utils.encode_cell({ r: 0, c });
    const addr1 = XLSX.utils.encode_cell({ r: 1, c });
    const addr2 = XLSX.utils.encode_cell({ r: 2, c });
    if (ws[addr0]) ws[addr0].s = STYLE_TITLE_BANNER;
    if (ws[addr1]) ws[addr1].s = STYLE_META_BAR;
    if (ws[addr2]) ws[addr2].s = STYLE_HINT_BAR;
  }

  // Style header row (row index 4)
  for (let c = 0; c < colCount; c++) {
    const addr = XLSX.utils.encode_cell({ r: 4, c });
    if (ws[addr]) {
      ws[addr].s = makeHeaderCellStyle(columns[c].group, columns[c].required);
    }
  }

  // Style data rows (row index 5+)
  for (let r = 0; r < dataRows.length; r++) {
    for (let c = 0; c < colCount; c++) {
      const addr = XLSX.utils.encode_cell({ r: r + 5, c });
      if (!ws[addr]) {
        ws[addr] = { t: 's', v: '' };
      }
      // Force string cell type on NIS/NIK/NUPTK/NIP so Excel keeps leading zeros
      const colKey = columns[c].key;
      if (
        (colKey === 'nis' || colKey === 'nik' || colKey === 'nisn' || colKey === 'nuptk' || colKey === 'nip') &&
        ws[addr].v !== ''
      ) {
        ws[addr].t = 's';
        ws[addr].v = String(ws[addr].v);
      }
      ws[addr].s = makeDataCellStyle({
        rowIdx: r,
        align: columns[c].align || 'left',
        group: columns[c].group,
        isPeriodikPrefilled,
      });
    }
  }

  return ws;
}

function buildGuideSheet(params: {
  schema: EntityTemplateSchema;
  scope: ImportScopeSelection;
  school?: SchoolProfile;
  sheetSummary: string[];
}): WorkSheet {
  const { schema, scope, school, sheetSummary } = params;
  const schoolLine = school
    ? `${school.schoolName}${school.npsn ? ` (NPSN: ${school.npsn})` : ''} · TA ${school.academicYear} Semester ${school.semester}`
    : 'Data Pokok Sekolah';

  const rows: Array<Array<string>> = [
    [`PANDUAN PENGISIAN TEMPLATE — ${schema.shortLabel.toUpperCase()}`, '', '', ''],
    [`${schoolLine}  |  Cakupan: ${schema.supportsScope ? formatScopeLabel(scope) : 'Seluruh Sekolah'}`, '', '', ''],
    ['', '', '', ''],
    ['Nama Kolom', 'Wajib?', 'Format & Keterangan', 'Contoh Pengisian'],
    ...schema.columns.map((c) => [
      c.label,
      c.required ? 'WAJIB' : 'Opsional',
      c.formatHint,
      c.example,
    ]),
    ['', '', '', ''],
    ['DAFTAR SHEET DATA & TIPS PENTING', '', '', ''],
    [`Sheet Data: ${sheetSummary.join(', ')}`, '', '', ''],
    ...schema.tips.map((tip, idx) => [`${idx + 1}. ${tip}`, '', '', '']),
  ];

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [{ wch: 26 }, { wch: 12 }, { wch: 44 }, { wch: 28 }];

  const tipStartRow = 4 + schema.columns.length + 1;
  const merges: Range[] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 3 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 3 } },
    { s: { r: tipStartRow, c: 0 }, e: { r: tipStartRow, c: 3 } },
    { s: { r: tipStartRow + 1, c: 0 }, e: { r: tipStartRow + 1, c: 3 } },
    ...schema.tips.map((_, i) => ({
      s: { r: tipStartRow + 2 + i, c: 0 },
      e: { r: tipStartRow + 2 + i, c: 3 },
    })),
  ];
  ws['!merges'] = merges;
  ws['!rows'] = [
    { hpt: 28 },
    { hpt: 22 },
    { hpt: 10 },
    { hpt: 24 },
    ...schema.columns.map(() => ({ hpt: 21 })),
    { hpt: 12 },
    { hpt: 24 },
    { hpt: 22 },
    ...schema.tips.map(() => ({ hpt: 22 })),
  ];

  for (let c = 0; c < 4; c++) {
    const a0 = XLSX.utils.encode_cell({ r: 0, c });
    const a1 = XLSX.utils.encode_cell({ r: 1, c });
    const a3 = XLSX.utils.encode_cell({ r: 3, c });
    const aTipHdr = XLSX.utils.encode_cell({ r: tipStartRow, c });
    if (ws[a0]) ws[a0].s = STYLE_TITLE_BANNER;
    if (ws[a1]) ws[a1].s = STYLE_META_BAR;
    if (ws[a3]) ws[a3].s = makeHeaderCellStyle('identity', false);
    if (ws[aTipHdr]) {
      ws[aTipHdr].s = {
        fill: { patternType: 'solid', fgColor: { rgb: '1E3A8A' } },
        font: { name: 'Arial', sz: 10, bold: true, color: { rgb: 'FFFFFF' } },
        alignment: { horizontal: 'left', vertical: 'center', wrapText: true },
      };
    }
  }

  for (let i = 0; i < schema.columns.length; i++) {
    const r = 4 + i;
    const isReq = Boolean(schema.columns[i].required);
    for (let c = 0; c < 4; c++) {
      const addr = XLSX.utils.encode_cell({ r, c });
      if (!ws[addr]) ws[addr] = { t: 's', v: '' };
      ws[addr].s = {
        fill: {
          patternType: 'solid',
          fgColor: { rgb: i % 2 === 1 ? 'F8FAFC' : 'FFFFFF' },
        },
        font: {
          name: 'Arial',
          sz: 9.5,
          bold: c === 0 || (c === 1 && isReq),
          color: { rgb: c === 1 && isReq ? 'B91C1C' : '1E293B' },
        },
        alignment: {
          horizontal: c === 1 ? 'center' : 'left',
          vertical: 'center',
          wrapText: true,
        },
        border: THIN_BORDER,
      };
    }
  }

  for (let i = 0; i < schema.tips.length + 1; i++) {
    const r = tipStartRow + 1 + i;
    for (let c = 0; c < 4; c++) {
      const addr = XLSX.utils.encode_cell({ r, c });
      if (!ws[addr]) ws[addr] = { t: 's', v: '' };
      ws[addr].s = {
        fill: { patternType: 'solid', fgColor: { rgb: i === 0 ? 'F0F9FF' : 'FFFBEB' } },
        font: {
          name: 'Arial',
          sz: 9.5,
          bold: i === 0,
          color: { rgb: i === 0 ? '0C4A6E' : '78350F' },
        },
        alignment: { horizontal: 'left', vertical: 'center', wrapText: true },
        border: THIN_BORDER,
      };
    }
  }

  return ws;
}

export interface BuildStyledTemplateParams {
  entity: DapodikImportEntityKey;
  scope: ImportScopeSelection;
  school?: SchoolProfile;
  students: ReadonlyArray<Student>;
  pdExtended: Record<string, DapodikPdExtended>;
  availableRombels: ReadonlyArray<RombelId>;
  rombelItems?: ReadonlyArray<DapodikRombelItem>;
  kurikulumDefault?: string;
}

export interface BuildStyledTemplateResult {
  bytes: Uint8Array;
  filename: string;
  sheetNames: string[];
  dataSheetCount: number;
}

const DEFAULT_BLANK_ROWS = 25;

function buildPeriodikRowsForStudents(
  list: ReadonlyArray<Student>,
  pdExtended: Record<string, DapodikPdExtended>,
  activeYear: string,
  activeSemester: Semester,
  fallbackRombel?: string,
): Array<Array<string | number>> {
  const sorted = [...list].sort(
    (a, b) =>
      compareRombelIds(a.rombel, b.rombel) ||
      a.name.localeCompare(b.name, 'id', { sensitivity: 'base' }),
  );
  if (sorted.length === 0) {
    return Array.from({ length: 15 }, (_, idx) => [
      idx + 1,
      '',
      '',
      '',
      fallbackRombel || '',
      activeYear,
      activeSemester,
      '',
      '',
      '',
      '',
      '',
      '',
      '',
    ]);
  }
  return sorted.map((student, idx) => {
    const ext = pdExtended[student.id];
    const existing = (ext?.periodikHistory || []).find(
      (h) => h.tahun_ajaran.trim() === activeYear && h.semester === activeSemester,
    );
    return [
      idx + 1,
      student.nis,
      student.name,
      student.gender,
      student.rombel,
      activeYear,
      activeSemester,
      existing?.tinggi_cm || '',
      existing?.berat_kg || '',
      existing?.lingkar_kepala_cm || '',
      existing?.jarak_rumah_km || ext?.jarak_rumah_km || '',
      existing?.waktu_tempuh_menit || ext?.waktu_tempuh_menit || '',
      existing?.jumlah_saudara ?? ext?.jumlah_saudara ?? '',
      existing?.catatan || '',
    ];
  });
}

function buildBlankScopedRows(params: {
  entity: Exclude<DapodikImportEntityKey, 'Periodik'>;
  rowCount: number;
  prefillRombel?: string;
  prefillTingkat?: string;
  kurikulumDefault: string;
}): Array<Array<string | number>> {
  const { entity, rowCount, prefillRombel = '', prefillTingkat = '', kurikulumDefault } = params;
  return Array.from({ length: rowCount }, (_, idx) => {
    const no = idx + 1;
    switch (entity) {
      case 'Siswa':
        return [no, '', '', '', prefillRombel, '', ''];
      case 'Rombel':
        return [no, prefillRombel, prefillTingkat, kurikulumDefault, '', '', 28];
      case 'Jadwal':
        return [no, '', '', prefillRombel, '', '', ''];
      case 'GTK':
        return [no, '', '', '', '', '', 'Guru', '', '', ''];
      case 'Sarpras':
        return [no, '', '', '', '', 1, '', '', 'Baik'];
    }
  });
}

/**
 * Generates a styled, multi-sheet-capable `.xlsx` template workbook with clean banners,
 * colored table headers, zebra-striped bordered cells, scoped sheets (Semua / Per Tingkat / Per Kelas),
 * and a dedicated `Panduan Pengisian` sheet.
 */
export function buildStyledDapodikTemplateBytes(
  params: BuildStyledTemplateParams,
): BuildStyledTemplateResult {
  const {
    entity,
    scope,
    school,
    students,
    pdExtended,
    availableRombels,
    kurikulumDefault = 'Kurikulum Merdeka',
  } = params;

  const schema = DAPODIK_IMPORT_ENTITY_SCHEMAS[entity];
  const effectiveScope: ImportScopeSelection = schema.supportsScope
    ? scope
    : { mode: 'all' };

  const activeYear = (school?.academicYear || '2026/2027').trim();
  const activeSemester: Semester = school?.semester === '2' ? '2' : '1';
  const schoolInfo = school
    ? `${school.schoolName}${school.npsn ? ` (NPSN: ${school.npsn})` : ''}  |  TA ${activeYear} · Semester ${activeSemester}`
    : `TA ${activeYear} · Semester ${activeSemester}`;

  const wb: WorkBook = XLSX.utils.book_new();
  const usedSheetNames = new Set<string>();
  const dataSheetNames: string[] = [];

  const appendDataSheet = (
    rawSheetName: string,
    titleSuffix: string,
    metaSuffix: string,
    dataRows: Array<Array<string | number>>,
    isPeriodikPrefilled = false,
  ) => {
    const sName = sanitizeSheetName(rawSheetName, usedSheetNames);
    const ws = applyStyledSheetLayout({
      title: `TEMPLATE ${schema.title} — ${titleSuffix}`,
      metaLine: `${schoolInfo}  |  ${metaSuffix}`,
      hintLine: `Petunjuk: ${schema.instructionSummary}`,
      columns: schema.columns,
      dataRows,
      isPeriodikPrefilled,
    });
    XLSX.utils.book_append_sheet(wb, ws, sName);
    dataSheetNames.push(sName);
  };

  if (effectiveScope.mode === 'kelas' && effectiveScope.rombel) {
    const targetRombel = effectiveScope.rombel.trim().toUpperCase();
    const targetGrade = extractGradeFromRombel(targetRombel);
    const wali =
      school?.homeroomTeachers?.[targetRombel]?.trim() ||
      school?.classProfiles?.[targetRombel]?.homeroomTeacher?.trim() ||
      '';
    const metaSuffix = `Cakupan: Kelas ${targetRombel}${targetGrade ? ` (Tingkat ${targetGrade})` : ''}${wali ? `  |  Wali Kelas: ${wali}` : ''}`;

    if (entity === 'Periodik') {
      const classStudents = students.filter((s) => s.rombel.toUpperCase() === targetRombel);
      const dataRows = buildPeriodikRowsForStudents(
        classStudents,
        pdExtended,
        activeYear,
        activeSemester,
        targetRombel,
      );
      appendDataSheet(
        `Kelas ${targetRombel}`,
        `KELAS ${targetRombel}`,
        metaSuffix,
        dataRows,
        classStudents.length > 0,
      );
    } else {
      const dataRows = buildBlankScopedRows({
        entity,
        rowCount: entity === 'Rombel' ? 5 : DEFAULT_BLANK_ROWS,
        prefillRombel: targetRombel,
        prefillTingkat: targetGrade ? String(targetGrade) : '',
        kurikulumDefault,
      });
      appendDataSheet(`Kelas ${targetRombel}`, `KELAS ${targetRombel}`, metaSuffix, dataRows);
    }
  } else if (effectiveScope.mode === 'tingkat' && effectiveScope.grade) {
    const targetGrade = effectiveScope.grade;
    const gradeRombels = getScopedRombelsForGrade(targetGrade, availableRombels);

    if (entity === 'Rombel') {
      const dataRows = buildBlankScopedRows({
        entity: 'Rombel',
        rowCount: 10,
        prefillRombel: '',
        prefillTingkat: String(targetGrade),
        kurikulumDefault,
      });
      appendDataSheet(
        `Tingkat ${targetGrade}`,
        `TINGKAT ${targetGrade}`,
        `Cakupan: Tingkat ${targetGrade} (Kelas ${targetGrade})`,
        dataRows,
      );
    } else {
      // Multi-sheet: one beautifully formatted sheet per rombel in that Tingkat!
      for (const rId of gradeRombels) {
        const wali =
          school?.homeroomTeachers?.[rId]?.trim() ||
          school?.classProfiles?.[rId]?.homeroomTeacher?.trim() ||
          '';
        const metaSuffix = `Cakupan: Tingkat ${targetGrade} · Kelas ${rId}${wali ? `  |  Wali Kelas: ${wali}` : ''}`;

        if (entity === 'Periodik') {
          const classStudents = students.filter((s) => s.rombel.toUpperCase() === rId.toUpperCase());
          const dataRows = buildPeriodikRowsForStudents(
            classStudents,
            pdExtended,
            activeYear,
            activeSemester,
            rId,
          );
          appendDataSheet(
            `Kelas ${rId}`,
            `TINGKAT ${targetGrade} · KELAS ${rId}`,
            metaSuffix,
            dataRows,
            classStudents.length > 0,
          );
        } else {
          const dataRows = buildBlankScopedRows({
            entity,
            rowCount: DEFAULT_BLANK_ROWS,
            prefillRombel: rId,
            prefillTingkat: String(targetGrade),
            kurikulumDefault,
          });
          appendDataSheet(`Kelas ${rId}`, `TINGKAT ${targetGrade} · KELAS ${rId}`, metaSuffix, dataRows);
        }
      }
    }
  } else {
    // mode === 'all'
    if (entity === 'Periodik') {
      const dataRows = buildPeriodikRowsForStudents(
        students,
        pdExtended,
        activeYear,
        activeSemester,
      );
      appendDataSheet(
        'Data TB & BB (Semua)',
        'SEMUA KELAS',
        `Cakupan: Seluruh Sekolah (${students.length} siswa aktif)`,
        dataRows,
        students.length > 0,
      );
    } else {
      const dataRows = buildBlankScopedRows({
        entity,
        rowCount: DEFAULT_BLANK_ROWS,
        kurikulumDefault,
      });
      appendDataSheet(
        `Template ${entity}`,
        schema.supportsScope ? 'SEMUA KELAS' : 'SELURUH SEKOLAH',
        `Cakupan: ${schema.supportsScope ? 'Semua Kelas (Seluruh Sekolah)' : 'Seluruh Satuan Pendidikan'}`,
        dataRows,
      );
    }
  }

  // Append Panduan Pengisian sheet
  const guideSheetName = sanitizeSheetName('Panduan Pengisian', usedSheetNames);
  const wsGuide = buildGuideSheet({
    schema,
    scope: effectiveScope,
    school,
    sheetSummary: dataSheetNames,
  });
  XLSX.utils.book_append_sheet(wb, wsGuide, guideSheetName);

  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return {
    bytes: new Uint8Array(out),
    filename: buildTemplateFilename({
      entity,
      scope: effectiveScope,
      school,
      format: 'xlsx',
    }),
    sheetNames: [...wb.SheetNames],
    dataSheetCount: dataSheetNames.length,
  };
}

export function downloadStyledDapodikTemplateXlsx(
  params: BuildStyledTemplateParams,
): BuildStyledTemplateResult {
  const result = buildStyledDapodikTemplateBytes(params);
  const copy = new Uint8Array(result.bytes.length);
  copy.set(result.bytes);
  const blob = new Blob([copy.buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = result.filename;
  link.click();
  URL.revokeObjectURL(url);
  return result;
}

// ============================================================
// SMART MULTI-SHEET & STYLED-TEMPLATE PARSER WITH SCOPE SUPPORT
// ============================================================

function normalizeHeaderCell(val: unknown): string {
  return String(val ?? '')
    .replace(/\*/g, '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function isGuideOrMetaSheetName(name: string): boolean {
  const low = name.trim().toLowerCase();
  return (
    low.includes('panduan') ||
    low.includes('petunjuk') ||
    low.includes('guide') ||
    low.includes('readme') ||
    low === 'info'
  );
}

export function autoMapHeadersToEntity(
  headers: ReadonlyArray<string>,
  entity: DapodikImportEntityKey,
): Record<string, string> {
  const schema = DAPODIK_IMPORT_ENTITY_SCHEMAS[entity];
  const mapping: Record<string, string> = {};
  const normalizedHeaders = headers.map((h) => ({ raw: h, norm: normalizeHeaderCell(h) }));

  for (const col of schema.columns) {
    if (col.key === 'no') continue;
    const candidates = [
      col.key.toLowerCase(),
      normalizeHeaderCell(col.label),
      ...col.aliases.map((a) => normalizeHeaderCell(a)),
    ];
    // 1. Exact normalized match
    const exact = normalizedHeaders.find((h) => candidates.includes(h.norm));
    if (exact) {
      mapping[col.key] = exact.raw;
      continue;
    }
    // 2. Partial contains match for longer labels
    const partial = normalizedHeaders.find(
      (h) =>
        h.norm.length >= 3 &&
        candidates.some((cand) => cand.length >= 3 && (h.norm.includes(cand) || cand.includes(h.norm))),
    );
    if (partial) {
      mapping[col.key] = partial.raw;
    }
  }
  return mapping;
}

function detectHeaderRowIndex(rows: unknown[][], entity: DapodikImportEntityKey): number {
  const schema = DAPODIK_IMPORT_ENTITY_SCHEMAS[entity];
  const allAliases = new Set<string>();
  for (const col of schema.columns) {
    if (col.key === 'no') continue;
    allAliases.add(col.key.toLowerCase());
    allAliases.add(normalizeHeaderCell(col.label));
    for (const a of col.aliases) allAliases.add(normalizeHeaderCell(a));
  }

  const scanLimit = Math.min(rows.length, 15);
  let bestRow = 0;
  let bestScore = 0;

  for (let r = 0; r < scanLimit; r++) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;
    let score = 0;
    for (const cell of row) {
      const n = normalizeHeaderCell(cell);
      if (n && allAliases.has(n)) {
        score++;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestRow = r;
    }
  }

  return bestScore >= 2 ? bestRow : 0;
}

export interface ParsedScopedTableResult {
  headers: string[];
  mapping: Record<string, string>;
  rows: Array<Record<string, unknown>>;
  sheetNamesRead: string[];
  skippedOutOfScopeCount: number;
  skippedBlankRowsCount: number;
}

/**
 * Parses an uploaded `.xlsx` or `.csv` workbook for any non-Periodik Dapodik entity:
 * - Automatically ignores `Panduan Pengisian` sheets
 * - Scans past styled title/banner/instruction rows to detect the real header row
 * - Reads ALL data sheets in multi-sheet Per Tingkat workbooks
 * - Skips untouched blank template rows (rows that only have `No` / prefilled `Rombel` / `Tingkat` / defaults)
 * - Auto-fills `rombel` / `tingkat` from sheet name or selected scope
 * - Filters out rows outside the selected `Per Kelas` / `Per Tingkat` import scope and reports `skippedOutOfScopeCount`
 */
export function parseScopedEntityWorkbookBuffer(params: {
  buffer: ArrayBuffer | Uint8Array;
  entity: Exclude<DapodikImportEntityKey, 'Periodik'>;
  scope: ImportScopeSelection;
  maxRows?: number;
}): ParsedScopedTableResult {
  const { buffer, entity, scope, maxRows = 500 } = params;
  const schema = DAPODIK_IMPORT_ENTITY_SCHEMAS[entity];
  const effectiveScope: ImportScopeSelection = schema.supportsScope ? scope : { mode: 'all' };

  const wb = XLSX.read(buffer, { type: 'array' });
  const headerSet = new Set<string>();
  const collectedRows: Array<Record<string, unknown>> = [];
  const sheetNamesRead: string[] = [];
  let skippedOutOfScopeCount = 0;
  let skippedBlankRowsCount = 0;

  const requiredFieldKeys = schema.columns.filter((c) => c.required).map((c) => c.key);
  const meaningfulInputKeys = schema.columns
    .filter(
      (c) =>
        c.key !== 'no' &&
        c.key !== 'rombel' &&
        c.key !== 'tingkat' &&
        c.key !== 'kurikulum' &&
        c.key !== 'kapasitas' &&
        c.key !== 'kategori' &&
        c.key !== 'lantai' &&
        c.key !== 'kondisi',
    )
    .map((c) => c.key);

  for (const sheetName of wb.SheetNames) {
    if (isGuideOrMetaSheetName(sheetName)) continue;
    const sheet = wb.Sheets[sheetName];
    if (!sheet) continue;

    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: '',
      blankrows: false,
    });
    if (matrix.length === 0) continue;

    const headerRowIdx = detectHeaderRowIndex(matrix, entity);
    const rawHeaderRow = matrix[headerRowIdx];
    if (!Array.isArray(rawHeaderRow)) continue;

    const sheetHeaders: string[] = rawHeaderRow.map((h, i) => {
      const txt = String(h ?? '').replace(/[\r\n]+/g, ' ').trim();
      return txt || `Kolom_${i + 1}`;
    });
    sheetHeaders.forEach((h) => headerSet.add(h));

    const sheetMap = autoMapHeadersToEntity(sheetHeaders, entity);
    const sheetRombelHint = normalizeRombelLabel(sheetName) || '';
    const sheetGradeMatch = sheetName.match(/tingkat\s*([1-6])/i);
    const sheetGradeHint = sheetGradeMatch
      ? (Number(sheetGradeMatch[1]) as GradeLevel)
      : extractGradeFromRombel(sheetRombelHint);

    sheetNamesRead.push(sheetName);

    const rombelColHeader = sheetMap.rombel || 'Rombel';
    const tingkatColHeader = sheetMap.tingkat || 'Tingkat';

    for (let r = headerRowIdx + 1; r < matrix.length; r++) {
      const rawRow = matrix[r];
      if (!Array.isArray(rawRow)) continue;

      const obj: Record<string, unknown> = {};
      for (let c = 0; c < sheetHeaders.length; c++) {
        const val = rawRow[c];
        obj[sheetHeaders[c]] = val === null || val === undefined ? '' : String(val).trim();
      }

      // Detect blank template row (where all meaningful input columns are empty)
      const hasMeaningfulInput = meaningfulInputKeys.some((k) => {
        const colH = sheetMap[k];
        return colH ? String(obj[colH] ?? '').trim().length > 0 : false;
      });
      // For Rombel, `nama` is the primary input key (already inside meaningfulInputKeys)
      if (!hasMeaningfulInput) {
        const hasAnyRequired = requiredFieldKeys.some((k) => {
          if (k === 'rombel' || k === 'tingkat') return false;
          const colH = sheetMap[k];
          return colH ? String(obj[colH] ?? '').trim().length > 0 : false;
        });
        if (!hasAnyRequired) {
          skippedBlankRowsCount++;
          continue;
        }
      }

      // Skip sample/summary rows if user left them in
      const namaCol = sheetMap.nama;
      if (namaCol) {
        const namaLower = String(obj[namaCol] || '').trim().toLowerCase();
        if (namaLower === 'jumlah' || namaLower === 'total' || namaLower === 'rata-rata') {
          continue;
        }
      }

      // Apply sheet / scope fallback for Rombel & Tingkat
      if (entity === 'Siswa' || entity === 'Jadwal') {
        const existingRombel = sheetMap.rombel ? String(obj[sheetMap.rombel] || '').trim() : '';
        const normalizedRombel =
          normalizeRombelLabel(existingRombel) || existingRombel.toUpperCase();
        const fallbackRombel =
          effectiveScope.mode === 'kelas' && effectiveScope.rombel
            ? effectiveScope.rombel.toUpperCase()
            : sheetRombelHint;

        const resolvedRombel = normalizedRombel || fallbackRombel;
        if (!existingRombel && resolvedRombel) {
          obj[rombelColHeader] = resolvedRombel;
          headerSet.add(rombelColHeader);
        } else if (existingRombel && sheetMap.rombel && normalizedRombel) {
          obj[sheetMap.rombel] = normalizedRombel;
        }

        // Enforce scope filter
        if (effectiveScope.mode === 'kelas' && effectiveScope.rombel) {
          if (resolvedRombel && resolvedRombel.toUpperCase() !== effectiveScope.rombel.toUpperCase()) {
            skippedOutOfScopeCount++;
            continue;
          }
        } else if (effectiveScope.mode === 'tingkat' && effectiveScope.grade) {
          const rowGrade = extractGradeFromRombel(resolvedRombel) || sheetGradeHint;
          if (rowGrade && rowGrade !== effectiveScope.grade) {
            skippedOutOfScopeCount++;
            continue;
          }
        }
      } else if (entity === 'Rombel') {
        const rombelName = sheetMap.nama ? String(obj[sheetMap.nama] || '').trim().toUpperCase() : '';
        const existingTingkat = sheetMap.tingkat ? String(obj[sheetMap.tingkat] || '').trim() : '';
        const derivedGrade =
          (existingTingkat && /^[1-6]$/.test(existingTingkat)
            ? (Number(existingTingkat) as GradeLevel)
            : null) ||
          extractGradeFromRombel(rombelName) ||
          (effectiveScope.mode === 'tingkat' ? effectiveScope.grade || null : null) ||
          (effectiveScope.mode === 'kelas' ? extractGradeFromRombel(effectiveScope.rombel) : null) ||
          sheetGradeHint;

        if (!existingTingkat && derivedGrade) {
          obj[tingkatColHeader] = String(derivedGrade);
          headerSet.add(tingkatColHeader);
        }

        if (effectiveScope.mode === 'kelas' && effectiveScope.rombel) {
          if (rombelName && rombelName !== effectiveScope.rombel.toUpperCase()) {
            skippedOutOfScopeCount++;
            continue;
          }
        } else if (effectiveScope.mode === 'tingkat' && effectiveScope.grade) {
          if (derivedGrade && derivedGrade !== effectiveScope.grade) {
            skippedOutOfScopeCount++;
            continue;
          }
        }
      }

      collectedRows.push(obj);
      if (collectedRows.length >= maxRows) break;
    }

    if (collectedRows.length >= maxRows) break;
  }

  const headers = Array.from(headerSet);
  const mapping = autoMapHeadersToEntity(headers, entity);
  return {
    headers,
    mapping,
    rows: collectedRows,
    sheetNamesRead,
    skippedOutOfScopeCount,
    skippedBlankRowsCount,
  };
}
