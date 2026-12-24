import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Columns2,
  Eye,
  FileSpreadsheet,
  Highlighter,
  Printer,
  Rows3,
  UserCheck,
  X,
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
  const [selectedDayFilter, setSelectedDayFilter] = useState<TimetableDay | 'ALL'>('ALL');
  const [cellViewMode, setCellViewMode] = useState<'code' | 'label'>('code');
  const [layoutCols, setLayoutCols] = useState<1 | 2>(1);
  const [focusHighlight, setFocusHighlight] = useState<boolean>(false);
  const [showLegend, setShowLegend] = useState<boolean>(true);

  const highlightedTeacher = teachers.find((t) => t.uid === highlightTeacherUid);
  const subjectMap = useMemo(
    () => new Map(subjects.map((s) => [s.id, s])),
    [subjects],
  );
  const activeSubjects = useMemo(
    () => subjects.filter((s) => s.isActive !== false),
    [subjects],
  );

  // Summary KPIs & per-day stats
  const masterStats = useMemo(() => {
    let totalFilled = 0;
    const activeTeacherSet = new Set<string>();
    const filledByDay = new Map<TimetableDay, number>();
    const conflictsByDay = new Map<TimetableDay, number>();

    for (const key of conflictCellKeys) {
      const d = Number(key.split('_')[0]) as TimetableDay;
      conflictsByDay.set(d, (conflictsByDay.get(d) || 0) + 1);
    }

    for (const [key, entry] of Object.entries(config.cells)) {
      if (!entry) continue;
      const d = Number(key.split('_')[0]) as TimetableDay;
      totalFilled++;
      filledByDay.set(d, (filledByDay.get(d) || 0) + 1);
      if (entry.kind === 'lesson' && entry.teacherUid) {
        activeTeacherSet.add(entry.teacherUid);
      }
    }

    const highlightedCount = highlightTeacherUid
      ? Object.values(config.cells).filter(
          (e) => e.kind === 'lesson' && e.teacherUid === highlightTeacherUid,
        ).length
      : 0;

    return {
      totalFilled,
      activeTeachersCount: activeTeacherSet.size,
      filledByDay,
      conflictsByDay,
      highlightedCount,
    };
  }, [config.cells, conflictCellKeys, highlightTeacherUid]);

  const visibleDays =
    selectedDayFilter === 'ALL'
      ? config.activeDays
      : config.activeDays.filter((d) => d === selectedDayFilter);

  const daySpanLabel =
    config.activeDays.length > 1
      ? `${getTimetableDayLabel(config.activeDays[0])} – ${getTimetableDayLabel(config.activeDays[config.activeDays.length - 1])}`
      : config.activeDays.length === 1
        ? getTimetableDayLabel(config.activeDays[0])
        : '—';

  const getShortTeacherName = (fullName?: string): string => {
    const cleaned = (fullName || '').trim();
    if (!cleaned) return '';
    const stripped = cleaned.replace(/^(Bapak|Ibu|Pak|Bu|Ust\.|Ustadz|Ustadzah|Drs\.|Dra\.|Dr\.)\s+/i, '');
    const token = stripped.split(/[\s,]+/)[0] || cleaned;
    return token.length > 12 ? `${token.slice(0, 11)}…` : token;
  };

  const renderDayMatrix = (day: TimetableDay) => {
    const dayPeriods = getEffectiveTimetablePeriods(config, day);
    const hasCustomPeriods = Boolean(
      config.dayPeriodOverrides?.[day] && config.dayPeriodOverrides[day]!.length > 0,
    );
    const dayFilled = masterStats.filledByDay.get(day) || 0;
    const dayConflicts = masterStats.conflictsByDay.get(day) || 0;

    return (
      <div
        key={day}
        className="border border-slate-200/90 rounded-xl overflow-hidden bg-white break-inside-avoid"
      >
        <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-200/80 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-900">
              {getTimetableDayLabel(day)}
            </span>
            {hasCustomPeriods && (
              <span className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-sky-50 border border-sky-200 text-sky-800">
                Jam Khusus
              </span>
            )}
            {dayConflicts > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-rose-100 text-rose-800">
                {dayConflicts} bentrok
              </span>
            )}
          </div>
          <span className="font-mono text-[11px] text-slate-500 tabular-nums">
            {dayFilled} sesi · {rombels.length} kelas
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-[11px] border-collapse">
            <thead>
              <tr className="bg-slate-50/50 border-b border-slate-200/80 text-slate-500 font-semibold">
                <th className="sticky left-0 z-10 bg-slate-50 py-2 px-3 text-left w-[108px] border-r border-slate-200/80">
                  Jam / Waktu
                </th>
                {rombels.map((r) => (
                  <th
                    key={r}
                    className={`py-2 px-1.5 text-center font-mono text-slate-800 border-r last:border-r-0 border-slate-100 ${
                      cellViewMode === 'label' ? 'min-w-[96px]' : 'min-w-[58px]'
                    }`}
                  >
                    {r}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {dayPeriods.map((p) => {
                const timeRange = `${p.startTime}–${p.endTime}`;
                if (p.isBreak) {
                  return (
                    <tr key={p.periodNo} className="bg-slate-50/80 text-slate-500">
                      <td className="sticky left-0 z-10 bg-slate-50/95 py-1.5 px-3 font-mono text-[10.5px] whitespace-nowrap border-r border-slate-200/80 tabular-nums">
                        {timeRange}
                      </td>
                      <td
                        colSpan={rombels.length}
                        className="py-1.5 px-2 text-center text-[10px] font-semibold uppercase tracking-wider text-slate-500"
                      >
                        {p.label || 'Istirahat'}
                      </td>
                    </tr>
                  );
                }

                return (
                  <tr key={p.periodNo} className="hover:bg-slate-50/40">
                    <td className="sticky left-0 z-10 bg-white py-1.5 px-3 border-r border-slate-200/80 whitespace-nowrap">
                      <div className="flex items-baseline gap-1.5">
                        <span className="font-mono text-[11px] font-semibold text-slate-700 tabular-nums">
                          {p.periodNo}
                        </span>
                        <span className="font-mono text-[10.5px] text-slate-400 tabular-nums">
                          {timeRange}
                        </span>
                      </div>
                    </td>
                    {rombels.map((r) => {
                      const key = buildTimetableCellKey(day, p.periodNo, r);
                      const entry = config.cells[key];
                      const code = formatCompactTimetableCode(entry, subjectCodeMap, teacherCodeMap);
                      const sub = entry?.subjectId ? subjectMap.get(entry.subjectId) : undefined;
                      const isHighlighted = Boolean(
                        highlightTeacherUid &&
                          entry?.kind === 'lesson' &&
                          entry.teacherUid === highlightTeacherUid,
                      );
                      const isDimmed =
                        focusHighlight &&
                        Boolean(highlightTeacherUid) &&
                        Boolean(entry) &&
                        !isHighlighted;
                      const isConflict = conflictCellKeys.has(key);

                      const tooltip = isConflict
                        ? `BENTROK GURU: ${sub?.name || entry?.subjectId || ''} — ${entry?.teacherName || ''}`
                        : entry?.kind === 'lesson'
                          ? `${sub?.name || entry.subjectId} (${code}) · ${entry.teacherName || ''}${entry.roomName ? ` · ${entry.roomName}` : ''}`
                          : entry?.activityLabel || '';

                      const handleCellClick = () => {
                        if (entry?.kind === 'lesson' && entry.teacherUid) {
                          setHighlightTeacherUid((prev) =>
                            prev === entry.teacherUid ? '' : entry.teacherUid || '',
                          );
                        }
                      };

                      return (
                        <td
                          key={r}
                          onClick={handleCellClick}
                          title={tooltip}
                          className={`py-1.5 px-1.5 text-center border-r last:border-r-0 border-slate-100 transition-all ${
                            entry?.kind === 'lesson' ? 'cursor-pointer' : ''
                          } ${
                            isConflict
                              ? 'bg-rose-50 text-rose-900 font-bold ring-1 ring-inset ring-rose-300'
                              : isHighlighted
                                ? 'bg-sky-100/90 text-sky-950 font-bold ring-1 ring-inset ring-sky-400'
                                : entry?.kind === 'activity'
                                  ? 'bg-amber-50/70 text-amber-900 font-medium text-[10px]'
                                  : code
                                    ? 'text-slate-800 hover:bg-slate-50'
                                    : 'text-slate-200'
                          } ${isDimmed ? 'opacity-25' : ''}`}
                        >
                          {entry?.kind === 'lesson' ? (
                            cellViewMode === 'label' ? (
                              <div className="leading-tight text-left px-0.5">
                                <div className="font-semibold text-[11px] truncate">
                                  {sub?.shortName || sub?.code || entry.subjectId}
                                </div>
                                <div className="text-[10px] text-slate-500 font-normal truncate">
                                  {getShortTeacherName(entry.teacherName)}
                                </div>
                              </div>
                            ) : (
                              <span className="font-mono font-semibold tabular-nums">
                                {isConflict ? `${code}!` : code}
                              </span>
                            )
                          ) : entry?.kind === 'activity' ? (
                            <span className="truncate block">{entry.activityLabel}</span>
                          ) : (
                            <span className="font-mono">·</span>
                          )}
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
  };

  return (
    <AnimatedSection className="space-y-4">
      {/* ============================================================ */}
      {/* 1. BALANCED 4-CARD SUMMARY STRIP (SCREEN ONLY)               */}
      {/* ============================================================ */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 print:hidden">
        <div className="bg-white border border-slate-200/80 rounded-xl px-4 py-3.5 space-y-1">
          <div className="text-[11px] font-medium text-slate-500">Hari Operasional</div>
          <div className="font-mono text-xl font-semibold text-slate-900 tabular-nums leading-none">
            {config.activeDays.length}
            <span className="text-xs font-medium text-slate-400 ml-1">Hari</span>
          </div>
          <div className="text-[11px] text-slate-500 truncate">{daySpanLabel}</div>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-xl px-4 py-3.5 space-y-1">
          <div className="text-[11px] font-medium text-slate-500">Rombongan Belajar</div>
          <div className="font-mono text-xl font-semibold text-sky-900 tabular-nums leading-none">
            {rombels.length}
            <span className="text-xs font-medium text-slate-400 ml-1">Kelas</span>
          </div>
          <div className="text-[11px] text-slate-500 tabular-nums">
            {config.periods.filter((p) => !p.isBreak && p.isActive !== false).length} JP/hari (pola umum)
          </div>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-xl px-4 py-3.5 space-y-1">
          <div className="text-[11px] font-medium text-slate-500">Total Sesi Terjadwal</div>
          <div className="font-mono text-xl font-semibold text-slate-900 tabular-nums leading-none">
            {masterStats.totalFilled}
            <span className="text-xs font-medium text-slate-400 ml-1">Sesi</span>
          </div>
          <div className="text-[11px] text-slate-500 tabular-nums">
            {masterStats.activeTeachersCount} dari {teachers.length} guru terjadwal
          </div>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-xl px-4 py-3.5 space-y-1">
          <div className="text-[11px] font-medium text-slate-500">Status Validasi</div>
          <div
            className={`text-base font-semibold flex items-center gap-1.5 leading-none pt-0.5 ${
              conflictCellKeys.size > 0 ? 'text-rose-700' : 'text-emerald-700'
            }`}
          >
            {conflictCellKeys.size > 0 ? (
              <>
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{conflictCellKeys.size} Sel Bentrok</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Siap Cetak</span>
              </>
            )}
          </div>
          <div className="text-[11px] text-slate-500">
            {conflictCellKeys.size > 0
              ? 'Perbaiki di Matriks Interaktif'
              : 'Bebas bentrok seluruh kelas'}
          </div>
        </div>
      </div>

      {/* ============================================================ */}
      {/* 2. MINIMALIST UNIFIED STUDIO TOOLBAR (SCREEN ONLY)           */}
      {/* ============================================================ */}
      <div className="bg-white border border-slate-200/80 rounded-xl divide-y divide-slate-100 print:hidden">
        {/* Row 1: Teacher Highlighter + Display Mode + Export/Print */}
        <div className="px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
              <Highlighter className="w-3.5 h-3.5 text-sky-700" aria-hidden="true" />
              <span>Sorot Guru:</span>
            </div>
            <select
              aria-label="Pilih guru untuk disorot pada Jadwal Induk"
              value={highlightTeacherUid}
              onChange={(e) => setHighlightTeacherUid(e.target.value)}
              className={`${SELECT_CLS} !h-8.5 !text-xs !w-auto min-w-[210px]`}
            >
              <option value="">Semua Guru (Tanpa Sorotan)</option>
              {teachers.map((t) => (
                <option key={t.uid} value={t.uid}>
                  [{t.code}] {t.name}
                </option>
              ))}
            </select>

            {highlightedTeacher && (
              <>
                <button
                  type="button"
                  onClick={() => setFocusHighlight((v) => !v)}
                  aria-pressed={focusHighlight}
                  title="Redupkan jadwal guru lain agar hanya jadwal guru ini yang menonjol"
                  className={`inline-flex items-center gap-1.5 h-8.5 px-2.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                    focusHighlight
                      ? 'bg-sky-50 border-sky-300 text-sky-900'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Fokus ({masterStats.highlightedCount} JP)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHighlightTeacherUid('');
                    setFocusHighlight(false);
                  }}
                  title="Hapus sorotan guru"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Cell View Mode */}
            <div
              role="group"
              aria-label="Mode tampilan sel jadwal induk"
              className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg text-[11px]"
            >
              <button
                type="button"
                onClick={() => setCellViewMode('code')}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  cellViewMode === 'code'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Kode
              </button>
              <button
                type="button"
                onClick={() => setCellViewMode('label')}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  cellViewMode === 'label'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Nama
              </button>
            </div>

            {/* Column Layout Switcher (when showing all days) */}
            {selectedDayFilter === 'ALL' && (
              <div
                role="group"
                aria-label="Tata letak kolom hari"
                className="hidden xl:inline-flex items-center p-0.5 bg-slate-100 rounded-lg text-[11px]"
              >
                <button
                  type="button"
                  onClick={() => setLayoutCols(1)}
                  title="Tampilkan 1 hari penuh per baris (paling lega)"
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                    layoutCols === 1
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Rows3 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>1 Kol</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLayoutCols(2)}
                  title="Tampilkan 2 hari berdampingan (ringkas)"
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                    layoutCols === 2
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Columns2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>2 Kol</span>
                </button>
              </div>
            )}

            <span className="hidden sm:inline-block h-5 w-px bg-slate-200" aria-hidden="true" />

            <button type="button" onClick={onExportExcel} className={`${BTN_SECONDARY} !h-8.5 !text-xs`}>
              <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Excel</span>
            </button>
            <button type="button" onClick={onPrint} className={`${BTN_PRIMARY} !h-8.5 !text-xs`}>
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Cetak Jadwal</span>
            </button>
          </div>
        </div>

        {/* Row 2: Day Filter Tabs + Legend Toggle */}
        <div className="px-4 py-2.5 bg-slate-50/40 flex flex-wrap items-center justify-between gap-2.5">
          <div
            role="tablist"
            aria-label="Filter hari Jadwal Induk"
            className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-lg overflow-x-auto max-w-full"
          >
            <button
              type="button"
              role="tab"
              aria-selected={selectedDayFilter === 'ALL'}
              onClick={() => setSelectedDayFilter('ALL')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer transition-colors ${
                selectedDayFilter === 'ALL'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Semua Hari ({config.activeDays.length})
            </button>
            {config.activeDays.map((d) => {
              const selected = selectedDayFilter === d;
              const cCount = masterStats.conflictsByDay.get(d) || 0;
              return (
                <button
                  key={d}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setSelectedDayFilter(d)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer transition-colors ${
                    selected
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>{getTimetableDayLabel(d)}</span>
                  {cCount > 0 && <span className="w-1.5 h-1.5 rounded-full bg-rose-600" />}
                </button>
              );
            })}
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={showLegend}
              onChange={(e) => setShowLegend(e.target.checked)}
              className="w-3.5 h-3.5 rounded border-slate-300 text-sky-700 focus:ring-sky-700"
            />
            <span>Tampilkan Legenda Kode</span>
          </label>
        </div>
      </div>

      {/* Conflict Alert */}
      {conflictCellKeys.size > 0 && (
        <div
          role="alert"
          className="bg-rose-50/80 border border-rose-200 rounded-xl px-4 py-3 text-xs text-rose-900 flex items-center gap-2 print:hidden"
        >
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" aria-hidden="true" />
          <span>
            Masih terdapat <strong>{conflictCellKeys.size} sel bentrok guru</strong> (ditandai merah). Selesaikan pada tab <strong>Matriks Jadwal</strong> sebelum mencetak dokumen resmi.
          </span>
        </div>
      )}

      {/* ============================================================ */}
      {/* 3. PRINTABLE EDITORIAL MASTER SCHEDULE SHEET                 */}
      {/* ============================================================ */}
      <div className="bg-white border border-slate-200/80 rounded-xl p-5 sm:p-7 space-y-6 print:border-0 print:p-0">
        {/* Symmetrical Institutional Header */}
        <div className="text-center border-b border-slate-200 pb-4 space-y-1">
          <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-sky-800">
            Jadwal Pelajaran Induk Sekolah
          </div>
          <h3 className="text-base sm:text-lg font-bold uppercase tracking-wide text-slate-900">
            {school.schoolName}
          </h3>
          <p className="text-xs text-slate-500">
            Tahun Pelajaran {config.academicYear} · Semester {config.semester}
            {config.meta.district || config.meta.regency
              ? ` · ${[config.meta.district, config.meta.regency].filter(Boolean).join(', ')}`
              : ''}
          </p>
          {highlightedTeacher && (
            <div className="pt-1.5">
              <StatusBadge tone="sky">
                Sorotan Guru: [{highlightedTeacher.code}] {highlightedTeacher.name} ({masterStats.highlightedCount} JP/pekan)
              </StatusBadge>
            </div>
          )}
        </div>

        {/* Symmetrical Day Matrices Grid */}
        <div
          className={`grid gap-4 ${
            selectedDayFilter === 'ALL' && layoutCols === 2
              ? 'grid-cols-1 xl:grid-cols-2'
              : 'grid-cols-1'
          }`}
        >
          {visibleDays.map((day) => renderDayMatrix(day))}
        </div>

        {/* Symmetrical Interactive Legends */}
        {showLegend && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-5 border-t border-slate-200 items-stretch">
            {/* Teacher Code Legend (Interactive — click to highlight!) */}
            <div className="border border-slate-200/90 rounded-xl overflow-hidden flex flex-col">
              <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-200/80 text-xs font-semibold text-slate-800 flex items-center justify-between">
                <span>Legenda Kode Guru</span>
                <span className="text-[11px] font-normal text-slate-500">
                  {teachers.length} guru · klik untuk sorot
                </span>
              </div>
              <div className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-1 text-xs flex-1">
                {teachers.map((t) => {
                  const isActive = highlightTeacherUid === t.uid;
                  return (
                    <button
                      key={t.uid}
                      type="button"
                      onClick={() =>
                        setHighlightTeacherUid((prev) => (prev === t.uid ? '' : t.uid))
                      }
                      className={`w-full text-left flex items-center gap-2 py-1 px-2 rounded-lg transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-sky-50 text-sky-950 font-semibold ring-1 ring-inset ring-sky-200'
                          : 'hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <span className="inline-flex items-center justify-center w-6 h-5 rounded bg-slate-100 font-mono text-[11px] font-bold text-sky-900 shrink-0">
                        {t.code}
                      </span>
                      <span className="truncate">{t.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Subject Code Legend */}
            <div className="border border-slate-200/90 rounded-xl overflow-hidden flex flex-col">
              <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-200/80 text-xs font-semibold text-slate-800 flex items-center justify-between">
                <span>Legenda Kode Mata Pelajaran</span>
                <span className="font-mono text-[11px] font-normal text-slate-500">
                  {activeSubjects.length} mapel
                </span>
              </div>
              <div className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-1 text-xs flex-1">
                {activeSubjects.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center gap-2 py-1 px-2 rounded-lg text-slate-700"
                  >
                    <span className="inline-flex items-center justify-center w-6 h-5 rounded bg-slate-100 font-mono text-[11px] font-bold text-slate-800 shrink-0">
                      {subjectCodeMap[s.id] || '-'}
                    </span>
                    <span className="truncate" title={s.name}>
                      {s.name}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Perfectly Symmetrical Dual Signature Block */}
        <div className="pt-6 border-t border-slate-200 grid grid-cols-2 gap-8 text-xs text-slate-700">
          <div className="flex justify-center">
            <div className="w-64 space-y-14 text-left">
              <div>
                <p className="text-slate-500">Mengetahui,</p>
                <p className="font-semibold text-slate-900">Kepala {school.schoolName}</p>
              </div>
              <div>
                <p className="font-semibold text-slate-900 underline underline-offset-4">
                  {school.headmasterName || '........................................'}
                </p>
                <p className="text-slate-500 font-mono text-[11px] mt-0.5">
                  NIP. {school.headmasterNip || '-'}
                </p>
              </div>
            </div>
          </div>

          <div className="flex justify-center">
            <div className="w-64 space-y-14 text-left">
              <div>
                <p className="text-slate-500">
                  {config.meta.regency || 'Kabupaten/Kota'},{' '}
                  {config.meta.scheduleDate || school.reportDate || '....................'}
                </p>
                <p className="font-semibold text-slate-900">Waka Kurikulum</p>
              </div>
              <div>
                <p className="font-semibold text-slate-900 underline underline-offset-4">
                  {config.meta.wakaKurikulumName || '........................................'}
                </p>
                <p className="text-slate-500 font-mono text-[11px] mt-0.5">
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
