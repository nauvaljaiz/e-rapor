import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAnalyticsCsv,
  buildAnalyticsReport,
  buildAnalyticsXlsxBytes,
  simulateKkmImpact,
} from './analytics';
import { XLSX } from './xlsxLibrary';
import { DEFAULT_GRADING_CONFIG } from './grading';
import type {
  AssignmentLearningPlan,
  ClassAttendanceSession,
  Student,
  StudentRaporNote,
  StudentSubjectGrade,
  SubjectAttendanceSession,
  SubjectInfo,
  TeachingAssignment,
} from '../types/rapor';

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

  // 8-sheet Excel export
  const bytes = buildAnalyticsXlsxBytes(report, 'SDN 01 Nusantara', '2026/2027', '2');
  const wb = XLSX.read(bytes, { type: 'array' });
  assert.deepEqual(wb.SheetNames, [
    'Ringkasan',
    'Per Mata Pelajaran',
    'Per Rombel & Tingkat',
    'Capaian TP SLM SAS',
    'Kinerja Guru',
    'Kehadiran & Ekskul',
    'Analisis Siswa',
    'Daftar Tindak Lanjut',
  ]);
});

test('computes advanced stats, KKTP mastery, daily attendance trends, teacher readiness, rapor readiness, and KKM simulator', () => {
  const kktpSubjects: SubjectInfo[] = [
    {
      ...SUBJECTS[0],
      group: 'Wajib',
      tpKktpCounts: [2, 1],
      tpKktpLabels: { tp1: ['Membaca Bilangan', 'Menulis Bilangan'] },
    },
    {
      ...SUBJECTS[1],
      group: 'Muatan Lokal',
    },
  ];

  const gradesWithKktp: Record<string, StudentSubjectGrade> = {
    ...GRADES,
    '1_4A_mtk_s1': {
      ...GRADES['1_4A_mtk_s1'],
      kktpScores: { tp1: [96, 92] },
    },
    '1_4A_mtk_s2': {
      ...GRADES['1_4A_mtk_s2'],
      kktpScores: { tp1: [62, 58] },
    },
  };

  const notes: Record<string, StudentRaporNote> = {
    '1_s1': {
      id: '1_s1',
      studentId: 's1',
      rombel: '4A',
      semester: '1',
      catatanWali: 'Sangat aktif dan tekun belajar.',
      ekstrakurikuler: 'Pramuka',
      predikatEkskul: 'Sangat Baik',
    },
    '1_s2': {
      id: '1_s2',
      studentId: 's2',
      rombel: '4A',
      semester: '1',
      catatanWali: 'Perlu pendampingan tambahan pada Matematika.',
      ekstrakurikuler: 'Pramuka',
      predikatEkskul: 'Baik',
    },
  };

  const attendanceLogs: Record<string, ClassAttendanceSession> = {
    '1_4A_2026-08-03': {
      id: '1_4A_2026-08-03',
      rombel: '4A',
      semester: '1',
      date: '2026-08-03', // Monday
      records: { s1: { status: 'H' }, s2: { status: 'A' } },
    },
    '1_4A_2026-09-04': {
      id: '1_4A_2026-09-04',
      rombel: '4A',
      semester: '1',
      date: '2026-09-04', // Friday
      records: { s1: { status: 'H' }, s2: { status: 'H' } },
    },
  };

  const subjectAttendanceSessions: Record<string, SubjectAttendanceSession> = {
    '1_4A_mtk_sch1_2026-08-03': {
      id: '1_4A_mtk_sch1_2026-08-03',
      rombel: '4A',
      subjectId: 'mtk',
      scheduleId: 'sch1',
      teacherUid: 'teacher-mtk',
      teacherName: 'Budi, S.Pd.',
      semester: '1',
      academicYear: '2026/2027',
      date: '2026-08-03',
      dayOfWeek: 1,
      status: 'locked',
      records: { s1: { status: 'H' }, s2: { status: 'A' } },
    },
  };

  const teachingAssignments: Record<string, TeachingAssignment> = {
    asg1: {
      id: 'asg1',
      teacherUid: 'teacher-mtk',
      teacherName: 'Budi, S.Pd.',
      subjectId: 'mtk',
      rombel: '4A',
      curriculum: 'Kurikulum Merdeka',
      academicYear: '2026/2027',
      semester: '1',
      jpPerWeek: 5,
      status: 'active',
      startDate: '2026-07-15',
      assignedByUid: 'admin1',
      assignedByName: 'Operator',
    },
  };

  const learningPlans: Record<string, AssignmentLearningPlan> = {
    asg1: {
      id: 'asg1',
      assignmentId: 'asg1',
      subjectId: 'mtk',
      rombel: '4A',
      teacherUid: 'teacher-mtk',
      curriculum: 'Kurikulum Merdeka',
      academicYear: '2026/2027',
      semester: '1',
      slmCount: 2,
      learningTargets: [
        {
          id: 'tp1',
          order: 1,
          code: 'TP 1',
          title: 'Bilangan Cacah',
          description: 'Mengenal bilangan cacah',
          unitOrTopic: 'Bab 1',
          kktpItems: [
            {
              id: 'k1',
              order: 1,
              title: 'Membaca',
              description: 'Membaca bilangan',
              indicator: 'Benar',
              assessmentType: 'Formatif',
              passingThreshold: 70,
            },
          ],
        },
      ],
      learningResources: [
        {
          id: 'r1',
          kind: 'Modul Ajar',
          title: 'Modul Bilangan',
          description: 'Modul inti',
          unitOrTopic: 'Bab 1',
        },
      ],
      history: [],
    },
  };

  const report = buildAnalyticsReport({
    students: STUDENTS,
    subjects: kktpSubjects,
    grades: gradesWithKktp,
    notes,
    attendanceLogs,
    subjectAttendanceSessions,
    teachingAssignments,
    learningPlans,
    config: DEFAULT_GRADING_CONFIG,
    semester: '1',
    isAdmin: true,
    isSignedIn: true,
  });

  // Advanced stats
  assert.ok(report.advancedStats.p10 !== null);
  assert.ok(report.advancedStats.p90 !== null);
  assert.ok(report.advancedStats.iqr !== null);
  assert.ok(report.advancedStats.cvPct !== null);
  assert.ok(report.advancedStats.skewness !== null);

  // Granular KKTP mastery
  assert.equal(report.kktpMastery.length, 2);
  assert.equal(report.kktpMastery[0].label, 'Membaca Bilangan');
  assert.equal(report.kktpMastery[0].gradedCount, 2);

  // Subject groups
  assert.equal(report.subjectGroupBreakdown.length, 2);
  assert.ok(report.subjectGroupBreakdown.some((g) => g.group === 'Muatan Lokal'));

  // Daily attendance trends & weekday pattern & chronic absence (s2 has alfa=4)
  assert.equal(report.dailyAttendance.totalClassSessions, 2);
  assert.equal(report.dailyAttendance.totalSubjectSessions, 1);
  assert.equal(report.dailyAttendance.lockedSubjectSessions, 1);
  assert.equal(report.dailyAttendance.monthlyTrend.length, 2);
  assert.equal(report.dailyAttendance.highestAbsenceWeekday?.day, 1); // Monday had 50% attendance
  assert.ok(report.chronicAbsentStudents.some((s) => s.student.id === 's2'));

  // Teacher & Assignment readiness
  assert.equal(report.teacherPerformance.length, 1);
  assert.equal(report.teacherPerformance[0].totalJpPerWeek, 5);
  assert.equal(report.teacherPerformance[0].resourceCount, 1);
  assert.equal(report.teacherPerformance[0].subjectAttendanceCount, 1);
  assert.equal(report.assignmentReadiness[0].hasLearningPlan, true);

  // Rapor readiness & extracurriculars
  assert.equal(report.raporReadiness.readyForPrintCount, 2);
  assert.equal(report.raporReadiness.notesFilledCount, 2);
  assert.equal(report.raporReadiness.extracurricularBreakdown.length, 1);
  assert.equal(report.raporReadiness.extracurricularBreakdown[0].name, 'Pramuka');
  assert.equal(report.raporReadiness.extracurricularBreakdown[0].participantCount, 2);

  // What-If KKM simulator
  const simLow = simulateKkmImpact(report, 55);
  const simHigh = simulateKkmImpact(report, 85);
  assert.equal(simLow.simulatedPassRate, 100);
  assert.ok((simHigh.simulatedPassRate ?? 100) < (simLow.simulatedPassRate ?? 0));
  assert.ok(simHigh.simulatedRemedialStudents >= simLow.simulatedRemedialStudents);
});


