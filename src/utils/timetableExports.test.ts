import test from 'node:test';
import assert from 'node:assert/strict';
import XLSX from 'xlsx-js-style';
import type {
  RombelId,
  SchoolMemberRecord,
  SchoolProfile,
  SchoolTimetableConfig,
  SubjectInfo,
} from '../types/rapor';
import {
  buildSubjectLetterCodeMap,
  buildTeacherCodeDirectory,
  buildTimetableCellKey,
} from './timetable';
import { buildStyledTimetableExcelBytes } from './timetableExcelExport';
import { buildTimetablePdfDocument } from './timetablePdfExport';

function createFixture() {
  const school: SchoolProfile = {
    schoolName: 'SD Negeri Nusantara 01',
    npsn: '20100101',
    address: 'Jl. Pendidikan No. 1',
    academicYear: '2026/2027',
    semester: '1',
    headmasterName: 'Drs. Ahmad Hidayat, M.Pd.',
    headmasterNip: '197001011995011001',
    reportDate: '2026-12-24',
    homeroomTeachers: {
      '4A': 'Ibu Sari Rahayu',
      '4B': 'Bapak Budi Santoso',
      '5A': 'Ibu Rina Kusuma',
    },
  };

  const subjects: SubjectInfo[] = [
    {
      id: 'mtk',
      code: 'MTK',
      name: 'Matematika',
      shortName: 'MTK',
      group: 'Wajib',
      tpCount: 4,
      slmCount: 2,
      tpLabels: ['TP1', 'TP2', 'TP3', 'TP4'],
    },
    {
      id: 'bind',
      code: 'BIN',
      name: 'Bahasa Indonesia',
      shortName: 'BIN',
      group: 'Wajib',
      tpCount: 4,
      slmCount: 2,
      tpLabels: ['TP1', 'TP2', 'TP3', 'TP4'],
    },
    {
      id: 'ipas',
      code: 'IPAS',
      name: 'IPAS',
      shortName: 'IPAS',
      group: 'Wajib',
      tpCount: 4,
      slmCount: 2,
      tpLabels: ['TP1', 'TP2', 'TP3', 'TP4'],
    },
  ];

  const rombels: RombelId[] = ['4A', '4B', '5A'];

  const members: SchoolMemberRecord[] = [
    {
      uid: 't1',
      displayName: 'Ibu Sari Rahayu',
      role: 'teacher',
      assignedSubjectIds: ['mtk'],
      assignedRombels: ['4A', '4B'],
    },
    {
      uid: 't2',
      displayName: 'Bapak Budi Santoso',
      role: 'teacher',
      assignedSubjectIds: ['bind'],
      assignedRombels: ['4A', '5A'],
    },
    {
      uid: 't3',
      displayName: 'Ibu Rina Kusuma',
      role: 'teacher',
      assignedSubjectIds: ['ipas'],
      assignedRombels: ['5A'],
    },
  ];

  const config: SchoolTimetableConfig = {
    id: '2026-2027_sem1',
    academicYear: '2026/2027',
    semester: '1',
    meta: {
      wakaKurikulumName: 'Dra. Siti Aminah',
      wakaKurikulumNip: '197505052000012002',
      scheduleDate: '15 Juli 2026',
      district: 'Cempaka',
      regency: 'Kota Harapan',
    },
    activeDays: [1, 2, 3, 4, 5],
    periods: [
      { periodNo: 1, startTime: '07:00', endTime: '07:35', isBreak: false, sessionType: 'lesson' },
      { periodNo: 2, startTime: '07:35', endTime: '08:10', isBreak: false, sessionType: 'lesson' },
      { periodNo: 3, startTime: '08:10', endTime: '08:25', isBreak: true, label: 'ISTIRAHAT 1', sessionType: 'break' },
      { periodNo: 4, startTime: '08:25', endTime: '09:00', isBreak: false, sessionType: 'lesson' },
    ],
    curriculumTargetJp: {
      mtk: { '4A': 2, '4B': 2, '5A': 2 },
      bind: { '4A': 2, '4B': 1, '5A': 1 },
    },
    teacherLoads: [
      {
        id: 'load-1',
        teacherUid: 't1',
        teacherName: 'Ibu Sari Rahayu',
        subjectId: 'mtk',
        hoursByRombel: { '4A': 2, '4B': 1 },
      },
      {
        id: 'load-2',
        teacherUid: 't2',
        teacherName: 'Bapak Budi Santoso',
        subjectId: 'bind',
        hoursByRombel: { '4A': 1, '5A': 2 },
      },
    ],
    cells: {
      [buildTimetableCellKey(1, 1, '4A')]: {
        kind: 'lesson',
        subjectId: 'mtk',
        teacherUid: 't1',
        teacherName: 'Ibu Sari Rahayu',
        roomName: 'R.4A',
      },
      [buildTimetableCellKey(1, 2, '4A')]: {
        kind: 'lesson',
        subjectId: 'mtk',
        teacherUid: 't1',
        teacherName: 'Ibu Sari Rahayu',
        roomName: 'R.4A',
      },
      [buildTimetableCellKey(1, 4, '4B')]: {
        kind: 'lesson',
        subjectId: 'mtk',
        teacherUid: 't1',
        teacherName: 'Ibu Sari Rahayu',
      },
      [buildTimetableCellKey(2, 1, '4A')]: {
        kind: 'lesson',
        subjectId: 'bind',
        teacherUid: 't2',
        teacherName: 'Bapak Budi Santoso',
      },
      [buildTimetableCellKey(3, 1, '5A')]: {
        kind: 'lesson',
        subjectId: 'bind',
        teacherUid: 't2',
        teacherName: 'Bapak Budi Santoso',
      },
      [buildTimetableCellKey(4, 2, '5A')]: {
        kind: 'lesson',
        subjectId: 'bind',
        teacherUid: 't2',
        teacherName: 'Bapak Budi Santoso',
      },
    },
  };

  const subjectCodeMap = buildSubjectLetterCodeMap(subjects);
  const { teachers, codeByUid: teacherCodeMap } = buildTeacherCodeDirectory({
    schoolMembers: members,
  });

  return { school, subjects, rombels, teachers, config, subjectCodeMap, teacherCodeMap };
}

test('buildStyledTimetableExcelBytes (full mode) builds styled multi-sheet workbook with per-class, per-teacher, pembagian, and legend sheets', async () => {
  const f = createFixture();
  const res = await buildStyledTimetableExcelBytes({
    ...f,
    mode: 'full',
  });

  assert.ok(res.bytes.byteLength > 2000, 'Expected non-trivial XLSX bytes');
  assert.match(res.filename, /^Jadwal_Pelajaran_Lengkap_Sekolah_2026-2027_Sem1\.xlsx$/);
  assert.deepEqual(res.sheetNames, [
    'JADWAL INDUK',
    'Kelas 4A',
    'Kelas 4B',
    'Kelas 5A',
    'JADWAL PER GURU',
    'PEMBAGIAN JAM',
    'KODE & LEGENDA',
  ]);

  const wb = XLSX.read(res.bytes, { type: 'array', cellStyles: true });
  assert.deepEqual(wb.SheetNames, res.sheetNames);

  const induk = wb.Sheets['JADWAL INDUK'];
  assert.ok(induk['A1']?.v && String(induk['A1'].v).includes('JADWAL PELAJARAN'));
  assert.ok((induk['!merges']?.length ?? 0) >= 3, 'Expected title, subtitle, and break merges');

  const kelas4A = wb.Sheets['Kelas 4A'];
  assert.ok(String(kelas4A['A1']?.v || '').includes('KELAS 4A'));
  assert.ok((kelas4A['!merges']?.length ?? 0) >= 3);
});

test('buildStyledTimetableExcelBytes supports per_class (single & ALL), per_day, and per_teacher modes', async () => {
  const f = createFixture();

  const singleClass = await buildStyledTimetableExcelBytes({
    ...f,
    mode: 'per_class',
    targetRombel: '4A',
  });
  assert.deepEqual(singleClass.sheetNames, ['Kelas 4A']);
  assert.match(singleClass.filename, /Kelas_4A/);

  const allClasses = await buildStyledTimetableExcelBytes({
    ...f,
    mode: 'per_class',
    targetRombel: 'ALL',
  });
  assert.deepEqual(allClasses.sheetNames, ['Kelas 4A', 'Kelas 4B', 'Kelas 5A']);
  assert.match(allClasses.filename, /Semua_Kelas/);

  const singleDay = await buildStyledTimetableExcelBytes({
    ...f,
    mode: 'per_day',
    targetDay: 1,
  });
  assert.deepEqual(singleDay.sheetNames, ['Jadwal Senin', 'KODE & LEGENDA']);
  assert.match(singleDay.filename, /Hari_Senin/);

  const singleTeacher = await buildStyledTimetableExcelBytes({
    ...f,
    mode: 'per_teacher',
    targetTeacherUid: 't1',
  });
  assert.deepEqual(singleTeacher.sheetNames, ['JADWAL GURU']);
  assert.match(singleTeacher.filename, /Guru_Ibu_Sari_Rahayu/);
});

test('buildTimetablePdfDocument generates valid PDF for per_class (single and ALL)', () => {
  const f = createFixture();

  const single = buildTimetablePdfDocument({
    ...f,
    mode: 'per_class',
    targetRombel: '4A',
  });
  assert.equal(single.pageCount, 1);
  assert.match(single.filename, /^Jadwal_Pelajaran_Kelas_4A_2026-2027_Sem1\.pdf$/);
  const singleBuf = new Uint8Array(single.doc.output('arraybuffer'));
  assert.equal(new TextDecoder().decode(singleBuf.slice(0, 5)), '%PDF-');

  const all = buildTimetablePdfDocument({
    ...f,
    mode: 'per_class',
    targetRombel: 'ALL',
  });
  assert.equal(all.pageCount, 3, 'Expected 1 page per rombel (4A, 4B, 5A)');
  assert.match(all.filename, /Per_Kelas_Semua/);
});

test('buildTimetablePdfDocument generates valid PDF for per_day (single and ALL with legend)', () => {
  const f = createFixture();

  const singleDay = buildTimetablePdfDocument({
    ...f,
    mode: 'per_day',
    targetDay: 1,
    includeLegend: false,
  });
  assert.equal(singleDay.pageCount, 1);
  assert.match(singleDay.filename, /Hari_Senin/);

  const allDaysWithLegend = buildTimetablePdfDocument({
    ...f,
    mode: 'per_day',
    targetDay: 'ALL',
    includeLegend: true,
    cellDisplayMode: 'code',
  });
  // 5 active days + 1 legend page = 6 pages
  assert.equal(allDaysWithLegend.pageCount, 6);
  assert.match(allDaysWithLegend.filename, /Induk_Semua_Hari/);
});

test('buildTimetablePdfDocument generates valid PDF for per_teacher (single and ALL scheduled teachers)', () => {
  const f = createFixture();

  const singleTeacher = buildTimetablePdfDocument({
    ...f,
    mode: 'per_teacher',
    targetTeacherUid: 't1',
  });
  assert.equal(singleTeacher.pageCount, 1);
  assert.match(singleTeacher.filename, /Guru_Ibu_Sari_Rahayu/);

  const allTeachers = buildTimetablePdfDocument({
    ...f,
    mode: 'per_teacher',
    targetTeacherUid: 'ALL',
  });
  // Only t1 and t2 have scheduled cells (t3 has 0 JP so skipped in ALL)
  assert.equal(allTeachers.pageCount, 2);
  assert.match(allTeachers.filename, /Per_Guru_Semua/);
  const buf = new Uint8Array(allTeachers.doc.output('arraybuffer'));
  assert.equal(new TextDecoder().decode(buf.slice(0, 5)), '%PDF-');
});
