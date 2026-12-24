import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultReferenceCodeConfig,
  InMemoryReferenceCodeStore,
  isProvisionalOfflineCode,
  matchesReferenceCodeSearch,
  ReferenceCodeService,
} from './referenceCodes';
import { filterSubjectsByQuery } from './grading';
import type { ReferenceCodeActor } from '../types/referenceCode';
import type {
  SchoolMemberRecord,
  SchoolProfile,
  Student,
  SubjectInfo,
  TeachingAssignment,
  TeachingSchedule,
} from '../types/rapor';

const ADMIN_ACTOR: ReferenceCodeActor = {
  uid: 'admin-1',
  name: 'Operator Sekolah',
  role: 'admin',
};

const TEACHER_ACTOR: ReferenceCodeActor = {
  uid: 'guru-1',
  name: 'Budi Santoso',
  role: 'teacher',
};

function makeService(schoolId = 'school_a') {
  const store = new InMemoryReferenceCodeStore({ schoolId });
  const service = new ReferenceCodeService(store);
  return { store, service };
}

test('1 & 3. Guru baru mendapatkan kode otomatis yang bersih dari gelar dan unik meski nama sama', async () => {
  const { service } = makeService();

  const c1 = await service.generateCode('teacher', { entityId: 'u1', name: 'Drs. Ahmad Fauzi, M.Pd.' }, ADMIN_ACTOR);
  const c2 = await service.generateCode('teacher', { entityId: 'u2', name: 'Ibu Siti Rahma, S.Pd.' }, ADMIN_ACTOR);
  const c3 = await service.generateCode('teacher', { entityId: 'u3', name: 'Ahmad Fauzi' }, ADMIN_ACTOR);
  const cShort = await service.generateCode('teacher', { entityId: 'u4', name: 'Al' }, ADMIN_ACTOR);

  assert.equal(c1, 'GUR-AHM-001');
  assert.equal(c2, 'GUR-SIT-002');
  assert.equal(c3, 'GUR-AHM-003'); // Same name -> guaranteed unique
  assert.equal(cShort, 'GUR-AL-004'); // Short name handled gracefully
});

test('2 & 4. Mapel baru menggunakan kamus singkatan standar dan nama serupa tidak duplikat', async () => {
  const { service } = makeService();

  const mtk = await service.generateCode('subject', { entityId: 'mtk', name: 'Matematika' }, ADMIN_ACTOR);
  const bin = await service.generateCode('subject', { entityId: 'bin', name: 'Bahasa Indonesia' }, ADMIN_ACTOR);
  const big = await service.generateCode('subject', { entityId: 'big', name: 'Bahasa Inggris' }, ADMIN_ACTOR);
  const ipa = await service.generateCode('subject', { entityId: 'ipas', name: 'IPAS' }, ADMIN_ACTOR);
  const pai = await service.generateCode('subject', { entityId: 'pai', name: 'Pendidikan Agama Islam' }, ADMIN_ACTOR);
  const pjok = await service.generateCode('subject', { entityId: 'pjok', name: 'Pendidikan Jasmani dan Olahraga' }, ADMIN_ACTOR);
  const sbk = await service.generateCode('subject', { entityId: 'sbk', name: 'Seni Budaya' }, ADMIN_ACTOR);
  const tik = await service.generateCode('subject', { entityId: 'tik', name: 'Informatika' }, ADMIN_ACTOR);
  const mtk2 = await service.generateCode('subject', { entityId: 'mtk-lanjutan', name: 'Matematika Lanjutan' }, ADMIN_ACTOR);

  assert.equal(mtk, 'MPL-MAT-001');
  assert.equal(bin, 'MPL-BIN-002');
  assert.equal(big, 'MPL-BIG-003');
  assert.equal(ipa, 'MPL-IPA-004');
  assert.equal(pai, 'MPL-PAI-005');
  assert.equal(pjok, 'MPL-PJOK-006');
  assert.equal(sbk, 'MPL-SBK-007');
  assert.equal(tik, 'MPL-TIK-008');
  assert.equal(mtk2, 'MPL-MAT-009');
  assert.notEqual(mtk, mtk2);
});

test('5. Perubahan nama entitas tidak pernah mengubah kode referensi yang sudah ada (immutability)', async () => {
  const { service } = makeService();

  const original = await service.generateCode('teacher', { entityId: 'u1', name: 'Ahmad' }, ADMIN_ACTOR);
  assert.equal(original, 'GUR-AHM-001');

  // Re-invoking after name edit with existingCode keeps original code intact
  const afterRename = await service.generateCode(
    'teacher',
    { entityId: 'u1', name: 'Zainal Ahmad Fauzi', existingCode: original },
    ADMIN_ACTOR,
  );
  assert.equal(afterRename, 'GUR-AHM-001');
});

test('6. Penghapusan data tidak membuat kode lama digunakan kembali secara tidak sengaja', async () => {
  const { service } = makeService();

  const s1 = await service.generateCode('student', { entityId: 'st1', academicYear: '2026/2027' }, ADMIN_ACTOR);
  const s2 = await service.generateCode('student', { entityId: 'st2', academicYear: '2026/2027' }, ADMIN_ACTOR);
  assert.equal(s1, 'SIS-2026-0001');
  assert.equal(s2, 'SIS-2026-0002');

  await service.markEntityDeleted('student', 'st2', s2, ADMIN_ACTOR);

  // Next student MUST get 0003, never reuse 0002!
  const s3 = await service.generateCode('student', { entityId: 'st3', academicYear: '2026/2027' }, ADMIN_ACTOR);
  assert.equal(s3, 'SIS-2026-0003');
});

test('7. Banyak pengguna membuat data bersamaan (concurrency) tanpa duplikasi kode', async () => {
  const { service } = makeService();

  const results = await Promise.all(
    Array.from({ length: 30 }, (_, idx) =>
      service.generateCode(
        'student',
        { entityId: `st-concurrent-${idx}`, academicYear: '2026/2027' },
        ADMIN_ACTOR,
      ),
    ),
  );

  assert.equal(results.length, 30);
  assert.equal(new Set(results).size, 30, 'All 30 concurrent student codes must be strictly unique');
  assert.ok(results.includes('SIS-2026-0001'));
  assert.ok(results.includes('SIS-2026-0030'));
});

test('8. Migrasi data lama bersifat idempotent, menjaga primary key, dan tidak menimpa kode valid', async () => {
  const { service } = makeService();

  const school: SchoolProfile = {
    schoolName: 'SDN 01 Harapan',
    npsn: '12345678',
    address: 'Jl. Merdeka',
    academicYear: '2026/2027',
    semester: '1',
    headmasterName: 'Kepala Sekolah',
    headmasterNip: '19700101',
    reportDate: '2026-12-24',
    homeroomTeachers: { '4A': 'Ahmad Fauzi' },
  };
  const students: Student[] = [
    { id: 'uuid-st-1', nis: '1001', name: 'Ani', gender: 'P', rombel: '4A' },
    { id: 'uuid-st-2', nis: '1002', name: 'Budi', gender: 'L', rombel: '4A', referenceCode: 'SIS-2026-0099' },
  ];
  const subjects: SubjectInfo[] = [
    { id: 'sub-mtk', code: 'MTK', name: 'Matematika', shortName: 'MTK', tpCount: 4, slmCount: 2, tpLabels: ['TP1'] },
  ];
  const members: SchoolMemberRecord[] = [
    { uid: 'uid-guru-1', displayName: 'Ahmad Fauzi', role: 'teacher', assignedSubjectIds: ['sub-mtk'], assignedRombels: ['4A'] },
  ];
  const assignments: Record<string, TeachingAssignment> = {
    'asg-1': {
      id: 'asg-1',
      teacherUid: 'uid-guru-1',
      teacherName: 'Ahmad Fauzi',
      subjectId: 'sub-mtk',
      rombel: '4A',
      curriculum: 'Kurikulum Merdeka',
      academicYear: '2026/2027',
      semester: '1',
      status: 'active',
      startDate: '2026-07-15',
      assignedByUid: 'admin-1',
      assignedByName: 'Admin',
    },
  };
  const schedules: Record<string, TeachingSchedule> = {
    'sch-1': {
      id: 'sch-1',
      rombel: '4A',
      subjectId: 'sub-mtk',
      teacherUid: 'uid-guru-1',
      teacherName: 'Ahmad Fauzi',
      dayOfWeek: 1,
      startTime: '07:00',
      endTime: '07:35',
      semester: '1',
      academicYear: '2026/2027',
      isActive: true,
    },
  };

  const firstRun = await service.migrateLegacyWorkspace({
    school,
    students,
    subjects,
    schoolMembers: members,
    teachingAssignments: assignments,
    schedules,
    learningPlans: {},
    attendanceLogs: {},
    subjectAttendanceSessions: {},
    notes: {},
    actor: ADMIN_ACTOR,
  });

  assert.equal(firstRun.school.academicYearCode, 'TA-2026-2027');
  assert.equal(firstRun.school.semesterCode, 'SEM-2026-1');
  assert.equal(firstRun.school.classProfiles?.['4A']?.referenceCode, 'RBL-4A-2026');
  assert.equal(firstRun.school.classProfiles?.['4A']?.gradeLevelCode, 'KLS-4');
  assert.equal(firstRun.students[0].id, 'uuid-st-1'); // PK untouched
  assert.equal(firstRun.students[0].referenceCode, 'SIS-2026-0001');
  assert.equal(firstRun.students[1].referenceCode, 'SIS-2026-0099'); // Existing code untouched!
  assert.equal(firstRun.subjects[0].referenceCode, 'MPL-MAT-001');
  assert.equal(firstRun.schoolMembers[0].referenceCode, 'GUR-AHM-001');
  assert.equal(firstRun.teachingAssignments['asg-1'].referenceCode, 'TGS-2026-001');
  assert.equal(firstRun.schedules['sch-1'].referenceCode, 'JDL-2026-001');
  assert.ok(firstRun.stats.migratedCount >= 8);

  // Second run must be 100% idempotent (0 new migrations)
  const secondRun = await service.migrateLegacyWorkspace({
    school: firstRun.school,
    students: firstRun.students,
    subjects: firstRun.subjects,
    schoolMembers: firstRun.schoolMembers,
    teachingAssignments: firstRun.teachingAssignments,
    schedules: firstRun.schedules,
    learningPlans: {},
    attendanceLogs: {},
    subjectAttendanceSessions: {},
    notes: {},
    actor: ADMIN_ACTOR,
  });
  assert.equal(secondRun.stats.migratedCount, 0);
  assert.equal(secondRun.students[0].referenceCode, firstRun.students[0].referenceCode);
});

test('9. Pencarian berdasarkan kode referensi berfungsi lintas utilitas & filterSubjectsByQuery', () => {
  assert.equal(matchesReferenceCodeSearch('GUR-AHM-001', 'GUR-AHM-001', 'Ahmad Fauzi'), true);
  assert.equal(matchesReferenceCodeSearch('ahm-001', 'GUR-AHM-001', 'Ahmad Fauzi'), true);
  assert.equal(matchesReferenceCodeSearch('GUR-SIT-002', 'GUR-AHM-001', 'Ahmad Fauzi'), false);

  const subjects: SubjectInfo[] = [
    { id: 'mtk', code: 'MTK', referenceCode: 'MPL-MAT-001', name: 'Matematika', shortName: 'MTK', tpCount: 4, slmCount: 2, tpLabels: [] },
    { id: 'ipa', code: 'IPAS', referenceCode: 'MPL-IPA-002', name: 'IPAS', shortName: 'IPAS', tpCount: 4, slmCount: 2, tpLabels: [] },
  ];
  const matched = filterSubjectsByQuery(subjects, 'MPL-IPA-002');
  assert.equal(matched.length, 1);
  assert.equal(matched[0].id, 'ipa');
});

test('10. Hak akses RBAC menolak Guru mengubah konfigurasi, mereset sequence, atau meregenerasi kode', async () => {
  const { service } = makeService();
  const cfg = createDefaultReferenceCodeConfig();

  await assert.rejects(
    () => service.updateConfig(cfg, TEACHER_ACTOR),
    /hanya Admin/i,
  );
  await assert.rejects(
    () => service.resetSequence('student', '2026', 0, TEACHER_ACTOR),
    /hanya Admin/i,
  );
  await assert.rejects(
    () => service.regenerateCode('teacher', 'u1', 'GUR-AHM-001', { name: 'Ahmad' }, TEACHER_ACTOR),
    /hanya Admin/i,
  );

  // Admin succeeds & archives old code as alias + logs audit entry
  const initial = await service.generateCode('teacher', { entityId: 'u1', name: 'Ahmad' }, ADMIN_ACTOR);
  const regen = await service.regenerateCode(
    'teacher',
    'u1',
    initial,
    { name: 'Ahmad' },
    ADMIN_ACTOR,
    { customCode: 'GUR-AHM-088', reason: 'Penyesuaian SK' },
  );
  assert.equal(regen.code, 'GUR-AHM-088');
  assert.equal(regen.previousCode, 'GUR-AHM-001');
  const logs = await service.listAuditLogs();
  assert.ok(logs.some((l) => l.action === 'regenerate' && l.code === 'GUR-AHM-088' && l.previousCode === 'GUR-AHM-001'));
});

test('11. Offline code generation aman antar perangkat & sinkronisasi tidak mengganti kode final valid', async () => {
  const { service } = makeService();

  const offDevA = service.generateOfflineSafeCode('class_attendance', 'DEVA');
  const offDevB = service.generateOfflineSafeCode('class_attendance', 'DEVB');
  assert.ok(isProvisionalOfflineCode(offDevA));
  assert.ok(isProvisionalOfflineCode(offDevB));
  assert.notEqual(offDevA, offDevB);

  // Reconciling provisional code upgrades it to final server code
  const reconciled = await service.reconcileCodeOnSync(
    offDevA,
    'class_attendance',
    { entityId: 'att-1', rombel: '4A', academicYear: '2026/2027' },
    TEACHER_ACTOR,
  );
  assert.equal(reconciled, 'ABK-4A-001');
  assert.equal(isProvisionalOfflineCode(reconciled), false);

  // Reconciling an already-valid final code MUST NEVER replace it!
  const secondSync = await service.reconcileCodeOnSync(
    reconciled,
    'class_attendance',
    { entityId: 'att-1', rombel: '4A', academicYear: '2026/2027' },
    TEACHER_ACTOR,
  );
  assert.equal(secondSync, 'ABK-4A-001');
});

test('12. Reservasi kode cocok 100% saat disimpan & isolasi multi-tenant terpisah antar sekolah', async () => {
  const { service: schoolA } = makeService('school_a');
  const { service: schoolB } = makeService('school_b');

  // Reserve code for form preview, then consume it when saving
  const reserved = await schoolA.reserveCode('student', { academicYear: '2026/2027' }, ADMIN_ACTOR);
  assert.equal(reserved.code, 'SIS-2026-0001');
  const savedCode = await schoolA.generateCode(
    'student',
    { entityId: 'st-form-1', academicYear: '2026/2027' },
    ADMIN_ACTOR,
    { reservedCode: reserved.code },
  );
  assert.equal(savedCode, reserved.code);

  // Separate tenant schoolB starts cleanly on its own sequence
  const schoolBFirst = await schoolB.generateCode(
    'student',
    { entityId: 'st-b-1', academicYear: '2026/2027' },
    ADMIN_ACTOR,
  );
  assert.equal(schoolBFirst, 'SIS-2026-0001');

  // Different academic years produce distinct rombel codes
  const rbl2026 = await schoolA.generateCode('rombel', { entityId: '4A_2026', rombel: '4A', academicYear: '2026/2027' }, ADMIN_ACTOR);
  const rbl2027 = await schoolA.generateCode('rombel', { entityId: '4A_2027', rombel: '4A', academicYear: '2027/2028' }, ADMIN_ACTOR);
  assert.equal(rbl2026, 'RBL-4A-2026');
  assert.equal(rbl2027, 'RBL-4A-2027');
});

test('13 & 14. Perubahan konfigurasi dan reset sequence tidak merusak kode lama & tidak membuat duplikat', async () => {
  const { service } = makeService();

  const oldCode = await service.generateCode('student', { entityId: 'st1', academicYear: '2026/2027' }, ADMIN_ACTOR);
  assert.equal(oldCode, 'SIS-2026-0001');

  // Reset sequence to 0 — existing index entry SIS-2026-0001 is protected, so next code skips 0001 -> 0002!
  await service.resetSequence('student', '2026', 0, ADMIN_ACTOR);
  const nextAfterReset = await service.generateCode('student', { entityId: 'st2', academicYear: '2026/2027' }, ADMIN_ACTOR);
  assert.equal(nextAfterReset, 'SIS-2026-0002');

  // Change prefix for future subjects; reject colliding prefix
  const cfg = service.getConfigSnapshot();
  cfg.rules.subject.prefix = 'GUR'; // Collides with teacher prefix
  await assert.rejects(() => service.updateConfig(cfg, ADMIN_ACTOR), /bentrok/i);

  cfg.rules.subject.prefix = 'MAP';
  await service.updateConfig(cfg, ADMIN_ACTOR);
  const newSubj = await service.generateCode('subject', { entityId: 's-new', name: 'Matematika' }, ADMIN_ACTOR);
  assert.equal(newSubj, 'MAP-MAT-001');

  // Old student code still present in index untouched
  const entries = await service.listIndexEntries();
  assert.ok(entries.some((e) => e.code === 'SIS-2026-0001' && e.status === 'active'));
});
