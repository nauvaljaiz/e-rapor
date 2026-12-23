import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAnalyticsCsv,
  buildAnalyticsReport,
  buildAnalyticsXlsxBytes,
} from './analytics';
import { XLSX } from './xlsxLibrary';
import { DEFAULT_GRADING_CONFIG } from './grading';
import type { Student, StudentSubjectGrade, SubjectInfo } from '../types/rapor';

const STUDENTS: Student[] = [
  { id: 's1', nis: '1001', name: 'Ayu Lestari', gender: 'P', rombel: '4A' },
  { id: 's2', nis: '1002', name: 'Budi Santoso', gender: 'L', rombel: '4A' },
  { id: 's3', nis: '1003', name: 'Citra Dewi', gender: 'P', rombel: '4B' },
  { id: 's4', nis: '1004', name: 'Doni Pratama', gender: 'L', rombel: '4B' },
];

const SUBJECTS: SubjectInfo[] = [
  {
    id: 'mtk',
    code: 'MTK',
    name: 'Matematika',
    shortName: 'Matematika',
    teacherName: 'Budi, S.Pd.',
    authorId: 'teacher-mtk',
    rombels: ['4A', '4B'],
    tpCount: 2,
    slmCount: 2,
    tpLabels: ['Bilangan Cacah', 'Pecahan'],
  },
  {
    id: 'ipas',
    code: 'IPAS',
    name: 'Ilmu Pengetahuan Alam dan Sosial',
    shortName: 'IPAS',
    teacherName: 'Siti, S.Pd.',
    authorId: 'teacher-ipas',
    rombels: ['4A', '4B'],
    tpCount: 2,
    slmCount: 1,
    tpLabels: ['Fotosintesis', 'Energi'],
  },
];

function makeGrade(
  studentId: string,
  rombel: string,
  subjectId: string,
  score: number,
  alfa = 0,
): StudentSubjectGrade {
  return {
    id: `1_${rombel}_${subjectId}_${studentId}`,
    studentId,
    rombel,
    subjectId,
    semester: '1',
    attendance: { sakit: 0, ijin: 0, alfa },
    participation: { keaktifan: score, sikap: score },
    formative: { tp1: score, tp2: Math.max(0, score - 4), tp3: null, tp4: null },
    summative: { slm1: score, slm2: score, sas: score },
  };
}

const GRADES: Record<string, StudentSubjectGrade> = {
  '1_4A_mtk_s1': makeGrade('s1', '4A', 'mtk', 94, 0),
  '1_4A_mtk_s2': makeGrade('s2', '4A', 'mtk', 60, 4),
  '1_4B_mtk_s3': makeGrade('s3', '4B', 'mtk', 84, 1),
  '1_4B_mtk_s4': makeGrade('s4', '4B', 'mtk', 76, 2),
  '1_4A_ipas_s1': makeGrade('s1', '4A', 'ipas', 90, 0),
  '1_4A_ipas_s2': makeGrade('s2', '4A', 'ipas', 82, 0),
  '1_4B_ipas_s3': makeGrade('s3', '4B', 'ipas', 88, 0),
  '1_4B_ipas_s4': makeGrade('s4', '4B', 'ipas', 62, 3),
};

test('teacher role can ONLY analyze subjects under their responsibility', () => {
  const teacherReport = buildAnalyticsReport({
    students: STUDENTS,
    subjects: SUBJECTS,
    grades: GRADES,
    config: DEFAULT_GRADING_CONFIG,
    semester: '1',
    isAdmin: false,
    isSignedIn: true,
    currentUserUid: 'teacher-mtk',
    currentMember: {
      role: 'teacher',
      assignedSubjectIds: ['mtk'],
      assignedRombels: ['4A', '4B'],
    },
  });

  assert.equal(teacherReport.scopeMode, 'teacher');
  assert.deepEqual(
    teacherReport.accessibleSubjects.map((s) => s.id),
    ['mtk'],
  );
  assert.equal(teacherReport.subjectBreakdown.length, 1);
  assert.equal(teacherReport.subjectBreakdown[0].subjectId, 'mtk');
  assert.equal(teacherReport.totalExpectedEntries, 4);
  assert.equal(teacherReport.totalGradedEntries, 4);

  // Even if someone passes subjectFilter='ipas', teacher cannot see IPAS grades
  const blockedAttempt = buildAnalyticsReport({
    students: STUDENTS,
    subjects: SUBJECTS,
    grades: GRADES,
    config: DEFAULT_GRADING_CONFIG,
    semester: '1',
    isAdmin: false,
    isSignedIn: true,
    currentUserUid: 'teacher-mtk',
    currentMember: {
      role: 'teacher',
      assignedSubjectIds: ['mtk'],
      assignedRombels: ['4A'],
    },
    subjectFilter: 'ipas',
  });
  assert.equal(blockedAttempt.activeSubjects.length, 0);
  assert.equal(blockedAttempt.totalGradedEntries, 0);
});

test('admin role can analyze ALL subjects and rombels with complete statistical metrics', () => {
  const adminReport = buildAnalyticsReport({
    students: STUDENTS,
    subjects: SUBJECTS,
    grades: GRADES,
    config: DEFAULT_GRADING_CONFIG,
    semester: '1',
    isAdmin: true,
    isSignedIn: true,
    currentUserUid: 'admin-uid',
    currentMember: {
      role: 'admin',
      assignedSubjectIds: [],
      assignedRombels: [],
    },
  });

  assert.equal(adminReport.scopeMode, 'admin');
  assert.equal(adminReport.accessibleSubjects.length, 2);
  assert.deepEqual(adminReport.accessibleRombels, ['4A', '4B']);
  assert.equal(adminReport.totalExpectedEntries, 8);
  assert.equal(adminReport.totalGradedEntries, 8);
  assert.equal(adminReport.completionRate, 100);

  // Verify core stats are populated and well-ordered
  assert.ok(adminReport.meanScore !== null && adminReport.meanScore > 75);
  assert.ok(adminReport.medianScore !== null);
  assert.ok(adminReport.minScore !== null && adminReport.maxScore !== null);
  assert.ok(adminReport.minScore < adminReport.maxScore);
  assert.ok(adminReport.stdDevScore !== null && adminReport.stdDevScore > 0);
  assert.equal(
    adminReport.passedEntriesCount + adminReport.remedialEntriesCount,
    adminReport.totalGradedEntries,
  );
  assert.equal(
    adminReport.predikatDistribution.reduce((acc, p) => acc + p.count, 0),
    adminReport.totalGradedEntries,
  );
  assert.equal(
    adminReport.scoreHistogram.reduce((acc, b) => acc + b.count, 0),
    adminReport.totalGradedEntries,
  );

  // Verify 6 components, competencies, rombel, gender, remedial, top student ordering
  assert.equal(adminReport.componentBreakdown.length, 6);
  assert.ok(adminReport.competencyMastery.length >= 6);
  assert.equal(adminReport.rombelBreakdown.length, 2);
  assert.equal(adminReport.genderBreakdown.length, 2);
  assert.equal(adminReport.topStudents[0].student.id, 's1');
  assert.ok(adminReport.remedialStudents.some((r) => r.student.id === 's2'));
  assert.ok(adminReport.remedialStudents.some((r) => r.student.id === 's4'));
  assert.ok(adminReport.attendanceScoreCorrelation !== null && adminReport.attendanceScoreCorrelation > 0);

  // CSV export builds clean header and student rows
  const csv = buildAnalyticsCsv(adminReport, 'SDN 01 Nusantara', '2025/2026', '1');
  assert.ok(csv.includes('Laporan Analisis Nilai - SDN 01 Nusantara'));
  assert.ok(csv.includes('Ayu Lestari'));
  assert.ok(csv.includes('Matematika'));
});

test('handles empty workspace cleanly without NaN or errors', () => {
  const emptyReport = buildAnalyticsReport({
    students: [],
    subjects: [],
    grades: {},
    config: DEFAULT_GRADING_CONFIG,
    semester: '1',
    isAdmin: false,
    isSignedIn: false,
  });

  assert.equal(emptyReport.totalStudentsInScope, 0);
  assert.equal(emptyReport.totalGradedEntries, 0);
  assert.equal(emptyReport.meanScore, null);
  assert.equal(emptyReport.medianScore, null);
  assert.equal(emptyReport.passRate, null);
  assert.equal(emptyReport.attendanceRatePct, null);
  assert.equal(emptyReport.attendanceScoreCorrelation, null);
  assert.equal(emptyReport.remedialStudents.length, 0);
  assert.equal(emptyReport.topStudents.length, 0);
});

test('per-subject KKM overrides default KKM in breakdown, remedial list, and subject filter', () => {
  const customSubjects: SubjectInfo[] = [
    { ...SUBJECTS[0], kkm: 80 },
    { ...SUBJECTS[1] }, // uses fallback KKM 70
  ];

  const allReport = buildAnalyticsReport({
    students: STUDENTS,
    subjects: customSubjects,
    grades: GRADES,
    config: DEFAULT_GRADING_CONFIG,
    semester: '1',
    isAdmin: true,
    isSignedIn: true,
  });

  // MTK KKM=80: s4 (76) and s2 (60) are below KKM -> 2 passed out of 4 (50%)
  const mtkRow = allReport.subjectBreakdown.find((r) => r.subjectId === 'mtk');
  assert.ok(mtkRow);
  assert.equal(mtkRow.passedCount, 2);
  assert.equal(mtkRow.remedialCount, 2);
  assert.equal(mtkRow.passRate, 50);

  // s4 has MTK=76 (<80) and IPAS=62 (<70) -> both remedial
  const s4Row = allReport.studentRows.find((r) => r.student.id === 's4');
  assert.ok(s4Row);
  assert.deepEqual(s4Row.remedialSubjectNames, ['Matematika', 'IPAS']);
  assert.equal(s4Row.isPassed, false);

  // Filtering strictly to Matematika updates report.kkm to 80
  const mtkOnlyReport = buildAnalyticsReport({
    students: STUDENTS,
    subjects: customSubjects,
    grades: GRADES,
    config: DEFAULT_GRADING_CONFIG,
    semester: '1',
    isAdmin: true,
    isSignedIn: true,
    subjectFilter: 'mtk',
  });
  assert.equal(mtkOnlyReport.kkm, 80);
  assert.equal(mtkOnlyReport.passedEntriesCount, 2);
  assert.equal(mtkOnlyReport.remedialEntriesCount, 2);
});

test('non-admin account with stale member role=admin does not gain global analytics access', () => {
  const report = buildAnalyticsReport({
    students: STUDENTS,
    subjects: SUBJECTS,
    grades: GRADES,
    config: DEFAULT_GRADING_CONFIG,
    semester: '1',
    isAdmin: false,
    isSignedIn: true,
    currentUserUid: 'unrelated-teacher',
    currentMember: {
      role: 'admin',
      assignedSubjectIds: [],
      assignedRombels: [],
    },
  });

  assert.equal(report.scopeMode, 'teacher');
  assert.equal(report.accessibleSubjects.length, 0);
  assert.equal(report.totalGradedEntries, 0);
});

test('computes cross-semester comparison, heatmap matrix, risk tiers, insights, and 5-sheet Excel export', () => {
  const gradesWithSem2: Record<string, StudentSubjectGrade> = {
    ...GRADES,
    // Semester 2 scores: s1 stays high (96), s2 improves strongly (60 -> 82), s4 drops sharply (76 -> 58)
    '2_4A_mtk_s1': makeGrade('s1', '4A', 'mtk', 96, 0),
    '2_4A_mtk_s2': makeGrade('s2', '4A', 'mtk', 82, 1),
    '2_4B_mtk_s3': makeGrade('s3', '4B', 'mtk', 85, 0),
    '2_4B_mtk_s4': {
      ...makeGrade('s4', '4B', 'mtk', 78, 5),
      summative: { slm1: 72, slm2: 70, sas: 45 }, // Formatif=76, SAS=45 -> drop >= 12!
    },
  };

  const report = buildAnalyticsReport({
    students: STUDENTS,
    subjects: SUBJECTS,
    grades: gradesWithSem2,
    config: DEFAULT_GRADING_CONFIG,
    semester: '2',
    isAdmin: true,
    isSignedIn: true,
  });

  // Semester comparison (Sem 2 vs Sem 1)
  assert.equal(report.semesterComparison.hasOtherSemesterData, true);
  assert.equal(report.semesterComparison.otherSemester, '1');
  assert.ok(report.semesterComparison.improvedStudentsCount >= 1);
  assert.ok(report.semesterComparison.topImprovers.some((m) => m.studentId === 's2'));

  // Heatmap matrix & Grade level breakdown
  assert.equal(report.gradeLevelBreakdown.length, 1);
  assert.equal(report.gradeLevelBreakdown[0].gradeLevel, 4);
  assert.ok(report.subjectRombelMatrix['4A']?.['mtk']?.average !== null);
  assert.equal(report.subjectRombelMatrix['4A']?.['mtk']?.isAssigned, true);

  // Formative vs SAS consistency drop & risk tiering
  assert.ok(report.assessmentConsistency.sasDropStudentsCount >= 1);
  const s4 = report.studentRows.find((r) => r.student.id === 's4');
  assert.ok(s4);
  assert.equal(s4.riskLevel, 'high');
  assert.ok(s4.riskReasons.length >= 1);
  assert.ok(report.insights.length >= 2);
  assert.equal(report.riskDistribution.length, 4);

  // 5-sheet Excel export
  const bytes = buildAnalyticsXlsxBytes(report, 'SDN 01 Nusantara', '2026/2027', '2');
  const wb = XLSX.read(bytes, { type: 'array' });
  assert.deepEqual(wb.SheetNames, [
    'Ringkasan',
    'Per Mata Pelajaran',
    'Per Rombel & Tingkat',
    'Capaian TP SLM SAS',
    'Analisis Siswa',
  ]);
});


