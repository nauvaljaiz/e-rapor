import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  ComputedGradeSummary,
  Student,
  StudentSubjectGrade,
  SubjectInfo,
} from '../types/rapor';
import { buildGradebookXlsx } from './gradebookXlsx';
import { DEFAULT_GRADING_CONFIG } from './grading';
import { XLSX } from './xlsxLibrary';

test('gradebook XLSX preserves the web table layout, styles, and visible values', () => {
  const subject: SubjectInfo = {
    id: 'mtk',
    code: 'MTK',
    name: 'Matematika',
    shortName: 'Matematika',
    teacherName: 'Guru, S.Pd.',
    rombels: ['4A'],
    tpCount: 2,
    slmCount: 1,
    tpLabels: ['Bilangan', 'Geometri'],
    tpKktpCounts: [2, 1],
  };
  const student: Student = {
    id: 's1',
    nis: '001',
    name: 'Siswa "Uji"',
    gender: 'P',
    rombel: '4A',
  };
  const record: StudentSubjectGrade = {
    id: '1_4A_mtk_s1',
    studentId: student.id,
    rombel: '4A',
    subjectId: subject.id,
    semester: '1',
    attendance: { sakit: 1, ijin: 2, alfa: 0 },
    participation: { keaktifan: 80, sikap: 90 },
    formative: { tp1: 80, tp2: 90, tp3: null, tp4: null },
    kktpScores: { tp1: [80, 100], tp2: [90] },
    summative: { slm1: 85, slm2: null, sas: 88 },
  };
  const summary: ComputedGradeSummary = {
    hadir: 177,
    nilaiKehadiran: 98,
    keaktifan: 80,
    sikap: 90,
    rataFormatif: 90,
    rataSumatif: 85,
    sas: 88,
    nilaiRapor: 88,
    predikat: { kode: 'B', label: 'Baik' },
    deskripsi: '',
  };

  const { bytes, filename } = buildGradebookXlsx({
    rows: [{ student, record, summary }],
    subject,
    rombel: '4A',
    semester: '1',
    academicYear: '2025/2026',
    config: { ...DEFAULT_GRADING_CONFIG, hariEfektif: 180 },
    tpKeys: ['tp1', 'tp2'],
    tpKktpCounts: [2, 1],
    slmKeys: ['slm1'],
  });
  const workbook = XLSX.read(bytes, { type: 'array', cellStyles: true });
  const worksheet = workbook.Sheets['Input Nilai'];
  assert.ok(worksheet);
  const mergeRefs = (worksheet['!merges'] || []).map((range) => XLSX.utils.encode_range(range));

  assert.equal(filename, 'Input_Nilai_4A_MTK_Smt1.xlsx');
  assert.ok(mergeRefs.includes('A1:V1'));
  assert.ok(mergeRefs.includes('A4:A6'));
  assert.ok(mergeRefs.includes('E4:P4'));
  assert.ok(mergeRefs.includes('Q4:R4'));
  assert.ok(mergeRefs.includes('S4:S6'));
  assert.ok(mergeRefs.includes('T4:V4'));
  assert.ok(mergeRefs.includes('L5:N5'));
  assert.equal(worksheet.A1.v, 'INPUT NILAI — KELAS 4A — Matematika');
  assert.ok(String(worksheet.E4.v).startsWith('Nilai Tambahan'));
  assert.ok(String(worksheet.Q4.v).startsWith('Asesmen Sumatif'));
  assert.equal(worksheet.S4.v, 'SAS');
  assert.equal(worksheet.T4.v, 'Nilai Akhir Rapor');
  assert.equal(worksheet.L6.v, 'K1');
  assert.equal(worksheet.M6.v, 'K2');
  assert.equal(worksheet.N6.v, 'TP1');
  assert.equal(worksheet.C7.v, 'Siswa "Uji"');
  assert.equal(worksheet.N7.v, 90);
  assert.equal(worksheet.H7.v, 177);
  assert.equal(worksheet.I7.v, 98);
  assert.equal(worksheet.P7.v, 90);
  assert.equal(worksheet.R7.v, 85);
  assert.equal(worksheet.T7.v, 88);
  assert.equal(worksheet.V7.v, 'PDF');
  assert.match(worksheet.H7.f || '', /^MAX\(0,MAX\(1,180\)-/);
  assert.match(worksheet.I7.f || '', /ROUND\(100-/);
  assert.match(worksheet.N7.f || '', /COUNT\(L7,M7\)/);
  assert.match(worksheet.P7.f || '', /COUNT\(N7,O7\)/);
  assert.match(worksheet.R7.f || '', /COUNT\(Q7\)/);
  assert.match(worksheet.T7.f || '', /COUNT\(J7,K7,P7,R7,S7\)=0/);
  assert.match(worksheet.U7.f || '', /T7>=90/);
  assert.equal(worksheet['!cols']?.length, 22);
  assert.equal(worksheet.A1.s?.fgColor?.rgb, '0F172A');
  assert.equal(worksheet.E4.s?.fgColor?.rgb, 'EDE9FE');
  assert.equal(worksheet.Q4.s?.fgColor?.rgb, 'F0FDFA');
  assert.equal(worksheet.T4.s?.fgColor?.rgb, '1E293B');
  assert.equal(worksheet.J7.s?.fgColor?.rgb, 'FFFBEB');
});
