import type { Student } from '../types/rapor';
import type {
  DapodikBangunanItem,
  DapodikJadwalItem,
  DapodikPdExtended,
  DapodikPdPeriodikEntry,
  DapodikReferensiItem,
  DapodikRuangItem,
  DapodikSaranaItem,
  DapodikTanahItem,
} from '../types/dapodik';

export function maskNik(raw?: string): string {
  const clean = String(raw || '').replace(/\s+/g, '').trim();
  if (!clean) return '-';
  if (clean.length <= 6) return '•'.repeat(clean.length);
  return `${clean.slice(0, 4)}${'•'.repeat(Math.max(4, clean.length - 8))}${clean.slice(-4)}`;
}

export function maskNoKk(raw?: string): string {
  return maskNik(raw);
}

export function maskPhone(raw?: string): string {
  const clean = String(raw || '').trim();
  if (!clean) return '-';
  if (clean.length <= 6) return '•'.repeat(clean.length);
  return `${clean.slice(0, 4)}••••${clean.slice(-2)}`;
}

export interface DuplicateGroup<T> {
  value: string;
  items: T[];
}

export function detectDuplicateField<T>(
  records: T[],
  getValue: (item: T) => string | undefined | null,
): DuplicateGroup<T>[] {
  const buckets = new Map<string, T[]>();
  for (const rec of records) {
    const val = String(getValue(rec) || '').trim();
    if (!val) continue;
    const list = buckets.get(val) || [];
    list.push(rec);
    buckets.set(val, list);
  }
  const duplicates: DuplicateGroup<T>[] = [];
  for (const [value, items] of buckets.entries()) {
    if (items.length > 1) {
      duplicates.push({ value, items });
    }
  }
  return duplicates;
}

export interface SarprasOrphanReport {
  bangunanWithoutTanah: DapodikBangunanItem[];
  ruangWithoutBangunan: DapodikRuangItem[];
  saranaWithoutRuang: DapodikSaranaItem[];
}

export function detectSarprasOrphans(
  tanah: DapodikTanahItem[],
  bangunan: DapodikBangunanItem[],
  ruang: DapodikRuangItem[],
  sarana: DapodikSaranaItem[],
): SarprasOrphanReport {
  const tanahIds = new Set(tanah.map((t) => t.id));
  const bangunanIds = new Set(bangunan.map((b) => b.id));
  const bangunanNames = new Set(bangunan.map((b) => b.nama.trim().toLowerCase()));
  const ruangIds = new Set(ruang.map((r) => r.id));
  const ruangNames = new Set(ruang.map((r) => r.nama.trim().toLowerCase()));

  const bangunanWithoutTanah = bangunan.filter((b) => !b.tanah_id || !tanahIds.has(b.tanah_id));

  const ruangWithoutBangunan = ruang.filter((r) => {
    if (r.bangunan_id && bangunanIds.has(r.bangunan_id)) return false;
    if (!r.bangunan_id && r.bangunan && bangunanNames.has(r.bangunan.trim().toLowerCase())) {
      return false;
    }
    return true;
  });

  const saranaWithoutRuang = sarana.filter((s) => {
    if (s.ruang_id && ruangIds.has(s.ruang_id)) return false;
    if (!s.ruang_id && s.ruang && ruangNames.has(s.ruang.trim().toLowerCase())) {
      return false;
    }
    return true;
  });

  return { bangunanWithoutTanah, ruangWithoutBangunan, saranaWithoutRuang };
}

export interface ScheduleConflict {
  type: 'guru' | 'rombel' | 'ruang';
  hari: string;
  firstId: string;
  secondId: string;
  entity: string;
  detail: string;
}

function parseTimeRangeMinutes(range: string): [number, number] | null {
  const m = String(range || '')
    .trim()
    .match(/(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const start = Number(m[1]) * 60 + Number(m[2]);
  const end = Number(m[3]) * 60 + Number(m[4]);
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return null;
  return [start, end];
}

export function detectScheduleConflicts(jadwal: DapodikJadwalItem[]): ScheduleConflict[] {
  const conflicts: ScheduleConflict[] = [];
  for (let i = 0; i < jadwal.length; i += 1) {
    const a = jadwal[i];
    const ra = parseTimeRangeMinutes(a.jam);
    if (!ra) continue;
    for (let j = i + 1; j < jadwal.length; j += 1) {
      const b = jadwal[j];
      if (a.hari !== b.hari) continue;
      if (a.semester && b.semester && a.semester !== b.semester) continue;
      const rb = parseTimeRangeMinutes(b.jam);
      if (!rb) continue;
      const overlap = ra[0] < rb[1] && rb[0] < ra[1];
      if (!overlap) continue;

      if (a.guru.trim() && b.guru.trim() && a.guru.trim().toLowerCase() === b.guru.trim().toLowerCase()) {
        conflicts.push({
          type: 'guru',
          hari: a.hari,
          firstId: a.id,
          secondId: b.id,
          entity: a.guru,
          detail: `Bentrok guru ${a.guru} pada ${a.hari}: ${a.rombel} (${a.jam}) vs ${b.rombel} (${b.jam})`,
        });
      }
      if (a.rombel.trim() && b.rombel.trim() && a.rombel.trim().toLowerCase() === b.rombel.trim().toLowerCase()) {
        conflicts.push({
          type: 'rombel',
          hari: a.hari,
          firstId: a.id,
          secondId: b.id,
          entity: a.rombel,
          detail: `Bentrok rombel ${a.rombel} pada ${a.hari}: ${a.mapel} (${a.jam}) vs ${b.mapel} (${b.jam})`,
        });
      }
      if (a.ruang.trim() && b.ruang.trim() && a.ruang.trim().toLowerCase() === b.ruang.trim().toLowerCase()) {
        conflicts.push({
          type: 'ruang',
          hari: a.hari,
          firstId: a.id,
          secondId: b.id,
          entity: a.ruang,
          detail: `Bentrok ruang ${a.ruang} pada ${a.hari}: ${a.rombel} (${a.jam}) vs ${b.rombel} (${b.jam})`,
        });
      }
    }
  }
  return conflicts;
}

export function computeStudentCompleteness(
  student: Student,
  ext?: DapodikPdExtended,
): { filled: number; total: number; percent: number; missing: string[] } {
  const checks: Array<[string, boolean]> = [
    ['NIK (16 digit)', /^\d{16}$/.test((student.nik || '').trim())],
    ['NISN (10 digit)', /^\d{10}$/.test((ext?.nisn || '').trim())],
    ['Tempat lahir', Boolean(ext?.tempat_lahir?.trim())],
    ['Tanggal lahir', Boolean(ext?.tgl_lahir?.trim())],
    ['Agama', Boolean(ext?.agama?.trim() && ext.agama !== '-')],
    ['Alamat', Boolean(ext?.alamat?.trim())],
    ['Nama Ayah', Boolean((ext?.ayah?.nama || ext?.nama_ayah || '').trim())],
    ['Status Hidup Ayah', Boolean(ext?.status_hidup_ayah)],
    ['Nama Ibu', Boolean((ext?.ibu?.nama || ext?.nama_ibu || '').trim())],
    ['Status Hidup Ibu', Boolean(ext?.status_hidup_ibu)],
    ['Data Periodik', Boolean(ext?.periodikHistory && ext.periodikHistory.length > 0)],
    ['Registrasi Masuk', Boolean(ext?.registrasi?.tgl_masuk?.trim())],
  ];
  const filled = checks.filter(([, ok]) => ok).length;
  const total = checks.length;
  const missing = checks.filter(([, ok]) => !ok).map(([label]) => label);
  return { filled, total, percent: Math.round((filled / total) * 100), missing };
}

/**
 * Appends or updates a periodic entry keyed by (tahun_ajaran + semester)
 * without overwriting entries from prior semesters.
 */
export function applyPeriodicRecord(
  history: DapodikPdPeriodikEntry[] | undefined,
  entry: DapodikPdPeriodikEntry,
): DapodikPdPeriodikEntry[] {
  const list = Array.isArray(history) ? [...history] : [];
  const idx = list.findIndex(
    (item) =>
      item.tahun_ajaran.trim() === entry.tahun_ajaran.trim() && item.semester === entry.semester,
  );
  if (idx >= 0) {
    list[idx] = entry;
  } else {
    list.unshift(entry);
  }
  return list.sort((a, b) => {
    const cmpYear = b.tahun_ajaran.localeCompare(a.tahun_ajaran);
    if (cmpYear !== 0) return cmpYear;
    return b.semester.localeCompare(a.semester);
  });
}

export interface PromotionPreviewItem {
  studentId: string;
  nis: string;
  name: string;
  fromRombel: string;
  toRombel: string;
  action: 'Naik Kelas' | 'Lulus' | 'Tetap' | 'Tidak Valid';
  note: string;
}

export function buildPromotionPreview(
  students: Student[],
  fromRombel: string,
  toRombel: string,
  isGraduate: boolean,
): PromotionPreviewItem[] {
  return students
    .filter((s) => s.rombel === fromRombel)
    .map((s) => {
      if (isGraduate) {
        return {
          studentId: s.id,
          nis: s.nis,
          name: s.name,
          fromRombel: s.rombel,
          toRombel: 'LULUS',
          action: 'Lulus',
          note: 'Dicatat ke arsip kelulusan / riwayat pendidikan.',
        };
      }
      const cleanTarget = toRombel.trim().toUpperCase();
      if (!cleanTarget || !/^[1-6][A-Z0-9]{1,9}$/.test(cleanTarget)) {
        return {
          studentId: s.id,
          nis: s.nis,
          name: s.name,
          fromRombel: s.rombel,
          toRombel: cleanTarget || '-',
          action: 'Tidak Valid',
          note: 'Format rombel tujuan tidak valid (contoh: 2A, 3B).',
        };
      }
      if (cleanTarget === s.rombel) {
        return {
          studentId: s.id,
          nis: s.nis,
          name: s.name,
          fromRombel: s.rombel,
          toRombel: cleanTarget,
          action: 'Tetap',
          note: 'Rombel tujuan sama dengan rombel saat ini.',
        };
      }
      return {
        studentId: s.id,
        nis: s.nis,
        name: s.name,
        fromRombel: s.rombel,
        toRombel: cleanTarget,
        action: 'Naik Kelas',
        note: `Dipindahkan dari ${s.rombel} ke ${cleanTarget} dengan menyimpan riwayat.`,
      };
    });
}

export function resolveReferenceLabel(
  references: DapodikReferensiItem[],
  group: string,
  codeOrLabel: string,
): string {
  const needle = String(codeOrLabel || '').trim();
  if (!needle) return '-';
  const match = references.find(
    (r) =>
      r.group === group &&
      (r.kode.toLowerCase() === needle.toLowerCase() ||
        r.label.toLowerCase() === needle.toLowerCase()),
  );
  if (!match) return needle;
  return match.status === 'Legacy' ? `${match.label} (Legacy)` : match.label;
}

export interface ImportRowPreview {
  rowIndex: number;
  mapped: Record<string, string>;
  errors: string[];
  isDuplicate: boolean;
}

export function parseImportRowsPreview(
  rows: Array<Record<string, unknown>>,
  columnMapping: Record<string, string>,
  requiredFields: string[],
  uniqueField: string | null,
  existingUniqueValues: Set<string>,
): ImportRowPreview[] {
  const seenInFile = new Set<string>();
  return rows.map((raw, idx) => {
    const mapped: Record<string, string> = {};
    for (const [targetKey, sourceCol] of Object.entries(columnMapping)) {
      mapped[targetKey] = sourceCol ? String(raw[sourceCol] ?? '').trim() : '';
    }
    const errors: string[] = [];
    for (const req of requiredFields) {
      if (!mapped[req]) {
        errors.push(`Kolom "${req}" kosong`);
      }
    }
    let isDuplicate = false;
    if (uniqueField && mapped[uniqueField]) {
      const key = mapped[uniqueField].toLowerCase();
      if (existingUniqueValues.has(key)) {
        isDuplicate = true;
        errors.push(`Nilai "${uniqueField}" sudah ada di database`);
      } else if (seenInFile.has(key)) {
        isDuplicate = true;
        errors.push(`Duplikat "${uniqueField}" di dalam file impor`);
      } else {
        seenInFile.add(key);
      }
    }
    return {
      rowIndex: idx + 1,
      mapped,
      errors,
      isDuplicate,
    };
  });
}
