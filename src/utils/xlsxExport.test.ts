import test from 'node:test';
import assert from 'node:assert/strict';
import { XLSX } from './xlsxLibrary';
import {
  buildAllStudentsRecapBytes,
  buildAllStudentsRecapFilename,
} from './xlsxExport';
import { DEFAULT_GRADING_CONFIG } from './grading';
import type {
  SchoolProfile,
  Student,
  StudentRaporNote,
  StudentSubjectGrade,
  SubjectInfo,
} from '../types/rapor';

const sampleSchool: SchoolProfile = {
  schoolName: 'SD Negeri 01 Nusantara',
  npsn: '20100101',
  address: 'Jl. Pendidikan No. 1',
  academicYear: '2025/2026',
  semester: '1',
  headmasterName: 'Drs. Hendra Wijaya',
  headmasterNip: '197001011998021001',
  reportDate: 'Jakarta, 20 Desember 2025',
  homeroomTeachers: {
    '1A': 'Ibu Sari',
    '3A': 'Pak Dimas',
  },
};

const sampleStudents: Student[] = [
  { id: '1A_001', nis: '262701001', name: 'Budi Santoso', gender: 'L', rombel: '1A' },
  { id: '1A_002', nis: '262701002', name: 'Ayu Lestari', gender: 'P', rombel: '1A' },
  { id: '3A_001', nis: '262703001', name: 'Citra Dewi', gender: 'P', rombel: '3A' },
];

const sampleSubjects: SubjectInfo[] = [
  {
    id: 'mtk',
    code: 'MTK',
    name: 'Matematika',
    shortName: 'Matematika',
    rombels: ['1A', '3A'],
    tpCount: 4,
    slmCount: 2,
    tpLabels: ['Bilangan', 'Aljabar', 'Pengukuran', 'Geometri'],
  },
  {
    id: 'ipas',
    code: 'IPAS',
    name: 'Ilmu Pengetahuan Alam dan Sosial',
    shortName: 'IPAS',
    rombels: ['3A'],
    tpCount: 4,
    slmCount: 2,
    tpLabels: ['Makhluk Hidup', 'Energi', 'Lingkungan', 'Keragaman'],
  },
];

const sampleGrades: Record<string, StudentSubjectGrade> = {
  '1_1A_mtk_1A_001': {
    id: '1_1A_mtk_1A_001',
    studentId: '1A_001',
    rombel: '1A',
    subjectId: 'mtk',
    semester: '1',
    attendance: { sakit: 1, ijin: 0, alfa: 0 },
    participation: { keaktifan: 90, sikap: 88 },
    formative: { tp1: 86, tp2: 88, tp3: 90, tp4: 84 },
    summative: { slm1: 85, slm2: 87, sas: 90 },
  },
  '1_3A_mtk_3A_001': {
    id: '1_3A_mtk_3A_001',
    studentId: '3A_001',
    rombel: '3A',
    subjectId: 'mtk',
    semester: '1',
    attendance: { sakit: 0, ijin: 2, alfa: 0 },
    participation: { keaktifan: 92, sikap: 94 },
    formative: { tp1: 92, tp2: 94, tp3: 90, tp4: 92 },
    summative: { slm1: 90, slm2: 92, sas: 95 },
  },
  '1_3A_ipas_3A_001': {
    id: '1_3A_ipas_3A_001',
    studentId: '3A_001',
    rombel: '3A',
    subjectId: 'ipas',
    semester: '1',
    attendance: { sakit: 0, ijin: 2, alfa: 0 },
    participation: { keaktifan: 88, sikap: 90 },
    formative: { tp1: 84, tp2: 86, tp3: 88, tp4: 82 },
    summative: { slm1: 86, slm2: 84, sas: 88 },
  },
};

const sampleNotes: Record<string, StudentRaporNote> = {
  '1_1A_001': {
    id: '1_1A_001',
    studentId: '1A_001',
    rombel: '1A',
    semester: '1',
    catatanWali: 'Terus pertahankan semangat belajar.',
    ekstrakurikuler: 'Pramuka',
    predikatEkskul: 'Sangat Baik',
  },
};

test('buildAllStudentsRecapBytes creates master and per-rombel sheets with accurate scores and notes', () => {
  const { bytes, meta } = buildAllStudentsRecapBytes({
    students: sampleStudents,
    subjects: sampleSubjects,
    grades: sampleGrades,
    notes: sampleNotes,
    config: DEFAULT_GRADING_CONFIG,
    school: sampleSchool,
    semester: '1',
  });

  assert.equal(meta.studentCount, 3);
  assert.equal(meta.rombelCount, 2);
  assert.deepEqual(meta.sheetNames, ['Rekap Seluruh Siswa', 'Kelas 1A', 'Kelas 3A']);

  const parsed = XLSX.read(bytes, { type: 'array' });
  assert.deepEqual(parsed.SheetNames, ['Rekap Seluruh Siswa', 'Kelas 1A', 'Kelas 3A']);

  const masterRows = XLSX.utils.sheet_to_json<Array<string | number>>(
    parsed.Sheets['Rekap Seluruh Siswa'],
    { header: 1, defval: '' },
  );

  // Header row is index 3 (0: title, 1: subtitle, 2: blank, 3: headers)
  const headers = masterRows[3];
  assert.equal(headers[0], 'No');
  assert.equal(headers[1], 'Rombel');
  assert.equal(headers[3], 'Nama Murid');
  assert.ok(String(headers[5]).includes('MTK'));
  assert.ok(String(headers[6]).includes('IPAS'));

  // Sorted by rombel then alphabetically: Ayu Lestari (1A), Budi Santoso (1A), Citra Dewi (3A)
  const ayuRow = masterRows[4];
  const budiRow = masterRows[5];
  const citraRow = masterRows[6];
  const summaryRow = masterRows[7];

  assert.equal(ayuRow[3], 'Ayu Lestari');
  assert.equal(ayuRow[5], ''); // ungraded MTK
  assert.equal(ayuRow[6], '-'); // IPAS not assigned to 1A

  assert.equal(budiRow[3], 'Budi Santoso');
  assert.equal(typeof budiRow[5], 'number');
  assert.ok(Number(budiRow[5]) >= 85 && Number(budiRow[5]) <= 92);
  assert.equal(budiRow[6], '-'); // IPAS not assigned to 1A
  assert.equal(budiRow[7], '1/1');
  assert.equal(budiRow[10], 1); // Sakit = 1
  assert.equal(budiRow[15], 'Pramuka');
  assert.equal(budiRow[16], 'Sangat Baik');
  assert.equal(budiRow[17], 'Terus pertahankan semangat belajar.');

  assert.equal(citraRow[3], 'Citra Dewi');
  assert.equal(typeof citraRow[5], 'number');
  assert.equal(typeof citraRow[6], 'number');
  assert.equal(citraRow[7], '2/2');

  assert.equal(summaryRow[3], 'Rata-rata');
  assert.equal(typeof summaryRow[5], 'number');

  // Kelas 1A sheet only includes MTK (not IPAS) and 2 students
  const sheet1ARows = XLSX.utils.sheet_to_json<Array<string | number>>(
    parsed.Sheets['Kelas 1A'],
    { header: 1, defval: '' },
  );
  const headers1A = sheet1ARows[3];
  assert.ok(headers1A.some((h) => String(h).includes('MTK')));
  assert.ok(!headers1A.some((h) => String(h).includes('IPAS')));
  assert.equal(sheet1ARows[4][2], 'Ayu Lestari');
  assert.equal(sheet1ARows[5][2], 'Budi Santoso');
});

test('buildAllStudentsRecapBytes handles empty student roster safely', () => {
  const { bytes, meta } = buildAllStudentsRecapBytes({
    students: [],
    subjects: sampleSubjects,
    grades: {},
    notes: {},
    config: DEFAULT_GRADING_CONFIG,
    school: sampleSchool,
    semester: '2',
  });

  assert.equal(meta.studentCount, 0);
  assert.equal(meta.rombelCount, 0);
  assert.deepEqual(meta.sheetNames, ['Rekap Seluruh Siswa']);
  assert.ok(bytes.byteLength > 0);
});

test('buildAllStudentsRecapFilename produces sanitized xlsx filename', () => {
  const name = buildAllStudentsRecapFilename(sampleSchool, '1');
  assert.equal(name, 'Rekap_Nilai_Seluruh_Siswa_SD_Negeri_01_Nusantara_Sem1_2025-2026.xlsx');
});
