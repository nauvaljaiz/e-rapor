import type { CellStyle, WorkBook, WorkSheet } from 'xlsx-js-style';
import type {
  RombelId,
  SchoolProfile,
  SchoolTimetableConfig,
  SubjectInfo,
  TimetableDay,
} from '../types/rapor';
import {
  buildClassScheduleView,
  buildTeacherPersonalScheduleView,
  buildTimetableCellKey,
  formatCompactTimetableCode,
  getTimetableDayLabel,
  type TimetableTeacherDirectoryItem,
} from './timetable';
import { getEffectiveTimetablePeriods } from './timetablePeriods';

export type TimetableExcelMode = 'full' | 'per_day' | 'per_class' | 'per_teacher';

export interface StyledTimetableExcelParams {
  config: SchoolTimetableConfig;
  school: SchoolProfile;
  subjects: ReadonlyArray<SubjectInfo>;
  rombels: ReadonlyArray<RombelId>;
  teachers: ReadonlyArray<TimetableTeacherDirectoryItem>;
  subjectCodeMap: Record<string, string>;
  teacherCodeMap: Record<string, number>;
  mode?: TimetableExcelMode;
  targetDay?: TimetableDay | 'ALL';
  targetRombel?: RombelId | 'ALL';
  targetTeacherUid?: string; // '' | 'ALL' | teacherUid
  cellDisplayMode?: 'code' | 'label';
}

// ============================================================
// INSTITUTIONAL EXCEL DESIGN TOKENS (Matching Web App Palette)
// ============================================================

const THIN_BORDER = { style: 'thin' as const, color: { rgb: 'CBD5E1' } };
const HEADER_BORDER = { style: 'thin' as const, color: { rgb: '94A3B8' } };
const TOP_MEDIUM_BORDER = { style: 'medium' as const, color: { rgb: '0F3D5E' } };

const BORDER_ALL = {
  top: THIN_BORDER,
  bottom: THIN_BORDER,
  left: THIN_BORDER,
  right: THIN_BORDER,
};

const STYLE_TITLE: CellStyle = {
  font: { name: 'Calibri', sz: 13, bold: true, color: { rgb: 'FFFFFF' } },
  fill: { patternType: 'solid', fgColor: { rgb: '0F3D5E' } },
  alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
};

const STYLE_SUBTITLE: CellStyle = {
  font: { name: 'Calibri', sz: 10, italic: false, color: { rgb: '334155' } },
  fill: { patternType: 'solid', fgColor: { rgb: 'F1F5F9' } },
  alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
  border: { bottom: TOP_MEDIUM_BORDER },
};

const STYLE_SECTION: CellStyle = {
  font: { name: 'Calibri', sz: 10.5, bold: true, color: { rgb: 'FFFFFF' } },
  fill: { patternType: 'solid', fgColor: { rgb: '0369A1' } },
  alignment: { horizontal: 'left', vertical: 'center' },
  border: BORDER_ALL,
};

const STYLE_TH: CellStyle = {
  font: { name: 'Calibri', sz: 9.5, bold: true, color: { rgb: '0F172A' } },
  fill: { patternType: 'solid', fgColor: { rgb: 'E2E8F0' } },
  alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
  border: {
    top: HEADER_BORDER,
    bottom: HEADER_BORDER,
    left: THIN_BORDER,
    right: THIN_BORDER,
  },
};

const STYLE_TH_LEFT: CellStyle = {
  ...STYLE_TH,
  alignment: { horizontal: 'left', vertical: 'center', wrapText: true },
};

const STYLE_TIME: CellStyle = {
  font: { name: 'Consolas', sz: 9, color: { rgb: '475569' } },
  fill: { patternType: 'solid', fgColor: { rgb: 'F8FAFC' } },
  alignment: { horizontal: 'center', vertical: 'center' },
  border: BORDER_ALL,
};

const STYLE_NO: CellStyle = {
  font: { name: 'Calibri', sz: 9, bold: true, color: { rgb: '334155' } },
  fill: { patternType: 'solid', fgColor: { rgb: 'F8FAFC' } },
  alignment: { horizontal: 'center', vertical: 'center' },
  border: BORDER_ALL,
};

const STYLE_CELL_EVEN: CellStyle = {
  font: { name: 'Calibri', sz: 9.5, color: { rgb: '0F172A' } },
  fill: { patternType: 'solid', fgColor: { rgb: 'FFFFFF' } },
  alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
  border: BORDER_ALL,
};

const STYLE_CELL_ODD: CellStyle = {
  ...STYLE_CELL_EVEN,
  fill: { patternType: 'solid', fgColor: { rgb: 'F8FAFC' } },
};

const STYLE_CELL_LEFT_EVEN: CellStyle = {
  ...STYLE_CELL_EVEN,
  alignment: { horizontal: 'left', vertical: 'center', wrapText: true },
};

const STYLE_CELL_LEFT_ODD: CellStyle = {
  ...STYLE_CELL_ODD,
  alignment: { horizontal: 'left', vertical: 'center', wrapText: true },
};

const STYLE_CELL_EMPTY: CellStyle = {
  font: { name: 'Calibri', sz: 9, color: { rgb: 'CBD5E1' } },
  fill: { patternType: 'solid', fgColor: { rgb: 'FFFFFF' } },
  alignment: { horizontal: 'center', vertical: 'center' },
  border: BORDER_ALL,
};

const STYLE_CELL_HIGHLIGHT: CellStyle = {
  font: { name: 'Calibri', sz: 9.5, bold: true, color: { rgb: '0C4A6E' } },
  fill: { patternType: 'solid', fgColor: { rgb: 'DBEAFE' } },
  alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
  border: {
    top: { style: 'thin', color: { rgb: '38BDF8' } },
    bottom: { style: 'thin', color: { rgb: '38BDF8' } },
    left: { style: 'thin', color: { rgb: '38BDF8' } },
    right: { style: 'thin', color: { rgb: '38BDF8' } },
  },
};

const STYLE_CELL_ACTIVITY: CellStyle = {
  font: { name: 'Calibri', sz: 9, bold: true, color: { rgb: '92400E' } },
  fill: { patternType: 'solid', fgColor: { rgb: 'FEF3C7' } },
  alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
  border: BORDER_ALL,
};

const STYLE_BREAK: CellStyle = {
  font: { name: 'Calibri', sz: 9, bold: true, color: { rgb: '78350F' } },
  fill: { patternType: 'solid', fgColor: { rgb: 'FEF3C7' } },
  alignment: { horizontal: 'center', vertical: 'center' },
  border: BORDER_ALL,
};

const STYLE_TOTAL: CellStyle = {
  font: { name: 'Calibri', sz: 9.5, bold: true, color: { rgb: '0F3D5E' } },
  fill: { patternType: 'solid', fgColor: { rgb: 'E2E8F0' } },
  alignment: { horizontal: 'center', vertical: 'center' },
  border: {
    top: TOP_MEDIUM_BORDER,
    bottom: HEADER_BORDER,
    left: THIN_BORDER,
    right: THIN_BORDER,
  },
};

const STYLE_SIG_MUTED: CellStyle = {
  font: { name: 'Calibri', sz: 9.5, color: { rgb: '475569' } },
  alignment: { horizontal: 'center', vertical: 'center' },
};

const STYLE_SIG_BOLD: CellStyle = {
  font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: '0F172A' } },
  alignment: { horizontal: 'center', vertical: 'center' },
};

const STYLE_SIG_UNDERLINE: CellStyle = {
  font: { name: 'Calibri', sz: 10, bold: true, underline: true, color: { rgb: '0F172A' } },
  alignment: { horizontal: 'center', vertical: 'center' },
};

// ============================================================
// HELPERS
// ============================================================

function sanitizeSheetName(raw: string, used: Set<string>): string {
  const cleaned =
    raw
      .replace(/[\\/?*[\]:]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 31) || 'Jadwal';

  let candidate = cleaned;
  let suffix = 2;
  while (used.has(candidate)) {
    const tag = ` (${suffix})`;
    candidate = `${cleaned.slice(0, Math.max(1, 31 - tag.length))}${tag}`;
    suffix++;
  }
  used.add(candidate);
  return candidate;
}

function sanitizeFilenamePart(raw: string): string {
  return raw
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 42);
}

function getShortTeacherName(fullName?: string): string {
  const cleaned = (fullName || '').trim();
  if (!cleaned) return '';
  const stripped = cleaned.replace(
    /^(Bapak|Ibu|Pak|Bu|Ust\.|Ustadz|Ustadzah|Drs\.|Dra\.|Dr\.)\s+/i,
    '',
  );
  return stripped.split(/[\s,]+/)[0] || cleaned;
}

function setStyledCell(
  ws: WorkSheet,
  XLSX: typeof import('xlsx-js-style'),
  r: number,
  c: number,
  value: string | number,
  style: CellStyle,
): void {
  const addr = XLSX.utils.encode_cell({ r, c });
  ws[addr] = {
    v: value,
    t: typeof value === 'number' ? 'n' : 's',
    s: style,
  };
}

function fillMergedBanner(
  ws: WorkSheet,
  XLSX: typeof import('xlsx-js-style'),
  merges: Array<{ s: { r: number; c: number }; e: { r: number; c: number } }>,
  rowIdx: number,
  colStart: number,
  colEnd: number,
  text: string,
  style: CellStyle,
): void {
  for (let c = colStart; c <= colEnd; c++) {
    setStyledCell(ws, XLSX, rowIdx, c, c === colStart ? text : '', style);
  }
  if (colEnd > colStart) {
    merges.push({ s: { r: rowIdx, c: colStart }, e: { r: rowIdx, c: colEnd } });
  }
}

function finalizeSheet(
  ws: WorkSheet,
  XLSX: typeof import('xlsx-js-style'),
  totalRows: number,
  totalCols: number,
  colWidths: number[],
  rowHeights: Record<number, number>,
  merges: Array<{ s: { r: number; c: number }; e: { r: number; c: number } }>,
): void {
  ws['!ref'] = XLSX.utils.encode_range({
    s: { r: 0, c: 0 },
    e: { r: Math.max(0, totalRows - 1), c: Math.max(0, totalCols - 1) },
  });
  ws['!cols'] = colWidths.map((wch) => ({ wch }));
  ws['!merges'] = merges;
  ws['!rows'] = Array.from({ length: totalRows }, (_, idx) =>
    rowHeights[idx] ? { hpt: rowHeights[idx] } : { hpt: 20 },
  );
}

function appendDualSignature(
  ws: WorkSheet,
  XLSX: typeof import('xlsx-js-style'),
  merges: Array<{ s: { r: number; c: number }; e: { r: number; c: number } }>,
  rowHeights: Record<number, number>,
  startRow: number,
  totalCols: number,
  school: SchoolProfile,
  config: SchoolTimetableConfig,
): number {
  const half = Math.max(1, Math.floor(totalCols / 2));
  const leftEnd = Math.max(0, half - 1);
  const rightStart = Math.min(totalCols - 1, half);
  const rightEnd = totalCols - 1;

  const dateLine = `${config.meta.regency || 'Kabupaten/Kota'}, ${config.meta.scheduleDate || school.reportDate || '....................'}`;
  let r = startRow + 1;

  fillMergedBanner(ws, XLSX, merges, r, 0, leftEnd, 'Mengetahui,', STYLE_SIG_MUTED);
  fillMergedBanner(ws, XLSX, merges, r, rightStart, rightEnd, dateLine, STYLE_SIG_MUTED);
  rowHeights[r] = 18;
  r++;

  fillMergedBanner(
    ws,
    XLSX,
    merges,
    r,
    0,
    leftEnd,
    `Kepala ${school.schoolName}`,
    STYLE_SIG_BOLD,
  );
  fillMergedBanner(ws, XLSX, merges, r, rightStart, rightEnd, 'Waka Kurikulum', STYLE_SIG_BOLD);
  rowHeights[r] = 18;
  r += 3; // signature gap

  fillMergedBanner(
    ws,
    XLSX,
    merges,
    r,
    0,
    leftEnd,
    school.headmasterName || '........................................',
    STYLE_SIG_UNDERLINE,
  );
  fillMergedBanner(
    ws,
    XLSX,
    merges,
    r,
    rightStart,
    rightEnd,
    config.meta.wakaKurikulumName || '........................................',
    STYLE_SIG_UNDERLINE,
  );
  rowHeights[r] = 18;
  r++;

  fillMergedBanner(
    ws,
    XLSX,
    merges,
    r,
    0,
    leftEnd,
    `NIP. ${school.headmasterNip || '-'}`,
    STYLE_SIG_MUTED,
  );
  fillMergedBanner(
    ws,
    XLSX,
    merges,
    r,
    rightStart,
    rightEnd,
    `NIP. ${config.meta.wakaKurikulumNip || '-'}`,
    STYLE_SIG_MUTED,
  );
  rowHeights[r] = 18;
  return r + 1;
}

// ============================================================
// SHEET BUILDERS
// ============================================================

function buildIndukSheet(
  XLSX: typeof import('xlsx-js-style'),
  params: StyledTimetableExcelParams,
  daysToExport: TimetableDay[],
): WorkSheet {
  const ws: WorkSheet = {};
  const merges: Array<{ s: { r: number; c: number }; e: { r: number; c: number } }> = [];
  const rowHeights: Record<number, number> = {};
  const subjectMap = new Map(params.subjects.map((s) => [s.id, s]));
  const totalCols = Math.max(4, 2 + params.rombels.length);
  const displayMode = params.cellDisplayMode || 'code';
  const focusUid =
    params.targetTeacherUid && params.targetTeacherUid !== 'ALL' ? params.targetTeacherUid : '';

  let r = 0;
  fillMergedBanner(
    ws,
    XLSX,
    merges,
    r,
    0,
    totalCols - 1,
    `JADWAL PELAJARAN INDUK — ${(params.school.schoolName || 'SEKOLAH').toUpperCase()}`,
    STYLE_TITLE,
  );
  rowHeights[r++] = 28;

  const loc = [params.config.meta.district, params.config.meta.regency].filter(Boolean).join(', ');
  fillMergedBanner(
    ws,
    XLSX,
    merges,
    r,
    0,
    totalCols - 1,
    `Tahun Pelajaran ${params.config.academicYear}  ·  Semester ${params.config.semester}${loc ? `  ·  ${loc}` : ''}`,
    STYLE_SUBTITLE,
  );
  rowHeights[r++] = 21;
  r++; // spacer

  for (const day of daysToExport) {
    const dayPeriods = getEffectiveTimetablePeriods(params.config, day);
    const hasCustom = Boolean(params.config.dayPeriodOverrides?.[day]?.length);

    fillMergedBanner(
      ws,
      XLSX,
      merges,
      r,
      0,
      totalCols - 1,
      `HARI ${getTimetableDayLabel(day).toUpperCase()}${hasCustom ? '  (JAM KHUSUS)' : ''}`,
      STYLE_SECTION,
    );
    rowHeights[r++] = 22;

    setStyledCell(ws, XLSX, r, 0, 'No', STYLE_TH);
    setStyledCell(ws, XLSX, r, 1, 'Waktu', STYLE_TH);
    params.rombels.forEach((rombel, idx) => {
      setStyledCell(ws, XLSX, r, 2 + idx, `Kelas ${rombel}`, STYLE_TH);
    });
    rowHeights[r++] = 22;

    dayPeriods.forEach((p, rowIdx) => {
      const timeRange = `${p.startTime}–${p.endTime}`;
      setStyledCell(ws, XLSX, r, 0, p.periodNo, STYLE_NO);
      setStyledCell(ws, XLSX, r, 1, timeRange, STYLE_TIME);

      if (p.isBreak) {
        fillMergedBanner(
          ws,
          XLSX,
          merges,
          r,
          2,
          totalCols - 1,
          (p.label || 'ISTIRAHAT').toUpperCase(),
          STYLE_BREAK,
        );
        rowHeights[r++] = 20;
        return;
      }

      const isOdd = rowIdx % 2 === 1;
      params.rombels.forEach((rombel, idx) => {
        const key = buildTimetableCellKey(day, p.periodNo, rombel);
        const entry = params.config.cells[key];
        const code = formatCompactTimetableCode(entry, params.subjectCodeMap, params.teacherCodeMap);

        if (!entry) {
          setStyledCell(ws, XLSX, r, 2 + idx, '·', STYLE_CELL_EMPTY);
          return;
        }
        if (entry.kind === 'activity') {
          setStyledCell(ws, XLSX, r, 2 + idx, entry.activityLabel || 'KEGIATAN', STYLE_CELL_ACTIVITY);
          return;
        }
        const sub = entry.subjectId ? subjectMap.get(entry.subjectId) : undefined;
        const isHighlighted = Boolean(focusUid && entry.teacherUid === focusUid);
        const cellVal =
          displayMode === 'label'
            ? `${sub?.shortName || sub?.code || entry.subjectId || ''}\n${getShortTeacherName(entry.teacherName)}`
            : code || '-';
        const cellStyle = isHighlighted
          ? STYLE_CELL_HIGHLIGHT
          : isOdd
            ? STYLE_CELL_ODD
            : STYLE_CELL_EVEN;
        setStyledCell(ws, XLSX, r, 2 + idx, cellVal, cellStyle);
      });

      rowHeights[r++] = displayMode === 'label' ? 30 : 21;
    });

    r++; // blank row between days
  }

  r = appendDualSignature(ws, XLSX, merges, rowHeights, r, totalCols, params.school, params.config);

  const colWidthPerRombel = displayMode === 'label' ? 16 : 10.5;
  const colWidths = [5.5, 13.5, ...params.rombels.map(() => colWidthPerRombel)];
  finalizeSheet(ws, XLSX, r, totalCols, colWidths, rowHeights, merges);
  return ws;
}

function buildSingleClassWeeklySheet(
  XLSX: typeof import('xlsx-js-style'),
  params: StyledTimetableExcelParams,
  rombel: RombelId,
): WorkSheet {
  const ws: WorkSheet = {};
  const merges: Array<{ s: { r: number; c: number }; e: { r: number; c: number } }> = [];
  const rowHeights: Record<number, number> = {};
  const activeDays = params.config.activeDays;
  const totalCols = 2 + activeDays.length;
  const byDay = buildClassScheduleView({
    config: params.config,
    rombel,
    subjects: params.subjects,
    subjectCodeMap: params.subjectCodeMap,
    teacherCodeMap: params.teacherCodeMap,
  });
  const homeroom =
    params.school.classProfiles?.[rombel]?.homeroomTeacher ||
    params.school.homeroomTeachers?.[rombel] ||
    '-';

  // Union of periodNos across active days (ordered by default config + extras)
  const basePeriods = params.config.periods.filter((p) => p.isActive !== false);
  const periodOrder = basePeriods.map((p) => p.periodNo);
  for (const d of activeDays) {
    for (const slot of byDay[d] || []) {
      if (!periodOrder.includes(slot.periodNo)) periodOrder.push(slot.periodNo);
    }
  }

  let r = 0;
  fillMergedBanner(
    ws,
    XLSX,
    merges,
    r,
    0,
    totalCols - 1,
    `JADWAL PELAJARAN KELAS ${rombel} — ${(params.school.schoolName || 'SEKOLAH').toUpperCase()}`,
    STYLE_TITLE,
  );
  rowHeights[r++] = 28;

  fillMergedBanner(
    ws,
    XLSX,
    merges,
    r,
    0,
    totalCols - 1,
    `Tahun Pelajaran ${params.config.academicYear}  ·  Semester ${params.config.semester}  ·  Wali Kelas: ${homeroom}`,
    STYLE_SUBTITLE,
  );
  rowHeights[r++] = 21;
  r++;

  setStyledCell(ws, XLSX, r, 0, 'Jam', STYLE_TH);
  setStyledCell(ws, XLSX, r, 1, 'Waktu', STYLE_TH);
  activeDays.forEach((day, idx) => {
    setStyledCell(ws, XLSX, r, 2 + idx, getTimetableDayLabel(day), STYLE_TH);
  });
  rowHeights[r++] = 23;

  periodOrder.forEach((pNo, rowIdx) => {
    const defaultSlot = basePeriods.find((p) => p.periodNo === pNo);
    const sampleDaySlot = activeDays
      .map((d) => (byDay[d] || []).find((s) => s.periodNo === pNo))
      .find(Boolean);
    const timeRange = defaultSlot
      ? `${defaultSlot.startTime}–${defaultSlot.endTime}`
      : sampleDaySlot?.timeRange || '-';
    const allBreak = activeDays.every((d) => {
      const s = (byDay[d] || []).find((row) => row.periodNo === pNo);
      return !s || s.isBreak;
    });

    setStyledCell(ws, XLSX, r, 0, pNo, STYLE_NO);
    setStyledCell(ws, XLSX, r, 1, timeRange, STYLE_TIME);

    if (allBreak) {
      fillMergedBanner(
        ws,
        XLSX,
        merges,
        r,
        2,
        totalCols - 1,
        (defaultSlot?.label || sampleDaySlot?.breakLabel || 'ISTIRAHAT').toUpperCase(),
        STYLE_BREAK,
      );
      rowHeights[r++] = 20;
      return;
    }

    const isOdd = rowIdx % 2 === 1;
    activeDays.forEach((day, idx) => {
      const slot = (byDay[day] || []).find((s) => s.periodNo === pNo);
      if (!slot || slot.kind === 'empty') {
        setStyledCell(ws, XLSX, r, 2 + idx, '·', STYLE_CELL_EMPTY);
      } else if (slot.isBreak || slot.kind === 'activity') {
        setStyledCell(
          ws,
          XLSX,
          r,
          2 + idx,
          (slot.breakLabel || slot.subjectName || 'KEGIATAN').toUpperCase(),
          STYLE_CELL_ACTIVITY,
        );
      } else {
        const text =
          slot.teacherName && slot.teacherName !== '-'
            ? `${slot.subjectName}\n(${getShortTeacherName(slot.teacherName)})`
            : slot.subjectName;
        setStyledCell(ws, XLSX, r, 2 + idx, text, isOdd ? STYLE_CELL_ODD : STYLE_CELL_EVEN);
      }
    });
    rowHeights[r++] = 32;
  });

  r = appendDualSignature(ws, XLSX, merges, rowHeights, r + 1, totalCols, params.school, params.config);

  const colWidths = [6, 13.5, ...activeDays.map(() => 22)];
  finalizeSheet(ws, XLSX, r, totalCols, colWidths, rowHeights, merges);
  return ws;
}

function buildTeacherWeeklySheet(
  XLSX: typeof import('xlsx-js-style'),
  params: StyledTimetableExcelParams,
  teachersToExport: ReadonlyArray<TimetableTeacherDirectoryItem>,
): WorkSheet {
  const ws: WorkSheet = {};
  const merges: Array<{ s: { r: number; c: number }; e: { r: number; c: number } }> = [];
  const rowHeights: Record<number, number> = {};
  const activeDays = params.config.activeDays;
  const totalCols = 2 + activeDays.length;
  const basePeriods = params.config.periods.filter((p) => p.isActive !== false);

  let r = 0;
  fillMergedBanner(
    ws,
    XLSX,
    merges,
    r,
    0,
    totalCols - 1,
    `JADWAL MENGAJAR GURU MINGGUAN — ${(params.school.schoolName || 'SEKOLAH').toUpperCase()}`,
    STYLE_TITLE,
  );
  rowHeights[r++] = 28;

  fillMergedBanner(
    ws,
    XLSX,
    merges,
    r,
    0,
    totalCols - 1,
    `Tahun Pelajaran ${params.config.academicYear}  ·  Semester ${params.config.semester}`,
    STYLE_SUBTITLE,
  );
  rowHeights[r++] = 21;
  r++;

  let renderedCount = 0;
  for (const t of teachersToExport) {
    const view = buildTeacherPersonalScheduleView({
      config: params.config,
      teacherUid: t.uid,
      teacherName: t.name,
      teacherCode: t.code,
      subjects: params.subjects,
      rombels: params.rombels,
      subjectCodeMap: params.subjectCodeMap,
    });
    if (teachersToExport.length > 1 && view.totalScheduledJp === 0 && view.totalAllocatedJp === 0) {
      continue;
    }
    renderedCount++;

    fillMergedBanner(
      ws,
      XLSX,
      merges,
      r,
      0,
      totalCols - 1,
      `[${t.code}] ${t.name.toUpperCase()}  ·  Total ${view.totalScheduledJp} JP/pekan (${view.activeDaysCount} hari aktif)`,
      STYLE_SECTION,
    );
    rowHeights[r++] = 22;

    setStyledCell(ws, XLSX, r, 0, 'Jam', STYLE_TH);
    setStyledCell(ws, XLSX, r, 1, 'Waktu', STYLE_TH);
    activeDays.forEach((d, idx) => {
      setStyledCell(ws, XLSX, r, 2 + idx, getTimetableDayLabel(d), STYLE_TH);
    });
    rowHeights[r++] = 22;

    basePeriods.forEach((p, rowIdx) => {
      const timeRange = `${p.startTime}–${p.endTime}`;
      setStyledCell(ws, XLSX, r, 0, p.periodNo, STYLE_NO);
      setStyledCell(ws, XLSX, r, 1, timeRange, STYLE_TIME);

      if (p.isBreak) {
        fillMergedBanner(
          ws,
          XLSX,
          merges,
          r,
          2,
          totalCols - 1,
          (p.label || 'ISTIRAHAT').toUpperCase(),
          STYLE_BREAK,
        );
        rowHeights[r++] = 19;
        return;
      }

      const isOdd = rowIdx % 2 === 1;
      activeDays.forEach((day, idx) => {
        const slot = (view.byDay[day] || []).find((s) => s.periodNo === p.periodNo);
        if (!slot || slot.subjectName === '-') {
          setStyledCell(ws, XLSX, r, 2 + idx, '·', STYLE_CELL_EMPTY);
        } else if (slot.isBreak) {
          setStyledCell(ws, XLSX, r, 2 + idx, slot.breakLabel || 'ISTIRAHAT', STYLE_BREAK);
        } else {
          const text = `${slot.subjectShortName || slot.subjectName}\nKelas ${slot.rombel}`;
          setStyledCell(
            ws,
            XLSX,
            r,
            2 + idx,
            text,
            slot.isConflict ? STYLE_CELL_ACTIVITY : isOdd ? STYLE_CELL_HIGHLIGHT : STYLE_CELL_HIGHLIGHT,
          );
        }
      });
      rowHeights[r++] = 30;
    });

    r++; // blank spacer between teachers
  }

  if (renderedCount === 0) {
    fillMergedBanner(
      ws,
      XLSX,
      merges,
      r,
      0,
      totalCols - 1,
      'Belum ada jadwal mengajar guru yang tercatat pada periode ini.',
      STYLE_CELL_EVEN,
    );
    rowHeights[r++] = 24;
  }

  r = appendDualSignature(ws, XLSX, merges, rowHeights, r, totalCols, params.school, params.config);

  const colWidths = [6, 13.5, ...activeDays.map(() => 20)];
  finalizeSheet(ws, XLSX, r, totalCols, colWidths, rowHeights, merges);
  return ws;
}

function buildPembagianSheet(
  XLSX: typeof import('xlsx-js-style'),
  params: StyledTimetableExcelParams,
): WorkSheet {
  const ws: WorkSheet = {};
  const merges: Array<{ s: { r: number; c: number }; e: { r: number; c: number } }> = [];
  const rowHeights: Record<number, number> = {};
  const subjectMap = new Map(params.subjects.map((s) => [s.id, s]));
  const totalCols = 4 + params.rombels.length;

  let r = 0;
  fillMergedBanner(
    ws,
    XLSX,
    merges,
    r,
    0,
    totalCols - 1,
    `PEMBAGIAN JAM MENGAJAR — ${(params.school.schoolName || 'SEKOLAH').toUpperCase()}`,
    STYLE_TITLE,
  );
  rowHeights[r++] = 28;
  fillMergedBanner(
    ws,
    XLSX,
    merges,
    r,
    0,
    totalCols - 1,
    `Tahun Pelajaran ${params.config.academicYear}  ·  Semester ${params.config.semester}`,
    STYLE_SUBTITLE,
  );
  rowHeights[r++] = 21;
  r++;

  setStyledCell(ws, XLSX, r, 0, 'Kode', STYLE_TH);
  setStyledCell(ws, XLSX, r, 1, 'Nama Guru', STYLE_TH_LEFT);
  setStyledCell(ws, XLSX, r, 2, 'Mata Pelajaran', STYLE_TH_LEFT);
  params.rombels.forEach((rombel, idx) => {
    setStyledCell(ws, XLSX, r, 3 + idx, rombel, STYLE_TH);
  });
  setStyledCell(ws, XLSX, r, totalCols - 1, 'Total JP', STYLE_TH);
  rowHeights[r++] = 22;

  const colTotals = params.rombels.map(() => 0);
  let grandTotal = 0;

  params.config.teacherLoads.forEach((row, idx) => {
    const sub = subjectMap.get(row.subjectId);
    const subLetter = params.subjectCodeMap[row.subjectId] || '?';
    const tCode = params.teacherCodeMap[row.teacherUid];
    const code = tCode ? `${subLetter}${tCode}` : subLetter;
    const isOdd = idx % 2 === 1;
    let rowSum = 0;

    setStyledCell(ws, XLSX, r, 0, code, STYLE_NO);
    setStyledCell(ws, XLSX, r, 1, row.teacherName, isOdd ? STYLE_CELL_LEFT_ODD : STYLE_CELL_LEFT_EVEN);
    setStyledCell(
      ws,
      XLSX,
      r,
      2,
      sub?.name || row.subjectId,
      isOdd ? STYLE_CELL_LEFT_ODD : STYLE_CELL_LEFT_EVEN,
    );
    params.rombels.forEach((rombel, cIdx) => {
      const val = row.hoursByRombel?.[rombel] || 0;
      rowSum += val;
      colTotals[cIdx] += val;
      setStyledCell(
        ws,
        XLSX,
        r,
        3 + cIdx,
        val > 0 ? val : '·',
        val > 0 ? (isOdd ? STYLE_CELL_ODD : STYLE_CELL_EVEN) : STYLE_CELL_EMPTY,
      );
    });
    grandTotal += rowSum;
    setStyledCell(ws, XLSX, r, totalCols - 1, rowSum, STYLE_CELL_HIGHLIGHT);
    rowHeights[r++] = 21;
  });

  // Grand total footer
  fillMergedBanner(ws, XLSX, merges, r, 0, 2, 'TOTAL JP TERBAGI / PEKAN', STYLE_TOTAL);
  colTotals.forEach((tot, cIdx) => {
    setStyledCell(ws, XLSX, r, 3 + cIdx, tot, STYLE_TOTAL);
  });
  setStyledCell(ws, XLSX, r, totalCols - 1, grandTotal, STYLE_TOTAL);
  rowHeights[r++] = 23;

  const colWidths = [8, 26, 28, ...params.rombels.map(() => 8.5), 11];
  finalizeSheet(ws, XLSX, r, totalCols, colWidths, rowHeights, merges);
  return ws;
}

function buildLegendSheet(
  XLSX: typeof import('xlsx-js-style'),
  params: StyledTimetableExcelParams,
): WorkSheet {
  const ws: WorkSheet = {};
  const merges: Array<{ s: { r: number; c: number }; e: { r: number; c: number } }> = [];
  const rowHeights: Record<number, number> = {};
  const activeSubjects = params.subjects.filter((s) => s.isActive !== false);
  const totalCols = 6;

  let r = 0;
  fillMergedBanner(
    ws,
    XLSX,
    merges,
    r,
    0,
    totalCols - 1,
    `LEGENDA KODE GURU & MATA PELAJARAN — ${(params.school.schoolName || 'SEKOLAH').toUpperCase()}`,
    STYLE_TITLE,
  );
  rowHeights[r++] = 28;
  fillMergedBanner(
    ws,
    XLSX,
    merges,
    r,
    0,
    totalCols - 1,
    `Tahun Pelajaran ${params.config.academicYear}  ·  Semester ${params.config.semester}`,
    STYLE_SUBTITLE,
  );
  rowHeights[r++] = 21;
  r++;

  setStyledCell(ws, XLSX, r, 0, 'Kode Guru', STYLE_TH);
  setStyledCell(ws, XLSX, r, 1, 'Nama Guru', STYLE_TH_LEFT);
  setStyledCell(ws, XLSX, r, 2, '', { fill: { patternType: 'solid', fgColor: { rgb: 'FFFFFF' } } });
  setStyledCell(ws, XLSX, r, 3, 'Kode Mapel', STYLE_TH);
  setStyledCell(ws, XLSX, r, 4, 'Mata Pelajaran', STYLE_TH_LEFT);
  setStyledCell(ws, XLSX, r, 5, 'Singkatan', STYLE_TH);
  rowHeights[r++] = 22;

  const maxLen = Math.max(params.teachers.length, activeSubjects.length);
  for (let i = 0; i < maxLen; i++) {
    const t = params.teachers[i];
    const s = activeSubjects[i];
    const isOdd = i % 2 === 1;
    if (t) {
      setStyledCell(ws, XLSX, r, 0, t.code, STYLE_NO);
      setStyledCell(ws, XLSX, r, 1, t.name, isOdd ? STYLE_CELL_LEFT_ODD : STYLE_CELL_LEFT_EVEN);
    }
    if (s) {
      setStyledCell(ws, XLSX, r, 3, params.subjectCodeMap[s.id] || '-', STYLE_NO);
      setStyledCell(ws, XLSX, r, 4, s.name, isOdd ? STYLE_CELL_LEFT_ODD : STYLE_CELL_LEFT_EVEN);
      setStyledCell(ws, XLSX, r, 5, s.code, isOdd ? STYLE_CELL_ODD : STYLE_CELL_EVEN);
    }
    rowHeights[r++] = 20;
  }

  finalizeSheet(ws, XLSX, r, totalCols, [11, 28, 3, 12, 32, 12], rowHeights, merges);
  return ws;
}

// ============================================================
// PUBLIC API: BUILD BYTES & DOWNLOAD STYLED EXCEL
// ============================================================

export async function buildStyledTimetableExcelBytes(
  params: StyledTimetableExcelParams,
): Promise<{ bytes: Uint8Array; filename: string; sheetNames: string[] }> {
  const { XLSX } = await import('./xlsxLibrary');
  const wb: WorkBook = XLSX.utils.book_new();
  const usedNames = new Set<string>();
  const mode = params.mode || 'full';

  if (mode === 'per_day') {
    const days =
      params.targetDay && params.targetDay !== 'ALL'
        ? params.config.activeDays.filter((d) => d === params.targetDay)
        : params.config.activeDays;
    const sheetName = sanitizeSheetName(
      days.length === 1 ? `Jadwal ${getTimetableDayLabel(days[0])}` : 'JADWAL INDUK',
      usedNames,
    );
    XLSX.utils.book_append_sheet(wb, buildIndukSheet(XLSX, params, days), sheetName);
    XLSX.utils.book_append_sheet(
      wb,
      buildLegendSheet(XLSX, params),
      sanitizeSheetName('KODE & LEGENDA', usedNames),
    );
  } else if (mode === 'per_class') {
    const targetRombels =
      params.targetRombel && params.targetRombel !== 'ALL'
        ? params.rombels.filter((r) => r === params.targetRombel)
        : params.rombels;
    for (const rombel of targetRombels) {
      const sheetName = sanitizeSheetName(`Kelas ${rombel}`, usedNames);
      XLSX.utils.book_append_sheet(
        wb,
        buildSingleClassWeeklySheet(XLSX, params, rombel),
        sheetName,
      );
    }
  } else if (mode === 'per_teacher') {
    const targetTeachers =
      params.targetTeacherUid && params.targetTeacherUid !== 'ALL'
        ? params.teachers.filter((t) => t.uid === params.targetTeacherUid)
        : params.teachers;
    XLSX.utils.book_append_sheet(
      wb,
      buildTeacherWeeklySheet(XLSX, params, targetTeachers),
      sanitizeSheetName('JADWAL GURU', usedNames),
    );
  } else {
    // Full styled school workbook
    XLSX.utils.book_append_sheet(
      wb,
      buildIndukSheet(XLSX, params, params.config.activeDays),
      sanitizeSheetName('JADWAL INDUK', usedNames),
    );
    for (const rombel of params.rombels) {
      XLSX.utils.book_append_sheet(
        wb,
        buildSingleClassWeeklySheet(XLSX, params, rombel),
        sanitizeSheetName(`Kelas ${rombel}`, usedNames),
      );
    }
    const targetTeachers =
      params.targetTeacherUid && params.targetTeacherUid !== 'ALL'
        ? params.teachers.filter((t) => t.uid === params.targetTeacherUid)
        : params.teachers;
    XLSX.utils.book_append_sheet(
      wb,
      buildTeacherWeeklySheet(XLSX, params, targetTeachers),
      sanitizeSheetName('JADWAL PER GURU', usedNames),
    );
    XLSX.utils.book_append_sheet(
      wb,
      buildPembagianSheet(XLSX, params),
      sanitizeSheetName('PEMBAGIAN JAM', usedNames),
    );
    XLSX.utils.book_append_sheet(
      wb,
      buildLegendSheet(XLSX, params),
      sanitizeSheetName('KODE & LEGENDA', usedNames),
    );
  }

  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  const bytes = new Uint8Array(out);

  const safeYear = sanitizeFilenamePart(params.config.academicYear.replace(/\//g, '-'));
  const scopeTag =
    mode === 'per_class' && params.targetRombel && params.targetRombel !== 'ALL'
      ? `Kelas_${sanitizeFilenamePart(params.targetRombel)}`
      : mode === 'per_class'
        ? 'Semua_Kelas'
        : mode === 'per_day' && params.targetDay && params.targetDay !== 'ALL'
          ? `Hari_${getTimetableDayLabel(params.targetDay)}`
          : mode === 'per_teacher' && params.targetTeacherUid && params.targetTeacherUid !== 'ALL'
            ? `Guru_${sanitizeFilenamePart(params.teachers.find((t) => t.uid === params.targetTeacherUid)?.name || 'Guru')}`
            : mode === 'per_teacher'
              ? 'Semua_Guru'
              : 'Lengkap_Sekolah';

  const filename = `Jadwal_Pelajaran_${scopeTag}_${safeYear}_Sem${params.config.semester}.xlsx`;
  return { bytes, filename, sheetNames: [...wb.SheetNames] };
}

export async function downloadStyledTimetableExcel(
  params: StyledTimetableExcelParams,
): Promise<{ filename: string; sheetNames: string[] }> {
  const { bytes, filename, sheetNames } = await buildStyledTimetableExcelBytes(params);
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
  return { filename, sheetNames };
}
