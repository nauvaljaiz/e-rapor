import type { RombelId, SchoolProfile, Semester, Student } from '../types/rapor';
import type { DapodikPdExtended, DapodikPdPeriodikEntry } from '../types/dapodik';
import { compareRombelIds, normalizeRombelLabel } from './grading';
import { applyPeriodicRecord } from './dapodikValidation';
import { XLSX } from './xlsxLibrary';

export interface PeriodikExportParams {
  students: ReadonlyArray<Student>;
  pdExtended: Record<string, DapodikPdExtended>;
  school: SchoolProfile;
  rombelFilter?: string; // 'ALL' or specific rombel
  tahunAjaranFilter?: string; // 'ALL' or specific year
  semesterFilter?: 'ALL' | Semester;
}

export interface PeriodikExportResult {
  filename: string;
  activeStudentCount: number;
  historyRowCount: number;
  sheetNames: string[];
}

export interface ParsedPeriodikImportRow {
  rowIndex: number;
  sheetName: string;
  rawNis: string;
  rawName: string;
  rawRombel: string;
  matchedStudentId: string | null;
  matchedStudentName: string;
  matchedRombel: string;
  tahun_ajaran: string;
  semester: Semester;
  tinggi_cm: number | null;
  berat_kg: number | null;
  lingkar_kepala_cm: number | null;
  jarak_rumah_km: number | null;
  waktu_tempuh_menit: number | null;
  jumlah_saudara: number | null;
  catatan: string;
  errors: string[];
}

export interface PeriodikScopeFilter {
  mode: 'all' | 'tingkat' | 'kelas';
  grade?: number;
  rombel?: string;
}

export interface ParsedPeriodikImportResult {
  rows: ParsedPeriodikImportRow[];
  validRows: ParsedPeriodikImportRow[];
  matchedCount: number;
  unmatchedCount: number;
  invalidCount: number;
  skippedOutOfScopeCount: number;
  sheetNames: string[];
}

function normalizeText(val: unknown): string {
  if (val === null || val === undefined) return '';
  return String(val)
    .replace(/[\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeFilenamePart(raw: string): string {
  return raw
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
}

/**
 * Parses numeric values from Excel cells including Indonesian comma decimals ("32,5")
 * and suffixed units ("135 cm", "28.5 kg"). Returns null for empty/dash cells.
 */
export function parseNumericMeasurement(raw: unknown): { value: number | null; invalid: boolean } {
  if (raw === null || raw === undefined) return { value: null, invalid: false };
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return { value: null, invalid: true };
    return { value: Math.round(raw * 10) / 10, invalid: false };
  }
  const str = normalizeText(raw);
  if (!str || str === '-' || str === '—') return { value: null, invalid: false };
  const cleaned = str
    .replace(/\b(cm|kg|km|mnt|menit|orang|org)\b/gi, '')
    .replace(',', '.')
    .trim();
  if (!cleaned) return { value: null, invalid: false };
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return { value: null, invalid: true };
  return { value: Math.round(num * 10) / 10, invalid: false };
}

function parseSemesterCell(raw: unknown, fallback: Semester): Semester {
  const s = normalizeText(raw).toLowerCase();
  if (!s) return fallback;
  if (s === '2' || s.includes('genap') || s === 'ii' || s === 'sem 2' || s === 'semester 2') {
    return '2';
  }
  if (s === '1' || s.includes('ganjil') || s === 'i' || s === 'sem 1' || s === 'semester 1') {
    return '1';
  }
  return fallback;
}

function sortStudentsForExport(students: ReadonlyArray<Student>): Student[] {
  return [...students].sort(
    (a, b) =>
      compareRombelIds(a.rombel, b.rombel) ||
      a.name.localeCompare(b.name, 'id', { sensitivity: 'base' }),
  );
}

const PERIODIK_HEADERS = [
  'No',
  'NIS',
  'Nama Siswa',
  'JK',
  'Rombel',
  'Tahun Ajaran',
  'Semester',
  'Tinggi Badan (cm)',
  'Berat Badan (kg)',
  'Lingkar Kepala (cm)',
  'Jarak Rumah (km)',
  'Waktu Tempuh (mnt)',
  'Jumlah Saudara',
  'Catatan',
];

const PERIODIK_COL_WIDTHS = [
  { wch: 5 },
  { wch: 15 },
  { wch: 28 },
  { wch: 5 },
  { wch: 10 },
  { wch: 13 },
  { wch: 10 },
  { wch: 18 },
  { wch: 17 },
  { wch: 19 },
  { wch: 16 },
  { wch: 18 },
  { wch: 15 },
  { wch: 24 },
];

export function buildPeriodikExportFilename(school: SchoolProfile, rombelFilter?: string): string {
  const schoolSlug = sanitizeFilenamePart(school.schoolName || 'Sekolah');
  const yearSlug = sanitizeFilenamePart((school.academicYear || '2025-2026').replace(/\//g, '-'));
  const rombelSlug =
    rombelFilter && rombelFilter !== 'ALL' ? `_Kelas_${sanitizeFilenamePart(rombelFilter)}` : '';
  return `Data_TB_BB_Periodik_${schoolSlug || 'eRapor'}${rombelSlug}_${yearSlug}.xlsx`;
}

/**
 * Builds an Excel workbook containing:
 * 1. Sheet "Data TB & BB (Aktif)" — ALL active students for the current academicYear & semester
 *    (pre-filled with current values or blank, ready to edit and re-import directly!)
 * 2. Sheet "Semua Riwayat TB & BB" — ALL historical TB/BB records across all semesters.
 */
export function buildPeriodikXlsxBytes(params: PeriodikExportParams): {
  bytes: Uint8Array;
  meta: PeriodikExportResult;
} {
  const {
    students,
    pdExtended,
    school,
    rombelFilter = 'ALL',
    tahunAjaranFilter = 'ALL',
    semesterFilter = 'ALL',
  } = params;

  const activeYear = (school.academicYear || '2025/2026').trim();
  const activeSemester: Semester = school.semester === '2' ? '2' : '1';

  const filteredStudents = sortStudentsForExport(
    rombelFilter && rombelFilter !== 'ALL'
      ? students.filter((s) => s.rombel === rombelFilter)
      : students,
  );

  // Sheet 1: Active Period (all students, editable & re-importable)
  const activeSheetRows: Array<Array<string | number>> = [PERIODIK_HEADERS];
  filteredStudents.forEach((student, idx) => {
    const ext = pdExtended[student.id];
    const currentEntry = (ext?.periodikHistory || []).find(
      (h) => h.tahun_ajaran.trim() === activeYear && h.semester === activeSemester,
    );
    activeSheetRows.push([
      idx + 1,
      student.nis,
      student.name,
      student.gender,
      student.rombel,
      activeYear,
      activeSemester,
      currentEntry && currentEntry.tinggi_cm > 0 ? currentEntry.tinggi_cm : '',
      currentEntry && currentEntry.berat_kg > 0 ? currentEntry.berat_kg : '',
      currentEntry && (currentEntry.lingkar_kepala_cm || 0) > 0
        ? currentEntry.lingkar_kepala_cm || ''
        : '',
      currentEntry && currentEntry.jarak_rumah_km > 0
        ? currentEntry.jarak_rumah_km
        : ext?.jarak_rumah_km || '',
      currentEntry && currentEntry.waktu_tempuh_menit > 0
        ? currentEntry.waktu_tempuh_menit
        : ext?.waktu_tempuh_menit || '',
      currentEntry && currentEntry.jumlah_saudara >= 0
        ? currentEntry.jumlah_saudara
        : ext?.jumlah_saudara ?? '',
      currentEntry?.catatan || '',
    ]);
  });

  // Sheet 2: All Historical TB & BB Records across all semesters
  const historyRecords: Array<{ student: Student; entry: DapodikPdPeriodikEntry }> = [];
  for (const student of filteredStudents) {
    const hist = pdExtended[student.id]?.periodikHistory || [];
    for (const entry of hist) {
      if (tahunAjaranFilter !== 'ALL' && entry.tahun_ajaran.trim() !== tahunAjaranFilter.trim()) {
        continue;
      }
      if (semesterFilter !== 'ALL' && entry.semester !== semesterFilter) {
        continue;
      }
      historyRecords.push({ student, entry });
    }
  }
  historyRecords.sort(
    (a, b) =>
      b.entry.tahun_ajaran.localeCompare(a.entry.tahun_ajaran) ||
      b.entry.semester.localeCompare(a.entry.semester) ||
      compareRombelIds(a.student.rombel, b.student.rombel) ||
      a.student.name.localeCompare(b.student.name, 'id', { sensitivity: 'base' }),
  );

  const historySheetRows: Array<Array<string | number>> = [PERIODIK_HEADERS];
  historyRecords.forEach(({ student, entry }, idx) => {
    historySheetRows.push([
      idx + 1,
      student.nis,
      student.name,
      student.gender,
      student.rombel,
      entry.tahun_ajaran,
      entry.semester,
      entry.tinggi_cm || '',
      entry.berat_kg || '',
      entry.lingkar_kepala_cm || '',
      entry.jarak_rumah_km || '',
      entry.waktu_tempuh_menit || '',
      entry.jumlah_saudara ?? '',
      entry.catatan || '',
    ]);
  });

  const wb = XLSX.utils.book_new();
  const wsActive = XLSX.utils.aoa_to_sheet(activeSheetRows);
  wsActive['!cols'] = PERIODIK_COL_WIDTHS;
  XLSX.utils.book_append_sheet(wb, wsActive, 'Data TB & BB (Aktif)');

  const wsHistory = XLSX.utils.aoa_to_sheet(historySheetRows);
  wsHistory['!cols'] = PERIODIK_COL_WIDTHS;
  XLSX.utils.book_append_sheet(wb, wsHistory, 'Semua Riwayat TB & BB');

  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return {
    bytes: new Uint8Array(out),
    meta: {
      filename: buildPeriodikExportFilename(school, rombelFilter),
      activeStudentCount: filteredStudents.length,
      historyRowCount: historyRecords.length,
      sheetNames: [...wb.SheetNames],
    },
  };
}

export function downloadPeriodikXlsx(params: PeriodikExportParams): PeriodikExportResult {
  const { bytes, meta } = buildPeriodikXlsxBytes(params);
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = meta.filename;
  link.click();
  URL.revokeObjectURL(url);
  return meta;
}

/**
 * Builds a ready-to-fill Excel template pre-populated with all active students
 * (or 3 sample rows if no students exist yet).
 */
export function buildPeriodikTemplateBytes(params: {
  students: ReadonlyArray<Student>;
  pdExtended: Record<string, DapodikPdExtended>;
  school: SchoolProfile;
  rombelFilter?: string;
}): Uint8Array {
  const { students, pdExtended, school, rombelFilter = 'ALL' } = params;
  const activeYear = (school.academicYear || '2025/2026').trim();
  const activeSemester: Semester = school.semester === '2' ? '2' : '1';
  const list = sortStudentsForExport(
    rombelFilter && rombelFilter !== 'ALL'
      ? students.filter((s) => s.rombel === rombelFilter)
      : students,
  );

  const rows: Array<Array<string | number>> = [PERIODIK_HEADERS];
  if (list.length === 0) {
    rows.push(
      [1, '262701001', 'CONTOH SISWA 1', 'L', '1A', activeYear, activeSemester, 118, 22, 50, 1.5, 10, 1, ''],
      [2, '262701002', 'CONTOH SISWA 2', 'P', '1A', activeYear, activeSemester, 116, 20.5, 49, 2, 15, 2, ''],
      [3, '262701003', 'CONTOH SISWA 3', 'L', '2A', activeYear, activeSemester, 125, 25, 51, 0.8, 5, 0, ''],
    );
  } else {
    list.forEach((student, idx) => {
      const ext = pdExtended[student.id];
      const existing = (ext?.periodikHistory || []).find(
        (h) => h.tahun_ajaran.trim() === activeYear && h.semester === activeSemester,
      );
      rows.push([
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
      ]);
    });
  }

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = PERIODIK_COL_WIDTHS;
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template TB & BB');
  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return new Uint8Array(out);
}

export function downloadPeriodikTemplateXlsx(params: {
  students: ReadonlyArray<Student>;
  pdExtended: Record<string, DapodikPdExtended>;
  school: SchoolProfile;
  rombelFilter?: string;
}): string {
  const bytes = buildPeriodikTemplateBytes(params);
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const filename =
    params.rombelFilter && params.rombelFilter !== 'ALL'
      ? `Template_TB_BB_Kelas_${sanitizeFilenamePart(params.rombelFilter)}.xlsx`
      : 'Template_Data_TB_BB_Siswa.xlsx';
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
  return filename;
}

// ============================================================
// SMART EXCEL / CSV IMPORTER FOR TB & BB (DATA PERIODIK)
// ============================================================

interface DetectedPeriodikCols {
  headerRowIndex: number;
  nisIdx: number;
  nameIdx: number;
  rombelIdx: number;
  tahunAjaranIdx: number;
  semesterIdx: number;
  tinggiIdx: number;
  beratIdx: number;
  lingkarKepalaIdx: number;
  jarakIdx: number;
  waktuIdx: number;
  saudaraIdx: number;
  catatanIdx: number;
}

function detectPeriodikColumns(rows: unknown[][]): DetectedPeriodikCols | null {
  const scanLimit = Math.min(rows.length, 15);
  for (let r = 0; r < scanLimit; r++) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;

    let nisIdx = -1;
    let nameIdx = -1;
    let rombelIdx = -1;
    let tahunAjaranIdx = -1;
    let semesterIdx = -1;
    let tinggiIdx = -1;
    let beratIdx = -1;
    let lingkarKepalaIdx = -1;
    let jarakIdx = -1;
    let waktuIdx = -1;
    let saudaraIdx = -1;
    let catatanIdx = -1;

    for (let c = 0; c < row.length; c++) {
      const h = normalizeText(row[c]).toLowerCase();
      if (!h) continue;

      if (nisIdx < 0 && (h === 'nis' || h === 'nipd' || h.includes('nomor induk') || h === 'nisn' || h === 'nis / nik' || h === 'nik / nis')) {
        nisIdx = c;
      } else if (nameIdx < 0 && (h.includes('nama') || h === 'peserta didik' || h === 'siswa' || h === 'murid')) {
        nameIdx = c;
      } else if (rombelIdx < 0 && (h.includes('rombel') || h.includes('kelas') || h === 'kls')) {
        rombelIdx = c;
      } else if (tahunAjaranIdx < 0 && (h.includes('tahun ajaran') || h.includes('tahun_ajaran') || h === 'ta' || h === 'tahun pelajaran')) {
        tahunAjaranIdx = c;
      } else if (semesterIdx < 0 && (h.includes('semester') || h === 'sem')) {
        semesterIdx = c;
      } else if (
        tinggiIdx < 0 &&
        (h === 'tb' || h === 'tb (cm)' || h.includes('tinggi') || h === 'tinggi_cm' || h === 'height')
      ) {
        tinggiIdx = c;
      } else if (
        beratIdx < 0 &&
        (h === 'bb' || h === 'bb (kg)' || h.includes('berat') || h === 'berat_kg' || h === 'weight')
      ) {
        beratIdx = c;
      } else if (
        lingkarKepalaIdx < 0 &&
        (h === 'lk' || h === 'lk (cm)' || h.includes('lingkar') || h === 'lingkar_kepala_cm')
      ) {
        lingkarKepalaIdx = c;
      } else if (jarakIdx < 0 && (h.includes('jarak') || h === 'jarak_rumah_km')) {
        jarakIdx = c;
      } else if (waktuIdx < 0 && (h.includes('waktu') || h.includes('tempuh'))) {
        waktuIdx = c;
      } else if (saudaraIdx < 0 && (h.includes('saudara') || h === 'jumlah_saudara')) {
        saudaraIdx = c;
      } else if (catatanIdx < 0 && (h.includes('catatan') || h.includes('keterangan'))) {
        catatanIdx = c;
      }
    }

    if ((nisIdx >= 0 || nameIdx >= 0) && (tinggiIdx >= 0 || beratIdx >= 0 || lingkarKepalaIdx >= 0)) {
      return {
        headerRowIndex: r,
        nisIdx,
        nameIdx,
        rombelIdx,
        tahunAjaranIdx,
        semesterIdx,
        tinggiIdx,
        beratIdx,
        lingkarKepalaIdx,
        jarakIdx,
        waktuIdx,
        saudaraIdx,
        catatanIdx,
      };
    }
  }
  return null;
}

export function parsePeriodikWorkbookBuffer(params: {
  buffer: ArrayBuffer | Uint8Array;
  students: ReadonlyArray<Student>;
  defaultAcademicYear: string;
  defaultSemester: Semester;
  scopeFilter?: PeriodikScopeFilter;
}): ParsedPeriodikImportResult {
  const { buffer, students, defaultAcademicYear, defaultSemester, scopeFilter } = params;
  const workbook = XLSX.read(buffer, { type: 'array' });

  // Build fast student lookup maps
  const byId = new Map<string, Student>();
  const byNis = new Map<string, Student[]>();
  const byNameRombel = new Map<string, Student>();
  const byName = new Map<string, Student[]>();

  for (const s of students) {
    byId.set(s.id.toLowerCase(), s);
    const nisKey = s.nis.trim().toLowerCase();
    if (nisKey) {
      const arr = byNis.get(nisKey) || [];
      arr.push(s);
      byNis.set(nisKey, arr);
    }
    const nameKey = normalizeText(s.name).toLowerCase();
    if (nameKey) {
      byNameRombel.set(`${nameKey}__${s.rombel.toLowerCase()}`, s);
      const arr = byName.get(nameKey) || [];
      arr.push(s);
      byName.set(nameKey, arr);
    }
  }

  const resolveStudent = (rawNis: string, rawName: string, rawRombel: string): Student | null => {
    const cleanRombel = normalizeRombelLabel(rawRombel) || rawRombel.trim().toUpperCase();
    const cleanNis = rawNis.trim().toLowerCase();
    const cleanName = normalizeText(rawName).toLowerCase();

    if (cleanRombel && cleanNis) {
      const exactId = byId.get(`${cleanRombel.toLowerCase()}_${cleanNis}`);
      if (exactId) return exactId;
    }
    if (cleanNis) {
      const candidates = byNis.get(cleanNis) || [];
      if (candidates.length === 1) return candidates[0];
      if (candidates.length > 1 && cleanRombel) {
        const hit = candidates.find((c) => c.rombel.toUpperCase() === cleanRombel.toUpperCase());
        if (hit) return hit;
      }
      if (candidates.length > 1 && cleanName) {
        const hit = candidates.find((c) => normalizeText(c.name).toLowerCase() === cleanName);
        if (hit) return hit;
      }
    }
    if (cleanName && cleanRombel) {
      const hit = byNameRombel.get(`${cleanName}__${cleanRombel.toLowerCase()}`);
      if (hit) return hit;
    }
    if (cleanName) {
      const candidates = byName.get(cleanName) || [];
      if (candidates.length === 1) return candidates[0];
    }
    return null;
  };

  // Process history sheet first and active sheet second so active sheet edits override same period
  const orderedSheetNames = [...workbook.SheetNames].sort((a, b) => {
    const aHist = a.toLowerCase().includes('riwayat') ? 0 : 1;
    const bHist = b.toLowerCase().includes('riwayat') ? 0 : 1;
    return aHist - bHist;
  });

  const parsedMap = new Map<string, ParsedPeriodikImportRow>();
  const unmatchedOrInvalid: ParsedPeriodikImportRow[] = [];
  let skippedOutOfScopeCount = 0;

  for (const sheetName of orderedSheetNames) {
    const lowSheet = sheetName.trim().toLowerCase();
    if (lowSheet.includes('panduan') || lowSheet.includes('petunjuk') || lowSheet.includes('guide')) {
      continue;
    }
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const rawRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: '',
      blankrows: false,
    });
    const cols = detectPeriodikColumns(rawRows);
    if (!cols) continue;

    const sheetFallbackRombel = normalizeRombelLabel(sheetName) || '';

    for (let r = cols.headerRowIndex + 1; r < rawRows.length; r++) {
      const row = rawRows[r];
      if (!Array.isArray(row)) continue;

      const rawNis = cols.nisIdx >= 0 ? normalizeText(row[cols.nisIdx]) : '';
      const rawName = cols.nameIdx >= 0 ? normalizeText(row[cols.nameIdx]) : '';
      const scopeFallbackRombel =
        scopeFilter?.mode === 'kelas' && scopeFilter.rombel
          ? scopeFilter.rombel.trim().toUpperCase()
          : '';
      const rawRombel =
        (cols.rombelIdx >= 0 ? normalizeText(row[cols.rombelIdx]) : '') ||
        sheetFallbackRombel ||
        scopeFallbackRombel;

      if (!rawNis && !rawName) continue;
      const lowerName = rawName.toLowerCase();
      if (lowerName === 'jumlah' || lowerName === 'total' || lowerName === 'rata-rata') continue;

      const tb = cols.tinggiIdx >= 0 ? parseNumericMeasurement(row[cols.tinggiIdx]) : { value: null, invalid: false };
      const bb = cols.beratIdx >= 0 ? parseNumericMeasurement(row[cols.beratIdx]) : { value: null, invalid: false };
      const lk =
        cols.lingkarKepalaIdx >= 0
          ? parseNumericMeasurement(row[cols.lingkarKepalaIdx])
          : { value: null, invalid: false };
      const jarak =
        cols.jarakIdx >= 0 ? parseNumericMeasurement(row[cols.jarakIdx]) : { value: null, invalid: false };
      const waktu =
        cols.waktuIdx >= 0 ? parseNumericMeasurement(row[cols.waktuIdx]) : { value: null, invalid: false };
      const saudara =
        cols.saudaraIdx >= 0 ? parseNumericMeasurement(row[cols.saudaraIdx]) : { value: null, invalid: false };

      // Skip blank measurement rows (e.g. students left empty in a pre-filled template)
      const hasAnyMeasurement =
        tb.value !== null ||
        bb.value !== null ||
        lk.value !== null ||
        tb.invalid ||
        bb.invalid ||
        lk.invalid;
      if (!hasAnyMeasurement) continue;

      const rawYear = cols.tahunAjaranIdx >= 0 ? normalizeText(row[cols.tahunAjaranIdx]) : '';
      const tahun_ajaran = rawYear || defaultAcademicYear.trim() || '2025/2026';
      const semester =
        cols.semesterIdx >= 0
          ? parseSemesterCell(row[cols.semesterIdx], defaultSemester)
          : defaultSemester;
      const catatan = cols.catatanIdx >= 0 ? normalizeText(row[cols.catatanIdx]).slice(0, 200) : '';

      const errors: string[] = [];
      const student = resolveStudent(rawNis, rawName, rawRombel);
      const effectiveRombel = (student?.rombel || normalizeRombelLabel(rawRombel) || rawRombel)
        .trim()
        .toUpperCase();

      if (scopeFilter?.mode === 'kelas' && scopeFilter.rombel) {
        if (effectiveRombel && effectiveRombel !== scopeFilter.rombel.trim().toUpperCase()) {
          skippedOutOfScopeCount++;
          continue;
        }
      } else if (scopeFilter?.mode === 'tingkat' && scopeFilter.grade) {
        const gradeMatch = effectiveRombel.match(/^([1-6])/);
        if (gradeMatch && Number(gradeMatch[1]) !== scopeFilter.grade) {
          skippedOutOfScopeCount++;
          continue;
        }
      }

      if (!student) {
        errors.push('Siswa tidak ditemukan di daftar siswa aktif (cek NIS / Nama / Rombel)');
      }
      if (tb.invalid || (tb.value !== null && (tb.value < 0 || tb.value > 250))) {
        errors.push('Nilai TB (cm) tidak valid (harus 0–250)');
      }
      if (bb.invalid || (bb.value !== null && (bb.value < 0 || bb.value > 200))) {
        errors.push('Nilai BB (kg) tidak valid (harus 0–200)');
      }
      if (lk.invalid || (lk.value !== null && (lk.value < 0 || lk.value > 100))) {
        errors.push('Nilai Lingkar Kepala (cm) tidak valid (harus 0–100)');
      }

      const item: ParsedPeriodikImportRow = {
        rowIndex: r + 1,
        sheetName,
        rawNis,
        rawName,
        rawRombel,
        matchedStudentId: student?.id || null,
        matchedStudentName: student?.name || rawName || rawNis,
        matchedRombel: student?.rombel || rawRombel || '-',
        tahun_ajaran,
        semester,
        tinggi_cm: tb.value,
        berat_kg: bb.value,
        lingkar_kepala_cm: lk.value,
        jarak_rumah_km: jarak.value,
        waktu_tempuh_menit: waktu.value,
        jumlah_saudara: saudara.value !== null ? Math.max(0, Math.round(saudara.value)) : null,
        catatan,
        errors,
      };

      if (student && errors.length === 0) {
        const dedupKey = `${student.id}__${tahun_ajaran}__${semester}`;
        parsedMap.set(dedupKey, item);
      } else {
        unmatchedOrInvalid.push(item);
      }
    }
  }

  const validRows = Array.from(parsedMap.values());
  const allRows = [...validRows, ...unmatchedOrInvalid];
  const unmatchedCount = unmatchedOrInvalid.filter((r) => !r.matchedStudentId).length;
  const invalidCount = unmatchedOrInvalid.length;

  return {
    rows: allRows,
    validRows,
    matchedCount: validRows.length,
    unmatchedCount,
    invalidCount,
    skippedOutOfScopeCount,
    sheetNames: workbook.SheetNames,
  };
}

/**
 * Pure merge helper: applies validated TB & BB import rows into `pdExtended`
 * keyed by `(tahun_ajaran, semester)` without overwriting unrelated semesters or student fields.
 */
export function applyImportedPeriodikRows(params: {
  pdExtended: Record<string, DapodikPdExtended>;
  validRows: ReadonlyArray<ParsedPeriodikImportRow>;
  timestamp?: string;
}): {
  nextPdExtended: Record<string, DapodikPdExtended>;
  updatedCount: number;
  affectedStudentCount: number;
} {
  const { pdExtended, validRows, timestamp = new Date().toISOString() } = params;
  const nextPdExtended: Record<string, DapodikPdExtended> = { ...pdExtended };
  const affectedStudents = new Set<string>();
  let updatedCount = 0;

  for (const row of validRows) {
    if (!row.matchedStudentId || row.errors.length > 0) continue;
    const sid = row.matchedStudentId;
    const base: DapodikPdExtended = nextPdExtended[sid] || {
      studentId: sid,
      nisn: '',
      tempat_lahir: '',
      tgl_lahir: '',
      agama: 'Islam',
      alamat: '',
      nama_ayah: '',
      status_hidup_ayah: 'Masih Hidup',
      nama_ibu: '',
      status_hidup_ibu: 'Masih Hidup',
    };

    const existingEntry = (base.periodikHistory || []).find(
      (h) => h.tahun_ajaran.trim() === row.tahun_ajaran.trim() && h.semester === row.semester,
    );

    const entry: DapodikPdPeriodikEntry = {
      id: existingEntry?.id || `prd-imp-${sid}-${row.tahun_ajaran.replace(/[^a-zA-Z0-9]/g, '')}-s${row.semester}`,
      tahun_ajaran: row.tahun_ajaran.trim(),
      semester: row.semester,
      tinggi_cm: row.tinggi_cm !== null ? row.tinggi_cm : existingEntry?.tinggi_cm || 0,
      berat_kg: row.berat_kg !== null ? row.berat_kg : existingEntry?.berat_kg || 0,
      lingkar_kepala_cm:
        row.lingkar_kepala_cm !== null
          ? row.lingkar_kepala_cm
          : existingEntry?.lingkar_kepala_cm,
      jarak_rumah_km:
        row.jarak_rumah_km !== null
          ? row.jarak_rumah_km
          : existingEntry?.jarak_rumah_km ?? base.jarak_rumah_km ?? 0,
      waktu_tempuh_menit:
        row.waktu_tempuh_menit !== null
          ? row.waktu_tempuh_menit
          : existingEntry?.waktu_tempuh_menit ?? base.waktu_tempuh_menit ?? 0,
      jumlah_saudara:
        row.jumlah_saudara !== null
          ? row.jumlah_saudara
          : existingEntry?.jumlah_saudara ?? base.jumlah_saudara ?? 0,
      ...(row.catatan || existingEntry?.catatan
        ? { catatan: row.catatan || existingEntry?.catatan }
        : {}),
      updated_at: timestamp,
    };

    nextPdExtended[sid] = {
      ...base,
      ...(row.jarak_rumah_km !== null ? { jarak_rumah_km: row.jarak_rumah_km } : {}),
      ...(row.waktu_tempuh_menit !== null ? { waktu_tempuh_menit: row.waktu_tempuh_menit } : {}),
      ...(row.jumlah_saudara !== null ? { jumlah_saudara: row.jumlah_saudara } : {}),
      periodikHistory: applyPeriodicRecord(base.periodikHistory, entry),
    };
    affectedStudents.add(sid);
    updatedCount++;
  }

  return {
    nextPdExtended,
    updatedCount,
    affectedStudentCount: affectedStudents.size,
  };
}
