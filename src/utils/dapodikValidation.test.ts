import assert from 'node:assert/strict';
import test from 'node:test';
import type { Student } from '../types/rapor';
import type {
  DapodikBangunanItem,
  DapodikJadwalItem,
  DapodikPdExtended,
  DapodikReferensiItem,
  DapodikRuangItem,
  DapodikSaranaItem,
  DapodikTanahItem,
} from '../types/dapodik';
import {
  applyPeriodicRecord,
  buildPromotionPreview,
  computeStudentCompleteness,
  detectDuplicateField,
  detectSarprasOrphans,
  detectScheduleConflicts,
  maskNik,
  maskNoKk,
  maskPhone,
  parseImportRowsPreview,
  resolveReferenceLabel,
} from './dapodikValidation';

test('maskNik, maskNoKk, and maskPhone redact middle digits safely', () => {
  assert.equal(maskNik('3273011205140001'), '3273••••••••0001');
  assert.equal(maskNoKk('3273010101010002'), '3273••••••••0002');
  assert.equal(maskPhone('081234567890'), '0812••••90');
  assert.equal(maskNik(''), '-');
  assert.equal(maskNik('1234'), '••••');
});

test('detectDuplicateField flags non-empty duplicate identifiers only', () => {
  const rows = [
    { id: '1', nik: '3273010101010001' },
    { id: '2', nik: '3273010101010001' },
    { id: '3', nik: '' },
    { id: '4', nik: '' },
    { id: '5', nik: '3273010101010002' },
  ];
  const dups = detectDuplicateField(rows, (r) => r.nik);
  assert.equal(dups.length, 1);
  assert.equal(dups[0].value, '3273010101010001');
  assert.equal(dups[0].items.length, 2);
});

test('detectSarprasOrphans enforces Tanah -> Bangunan -> Ruangan -> Sarana links', () => {
  const tanah: DapodikTanahItem[] = [
    { id: 't1', nama: 'Tanah Utama', no_sertifikat: 'S-1', luas: 1000, luas_tersedia: 500, kepemilikan: 'Pemda', ket_tanah: 'SHM' },
  ];
  const bangunan: DapodikBangunanItem[] = [
    { id: 'b1', nama: 'Gedung A', kode: 'A', lantai: 1, luas: 200, tahun: 2020, kondisi: 'Baik', kerusakan: 0, tanah_id: 't1' },
    { id: 'b2', nama: 'Gedung Orphan', kode: 'B', lantai: 1, luas: 100, tahun: 2010, kondisi: 'Baik', kerusakan: 0, tanah_id: 'missing' },
  ];
  const ruang: DapodikRuangItem[] = [
    { id: 'r1', nama: 'Kelas 1A', jenis: 'Ruang Teori/Kelas', bangunan: 'Gedung A', bangunan_id: 'b1', lantai: 1, luas: 56, kapasitas: 28, kondisi: 'Baik' },
    { id: 'r2', nama: 'Gudang Lama', jenis: 'Gudang', bangunan: 'Tidak Ada', lantai: 1, luas: 20, kapasitas: 5, kondisi: 'Baik' },
  ];
  const sarana: DapodikSaranaItem[] = [
    { id: 's1', kategori: 'Alat', nama: 'Proyektor', jenis: 'Elektronik', ruang: 'Kelas 1A', ruang_id: 'r1', jumlah: 1, layak: 1, sumber: 'BOS' },
    { id: 's2', kategori: 'Buku', nama: 'Buku IPAS', jenis: 'Buku Teks', ruang: 'Ruang Hantu', jumlah: 20, layak: 20, sumber: 'BOS' },
  ];
  const report = detectSarprasOrphans(tanah, bangunan, ruang, sarana);
  assert.equal(report.bangunanWithoutTanah.map((b) => b.id).join(','), 'b2');
  assert.equal(report.ruangWithoutBangunan.map((r) => r.id).join(','), 'r2');
  assert.equal(report.saranaWithoutRuang.map((s) => s.id).join(','), 's2');
});

test('detectScheduleConflicts catches overlapping guru, rombel, and ruang slots', () => {
  const jadwal: DapodikJadwalItem[] = [
    { id: 'j1', hari: 'Senin', jam: '07:30 - 09:00', rombel: '1A', mapel: 'Matematika', guru: 'Bu Sari', ruang: 'R-1A' },
    { id: 'j2', hari: 'Senin', jam: '08:30 - 10:00', rombel: '2A', mapel: 'Bahasa', guru: 'Bu Sari', ruang: 'R-2A' },
    { id: 'j3', hari: 'Senin', jam: '07:30 - 08:30', rombel: '1A', mapel: 'IPAS', guru: 'Pak Budi', ruang: 'R-1A' },
    { id: 'j4', hari: 'Selasa', jam: '07:30 - 09:00', rombel: '1A', mapel: 'PJOK', guru: 'Bu Sari', ruang: 'R-1A' },
  ];
  const conflicts = detectScheduleConflicts(jadwal);
  assert.ok(conflicts.some((c) => c.type === 'guru'));
  assert.ok(conflicts.some((c) => c.type === 'rombel'));
  assert.ok(conflicts.some((c) => c.type === 'ruang'));
});

test('applyPeriodicRecord preserves previous semester history instead of overwriting', () => {
  const sem1 = {
    id: 'p-1',
    tahun_ajaran: '2025/2026',
    semester: '1' as const,
    tinggi_cm: 120,
    berat_kg: 24,
    jarak_rumah_km: 1,
    waktu_tempuh_menit: 10,
    jumlah_saudara: 1,
    updated_at: '2025-08-01',
  };
  const sem2 = { ...sem1, id: 'p-2', semester: '2' as const, tinggi_cm: 123, berat_kg: 25 };
  const updatedSem2 = { ...sem2, tinggi_cm: 124 };

  const afterAdd = applyPeriodicRecord([sem1], sem2);
  assert.equal(afterAdd.length, 2);
  assert.equal(afterAdd[0].semester, '2');
  assert.equal(afterAdd[1].semester, '1');

  const afterUpdate = applyPeriodicRecord(afterAdd, updatedSem2);
  assert.equal(afterUpdate.length, 2);
  assert.equal(afterUpdate[0].tinggi_cm, 124);
  assert.equal(afterUpdate[1].tinggi_cm, 120);
});

test('computeStudentCompleteness and buildPromotionPreview return accurate results', () => {
  const student: Student = {
    id: 'st-1',
    nis: '101',
    nik: '3273011205140001',
    name: 'Rani',
    gender: 'P',
    rombel: '1A',
  };
  const ext: DapodikPdExtended = {
    studentId: 'st-1',
    nisn: '0141234567',
    tempat_lahir: 'Bandung',
    tgl_lahir: '2014-05-12',
    agama: 'Islam',
    alamat: 'Jl. Mawar',
    nama_ayah: 'Ayah Rani',
    status_hidup_ayah: 'Masih Hidup',
    nama_ibu: 'Ibu Rani',
    status_hidup_ibu: 'Masih Hidup',
    periodikHistory: [
      { id: 'p1', tahun_ajaran: '2026/2027', semester: '1', tinggi_cm: 118, berat_kg: 22, jarak_rumah_km: 1, waktu_tempuh_menit: 10, jumlah_saudara: 1, updated_at: '2026-07-15' },
    ],
    registrasi: {
      tgl_masuk: '2026-07-14',
      jenis_pendaftaran: 'Siswa Baru',
      status_pendaftaran: 'Diterima',
      sekolah_asal: 'TK Harapan',
      npsn_sekolah_asal: '20100001',
    },
  };
  assert.equal(computeStudentCompleteness(student, ext).percent, 100);

  const promoteOk = buildPromotionPreview([student], '1A', '2A', false);
  assert.equal(promoteOk[0].action, 'Naik Kelas');
  const promoteBad = buildPromotionPreview([student], '1A', 'INVALID!!', false);
  assert.equal(promoteBad[0].action, 'Tidak Valid');
  const graduate = buildPromotionPreview([student], '1A', '', true);
  assert.equal(graduate[0].action, 'Lulus');
});

test('resolveReferenceLabel marks Legacy codes and parseImportRowsPreview catches duplicates & missing fields', () => {
  const refs: DapodikReferensiItem[] = [
    { id: 'r1', group: 'Agama', kode: '01', label: 'Islam', sumber: 'Pusat', versi: 'v2027.b', berlaku_mulai: '2026-07-01', status: 'Aktif', is_pusat: true },
    { id: 'r2', group: 'Pekerjaan', kode: '98', label: 'Pekerjaan Lama', sumber: 'Lokal', versi: 'v2025', berlaku_mulai: '2025-01-01', status: 'Legacy', is_pusat: false },
  ];
  assert.equal(resolveReferenceLabel(refs, 'Agama', '01'), 'Islam');
  assert.equal(resolveReferenceLabel(refs, 'Pekerjaan', '98'), 'Pekerjaan Lama (Legacy)');

  const preview = parseImportRowsPreview(
    [
      { Nama: 'Guru A', NIK: '3273010101010001' },
      { Nama: 'Guru Dup File', NIK: '3273010101010001' },
      { Nama: '', NIK: '3273010101010009' },
      { Nama: 'Guru Existing', NIK: '3273010101019999' },
    ],
    { nama: 'Nama', nik: 'NIK' },
    ['nama', 'nik'],
    'nik',
    new Set(['3273010101019999']),
  );
  assert.equal(preview[0].errors.length, 0);
  assert.equal(preview[1].isDuplicate, true);
  assert.ok(preview[2].errors.length > 0);
  assert.equal(preview[3].isDuplicate, true);
});
