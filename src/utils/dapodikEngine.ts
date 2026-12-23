import type { SchoolProfile, Student } from '../types/rapor';
import type {
  DapodikState,
  DapodikValidationCategory,
  DapodikValidationItem,
  DapodikValidationResult,
} from '../types/dapodik';
import { createDefaultDapodikState } from '../data/dapodikSeed';
import { DAPODIK_REFERENCE_META, createDefaultKurikulum, createDefaultReferences } from '../data/dapodikReferences';
import {
  detectDuplicateField,
  detectSarprasOrphans,
  detectScheduleConflicts,
} from './dapodikValidation';
import {
  computeEffectiveRombelMemberCount,
  computeUnifiedEkskulRombels,
  computeUnifiedRegulerRombels,
  getLiveRombelStudentCountMap,
} from './dapodikSync';

const DAPODIK_STORAGE_PREFIX = 'erapor_dapodik_state_v2027_';

export function getDapodikStorageKey(schoolId?: string): string {
  const safeId = (schoolId || 'main_school').replace(/[^a-zA-Z0-9_\-]/g, '_');
  return `${DAPODIK_STORAGE_PREFIX}${safeId}`;
}

export function loadDapodikState(schoolId?: string): DapodikState {
  const defaults = createDefaultDapodikState();
  try {
    const raw = localStorage.getItem(getDapodikStorageKey(schoolId));
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<DapodikState>;
    return {
      ...defaults,
      ...parsed,
      sekolah: {
        ...defaults.sekolah,
        ...(parsed.sekolah || {}),
        periodik: {
          ...defaults.sekolah.periodik,
          ...(parsed.sekolah?.periodik || {}),
        },
        sanitasi: {
          ...defaults.sekolah.sanitasi,
          ...(parsed.sekolah?.sanitasi || {}),
        },
        kepanitiaan: Array.isArray(parsed.sekolah?.kepanitiaan) ? parsed.sekolah.kepanitiaan : [],
        ekskul: Array.isArray(parsed.sekolah?.ekskul) ? parsed.sekolah.ekskul : [],
        blockgrant: Array.isArray(parsed.sekolah?.blockgrant) ? parsed.sekolah.blockgrant : [],
        layananKhusus: Array.isArray(parsed.sekolah?.layananKhusus) ? parsed.sekolah.layananKhusus : [],
        inklusi: Array.isArray(parsed.sekolah?.inklusi) ? parsed.sekolah.inklusi : [],
        unitUsaha: Array.isArray(parsed.sekolah?.unitUsaha) ? parsed.sekolah.unitUsaha : [],
      },
      roles: Array.isArray(parsed.roles) && parsed.roles.length > 0 ? parsed.roles : defaults.roles,
      tanah: Array.isArray(parsed.tanah) ? parsed.tanah : [],
      bangunan: Array.isArray(parsed.bangunan) ? parsed.bangunan : [],
      ruang: Array.isArray(parsed.ruang) ? parsed.ruang : [],
      sarana: Array.isArray(parsed.sarana) ? parsed.sarana : [],
      ptk: Array.isArray(parsed.ptk) ? parsed.ptk : [],
      pdExtended: parsed.pdExtended && typeof parsed.pdExtended === 'object' ? parsed.pdExtended : {},
      pdKeluar: Array.isArray(parsed.pdKeluar) ? parsed.pdKeluar : [],
      rombel: Array.isArray(parsed.rombel) ? parsed.rombel : [],
      nilai: Array.isArray(parsed.nilai) ? parsed.nilai : [],
      jadwal: Array.isArray(parsed.jadwal) ? parsed.jadwal : [],
      kurikulum: Array.isArray(parsed.kurikulum) && parsed.kurikulum.length > 0
        ? parsed.kurikulum
        : createDefaultKurikulum(),
      pembelajaran: Array.isArray(parsed.pembelajaran) ? parsed.pembelajaran : [],
      penugasan: Array.isArray(parsed.penugasan) ? parsed.penugasan : [],
      ekskulMaster: Array.isArray(parsed.ekskulMaster) ? parsed.ekskulMaster : [],
      referensi: Array.isArray(parsed.referensi) && parsed.referensi.length > 0
        ? parsed.referensi
        : createDefaultReferences(),
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
      importExportJobs: Array.isArray(parsed.importExportJobs) ? parsed.importExportJobs : [],
      pesan: Array.isArray(parsed.pesan) ? parsed.pesan : defaults.pesan,
      syncLogs: Array.isArray(parsed.syncLogs) ? parsed.syncLogs : [],
      settings: {
        ...defaults.settings,
        ...(parsed.settings || {}),
      },
    };
  } catch {
    return defaults;
  }
}

export function saveDapodikState(state: DapodikState, schoolId?: string): void {
  try {
    localStorage.setItem(getDapodikStorageKey(schoolId), JSON.stringify(state));
  } catch (err) {
    console.warn('Gagal menyimpan data Dapodik ke localStorage:', err);
  }
}

export function calculateDapodikPredikat(pengetahuan: number, keterampilan: number): string {
  const avg = (Number(pengetahuan) + Number(keterampilan)) / 2;
  if (avg >= 90) return 'A';
  if (avg >= 86) return 'A-';
  if (avg >= 82) return 'B+';
  if (avg >= 78) return 'B';
  if (avg >= 70) return 'C';
  return 'D';
}

export function formatDapodikTimestamp(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export function computeDapodikValidation(params: {
  state: DapodikState;
  school: SchoolProfile;
  students: Student[];
  isCloudConnected?: boolean;
}): DapodikValidationResult {
  const { state, school, students, isCloudConnected = false } = params;
  const checkedAt = formatDapodikTimestamp();
  const rulesVersion = DAPODIK_REFERENCE_META.version;
  const items: DapodikValidationItem[] = [];

  const push = (item: DapodikValidationItem) => {
    items.push({
      waktuPemeriksaan: checkedAt,
      versiAturan: rulesVersion,
      statusPenyelesaian:
        item.level === 'valid' || item.level === 'not_applicable' ? 'Selesai' : 'Terbuka',
      ...item,
    });
  };

  // 1. Sekolah
  const cleanNpsn = (school.npsn || '').trim();
  if (!/^\d{8}$/.test(cleanNpsn)) {
    push({
      id: 'v-sek-1',
      kode: 'SEK-001',
      namaAturan: 'Format NPSN 8 Digit',
      entitas: 'Profil Sekolah',
      kategori: 'Sekolah',
      level: 'invalid',
      judul: 'NPSN tidak valid',
      pesan: 'NPSN sekolah harus terdiri dari tepat 8 digit angka.',
      rekomendasi: 'Perbaiki NPSN pada tab Profil Sekolah → Data Rinci Sekolah.',
      route: 'Sekolah',
    });
  } else {
    push({
      id: 'v-sek-ok',
      kode: 'SEK-001',
      namaAturan: 'Format NPSN 8 Digit',
      entitas: 'Profil Sekolah',
      kategori: 'Sekolah',
      level: 'valid',
      judul: 'Data rinci & periodik sekolah',
      pesan: `NPSN ${cleanNpsn} (${state.sekolah.kurikulum}) sudah tervalidasi secara format.`,
      rekomendasi: 'Pertahankan kesesuaian dengan SK pendirian dan VervalSP.',
      route: 'Sekolah',
    });
  }

  if (!state.sekolah.email.trim()) {
    push({
      id: 'v-sek-2',
      kode: 'SEK-002',
      namaAturan: 'Kelengkapan Email Sekolah',
      entitas: 'Profil Sekolah',
      kategori: 'Sekolah',
      level: 'incomplete',
      judul: 'Email sekolah kosong',
      pesan: 'Mohon lengkapi alamat email resmi satuan pendidikan.',
      rekomendasi: 'Isi email resmi sekolah pada tab Data Rinci Sekolah.',
      route: 'Sekolah',
    });
  }
  if (!state.sekolah.periodik.akses_internet.trim()) {
    push({
      id: 'v-sek-3',
      kode: 'SEK-003',
      namaAturan: 'Kelengkapan Akses Internet',
      entitas: 'Profil Sekolah',
      kategori: 'Sekolah',
      level: 'incomplete',
      judul: 'Akses internet belum diisi',
      pesan: 'Isian akses internet diperlukan untuk pemetaan TIK.',
      rekomendasi: 'Lengkapi jenis akses, provider, dan bandwidth pada tab Internet.',
      route: 'Sekolah',
    });
  }
  if (!state.sekolah.lintang.trim() || !state.sekolah.bujur.trim()) {
    push({
      id: 'v-sek-4',
      kode: 'SEK-004',
      namaAturan: 'Koordinat Satuan Pendidikan',
      entitas: 'Profil Sekolah',
      kategori: 'Sekolah',
      level: 'pending_verification',
      judul: 'Koordinat lokasi menunggu verifikasi',
      pesan: 'Lintang/bujur belum lengkap atau perlu verifikasi Dinas Pendidikan.',
      rekomendasi: 'Isi koordinat geografis sekolah sesuai titik VervalSP.',
      route: 'Sekolah',
    });
  }

  // 2. Sarpras (incl. strict hierarchy orphan check)
  const rusakBerat = state.bangunan.filter((b) => b.kondisi === 'Rusak Berat');
  const rusakSedang = state.bangunan.filter((b) => b.kondisi === 'Rusak Sedang');
  if (rusakBerat.length > 0) {
    push({
      id: 'v-srp-1',
      kode: 'SRP-001',
      namaAturan: 'Bangunan Rusak Berat',
      entitas: 'Bangunan',
      kategori: 'Sarpras',
      level: 'invalid',
      judul: `${rusakBerat.length} bangunan Rusak Berat`,
      pesan: `${rusakBerat.map((b) => b.nama).join(', ')} perlu verifikasi tingkat kerusakan oleh Dinas Pendidikan.`,
      rekomendasi: 'Perbarui kondisi & siapkan berkas verifikasi kerusakan Dinas.',
      route: 'TanahBangunan',
    });
  }
  if (rusakSedang.length > 0) {
    push({
      id: 'v-srp-2',
      kode: 'SRP-002',
      namaAturan: 'Bangunan Rusak Sedang',
      entitas: 'Bangunan',
      kategori: 'Sarpras',
      level: 'warning',
      judul: `${rusakSedang.length} bangunan Rusak Sedang`,
      pesan: `${rusakSedang.map((b) => b.nama).join(', ')} membutuhkan pemeliharaan.`,
      rekomendasi: 'Jadwalkan rehabilitasi atau pemeliharaan rutin.',
      route: 'TanahBangunan',
    });
  }
  const ruangRusak = state.ruang.filter((r) => r.kondisi !== 'Baik');
  if (ruangRusak.length > 0) {
    push({
      id: 'v-srp-3',
      kode: 'SRP-003',
      namaAturan: 'Kondisi Ruang Belajar',
      entitas: 'Ruang',
      kategori: 'Sarpras',
      level: 'warning',
      judul: `${ruangRusak.length} ruang perlu perbaikan`,
      pesan: `${ruangRusak.map((r) => r.nama).join(', ')}.`,
      rekomendasi: 'Tinjau kondisi ruang di menu Ruang.',
      route: 'Ruang',
    });
  }

  const orphans = detectSarprasOrphans(state.tanah, state.bangunan, state.ruang, state.sarana);
  if (orphans.bangunanWithoutTanah.length > 0) {
    push({
      id: 'v-srp-orp-1',
      kode: 'SRP-010',
      namaAturan: 'Hierarki Bangunan → Tanah',
      entitas: 'Bangunan',
      kategori: 'Sarpras',
      level: 'warning',
      judul: `${orphans.bangunanWithoutTanah.length} bangunan belum tertaut ke Tanah`,
      pesan: `${orphans.bangunanWithoutTanah.map((b) => b.nama).join(', ')} belum memiliki relasi tanah_id yang valid.`,
      rekomendasi: 'Pilih bidang tanah induk pada formulir Bangunan.',
      route: 'TanahBangunan',
    });
  }
  if (orphans.ruangWithoutBangunan.length > 0) {
    push({
      id: 'v-srp-orp-2',
      kode: 'SRP-011',
      namaAturan: 'Hierarki Ruang → Bangunan',
      entitas: 'Ruang',
      kategori: 'Sarpras',
      level: 'warning',
      judul: `${orphans.ruangWithoutBangunan.length} ruang belum tertaut ke Bangunan`,
      pesan: `${orphans.ruangWithoutBangunan.map((r) => r.nama).join(', ')} tidak ditemukan di master Bangunan.`,
      rekomendasi: 'Pilih bangunan induk pada formulir Ruang.',
      route: 'Ruang',
    });
  }
  if (orphans.saranaWithoutRuang.length > 0) {
    push({
      id: 'v-srp-orp-3',
      kode: 'SRP-012',
      namaAturan: 'Hierarki Sarana/Buku → Ruang',
      entitas: 'Alat & Buku',
      kategori: 'Sarpras',
      level: 'warning',
      judul: `${orphans.saranaWithoutRuang.length} sarana belum tertaut ke Ruang`,
      pesan: `${orphans.saranaWithoutRuang.map((s) => s.nama).join(', ')} belum terhubung ke ruang valid.`,
      rekomendasi: 'Pilih ruang penyimpanan pada formulir Alat/Angkutan/Buku.',
      route: 'AlatAngkutanBuku',
    });
  }

  if (state.bangunan.length > 0 && rusakBerat.length === 0) {
    push({
      id: 'v-srp-ok',
      kode: 'SRP-000',
      namaAturan: 'Kelengkapan Aset Sarpras',
      entitas: 'Sarpras',
      kategori: 'Sarpras',
      level: 'valid',
      judul: 'Aset tanah & bangunan tercatat',
      pesan: `${state.tanah.length} bidang tanah, ${state.bangunan.length} bangunan, dan ${state.ruang.length} ruang terdata.`,
      route: 'TanahBangunan',
    });
  } else if (state.bangunan.length === 0 && state.ruang.length === 0) {
    push({
      id: 'v-srp-empty',
      kode: 'SRP-000',
      namaAturan: 'Kelengkapan Aset Sarpras',
      entitas: 'Sarpras',
      kategori: 'Sarpras',
      level: 'incomplete',
      judul: 'Data Sarpras belum diisi',
      pesan: 'Tambahkan data tanah, bangunan, dan ruang kelas untuk melengkapi pemetaan sarpras sekolah.',
      route: 'TanahBangunan',
    });
  }

  // 3. GTK
  const ptkAktif = state.ptk.filter((p) => p.aktif);
  const ptkNoNik = ptkAktif.filter((p) => !/^\d{16}$/.test((p.nik || '').trim()));
  const ptkDupNik = detectDuplicateField(ptkAktif, (p) => p.nik);
  const ptkDupNuptk = detectDuplicateField(ptkAktif, (p) => p.nuptk);
  const ptkNoNuptk = ptkAktif.filter((p) => !p.nuptk.trim());
  const ptkAsnNoNip = ptkAktif.filter(
    (p) => p.status_kepegawaian === 'PNS' && (!p.nip.trim() || !p.tmt_pns.trim()),
  );

  if (ptkNoNik.length > 0) {
    push({
      id: 'v-gtk-3',
      kode: 'GTK-001',
      namaAturan: 'Format NIK GTK 16 Digit',
      entitas: 'GTK',
      kategori: 'GTK',
      level: 'invalid',
      judul: `${ptkNoNik.length} GTK NIK tidak valid`,
      pesan: `${ptkNoNik.slice(0, 5).map((p) => p.nama).join(', ')} — NIK wajib 16 digit sesuai KTP.`,
      rekomendasi: 'Perbaiki NIK 16 digit pada menu Guru / Tendik.',
      route: 'Guru',
    });
  }
  if (ptkDupNik.length > 0) {
    push({
      id: 'v-gtk-dup-nik',
      kode: 'GTK-002',
      namaAturan: 'Duplikasi NIK GTK',
      entitas: 'GTK',
      kategori: 'GTK',
      level: 'invalid',
      judul: `${ptkDupNik.length} duplikasi NIK pada GTK`,
      pesan: `Terdapat GTK aktif dengan NIK kembar (${ptkDupNik.map((d) => d.items.map((x) => x.nama).join(' & ')).join('; ')}).`,
      rekomendasi: 'Hapus profil ganda dan gunakan Riwayat Penugasan pada satu profil GTK.',
      route: 'Guru',
    });
  }
  if (ptkDupNuptk.length > 0) {
    push({
      id: 'v-gtk-dup-nuptk',
      kode: 'GTK-003',
      namaAturan: 'Duplikasi NUPTK GTK',
      entitas: 'GTK',
      kategori: 'GTK',
      level: 'invalid',
      judul: `${ptkDupNuptk.length} duplikasi NUPTK pada GTK`,
      pesan: `NUPTK yang sama ditemukan pada lebih dari satu profil GTK aktif.`,
      rekomendasi: 'Periksa kembali NUPTK di PTK Datadik.',
      route: 'Guru',
    });
  }
  if (ptkNoNuptk.length > 0) {
    push({
      id: 'v-gtk-1',
      kode: 'GTK-004',
      namaAturan: 'Kelengkapan NUPTK',
      entitas: 'GTK',
      kategori: 'GTK',
      level: 'pending_verification',
      judul: `${ptkNoNuptk.length} GTK belum memiliki NUPTK`,
      pesan: `${ptkNoNuptk.slice(0, 5).map((p) => p.nama).join(', ')}.`,
      rekomendasi: 'Penerbitan NUPTK dikelola melalui verifikasi pusat (VervalPTK).',
      route: 'Guru',
    });
  }
  if (ptkAsnNoNip.length > 0) {
    push({
      id: 'v-gtk-2',
      kode: 'GTK-005',
      namaAturan: 'Kelengkapan NIP & TMT ASN',
      entitas: 'GTK',
      kategori: 'GTK',
      level: 'warning',
      judul: `${ptkAsnNoNip.length} ASN belum melengkapi NIP / TMT PNS`,
      pesan: 'Sesuai pembaruan v2026.c, validasi NIP & TMT PNS/CPNS ASN berstatus Warning.',
      rekomendasi: 'Lengkapi NIP dan TMT PNS pada tab Kepegawaian GTK.',
      route: 'Guru',
    });
  }
  if (ptkAktif.length > 0 && ptkNoNik.length === 0 && ptkDupNik.length === 0) {
    push({
      id: 'v-gtk-ok',
      kode: 'GTK-000',
      namaAturan: 'Identitas NIK GTK Valid',
      entitas: 'GTK',
      kategori: 'GTK',
      level: 'valid',
      judul: 'Identitas NIK GTK aktif lengkap & unik',
      pesan: `Seluruh ${ptkAktif.length} GTK aktif memiliki NIK 16 digit unik.`,
      route: 'Guru',
    });
  } else if (ptkAktif.length === 0) {
    push({
      id: 'v-gtk-empty',
      kode: 'GTK-000',
      namaAturan: 'Keberadaan Data GTK',
      entitas: 'GTK',
      kategori: 'GTK',
      level: 'incomplete',
      judul: 'Belum ada data GTK terdaftar',
      pesan: 'Tambahkan data guru dan tenaga kependidikan di menu GTK.',
      route: 'Guru',
    });
  }

  // 4. Peserta Didik
  const pdNoNik = students.filter((s) => !/^\d{16}$/.test((s.nik || '').trim()));
  const pdDupNik = detectDuplicateField(students, (s) => s.nik);
  const pdDupNisn = detectDuplicateField(students, (s) => state.pdExtended[s.id]?.nisn);
  const pdNoNisn = students.filter((s) => {
    const ext = state.pdExtended[s.id];
    return !/^\d{10}$/.test((ext?.nisn || '').trim());
  });
  const pdNoStatusOrtu = students.filter((s) => {
    const ext = state.pdExtended[s.id];
    return !ext?.status_hidup_ayah || !ext?.status_hidup_ibu;
  });

  if (pdNoNik.length > 0) {
    const sample = pdNoNik.slice(0, 5).map((p) => p.name).join(', ');
    const more = pdNoNik.length > 5 ? `, +${pdNoNik.length - 5} lainnya` : '';
    push({
      id: 'v-pd-1',
      kode: 'PD-001',
      namaAturan: 'Format NIK Peserta Didik',
      entitas: 'Peserta Didik',
      kategori: 'Peserta Didik',
      level: 'invalid',
      judul: `${pdNoNik.length} PD belum memiliki NIK valid (16 digit)`,
      pesan: `${sample}${more} — wajib dilengkapi agar siap diekspor dan lolos validasi internal.`,
      rekomendasi: 'Lengkapi NIK 16 digit sesuai Kartu Keluarga pada tab Identitas siswa.',
      route: 'PesertaDidik',
    });
  }
  if (pdDupNik.length > 0) {
    push({
      id: 'v-pd-dup-nik',
      kode: 'PD-002',
      namaAturan: 'Duplikasi NIK Peserta Didik',
      entitas: 'Peserta Didik',
      kategori: 'Peserta Didik',
      level: 'invalid',
      judul: `${pdDupNik.length} duplikasi NIK peserta didik`,
      pesan: `Ditemukan NIK kembar pada peserta didik aktif: ${pdDupNik.map((d) => d.items.map((x) => x.name).join(' & ')).join('; ')}.`,
      rekomendasi: 'Periksa Kartu Keluarga dan koreksi NIK peserta didik terkait.',
      route: 'PesertaDidik',
    });
  }
  if (pdDupNisn.length > 0) {
    push({
      id: 'v-pd-dup-nisn',
      kode: 'PD-003',
      namaAturan: 'Duplikasi NISN Peserta Didik',
      entitas: 'Peserta Didik',
      kategori: 'Peserta Didik',
      level: 'invalid',
      judul: `${pdDupNisn.length} duplikasi NISN peserta didik`,
      pesan: `Ditemukan NISN yang sama pada lebih dari satu peserta didik.`,
      rekomendasi: 'Verifikasi NISN melalui portal VervalPD resmi.',
      route: 'PesertaDidik',
    });
  }
  if (pdNoNisn.length > 0) {
    push({
      id: 'v-pd-2',
      kode: 'PD-004',
      namaAturan: 'Kelengkapan NISN 10 Digit',
      entitas: 'Peserta Didik',
      kategori: 'Peserta Didik',
      level: 'warning',
      judul: `${pdNoNisn.length} PD NISN belum valid (10 digit)`,
      pesan: 'Lengkapi NISN 10 digit pada menu Peserta Didik.',
      rekomendasi: 'Isi NISN pada tab Identitas siswa.',
      route: 'PesertaDidik',
    });
  }
  if (pdNoStatusOrtu.length > 0) {
    push({
      id: 'v-pd-3',
      kode: 'PD-005',
      namaAturan: 'Status Hidup Ayah & Ibu (v2027)',
      entitas: 'Orang Tua',
      kategori: 'Peserta Didik',
      level: 'incomplete',
      judul: `${pdNoStatusOrtu.length} PD belum isi Status Hidup Orang Tua`,
      pesan: 'Isian wajib Dapodik v2027: Status Hidup Ayah & Ibu.',
      rekomendasi: 'Buka tab Ayah & Ibu pada profil Peserta Didik atau Orang Tua & Wali.',
      route: 'PesertaDidik',
    });
  }
  push({
    id: 'v-pd-pip-na',
    kode: 'PD-006',
    namaAturan: 'Input Usulan PIP Lokal',
    entitas: 'Peserta Didik',
    kategori: 'Peserta Didik',
    level: 'not_applicable',
    judul: 'Input PIP dinonaktifkan (Dapodik v2027)',
    pesan: 'Sesuai kebijakan resmi Dapodik v2027, usulan PIP dikelola di pusat (DTSEN/SiPintar).',
    route: 'PesertaDidik',
  });
  if (students.length > 0 && pdNoNik.length === 0 && pdDupNik.length === 0) {
    push({
      id: 'v-pd-ok',
      kode: 'PD-000',
      namaAturan: 'Validitas NIK Peserta Didik',
      entitas: 'Peserta Didik',
      kategori: 'Peserta Didik',
      level: 'valid',
      judul: 'Data NIK seluruh peserta didik valid & unik',
      pesan: `${students.length} peserta didik aktif memiliki NIK 16 digit unik.`,
      route: 'PesertaDidik',
    });
  } else if (students.length === 0) {
    push({
      id: 'v-pd-empty',
      kode: 'PD-000',
      namaAturan: 'Keberadaan Peserta Didik',
      entitas: 'Peserta Didik',
      kategori: 'Peserta Didik',
      level: 'incomplete',
      judul: 'Belum ada peserta didik aktif',
      pesan: 'Tambahkan atau impor siswa dari Excel di menu Siswa / Import & Export.',
      route: 'PesertaDidik',
    });
  }

  // 5. Rombel (unified live Reguler + Ekskul + other active rombels)
  const rombelCountMap = getLiveRombelStudentCountMap(students);
  const unifiedReguler = computeUnifiedRegulerRombels({
    rombel: state.rombel,
    students,
    school,
    kurikulum: state.sekolah.kurikulum,
  });
  const unifiedEkskul = computeUnifiedEkskulRombels({
    rombel: state.rombel,
    ekskulMaster: state.ekskulMaster,
    students,
    school,
    kurikulum: state.sekolah.kurikulum,
  });
  const activeRombels = [
    ...unifiedReguler,
    ...unifiedEkskul,
    ...state.rombel.filter((r) => r.jenis !== 'Reguler' && r.jenis !== 'Ekskul'),
  ].filter((r) => !r.status_rombel || r.status_rombel === 'Aktif');
  const rombelWithLiveCount = activeRombels.map((r) => ({
    item: r,
    liveCount:
      r.jenis === 'Reguler'
        ? computeEffectiveRombelMemberCount(r, students, rombelCountMap)
        : r.jumlah_anggota,
  }));
  const rombelOver = rombelWithLiveCount.filter(
    ({ item, liveCount }) => item.kapasitas > 0 && liveCount > item.kapasitas,
  );
  const rombelNoWali = activeRombels.filter(
    (r) => !r.wali_kelas || r.wali_kelas.trim() === '-' || !r.wali_kelas.trim(),
  );
  if (rombelOver.length > 0) {
    push({
      id: 'v-rmb-over',
      kode: 'RMB-001',
      namaAturan: 'Kapasitas Rombongan Belajar',
      entitas: 'Rombel',
      kategori: 'Rombel',
      level: 'warning',
      judul: `${rombelOver.length} rombel melebihi kapasitas`,
      pesan: `${rombelOver.map(({ item, liveCount }) => `${item.nama} (${liveCount}/${item.kapasitas})`).join(', ')}.`,
      rekomendasi: 'Sesuaikan kapasitas ruang atau distribusikan anggota rombel.',
      route: 'RombonganBelajar',
    });
  }
  if (rombelNoWali.length > 0) {
    push({
      id: 'v-rmb-wali',
      kode: 'RMB-002',
      namaAturan: 'Wali Kelas Rombel',
      entitas: 'Rombel',
      kategori: 'Rombel',
      level: 'incomplete',
      judul: `${rombelNoWali.length} rombel belum memiliki wali kelas`,
      pesan: `${rombelNoWali.map((r) => r.nama).join(', ')}.`,
      rekomendasi: 'Tetapkan wali kelas pada menu Rombongan Belajar atau Penugasan Guru.',
      route: 'RombonganBelajar',
    });
  }
  if (activeRombels.length > 0 && rombelOver.length === 0 && rombelNoWali.length === 0) {
    push({
      id: 'v-rmb-ok',
      kode: 'RMB-000',
      namaAturan: 'Integritas Rombel',
      entitas: 'Rombel',
      kategori: 'Rombel',
      level: 'valid',
      judul: 'Seluruh rombel terdata baik',
      pesan: `${activeRombels.length} rombel aktif memiliki wali dan kapasitas memadai.`,
      route: 'RombonganBelajar',
    });
  }

  // 6. Kurikulum
  const activeKur = state.kurikulum.filter((k) => k.status === 'Aktif');
  if (activeKur.length === 0) {
    push({
      id: 'v-kur-empty',
      kode: 'KUR-001',
      namaAturan: 'Kurikulum Aktif',
      entitas: 'Kurikulum',
      kategori: 'Kurikulum',
      level: 'incomplete',
      judul: 'Belum ada kurikulum aktif',
      pesan: 'Tetapkan minimal satu master kurikulum SD yang berstatus Aktif.',
      route: 'Kurikulum',
    });
  } else {
    push({
      id: 'v-kur-ok',
      kode: 'KUR-001',
      namaAturan: 'Kurikulum Aktif',
      entitas: 'Kurikulum',
      kategori: 'Kurikulum',
      level: 'valid',
      judul: `${activeKur.length} master kurikulum aktif`,
      pesan: activeKur.map((k) => `${k.nama} (${k.mata_pelajaran.length} mapel)`).join(', '),
      route: 'Kurikulum',
    });
  }

  // 7. Pembelajaran
  const pembNoGuru = state.pembelajaran.filter((p) => !p.guru_nama.trim());
  const pembZeroJp = state.pembelajaran.filter((p) => p.alokasi_jp <= 0);
  if (pembNoGuru.length > 0) {
    push({
      id: 'v-pmb-guru',
      kode: 'PMB-001',
      namaAturan: 'Guru Pengampu Pembelajaran',
      entitas: 'Pembelajaran',
      kategori: 'Pembelajaran',
      level: 'warning',
      judul: `${pembNoGuru.length} pembelajaran belum memiliki guru pengampu`,
      pesan: pembNoGuru.map((p) => `${p.rombel} - ${p.nama_mapel}`).slice(0, 5).join(', '),
      rekomendasi: 'Tetapkan guru pengampu di submodul Pembelajaran.',
      route: 'Pembelajaran',
    });
  }
  if (pembZeroJp.length > 0) {
    push({
      id: 'v-pmb-jp',
      kode: 'PMB-002',
      namaAturan: 'Alokasi JP Pembelajaran',
      entitas: 'Pembelajaran',
      kategori: 'Pembelajaran',
      level: 'warning',
      judul: `${pembZeroJp.length} pembelajaran memiliki 0 JP`,
      pesan: 'Pastikan alokasi jam pelajaran (JP/minggu) sesuai struktur kurikulum.',
      route: 'Pembelajaran',
    });
  }
  if (state.pembelajaran.length === 0) {
    push({
      id: 'v-pmb-unchecked',
      kode: 'PMB-000',
      namaAturan: 'Pemetaan Pembelajaran',
      entitas: 'Pembelajaran',
      kategori: 'Pembelajaran',
      level: 'unchecked',
      judul: 'Data pembelajaran belum dipetakan',
      pesan: 'Sinkronkan mata pelajaran dari Katalog Akademik e-Rapor ke submodul Pembelajaran.',
      route: 'Pembelajaran',
    });
  } else if (pembNoGuru.length === 0 && pembZeroJp.length === 0) {
    push({
      id: 'v-pmb-ok',
      kode: 'PMB-000',
      namaAturan: 'Pemetaan Pembelajaran',
      entitas: 'Pembelajaran',
      kategori: 'Pembelajaran',
      level: 'valid',
      judul: `${state.pembelajaran.length} entri pembelajaran valid`,
      pesan: 'Seluruh entri pembelajaran memiliki guru pengampu dan alokasi JP.',
      route: 'Pembelajaran',
    });
  }

  // 8. Jadwal Pendidikan
  const conflicts = detectScheduleConflicts(state.jadwal);
  if (conflicts.length > 0) {
    push({
      id: 'v-jdw-conflict',
      kode: 'JDW-001',
      namaAturan: 'Deteksi Bentrok Jadwal',
      entitas: 'Jadwal Pendidikan',
      kategori: 'Jadwal',
      level: 'invalid',
      judul: `${conflicts.length} konflik jadwal terdeteksi`,
      pesan: conflicts.slice(0, 3).map((c) => c.detail).join(' | '),
      rekomendasi: 'Geser jam, guru, atau ruang pada menu Jadwal Pendidikan.',
      route: 'Jadwal',
    });
  } else if (state.jadwal.length > 0) {
    push({
      id: 'v-jdw-ok',
      kode: 'JDW-001',
      namaAturan: 'Deteksi Bentrok Jadwal',
      entitas: 'Jadwal Pendidikan',
      kategori: 'Jadwal',
      level: 'valid',
      judul: 'Tidak ada bentrok jadwal',
      pesan: `${state.jadwal.length} slot jadwal diperiksa tanpa tumpang tindih guru, rombel, atau ruang.`,
      route: 'Jadwal',
    });
  } else {
    push({
      id: 'v-jdw-unchecked',
      kode: 'JDW-000',
      namaAturan: 'Kelengkapan Jadwal',
      entitas: 'Jadwal Pendidikan',
      kategori: 'Jadwal',
      level: 'unchecked',
      judul: 'Jadwal tambahan belum diisi',
      pesan: 'Tambahkan jadwal atau periksa jadwal mengajar terintegrasi dari e-Rapor.',
      route: 'Jadwal',
    });
  }

  // 9. Pengecekan sistem
  push({
    id: 'v-sys-1',
    kode: 'SYS-001',
    namaAturan: 'Versi Referensi Modul',
    entitas: 'Sistem',
    kategori: 'Pengecekan sistem',
    level: 'valid',
    judul: 'Versi Acuan Data Pokok',
    pesan: `e-Rapor SD terintegrasi modul Data Pokok versi ${state.appVersion} (acuan ${DAPODIK_REFERENCE_META.version}, TA ${school.academicYear} Semester ${school.semester}).`,
    route: 'Tentang',
  });
  push({
    id: 'v-sys-2',
    kode: 'SYS-002',
    namaAturan: 'Penyimpanan Data',
    entitas: 'Sistem',
    kategori: 'Pengecekan sistem',
    level: 'valid',
    judul: 'Status Penyimpanan Data',
    pesan: isCloudConnected
      ? 'Cloud Firestore aktif dengan cache lokal (localStorage) & backup JSON.'
      : 'Penyimpanan lokal (localStorage) aktif & aman.',
    route: 'Pengaturan',
  });

  const count = (level: DapodikValidationItem['level']) =>
    items.filter((i) => i.level === level).length;

  const categories: DapodikValidationCategory[] = [
    'Sekolah',
    'Sarpras',
    'Peserta Didik',
    'GTK',
    'Rombel',
    'Kurikulum',
    'Pembelajaran',
    'Jadwal',
    'Pengecekan sistem',
  ];
  const byCategory = {} as DapodikValidationResult['byCategory'];
  for (const cat of categories) {
    const subset = items.filter((i) => i.kategori === cat);
    byCategory[cat] = {
      items: subset,
      invalid: subset.filter((i) => i.level === 'invalid').length,
      warning: subset.filter((i) => i.level === 'warning').length,
      valid: subset.filter((i) => i.level === 'valid').length,
      incomplete: subset.filter((i) => i.level === 'incomplete').length,
      pendingVerification: subset.filter((i) => i.level === 'pending_verification').length,
      notApplicable: subset.filter((i) => i.level === 'not_applicable').length,
      unchecked: subset.filter((i) => i.level === 'unchecked').length,
    };
  }

  return {
    items,
    invalidCount: count('invalid'),
    warningCount: count('warning'),
    validCount: count('valid'),
    incompleteCount: count('incomplete'),
    pendingVerificationCount: count('pending_verification'),
    notApplicableCount: count('not_applicable'),
    uncheckedCount: count('unchecked'),
    checkedAt,
    rulesVersion,
    byCategory,
  };
}

export function exportDapodikCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>,
): void {
  const escape = (val: string | number | null | undefined) =>
    `"${String(val ?? '').replace(/"/g, '""')}"`;
  const lines = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))];
  const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8;'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const DAPODIK_SECTIONS = [
  'sekolah',
  'sarpras',
  'gtk',
  'peserta_didik',
  'rombel',
  'nilai',
  'jadwal',
  'pesan',
  'sync',
  'settings',
  'akademik',
  'audit',
] as const;

export type DapodikSectionId = (typeof DAPODIK_SECTIONS)[number];

export const DAPODIK_MAX_CUSTOM_KOP_BYTES = 700_000;

export function stripUndefinedForFirestore<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedForFirestore(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedForFirestore(v);
      }
    }
    return out as T;
  }
  return value;
}

export function extractDapodikSectionPayload(
  state: DapodikState,
  section: DapodikSectionId,
): Record<string, unknown> {
  switch (section) {
    case 'sekolah':
      return stripUndefinedForFirestore({ ...state.sekolah });
    case 'sarpras':
      return stripUndefinedForFirestore({
        tanah: state.tanah,
        bangunan: state.bangunan,
        ruang: state.ruang,
        sarana: state.sarana,
      });
    case 'gtk':
      return stripUndefinedForFirestore({ ptk: state.ptk });
    case 'peserta_didik':
      return stripUndefinedForFirestore({
        pdExtended: state.pdExtended,
        pdKeluar: state.pdKeluar,
      });
    case 'rombel':
      return stripUndefinedForFirestore({ rombel: state.rombel });
    case 'nilai':
      return stripUndefinedForFirestore({ nilai: state.nilai });
    case 'jadwal':
      return stripUndefinedForFirestore({ jadwal: state.jadwal });
    case 'akademik':
      return stripUndefinedForFirestore({
        kurikulum: state.kurikulum,
        pembelajaran: state.pembelajaran,
        penugasan: state.penugasan,
        ekskulMaster: state.ekskulMaster,
        referensi: state.referensi,
      });
    case 'audit':
      return stripUndefinedForFirestore({
        auditLogs: state.auditLogs.slice(0, 150),
        importExportJobs: state.importExportJobs.slice(0, 50),
      });
    case 'pesan':
      return stripUndefinedForFirestore({ pesan: state.pesan });
    case 'sync':
      return stripUndefinedForFirestore({
        lastSync: state.lastSync,
        syncLogs: state.syncLogs.slice(0, 50),
      });
    case 'settings': {
      const safeSettings = { ...state.settings };
      if (
        safeSettings.customKopDataUrl &&
        safeSettings.customKopDataUrl.length > DAPODIK_MAX_CUSTOM_KOP_BYTES
      ) {
        delete safeSettings.customKopDataUrl;
      }
      return stripUndefinedForFirestore({
        appVersion: state.appVersion,
        activeRolePreviewId: state.activeRolePreviewId,
        roles: state.roles,
        settings: safeSettings,
      });
    }
  }
}

export function mergeDapodikCloudDocsIntoState(
  base: DapodikState,
  docsBySection: Partial<Record<DapodikSectionId, Record<string, unknown>>>,
): DapodikState {
  const defaults = createDefaultDapodikState();
  const next: DapodikState = { ...base };

  if (docsBySection.sekolah) {
    const raw = docsBySection.sekolah as Partial<DapodikState['sekolah']>;
    next.sekolah = {
      ...defaults.sekolah,
      ...base.sekolah,
      ...raw,
      periodik: {
        ...defaults.sekolah.periodik,
        ...(raw.periodik || {}),
      },
      sanitasi: {
        ...defaults.sekolah.sanitasi,
        ...(raw.sanitasi || {}),
      },
      kepanitiaan: Array.isArray(raw.kepanitiaan) ? raw.kepanitiaan : [],
      ekskul: Array.isArray(raw.ekskul) ? raw.ekskul : [],
      blockgrant: Array.isArray(raw.blockgrant) ? raw.blockgrant : [],
      layananKhusus: Array.isArray(raw.layananKhusus) ? raw.layananKhusus : [],
      inklusi: Array.isArray(raw.inklusi) ? raw.inklusi : [],
      unitUsaha: Array.isArray(raw.unitUsaha) ? raw.unitUsaha : [],
    };
  }
  if (docsBySection.sarpras) {
    const raw = docsBySection.sarpras as Partial<
      Pick<DapodikState, 'tanah' | 'bangunan' | 'ruang' | 'sarana'>
    >;
    next.tanah = Array.isArray(raw.tanah) ? raw.tanah : [];
    next.bangunan = Array.isArray(raw.bangunan) ? raw.bangunan : [];
    next.ruang = Array.isArray(raw.ruang) ? raw.ruang : [];
    next.sarana = Array.isArray(raw.sarana) ? raw.sarana : [];
  }
  if (docsBySection.gtk) {
    const raw = docsBySection.gtk as Partial<Pick<DapodikState, 'ptk'>>;
    next.ptk = Array.isArray(raw.ptk) ? raw.ptk : [];
  }
  if (docsBySection.peserta_didik) {
    const raw = docsBySection.peserta_didik as Partial<
      Pick<DapodikState, 'pdExtended' | 'pdKeluar'>
    >;
    next.pdExtended = raw.pdExtended && typeof raw.pdExtended === 'object' ? raw.pdExtended : {};
    next.pdKeluar = Array.isArray(raw.pdKeluar) ? raw.pdKeluar : [];
  }
  if (docsBySection.rombel) {
    const raw = docsBySection.rombel as Partial<Pick<DapodikState, 'rombel'>>;
    next.rombel = Array.isArray(raw.rombel) ? raw.rombel : [];
  }
  if (docsBySection.nilai) {
    const raw = docsBySection.nilai as Partial<Pick<DapodikState, 'nilai'>>;
    next.nilai = Array.isArray(raw.nilai) ? raw.nilai : [];
  }
  if (docsBySection.jadwal) {
    const raw = docsBySection.jadwal as Partial<Pick<DapodikState, 'jadwal'>>;
    next.jadwal = Array.isArray(raw.jadwal) ? raw.jadwal : [];
  }
  if (docsBySection.akademik) {
    const raw = docsBySection.akademik as Partial<
      Pick<DapodikState, 'kurikulum' | 'pembelajaran' | 'penugasan' | 'ekskulMaster' | 'referensi'>
    >;
    next.kurikulum =
      Array.isArray(raw.kurikulum) && raw.kurikulum.length > 0
        ? raw.kurikulum
        : defaults.kurikulum;
    next.pembelajaran = Array.isArray(raw.pembelajaran) ? raw.pembelajaran : [];
    next.penugasan = Array.isArray(raw.penugasan) ? raw.penugasan : [];
    next.ekskulMaster = Array.isArray(raw.ekskulMaster) ? raw.ekskulMaster : [];
    next.referensi =
      Array.isArray(raw.referensi) && raw.referensi.length > 0
        ? raw.referensi
        : defaults.referensi;
  }
  if (docsBySection.audit) {
    const raw = docsBySection.audit as Partial<
      Pick<DapodikState, 'auditLogs' | 'importExportJobs'>
    >;
    next.auditLogs = Array.isArray(raw.auditLogs) ? raw.auditLogs : [];
    next.importExportJobs = Array.isArray(raw.importExportJobs) ? raw.importExportJobs : [];
  }
  if (docsBySection.pesan) {
    const raw = docsBySection.pesan as Partial<Pick<DapodikState, 'pesan'>>;
    next.pesan = Array.isArray(raw.pesan) ? raw.pesan : defaults.pesan;
  }
  if (docsBySection.sync) {
    const raw = docsBySection.sync as Partial<Pick<DapodikState, 'lastSync' | 'syncLogs'>>;
    next.lastSync = typeof raw.lastSync === 'string' ? raw.lastSync : base.lastSync;
    next.syncLogs = Array.isArray(raw.syncLogs) ? raw.syncLogs : [];
  }
  if (docsBySection.settings) {
    const raw = docsBySection.settings as Partial<
      Pick<DapodikState, 'appVersion' | 'activeRolePreviewId' | 'roles' | 'settings'>
    >;
    if (typeof raw.appVersion === 'string') next.appVersion = raw.appVersion;
    if (typeof raw.activeRolePreviewId === 'string') {
      next.activeRolePreviewId = raw.activeRolePreviewId;
    }
    if (Array.isArray(raw.roles) && raw.roles.length > 0) next.roles = raw.roles;
    if (raw.settings && typeof raw.settings === 'object') {
      next.settings = {
        ...defaults.settings,
        ...raw.settings,
        customKopDataUrl: raw.settings.customKopDataUrl ?? base.settings.customKopDataUrl,
      };
    }
  }

  return next;
}

export function diffChangedDapodikSections(
  prev: DapodikState,
  next: DapodikState,
): DapodikSectionId[] {
  const changed: DapodikSectionId[] = [];
  for (const section of DAPODIK_SECTIONS) {
    const prevJson = JSON.stringify(extractDapodikSectionPayload(prev, section));
    const nextJson = JSON.stringify(extractDapodikSectionPayload(next, section));
    if (prevJson !== nextJson) {
      changed.push(section);
    }
  }
  return changed;
}

export function parseDapodikBackupJson(rawJson: string): DapodikState | null {
  try {
    const parsed = JSON.parse(rawJson) as Partial<DapodikState>;
    if (!parsed || typeof parsed !== 'object' || !parsed.sekolah || !Array.isArray(parsed.ptk)) {
      return null;
    }
    const defaults = createDefaultDapodikState();
    return {
      ...defaults,
      ...parsed,
      sekolah: {
        ...defaults.sekolah,
        ...parsed.sekolah,
        periodik: { ...defaults.sekolah.periodik, ...(parsed.sekolah.periodik || {}) },
        sanitasi: { ...defaults.sekolah.sanitasi, ...(parsed.sekolah.sanitasi || {}) },
      },
      kurikulum:
        Array.isArray(parsed.kurikulum) && parsed.kurikulum.length > 0
          ? parsed.kurikulum
          : defaults.kurikulum,
      pembelajaran: Array.isArray(parsed.pembelajaran) ? parsed.pembelajaran : [],
      penugasan: Array.isArray(parsed.penugasan) ? parsed.penugasan : [],
      ekskulMaster: Array.isArray(parsed.ekskulMaster) ? parsed.ekskulMaster : [],
      referensi:
        Array.isArray(parsed.referensi) && parsed.referensi.length > 0
          ? parsed.referensi
          : defaults.referensi,
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
      importExportJobs: Array.isArray(parsed.importExportJobs) ? parsed.importExportJobs : [],
      settings: {
        ...defaults.settings,
        ...(parsed.settings || {}),
      },
    };
  } catch {
    return null;
  }
}
