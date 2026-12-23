import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Eraser,
  Paintbrush,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  RombelId,
  SchoolTimetableConfig,
  SubjectInfo,
  TimetableCellEntry,
  TimetableDay,
} from '../../types/rapor';
import {
  AnimatedSection,
  BTN_SECONDARY,
  EmptyState,
  SELECT_CLS,
  StatusBadge,
} from '../../shared/components';
import {
  buildTimetableCellKey,
  computeTeacherQuotaRows,
  formatCompactTimetableCode,
  getTimetableDayLabel,
  SPECIAL_TIMETABLE_ACTIVITIES,
  type TimetableConflictItem,
  type TimetableTeacherDirectoryItem,
} from '../../utils/timetable';

type ActiveBrush =
  | { mode: 'lesson'; teacherUid: string; teacherName: string; subjectId: string; compactCode: string; subjectName: string }
  | { mode: 'activity'; activityLabel: string }
  | { mode: 'eraser' }
  | null;

interface TimetableMatrixEditorProps {
  config: SchoolTimetableConfig;
  subjects: SubjectInfo[];
  rombels: RombelId[];
  teachers: TimetableTeacherDirectoryItem[];
  subjectCodeMap: Record<string, string>;
  teacherCodeMap: Record<string, number>;
  conflicts: TimetableConflictItem[];
  conflictCellKeys: Set<string>;
  onChangeConfig: (updater: (prev: SchoolTimetableConfig) => SchoolTimetableConfig) => void;
  onGoToPembagian: () => void;
  onOpenManualModal?: () => void;
  onOpenCopyModal?: () => void;
}

export const TimetableMatrixEditor: React.FC<TimetableMatrixEditorProps> = ({
  config,
  subjects,
  rombels,
  teachers,
  subjectCodeMap,
  teacherCodeMap,
  conflicts,
  conflictCellKeys,
  onChangeConfig,
  onGoToPembagian,
  onOpenManualModal,
  onOpenCopyModal,
}) => {
  const teachersWithLoad = useMemo(() => {
    const uidsInLoad = new Set(config.teacherLoads.map((r) => r.teacherUid));
    const ordered = teachers.filter((t) => uidsInLoad.has(t.uid));
    return ordered.length > 0 ? ordered : teachers;
  }, [teachers, config.teacherLoads]);

  const [selectedTeacherUid, setSelectedTeacherUid] = useState<string>(
    teachersWithLoad[0]?.uid || '',
  );
  const effectiveTeacherUid = teachers.some((t) => t.uid === selectedTeacherUid)
    ? selectedTeacherUid
    : teachersWithLoad[0]?.uid || '';

  const [activeBrush, setActiveBrush] = useState<ActiveBrush>(null);
  const [selectedDayFilter, setSelectedDayFilter] = useState<TimetableDay | 'ALL'>('ALL');

  const selectedTeacher = teachers.find((t) => t.uid === effectiveTeacherUid);
  const subjectMap = useMemo(
    () => new Map(subjects.map((s) => [s.id, s])),
    [subjects],
  );

  const teacherQuotaRows = useMemo(
    () =>
      effectiveTeacherUid
        ? computeTeacherQuotaRows({
            config,
            teacherUid: effectiveTeacherUid,
            subjects,
            rombels,
            subjectCodeMap,
            teacherCodeMap,
          })
        : [],
    [config, effectiveTeacherUid, subjects, rombels, subjectCodeMap, teacherCodeMap],
  );

  const handleCellClick = (day: TimetableDay, periodNo: number, rombel: RombelId) => {
    const cellKey = buildTimetableCellKey(day, periodNo, rombel);

    if (!activeBrush) {
      // Auto-select first quota row of current teacher if available
      if (teacherQuotaRows.length > 0) {
        const first = teacherQuotaRows[0];
        const nextEntry: TimetableCellEntry = {
          kind: 'lesson',
          subjectId: first.subjectId,
          teacherUid: first.teacherUid,
          teacherName: first.teacherName,
        };
        onChangeConfig((prev) => {
          const nextCells = { ...prev.cells };
          const cur = nextCells[cellKey];
          if (
            cur?.kind === 'lesson' &&
            cur.subjectId === nextEntry.subjectId &&
            cur.teacherUid === nextEntry.teacherUid
          ) {
            delete nextCells[cellKey];
          } else {
            nextCells[cellKey] = nextEntry;
          }
          return { ...prev, cells: nextCells };
        });
      }
      return;
    }

    onChangeConfig((prev) => {
      const nextCells = { ...prev.cells };
      if (activeBrush.mode === 'eraser') {
        delete nextCells[cellKey];
      } else if (activeBrush.mode === 'activity') {
        const cur = nextCells[cellKey];
        if (cur?.kind === 'activity' && cur.activityLabel === activeBrush.activityLabel) {
          delete nextCells[cellKey];
        } else {
          nextCells[cellKey] = {
            kind: 'activity',
            activityLabel: activeBrush.activityLabel,
          };
        }
      } else if (activeBrush.mode === 'lesson') {
        const cur = nextCells[cellKey];
        if (
          cur?.kind === 'lesson' &&
          cur.teacherUid === activeBrush.teacherUid &&
          cur.subjectId === activeBrush.subjectId
        ) {
          delete nextCells[cellKey];
        } else {
          nextCells[cellKey] = {
            kind: 'lesson',
            subjectId: activeBrush.subjectId,
            teacherUid: activeBrush.teacherUid,
            teacherName: activeBrush.teacherName,
          };
        }
      }
      return { ...prev, cells: nextCells };
    });
  };

  const handleClearDay = (day: TimetableDay) => {
    onChangeConfig((prev) => {
      const nextCells = { ...prev.cells };
      for (const k of Object.keys(nextCells)) {
        if (k.startsWith(`${day}_`)) {
          delete nextCells[k];
        }
      }
      return { ...prev, cells: nextCells };
    });
  };

  const visibleDays =
    selectedDayFilter === 'ALL'
      ? config.activeDays
      : config.activeDays.filter((d) => d === selectedDayFilter);

  if (rombels.length === 0) {
    return (
      <EmptyState
        title="Belum Ada Rombel Aktif"
        description="Impor atau tambahkan data siswa terlebih dahulu agar kolom kelas/rombel tersedia pada matriks jadwal."
      />
    );
  }

  return (
    <AnimatedSection className="space-y-4">
      {/* Sticky Top Control Bar — Mirroring EDIT JADWAL Rows 1–7 (Guru, Kode, Mapel, Kode Input, Jam, Sisa, Per Kelas) */}
      <div className="bg-white border border-slate-200/80 rounded-xl p-4 space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <label
              htmlFor="matrix-teacher-select"
              className="text-xs font-semibold text-slate-700 whitespace-nowrap"
            >
              Pilih Guru:
            </label>
            <select
              id="matrix-teacher-select"
              value={effectiveTeacherUid}
              onChange={(e) => {
                setSelectedTeacherUid(e.target.value);
                setActiveBrush(null);
              }}
              className={`${SELECT_CLS} h-9 text-xs min-w-[230px]`}
            >
              {teachers.map((t) => (
                <option key={t.uid} value={t.uid}>
                  [{t.code}] {t.name}
                </option>
              ))}
            </select>
            {selectedTeacher && (
              <StatusBadge tone="sky">Kode Guru: {selectedTeacher.code}</StatusBadge>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {onOpenManualModal && (
              <button type="button" onClick={onOpenManualModal} className={BTN_SECONDARY}>
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Tambah Manual</span>
              </button>
            )}
            {onOpenCopyModal && (
              <button type="button" onClick={onOpenCopyModal} className={BTN_SECONDARY}>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Salin Pola</span>
              </button>
            )}
            <span className="hidden sm:inline text-slate-200 mx-0.5">|</span>
            {SPECIAL_TIMETABLE_ACTIVITIES.slice(0, 3).map((act) => {
              const isSelected =
                activeBrush?.mode === 'activity' && activeBrush.activityLabel === act.label;
              return (
                <button
                  key={act.code}
                  type="button"
                  onClick={() =>
                    setActiveBrush(
                      isSelected ? null : { mode: 'activity', activityLabel: act.label },
                    )
                  }
                  className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border transition-colors ${
                    isSelected
                      ? 'bg-amber-600 border-amber-600 text-white'
                      : 'bg-amber-50/70 border-amber-200 text-amber-900 hover:bg-amber-100'
                  }`}
                >
                  {act.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() =>
                setActiveBrush(activeBrush?.mode === 'eraser' ? null : { mode: 'eraser' })
              }
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border transition-colors ${
                activeBrush?.mode === 'eraser'
                  ? 'bg-rose-700 border-rose-700 text-white'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Eraser className="w-3 h-3" aria-hidden="true" />
              <span>Hapus Sel</span>
            </button>
          </div>
        </div>

        {/* Quota & Brush Table for Selected Teacher */}
        {teacherQuotaRows.length === 0 ? (
          <div className="p-3.5 rounded-lg bg-slate-50 border border-dashed border-slate-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
            <span className="text-slate-600">
              Guru <strong>{selectedTeacher?.name || '-'}</strong> belum memiliki alokasi mata pelajaran pada tab <strong>Pembagian Jam</strong>.
            </span>
            <button type="button" onClick={onGoToPembagian} className={BTN_SECONDARY}>
              Atur Pembagian Jam
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                  <th className="py-2 px-2.5 text-left">Mata Pelajaran (Klik untuk pilih kuas)</th>
                  <th className="py-2 px-2 text-center w-20">Kode Input</th>
                  <th className="py-2 px-2 text-center w-14">Jam</th>
                  <th className="py-2 px-2 text-center w-14">Sisa</th>
                  {rombels.map((r) => (
                    <th key={r} className="py-2 px-1.5 text-center font-mono min-w-[46px]">
                      {r}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {teacherQuotaRows.map((qRow) => {
                  const isActiveBrush =
                    activeBrush?.mode === 'lesson' &&
                    activeBrush.teacherUid === qRow.teacherUid &&
                    activeBrush.subjectId === qRow.subjectId;
                  return (
                    <tr
                      key={qRow.loadRowId}
                      onClick={() =>
                        setActiveBrush(
                          isActiveBrush
                            ? null
                            : {
                                mode: 'lesson',
                                teacherUid: qRow.teacherUid,
                                teacherName: qRow.teacherName,
                                subjectId: qRow.subjectId,
                                compactCode: qRow.compactCode,
                                subjectName: qRow.subjectName,
                              },
                        )
                      }
                      className={`cursor-pointer transition-colors ${
                        isActiveBrush
                          ? 'bg-sky-50 ring-1 ring-inset ring-sky-400'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-2 px-2.5 font-medium text-slate-900">
                        <div className="flex items-center gap-2">
                          <Paintbrush
                            className={`w-3.5 h-3.5 shrink-0 ${
                              isActiveBrush ? 'text-sky-800' : 'text-slate-300'
                            }`}
                            aria-hidden="true"
                          />
                          <span className="truncate">{qRow.subjectName}</span>
                          {isActiveBrush && (
                            <span className="px-1.5 py-0.5 rounded bg-sky-800 text-white text-[10px] font-semibold">
                              Kuas Aktif
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2 px-2 text-center font-mono font-bold text-sky-900">
                        {qRow.compactCode}
                      </td>
                      <td className="py-2 px-2 text-center font-mono text-slate-700">
                        {qRow.totalTargetJp}
                      </td>
                      <td className="py-2 px-2 text-center font-mono font-semibold">
                        {qRow.totalRemainingJp === 0 && qRow.totalTargetJp > 0 ? (
                          <span className="text-emerald-700">OK</span>
                        ) : qRow.totalRemainingJp < 0 ? (
                          <span className="text-rose-700">{qRow.totalRemainingJp}</span>
                        ) : (
                          <span className="text-amber-700">{qRow.totalRemainingJp}</span>
                        )}
                      </td>
                      {rombels.map((r) => {
                        const cell = qRow.byRombel[r];
                        return (
                          <td key={r} className="py-1.5 px-1 text-center font-mono">
                            {cell.status === 'ok' ? (
                              <span className="inline-flex px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                OK
                              </span>
                            ) : cell.status === 'over' ? (
                              <span
                                title={`Melebihi jatah (${cell.scheduledJp}/${cell.targetJp})`}
                                className="inline-flex px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold"
                              >
                                !!!
                              </span>
                            ) : cell.status === 'under' ? (
                              <span
                                title={`Tersisa ${cell.remainingJp} JP dari ${cell.targetJp} JP`}
                                className="inline-flex px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-900 text-[10px] font-semibold"
                              >
                                {cell.remainingJp}
                              </span>
                            ) : (
                              <span className="text-slate-300">·</span>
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
        )}

        {/* Active Brush Indicator & Day Filter */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
          <div className="flex items-center gap-2 text-slate-600">
            <Sparkles className="w-3.5 h-3.5 text-sky-700 shrink-0" aria-hidden="true" />
            {activeBrush?.mode === 'lesson' ? (
              <span>
                Kuas aktif:{' '}
                <strong className="font-mono text-sky-900">{activeBrush.compactCode}</strong> (
                {activeBrush.subjectName} — {activeBrush.teacherName}). Klik sel di bawah untuk menempatkan/menghapus.
              </span>
            ) : activeBrush?.mode === 'activity' ? (
              <span>
                Kuas kegiatan: <strong className="text-amber-900">{activeBrush.activityLabel}</strong>. Klik sel untuk menempatkan.
              </span>
            ) : activeBrush?.mode === 'eraser' ? (
              <span className="text-rose-800 font-medium">
                Mode Hapus Sel aktif — klik sel mana pun untuk mengosongkan.
              </span>
            ) : (
              <span>
                Klik salah satu baris mata pelajaran di atas untuk memilih kuas, lalu klik sel pada matriks jadwal.
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setSelectedDayFilter('ALL')}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-md ${
                selectedDayFilter === 'ALL'
                  ? 'bg-sky-800 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Semua Hari
            </button>
            {config.activeDays.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setSelectedDayFilter(d)}
                className={`px-2 py-1 text-[11px] font-medium rounded-md ${
                  selectedDayFilter === d
                    ? 'bg-sky-800 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {getTimetableDayLabel(d)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Live Conflict Banner (`!!! BENTROK GURU`) */}
      {conflicts.length > 0 ? (
        <div
          role="alert"
          className="bg-rose-50 border border-rose-200 rounded-xl p-4 space-y-2 text-xs text-rose-900"
        >
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" aria-hidden="true" />
            <span>
              Terdeteksi {conflicts.length} Bentrok Jadwal Guru (Guru yang sama di dua kelas pada jam yang sama):
            </span>
          </div>
          <ul className="list-disc pl-5 space-y-1">
            {conflicts.slice(0, 8).map((c, idx) => (
              <li key={idx}>
                <strong>{c.dayLabel}</strong> Jam ke-{c.periodNo} ({c.timeRange}):{' '}
                <strong>{c.teacherName}</strong> bentrok di kelas{' '}
                <span className="font-mono font-bold">{c.rombels.join(' & ')}</span>.
              </li>
            ))}
            {conflicts.length > 8 && (
              <li className="italic">...dan {conflicts.length - 8} bentrok lainnya.</li>
            )}
          </ul>
        </div>
      ) : (
        <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-xl px-4 py-2.5 text-xs text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
          <span>Tidak ada bentrok jadwal guru di seluruh hari dan kelas aktif.</span>
        </div>
      )}

      {/* Interactive 6-Day Matrix Grid */}
      <div
        className={`grid gap-4 ${
          selectedDayFilter === 'ALL' ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'
        }`}
      >
        {visibleDays.map((day) => (
          <div
            key={day}
            className="bg-white border border-slate-200/80 rounded-xl overflow-hidden"
          >
            <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200/80 text-slate-900 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide">
                {getTimetableDayLabel(day)}
              </span>
              <button
                type="button"
                onClick={() => handleClearDay(day)}
                title={`Kosongkan seluruh jadwal hari ${getTimetableDayLabel(day)}`}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
              >
                <Trash2 className="w-3 h-3" aria-hidden="true" />
                <span>Bersihkan</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-[11px] border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
                    <th className="py-2 px-1.5 text-center w-8 border-r border-slate-200">No</th>
                    <th className="py-2 px-2 text-left w-[88px] border-r border-slate-200">Waktu</th>
                    {rombels.map((r) => (
                      <th
                        key={r}
                        className="py-2 px-1 text-center font-mono min-w-[52px] border-r last:border-r-0 border-slate-200"
                      >
                        {r}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {config.periods.map((p) => {
                    const timeRange = `${p.startTime}-${p.endTime}`;
                    if (p.isBreak) {
                      return (
                        <tr key={p.periodNo} className="bg-amber-50/70 text-amber-900">
                          <td className="py-1.5 px-1.5 text-center font-mono border-r border-amber-200/70">
                            {p.periodNo}
                          </td>
                          <td className="py-1.5 px-2 font-mono whitespace-nowrap border-r border-amber-200/70">
                            {timeRange}
                          </td>
                          <td
                            colSpan={rombels.length}
                            className="py-1.5 px-2 text-center font-semibold uppercase tracking-wide"
                          >
                            {p.label || 'ISTIRAHAT'}
                          </td>
                        </tr>
                      );
                    }

                    return (
                      <tr key={p.periodNo} className="hover:bg-slate-50/40">
                        <td className="py-1 px-1.5 text-center font-mono text-slate-500 border-r border-slate-200">
                          {p.periodNo}
                        </td>
                        <td className="py-1 px-2 font-mono text-slate-600 whitespace-nowrap border-r border-slate-200">
                          {timeRange}
                        </td>
                        {rombels.map((r) => {
                          const key = buildTimetableCellKey(day, p.periodNo, r);
                          const entry = config.cells[key];
                          const code = formatCompactTimetableCode(
                            entry,
                            subjectCodeMap,
                            teacherCodeMap,
                          );
                          const isConflict = conflictCellKeys.has(key);
                          const isSelectedTeacherCell = Boolean(
                            effectiveTeacherUid &&
                              entry?.kind === 'lesson' &&
                              entry.teacherUid === effectiveTeacherUid,
                          );
                          const tooltipText =
                            entry?.kind === 'lesson'
                              ? `${subjectMap.get(entry.subjectId || '')?.name || entry.subjectId} — ${entry.teacherName || ''}${isConflict ? ' (BENTROK GURU!)' : ''}`
                              : entry?.activityLabel || `Klik untuk isi ${getTimetableDayLabel(day)} Jam ${p.periodNo} Kelas ${r}`;

                          return (
                            <td
                              key={r}
                              className="p-0.5 border-r last:border-r-0 border-slate-100"
                            >
                              <button
                                type="button"
                                onClick={() => handleCellClick(day, p.periodNo, r)}
                                title={tooltipText}
                                className={`w-full min-h-[30px] px-1 rounded-md font-mono text-[11px] transition-colors flex items-center justify-center ${
                                  isConflict
                                    ? 'bg-rose-100 text-rose-900 font-bold ring-1 ring-rose-400'
                                    : isSelectedTeacherCell
                                      ? 'bg-sky-100 text-sky-950 font-bold ring-1 ring-sky-300'
                                      : entry?.kind === 'activity'
                                        ? 'bg-amber-50 text-amber-900 font-semibold text-[10px] hover:bg-amber-100'
                                        : code
                                          ? 'bg-slate-100/90 text-slate-900 font-semibold hover:bg-sky-50'
                                          : 'text-slate-300 hover:bg-sky-50/70 hover:text-sky-700'
                                }`}
                              >
                                {isConflict ? `${code}!` : code || '+'}
                              </button>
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
        ))}
      </div>
    </AnimatedSection>
  );
};
