import type { SchoolProfile, Student } from '../types/rapor';
import type {
  DapodikState,
  DapodikValidationCategory,
  DapodikValidationItem,
  DapodikValidationResult,
} from '../types/dapodik';
import { createDefaultDapodikState } from '../data/dapodikSeed';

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
  const items: DapodikValidationItem[] = [];

  // 1. Sekolah
  const cleanNpsn = (school.npsn || '').trim();
  if (!/^\d{8}$/.test(cleanNpsn)) {
    items.push({
      id: 'v-sek-1',
      kategori: 'Sekolah',
      level: 'invalid',
      judul: 'NPSN tidak valid',
      pesan: 'NPSN sekolah harus terdiri dari tepat 8 digit angka.',
      route: 'Sekolah',
    });
  }
  if (!state.sekolah.email.trim()) {
    items.push({
      id: 'v-sek-2',
      kategori: 'Sekolah',
      level: 'warning',
      judul: 'Email sekolah kosong',
      pesan: 'Mohon lengkapi alamat email resmi satuan pendidikan.',
      route: 'Sekolah',
    });
  }
  if (!state.sekolah.periodik.akses_internet.trim()) {
    items.push({
      id: 'v-sek-3',
      kategori: 'Sekolah',
      level: 'warning',
      judul: 'Akses internet belum diisi',
      pesan: 'Isian akses internet diperlukan untuk pemetaan TIK.',
      route: 'Sekolah',
    });
  }
  if (/^\d{8}$/.test(cleanNpsn)) {
    items.push({
      id: 'v-sek-ok',
      kategori: 'Sekolah',
      level: 'valid',
      judul: 'Data rinci & periodik sekolah',
      pesan: `NPSN ${cleanNpsn} (${state.sekolah.kurikulum}) sudah tervalidasi.`,
      route: 'Sekolah',
    });
  }

  // 2. Sarpras
  const rusakBerat = state.bangunan.filter((b) => b.kondisi === 'Rusak Berat');
  const rusakSedang = state.bangunan.filter((b) => b.kondisi === 'Rusak Sedang');
  if (rusakBerat.length > 0) {
    items.push({
      id: 'v-srp-1',
      kategori: 'Sarpras',
      level: 'invalid',
      judul: `${rusakBerat.length} bangunan Rusak Berat`,
      pesan: `${rusakBerat.map((b) => b.nama).join(', ')} perlu verifikasi tingkat kerusakan oleh Dinas Pendidikan.`,
      route: 'TanahBangunan',
    });
  }
  if (rusakSedang.length > 0) {
    items.push({
      id: 'v-srp-2',
      kategori: 'Sarpras',
      level: 'warning',
      judul: `${rusakSedang.length} bangunan Rusak Sedang`,
      pesan: `${rusakSedang.map((b) => b.nama).join(', ')} membutuhkan pemeliharaan.`,
      route: 'TanahBangunan',
    });
  }
  const ruangRusak = state.ruang.filter((r) => r.kondisi !== 'Baik');
  if (ruangRusak.length > 0) {
    items.push({
      id: 'v-srp-3',
      kategori: 'Sarpras',
      level: 'warning',
      judul: `${ruangRusak.length} ruang perlu perbaikan`,
      pesan: `${ruangRusak.map((r) => r.nama).join(', ')}.`,
      route: 'Ruang',
    });
  }
  if (state.bangunan.length > 0 && rusakBerat.length === 0) {
    items.push({
      id: 'v-srp-ok',
      kategori: 'Sarpras',
      level: 'valid',
      judul: 'Aset tanah & bangunan tercatat',
      pesan: `${state.tanah.length} bidang tanah, ${state.bangunan.length} bangunan, dan ${state.ruang.length} ruang terdata.`,
      route: 'TanahBangunan',
    });
  } else if (state.bangunan.length === 0 && state.ruang.length === 0) {
    items.push({
      id: 'v-srp-empty',
      kategori: 'Sarpras',
      level: 'warning',
      judul: 'Data Sarpras belum diisi',
      pesan: 'Tambahkan data tanah, bangunan, dan ruang kelas untuk melengkapi pemetaan sarpras sekolah.',
      route: 'TanahBangunan',
    });
  }

  // 3. GTK
  const ptkAktif = state.ptk.filter((p) => p.aktif);
  const ptkNoNuptk = ptkAktif.filter((p) => !p.nuptk.trim());
  const ptkAsnNoNip = ptkAktif.filter(
    (p) => p.status_kepegawaian === 'PNS' && (!p.nip.trim() || !p.tmt_pns.trim()),
  );
  const ptkNoNik = ptkAktif.filter((p) => !/^\d{16}$/.test((p.nik || '').trim()));
  if (ptkNoNik.length > 0) {
    items.push({
      id: 'v-gtk-3',
      kategori: 'GTK',
      level: 'invalid',
      judul: `${ptkNoNik.length} GTK NIK tidak valid`,
      pesan: `${ptkNoNik.slice(0, 5).map((p) => p.nama).join(', ')} — NIK wajib 16 digit sesuai KTP.`,
      route: 'Guru',
    });
  }
  if (ptkNoNuptk.length > 0) {
    items.push({
      id: 'v-gtk-1',
      kategori: 'GTK',
      level: 'warning',
      judul: `${ptkNoNuptk.length} GTK belum memiliki NUPTK`,
      pesan: `${ptkNoNuptk.slice(0, 5).map((p) => p.nama).join(', ')}.`,
      route: 'Guru',
    });
  }
  if (ptkAsnNoNip.length > 0) {
    items.push({
      id: 'v-gtk-2',
      kategori: 'GTK',
      level: 'warning',
      judul: `${ptkAsnNoNip.length} ASN belum melengkapi NIP / TMT PNS`,
      pesan: 'Sesuai pembaruan v2026.c, validasi NIP & TMT PNS/CPNS ASN berstatus Warning.',
      route: 'Guru',
    });
  }
  if (ptkAktif.length > 0 && ptkNoNik.length === 0) {
    items.push({
      id: 'v-gtk-ok',
      kategori: 'GTK',
      level: 'valid',
      judul: 'Identitas NIK GTK aktif lengkap',
      pesan: `Seluruh ${ptkAktif.length} GTK aktif memiliki NIK 16 digit valid.`,
      route: 'Guru',
    });
  } else if (ptkAktif.length === 0) {
    items.push({
      id: 'v-gtk-empty',
      kategori: 'GTK',
      level: 'warning',
      judul: 'Belum ada data GTK terdaftar',
      pesan: 'Tambahkan data guru dan tenaga kependidikan di menu GTK.',
      route: 'Guru',
    });
  }

  // 4. Peserta Didik (live from e-Rapor students + extended v2027 metadata)
  const pdNoNik = students.filter((s) => !/^\d{16}$/.test((s.nik || '').trim()));
  const pdNoNisn = students.filter((s) => {
    const ext = state.pdExtended[s.id];
    const nisn = (ext?.nisn || '').trim();
    return !/^\d{10}$/.test(nisn);
  });
  const pdNoStatusOrtu = students.filter((s) => {
    const ext = state.pdExtended[s.id];
    return !ext?.status_hidup_ayah || !ext?.status_hidup_ibu;
  });

  if (pdNoNik.length > 0) {
    const sample = pdNoNik.slice(0, 5).map((p) => p.name).join(', ');
    const more = pdNoNik.length > 5 ? `, +${pdNoNik.length - 5} lainnya` : '';
    items.push({
      id: 'v-pd-1',
      kategori: 'Peserta Didik',
      level: 'invalid',
      judul: `${pdNoNik.length} PD belum memiliki NIK valid (16 digit)`,
      pesan: `${sample}${more} — wajib dilengkapi agar dapat melakukan Sinkronisasi.`,
      route: 'PesertaDidik',
    });
  }
  if (pdNoNisn.length > 0) {
    items.push({
      id: 'v-pd-2',
      kategori: 'Peserta Didik',
      level: 'warning',
      judul: `${pdNoNisn.length} PD NISN belum valid (10 digit)`,
      pesan: 'Lengkapi NISN 10 digit pada menu Peserta Didik.',
      route: 'PesertaDidik',
    });
  }
  if (pdNoStatusOrtu.length > 0) {
    items.push({
      id: 'v-pd-3',
      kategori: 'Peserta Didik',
      level: 'warning',
      judul: `${pdNoStatusOrtu.length} PD belum isi Status Hidup Orang Tua`,
      pesan: 'Isian baru Dapodik v2027: Status Hidup Ayah & Ibu.',
      route: 'PesertaDidik',
    });
  }
  if (students.length > 0 && pdNoNik.length === 0) {
    items.push({
      id: 'v-pd-ok',
      kategori: 'Peserta Didik',
      level: 'valid',
      judul: 'Data NIK seluruh peserta didik valid',
      pesan: `${students.length} peserta didik aktif memiliki NIK 16 digit.`,
      route: 'PesertaDidik',
    });
  } else if (students.length === 0) {
    items.push({
      id: 'v-pd-empty',
      kategori: 'Peserta Didik',
      level: 'warning',
      judul: 'Belum ada peserta didik aktif',
      pesan: 'Tambahkan atau impor siswa dari Excel di menu Siswa.',
      route: 'PesertaDidik',
    });
  }

  // 5. Pengecekan sistem
  items.push({
    id: 'v-sys-1',
    kategori: 'Pengecekan sistem',
    level: 'valid',
    judul: 'Versi Modul Dapodik',
    pesan: `e-Rapor SD terintegrasi modul Dapodik versi ${state.appVersion} (TA ${school.academicYear} Semester ${school.semester}).`,
    route: 'Tentang',
  });
  items.push({
    id: 'v-sys-2',
    kategori: 'Pengecekan sistem',
    level: 'valid',
    judul: 'Status Penyimpanan Data',
    pesan: isCloudConnected
      ? 'Cloud Firestore e-Rapor aktif; modul tambahan Dapodik tersimpan aman di perangkat (localStorage) dengan fitur Ekspor/Impor JSON.'
      : 'Penyimpanan lokal (localStorage) aktif & aman.',
    route: 'Pengaturan',
  });

  const invalidCount = items.filter((i) => i.level === 'invalid').length;
  const warningCount = items.filter((i) => i.level === 'warning').length;
  const validCount = items.filter((i) => i.level === 'valid').length;

  const categories: DapodikValidationCategory[] = [
    'Sekolah',
    'Sarpras',
    'Peserta Didik',
    'GTK',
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
    };
  }

  return { items, invalidCount, warningCount, validCount, byCategory };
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
] as const;

export type DapodikSectionId = (typeof DAPODIK_SECTIONS)[number];

export const DAPODIK_MAX_CUSTOM_KOP_BYTES = 700_000;

/**
 * Removes `undefined` values recursively because Firestore rejects undefined fields.
 */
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
      settings: {
        ...defaults.settings,
        ...(parsed.settings || {}),
      },
    };
  } catch {
    return null;
  }
}
