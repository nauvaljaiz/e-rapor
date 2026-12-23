import assert from 'node:assert/strict';
import test from 'node:test';
import type { SchoolProfile, Student, SubjectInfo, TeachingSchedule } from '../types/rapor';
import type { DapodikPdExtended, DapodikState } from '../types/dapodik';
import { createDefaultDapodikState } from '../data/dapodikSeed';
import {
  buildContinueSemesterRombels,
  buildImportedStudents,
  buildJadwalFromTeachingSchedules,
  buildPembelajaranFromSubjects,
  cascadeClearDeletedLinks,
  cascadeRenameBangunan,
  cascadeRenameKurikulum,
  cascadeRenamePtk,
  cascadeRenameRombel,
  cascadeRenameRuang,
  computeEffectiveRombelMemberCount,
  computeRombelSchoolSyncPatch,
  computeUnifiedEkskulRombels,
  computeUnifiedRegulerRombels,
  countActiveEkskulMembers,
  getAllSchoolRombelIds,
  getDeleteDependentSummary,
  mergeStudentChanges,
  normalizePdExtendedSync,
  reconcileDapodikWithCore,
  syncGraduatedStudentsToPdKeluar,
} from './dapodikSync';

function makeSchool(overrides: Partial<SchoolProfile> = {}): SchoolProfile {
  return {
    schoolName: 'SDN Nusantara 01',
    npsn: '20201234',
    address: 'Jl. Merdeka 1, Sukasari, Bandung',
    headmasterName: 'Drs. Ahmad',
    headmasterNip: '197001011995011001',
    academicYear: '2026/2027',
    semester: '1',
    reportDate: '2026-12-18',
    homeroomTeachers: {
      '1A': 'Bu Sari',
      '2A': 'Pak Budi',
    },
    classProfiles: {
      '1A': { rombel: '1A', homeroomTeacher: 'Bu Sari', room: 'Ruang 1A Baru', capacity: 30 },
    },
    ...overrides,
  };
}

function makeStudents(): Student[] {
  return [
    { id: 's1', nis: '1001', name: 'Andi', gender: 'L', rombel: '1A', nik: '3273010101010001' },
    { id: 's2', nis: '1002', name: 'Bela', gender: 'P', rombel: '1A', nik: '3273010101010002' },
    { id: 's3', nis: '2001', name: 'Citra', gender: 'P', rombel: '6A', nik: '3273010101010003' },
  ];
}

function makeState(): DapodikState {
  const base = createDefaultDapodikState();
  return {
    ...base,
    sekolah: {
      ...base.sekolah,
      operator: 'Bu Sari',
      kurikulum: 'Kurikulum Merdeka',
      ekskul: [{ id: 'leg-1', nama: 'Pramuka', pembina: 'Pak Budi', jadwal: 'Jumat', peserta: 0 }],
    },
    tanah: [
      { id: 't1', nama: 'Tanah Utama', no_sertifikat: 'S-01', luas: 1000, luas_tersedia: 400, kepemilikan: 'Pemda', ket_tanah: 'SHM' },
    ],
    bangunan: [
      { id: 'b1', nama: 'Gedung A', kode: 'GA', lantai: 1, luas: 300, tahun: 2015, kondisi: 'Baik', kerusakan: 0, tanah_id: 't1' },
    ],
    ruang: [
      { id: 'r1', nama: 'Ruang Kelas 1A', jenis: 'Ruang Teori/Kelas', bangunan: 'Gedung Lama', bangunan_id: 'b1', lantai: 1, luas: 56, kapasitas: 28, kondisi: 'Baik' },
    ],
    sarana: [
      { id: 'sr1', kategori: 'Alat', nama: 'Proyektor', jenis: 'Elektronik', ruang: 'Ruang Lama', ruang_id: 'r1', jumlah: 1, layak: 1, sumber: 'BOS' },
    ],
    ptk: [
      {
        id: 'ptk1',
        nama: 'Bu Sari',
        nik: '3273010101019991',
        nuptk: '1234567890123456',
        nip: '',
        jk: 'P',
        kategori: 'Guru',
        status_kepegawaian: 'PNS',
        jenis_ptk: 'Guru Kelas',
        mapel: 'Tematik',
        tmt_pns: '2015-01-01',
        sertifikasi: 'Sudah',
        email: 'sari@sekolah.sch.id',
        aktif: true,
      },
      {
        id: 'ptk2',
        nama: 'Pak Budi',
        nik: '3273010101019992',
        nuptk: '1234567890123457',
        nip: '',
        jk: 'L',
        kategori: 'Guru',
        status_kepegawaian: 'PPPK',
        jenis_ptk: 'Guru Mapel',
        mapel: 'PJOK',
        tmt_pns: '',
        sertifikasi: 'Belum',
        email: 'budi@sekolah.sch.id',
        aktif: true,
      },
    ],
    penugasan: [
      {
        id: 'pen1',
        ptk_id: 'ptk1',
        ptk_nama: 'Nama Lama Sari',
        jenis_penugasan: 'Wali Kelas',
        target_rombel_atau_mapel: '1A',
        no_sk: 'SK-01',
        tgl_mulai: '2026-07-01',
        jam_per_minggu: 24,
        status: 'Aktif',
      },
    ],
    rombel: [
      {
        id: 'rmb1',
        nama: '1A',
        jenis: 'Reguler',
        tingkat: '1',
        kurikulum: 'Kurikulum Merdeka',
        tahun_ajaran: '2026/2027',
        semester: '1',
        wali_kelas: 'Wali Lama',
        ruang: 'Ruang Kelas 1A',
        jumlah_anggota: 99,
        kapasitas: 28,
        status_rombel: 'Aktif',
      },
      {
        id: 'rmb-arsip',
        nama: '1A',
        jenis: 'Reguler',
        tingkat: '1',
        kurikulum: 'Kurikulum 2013',
        tahun_ajaran: '2024/2025',
        semester: '2',
        wali_kelas: 'Wali Arsip',
        ruang: 'Ruang Kelas 1A',
        jumlah_anggota: 25,
        kapasitas: 28,
        status_rombel: 'Arsip',
      },
    ],
    pembelajaran: [
      {
        id: 'pb1',
        tahun_ajaran: '2026/2027',
        semester: '1',
        rombel: '1A',
        subject_id: 'mat',
        kode_mapel: 'OLD',
        nama_mapel: 'Matematika Lama',
        kurikulum: 'Kurikulum Merdeka',
        guru_nama: 'Nama Lama Sari',
        ptk_id: 'ptk1',
        ruang: 'Ruang Kelas 1A',
        alokasi_jp: 4,
        status: 'Aktif',
      },
    ],
    jadwal: [
      {
        id: 'jdw1',
        hari: 'Senin',
        jam: '07:30 - 09:00',
        rombel: '1A',
        mapel: 'Matematika',
        guru: 'Bu Sari',
        ruang: 'Ruang Kelas 1A',
      },
    ],
    ekskulMaster: [
      {
        id: 'eks1',
        nama: 'Robotik',
        kategori: 'Pilihan',
        pembina_ptk_id: 'ptk2',
        pembina_nama: 'Nama Lama Budi',
        jadwal: 'Sabtu 09:00',
        ruang: 'Ruang Kelas 1A',
        anggota_ids: ['s1', 'deleted-student'],
        prestasi: [],
        status: 'Aktif',
      },
    ],
  };
}

test('reconcileDapodikWithCore syncs live counts, FKs, legacy ekskul, pdExtended, and is idempotent', () => {
  const school = makeSchool();
  const students = makeStudents();
  const subjects: SubjectInfo[] = [
    { id: 'mat', name: 'Matematika', shortName: 'MTK', code: 'MTK', tpCount: 4, slmCount: 2, tpLabels: ['TP1', 'TP2', 'TP3', 'TP4'] },
  ];
  const state = makeState();
  state.pdExtended = {
    s1: {
      studentId: 's1',
      nisn: '0012345678',
      tempat_lahir: 'Bandung',
      tgl_lahir: '2019-01-01',
      agama: 'Islam',
      alamat: 'Jl. Merdeka',
      nama_ayah: 'Old Father',
      status_hidup_ayah: 'Masih Hidup',
      nama_ibu: 'Old Mother',
      status_hidup_ibu: 'Masih Hidup',
      ayah: { nama: 'New Father', nik: '', tahun_lahir: '1985', pendidikan: 'S1', pekerjaan: 'Wiraswasta', penghasilan: 'Rp 3.000.000', status_hidup: 'Meninggal Dunia' },
      ibu: { nama: 'New Mother', nik: '', tahun_lahir: '1988', pendidikan: 'S1', pekerjaan: 'Guru', penghasilan: 'Rp 3.000.000', status_hidup: 'Masih Hidup' },
      periodikHistory: [
        {
          id: 'p1',
          tahun_ajaran: '2025/2026',
          semester: '1',
          tinggi_cm: 110,
          berat_kg: 20,
          jarak_rumah_km: 1,
          waktu_tempuh_menit: 10,
          jumlah_saudara: 1,
          updated_at: '2025-08-01',
        },
        {
          id: 'p2',
          tahun_ajaran: '2026/2027',
          semester: '1',
          tinggi_cm: 118,
          berat_kg: 24,
          jarak_rumah_km: 3,
          waktu_tempuh_menit: 20,
          jumlah_saudara: 2,
          updated_at: '2026-08-01',
        },
      ],
    },
  };

  const first = reconcileDapodikWithCore({ state, school, students, subjects });
  assert.equal(first.changed, true);

  // Active Reguler rombel updated; Arsip untouched
  const activeRmb = first.nextState.rombel.find((r) => r.id === 'rmb1');
  const arsipRmb = first.nextState.rombel.find((r) => r.id === 'rmb-arsip');
  assert.equal(activeRmb?.jumlah_anggota, 2);
  assert.equal(activeRmb?.wali_kelas, 'Bu Sari');
  assert.equal(arsipRmb?.jumlah_anggota, 25);
  assert.equal(arsipRmb?.wali_kelas, 'Wali Arsip');

  // FK display names synced
  assert.equal(first.nextState.penugasan[0].ptk_nama, 'Bu Sari');
  assert.equal(first.nextState.pembelajaran[0].nama_mapel, 'Matematika');
  assert.equal(first.nextState.pembelajaran[0].kode_mapel, 'MTK');
  assert.equal(first.nextState.pembelajaran[0].guru_nama, 'Bu Sari');
  assert.equal(first.nextState.ruang[0].bangunan, 'Gedung A');
  assert.equal(first.nextState.sarana[0].ruang, 'Ruang Kelas 1A');

  // Legacy sekolah.ekskul migrated to ekskulMaster and active count ignores deleted-student
  assert.ok(first.nextState.ekskulMaster.some((e) => e.nama === 'Pramuka'));
  const robotik = first.nextState.ekskulMaster.find((e) => e.id === 'eks1');
  assert.equal(robotik?.pembina_nama, 'Pak Budi');
  const projectedRobotik = first.nextState.sekolah.ekskul?.find((e) => e.id === 'eks1');
  assert.equal(projectedRobotik?.peserta, 1);

  // pdExtended normalized
  assert.equal(first.nextState.pdExtended.s1.nama_ayah, 'New Father');
  assert.equal(first.nextState.pdExtended.s1.status_hidup_ayah, 'Meninggal Dunia');
  assert.equal(first.nextState.pdExtended.s1.nama_ibu, 'New Mother');
  assert.equal(first.nextState.pdExtended.s1.jarak_rumah_km, 3);
  assert.equal(first.nextState.pdExtended.s1.waktu_tempuh_menit, 20);
  assert.equal(first.nextState.pdExtended.s1.jumlah_saudara, 2);

  // Idempotency check
  const second = reconcileDapodikWithCore({
    state: first.nextState,
    school,
    students,
    subjects,
  });
  assert.equal(second.changed, false);
  assert.equal(second.changes.length, 0);
});

test('computeEffectiveRombelMemberCount and computeUnifiedRegulerRombels use live student counts', () => {
  const school = makeSchool();
  const students = makeStudents();
  const state = makeState();

  const effective = computeEffectiveRombelMemberCount(state.rombel[0], students);
  assert.equal(effective, 2);
  assert.equal(computeEffectiveRombelMemberCount(state.rombel[1], students), 25);

  const unified = computeUnifiedRegulerRombels({
    rombel: state.rombel,
    students,
    school,
    kurikulum: 'Kurikulum Merdeka',
  });
  const r1A = unified.find((r) => r.id === 'rmb1');
  const r6A = unified.find((r) => r.nama === '6A');
  assert.equal(r1A?.jumlah_anggota, 2);
  assert.equal(r1A?.wali_kelas, 'Bu Sari');
  assert.equal(r6A?.id, 'auto-erapor-6A');
  assert.equal(r6A?.jumlah_anggota, 1);
});

test('countActiveEkskulMembers ignores deleted student IDs', () => {
  const students = makeStudents();
  const state = makeState();
  assert.equal(countActiveEkskulMembers(state.ekskulMaster[0], students), 1);
});

test('normalizePdExtendedSync returns same reference when already synchronized', () => {
  const ext: DapodikPdExtended = {
    studentId: 's1',
    nisn: '001',
    tempat_lahir: 'Bandung',
    tgl_lahir: '2019-01-01',
    agama: 'Islam',
    alamat: 'Jl. A',
    nama_ayah: 'Ayah',
    status_hidup_ayah: 'Masih Hidup',
    nama_ibu: 'Ibu',
    status_hidup_ibu: 'Masih Hidup',
    ayah: { nama: 'Ayah', nik: '', tahun_lahir: '1985', pendidikan: 'S1', pekerjaan: 'Pegawai', penghasilan: 'Rp 4.000.000', status_hidup: 'Masih Hidup' },
    ibu: { nama: 'Ibu', nik: '', tahun_lahir: '1987', pendidikan: 'S1', pekerjaan: 'Guru', penghasilan: 'Rp 3.000.000', status_hidup: 'Masih Hidup' },
  };
  assert.equal(normalizePdExtendedSync(ext), ext);
});

test('cascade rename helpers propagate name changes across dependent collections', () => {
  const base = makeState();
  const afterPtk = cascadeRenamePtk(base, 'ptk1', 'Bu Sari', 'Ibu Sari Dewi');
  assert.equal(afterPtk.penugasan[0].ptk_nama, 'Ibu Sari Dewi');
  assert.equal(afterPtk.pembelajaran[0].guru_nama, 'Ibu Sari Dewi');
  assert.equal(afterPtk.jadwal[0].guru, 'Ibu Sari Dewi');
  assert.equal(afterPtk.sekolah.operator, 'Ibu Sari Dewi');

  const afterBangunan = cascadeRenameBangunan(afterPtk, 'b1', 'Gedung A', 'Gedung Utama');
  assert.equal(afterBangunan.ruang[0].bangunan, 'Gedung Utama');

  const afterRuang = cascadeRenameRuang(afterBangunan, 'r1', 'Ruang Kelas 1A', 'Kelas 1A Baru');
  assert.equal(afterRuang.sarana[0].ruang, 'Kelas 1A Baru');
  assert.equal(afterRuang.rombel[0].ruang, 'Kelas 1A Baru');
  assert.equal(afterRuang.pembelajaran[0].ruang, 'Kelas 1A Baru');
  assert.equal(afterRuang.jadwal[0].ruang, 'Kelas 1A Baru');
  assert.equal(afterRuang.ekskulMaster[0].ruang, 'Kelas 1A Baru');

  const afterKur = cascadeRenameKurikulum(afterRuang, 'Kurikulum Merdeka', 'Kurikulum Nasional 2026');
  assert.equal(afterKur.sekolah.kurikulum, 'Kurikulum Nasional 2026');
  assert.equal(afterKur.rombel[0].kurikulum, 'Kurikulum Nasional 2026');
  assert.equal(afterKur.pembelajaran[0].kurikulum, 'Kurikulum Nasional 2026');
});

test('getDeleteDependentSummary and cascadeClearDeletedLinks report and unlink dependents', () => {
  const state = makeState();
  assert.ok(getDeleteDependentSummary(state, 'tanah', 't1', 'Tanah Utama')?.includes('1 bangunan'));
  assert.ok(getDeleteDependentSummary(state, 'bangunan', 'b1', 'Gedung A')?.includes('1 ruang'));
  assert.ok(getDeleteDependentSummary(state, 'ruang', 'r1', 'Ruang Kelas 1A')?.includes('1 sarana'));
  assert.ok(getDeleteDependentSummary(state, 'ptk', 'ptk1', 'Bu Sari')?.includes('1 penugasan'));
  assert.equal(getDeleteDependentSummary(state, 'tanah', 'missing', 'Kosong'), null);

  assert.equal(cascadeClearDeletedLinks(state, 'tanah', 't1').bangunan[0].tanah_id, '');
  assert.equal(cascadeClearDeletedLinks(state, 'bangunan', 'b1').ruang[0].bangunan_id, undefined);
  assert.equal(cascadeClearDeletedLinks(state, 'ruang', 'r1').sarana[0].ruang_id, undefined);
  const afterDelPtk = cascadeClearDeletedLinks(state, 'ptk', 'ptk1');
  assert.equal(afterDelPtk.penugasan[0].ptk_id, '');
  assert.equal(afterDelPtk.pembelajaran[0].ptk_id, undefined);
});

test('buildPembelajaranFromSubjects honors subject rombels, gradeConfigs teacher, ptk_id, and dedup', () => {
  const school = makeSchool();
  const students = makeStudents();
  const state = makeState();
  const subjects: SubjectInfo[] = [
    { id: 'mat', name: 'Matematika', shortName: 'MTK', code: 'MTK', tpCount: 4, slmCount: 2, tpLabels: ['TP1', 'TP2', 'TP3', 'TP4'], rombels: ['1A'] },
    {
      id: 'pjok',
      name: 'PJOK',
      shortName: 'PJOK',
      code: 'PJOK',
      tpCount: 4,
      slmCount: 2,
      tpLabels: ['TP1', 'TP2', 'TP3', 'TP4'],
      rombels: ['6A'],
      gradeConfigs: { 6: { tpCount: 4, slmCount: 2, tpLabels: ['TP1', 'TP2', 'TP3', 'TP4'], teacherName: 'Pak Budi' } },
    },
  ];
  const created = buildPembelajaranFromSubjects({
    subjects,
    students,
    school,
    ptk: state.ptk,
    ruang: state.ruang,
    kurikulumName: 'Kurikulum Merdeka',
    existing: state.pembelajaran,
  });
  assert.equal(created.length, 1);
  assert.equal(created[0].rombel, '6A');
  assert.equal(created[0].subject_id, 'pjok');
  assert.equal(created[0].guru_nama, 'Pak Budi');
  assert.equal(created[0].ptk_id, 'ptk2');
});

test('buildJadwalFromTeachingSchedules maps active Mon-Fri entries and avoids duplicates', () => {
  const school = makeSchool();
  const state = makeState();
  const subjects: SubjectInfo[] = [
    { id: 'mat', name: 'Matematika', shortName: 'MTK', code: 'MTK', tpCount: 4, slmCount: 2, tpLabels: ['TP1', 'TP2', 'TP3', 'TP4'] },
    { id: 'ipa', name: 'IPAS', shortName: 'IPAS', code: 'IPAS', tpCount: 4, slmCount: 2, tpLabels: ['TP1', 'TP2', 'TP3', 'TP4'] },
  ];
  const teachingSchedules: TeachingSchedule[] = [
    {
      id: 'ts1',
      academicYear: '2026/2027',
      semester: '1',
      rombel: '1A',
      subjectId: 'mat',
      teacherUid: 'uid-sari',
      teacherName: 'Bu Sari',
      dayOfWeek: 1,
      startTime: '07:30',
      endTime: '09:00',
      isActive: true,
    },
    {
      id: 'ts2',
      academicYear: '2026/2027',
      semester: '1',
      rombel: '1A',
      subjectId: 'ipa',
      teacherUid: 'uid-budi',
      teacherName: 'Pak Budi',
      dayOfWeek: 2,
      startTime: '09:15',
      endTime: '10:45',
      isActive: true,
    },
    {
      id: 'ts3',
      academicYear: '2026/2027',
      semester: '1',
      rombel: '1A',
      subjectId: 'ipa',
      teacherUid: 'uid-budi',
      teacherName: 'Pak Budi',
      dayOfWeek: 3,
      startTime: '09:15',
      endTime: '10:45',
      isActive: false,
    },
  ];
  const created = buildJadwalFromTeachingSchedules({
    teachingSchedules,
    subjects,
    rombel: state.rombel,
    school,
    existing: state.jadwal,
  });
  assert.equal(created.length, 1);
  assert.equal(created[0].hari, 'Selasa');
  assert.equal(created[0].mapel, 'IPAS');
  assert.equal(created[0].ruang, 'Ruang Kelas 1A');
});

test('syncGraduatedStudentsToPdKeluar adds only Lulus students once', () => {
  const students = makeStudents();
  const res = syncGraduatedStudentsToPdKeluar({
    items: [
      { studentId: 's1', nis: '1001', name: 'Andi', fromRombel: '1A', toRombel: '2A', action: 'Naik Kelas', note: '' },
      { studentId: 's3', nis: '2001', name: 'Citra', fromRombel: '6A', toRombel: '6A', action: 'Lulus', note: 'Tamat SD' },
    ],
    students,
    pdExtended: { s3: { studentId: 's3', nisn: '0033333333', tempat_lahir: 'Bandung', tgl_lahir: '2014-01-01', agama: 'Islam', alamat: '-', nama_ayah: '-', status_hidup_ayah: 'Masih Hidup', nama_ibu: '-', status_hidup_ibu: 'Masih Hidup' } },
    existingPdKeluar: [],
    todayIso: '2026-06-20',
  });
  assert.equal(res.length, 1);
  assert.equal(res[0].studentId, 's3');
  assert.equal(res[0].alasan_keluar, 'Lulus');
  assert.equal(res[0].nisn, '0033333333');

  const resAgain = syncGraduatedStudentsToPdKeluar({
    items: [{ studentId: 's3', nis: '2001', name: 'Citra', fromRombel: '6A', toRombel: '6A', action: 'Lulus', note: 'Tamat SD' }],
    students,
    pdExtended: {},
    existingPdKeluar: res,
    todayIso: '2026-06-20',
  });
  assert.equal(resAgain.length, 1);
});

test('mergeStudentChanges and buildImportedStudents handle bulk updates and duplicate NIS', () => {
  const students = makeStudents();
  const merged = mergeStudentChanges(
    students,
    new Map([
      ['s1', { rombel: '2A' }],
      ['s2', { rombel: '2A' }],
    ]),
  );
  assert.equal(merged[0].rombel, '2A');
  assert.equal(merged[1].rombel, '2A');
  assert.equal(merged[2].rombel, '6A');

  const imported = buildImportedStudents({
    validRows: [
      { nis: '1001', nama: 'Duplikat', jk: 'L', rombel: '1A' },
      { nis: '3001', nama: 'Dina', jk: 'p', rombel: '3a', nik: '3273 0101 0101 0099', nisn: '0099887766' },
    ],
    existingStudents: students,
  });
  assert.equal(imported.newStudents.length, 1);
  assert.equal(imported.newStudents[0].nis, '3001');
  assert.equal(imported.newStudents[0].gender, 'P');
  assert.equal(imported.newStudents[0].rombel, '3A');
  assert.equal(imported.newStudents[0].nik, '3273010101010099');
  assert.equal(imported.pdExtendedDrafts[imported.newStudents[0].id]?.nisn, '0099887766');
});

test('getAllSchoolRombelIds and computeUnifiedRegulerRombels include empty classProfiles with live metadata', () => {
  const school = makeSchool({
    homeroomTeachers: {
      '1A': 'Bu Sari',
      '2A': 'Pak Budi',
    },
    classProfiles: {
      '1A': { rombel: '1A', homeroomTeacher: 'Bu Sari', room: 'Ruang 1A Baru', capacity: 32 },
      '3B': { rombel: '3B', homeroomTeacher: 'Bu Dewi', room: 'Ruang 3B', capacity: 26 },
    },
  });
  const students = makeStudents();
  const state = makeState();

  const ids = getAllSchoolRombelIds(students, school);
  assert.deepEqual(ids, ['1A', '2A', '3B', '6A']);

  const unified = computeUnifiedRegulerRombels({
    rombel: state.rombel,
    students,
    school,
    kurikulum: 'Kurikulum Merdeka',
  });
  const r1A = unified.find((r) => r.id === 'rmb1');
  const r3B = unified.find((r) => r.nama === '3B');
  const r2A = unified.find((r) => r.nama === '2A');
  assert.equal(r1A?.ruang, 'Ruang 1A Baru');
  assert.equal(r1A?.kapasitas, 32);
  assert.equal(r1A?.jumlah_anggota, 2);
  assert.equal(r3B?.id, 'auto-erapor-3B');
  assert.equal(r3B?.jumlah_anggota, 0);
  assert.equal(r3B?.wali_kelas, 'Bu Dewi');
  assert.equal(r3B?.ruang, 'Ruang 3B');
  assert.equal(r3B?.kapasitas, 26);
  assert.equal(r2A?.id, 'auto-erapor-2A');
  assert.equal(r2A?.jumlah_anggota, 0);
});

test('computeUnifiedEkskulRombels merges manual ekskul rombels and auto-adds missing ekskulMaster items', () => {
  const school = makeSchool();
  const students = makeStudents();
  const state = makeState();
  state.rombel.push({
    id: 'rmb-eks-1',
    nama: 'Robotik',
    jenis: 'Ekskul',
    tingkat: 'Semua',
    kurikulum: 'Kurikulum Merdeka',
    tahun_ajaran: '2026/2027',
    semester: '1',
    wali_kelas: 'Pembina Lama',
    ruang: 'Ruang Lama',
    jumlah_anggota: 99,
    kapasitas: 40,
    status_rombel: 'Aktif',
  });
  state.ekskulMaster.push({
    id: 'eks2',
    nama: 'Pramuka',
    kategori: 'Wajib',
    pembina_ptk_id: 'ptk2',
    pembina_nama: 'Pak Budi',
    jadwal: 'Jumat',
    ruang: 'Lapangan',
    anggota_ids: ['s1', 's2'],
    prestasi: [],
    status: 'Aktif',
  });

  const unified = computeUnifiedEkskulRombels({
    rombel: state.rombel,
    ekskulMaster: state.ekskulMaster,
    students,
    school,
    kurikulum: 'Kurikulum Merdeka',
  });
  const robotik = unified.find((r) => r.nama === 'Robotik');
  const pramuka = unified.find((r) => r.nama === 'Pramuka');
  assert.equal(robotik?.id, 'rmb-eks-1');
  assert.equal(robotik?.jumlah_anggota, 1);
  assert.equal(robotik?.wali_kelas, 'Nama Lama Budi');
  assert.equal(robotik?.ruang, 'Ruang Kelas 1A');
  assert.equal(pramuka?.id, 'auto-ekskul-eks2');
  assert.equal(pramuka?.jumlah_anggota, 2);
});

test('computeRombelSchoolSyncPatch preserves extra classProfile fields and handles rename', () => {
  const school = makeSchool({
    classProfiles: {
      '1A': {
        rombel: '1A',
        homeroomTeacher: 'Bu Sari',
        homeroomTeacherUid: 'uid-sari',
        assistantTeacher: 'Pak Eko',
        room: 'Ruang 1A',
        capacity: 28,
        notes: 'Catatan khusus',
      },
    },
  });

  const unchanged = computeRombelSchoolSyncPatch({
    school,
    rombel: {
      nama: '1A',
      jenis: 'Reguler',
      wali_kelas: 'Bu Sari',
      ruang: 'Ruang 1A',
      kapasitas: 28,
      status_rombel: 'Aktif',
    },
  });
  assert.equal(unchanged, null);

  const renamed = computeRombelSchoolSyncPatch({
    school,
    previousName: '1A',
    rombel: {
      nama: '1B',
      jenis: 'Reguler',
      wali_kelas: 'Bu Sari Baru',
      ruang: 'Ruang 1B',
      kapasitas: 30,
      status_rombel: 'Aktif',
    },
  });
  assert.ok(renamed !== null);
  assert.equal(renamed.homeroomTeachers?.['1A'], undefined);
  assert.equal(renamed.homeroomTeachers?.['1B'], 'Bu Sari Baru');
  assert.equal(renamed.classProfiles?.['1A'], undefined);
  assert.equal(renamed.classProfiles?.['1B']?.homeroomTeacherUid, 'uid-sari');
  assert.equal(renamed.classProfiles?.['1B']?.assistantTeacher, 'Pak Eko');
  assert.equal(renamed.classProfiles?.['1B']?.notes, 'Catatan khusus');
  assert.equal(renamed.classProfiles?.['1B']?.room, 'Ruang 1B');
  assert.equal(renamed.classProfiles?.['1B']?.capacity, 30);
});

test('cascadeRenameRombel propagates changes to pembelajaran, jadwal, and nilai', () => {
  const state = makeState();
  state.nilai = [
    {
      id: 'n1',
      jenis: 'US/USBN',
      nisn: '0012345678',
      nama: 'Andi',
      rombel: '1A',
      mapel: 'Matematika',
      pengetahuan: 88,
      keterampilan: 90,
      predikat: 'A',
    },
  ];
  const renamed = cascadeRenameRombel(state, '1A', '1B');
  assert.equal(renamed.pembelajaran[0].rombel, '1B');
  assert.equal(renamed.jadwal[0].rombel, '1B');
  assert.equal(renamed.nilai[0].rombel, '1B');
});

test('buildContinueSemesterRombels advances semester, archives previous active, and skips duplicates', () => {
  const schoolSem1 = makeSchool({ academicYear: '2026/2027', semester: '1' });
  const state = makeState();

  const res1 = buildContinueSemesterRombels({
    rombel: state.rombel,
    jenis: 'Reguler',
    school: schoolSem1,
  });
  assert.equal(res1.addedCount, 1);
  assert.equal(res1.targetTa, '2026/2027');
  assert.equal(res1.targetSemester, '2');
  const cloned1 = res1.nextRombel.find((r) => r.tahun_ajaran === '2026/2027' && r.semester === '2');
  const archived1 = res1.nextRombel.find((r) => r.id === 'rmb1');
  assert.equal(cloned1?.status_rombel, 'Aktif');
  assert.equal(archived1?.status_rombel, 'Arsip');

  // Re-running on updated list avoids duplicates
  const dup = buildContinueSemesterRombels({
    rombel: res1.nextRombel,
    jenis: 'Reguler',
    school: schoolSem1,
  });
  assert.equal(dup.addedCount, 0);

  // Semester 2 rolls over to Semester 1 of next academic year
  const schoolSem2 = makeSchool({ academicYear: '2026/2027', semester: '2' });
  const res2 = buildContinueSemesterRombels({
    rombel: [
      {
        ...state.rombel[0],
        tahun_ajaran: '2026/2027',
        semester: '2',
        status_rombel: 'Aktif',
      },
    ],
    jenis: 'Reguler',
    school: schoolSem2,
  });
  assert.equal(res2.addedCount, 1);
  assert.equal(res2.targetTa, '2027/2028');
  assert.equal(res2.targetSemester, '1');
});

