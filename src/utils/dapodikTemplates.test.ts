import test from 'node:test';
import assert from 'node:assert/strict';
import type { SchoolProfile, Student } from '../types/rapor';
import type { DapodikPdExtended } from '../types/dapodik';
import { XLSX } from './xlsxLibrary';
import {
  buildStyledDapodikTemplateBytes,
  parseScopedEntityWorkbookBuffer,
} from './dapodikTemplates';
import { parsePeriodikWorkbookBuffer } from './periodikXlsx';

const MOCK_SCHOOL: SchoolProfile = {
  schoolName: 'SDN 1 Nusantara',
  npsn: '20260001',
  address: 'Jl. Pendidikan No. 1',
  headmasterName: 'Ahmad Yani, S.Pd.',
  headmasterNip: '19800101',
  academicYear: '2026/2027',
  semester: '1',
  reportDate: '21 Desember 2026',
  homeroomTeachers: { '5A': 'Ibu Sari', '5B': 'Pak Budi', '6A': 'Ibu Rina' },
};

const MOCK_STUDENTS: Student[] = [
  { id: '5A_1001', nis: '1001', name: 'Aisyah Putri', gender: 'P', rombel: '5A' },
  { id: '5A_1002', nis: '1002', name: 'Budi Santoso', gender: 'L', rombel: '5A' },
  { id: '5B_2001', nis: '2001', name: 'Citra Lestari', gender: 'P', rombel: '5B' },
  { id: '6A_3001', nis: '3001', name: 'Dimas Pratama', gender: 'L', rombel: '6A' },
];

const MOCK_EXTENDED: Record<string, DapodikPdExtended> = {
  '5A_1001': {
    studentId: '5A_1001',
    nisn: '0123456789',
    tempat_lahir: 'Bogor',
    tgl_lahir: '2016-05-01',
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
        tinggi_cm: 138,
        berat_kg: 31.5,
        lingkar_kepala_cm: 51,
        jarak_rumah_km: 1.5,
        waktu_tempuh_menit: 10,
        jumlah_saudara: 2,
        catatan: 'Sehat',
        updated_at: '2026-08-01T00:00:00Z',
      },
    ],
  },
  '6A_3001': {
    studentId: '6A_3001',
    nisn: '0123456799',
    tempat_lahir: 'Bogor',
    tgl_lahir: '2015-03-01',
    agama: 'Islam',
    alamat: 'Jl. Mawar',
    nama_ayah: 'Tono',
    status_hidup_ayah: 'Masih Hidup',
    nama_ibu: 'Wati',
    status_hidup_ibu: 'Masih Hidup',
    periodikHistory: [
      {
        id: 'p2',
        tahun_ajaran: '2026/2027',
        semester: '1',
        tinggi_cm: 145,
        berat_kg: 37,
        lingkar_kepala_cm: 52,
        jarak_rumah_km: 2,
        waktu_tempuh_menit: 15,
        jumlah_saudara: 1,
        catatan: '',
        updated_at: '2026-08-01T00:00:00Z',
      },
    ],
  },
};

test('buildStyledDapodikTemplateBytes builds Per Tingkat multi-sheet Periodik workbook with Panduan sheet & round-trips with scope filter', () => {
  const res = buildStyledDapodikTemplateBytes({
    entity: 'Periodik',
    scope: { mode: 'tingkat', grade: 5 },
    school: MOCK_SCHOOL,
    students: MOCK_STUDENTS,
    pdExtended: MOCK_EXTENDED,
    availableRombels: ['5A', '5B', '6A'],
  });

  assert.ok(res.filename.includes('Template_Periodik_Tingkat_5'));
  assert.deepEqual(res.sheetNames, ['Kelas 5A', 'Kelas 5B', 'Panduan Pengisian']);
  assert.equal(res.dataSheetCount, 2);

  // Verify styling metadata on first data sheet
  const wb = XLSX.read(res.bytes, { type: 'array', cellStyles: true });
  const ws5A = wb.Sheets['Kelas 5A'];
  assert.ok(ws5A['!merges'] && ws5A['!merges'].length >= 3);
  assert.ok(ws5A['!cols'] && ws5A['!cols'].length === 14);
  assert.ok(String(ws5A['A1']?.v || '').includes('KELAS 5A'));

  // Round-trip import scoped to Tingkat 5
  const parsed = parsePeriodikWorkbookBuffer({
    buffer: res.bytes,
    students: MOCK_STUDENTS,
    defaultAcademicYear: '2026/2027',
    defaultSemester: '1',
    scopeFilter: { mode: 'tingkat', grade: 5 },
  });
  assert.equal(parsed.matchedCount, 1); // Only 5A_1001 has TB/BB filled
  assert.equal(parsed.validRows[0].matchedStudentId, '5A_1001');
  assert.equal(parsed.skippedOutOfScopeCount, 0);

  // Importing a full-school workbook while scoped to Kelas 5A filters out 6A cleanly
  const allRes = buildStyledDapodikTemplateBytes({
    entity: 'Periodik',
    scope: { mode: 'all' },
    school: MOCK_SCHOOL,
    students: MOCK_STUDENTS,
    pdExtended: MOCK_EXTENDED,
    availableRombels: ['5A', '5B', '6A'],
  });
  const parsedOnly5A = parsePeriodikWorkbookBuffer({
    buffer: allRes.bytes,
    students: MOCK_STUDENTS,
    defaultAcademicYear: '2026/2027',
    defaultSemester: '1',
    scopeFilter: { mode: 'kelas', rombel: '5A' },
  });
  assert.equal(parsedOnly5A.matchedCount, 1);
  assert.equal(parsedOnly5A.validRows[0].matchedRombel, '5A');
  assert.equal(parsedOnly5A.skippedOutOfScopeCount, 1); // 6A_3001 filtered out
});

test('buildStyledDapodikTemplateBytes for Siswa Per Kelas skips blank template rows & filters out-of-scope classes on import', () => {
  const tpl = buildStyledDapodikTemplateBytes({
    entity: 'Siswa',
    scope: { mode: 'kelas', rombel: '5A' },
    school: MOCK_SCHOOL,
    students: MOCK_STUDENTS,
    pdExtended: MOCK_EXTENDED,
    availableRombels: ['5A', '5B', '6A'],
  });
  assert.deepEqual(tpl.sheetNames, ['Kelas 5A', 'Panduan Pengisian']);

  // Empty downloaded template has 25 blank pre-bordered rows -> parser skips all 25 cleanly!
  const emptyParsed = parseScopedEntityWorkbookBuffer({
    buffer: tpl.bytes,
    entity: 'Siswa',
    scope: { mode: 'kelas', rombel: '5A' },
  });
  assert.equal(emptyParsed.rows.length, 0);
  assert.equal(emptyParsed.skippedBlankRowsCount, 25);

  // Fill 2 students into template (1 for 5A, 1 accidentally typed as 6A)
  const wb = XLSX.read(tpl.bytes, { type: 'array' });
  const ws = wb.Sheets['Kelas 5A'];
  ws['B6'] = { t: 's', v: '5001' };
  ws['C6'] = { t: 's', v: 'Fajar Ramadhan' };
  ws['D6'] = { t: 's', v: 'L' };
  ws['E6'] = { t: 's', v: '' }; // blank -> should auto-fill from Kelas 5A scope!
  ws['B7'] = { t: 's', v: '6001' };
  ws['C7'] = { t: 's', v: 'Gita Savitri' };
  ws['D7'] = { t: 's', v: 'P' };
  ws['E7'] = { t: 's', v: '6A' }; // out of scope for 5A!

  const filledBytes = new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);

  const parsed5A = parseScopedEntityWorkbookBuffer({
    buffer: filledBytes,
    entity: 'Siswa',
    scope: { mode: 'kelas', rombel: '5A' },
  });
  assert.equal(parsed5A.rows.length, 1);
  assert.equal(parsed5A.skippedOutOfScopeCount, 1);
  assert.equal(parsed5A.rows[0][parsed5A.mapping.nis], '5001');
  assert.equal(parsed5A.rows[0][parsed5A.mapping.nama], 'Fajar Ramadhan');
  assert.equal(parsed5A.rows[0][parsed5A.mapping.rombel], '5A');
});

test('parseScopedEntityWorkbookBuffer reads multi-sheet Per Tingkat Jadwal workbook in one upload', () => {
  const tpl = buildStyledDapodikTemplateBytes({
    entity: 'Jadwal',
    scope: { mode: 'tingkat', grade: 5 },
    school: MOCK_SCHOOL,
    students: MOCK_STUDENTS,
    pdExtended: MOCK_EXTENDED,
    availableRombels: ['5A', '5B', '6A'],
  });
  assert.deepEqual(tpl.sheetNames, ['Kelas 5A', 'Kelas 5B', 'Panduan Pengisian']);

  const wb = XLSX.read(tpl.bytes, { type: 'array' });
  wb.Sheets['Kelas 5A']['B6'] = { t: 's', v: 'Senin' };
  wb.Sheets['Kelas 5A']['C6'] = { t: 's', v: '07:30 - 09:00' };
  wb.Sheets['Kelas 5A']['E6'] = { t: 's', v: 'Matematika' };

  wb.Sheets['Kelas 5B']['B6'] = { t: 's', v: 'Selasa' };
  wb.Sheets['Kelas 5B']['C6'] = { t: 's', v: '09:30 - 11:00' };
  wb.Sheets['Kelas 5B']['E6'] = { t: 's', v: 'IPAS' };

  const filled = new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
  const parsed = parseScopedEntityWorkbookBuffer({
    buffer: filled,
    entity: 'Jadwal',
    scope: { mode: 'tingkat', grade: 5 },
  });

  assert.equal(parsed.rows.length, 2);
  assert.deepEqual(parsed.sheetNamesRead, ['Kelas 5A', 'Kelas 5B']);
  assert.equal(parsed.rows[0][parsed.mapping.rombel], '5A');
  assert.equal(parsed.rows[1][parsed.mapping.rombel], '5B');
});
