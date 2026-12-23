import React, { useMemo, useState } from 'react';
import {
  Clock,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type {
  RombelId,
  SchoolTimetableConfig,
  SubjectInfo,
  TeachingAssignment,
  TimetableDay,
  TimetablePeriodSlot,
  TimetableTeacherLoadRow,
} from '../../types/rapor';
import {
  AnimatedSection,
  BTN_PRIMARY,
  BTN_SECONDARY,
  FormField,
  INPUT_CLS,
  SELECT_CLS,
  StatusBadge,
} from '../../shared/components';
import {
  computeCurriculumAllocationCheck,
  DEFAULT_TIMETABLE_PERIODS,
  mergeTeacherLoadsFromAssignments,
  TIMETABLE_DAYS,
  type TimetableTeacherDirectoryItem,
} from '../../utils/timetable';

// ============================================================
// 1. PEMBAGIAN JAM & STRUKTUR KURIKULUM (`KURIKULUM` + `PEMBAGIAN JAM`)
// ============================================================

interface TimetableCurriculumLoadPanelProps {
  config: SchoolTimetableConfig;
  subjects: SubjectInfo[];
  rombels: RombelId[];
  teachers: TimetableTeacherDirectoryItem[];
  assignments: TeachingAssignment[];
  subjectCodeMap: Record<string, string>;
  teacherCodeMap: Record<string, number>;
  onChangeConfig: (updater: (prev: SchoolTimetableConfig) => SchoolTimetableConfig) => void;
}

export const TimetableCurriculumLoadPanel: React.FC<TimetableCurriculumLoadPanelProps> = ({
  config,
  subjects,
  rombels,
  teachers,
  assignments,
  subjectCodeMap,
  teacherCodeMap,
  onChangeConfig,
}) => {
  const [subMode, setSubMode] = useState<'pembagian' | 'kurikulum'>('pembagian');
  const [newTeacherUid, setNewTeacherUid] = useState<string>(teachers[0]?.uid || '');
  const [newSubjectId, setNewSubjectId] = useState<string>(
    subjects.find((s) => s.isActive !== false)?.id || '',
  );

  const activeSubjects = useMemo(
    () => subjects.filter((s) => s.isActive !== false),
    [subjects],
  );
  const subjectMap = useMemo(
    () => new Map(subjects.map((s) => [s.id, s])),
    [subjects],
  );

  const rombelChecks = useMemo(
    () => computeCurriculumAllocationCheck(config, rombels),
    [config, rombels],
  );

  const teacherTotalsByUid = useMemo(() => {
    const totals = new Map<string, number>();
    for (const row of config.teacherLoads) {
      const sum = rombels.reduce((acc, r) => acc + (row.hoursByRombel?.[r] || 0), 0);
      totals.set(row.teacherUid, (totals.get(row.teacherUid) || 0) + sum);
    }
    return totals;
  }, [config.teacherLoads, rombels]);

  const handleImportFromAssignments = () => {
    onChangeConfig((prev) => ({
      ...prev,
      teacherLoads: mergeTeacherLoadsFromAssignments({
        existingLoads: prev.teacherLoads,
        assignments,
        subjects,
        academicYear: prev.academicYear,
        semester: prev.semester,
      }),
    }));
  };

  const handleAddLoadRow = () => {
    if (!newTeacherUid || !newSubjectId) return;
    const teacher = teachers.find((t) => t.uid === newTeacherUid);
    if (!teacher) return;
    const alreadyExists = config.teacherLoads.some(
      (r) => r.teacherUid === newTeacherUid && r.subjectId === newSubjectId,
    );
    if (alreadyExists) return;
    const nextRow: TimetableTeacherLoadRow = {
      id: `load_${newTeacherUid}_${newSubjectId}_${Date.now().toString(36)}`,
      teacherUid: newTeacherUid,
      teacherName: teacher.name,
      subjectId: newSubjectId,
      hoursByRombel: {},
    };
    onChangeConfig((prev) => ({
      ...prev,
      teacherLoads: [...prev.teacherLoads, nextRow],
    }));
  };

  const handleUpdateLoadHours = (rowId: string, rombel: RombelId, rawVal: string) => {
    const parsed = rawVal === '' ? 0 : Math.max(0, Math.min(40, Math.round(Number(rawVal) || 0)));
    onChangeConfig((prev) => ({
      ...prev,
      teacherLoads: prev.teacherLoads.map((row) =>
        row.id === rowId
          ? {
              ...row,
              hoursByRombel: {
                ...row.hoursByRombel,
                [rombel]: parsed,
              },
            }
          : row,
      ),
    }));
  };

  const handleDeleteLoadRow = (rowId: string) => {
    onChangeConfig((prev) => ({
      ...prev,
      teacherLoads: prev.teacherLoads.filter((r) => r.id !== rowId),
    }));
  };

  const handleUpdateCurriculumJp = (subjectId: string, rombel: RombelId, rawVal: string) => {
    const parsed = rawVal === '' ? 0 : Math.max(0, Math.min(40, Math.round(Number(rawVal) || 0)));
    onChangeConfig((prev) => ({
      ...prev,
      curriculumTargetJp: {
        ...prev.curriculumTargetJp,
        [subjectId]: {
          ...(prev.curriculumTargetJp[subjectId] || {}),
          [rombel]: parsed,
        },
      },
    }));
  };

  return (
    <AnimatedSection className="space-y-5">
      {/* Sub-mode switcher: Pembagian Jam vs Struktur Kurikulum */}
      <div className="bg-white border border-slate-200/80 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setSubMode('pembagian')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              subMode === 'pembagian'
                ? 'bg-sky-800 text-white shadow-xs'
                : 'text-slate-700 hover:bg-white'
            }`}
          >
            Pembagian Jam Guru ({config.teacherLoads.length})
          </button>
          <button
            type="button"
            onClick={() => setSubMode('kurikulum')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              subMode === 'kurikulum'
                ? 'bg-sky-800 text-white shadow-xs'
                : 'text-slate-700 hover:bg-white'
            }`}
          >
            Struktur Kurikulum (Target JP/Pekan)
          </button>
        </div>

        {subMode === 'pembagian' && (
          <button
            type="button"
            onClick={handleImportFromAssignments}
            className={BTN_SECONDARY}
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Tarik dari Penugasan Guru</span>
          </button>
        )}
      </div>

      {subMode === 'pembagian' ? (
        <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-end justify-between gap-3 bg-slate-50/60">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Pembagian Jam Mengajar Guru × Mapel × Kelas
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Baris atas otomatis memeriksa total JP terbagi terhadap Struktur Kurikulum: <strong>OK</strong> jika pas, <strong>!!!</strong> jika melebihi target.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Pilih guru untuk ditambah ke pembagian jam"
                value={newTeacherUid}
                onChange={(e) => setNewTeacherUid(e.target.value)}
                className={`${SELECT_CLS} h-9 text-xs min-w-[180px]`}
              >
                {teachers.map((t) => (
                  <option key={t.uid} value={t.uid}>
                    [{t.code}] {t.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Pilih mata pelajaran untuk ditambah ke pembagian jam"
                value={newSubjectId}
                onChange={(e) => setNewSubjectId(e.target.value)}
                className={`${SELECT_CLS} h-9 text-xs min-w-[180px]`}
              >
                {activeSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    [{subjectCodeMap[s.id] || s.code}] {s.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleAddLoadRow}
                disabled={!newTeacherUid || !newSubjectId}
                className={BTN_PRIMARY}
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Tambah Baris</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                {/* Reconciliation Row (mirroring PEMBAGIAN JAM Row 3) */}
                <tr className="bg-slate-50 border-b border-slate-200">
                  <th colSpan={3} className="py-2 px-3 text-right text-[11px] font-semibold text-slate-600">
                    Cek vs Kurikulum:
                  </th>
                  {rombelChecks.map((chk) => (
                    <th key={chk.rombel} className="py-2 px-1.5 text-center font-mono">
                      {chk.status === 'ok' ? (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                          OK
                        </span>
                      ) : chk.status === 'over' ? (
                        <span
                          title={`Melebihi target kurikulum (${chk.distributedTotal}/${chk.curriculumTargetTotal} JP)`}
                          className="inline-flex items-center px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[11px] font-bold"
                        >
                          !!! ({chk.distributedTotal})
                        </span>
                      ) : chk.status === 'under' ? (
                        <span
                          title={`Terbagi ${chk.distributedTotal} dari target ${chk.curriculumTargetTotal} JP`}
                          className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[11px] font-semibold"
                        >
                          {chk.distributedTotal}/{chk.curriculumTargetTotal}
                        </span>
                      ) : (
                        <span className="text-slate-400 text-[11px]">0</span>
                      )}
                    </th>
                  ))}
                  <th colSpan={3} className="py-2 px-2 text-left text-[11px] text-slate-500">
                    Total JP/pekan
                  </th>
                </tr>

                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-[11px] font-semibold">
                  <th className="py-2.5 px-2.5 text-center w-12">Kode</th>
                  <th className="py-2.5 px-3 text-left min-w-[170px]">Nama Guru</th>
                  <th className="py-2.5 px-3 text-left min-w-[160px]">Mata Pelajaran</th>
                  {rombels.map((r) => (
                    <th key={r} className="py-2.5 px-1.5 text-center font-mono min-w-[54px]">
                      {r}
                    </th>
                  ))}
                  <th className="py-2.5 px-2.5 text-center w-16">Jumlah</th>
                  <th className="py-2.5 px-2.5 text-center w-16">Total</th>
                  <th className="py-2.5 px-2 text-center w-10">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80">
                {config.teacherLoads.length === 0 ? (
                  <tr>
                    <td
                      colSpan={rombels.length + 6}
                      className="py-10 px-4 text-center text-slate-500"
                    >
                      Belum ada baris pembagian jam mengajar. Klik{' '}
                      <strong className="text-slate-800">Tarik dari Penugasan Guru</strong> atau tambahkan baris manual di atas.
                    </td>
                  </tr>
                ) : (
                  config.teacherLoads.map((row) => {
                    const sub = subjectMap.get(row.subjectId);
                    const subLetter = subjectCodeMap[row.subjectId] || '?';
                    const tCode = teacherCodeMap[row.teacherUid];
                    const rowSum = rombels.reduce(
                      (acc, r) => acc + (row.hoursByRombel?.[r] || 0),
                      0,
                    );
                    const teacherTotal = teacherTotalsByUid.get(row.teacherUid) || 0;
                    return (
                      <tr key={row.id} className="hover:bg-slate-50/70">
                        <td className="py-2 px-2.5 text-center font-mono font-bold text-sky-800">
                          {tCode ? `${subLetter}${tCode}` : subLetter}
                        </td>
                        <td className="py-2 px-3 font-medium text-slate-900">
                          {row.teacherName}
                        </td>
                        <td className="py-2 px-3 text-slate-700">
                          {sub?.name || row.subjectId}
                        </td>
                        {rombels.map((r) => (
                          <td key={r} className="py-1.5 px-1 text-center">
                            <input
                              type="number"
                              min={0}
                              max={40}
                              aria-label={`JP ${row.teacherName} ${sub?.name || row.subjectId} kelas ${r}`}
                              value={row.hoursByRombel?.[r] || ''}
                              onChange={(e) => handleUpdateLoadHours(row.id, r, e.target.value)}
                              placeholder="0"
                              className="w-12 h-8 text-center font-mono tabular-nums text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-700"
                            />
                          </td>
                        ))}
                        <td className="py-2 px-2.5 text-center font-mono font-semibold text-slate-900">
                          {rowSum}
                        </td>
                        <td className="py-2 px-2.5 text-center font-mono font-bold text-sky-900 bg-sky-50/40">
                          {teacherTotal}
                        </td>
                        <td className="py-2 px-2 text-center">
                          <button
                            type="button"
                            onClick={() => handleDeleteLoadRow(row.id)}
                            aria-label={`Hapus baris ${row.teacherName} ${sub?.name || ''}`}
                            className="w-7 h-7 inline-flex items-center justify-center rounded-md text-slate-400 hover:text-rose-700 hover:bg-rose-50 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* STRUKTUR KURIKULUM (Target JP per Pekan per Mapel × Kelas) */
        <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-slate-50/60">
            <h3 className="text-sm font-semibold text-slate-900">
              Struktur Kurikulum — Alokasi Waktu per Pekan (JP)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Tentukan target JP per pekan untuk setiap mata pelajaran dan rombel. Total per kolom digunakan otomatis untuk memverifikasi Pembagian Jam Guru.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-[11px] font-semibold">
                  <th className="py-2.5 px-2.5 text-center w-12">Kode</th>
                  <th className="py-2.5 px-3 text-left min-w-[200px]">Mata Pelajaran</th>
                  {rombels.map((r) => (
                    <th key={r} className="py-2.5 px-1.5 text-center font-mono min-w-[54px]">
                      {r}
                    </th>
                  ))}
                  <th className="py-2.5 px-3 text-center w-20">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80">
                {activeSubjects.map((sub) => {
                  const perRombel = config.curriculumTargetJp[sub.id] || {};
                  const rowSum = rombels.reduce((acc, r) => acc + (perRombel[r] || 0), 0);
                  return (
                    <tr key={sub.id} className="hover:bg-slate-50/70">
                      <td className="py-2 px-2.5 text-center font-mono font-bold text-sky-800">
                        {subjectCodeMap[sub.id] || '-'}
                      </td>
                      <td className="py-2 px-3 font-medium text-slate-900">{sub.name}</td>
                      {rombels.map((r) => (
                        <td key={r} className="py-1.5 px-1 text-center">
                          <input
                            type="number"
                            min={0}
                            max={40}
                            aria-label={`Target JP ${sub.name} kelas ${r}`}
                            value={perRombel[r] || ''}
                            onChange={(e) => handleUpdateCurriculumJp(sub.id, r, e.target.value)}
                            placeholder="0"
                            className="w-12 h-8 text-center font-mono tabular-nums text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-700"
                          />
                        </td>
                      ))}
                      <td className="py-2 px-3 text-center font-mono font-semibold text-slate-900">
                        {rowSum}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 border-t-2 border-slate-300 font-bold text-slate-900">
                  <td colSpan={2} className="py-2.5 px-3 text-right">
                    Jumlah JP Kurikulum / Pekan
                  </td>
                  {rombelChecks.map((chk) => (
                    <td key={chk.rombel} className="py-2.5 px-1.5 text-center font-mono text-sky-900">
                      {chk.curriculumTargetTotal}
                    </td>
                  ))}
                  <td className="py-2.5 px-3 text-center font-mono text-sky-900">
                    {rombelChecks.reduce((acc, c) => acc + c.curriculumTargetTotal, 0)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </AnimatedSection>
  );
};

// ============================================================
// 2. ALOKASI WAKTU, PENGATURAN CETAK & REFERENSI KODE (`ALOKASI WAKTU` + `HOME`)
// ============================================================

interface TimetableSettingsPanelProps {
  config: SchoolTimetableConfig;
  subjects: SubjectInfo[];
  teachers: TimetableTeacherDirectoryItem[];
  subjectCodeMap: Record<string, string>;
  onChangeConfig: (updater: (prev: SchoolTimetableConfig) => SchoolTimetableConfig) => void;
}

export const TimetableSettingsPanel: React.FC<TimetableSettingsPanelProps> = ({
  config,
  subjects,
  teachers,
  subjectCodeMap,
  onChangeConfig,
}) => {
  const handleToggleDay = (day: TimetableDay) => {
    onChangeConfig((prev) => {
      const exists = prev.activeDays.includes(day);
      if (exists && prev.activeDays.length <= 1) return prev;
      const next = exists
        ? prev.activeDays.filter((d) => d !== day)
        : [...prev.activeDays, day].sort((a, b) => a - b);
      return { ...prev, activeDays: next };
    });
  };

  const handleUpdatePeriod = (
    periodNo: number,
    patch: Partial<TimetablePeriodSlot>,
  ) => {
    onChangeConfig((prev) => ({
      ...prev,
      periods: prev.periods.map((p) =>
        p.periodNo === periodNo ? { ...p, ...patch } : p,
      ),
    }));
  };

  const handleAddPeriod = () => {
    onChangeConfig((prev) => {
      if (prev.periods.length >= 20) return prev;
      const last = prev.periods[prev.periods.length - 1];
      const nextNo = last ? last.periodNo + 1 : 1;
      return {
        ...prev,
        periods: [
          ...prev.periods,
          {
            periodNo: nextNo,
            startTime: last?.endTime || '15:40',
            endTime: '16:20',
            isBreak: false,
            label: '',
          },
        ],
      };
    });
  };

  const handleRemoveLastPeriod = () => {
    onChangeConfig((prev) => {
      if (prev.periods.length <= 1) return prev;
      return {
        ...prev,
        periods: prev.periods.slice(0, -1),
      };
    });
  };

  const handleResetPeriods = () => {
    onChangeConfig((prev) => ({
      ...prev,
      periods: DEFAULT_TIMETABLE_PERIODS.map((p) => ({ ...p })),
    }));
  };

  return (
    <AnimatedSection className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Kiri: Pengaturan Detail Cetak & Hari Aktif (HOME sheet) */}
        <div className="lg:col-span-5 bg-white border border-slate-200/80 rounded-xl p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Pengaturan Header &amp; Tanda Tangan Jadwal
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Digunakan pada halaman Cetak Jadwal Induk, Jadwal per Kelas, dan Jadwal per Guru.
            </p>
          </div>

          <div className="space-y-3">
            <FormField label="Nama Waka Kurikulum">
              <input
                id="tt-waka-name"
                type="text"
                value={config.meta.wakaKurikulumName}
                onChange={(e) =>
                  onChangeConfig((prev) => ({
                    ...prev,
                    meta: { ...prev.meta, wakaKurikulumName: e.target.value },
                  }))
                }
                placeholder="Contoh: Dra. Septiana Munawaroh"
                className={INPUT_CLS}
              />
            </FormField>

            <FormField label="NIP Waka Kurikulum (Opsional)">
              <input
                id="tt-waka-nip"
                type="text"
                value={config.meta.wakaKurikulumNip || ''}
                onChange={(e) =>
                  onChangeConfig((prev) => ({
                    ...prev,
                    meta: { ...prev.meta, wakaKurikulumNip: e.target.value },
                  }))
                }
                placeholder="-"
                className={INPUT_CLS}
              />
            </FormField>

            <div className="grid grid-cols-2 gap-3">
              <FormField label="Kecamatan">
                <input
                  id="tt-district"
                  type="text"
                  value={config.meta.district || ''}
                  onChange={(e) =>
                    onChangeConfig((prev) => ({
                      ...prev,
                      meta: { ...prev.meta, district: e.target.value },
                    }))
                  }
                  placeholder="Contoh: Tajurhalang"
                  className={INPUT_CLS}
                />
              </FormField>
              <FormField label="Kabupaten / Kota">
                <input
                  id="tt-regency"
                  type="text"
                  value={config.meta.regency || ''}
                  onChange={(e) =>
                    onChangeConfig((prev) => ({
                      ...prev,
                      meta: { ...prev.meta, regency: e.target.value },
                    }))
                  }
                  placeholder="Contoh: Bogor"
                  className={INPUT_CLS}
                />
              </FormField>
            </div>

            <FormField label="Tanggal Pengesahan Jadwal">
              <input
                id="tt-date"
                type="text"
                value={config.meta.scheduleDate}
                onChange={(e) =>
                  onChangeConfig((prev) => ({
                    ...prev,
                    meta: { ...prev.meta, scheduleDate: e.target.value },
                  }))
                }
                placeholder="Contoh: 21 Desember 2026"
                className={INPUT_CLS}
              />
            </FormField>

            <div className="pt-2 border-t border-slate-200">
              <p className="text-xs font-semibold text-slate-700 mb-2">
                Hari Sekolah Aktif ({config.activeDays.length} hari)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {TIMETABLE_DAYS.map((d) => {
                  const active = config.activeDays.includes(d.day);
                  return (
                    <button
                      key={d.day}
                      type="button"
                      onClick={() => handleToggleDay(d.day)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                        active
                          ? 'bg-sky-800 border-sky-800 text-white'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {d.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Kanan: Alokasi Waktu / Bell Schedule (ALOKASI WAKTU sheet) */}
        <div className="lg:col-span-7 bg-white border border-slate-200/80 rounded-xl overflow-hidden flex flex-col">
          <div className="p-4 border-b border-slate-200 bg-slate-50/60 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-sky-800" aria-hidden="true" />
                <span>Alokasi Waktu (Jam Pelajaran &amp; Istirahat)</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Atur jam mulai–selesai dan tandai slot istirahat agar otomatis dikecualikan dari deteksi bentrok.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={handleResetPeriods} className={BTN_SECONDARY}>
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset 14 Slot</span>
              </button>
              <button type="button" onClick={handleAddPeriod} className={BTN_PRIMARY}>
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Tambah Jam</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
            <table className="w-full text-xs border-collapse">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 z-10">
                <tr className="text-[11px] font-semibold text-slate-600">
                  <th className="py-2 px-2.5 text-center w-14">Jam Ke</th>
                  <th className="py-2 px-2 text-left">Mulai</th>
                  <th className="py-2 px-2 text-left">Selesai</th>
                  <th className="py-2 px-2 text-center w-20">Istirahat?</th>
                  <th className="py-2 px-2.5 text-left">Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {config.periods.map((p) => (
                  <tr
                    key={p.periodNo}
                    className={p.isBreak ? 'bg-amber-50/50' : 'hover:bg-slate-50/50'}
                  >
                    <td className="py-1.5 px-2.5 text-center font-mono font-semibold text-slate-700">
                      {p.periodNo}
                    </td>
                    <td className="py-1.5 px-2">
                      <input
                        type="time"
                        value={p.startTime}
                        onChange={(e) =>
                          handleUpdatePeriod(p.periodNo, { startTime: e.target.value })
                        }
                        className="h-8 px-2 font-mono text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-700"
                      />
                    </td>
                    <td className="py-1.5 px-2">
                      <input
                        type="time"
                        value={p.endTime}
                        onChange={(e) =>
                          handleUpdatePeriod(p.periodNo, { endTime: e.target.value })
                        }
                        className="h-8 px-2 font-mono text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-700"
                      />
                    </td>
                    <td className="py-1.5 px-2 text-center">
                      <input
                        type="checkbox"
                        checked={Boolean(p.isBreak)}
                        onChange={(e) =>
                          handleUpdatePeriod(p.periodNo, {
                            isBreak: e.target.checked,
                            label: e.target.checked && !p.label ? 'ISTIRAHAT' : p.label,
                          })
                        }
                        aria-label={`Jam ke-${p.periodNo} adalah istirahat`}
                        className="w-4 h-4 rounded border-slate-300 text-sky-800 focus:ring-sky-700"
                      />
                    </td>
                    <td className="py-1.5 px-2.5">
                      <input
                        type="text"
                        value={p.label || ''}
                        onChange={(e) =>
                          handleUpdatePeriod(p.periodNo, { label: e.target.value })
                        }
                        placeholder={p.isBreak ? 'ISTIRAHAT' : 'Keterangan opsional'}
                        className="w-full h-8 px-2.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-700"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {config.periods.length > 1 && (
            <div className="px-4 py-2.5 border-t border-slate-200 bg-slate-50/50 flex justify-between items-center text-xs text-slate-500">
              <span>Total {config.periods.length} slot waktu per hari</span>
              <button
                type="button"
                onClick={handleRemoveLastPeriod}
                className="text-rose-700 hover:underline font-medium"
              >
                Hapus Slot Terakhir (Jam {config.periods[config.periods.length - 1].periodNo})
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Referensi Kode Guru & Kode Mata Pelajaran */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <h4 className="text-xs font-semibold text-slate-900">Referensi Kode Guru (Otomatis)</h4>
            <StatusBadge tone="sky">{teachers.length} Guru</StatusBadge>
          </div>
          <div className="p-3.5 max-h-[260px] overflow-y-auto divide-y divide-slate-100 text-xs">
            {teachers.map((t) => (
              <div key={t.uid} className="py-1.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="inline-flex items-center justify-center w-7 h-6 rounded bg-sky-50 border border-sky-200 font-mono font-bold text-sky-900 shrink-0">
                    {t.code}
                  </span>
                  <span className="font-medium text-slate-900 truncate">{t.name}</span>
                </div>
                {t.email && <span className="text-slate-400 text-[11px] truncate">{t.email}</span>}
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <h4 className="text-xs font-semibold text-slate-900">
              Referensi Kode Mata Pelajaran (Master Mapel)
            </h4>
            <StatusBadge tone="sky">
              {subjects.filter((s) => s.isActive !== false).length} Mapel
            </StatusBadge>
          </div>
          <div className="p-3.5 max-h-[260px] overflow-y-auto divide-y divide-slate-100 text-xs">
            {subjects
              .filter((s) => s.isActive !== false)
              .map((s) => (
                <div key={s.id} className="py-1.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="inline-flex items-center justify-center w-7 h-6 rounded bg-slate-100 border border-slate-200 font-mono font-bold text-slate-800 shrink-0">
                      {subjectCodeMap[s.id] || '-'}
                    </span>
                    <span className="font-medium text-slate-900 truncate">{s.name}</span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-500 shrink-0">{s.code}</span>
                </div>
              ))}
          </div>
        </div>
      </div>
    </AnimatedSection>
  );
};
