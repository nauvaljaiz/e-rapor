import type { Gender, RombelId, Student } from '../types/rapor';
import { compareRombelIds, normalizeRombelLabel } from './grading';
import { XLSX } from './xlsxLibrary';

export interface ParsedXlsxImportResult {
  students: Student[];
  rombels: RombelId[];
  countsByRombel: Record<string, number>;
  sheetCount: number;
  skippedCount: number;
}

function normalizeCellText(val: unknown): string {
  if (val === null || val === undefined) return '';
  return String(val)
    .replace(/[\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseStudentIdentityCell(
  raw: unknown,
  fallbackSeq: number,
): { nik?: string; nis: string } {
  const rawStr = raw === null || raw === undefined ? '' : String(raw).trim();
  if (!rawStr) {
    return { nis: `SISWA${String(fallbackSeq).padStart(4, '0')}` };
  }

  const parts = rawStr
    .split(/[/|\r\n]+/)
    .map((p) => p.replace(/\s+/g, '').trim())
    .filter((p) => p.length > 0);

  if (parts.length >= 2) {
    const cleanNik = parts[0].replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 40);
    const cleanNis =
      parts[1].replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 32) ||
      cleanNik.slice(0, 32) ||
      `SISWA${String(fallbackSeq).padStart(4, '0')}`;
    return {
      ...(cleanNik ? { nik: cleanNik } : {}),
      nis: cleanNis,
    };
  }

  const singleClean = (parts[0] || rawStr)
    .replace(/[^a-zA-Z0-9_\-]/g, '')
    .slice(0, 32);
  return {
    nis: singleClean || `SISWA${String(fallbackSeq).padStart(4, '0')}`,
  };
}

function normalizeGenderCell(raw: unknown): Gender {
  const val = normalizeCellText(raw).toUpperCase();
  if (val === 'L' || val.startsWith('LAKI') || val === 'LK' || val === 'M' || val === 'PRIA') {
    return 'L';
  }
  return 'P';
}

interface DetectedColumns {
  headerRowIndex: number;
  noIdx: number;
  idIdx: number;
  nameIdx: number;
  jkIdx: number;
  rombelIdx: number;
}

function detectColumns(rows: unknown[][]): DetectedColumns | null {
  const scanLimit = Math.min(rows.length, 15);
  for (let r = 0; r < scanLimit; r++) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;

    let noIdx = -1;
    let idIdx = -1;
    let nameIdx = -1;
    let jkIdx = -1;
    let rombelIdx = -1;

    for (let c = 0; c < row.length; c++) {
      const h = normalizeCellText(row[c]).toLowerCase();
      if (!h) continue;

      if (noIdx < 0 && (h === 'no' || h === 'no.' || h === 'nomor')) {
        noIdx = c;
      } else if (
        idIdx < 0 &&
        (h.includes('nik') || h.includes('nis') || h.includes('nomor induk') || h === 'id')
      ) {
        idIdx = c;
      } else if (
        nameIdx < 0 &&
        (h.includes('nama') || h.includes('peserta didik') || h === 'murid' || h === 'siswa')
      ) {
        nameIdx = c;
      } else if (
        jkIdx < 0 &&
        (h === 'jk' || h === 'l/p' || h === 'l / p' || h.includes('kelamin') || h === 'gender')
      ) {
        jkIdx = c;
      } else if (
        rombelIdx < 0 &&
        (h.includes('rombel') || h.includes('kelas') || h === 'kls')
      ) {
        rombelIdx = c;
      }
    }

    if (nameIdx >= 0 && (idIdx >= 0 || rombelIdx >= 0 || jkIdx >= 0)) {
      return {
        headerRowIndex: r,
        noIdx,
        idIdx,
        nameIdx,
        jkIdx,
        rombelIdx,
      };
    }
  }

  // Fallback for headerless sheets following [no, NIK, Nama Siswa, JK, rombel kelas]
  for (let r = 0; r < scanLimit; r++) {
    const row = rows[r];
    if (!Array.isArray(row) || row.length < 4) continue;
    const maybeName = normalizeCellText(row[2]);
    const maybeJk = normalizeCellText(row[3]).toUpperCase();
    const maybeRombel = row[4] !== undefined ? normalizeRombelLabel(normalizeCellText(row[4])) : null;
    if (maybeName && (maybeJk === 'L' || maybeJk === 'P') && maybeRombel) {
      return {
        headerRowIndex: r - 1,
        noIdx: 0,
        idIdx: 1,
        nameIdx: 2,
        jkIdx: 3,
        rombelIdx: 4,
      };
    }
  }

  return null;
}

export function parseStudentsWorkbookBuffer(buffer: ArrayBuffer | Uint8Array): ParsedXlsxImportResult {
  const workbook = XLSX.read(buffer, { type: 'array' });
  const studentMap = new Map<string, Student>();
  let skippedCount = 0;
  let seq = 1;

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;

    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: '',
      blankrows: false,
    });
    if (rows.length === 0) continue;

    const cols = detectColumns(rows);
    if (!cols) continue;

    const sheetFallbackRombel = normalizeRombelLabel(sheetName);

    for (let r = cols.headerRowIndex + 1; r < rows.length; r++) {
      const row = rows[r];
      if (!Array.isArray(row)) continue;

      const rawName = cols.nameIdx >= 0 ? normalizeCellText(row[cols.nameIdx]) : '';
      if (!rawName) continue;

      // Skip obvious footer/total lines
      const lowerName = rawName.toLowerCase();
      if (lowerName === 'jumlah' || lowerName === 'total' || lowerName.startsWith('wali kelas')) {
        continue;
      }

      const rawRombel = cols.rombelIdx >= 0 ? normalizeCellText(row[cols.rombelIdx]) : '';
      const rombel = normalizeRombelLabel(rawRombel) || sheetFallbackRombel;
      if (!rombel) {
        skippedCount++;
        continue;
      }

      const rawId = cols.idIdx >= 0 ? row[cols.idIdx] : '';
      const { nik, nis } = parseStudentIdentityCell(rawId, seq);
      const gender = cols.jkIdx >= 0 ? normalizeGenderCell(row[cols.jkIdx]) : 'L';
      const studentId = `${rombel}_${nis}`;

      studentMap.set(studentId, {
        id: studentId,
        nis,
        ...(nik ? { nik } : {}),
        name: rawName.slice(0, 120),
        gender,
        rombel,
      });
      seq++;
    }
  }

  const students = Array.from(studentMap.values());
  const countsByRombel: Record<string, number> = {};
  for (const s of students) {
    countsByRombel[s.rombel] = (countsByRombel[s.rombel] || 0) + 1;
  }
  const rombels = Object.keys(countsByRombel).sort(compareRombelIds);

  return {
    students,
    rombels,
    countsByRombel,
    sheetCount: workbook.SheetNames.length,
    skippedCount,
  };
}

export function buildStudentsXlsxTemplateBytes(): Uint8Array {
  const rows: Array<[string | number, string, string, string, string]> = [
    ['no', 'NIK', 'Nama Siswa', 'JK', 'rombel kelas'],
    [1, '3198000001 / 262701001', 'CONTOH SISWA 1', 'L', 'Kelas 1A'],
    [2, '3198000002 / 262701002', 'CONTOH SISWA 2', 'P', 'Kelas 1A'],
    [3, '3198000003 / 262701003', 'CONTOH SISWA 3', 'L', 'Kelas 1B'],
    [4, '3198000004 / 262701004', 'CONTOH SISWA 4', 'P', 'Kelas 1B'],
    [5, '3198000005 / 262701005', 'CONTOH SISWA 5', 'P', 'Kelas 2A'],
  ];

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 6 },
    { wch: 24 },
    { wch: 28 },
    { wch: 6 },
    { wch: 16 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Data Siswa');
  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return new Uint8Array(out);
}

export function downloadStudentsXlsxTemplate(): string {
  const bytes = buildStudentsXlsxTemplateBytes();
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const filename = 'Template_Data_Siswa_eRapor.xlsx';
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
  return filename;
}
