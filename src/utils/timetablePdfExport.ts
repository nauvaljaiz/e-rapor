import { jsPDF } from 'jspdf';
import autoTable, { type RowInput } from 'jspdf-autotable';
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

export type TimetablePdfMode = 'per_day' | 'per_class' | 'per_teacher';

export interface TimetablePdfExportParams {
  config: SchoolTimetableConfig;
  school: SchoolProfile;
  subjects: ReadonlyArray<SubjectInfo>;
  rombels: ReadonlyArray<RombelId>;
  teachers: ReadonlyArray<TimetableTeacherDirectoryItem>;
  subjectCodeMap: Record<string, string>;
  teacherCodeMap: Record<string, number>;
  mode: TimetablePdfMode;
  targetDay?: TimetableDay | 'ALL';
  targetRombel?: RombelId | 'ALL';
  targetTeacherUid?: string; // '' | 'ALL' | specific teacherUid
  cellDisplayMode?: 'code' | 'label';
  highlightTeacherUid?: string;
  includeLegend?: boolean;
}

const COLOR_NAVY: [number, number, number] = [15, 61, 94];
const COLOR_SKY_DARK: [number, number, number] = [3, 105, 161];
const COLOR_SLATE_900: [number, number, number] = [15, 23, 42];
const COLOR_SLATE_600: [number, number, number] = [71, 85, 105];
const COLOR_SLATE_200: [number, number, number] = [226, 232, 240];
const COLOR_SLATE_100: [number, number, number] = [241, 245, 249];
const COLOR_SLATE_50: [number, number, number] = [248, 250, 252];
const COLOR_AMBER_BG: [number, number, number] = [254, 243, 199];
const COLOR_AMBER_TXT: [number, number, number] = [146, 64, 14];
const COLOR_SKY_BG: [number, number, number] = [219, 234, 254];
const COLOR_SKY_TXT: [number, number, number] = [12, 74, 110];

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

function drawDocumentHeader(
  doc: jsPDF,
  school: SchoolProfile,
  config: SchoolTimetableConfig,
  title: string,
  subtitle: string,
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 12;
  let y = 12;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...COLOR_SKY_DARK);
  doc.text((school.schoolName || 'SEKOLAH DASAR').toUpperCase(), pageWidth / 2, y, {
    align: 'center',
  });
  y += 5;

  doc.setFontSize(12.5);
  doc.setTextColor(...COLOR_SLATE_900);
  doc.text(title.toUpperCase(), pageWidth / 2, y, { align: 'center' });
  y += 4.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...COLOR_SLATE_600);
  const loc = [config.meta.district, config.meta.regency].filter(Boolean).join(', ');
  const metaLine = [
    `Tahun Pelajaran ${config.academicYear}`,
    `Semester ${config.semester}`,
    subtitle,
    loc,
  ]
    .filter(Boolean)
    .join('  ·  ');
  doc.text(metaLine, pageWidth / 2, y, { align: 'center' });
  y += 3;

  doc.setDrawColor(...COLOR_NAVY);
  doc.setLineWidth(0.6);
  doc.line(marginX, y, pageWidth - marginX, y);
  doc.setTextColor(...COLOR_SLATE_900);

  return y + 4.5;
}

function drawDualSignature(
  doc: jsPDF,
  school: SchoolProfile,
  config: SchoolTimetableConfig,
  startY: number,
): void {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  let y = startY + 6;
  if (y + 30 > pageHeight - 8) {
    doc.addPage();
    y = 18;
  }

  const leftCenter = pageWidth * 0.25;
  const rightCenter = pageWidth * 0.75;
  const dateLine = `${config.meta.regency || 'Kabupaten/Kota'}, ${config.meta.scheduleDate || school.reportDate || '....................'}`;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...COLOR_SLATE_600);
  doc.text('Mengetahui,', leftCenter, y, { align: 'center' });
  doc.text(dateLine, rightCenter, y, { align: 'center' });
  y += 4.2;

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...COLOR_SLATE_900);
  doc.text(`Kepala ${school.schoolName}`, leftCenter, y, { align: 'center' });
  doc.text('Waka Kurikulum', rightCenter, y, { align: 'center' });
  y += 16;

  doc.setFont('helvetica', 'bold');
  const headName = school.headmasterName || '........................................';
  const wakaName = config.meta.wakaKurikulumName || '........................................';
  doc.text(headName, leftCenter, y, { align: 'center' });
  doc.text(wakaName, rightCenter, y, { align: 'center' });

  // Clean underline beneath names
  const headW = Math.min(62, doc.getTextWidth(headName));
  const wakaW = Math.min(62, doc.getTextWidth(wakaName));
  doc.setDrawColor(...COLOR_SLATE_900);
  doc.setLineWidth(0.25);
  doc.line(leftCenter - headW / 2, y + 1, leftCenter + headW / 2, y + 1);
  doc.line(rightCenter - wakaW / 2, y + 1, rightCenter + wakaW / 2, y + 1);
  y += 4.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...COLOR_SLATE_600);
  doc.text(`NIP. ${school.headmasterNip || '-'}`, leftCenter, y, { align: 'center' });
  doc.text(`NIP. ${config.meta.wakaKurikulumNip || '-'}`, rightCenter, y, { align: 'center' });
}

function getLastTableY(doc: jsPDF, fallbackY: number): number {
  const withAuto = doc as jsPDF & { lastAutoTable?: { finalY?: number } };
  return withAuto.lastAutoTable?.finalY ?? fallbackY;
}

function renderPerDayPages(doc: jsPDF, params: TimetablePdfExportParams): void {
  const { config, school, subjects, rombels, teachers, subjectCodeMap, teacherCodeMap } = params;
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const displayMode = params.cellDisplayMode || 'code';
  const days =
    params.targetDay && params.targetDay !== 'ALL'
      ? config.activeDays.filter((d) => d === params.targetDay)
      : config.activeDays;
  const focusUid = params.highlightTeacherUid || '';
  const focusTeacher = teachers.find((t) => t.uid === focusUid);

  days.forEach((day, pageIdx) => {
    if (pageIdx > 0) doc.addPage();
    const dayLabel = getTimetableDayLabel(day);
    const hasCustom = Boolean(config.dayPeriodOverrides?.[day]?.length);
    const startY = drawDocumentHeader(
      doc,
      school,
      config,
      `Jadwal Pelajaran Induk — Hari ${dayLabel}`,
      [
        `${rombels.length} Kelas`,
        hasCustom ? 'Jam Khusus' : '',
        focusTeacher ? `Sorotan: [${focusTeacher.code}] ${focusTeacher.name}` : '',
      ]
        .filter(Boolean)
        .join(' · '),
    );

    const dayPeriods = getEffectiveTimetablePeriods(config, day);
    const head = [['No', 'Waktu', ...rombels.map((r) => r)]];
    const body: RowInput[] = dayPeriods.map((p) => {
      const timeRange = `${p.startTime}–${p.endTime}`;
      if (p.isBreak) {
        return [
          { content: String(p.periodNo), styles: { fillColor: COLOR_AMBER_BG, textColor: COLOR_AMBER_TXT, fontStyle: 'bold' } },
          { content: timeRange, styles: { fillColor: COLOR_AMBER_BG, textColor: COLOR_AMBER_TXT, fontStyle: 'bold' } },
          {
            content: (p.label || 'ISTIRAHAT').toUpperCase(),
            colSpan: rombels.length,
            styles: {
              fillColor: COLOR_AMBER_BG,
              textColor: COLOR_AMBER_TXT,
              fontStyle: 'bold',
              halign: 'center',
            },
          },
        ];
      }

      const cells = rombels.map((r) => {
        const entry = config.cells[buildTimetableCellKey(day, p.periodNo, r)];
        if (!entry) return { content: '·', styles: { textColor: [180, 190, 204] as [number, number, number] } };
        if (entry.kind === 'activity') {
          return {
            content: entry.activityLabel || 'KEGIATAN',
            styles: { fillColor: COLOR_AMBER_BG, textColor: COLOR_AMBER_TXT, fontStyle: 'bold' as const, fontSize: 6.8 },
          };
        }
        const code = formatCompactTimetableCode(entry, subjectCodeMap, teacherCodeMap);
        const sub = entry.subjectId ? subjectMap.get(entry.subjectId) : undefined;
        const isHighlighted = Boolean(focusUid && entry.teacherUid === focusUid);
        const text =
          displayMode === 'label'
            ? `${sub?.shortName || sub?.code || entry.subjectId || ''}\n${getShortTeacherName(entry.teacherName)}`
            : code || '-';
        return {
          content: text,
          styles: isHighlighted
            ? { fillColor: COLOR_SKY_BG, textColor: COLOR_SKY_TXT, fontStyle: 'bold' as const }
            : { fontStyle: displayMode === 'code' ? ('bold' as const) : ('normal' as const) },
        };
      });

      return [
        { content: String(p.periodNo), styles: { fillColor: COLOR_SLATE_50, fontStyle: 'bold' } },
        { content: timeRange, styles: { fillColor: COLOR_SLATE_50, textColor: COLOR_SLATE_600 } },
        ...cells,
      ];
    });

    autoTable(doc, {
      startY,
      head,
      body,
      theme: 'grid',
      margin: { left: 12, right: 12 },
      styles: {
        font: 'helvetica',
        fontSize: displayMode === 'label' ? 6.8 : 7.8,
        cellPadding: displayMode === 'label' ? 1.8 : 2.1,
        halign: 'center',
        valign: 'middle',
        lineColor: COLOR_SLATE_200,
        lineWidth: 0.2,
        textColor: COLOR_SLATE_900,
      },
      headStyles: {
        fillColor: COLOR_NAVY,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 7.8,
      },
      columnStyles: {
        0: { cellWidth: 9 },
        1: { cellWidth: 22 },
      },
    });

    drawDualSignature(doc, school, config, getLastTableY(doc, startY + 90));
  });

  // Optional clean Legenda page when exporting Code mode with legend enabled
  if (params.includeLegend !== false && displayMode === 'code') {
    doc.addPage();
    const startY = drawDocumentHeader(
      doc,
      school,
      config,
      'Legenda Kode Guru & Mata Pelajaran',
      `${teachers.length} Guru · ${subjects.filter((s) => s.isActive !== false).length} Mata Pelajaran`,
    );
    const activeSubjects = subjects.filter((s) => s.isActive !== false);
    const maxLen = Math.max(teachers.length, activeSubjects.length);
    const legendBody: RowInput[] = [];
    for (let i = 0; i < maxLen; i++) {
      const t = teachers[i];
      const s = activeSubjects[i];
      legendBody.push([
        t ? String(t.code) : '',
        t ? t.name : '',
        s ? subjectCodeMap[s.id] || '-' : '',
        s ? s.name : '',
        s ? s.code : '',
      ]);
    }

    autoTable(doc, {
      startY,
      head: [['Kode Guru', 'Nama Guru', 'Kode Mapel', 'Mata Pelajaran', 'Singkatan']],
      body: legendBody,
      theme: 'grid',
      margin: { left: 12, right: 12 },
      styles: {
        font: 'helvetica',
        fontSize: 8,
        cellPadding: 2.2,
        lineColor: COLOR_SLATE_200,
        lineWidth: 0.2,
        textColor: COLOR_SLATE_900,
      },
      headStyles: {
        fillColor: COLOR_NAVY,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      alternateRowStyles: { fillColor: COLOR_SLATE_50 },
      columnStyles: {
        0: { cellWidth: 22, halign: 'center', fontStyle: 'bold' },
        2: { cellWidth: 24, halign: 'center', fontStyle: 'bold' },
        4: { cellWidth: 26, halign: 'center' },
      },
    });
  }
}

function renderPerClassPages(doc: jsPDF, params: TimetablePdfExportParams): void {
  const { config, school, subjects, rombels, subjectCodeMap, teacherCodeMap } = params;
  const activeDays = config.activeDays;
  const targetRombels =
    params.targetRombel && params.targetRombel !== 'ALL'
      ? rombels.filter((r) => r === params.targetRombel)
      : rombels;
  const basePeriods = config.periods.filter((p) => p.isActive !== false);

  targetRombels.forEach((rombel, pageIdx) => {
    if (pageIdx > 0) doc.addPage();
    const homeroom =
      school.classProfiles?.[rombel]?.homeroomTeacher ||
      school.homeroomTeachers?.[rombel] ||
      '-';
    const byDay = buildClassScheduleView({
      config,
      rombel,
      subjects,
      subjectCodeMap,
      teacherCodeMap,
    });

    const periodOrder = basePeriods.map((p) => p.periodNo);
    for (const d of activeDays) {
      for (const s of byDay[d] || []) {
        if (!periodOrder.includes(s.periodNo)) periodOrder.push(s.periodNo);
      }
    }

    const startY = drawDocumentHeader(
      doc,
      school,
      config,
      `Jadwal Pelajaran Mingguan — Kelas ${rombel}`,
      `Wali Kelas: ${homeroom}`,
    );

    const head = [['Jam', 'Waktu', ...activeDays.map((d) => getTimetableDayLabel(d))]];
    const body: RowInput[] = periodOrder.map((pNo) => {
      const def = basePeriods.find((p) => p.periodNo === pNo);
      const sample = activeDays
        .map((d) => (byDay[d] || []).find((s) => s.periodNo === pNo))
        .find(Boolean);
      const timeRange = def ? `${def.startTime}–${def.endTime}` : sample?.timeRange || '-';
      const allBreak = activeDays.every((d) => {
        const s = (byDay[d] || []).find((row) => row.periodNo === pNo);
        return !s || s.isBreak;
      });

      if (allBreak) {
        return [
          { content: String(pNo), styles: { fillColor: COLOR_AMBER_BG, textColor: COLOR_AMBER_TXT, fontStyle: 'bold' } },
          { content: timeRange, styles: { fillColor: COLOR_AMBER_BG, textColor: COLOR_AMBER_TXT, fontStyle: 'bold' } },
          {
            content: (def?.label || sample?.breakLabel || 'ISTIRAHAT').toUpperCase(),
            colSpan: activeDays.length,
            styles: { fillColor: COLOR_AMBER_BG, textColor: COLOR_AMBER_TXT, fontStyle: 'bold', halign: 'center' },
          },
        ];
      }

      const dayCells = activeDays.map((d) => {
        const slot = (byDay[d] || []).find((s) => s.periodNo === pNo);
        if (!slot || slot.kind === 'empty') {
          return { content: '·', styles: { textColor: [180, 190, 204] as [number, number, number] } };
        }
        if (slot.isBreak || slot.kind === 'activity') {
          return {
            content: (slot.breakLabel || slot.subjectName || 'KEGIATAN').toUpperCase(),
            styles: { fillColor: COLOR_AMBER_BG, textColor: COLOR_AMBER_TXT, fontStyle: 'bold' as const },
          };
        }
        const label =
          slot.teacherName && slot.teacherName !== '-'
            ? `${slot.subjectName}\n${getShortTeacherName(slot.teacherName)}`
            : slot.subjectName;
        return { content: label, styles: { fontStyle: 'normal' as const } };
      });

      return [
        { content: String(pNo), styles: { fillColor: COLOR_SLATE_50, fontStyle: 'bold' } },
        { content: timeRange, styles: { fillColor: COLOR_SLATE_50, textColor: COLOR_SLATE_600 } },
        ...dayCells,
      ];
    });

    autoTable(doc, {
      startY,
      head,
      body,
      theme: 'grid',
      margin: { left: 12, right: 12 },
      styles: {
        font: 'helvetica',
        fontSize: 7.5,
        cellPadding: 2.2,
        halign: 'center',
        valign: 'middle',
        lineColor: COLOR_SLATE_200,
        lineWidth: 0.2,
        textColor: COLOR_SLATE_900,
      },
      headStyles: {
        fillColor: COLOR_NAVY,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8,
      },
      alternateRowStyles: { fillColor: COLOR_SLATE_50 },
      columnStyles: {
        0: { cellWidth: 10 },
        1: { cellWidth: 23 },
      },
    });

    drawDualSignature(doc, school, config, getLastTableY(doc, startY + 95));
  });
}

function renderPerTeacherPages(doc: jsPDF, params: TimetablePdfExportParams): void {
  const { config, school, subjects, rombels, teachers, subjectCodeMap } = params;
  const activeDays = config.activeDays;
  const basePeriods = config.periods.filter((p) => p.isActive !== false);

  const rawTargets =
    params.targetTeacherUid && params.targetTeacherUid !== 'ALL'
      ? teachers.filter((t) => t.uid === params.targetTeacherUid)
      : teachers;

  const pagesToRender = rawTargets
    .map((t) => ({
      teacher: t,
      view: buildTeacherPersonalScheduleView({
        config,
        teacherUid: t.uid,
        teacherName: t.name,
        teacherCode: t.code,
        subjects,
        rombels,
        subjectCodeMap,
      }),
    }))
    .filter(
      (item) =>
        rawTargets.length === 1 ||
        item.view.totalScheduledJp > 0 ||
        item.view.totalAllocatedJp > 0,
    );

  const effectivePages = pagesToRender.length > 0 ? pagesToRender : rawTargets.slice(0, 1).map((t) => ({
    teacher: t,
    view: buildTeacherPersonalScheduleView({
      config,
      teacherUid: t.uid,
      teacherName: t.name,
      teacherCode: t.code,
      subjects,
      rombels,
      subjectCodeMap,
    }),
  }));

  effectivePages.forEach(({ teacher, view }, pageIdx) => {
    if (pageIdx > 0) doc.addPage();
    const startY = drawDocumentHeader(
      doc,
      school,
      config,
      `Jadwal Mengajar Guru — ${teacher.name}`,
      `Kode Guru: ${teacher.code} · Total ${view.totalScheduledJp} JP/pekan · ${view.activeDaysCount} Hari Aktif`,
    );

    const head = [['Jam', 'Waktu', ...activeDays.map((d) => getTimetableDayLabel(d))]];
    const body: RowInput[] = basePeriods.map((p) => {
      const timeRange = `${p.startTime}–${p.endTime}`;
      if (p.isBreak) {
        return [
          { content: String(p.periodNo), styles: { fillColor: COLOR_AMBER_BG, textColor: COLOR_AMBER_TXT, fontStyle: 'bold' } },
          { content: timeRange, styles: { fillColor: COLOR_AMBER_BG, textColor: COLOR_AMBER_TXT, fontStyle: 'bold' } },
          {
            content: (p.label || 'ISTIRAHAT').toUpperCase(),
            colSpan: activeDays.length,
            styles: { fillColor: COLOR_AMBER_BG, textColor: COLOR_AMBER_TXT, fontStyle: 'bold', halign: 'center' },
          },
        ];
      }

      const dayCells = activeDays.map((d) => {
        const slot = (view.byDay[d] || []).find((s) => s.periodNo === p.periodNo);
        if (!slot || slot.subjectName === '-') {
          return { content: '·', styles: { textColor: [180, 190, 204] as [number, number, number] } };
        }
        if (slot.isBreak) {
          return {
            content: (slot.breakLabel || 'ISTIRAHAT').toUpperCase(),
            styles: { fillColor: COLOR_AMBER_BG, textColor: COLOR_AMBER_TXT, fontStyle: 'bold' as const },
          };
        }
        return {
          content: `${slot.subjectShortName || slot.subjectName}\nKelas ${slot.rombel}`,
          styles: {
            fillColor: COLOR_SKY_BG,
            textColor: COLOR_SKY_TXT,
            fontStyle: 'bold' as const,
          },
        };
      });

      return [
        { content: String(p.periodNo), styles: { fillColor: COLOR_SLATE_50, fontStyle: 'bold' } },
        { content: timeRange, styles: { fillColor: COLOR_SLATE_50, textColor: COLOR_SLATE_600 } },
        ...dayCells,
      ];
    });

    autoTable(doc, {
      startY,
      head,
      body,
      theme: 'grid',
      margin: { left: 12, right: 12 },
      styles: {
        font: 'helvetica',
        fontSize: 7.5,
        cellPadding: 2.2,
        halign: 'center',
        valign: 'middle',
        lineColor: COLOR_SLATE_200,
        lineWidth: 0.2,
        textColor: COLOR_SLATE_900,
      },
      headStyles: {
        fillColor: COLOR_NAVY,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8,
      },
      columnStyles: {
        0: { cellWidth: 10 },
        1: { cellWidth: 23 },
      },
    });

    // Compact subject summary strip below table
    let nextY = getLastTableY(doc, startY + 90) + 4;
    if (view.subjectSummary.length > 0) {
      const summaryText = view.subjectSummary
        .map((s) => `${s.subjectName} (${s.scheduledJp} JP)`)
        .join('  ·  ');
      doc.setFillColor(...COLOR_SLATE_100);
      doc.roundedRect(12, nextY, doc.internal.pageSize.getWidth() - 24, 7.5, 1.5, 1.5, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...COLOR_SLATE_900);
      doc.text(`Rincian Beban:  ${summaryText}`, 15, nextY + 4.8);
      nextY += 8;
    }

    drawDualSignature(doc, school, config, nextY);
  });
}

// ============================================================
// PUBLIC API
// ============================================================

export function buildTimetablePdfDocument(params: TimetablePdfExportParams): {
  doc: jsPDF;
  filename: string;
  pageCount: number;
} {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  if (params.mode === 'per_class') {
    renderPerClassPages(doc, params);
  } else if (params.mode === 'per_teacher') {
    renderPerTeacherPages(doc, params);
  } else {
    renderPerDayPages(doc, params);
  }

  const safeYear = sanitizeFilenamePart(params.config.academicYear.replace(/\//g, '-'));
  const scopeTag =
    params.mode === 'per_class' && params.targetRombel && params.targetRombel !== 'ALL'
      ? `Kelas_${sanitizeFilenamePart(params.targetRombel)}`
      : params.mode === 'per_class'
        ? 'Per_Kelas_Semua'
        : params.mode === 'per_teacher' && params.targetTeacherUid && params.targetTeacherUid !== 'ALL'
          ? `Guru_${sanitizeFilenamePart(params.teachers.find((t) => t.uid === params.targetTeacherUid)?.name || 'Guru')}`
          : params.mode === 'per_teacher'
            ? 'Per_Guru_Semua'
            : params.targetDay && params.targetDay !== 'ALL'
              ? `Hari_${getTimetableDayLabel(params.targetDay)}`
              : 'Induk_Semua_Hari';

  const filename = `Jadwal_Pelajaran_${scopeTag}_${safeYear}_Sem${params.config.semester}.pdf`;
  return {
    doc,
    filename,
    pageCount: doc.getNumberOfPages(),
  };
}

export function downloadTimetablePdf(params: TimetablePdfExportParams): {
  filename: string;
  pageCount: number;
} {
  const { doc, filename, pageCount } = buildTimetablePdfDocument(params);
  doc.save(filename);
  return { filename, pageCount };
}
