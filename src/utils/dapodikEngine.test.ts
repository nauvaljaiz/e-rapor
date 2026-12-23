import assert from 'node:assert/strict';
import test from 'node:test';
import { createDefaultDapodikState, createSampleDapodikData } from '../data/dapodikSeed';
import {
  DAPODIK_NAVIGATION_TREE,
  DAPODIK_NILAI_ROUTE_MAP,
  DAPODIK_ROMBEL_ROUTE_MAP,
} from '../data/dapodikNavigation';
import {
  calculateDapodikPredikat,
  computeDapodikValidation,
  formatDapodikTimestamp,
  getDapodikStorageKey,
  parseDapodikBackupJson,
} from './dapodikEngine';
import type { SchoolProfile, Student } from '../types/rapor';

const BASE_SCHOOL: SchoolProfile = {
  schoolName: 'SDN 1 Nusantara',
  npsn: '20109901',
  address: 'Jl. Pendidikan No. 1',
  academicYear: '2026/2027',
  semester: '1',
  headmasterName: 'Kepala Sekolah',
  headmasterNip: '197001011995011001',
  reportDate: '2026-12-20',
  homeroomTeachers: {},
};

const VALID_STUDENT: Student = {
  id: '6A_001',
  nis: '001',
  nik: '3273011205140001',
  name: 'Ahmad Fauzi',
  gender: 'L',
  rombel: '6A',
};

test('DAPODIK navigation covers all 13 rombel types and 4 nilai types', () => {
  assert.equal(Object.keys(DAPODIK_ROMBEL_ROUTE_MAP).length, 13);
  assert.equal(Object.keys(DAPODIK_NILAI_ROUTE_MAP).length, 4);
  const rombelGroup = DAPODIK_NAVIGATION_TREE.find((item) => item.id === 'rombel-group');
  assert.equal(rombelGroup?.children?.length, 13);
  const nilaiGroup = DAPODIK_NAVIGATION_TREE.find((item) => item.id === 'nilai-group');
  assert.equal(nilaiGroup?.children?.length, 4);
});

test('calculateDapodikPredikat matches Dapodik thresholds', () => {
  assert.equal(calculateDapodikPredikat(92, 90), 'A');
  assert.equal(calculateDapodikPredikat(86, 88), 'A-');
  assert.equal(calculateDapodikPredikat(82, 84), 'B+');
  assert.equal(calculateDapodikPredikat(78, 80), 'B');
  assert.equal(calculateDapodikPredikat(70, 75), 'C');
  assert.equal(calculateDapodikPredikat(60, 65), 'D');
});

test('computeDapodikValidation flags invalid NPSN, invalid NIK, and Rusak Berat bangunan', () => {
  const state = createDefaultDapodikState();
  state.bangunan.push({
    id: 'bgn-bad',
    nama: 'Gedung Lama',
    kode: 'BG-99',
    lantai: 1,
    luas: 120,
    tahun: 1980,
    kondisi: 'Rusak Berat',
    kerusakan: 75,
    tanah_id: '',
  });
  state.ptk.push({
    id: 'ptk-bad',
    nama: 'Guru Tanpa NIK',
    nik: '1234',
    nuptk: '',
    nip: '',
    jk: 'L',
    kategori: 'Guru',
    status_kepegawaian: 'PNS',
    jenis_ptk: 'Guru Kelas',
    mapel: 'MTK',
    tmt_pns: '',
    sertifikasi: 'Belum',
    email: 'g@sekolah.sch.id',
    aktif: true,
  });

  const invalidResult = computeDapodikValidation({
    state,
    school: { ...BASE_SCHOOL, npsn: '123' },
    students: [{ ...VALID_STUDENT, nik: '' }],
    isCloudConnected: true,
  });

  assert.equal(invalidResult.invalidCount, 4); // NPSN, Bangunan Rusak Berat, GTK NIK, PD NIK
  assert.ok(invalidResult.byCategory.Sekolah.invalid === 1);
  assert.ok(invalidResult.byCategory.Sarpras.invalid === 1);
  assert.ok(invalidResult.byCategory.GTK.invalid === 1);
  assert.ok(invalidResult.byCategory['Peserta Didik'].invalid === 1);
  assert.ok(invalidResult.byCategory['Pengecekan sistem'].valid >= 2);
});

test('computeDapodikValidation passes with zero invalid on complete valid data', () => {
  const state = createDefaultDapodikState();
  const sample = createSampleDapodikData();
  state.sekolah = sample.sekolah;
  state.tanah = sample.tanah;
  state.bangunan = sample.bangunan;
  state.ruang = sample.ruang;
  state.ptk = sample.ptk;
  state.pdExtended[VALID_STUDENT.id] = {
    studentId: VALID_STUDENT.id,
    nisn: '0141234501',
    tempat_lahir: 'Bandung',
    tgl_lahir: '2014-05-12',
    agama: 'Islam',
    nama_ayah: 'Ayah',
    status_hidup_ayah: 'Masih Hidup',
    nama_ibu: 'Ibu',
    status_hidup_ibu: 'Masih Hidup',
    alamat: 'Jl. Merdeka',
  };

  const validResult = computeDapodikValidation({
    state,
    school: BASE_SCHOOL,
    students: [VALID_STUDENT],
    isCloudConnected: true,
  });

  assert.equal(validResult.invalidCount, 0);
  assert.ok(validResult.byCategory.Sekolah.valid >= 1);
  assert.ok(validResult.byCategory['Peserta Didik'].valid >= 1);
  assert.ok(validResult.byCategory.GTK.valid >= 1);
});

test('parseDapodikBackupJson validates and restores backup payloads', () => {
  const state = createDefaultDapodikState();
  const sample = createSampleDapodikData();
  state.ptk = sample.ptk;
  const restored = parseDapodikBackupJson(JSON.stringify(state));
  assert.ok(restored !== null);
  assert.equal(restored.ptk.length, sample.ptk.length);
  assert.equal(parseDapodikBackupJson('{"bad":true}'), null);
  assert.equal(parseDapodikBackupJson('not json'), null);
});

test('storage key and timestamp helpers produce safe outputs', () => {
  assert.equal(getDapodikStorageKey('main/school!'), 'erapor_dapodik_state_v2027_main_school_');
  const ts = formatDapodikTimestamp(new Date(2026, 11, 23, 8, 5, 9));
  assert.equal(ts, '2026-12-23 08:05:09');
});

test('dapodik cloud section diffing, undefined stripping, and merge preserve integrity', async () => {
  const {
    DAPODIK_SECTIONS,
    diffChangedDapodikSections,
    extractDapodikSectionPayload,
    mergeDapodikCloudDocsIntoState,
    stripUndefinedForFirestore,
  } = await import('./dapodikEngine');

  assert.equal(DAPODIK_SECTIONS.length, 12);

  const cleaned = stripUndefinedForFirestore({ a: 1, b: undefined, nested: { c: 'ok', d: undefined } });
  assert.deepEqual(cleaned, { a: 1, nested: { c: 'ok' } });

  const base = createDefaultDapodikState();
  const modified = createDefaultDapodikState();
  modified.ruang = [
    {
      id: 'rng-1',
      nama: 'Kelas 1A',
      jenis: 'Ruang Teori/Kelas',
      bangunan: 'Gedung A',
      lantai: 1,
      luas: 56,
      kapasitas: 28,
      kondisi: 'Baik',
    },
  ];
  assert.deepEqual(diffChangedDapodikSections(base, modified), ['sarpras']);

  // Oversized base64 customKopDataUrl is omitted from cloud payload
  modified.settings.customKopDataUrl = `data:image/png;base64,${'A'.repeat(750_000)}`;
  const settingsPayload = extractDapodikSectionPayload(modified, 'settings');
  assert.equal(
    'customKopDataUrl' in (settingsPayload.settings as Record<string, unknown>),
    false,
  );

  // Merge restores cloud section without wiping unrelated local sections
  const merged = mergeDapodikCloudDocsIntoState(base, {
    sarpras: extractDapodikSectionPayload(modified, 'sarpras'),
  });
  assert.equal(merged.ruang.length, 1);
  assert.equal(merged.ruang[0].nama, 'Kelas 1A');
  assert.equal(merged.pesan.length, base.pesan.length);

  // Akademik & audit sections diff and merge accurately
  const withAkademik = createDefaultDapodikState();
  withAkademik.auditLogs = [
    {
      id: 'aud-1',
      waktu: '2026-12-23 09:00:00',
      modul: 'Sekolah',
      aksi: 'Ubah',
      entitas: 'Profil',
      ringkasan: 'Perbarui alamat',
      aktor: 'Admin',
    },
  ];
  assert.deepEqual(diffChangedDapodikSections(base, withAkademik), ['audit']);
  const mergedAudit = mergeDapodikCloudDocsIntoState(base, {
    audit: extractDapodikSectionPayload(withAkademik, 'audit'),
  });
  assert.equal(mergedAudit.auditLogs.length, 1);
  assert.equal(mergedAudit.auditLogs[0].aktor, 'Admin');
});
