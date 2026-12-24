import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  FileSpreadsheet,
  Highlighter,
  Printer,
  UserCheck,
} from 'lucide-react';
import type {
  RombelId,
  SchoolProfile,
  SchoolTimetableConfig,
  SubjectInfo,
  TeachingSchedule,
  TimetableDay,
} from '../../types/rapor';
import {
  AnimatedSection,
  BTN_PRIMARY,
  BTN_SECONDARY,
  EmptyState,
  SELECT_CLS,
  StatStrip,
  StatusBadge,
} from '../../shared/components';
import {
  buildClassScheduleView,
  buildTeacherPersonalScheduleView,
  buildTimetableCellKey,
  formatCompactTimetableCode,
  getTimetableDayLabel,
  type TimetableTeacherDirectoryItem,
} from '../../utils/timetable';
import { getEffectiveTimetablePeriods } from '../../utils/timetablePeriods';

// ============================================================
// 1. JADWAL PER GURU (Guru Personal View & Admin Per-Guru Tab)
// ============================================================

interface TeacherPersonalSchedulePanelProps {
  config: SchoolTimetableConfig;
  school: SchoolProfile;
  subjects: SubjectInfo[];
  rombels: RombelId[];
  teachers: TimetableTeacherDirectoryItem[];
  subjectCodeMap: Record<string, string>;
  selectedTeacherUid: string;
  canSelectOtherTeachers: boolean;
  onChangeTeacher?: (uid: string) => void;
  fallbackSchedules?: TeachingSchedule[];
  onPrint: () => void;
  onExportExcel: () => void;
  onOpenMySubjects?: () => void;
  onOpenClassAttendance?: (rombel: RombelId) => void;
}

export const TeacherPersonalSchedulePanel: React.FC<TeacherPersonalSchedulePanelProps> = ({
  config,
  school,
  subjects,
  rombels,
  teachers,
  subjectCodeMap,
  selectedTeacherUid,
  canSelectOtherTeachers,
  onChangeTeacher,
  fallbackSchedules = [],
  onPrint,
  onExportExcel,
  onOpenMySubjects,
  onOpenClassAttendance,
}) => {
  const teacherInfo = useMemo(
    () => teachers.find((t) => t.uid === selectedTeacherUid),
    [teachers, selectedTeacherUid],
  );

  const personal = useMemo(
    () =>
      buildTeacherPersonalScheduleView({
        config,
        teacherUid: selectedTeacherUid,
        teacherName: teacherInfo?.name || 'Guru',
        teacherCode: teacherInfo?.code,
        subjects,
        rombels,
        subjectCodeMap,
        fallbackSchedules,
      }),
    [config, selectedTeacherUid, teacherInfo, subjects, rombels, subjectCodeMap, fallbackSchedules],
  );

  const todayIso = useMemo(() => {
    const jsDay = new Date().getDay(); // 0=Min, 1=Sen .. 6=Sab
    return jsDay >= 1 && jsDay <= 6 ? (jsDay as TimetableDay) : null;
  }, []);

  const todayLessonCount = useMemo(() => {
    if (!todayIso || !config.activeDays.includes(todayIso)) return 0;
    return (personal.byDay[todayIso] || []).filter(
      (r) => !r.isBreak && r.subjectName !== '-',
    ).length;
  }, [todayIso, config.activeDays, personal.byDay]);

  const firstGroupDays = config.activeDays.filter((d) => d <= 3);
  const secondGroupDays = config.activeDays.filter((d) => d >= 4);

  const renderDayCard = (day: TimetableDay) => {
    const rows = personal.byDay[day] || [];
    const lessonCount = rows.filter((r) => !r.isBreak && r.subjectName !== '-').length;
    const isToday = todayIso === day;

    return (
      <div
        key={day}
        className={`bg-white border rounded-xl overflow-hidden flex flex-col ${
          isToday ? 'border-sky-300 ring-1 ring-sky-200/70' : 'border-slate-200/80'
        }`}
      >
        <div
          className={`px-3.5 py-2.5 border-b flex items-center justify-between gap-2 ${
            isToday ? 'bg-sky-50/90 border-sky-200' : 'bg-slate-50/90 border-slate-200/80'
          }`}
        >
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wide text-slate-900">
              {getTimetableDayLabel(day)}
            </span>
            {isToday && <StatusBadge tone="sky">Hari Ini</StatusBadge>}
          </div>
          <span className="text-[11px] font-mono tabular-nums text-slate-600">
            {lessonCount} JP
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50/60 border-b border-slate-200/80 text-[11px] font-semibold text-slate-600">
                <th className="py-1.5 px-2 text-center w-8">No</th>
                <th className="py-1.5 px-2 text-left w-[94px]">Waktu</th>
                <th className="py-1.5 px-2 text-left">Pelajaran</th>
                <th className="py-1.5 px-2 text-center w-14">Kelas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row) => {
                if (row.isBreak) {
                  return (
                    <tr key={row.periodNo} className="bg-amber-50/50 text-amber-900">
                      <td className="py-1.5 px-2 text-center font-mono text-[11px] text-amber-700">
                        {row.periodNo}
                      </td>
                      <td className="py-1.5 px-2 font-mono text-[11px] text-amber-800 whitespace-nowrap">
                        {row.timeRange}
                      </td>
                      <td
                        colSpan={2}
                        className="py-1.5 px-2 text-[11px] font-semibold uppercase tracking-wide text-amber-800"
                      >
                        {row.breakLabel || 'ISTIRAHAT'}
                      </td>
                    </tr>
                  );
                }

                const isEmpty = row.subjectName === '-';
                return (
                  <tr
                    key={row.periodNo}
                    className={
                      row.isConflict
                        ? 'bg-rose-50/80'
                        : isEmpty
                          ? 'text-slate-400'
                          : 'hover:bg-sky-50/40 transition-colors'
                    }
                  >
                    <td className="py-1.5 px-2 text-center font-mono tabular-nums text-[11px] text-slate-500">
                      {row.periodNo}
                    </td>
                    <td className="py-1.5 px-2 font-mono tabular-nums text-[11px] text-slate-600 whitespace-nowrap">
                      {row.timeRange}
                    </td>
                    <td className="py-1.5 px-2 min-w-0">
                      {isEmpty ? (
                        <span className="text-slate-300">—</span>
                      ) : (
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-medium text-slate-900 truncate" title={row.subjectName}>
                            {row.subjectShortName || row.subjectName}
                          </span>
                          {row.isConflict && (
                            <span
                              title="Bentrok di jam yang sama"
                              className="inline-flex items-center px-1 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold shrink-0"
                            >
                              !!!
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-1.5 px-2 text-center font-mono font-semibold text-sky-900 whitespace-nowrap">
                      {isEmpty ? (
                        <span className="text-slate-300 font-normal">—</span>
                      ) : onOpenClassAttendance && !row.rombel.includes(',') ? (
                        <button
                          type="button"
                          onClick={() => onOpenClassAttendance(row.rombel)}
                          title={`Buka Absensi Mapel kelas ${row.rombel}`}
                          className="px-1.5 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-900 hover:bg-sky-100 transition-colors print:border-0 print:bg-transparent"
                        >
                          {row.rombel}
                        </button>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-900 print:border-0 print:bg-transparent">
                          {row.rombel}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Toolbar Pilihan Guru & Aksi Cetak/Ekspor */}
      <div className="bg-white border border-slate-200/80 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          {canSelectOtherTeachers && onChangeTeacher ? (
            <div className="flex items-center gap-2">
              <label htmlFor="select-print-teacher" className="text-xs font-semibold text-slate-700 whitespace-nowrap">
                Pilih Guru:
              </label>
              <select
                id="select-print-teacher"
                value={selectedTeacherUid}
                onChange={(e) => onChangeTeacher(e.target.value)}
                className={`${SELECT_CLS} min-w-[230px]`}
              >
                {teachers.map((t) => (
                  <option key={t.uid} value={t.uid}>
                    [{t.code}] {t.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-sky-50 border border-sky-200 text-sky-800 flex items-center justify-center font-mono text-xs font-bold shrink-0">
                {personal.teacherCode ? `#${personal.teacherCode}` : <UserCheck className="w-4 h-4" />}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 truncate">{personal.teacherName}</p>
                <p className="text-xs text-slate-500">
                  Tahun Pelajaran {config.academicYear} · Semester {config.semester}
                </p>
              </div>
            </div>
          )}

          {personal.source === 'teaching_schedules_fallback' && (
            <StatusBadge tone="sky">Dimuat dari Jadwal Mengajar Aktif</StatusBadge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenMySubjects && (
            <button type="button" onClick={onOpenMySubjects} className={BTN_SECONDARY}>
              <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Mata Pelajaran Saya</span>
            </button>
          )}
          <button type="button" onClick={onExportExcel} className={BTN_SECONDARY}>
            <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Unduh Excel</span>
          </button>
          <button type="button" onClick={onPrint} className={BTN_PRIMARY}>
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Cetak Jadwal</span>
          </button>
        </div>
      </div>

      {/* Ringkasan Statistik Guru */}
      <StatStrip
        columns={4}
        items={[
          {
            label: 'Total Jam Terjadwal',
            value: `${personal.totalScheduledJp} JP`,
            hint:
              personal.totalAllocatedJp > 0
                ? `Target pembagian: ${personal.totalAllocatedJp} JP/pekan`
                : 'Total sesi per pekan',
          },
          {
            label: 'Mata Pelajaran Diampu',
            value: personal.subjectSummary.length,
            hint:
              personal.subjectSummary.length > 0
                ? personal.subjectSummary.map((s) => s.compactCode).join(', ')
                : 'Belum ada mapel terjadwal',
          },
          {
            label: 'Hari Mengajar Aktif',
            value: `${personal.activeDaysCount} Hari`,
            hint: `Dari ${config.activeDays.length} hari sekolah aktif`,
          },
          {
            label: 'Jadwal Hari Ini',
            value: `${todayLessonCount} JP`,
            hint: todayIso ? getTimetableDayLabel(todayIso) : 'Hari Libur (Minggu)',
          },
        ]}
      />

      {/* Header Khusus Cetak + Ringkasan Mapel Guru (mirroring JADWAL PER GURU rows 3-11) */}
      <div className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="text-center border-b border-slate-200 pb-3.5">
          <h3 className="text-sm sm:text-base font-bold uppercase tracking-wide text-slate-900">
            Jadwal Mengajar Guru
          </h3>
          <p className="text-xs sm:text-sm font-semibold text-sky-900 mt-0.5">
            {school.schoolName}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            Tahun Pelajaran {config.academicYear} · Semester {config.semester}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs bg-slate-50/80 border border-slate-200/80 rounded-lg p-3.5">
          <div className="md:col-span-5 space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-slate-500 w-24 shrink-0">Nama Guru</span>
              <span className="font-semibold text-slate-900">: {personal.teacherName}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-slate-500 w-24 shrink-0">Kode Guru</span>
              <span className="font-mono font-semibold text-sky-900">
                : {personal.teacherCode ?? '-'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-slate-500 w-24 shrink-0">Jumlah Jam</span>
              <span className="font-mono font-semibold text-slate-900">
                : {personal.totalScheduledJp} JP / pekan
              </span>
            </div>
          </div>

          <div className="md:col-span-7">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1.5">
              Rincian Mata Pelajaran &amp; Jam
            </p>
            {personal.subjectSummary.length === 0 ? (
              <p className="text-slate-500 italic">Belum ada mata pelajaran yang dijadwalkan.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {personal.subjectSummary.map((item) => (
                  <span
                    key={item.subjectId}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-800"
                  >
                    <span className="font-mono font-bold text-sky-800">{item.compactCode}</span>
                    <span className="font-medium">{item.subjectName}</span>
                    <span className="font-mono text-slate-500">({item.scheduledJp} JP)</span>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {personal.totalScheduledJp === 0 ? (
          <EmptyState
            title="Belum Ada Jam Mengajar Terjadwal"
            description={
              canSelectOtherTeachers
                ? 'Guru ini belum ditempatkan pada Matriks Jadwal. Buka tab Matriks Jadwal (Edit) untuk menempatkan jam mengajarnya.'
                : 'Operator/Admin Sekolah belum mempublikasikan jadwal mengajar untuk akun Anda pada periode ini.'
            }
          />
        ) : (
          <div className="space-y-4">
            {firstGroupDays.length > 0 && (
              <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
                {firstGroupDays.map((day) => renderDayCard(day))}
              </div>
            )}
            {secondGroupDays.length > 0 && (
              <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
                {secondGroupDays.map((day) => renderDayCard(day))}
              </div>
            )}
          </div>
        )}

        {/* Blok Tanda Tangan Resmi (mirroring JADWAL PER GURU rows 46-51) */}
        <div className="pt-4 border-t border-slate-200 flex justify-end text-xs text-slate-700">
          <div className="w-64 text-left space-y-12">
            <div>
              <p>
                {config.meta.regency || 'Kabupaten/Kota'},{' '}
                {config.meta.scheduleDate || school.reportDate || '....................'}
              </p>
              <p className="font-medium text-slate-800">Kepala {school.schoolName}</p>
            </div>
            <div>
              <p className="font-semibold text-slate-900 underline underline-offset-2">
                {school.headmasterName || '........................................'}
              </p>
              <p className="text-slate-500 font-mono text-[11px]">
                NIP. {school.headmasterNip || '-'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================
// 2. JADWAL PER KELAS (2-Column Printable Timetable)
// ============================================================

interface ClassSchedulePanelProps {
  config: SchoolTimetableConfig;
  school: SchoolProfile;
  subjects: SubjectInfo[];
  rombels: RombelId[];
  subjectCodeMap: Record<string, string>;
  teacherCodeMap: Record<string, number>;
  onPrint: () => void;
  onExportExcel: () => void;
}

export const ClassSchedulePanel: React.FC<ClassSchedulePanelProps> = ({
  config,
  school,
  subjects,
  rombels,
  subjectCodeMap,
  teacherCodeMap,
  onPrint,
  onExportExcel,
}) => {
  const [selectedRombel, setSelectedRombel] = useState<RombelId>(rombels[0] || '1A');
  const activeRombel = rombels.includes(selectedRombel) ? selectedRombel : rombels[0] || '';

  const byDay = useMemo(
    () =>
      activeRombel
        ? buildClassScheduleView({
            config,
            rombel: activeRombel,
            subjects,
            subjectCodeMap,
            teacherCodeMap,
          })
        : null,
    [config, activeRombel, subjects, subjectCodeMap, teacherCodeMap],
  );

  if (!activeRombel || !byDay) {
    return (
      <EmptyState
        title="Belum Ada Kelas/Rombel Tersedia"
        description="Tambahkan data peserta didik atau rombel terlebih dahulu untuk melihat Jadwal per Kelas."
      />
    );
  }

  return (
    <AnimatedSection className="space-y-4">
      <div className="bg-white border border-slate-200/80 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
        <div className="flex items-center gap-2.5">
          <label htmlFor="select-class-timetable" className="text-xs font-semibold text-slate-700 whitespace-nowrap">
            Pilih Kelas / Rombel:
          </label>
          <select
            id="select-class-timetable"
            value={activeRombel}
            onChange={(e) => setSelectedRombel(e.target.value)}
            className={`${SELECT_CLS} min-w-[160px]`}
          >
            {rombels.map((r) => (
              <option key={r} value={r}>
                Kelas {r}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button type="button" onClick={onExportExcel} className={BTN_SECONDARY}>
            <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Ekspor Excel</span>
          </button>
          <button type="button" onClick={onPrint} className={BTN_PRIMARY}>
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Cetak Jadwal Kelas</span>
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-6 space-y-5">
        <div className="text-center border-b border-slate-200 pb-3.5">
          <h3 className="text-sm sm:text-base font-bold uppercase tracking-wide text-slate-900">
            Jadwal Pelajaran — Kelas {activeRombel}
          </h3>
          <p className="text-xs sm:text-sm font-semibold text-sky-900 mt-0.5">
            {school.schoolName}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            Tahun Pelajaran {config.academicYear} · Semester {config.semester}
            {school.homeroomTeachers?.[activeRombel]
              ? ` · Wali Kelas: ${school.homeroomTeachers[activeRombel]}`
              : ''}
          </p>
        </div>

        {/* 2-column paired days matching JADWAL PER KELAS (Senin|Selasa, Rabu|Kamis, Jumat|Sabtu) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {config.activeDays.map((day) => {
            const rows = byDay[day] || [];
            return (
              <div
                key={day}
                className="border border-slate-200/80 rounded-xl overflow-hidden bg-white"
              >
                <div className="px-3.5 py-2 bg-slate-100/90 border-b border-slate-200 text-xs font-bold uppercase tracking-wide text-slate-800">
                  {getTimetableDayLabel(day)}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                        <th className="py-1.5 px-2 text-center w-8">No</th>
                        <th className="py-1.5 px-2 text-left w-[96px]">Waktu</th>
                        <th className="py-1.5 px-2 text-left">Mata Pelajaran</th>
                        <th className="py-1.5 px-2 text-left">Guru</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {rows.map((slot) => {
                        if (slot.isBreak || slot.kind === 'activity') {
                          return (
                            <tr key={slot.periodNo} className="bg-amber-50/50">
                              <td className="py-1.5 px-2 text-center font-mono text-[11px] text-amber-700">
                                {slot.periodNo}
                              </td>
                              <td className="py-1.5 px-2 font-mono text-[11px] text-amber-800 whitespace-nowrap">
                                {slot.timeRange}
                              </td>
                              <td
                                colSpan={2}
                                className="py-1.5 px-2 text-[11px] font-semibold uppercase tracking-wide text-amber-900"
                              >
                                {slot.subjectName}
                              </td>
                            </tr>
                          );
                        }
                        return (
                          <tr key={slot.periodNo} className="hover:bg-slate-50/60">
                            <td className="py-1.5 px-2 text-center font-mono text-[11px] text-slate-500">
                              {slot.periodNo}
                            </td>
                            <td className="py-1.5 px-2 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                              {slot.timeRange}
                            </td>
                            <td className="py-1.5 px-2 font-medium text-slate-900">
                              {slot.subjectName === '-' ? (
                                <span className="text-slate-300 font-normal">—</span>
                              ) : (
                                slot.subjectName
                              )}
                            </td>
                            <td className="py-1.5 px-2 text-slate-600 truncate max-w-[160px]" title={slot.teacherName}>
                              {slot.teacherName === '-' ? (
                                <span className="text-slate-300">—</span>
                              ) : (
                                slot.teacherName
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>

        <div className="pt-4 border-t border-slate-200 flex justify-end text-xs text-slate-700">
          <div className="w-64 space-y-12">
            <div>
              <p>
                {config.meta.regency || 'Kabupaten/Kota'},{' '}
                {config.meta.scheduleDate || school.reportDate || '....................'}
              </p>
              <p className="font-medium text-slate-800">Kepala {school.schoolName}</p>
            </div>
            <div>
              <p className="font-semibold text-slate-900 underline underline-offset-2">
                {school.headmasterName || '........................................'}
              </p>
              <p className="text-slate-500 font-mono text-[11px]">
                NIP. {school.headmasterNip || '-'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </AnimatedSection>
  );
};

// ============================================================
// 3. CETAK JADWAL INDUK SEKOLAH + HIGHLIGHT GURU + LEGENDA
// ============================================================

interface MasterPrintSchedulePanelProps {
  config: SchoolTimetableConfig;
  school: SchoolProfile;
  subjects: SubjectInfo[];
  rombels: RombelId[];
  teachers: TimetableTeacherDirectoryItem[];
  subjectCodeMap: Record<string, string>;
  teacherCodeMap: Record<string, number>;
  conflictCellKeys: Set<string>;
  onPrint: () => void;
  onExportExcel: () => void;
}

export const MasterPrintSchedulePanel: React.FC<MasterPrintSchedulePanelProps> = ({
  config,
  school,
  subjects,
  rombels,
  teachers,
  subjectCodeMap,
  teacherCodeMap,
  conflictCellKeys,
  onPrint,
  onExportExcel,
}) => {
  const [highlightTeacherUid, setHighlightTeacherUid] = useState<string>('');
  const highlightedTeacher = teachers.find((t) => t.uid === highlightTeacherUid);

  const renderDayMatrix = (day: TimetableDay) => (
    <div key={day} className="border border-slate-200 rounded-xl overflow-hidden bg-white">
      <div className="px-3 py-2 bg-slate-50 border-b border-slate-200/80 text-slate-900 text-xs font-semibold uppercase tracking-wide flex items-center justify-between">
        <span>{getTimetableDayLabel(day)}</span>
        <span className="font-mono text-[10px] font-normal text-slate-500">{rombels.length} Kelas</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-[11px] border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
              <th className="py-1.5 px-1.5 text-center w-7 border-r border-slate-200">No</th>
              <th className="py-1.5 px-2 text-left w-[86px] border-r border-slate-200">Waktu</th>
              {rombels.map((r) => (
                <th
                  key={r}
                  className="py-1.5 px-1.5 text-center font-mono min-w-[46px] border-r last:border-r-0 border-slate-200"
                >
                  {r}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {getEffectiveTimetablePeriods(config, day).map((p) => {
              const timeRange = `${p.startTime}-${p.endTime}`;
              if (p.isBreak) {
                return (
                  <tr key={p.periodNo} className="bg-amber-50/70 text-amber-900">
                    <td className="py-1 px-1.5 text-center font-mono border-r border-amber-200/70">
                      {p.periodNo}
                    </td>
                    <td className="py-1 px-2 font-mono whitespace-nowrap border-r border-amber-200/70">
                      {timeRange}
                    </td>
                    <td
                      colSpan={rombels.length}
                      className="py-1 px-2 text-center font-semibold uppercase tracking-wide"
                    >
                      {p.label || 'ISTIRAHAT'}
                    </td>
                  </tr>
                );
              }

              return (
                <tr key={p.periodNo} className="hover:bg-slate-50/50">
                  <td className="py-1 px-1.5 text-center font-mono text-slate-500 border-r border-slate-200">
                    {p.periodNo}
                  </td>
                  <td className="py-1 px-2 font-mono text-slate-600 whitespace-nowrap border-r border-slate-200">
                    {timeRange}
                  </td>
                  {rombels.map((r) => {
                    const key = buildTimetableCellKey(day, p.periodNo, r);
                    const entry = config.cells[key];
                    const code = formatCompactTimetableCode(entry, subjectCodeMap, teacherCodeMap);
                    const isHighlighted = Boolean(
                      highlightTeacherUid &&
                        entry?.kind === 'lesson' &&
                        entry.teacherUid === highlightTeacherUid,
                    );
                    const isConflict = conflictCellKeys.has(key);
                    return (
                      <td
                        key={r}
                        title={
                          entry?.kind === 'lesson'
                            ? `${subjects.find((s) => s.id === entry.subjectId)?.name || ''} — ${entry.teacherName || ''}`
                            : entry?.activityLabel || ''
                        }
                        className={`py-1 px-1 text-center font-mono border-r last:border-r-0 border-slate-100 ${
                          isConflict
                            ? 'bg-rose-100 text-rose-900 font-bold'
                            : isHighlighted
                              ? 'bg-emerald-100 text-emerald-950 font-bold ring-1 ring-inset ring-emerald-400'
                              : entry?.kind === 'activity'
                                ? 'bg-amber-50/60 text-amber-900 font-medium text-[10px]'
                                : code
                                  ? 'text-slate-900 font-semibold'
                                  : 'text-slate-300'
                        }`}
                      >
                        {code || '·'}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <AnimatedSection className="space-y-4">
      {/* Toolbar Highlighter Guru (mirroring CETAK JADWAL A17:A19) */}
      <div className="bg-white border border-slate-200/80 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <Highlighter className="w-4 h-4 text-emerald-700" aria-hidden="true" />
            <span>Tandai Kode Guru:</span>
          </div>
          <select
            aria-label="Pilih guru untuk ditandai pada Jadwal Induk"
            value={highlightTeacherUid}
            onChange={(e) => setHighlightTeacherUid(e.target.value)}
            className={`${SELECT_CLS} min-w-[230px]`}
          >
            <option value="">— Tanpa Sorotan Guru —</option>
            {teachers.map((t) => (
              <option key={t.uid} value={t.uid}>
                [{t.code}] {t.name}
              </option>
            ))}
          </select>
          {highlightedTeacher && (
            <StatusBadge tone="emerald">
              Menyorot Kode {highlightedTeacher.code} ({highlightedTeacher.name})
            </StatusBadge>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button type="button" onClick={onExportExcel} className={BTN_SECONDARY}>
            <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Ekspor Excel</span>
          </button>
          <button type="button" onClick={onPrint} className={BTN_PRIMARY}>
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Cetak Jadwal Induk</span>
          </button>
        </div>
      </div>

      {conflictCellKeys.size > 0 && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 text-xs text-rose-900 flex items-center gap-2 print:hidden">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" aria-hidden="true" />
          <span>
            Masih terdapat <strong>{conflictCellKeys.size} sel bentrok guru</strong> (ditandai merah). Perbaiki di tab <strong>Matriks Jadwal (Edit)</strong> sebelum mencetak.
          </span>
        </div>
      )}

      {/* Printable Master Sheet */}
      <div className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-6 space-y-5">
        <div className="text-center border-b border-slate-200 pb-3.5">
          <h3 className="text-sm sm:text-base font-bold uppercase tracking-wide text-slate-900">
            Jadwal Pelajaran Induk — {school.schoolName}
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Tahun Pelajaran {config.academicYear} · Semester {config.semester}
            {config.meta.district || config.meta.regency
              ? ` · ${[config.meta.district, config.meta.regency].filter(Boolean).join(', ')}`
              : ''}
          </p>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          {config.activeDays.map((day) => renderDayMatrix(day))}
        </div>

        {/* Legenda Kode Guru & Kode Mata Pelajaran (mirroring CETAK JADWAL AF9:AI50) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-4 border-t border-slate-200">
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-800 flex items-center justify-between">
              <span>Legenda Kode Guru</span>
              <span className="font-mono text-[11px] text-slate-500">{teachers.length} guru</span>
            </div>
            <div className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-xs">
              {teachers.map((t) => (
                <div
                  key={t.uid}
                  className={`flex items-baseline gap-2 py-0.5 px-1.5 rounded ${
                    highlightTeacherUid === t.uid ? 'bg-emerald-50 font-semibold text-emerald-950' : ''
                  }`}
                >
                  <span className="font-mono font-bold text-sky-800 w-6 shrink-0">{t.code}</span>
                  <span className="text-slate-800 truncate">{t.name}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-800 flex items-center justify-between">
              <span>Legenda Kode Mata Pelajaran</span>
              <span className="font-mono text-[11px] text-slate-500">
                {subjects.filter((s) => s.isActive !== false).length} mapel
              </span>
            </div>
            <div className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-xs">
              {subjects
                .filter((s) => s.isActive !== false)
                .map((s) => (
                  <div key={s.id} className="flex items-baseline gap-2 py-0.5 px-1.5">
                    <span className="font-mono font-bold text-sky-800 w-7 shrink-0">
                      {subjectCodeMap[s.id] || '-'}
                    </span>
                    <span className="text-slate-800 truncate" title={s.name}>
                      {s.name}
                    </span>
                  </div>
                ))}
            </div>
          </div>
        </div>

        {/* Tanda Tangan Ganda: Kepala Sekolah & Waka Kurikulum (mirroring CETAK JADWAL M44:AB48) */}
        <div className="pt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs text-slate-700">
          <div className="space-y-12">
            <div>
              <p className="text-slate-500">Mengetahui,</p>
              <p className="font-medium text-slate-800">Kepala {school.schoolName}</p>
            </div>
            <div>
              <p className="font-semibold text-slate-900 underline underline-offset-2">
                {school.headmasterName || '........................................'}
              </p>
              <p className="text-slate-500 font-mono text-[11px]">
                NIP. {school.headmasterNip || '-'}
              </p>
            </div>
          </div>

          <div className="sm:text-right flex sm:justify-end">
            <div className="w-64 text-left space-y-12">
              <div>
                <p>
                  {config.meta.regency || 'Kabupaten/Kota'},{' '}
                  {config.meta.scheduleDate || school.reportDate || '....................'}
                </p>
                <p className="font-medium text-slate-800">Waka Kurikulum</p>
              </div>
              <div>
                <p className="font-semibold text-slate-900 underline underline-offset-2">
                  {config.meta.wakaKurikulumName || '........................................'}
                </p>
                <p className="text-slate-500 font-mono text-[11px]">
                  NIP. {config.meta.wakaKurikulumNip || '-'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </AnimatedSection>
  );
};
