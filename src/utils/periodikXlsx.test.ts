import test from 'node:test';
import assert from 'node:assert/strict';
import type { SchoolProfile, Student } from '../types/rapor';
import type { DapodikPdExtended } from '../types/dapodik';
import { XLSX } from './xlsxLibrary';
import {
  applyImportedPeriodikRows,
  buildPeriodikTemplateBytes,
  buildPeriodikXlsxBytes,
  parseNumericMeasurement,
  parsePeriodikWorkbookBuffer,
} from './periodikXlsx';

const MOCK_SCHOOL: SchoolProfile = {
  schoolName: 'SDTQ Baitussalam',
  npsn: '20260001',
  address: 'Tajurhalang',
  headmasterName: 'Ahmad Yani, S.Pd.',
  headmasterNip: '19800101',
  academicYear: '2026/2027',
  semester: '1',
  reportDate: '21 Desember 2026',
  homeroomTeachers: { '1A': 'Bu Sari', '2A': 'Pak Budi' },
};

const MOCK_STUDENTS: Student[] = [
  { id: '1A_1001', nis: '1001', name: 'Aisyah Putri', gender: 'P', rombel: '1A' },
  { id: '1A_1002', nis: '1002', name: 'Budi Santoso', gender: 'L', rombel: '1A' },
  { id: '2A_2001', nis: '2001', name: 'Citra Lestari', gender: 'P', rombel: '2A' },
];

const MOCK_EXTENDED: Record<string, DapodikPdExtended> = {
  '1A_1001': {
    studentId: '1A_1001',
    nisn: '0123456789',
    tempat_lahir: 'Bogor',
    tgl_lahir: '2019-05-01',
    agama: 'Islam',
    alamat: 'Jl. Melati',
    nama_ayah: 'Hendra',
    status_hidup_ayah: 'Masih Hidup',
    nama_ibu: 'Siti',
    status_hidup_ibu: 'Masih Hidup',
    periodikHistory: [
      {
        id: 'p1',
        tahun_ajaran: '2026/2027',
        semester: '1',
        tinggi_cm: 121.5,
        berat_kg: 23.4,
        lingkar_kepala_cm: 50,
        jarak_rumah_km: 1.2,
        waktu_tempuh_menit: 10,
        jumlah_saudara: 2,
        catatan: 'Sehat',
        updated_at: '2026-08-01T00:00:00Z',
      },
      {
        id: 'p0',
        tahun_ajaran: '2025/2026',
        semester: '2',
        tinggi_cm: 118,
        berat_kg: 21.5,
        lingkar_kepala_cm: 49,
        jarak_rumah_km: 1.2,
        waktu_tempuh_menit: 10,
        jumlah_saudara: 2,
        updated_at: '2026-01-10T00:00:00Z',
      },
    ],
  },
};

test('parseNumericMeasurement handles decimals, commas, units, blanks, and invalid strings', () => {
  assert.deepEqual(parseNumericMeasurement(125.4), { value: 125.4, invalid: false });
  assert.deepEqual(parseNumericMeasurement('28,5 kg'), { value: 28.5, invalid: false });
  assert.deepEqual(parseNumericMeasurement('132 cm'), { value: 132, invalid: false });
  assert.deepEqual(parseNumericMeasurement(''), { value: null, invalid: false });
  assert.deepEqual(parseNumericMeasurement('-'), { value: null, invalid: false });
  assert.deepEqual(parseNumericMeasurement('bukan angka'), { value: null, invalid: true });
});

test('buildPeriodikXlsxBytes exports active sheet + full history sheet and round-trips cleanly on import', () => {
  const { bytes, meta } = buildPeriodikXlsxBytes({
    students: MOCK_STUDENTS,
    pdExtended: MOCK_EXTENDED,
    school: MOCK_SCHOOL,
  });

  assert.equal(meta.activeStudentCount, 3);
  assert.equal(meta.historyRowCount, 2);
  assert.deepEqual(meta.sheetNames, ['Data TB & BB (Aktif)', 'Semua Riwayat TB & BB']);

  const parsed = parsePeriodikWorkbookBuffer({
    buffer: bytes,
    students: MOCK_STUDENTS,
    defaultAcademicYear: '2026/2027',
    defaultSemester: '1',
  });

  // Only 1A_1001 had non-empty TB/BB across 2 semesters (2026/2027 Sem 1 + 2025/2026 Sem 2)
  assert.equal(parsed.invalidCount, 0);
  assert.equal(parsed.matchedCount, 2);

  const { nextPdExtended, updatedCount, affectedStudentCount } = applyImportedPeriodikRows({
    pdExtended: {},
    validRows: parsed.validRows,
  });

  assert.equal(updatedCount, 2);
  assert.equal(affectedStudentCount, 1);
  assert.equal(nextPdExtended['1A_1001'].periodikHistory?.length, 2);
  assert.equal(nextPdExtended['1A_1001'].periodikHistory?.[0].tinggi_cm, 121.5);
  assert.equal(nextPdExtended['1A_1001'].periodikHistory?.[1].tinggi_cm, 118);
});

test('parsePeriodikWorkbookBuffer supports custom TB/BB headers, comma decimals, and flags unmatched or out-of-range rows', () => {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    ['NIS', 'Nama', 'Kelas', 'Semester', 'TB', 'BB', 'LK'],
    ['1002', 'Budi Santoso', '1A', 'Ganjil', '124,5 cm', '24,2 kg', '51'],
    ['', 'Citra Lestari', '2A', '2', 130, 27.5, ''],
    ['9999', 'Siswa Tidak Ada', '1A', '1', 120, 22, ''],
    ['1001', 'Aisyah Putri', '1A', '1', 350, -5, ''],
  ]);
  XLSX.utils.book_append_sheet(wb, ws, 'Ukur TB BB');
  const buf = new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);

  const parsed = parsePeriodikWorkbookBuffer({
    buffer: buf,
    students: MOCK_STUDENTS,
    defaultAcademicYear: '2026/2027',
    defaultSemester: '1',
  });

  assert.equal(parsed.matchedCount, 2);
  assert.equal(parsed.unmatchedCount, 1);
  assert.equal(parsed.invalidCount, 2);

  const budi = parsed.validRows.find((r) => r.matchedStudentId === '1A_1002');
  assert.ok(budi);
  assert.equal(budi.tinggi_cm, 124.5);
  assert.equal(budi.berat_kg, 24.2);
  assert.equal(budi.lingkar_kepala_cm, 51);
  assert.equal(budi.semester, '1');

  const citra = parsed.validRows.find((r) => r.matchedStudentId === '2A_2001');
  assert.ok(citra);
  assert.equal(citra.tinggi_cm, 130);
  assert.equal(citra.berat_kg, 27.5);
  assert.equal(citra.semester, '2');

  // Merge preserves existing Aisyah extended data (ayah, ibu, prior history)
  const merged = applyImportedPeriodikRows({
    pdExtended: MOCK_EXTENDED,
    validRows: parsed.validRows,
  });
  assert.equal(merged.nextPdExtended['1A_1001'].nama_ayah, 'Hendra');
  assert.equal(merged.nextPdExtended['1A_1002'].periodikHistory?.[0].tinggi_cm, 124.5);
  assert.equal(merged.nextPdExtended['2A_2001'].periodikHistory?.[0].berat_kg, 27.5);
});

test('buildPeriodikTemplateBytes pre-populates all active students or falls back to sample rows', () => {
  const bytesPopulated = buildPeriodikTemplateBytes({
    students: MOCK_STUDENTS,
    pdExtended: MOCK_EXTENDED,
    school: MOCK_SCHOOL,
  });
  const wbPop = XLSX.read(bytesPopulated, { type: 'array' });
  const rowsPop = XLSX.utils.sheet_to_json<unknown[]>(wbPop.Sheets[wbPop.SheetNames[0]], {
    header: 1,
  });
  assert.equal(rowsPop.length, 4); // 1 header + 3 students

  const bytesEmpty = buildPeriodikTemplateBytes({
    students: [],
    pdExtended: {},
    school: MOCK_SCHOOL,
  });
  const wbEmpty = XLSX.read(bytesEmpty, { type: 'array' });
  const rowsEmpty = XLSX.utils.sheet_to_json<unknown[]>(wbEmpty.Sheets[wbEmpty.SheetNames[0]], {
    header: 1,
  });
  assert.equal(rowsEmpty.length, 4); // 1 header + 3 sample rows
});
