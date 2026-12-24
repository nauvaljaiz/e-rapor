import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  GradingConfig,
  RombelId,
  SchoolProfile,
  Semester,
  Student,
  StudentRaporNote,
  StudentSubjectGrade,
  SubjectInfo,
} from '../types/rapor';
import {
  calculateAttendance,
  computeGradeSummary,
  createEmptyGrade,
  getSubjectsForRombel,
  resolveSubjectForRombel,
} from './grading';

function renderStudentRaporPage(
  docPdf: jsPDF,
  student: Student,
  school: SchoolProfile,
  semester: Semester,
  config: GradingConfig,
  gradesMap: Record<string, StudentSubjectGrade>,
  note: StudentRaporNote | undefined,
  subjectsCatalog?: SubjectInfo[],
): void {
  const pageWidth = docPdf.internal.pageSize.getWidth();
  const marginX = 14;
  let cursorY = 14;

  // Kop / Header Rapor
  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(12);
  docPdf.text('LAPORAN HASIL BELAJAR (RAPOR) PESERTA DIDIK', pageWidth / 2, cursorY, {
    align: 'center',
  });
  cursorY += 5.5;
  docPdf.setFontSize(11);
  docPdf.text((school.schoolName || 'SEKOLAH DASAR').toUpperCase(), pageWidth / 2, cursorY, {
    align: 'center',
  });
  cursorY += 4.5;
  docPdf.setFont('helvetica', 'normal');
  docPdf.setFontSize(8.5);
  docPdf.setTextColor(71, 85, 105);
  const subParts = [
    school.npsn ? `NPSN: ${school.npsn}` : '',
    school.address || '',
  ].filter(Boolean);
  if (subParts.length > 0) {
    docPdf.text(subParts.join('  ·  '), pageWidth / 2, cursorY, {
      align: 'center',
    });
    cursorY += 3;
  } else {
    cursorY += 1;
  }
  docPdf.setDrawColor(15, 76, 129);
  docPdf.setLineWidth(0.6);
  docPdf.line(marginX, cursorY, pageWidth - marginX, cursorY);
  docPdf.setTextColor(15, 23, 42);
  cursorY += 6;

  // Identitas Siswa (2 kolom)
  docPdf.setFontSize(9);
  const leftColX = marginX;
  const rightColX = pageWidth / 2 + 6;
  const labelW = 28;

  const drawField = (x: number, y: number, label: string, val: string) => {
    docPdf.setFont('helvetica', 'normal');
    docPdf.text(label, x, y);
    docPdf.text(':', x + labelW, y);
    docPdf.setFont('helvetica', 'bold');
    docPdf.text(val, x + labelW + 3, y);
  };

  drawField(leftColX, cursorY, 'Nama Murid', student.name);
  drawField(rightColX, cursorY, 'Kelas / Rombel', `Kelas ${student.rombel}`);
  cursorY += 5;
  drawField(leftColX, cursorY, 'Nomor Induk', student.nis);
  drawField(rightColX, cursorY, 'Semester', semester === '1' ? '1 (Ganjil)' : '2 (Genap)');
  cursorY += 5;
  drawField(leftColX, cursorY, 'Jenis Kelamin', student.gender === 'L' ? 'Laki-laki' : 'Perempuan');
  drawField(rightColX, cursorY, 'Tahun Ajaran', school.academicYear);
  cursorY += 6;

  // Tabel Nilai Mata Pelajaran
  const subjects = getSubjectsForRombel(student.rombel, subjectsCatalog);
  let totalSakit = 0;
  let totalIjin = 0;
  let totalAlfa = 0;
  let attSampleCount = 0;

  const tableBody = subjects.map((subject, idx) => {
    const resolvedSubject = resolveSubjectForRombel(subject, student.rombel);
    const gradeKey = `${semester}_${student.rombel}_${resolvedSubject.id}_${student.id}`;
    const grade = gradesMap[gradeKey] || createEmptyGrade(student.id, student.rombel, resolvedSubject.id, semester);
    const summary = computeGradeSummary(student.name, resolvedSubject, grade, config);

    if (grade.attendance.sakit > 0 || grade.attendance.ijin > 0 || grade.attendance.alfa > 0 || attSampleCount === 0) {
      // Use primary attendance record (max or latest non-zero across subjects if per-mapel or homeroom)
      if (attSampleCount === 0 || grade.attendance.sakit + grade.attendance.ijin + grade.attendance.alfa > totalSakit + totalIjin + totalAlfa) {
        totalSakit = grade.attendance.sakit;
        totalIjin = grade.attendance.ijin;
        totalAlfa = grade.attendance.alfa;
      }
      attSampleCount++;
    }

    const methodTag = summary.gradingMethodMeta
      ? `Metode: ${summary.gradingMethodMeta.methodLabel} (v${summary.gradingMethodMeta.version})`
      : '';
    const subjectMetaLines = [
      resolvedSubject.name,
      resolvedSubject.teacherName ? `Guru: ${resolvedSubject.teacherName}` : '',
      methodTag,
    ].filter(Boolean);
    const subjectLabel = subjectMetaLines.join('\n');

    return [
      String(idx + 1),
      subjectLabel,
      summary.keaktifan !== null ? String(summary.keaktifan) : '-',
      summary.sikap !== null ? String(summary.sikap) : '-',
      summary.nilaiRapor !== null ? String(summary.nilaiRapor) : '-',
      summary.predikat.kode !== '-' ? `${summary.predikat.kode} (${summary.predikat.label})` : '-',
      summary.deskripsi,
    ];
  });

  autoTable(docPdf, {
    startY: cursorY,
    margin: { left: marginX, right: marginX },
    head: [['No', 'Mata Pelajaran', 'Aktif', 'Sikap', 'Akhir', 'Predikat', 'Capaian Kompetensi']],
    body: tableBody,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.8,
      cellPadding: 2,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.25,
      valign: 'middle',
    },
    headStyles: {
      fillColor: [15, 76, 129],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'center',
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 38, fontStyle: 'bold' },
      2: { cellWidth: 11, halign: 'center' },
      3: { cellWidth: 11, halign: 'center' },
      4: { cellWidth: 12, halign: 'center', fontStyle: 'bold' },
      5: { cellWidth: 23, halign: 'center' },
      6: { cellWidth: 'auto' },
    },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  cursorY = (docPdf as any).lastAutoTable.finalY + 5;

  // Ketidakhadiran & Ekstrakurikuler berdampingan
  const { hadir, nilaiKehadiran } = calculateAttendance(
    { sakit: totalSakit, ijin: totalIjin, alfa: totalAlfa },
    config,
  );

  const halfW = (pageWidth - marginX * 2 - 6) / 2;

  autoTable(docPdf, {
    startY: cursorY,
    margin: { left: marginX, right: pageWidth - marginX - halfW },
    head: [['Rekapitulasi Kehadiran', 'Jumlah']],
    body: [
      ['Sakit (S)', `${totalSakit} hari`],
      ['Ijin (I)', `${totalIjin} hari`],
      ['Tanpa Keterangan / Alfa (A)', `${totalAlfa} hari`],
      [`Hadir (${config.hariEfektif} Hari Efektif)`, `${hadir} hari (${nilaiKehadiran}%)`],
    ],
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2, lineColor: [203, 213, 225], lineWidth: 0.25 },
    headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const attEndY = (docPdf as any).lastAutoTable.finalY;

  autoTable(docPdf, {
    startY: cursorY,
    margin: { left: marginX + halfW + 6, right: marginX },
    head: [['Ekstrakurikuler & Catatan', 'Keterangan']],
    body: [
      ['Kegiatan Ekstrakurikuler', note?.ekstrakurikuler || '-'],
      ['Predikat Ekstrakurikuler', note?.predikatEkskul || '-'],
      ['Catatan Wali Kelas', note?.catatanWali || '-'],
    ],
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2, lineColor: [203, 213, 225], lineWidth: 0.25 },
    headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rightEndY = (docPdf as any).lastAutoTable.finalY;
  cursorY = Math.max(attEndY, rightEndY) + 9;

  // Pastikan tanda tangan muat di halaman
  if (cursorY > 258) {
    docPdf.addPage();
    cursorY = 20;
  }

  docPdf.setFont('helvetica', 'normal');
  docPdf.setFontSize(8.5);
  const sigY = cursorY;
  const col1 = marginX + 16;
  const col2 = pageWidth / 2;
  const col3 = pageWidth - marginX - 24;

  docPdf.text('Mengetahui,', col1, sigY, { align: 'center' });
  docPdf.text('Orang Tua / Wali Murid', col1, sigY + 4.5, { align: 'center' });
  docPdf.text('( ........................................ )', col1, sigY + 23, { align: 'center' });

  docPdf.text('Mengetahui,', col2, sigY, { align: 'center' });
  docPdf.text('Kepala Sekolah', col2, sigY + 4.5, { align: 'center' });
  docPdf.setFont('helvetica', 'bold');
  docPdf.text(school.headmasterName || '( ........................................ )', col2, sigY + 22, {
    align: 'center',
  });
  docPdf.setFont('helvetica', 'normal');
  if (school.headmasterNip) {
    docPdf.text(`NIP. ${school.headmasterNip}`, col2, sigY + 26, { align: 'center' });
  }

  docPdf.text(school.reportDate || '....................', col3, sigY, { align: 'center' });
  docPdf.text(`Wali Kelas ${student.rombel}`, col3, sigY + 4.5, { align: 'center' });
  docPdf.setFont('helvetica', 'bold');
  docPdf.text(school.homeroomTeachers[student.rombel] || `Wali Kelas ${student.rombel}`, col3, sigY + 22, {
    align: 'center',
  });
}

export function downloadStudentRaporPdf(
  student: Student,
  school: SchoolProfile,
  semester: Semester,
  config: GradingConfig,
  gradesMap: Record<string, StudentSubjectGrade>,
  note: StudentRaporNote | undefined,
  subjectsCatalog?: SubjectInfo[],
): string {
  const docPdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  renderStudentRaporPage(docPdf, student, school, semester, config, gradesMap, note, subjectsCatalog);
  const safeName = student.name.replace(/[^a-zA-Z0-9]+/g, '_');
  const filename = `Rapor_${student.rombel}_${safeName}_${student.nis}.pdf`;
  docPdf.save(filename);
  return filename;
}

export function downloadClassRaporPdf(
  rombel: RombelId,
  students: Student[],
  school: SchoolProfile,
  semester: Semester,
  config: GradingConfig,
  gradesMap: Record<string, StudentSubjectGrade>,
  notesMap: Record<string, StudentRaporNote>,
  subjectsCatalog?: SubjectInfo[],
): string {
  const docPdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  students.forEach((student, idx) => {
    if (idx > 0) docPdf.addPage();
    const note = notesMap[`${semester}_${student.id}`];
    renderStudentRaporPage(docPdf, student, school, semester, config, gradesMap, note, subjectsCatalog);
  });
  const filename = `Rapor_Kelas_${rombel}_Semester_${semester}.pdf`;
  docPdf.save(filename);
  return filename;
}

export function downloadRekapMapelPdf(
  rombel: RombelId,
  subject: SubjectInfo,
  students: Student[],
  school: SchoolProfile,
  semester: Semester,
  config: GradingConfig,
  gradesMap: Record<string, StudentSubjectGrade>,
): string {
  const docPdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = docPdf.internal.pageSize.getWidth();

  const resolvedSubject = resolveSubjectForRombel(subject, rombel);

  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(12);
  docPdf.text(`REKAPITULASI KEHADIRAN & NILAI RAPOR — KELAS ${rombel}`, pageWidth / 2, 14, {
    align: 'center',
  });
  docPdf.setFont('helvetica', 'normal');
  docPdf.setFontSize(9.5);
  docPdf.text(
    `${school.schoolName}  ·  Mapel: ${resolvedSubject.name}  ·  Guru Mapel: ${resolvedSubject.teacherName || '-'}  ·  Semester ${semester} (${school.academicYear})`,
    pageWidth / 2,
    20,
    { align: 'center' },
  );

  const body = students.map((student, idx) => {
    const g =
      gradesMap[`${semester}_${rombel}_${resolvedSubject.id}_${student.id}`] ||
      createEmptyGrade(student.id, rombel, resolvedSubject.id, semester);
    const s = computeGradeSummary(student.name, resolvedSubject, g, config);
    return [
      String(idx + 1),
      student.nis,
      student.name,
      student.gender,
      String(g.attendance.sakit),
      String(g.attendance.ijin),
      String(g.attendance.alfa),
      String(s.hadir),
      String(s.nilaiKehadiran),
      s.keaktifan !== null ? String(s.keaktifan) : '-',
      s.sikap !== null ? String(s.sikap) : '-',
      s.rataFormatif !== null ? String(s.rataFormatif) : '-',
      s.rataSumatif !== null ? String(s.rataSumatif) : '-',
      s.sas !== null ? String(s.sas) : '-',
      s.nilaiRapor !== null ? String(s.nilaiRapor) : '-',
      s.predikat.kode,
    ];
  });

  autoTable(docPdf, {
    startY: 25,
    margin: { left: 12, right: 12 },
    head: [
      [
        'No',
        'Nomor Induk',
        'Nama Murid',
        'JK',
        'S',
        'I',
        'A',
        'Hadir',
        'N.Hadir',
        'Keaktifan',
        'Sikap',
        'R.Formatif',
        'R.Sumatif',
        'SAS',
        'Nilai Akhir',
        'Pred',
      ],
    ],
    body,
    theme: 'grid',
    styles: { fontSize: 7.8, cellPadding: 1.8, lineColor: [203, 213, 225], lineWidth: 0.25 },
    headStyles: { fillColor: [15, 76, 129], textColor: [255, 255, 255], halign: 'center' },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 22, halign: 'center' },
      2: { cellWidth: 50 },
      3: { cellWidth: 8, halign: 'center' },
      4: { halign: 'center' },
      5: { halign: 'center' },
      6: { halign: 'center' },
      7: { halign: 'center' },
      8: { halign: 'center', fontStyle: 'bold' },
      9: { halign: 'center' },
      10: { halign: 'center' },
      11: { halign: 'center' },
      12: { halign: 'center' },
      13: { halign: 'center' },
      14: { halign: 'center', fontStyle: 'bold' },
      15: { halign: 'center', fontStyle: 'bold' },
    },
  });

  const filename = `Rekap_Nilai_${rombel}_${subject.code}_Sem${semester}.pdf`;
  docPdf.save(filename);
  return filename;
}
