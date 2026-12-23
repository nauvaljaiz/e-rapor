import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  GitCompare,
  GraduationCap,
  Layers,
  RotateCcw,
  Sliders,
  UserCheck,
} from 'lucide-react';
import {
  BTN_SECONDARY,
  EmptyState,
  SectionCard,
  StatStrip,
  StatusBadge,
} from '../../shared/components';
import {
  simulateKkmImpact,
  type AnalyticsReport,
  type StudentAnalyticsRow,
} from '../../utils/analytics';

function fmt(val: number | null, suffix = ''): string {
  if (val === null || Number.isNaN(val)) return '—';
  return `${val}${suffix}`;
}

function fmtDelta(val: number | null, suffix = ''): string {
  if (val === null || Number.isNaN(val)) return '—';
  return `${val > 0 ? '+' : ''}${val}${suffix}`;
}

// ============================================================
// 1. BOXPLOT & ADVANCED DISTRIBUTION STATISTICS (P10..P90, SKEWNESS)
// ============================================================

export const AnalyticsBoxplotAndStatsPanel: React.FC<{ report: AnalyticsReport }> = ({
  report,
}) => {
  const adv = report.advancedStats;
  const hasData = report.minScore !== null && report.maxScore !== null && adv.median !== null;

  const toX = (score: number) => 28 + (Math.max(0, Math.min(100, score)) / 100) * 544;

  return (
    <SectionCard
      title="Sebaran Persentil & Boxplot Nilai (P10 – P90)"
      description="Posisi kuartil, rentang antar-kuartil (IQR), koefisien variasi, dan arah kemencengan distribusi nilai."
      actions={
        <StatusBadge tone="sky">
          {adv.skewness !== null ? `Skewness ${adv.skewness > 0 ? '+' : ''}${adv.skewness}` : 'Statistik Lanjutan'}
        </StatusBadge>
      }
    >
      {!hasData ? (
        <EmptyState
          title="Belum Ada Data Distribusi"
          description="Isi minimal beberapa nilai akhir untuk melihat boxplot persentil dan bentuk sebaran nilai."
        />
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/40 p-3 overflow-x-auto">
            <svg
              viewBox="0 0 600 108"
              className="w-full min-w-[440px] h-auto"
              role="img"
              aria-label="Boxplot sebaran persentil nilai"
            >
              {/* Scale ticks 0..100 */}
              {[0, 20, 40, 60, 80, 100].map((tick) => {
                const x = toX(tick);
                return (
                  <g key={tick}>
                    <line
                      x1={x}
                      y1={18}
                      x2={x}
                      y2={82}
                      stroke="#e2e8f0"
                      strokeWidth="1"
                    />
                    <text
                      x={x}
                      y={98}
                      textAnchor="middle"
                      fontSize="10"
                      fill="#64748b"
                    >
                      {tick}
                    </text>
                  </g>
                );
              })}

              {/* KKM dashed reference line */}
              <line
                x1={toX(report.kkm)}
                y1={12}
                x2={toX(report.kkm)}
                y2={84}
                stroke="#d97706"
                strokeWidth="1.5"
                strokeDasharray="4 3"
              />
              <text
                x={toX(report.kkm)}
                y={10}
                textAnchor="middle"
                fontSize="9.5"
                fontWeight="600"
                fill="#b45309"
              >
                KKM {report.kkm}
              </text>

              {/* Whisker Min -> Max */}
              <line
                x1={toX(report.minScore!)}
                y1={50}
                x2={toX(report.maxScore!)}
                y2={50}
                stroke="#64748b"
                strokeWidth="2"
              />
              <line
                x1={toX(report.minScore!)}
                y1={40}
                x2={toX(report.minScore!)}
                y2={60}
                stroke="#64748b"
                strokeWidth="2"
              />
              <line
                x1={toX(report.maxScore!)}
                y1={40}
                x2={toX(report.maxScore!)}
                y2={60}
                stroke="#64748b"
                strokeWidth="2"
              />

              {/* P10 -> P90 soft band */}
              {adv.p10 !== null && adv.p90 !== null && (
                <rect
                  x={toX(adv.p10)}
                  y={42}
                  width={Math.max(2, toX(adv.p90) - toX(adv.p10))}
                  height={16}
                  rx={4}
                  fill="#bae6fd"
                  fillOpacity="0.65"
                />
              )}

              {/* Q1 -> Q3 IQR Box */}
              {adv.q1 !== null && adv.q3 !== null && (
                <rect
                  x={toX(adv.q1)}
                  y={32}
                  width={Math.max(4, toX(adv.q3) - toX(adv.q1))}
                  height={36}
                  rx={6}
                  fill="#0369a1"
                  fillOpacity="0.18"
                  stroke="#0369a1"
                  strokeWidth="2"
                />
              )}

              {/* Median vertical bar */}
              <line
                x1={toX(adv.median!)}
                y1={30}
                x2={toX(adv.median!)}
                y2={70}
                stroke="#0c4a6e"
                strokeWidth="3"
              />

              {/* Mean diamond marker */}
              {report.meanScore !== null && (
                <polygon
                  points={`${toX(report.meanScore)},44 ${toX(report.meanScore) + 5},50 ${toX(report.meanScore)},56 ${toX(report.meanScore) - 5},50`}
                  fill="#059669"
                  stroke="#ffffff"
                  strokeWidth="1"
                />
              )}
            </svg>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-xs">
            {[
              { label: 'Min', value: fmt(report.minScore) },
              { label: 'P10', value: fmt(adv.p10) },
              { label: 'Q1 (25%)', value: fmt(adv.q1) },
              { label: 'Median', value: fmt(adv.median), highlight: true },
              { label: 'Q3 (75%)', value: fmt(adv.q3) },
              { label: 'P90', value: fmt(adv.p90) },
              { label: 'Maks', value: fmt(report.maxScore) },
            ].map((cell) => (
              <div
                key={cell.label}
                className={`rounded-lg border px-2.5 py-2 text-center ${
                  cell.highlight
                    ? 'border-sky-300 bg-sky-50/70 text-sky-900'
                    : 'border-slate-200/80 bg-white text-slate-800'
                }`}
              >
                <div className="text-[11px] text-slate-500">{cell.label}</div>
                <div className="font-mono font-bold tabular-nums mt-0.5">{cell.value}</div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-2.5 text-xs">
            <div className="text-slate-700">
              <span className="font-semibold text-slate-900">Bentuk Distribusi: </span>
              {adv.skewnessLabel}
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-600 font-mono tabular-nums">
              <span>IQR: {fmt(adv.iqr)}</span>
              <span>Rentang: {fmt(adv.range)}</span>
              <span>CV: {fmt(adv.cvPct, '%')}</span>
            </div>
          </div>
        </div>
      )}
    </SectionCard>
  );
};

// ============================================================
// 2. INTERACTIVE WHAT-IF KKM SIMULATOR
// ============================================================

export const AnalyticsKkmSimulatorPanel: React.FC<{ report: AnalyticsReport }> = ({
  report,
}) => {
  const [simKkm, setSimKkm] = useState<number>(report.kkm);

  // Keep reset convenient when baseline changes
  const sim = useMemo(() => simulateKkmImpact(report, simKkm), [report, simKkm]);
  const isModified = simKkm !== report.kkm;

  const affectedSubjects = useMemo(
    () =>
      [...sim.bySubject]
        .filter((s) => s.simulatedPassRate !== null)
        .sort((a, b) => Math.abs(b.deltaPassRate ?? 0) - Math.abs(a.deltaPassRate ?? 0))
        .slice(0, 6),
    [sim.bySubject],
  );

  return (
    <SectionCard
      title="Simulator Dampak KKM (What-If Analysis)"
      description="Uji simulasi perubahan batas KKM terhadap tingkat ketuntasan dan jumlah siswa remedial tanpa mengubah pengaturan asli."
      actions={
        <div className="flex items-center gap-2">
          <StatusBadge tone={isModified ? 'amber' : 'neutral'}>
            {isModified ? `Simulasi KKM ${simKkm} (Asli ${report.kkm})` : `KKM Asli ${report.kkm}`}
          </StatusBadge>
          {isModified && (
            <button
              type="button"
              onClick={() => setSimKkm(report.kkm)}
              className={BTN_SECONDARY}
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset</span>
            </button>
          )}
        </div>
      }
    >
      {report.totalGradedEntries === 0 ? (
        <EmptyState
          title="Belum Ada Nilai untuk Disimulasikan"
          description="Isi nilai siswa terlebih dahulu agar simulator KKM dapat memproyeksikan dampak ketuntasan."
        />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center gap-4 rounded-xl bg-slate-50 border border-slate-200/80 p-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <Sliders className="w-4 h-4 text-sky-700 shrink-0" aria-hidden="true" />
              <div>
                <div className="text-xs font-semibold text-slate-900">
                  Target KKM Simulasi:{' '}
                  <span className="font-mono text-sky-700 text-sm">{simKkm}</span>
                </div>
                <div className="text-[11px] text-slate-500">
                  Geser slider atau pilih preset untuk melihat perubahan ketuntasan secara instan.
                </div>
              </div>
            </div>
            <div className="flex-1 flex items-center gap-3">
              <span className="text-[11px] font-mono text-slate-500">55</span>
              <input
                type="range"
                min={55}
                max={90}
                step={1}
                value={simKkm}
                onChange={(e) => setSimKkm(Number(e.target.value))}
                aria-label="Slider Simulasi KKM"
                className="flex-1 accent-sky-700 cursor-pointer"
              />
              <span className="text-[11px] font-mono text-slate-500">90</span>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {[65, 70, 75, 80, 85].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setSimKkm(preset)}
                  className={`px-2.5 py-1 text-xs font-mono font-medium rounded-lg border transition-colors cursor-pointer ${
                    simKkm === preset
                      ? 'bg-sky-700 text-white border-sky-700'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 space-y-1">
              <div className="text-slate-500">Ketuntasan Simulasi</div>
              <div className="flex items-baseline gap-2">
                <span className="font-mono text-xl font-bold text-slate-900 tabular-nums">
                  {fmt(sim.simulatedPassRate, '%')}
                </span>
                <span
                  className={`font-mono text-xs font-semibold tabular-nums ${
                    (sim.passRateDelta ?? 0) > 0
                      ? 'text-emerald-700'
                      : (sim.passRateDelta ?? 0) < 0
                        ? 'text-rose-700'
                        : 'text-slate-500'
                  }`}
                >
                  ({fmtDelta(sim.passRateDelta, '%')})
                </span>
              </div>
              <div className="text-[11px] text-slate-500">
                Asli: {fmt(sim.baselinePassRate, '%')} ({sim.baselinePassedEntries}/{sim.totalGradedEntries} entri)
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 space-y-1">
              <div className="text-slate-500">Perubahan Status Entri</div>
              <div className="flex items-center gap-3 font-mono text-sm font-bold pt-0.5 tabular-nums">
                <span className="text-emerald-700">+{sim.newlyPassedEntries} jadi tuntas</span>
                <span className="text-slate-300">·</span>
                <span className="text-rose-700">+{sim.newlyRemedialEntries} jadi remedial</span>
              </div>
              <div className="text-[11px] text-slate-500">
                Total entri tuntas: {sim.simulatedPassedEntries} dari {sim.totalGradedEntries}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 space-y-1">
              <div className="text-slate-500">Siswa Perlu Remedial</div>
              <div className="flex items-baseline gap-2">
                <span className="font-mono text-xl font-bold text-slate-900 tabular-nums">
                  {sim.simulatedRemedialStudents} siswa
                </span>
                <span
                  className={`font-mono text-xs font-semibold tabular-nums ${
                    sim.studentDelta < 0
                      ? 'text-emerald-700'
                      : sim.studentDelta > 0
                        ? 'text-rose-700'
                        : 'text-slate-500'
                  }`}
                >
                  ({fmtDelta(sim.studentDelta)})
                </span>
              </div>
              <div className="text-[11px] text-slate-500">
                Asli: {sim.baselineRemedialStudents} siswa remedial
              </div>
            </div>
          </div>

          {affectedSubjects.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
              {affectedSubjects.map((s) => (
                <div
                  key={s.subjectId}
                  className="rounded-lg border border-slate-200/80 px-3 py-2 flex items-center justify-between gap-2 bg-slate-50/40"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-800 truncate">{s.name}</div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      Asli {fmt(s.baselinePassRate, '%')} → {fmt(s.simulatedPassRate, '%')}
                    </div>
                  </div>
                  <StatusBadge
                    tone={
                      (s.deltaPassRate ?? 0) > 0
                        ? 'emerald'
                        : (s.deltaPassRate ?? 0) < 0
                          ? 'rose'
                          : 'neutral'
                    }
                  >
                    {fmtDelta(s.deltaPassRate, '%')}
                  </StatusBadge>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </SectionCard>
  );
};

// ============================================================
// 3. SIDE-BY-SIDE COMPARATOR (ROMBEL vs ROMBEL / MAPEL vs MAPEL)
// ============================================================

export const AnalyticsSideBySideComparator: React.FC<{ report: AnalyticsReport }> = ({
  report,
}) => {
  const [mode, setMode] = useState<'rombel' | 'subject'>('rombel');
  const rombels = report.rombelBreakdown;
  const subjects = report.subjectBreakdown;

  const [leftRombel, setLeftRombel] = useState<string>(rombels[0]?.rombel || '');
  const [rightRombel, setRightRombel] = useState<string>(rombels[1]?.rombel || rombels[0]?.rombel || '');
  const [leftSubject, setLeftSubject] = useState<string>(subjects[0]?.subjectId || '');
  const [rightSubject, setRightSubject] = useState<string>(
    subjects[1]?.subjectId || subjects[0]?.subjectId || '',
  );

  const effectiveLeftRombel = rombels.some((r) => r.rombel === leftRombel)
    ? leftRombel
    : rombels[0]?.rombel || '';
  const effectiveRightRombel = rombels.some((r) => r.rombel === rightRombel)
    ? rightRombel
    : rombels[1]?.rombel || rombels[0]?.rombel || '';

  const effectiveLeftSubject = subjects.some((s) => s.subjectId === leftSubject)
    ? leftSubject
    : subjects[0]?.subjectId || '';
  const effectiveRightSubject = subjects.some((s) => s.subjectId === rightSubject)
    ? rightSubject
    : subjects[1]?.subjectId || subjects[0]?.subjectId || '';

  const leftData =
    mode === 'rombel'
      ? rombels.find((r) => r.rombel === effectiveLeftRombel)
      : subjects.find((s) => s.subjectId === effectiveLeftSubject);
  const rightData =
    mode === 'rombel'
      ? rombels.find((r) => r.rombel === effectiveRightRombel)
      : subjects.find((s) => s.subjectId === effectiveRightSubject);

  const metrics: Array<{
    label: string;
    leftVal: number | null;
    rightVal: number | null;
    suffix?: string;
  }> =
    mode === 'rombel' && leftData && rightData && 'rombel' in leftData && 'rombel' in rightData
      ? [
          { label: 'Rata-rata Nilai', leftVal: leftData.average, rightVal: rightData.average },
          { label: 'Median', leftVal: leftData.median, rightVal: rightData.median },
          { label: 'Ketuntasan', leftVal: leftData.passRate, rightVal: rightData.passRate, suffix: '%' },
          { label: 'Kelengkapan Input', leftVal: leftData.completionRate, rightVal: rightData.completionRate, suffix: '%' },
          { label: 'Kehadiran', leftVal: leftData.attendancePct, rightVal: rightData.attendancePct, suffix: '%' },
        ]
      : mode === 'subject' && leftData && rightData && 'subjectId' in leftData && 'subjectId' in rightData
        ? [
            { label: 'Rata-rata Nilai', leftVal: leftData.average, rightVal: rightData.average },
            { label: 'Median', leftVal: leftData.median, rightVal: rightData.median },
            { label: 'Ketuntasan', leftVal: leftData.passRate, rightVal: rightData.passRate, suffix: '%' },
            { label: 'Kelengkapan Input', leftVal: leftData.completionRate, rightVal: rightData.completionRate, suffix: '%' },
            { label: 'Kehadiran', leftVal: leftData.attendanceAvg, rightVal: rightData.attendanceAvg, suffix: '%' },
          ]
        : [];

  const canCompare = mode === 'rombel' ? rombels.length >= 2 : subjects.length >= 2;

  return (
    <SectionCard
      title="Komparator Head-to-Head"
      description="Bandingkan performa dua rombel atau dua mata pelajaran secara berdampingan untuk menemukan kesenjangan."
      actions={
        <div className="inline-flex items-center bg-slate-100 p-0.5 rounded-lg text-xs">
          <button
            type="button"
            onClick={() => setMode('rombel')}
            className={`px-2.5 py-1 rounded-md font-medium cursor-pointer transition-colors ${
              mode === 'rombel' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Antar Rombel
          </button>
          <button
            type="button"
            onClick={() => setMode('subject')}
            className={`px-2.5 py-1 rounded-md font-medium cursor-pointer transition-colors ${
              mode === 'subject' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Antar Mapel
          </button>
        </div>
      }
    >
      {!canCompare ? (
        <EmptyState
          title={`Minimal 2 ${mode === 'rombel' ? 'Rombel' : 'Mata Pelajaran'} Diperlukan`}
          description="Pilih filter yang mencakup minimal dua entitas untuk perbandingan berdampingan."
        />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-sky-800 mb-1">
                Sisi A ({mode === 'rombel' ? 'Rombel' : 'Mata Pelajaran'})
              </label>
              {mode === 'rombel' ? (
                <select
                  value={effectiveLeftRombel}
                  onChange={(e) => setLeftRombel(e.target.value)}
                  className="w-full h-9 px-3 text-xs font-medium bg-white border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-700"
                >
                  {rombels.map((r) => (
                    <option key={r.rombel} value={r.rombel}>
                      Kelas {r.rombel} ({r.totalStudents} siswa)
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  value={effectiveLeftSubject}
                  onChange={(e) => setLeftSubject(e.target.value)}
                  className="w-full h-9 px-3 text-xs font-medium bg-white border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-700"
                >
                  {subjects.map((s) => (
                    <option key={s.subjectId} value={s.subjectId}>
                      {s.code} — {s.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div>
              <label className="block text-[11px] font-medium text-emerald-800 mb-1">
                Sisi B ({mode === 'rombel' ? 'Rombel' : 'Mata Pelajaran'})
              </label>
              {mode === 'rombel' ? (
                <select
                  value={effectiveRightRombel}
                  onChange={(e) => setRightRombel(e.target.value)}
                  className="w-full h-9 px-3 text-xs font-medium bg-white border border-emerald-200 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-700"
                >
                  {rombels.map((r) => (
                    <option key={r.rombel} value={r.rombel}>
                      Kelas {r.rombel} ({r.totalStudents} siswa)
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  value={effectiveRightSubject}
                  onChange={(e) => setRightSubject(e.target.value)}
                  className="w-full h-9 px-3 text-xs font-medium bg-white border border-emerald-200 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-700"
                >
                  {subjects.map((s) => (
                    <option key={s.subjectId} value={s.subjectId}>
                      {s.code} — {s.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="space-y-3">
            {metrics.map((m) => {
              const diff =
                m.leftVal !== null && m.rightVal !== null
                  ? Math.round((m.leftVal - m.rightVal) * 10) / 10
                  : null;
              return (
                <div key={m.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-sky-800 tabular-nums">
                      {fmt(m.leftVal, m.suffix)}
                    </span>
                    <span className="font-medium text-slate-700 inline-flex items-center gap-1.5">
                      <GitCompare className="w-3 h-3 text-slate-400" aria-hidden="true" />
                      {m.label}
                      {diff !== null && (
                        <span className="text-[10px] font-mono text-slate-500">
                          (Δ {fmtDelta(diff, m.suffix)})
                        </span>
                      )}
                    </span>
                    <span className="font-mono font-semibold text-emerald-800 tabular-nums">
                      {fmt(m.rightVal, m.suffix)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden flex justify-end">
                      <div
                        className="h-full bg-sky-600 rounded-full transition-all"
                        style={{ width: `${Math.min(100, Math.max(0, m.leftVal ?? 0))}%` }}
                      />
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-600 rounded-full transition-all"
                        style={{ width: `${Math.min(100, Math.max(0, m.rightVal ?? 0))}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </SectionCard>
  );
};

// ============================================================
// 4. SUBJECT GROUP BREAKDOWN (Wajib, Muatan Lokal, Pilihan, P5)
// ============================================================

export const AnalyticsSubjectGroupPanel: React.FC<{ report: AnalyticsReport }> = ({ report }) => {
  if (report.subjectGroupBreakdown.length === 0) return null;

  return (
    <SectionCard
      title="Capaian per Kelompok Mata Pelajaran"
      description="Agregasi hasil belajar berdasarkan kategori kurikulum (Wajib, Muatan Lokal, Pilihan, P5, Ekstrakurikuler)."
      actions={<Layers className="w-4 h-4 text-sky-700" aria-hidden="true" />}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {report.subjectGroupBreakdown.map((grp) => (
          <div
            key={grp.group}
            className="rounded-xl border border-slate-200/80 bg-slate-50/40 p-3.5 space-y-2 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-900">{grp.group}</span>
              <StatusBadge tone="sky">{grp.subjectCount} Mapel</StatusBadge>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {fmt(grp.average)}
              </span>
              <StatusBadge
                tone={
                  grp.passRate === null
                    ? 'neutral'
                    : grp.passRate >= 80
                      ? 'emerald'
                      : grp.passRate >= 65
                        ? 'amber'
                        : 'rose'
                }
              >
                Tuntas {fmt(grp.passRate, '%')}
              </StatusBadge>
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-200/70">
              <span>
                Input: {grp.gradedEntries}/{grp.expectedEntries} ({grp.completionRate}%)
              </span>
              <span className={grp.remedialEntries > 0 ? 'text-rose-700 font-medium' : ''}>
                {grp.remedialEntries} remedial
              </span>
            </div>
          </div>
        ))}
      </div>
    </SectionCard>
  );
};

// ============================================================
// 5. 6-AXIS COMPONENT RADAR & GRANULAR KKTP MASTERY
// ============================================================

export const AnalyticsRadarAndKktpPanel: React.FC<{ report: AnalyticsReport }> = ({ report }) => {
  const comps = report.componentBreakdown;
  const cx = 130;
  const cy = 120;
  const radius = 84;
  const n = comps.length || 6;

  const polar = (idx: number, pct: number) => {
    const angle = (Math.PI * 2 * idx) / n - Math.PI / 2;
    const r = (Math.max(0, Math.min(100, pct)) / 100) * radius;
    return { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) };
  };

  const dataPoints = comps
    .map((c, idx) => {
      const p = polar(idx, c.average ?? 0);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');

  const kkmPoints = comps
    .map((_, idx) => {
      const p = polar(idx, report.kkm);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
      <SectionCard
        className="lg:col-span-5"
        title="Radar Profil 6 Komponen Penilaian"
        description="Keseimbangan antara kehadiran, keaktifan, sikap, formatif, sumatif, dan SAS dibanding KKM."
      >
        <div className="flex flex-col items-center">
          <svg
            viewBox="0 0 260 245"
            className="w-full max-w-[280px] h-auto"
            role="img"
            aria-label="Radar profil 6 komponen penilaian"
          >
            {[25, 50, 75, 100].map((lvl) => (
              <polygon
                key={lvl}
                points={comps
                  .map((_, idx) => {
                    const p = polar(idx, lvl);
                    return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
                  })
                  .join(' ')}
                fill="none"
                stroke="#e2e8f0"
                strokeWidth="1"
              />
            ))}
            {comps.map((c, idx) => {
              const end = polar(idx, 100);
              const lbl = polar(idx, 118);
              return (
                <g key={c.id}>
                  <line
                    x1={cx}
                    y1={cy}
                    x2={end.x}
                    y2={end.y}
                    stroke="#e2e8f0"
                    strokeWidth="1"
                  />
                  <text
                    x={lbl.x}
                    y={lbl.y}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fontSize="10"
                    fontWeight="600"
                    fill="#334155"
                  >
                    {c.shortLabel}
                  </text>
                </g>
              );
            })}
            {/* KKM polygon */}
            <polygon
              points={kkmPoints}
              fill="none"
              stroke="#d97706"
              strokeWidth="1.4"
              strokeDasharray="4 3"
            />
            {/* Actual polygon */}
            <polygon
              points={dataPoints}
              fill="#0369a1"
              fillOpacity="0.22"
              stroke="#0369a1"
              strokeWidth="2"
            />
            {comps.map((c, idx) => {
              if (c.average === null) return null;
              const p = polar(idx, c.average);
              return (
                <circle
                  key={c.id}
                  cx={p.x}
                  cy={p.y}
                  r="3.5"
                  fill="#0369a1"
                  stroke="#ffffff"
                  strokeWidth="1.2"
                >
                  <title>{`${c.label}: ${c.average}`}</title>
                </circle>
              );
            })}
          </svg>
          <div className="flex items-center gap-4 text-[11px] text-slate-600 mt-1">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-sky-700/70 inline-block" />
              Rata-rata Aktual
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 border-t-2 border-dashed border-amber-600 inline-block" />
              Batas KKM ({report.kkm})
            </span>
          </div>
        </div>
      </SectionCard>

      <SectionCard
        className="lg:col-span-7"
        title="Rincian Ketuntasan per Indikator KKTP"
        description="Analisis mendalam sub-indikator KKTP untuk mata pelajaran yang mengaktifkan penilaian multi-KKTP."
        actions={<StatusBadge tone="sky">{report.kktpMastery.length} Indikator</StatusBadge>}
      >
        {report.kktpMastery.length === 0 ? (
          <EmptyState
            title="Belum Ada Skor Sub-Indikator KKTP"
            description="Mata pelajaran pada filter saat ini menggunakan skor langsung per TP. Aktifkan multi-KKTP di Pengaturan Mapel untuk melacak capaian per indikator."
          />
        ) : (
          <div className="overflow-x-auto max-h-[300px] overflow-y-auto">
            <table className="w-full text-xs border-collapse">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 px-3 text-left font-medium">Mapel & TP</th>
                  <th className="py-2 px-3 text-left font-medium">Indikator KKTP</th>
                  <th className="py-2 px-3 text-right font-medium">Rata-rata</th>
                  <th className="py-2 px-3 text-right font-medium">Tuntas</th>
                  <th className="py-2 px-3 text-right font-medium">Remedial</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.kktpMastery.map((k) => (
                  <tr key={k.key} className="hover:bg-slate-50/70">
                    <td className="py-2 px-3 whitespace-nowrap">
                      <span className="font-semibold text-slate-800">{k.subjectName}</span>
                      <span className="ml-1.5 font-mono text-[11px] text-sky-700">{k.tpCode}</span>
                    </td>
                    <td className="py-2 px-3 text-slate-700">
                      <span className="font-mono text-[11px] text-slate-500 mr-1.5">{k.kktpCode}</span>
                      {k.label}
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-semibold tabular-nums text-slate-900">
                      {fmt(k.average)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-emerald-700">
                      {fmt(k.passRate, '%')}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-rose-700">
                      {k.remedialCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
};

// ============================================================
// 6. DAILY ATTENDANCE TRENDS, WEEKDAY PATTERN, CHRONIC ABSENCE & EKSKUL
// ============================================================

export const AnalyticsDailyAttendanceAndEkskulPanel: React.FC<{
  report: AnalyticsReport;
  onSelectStudentId: (studentId: string) => void;
}> = ({ report, onSelectStudentId }) => {
  const da = report.dailyAttendance;
  const rr = report.raporReadiness;

  const monthly = da.monthlyTrend;
  const chartW = 520;
  const chartH = 170;
  const padL = 38;
  const padR = 16;
  const padT = 18;
  const padB = 28;
  const innerW = chartW - padL - padR;
  const innerH = chartH - padT - padB;

  const minRate =
    monthly.length > 0
      ? Math.max(0, Math.floor((Math.min(...monthly.map((m) => m.attendanceRatePct ?? 100)) - 10) / 10) * 10)
      : 60;

  const pointCoords = monthly.map((m, idx) => {
    const x =
      monthly.length === 1
        ? padL + innerW / 2
        : padL + (idx / (monthly.length - 1)) * innerW;
    const rate = m.attendanceRatePct ?? 0;
    const y = padT + ((100 - rate) / Math.max(10, 100 - minRate)) * innerH;
    return { x, y, m };
  });

  const linePath = pointCoords
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    pointCoords.length > 0
      ? `${linePath} L ${pointCoords[pointCoords.length - 1].x.toFixed(1)} ${(padT + innerH).toFixed(1)} L ${pointCoords[0].x.toFixed(1)} ${(padT + innerH).toFixed(1)} Z`
      : '';

  return (
    <div className="space-y-5">
      {/* Top Row: Monthly Trend + Weekday Pattern */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <SectionCard
          className="lg:col-span-7"
          title="Tren Kehadiran Bulanan (Log Absensi Harian)"
          description="Persentase kehadiran aktual dari rekaman absensi kelas & absensi mata pelajaran tiap bulan."
          actions={
            <StatusBadge tone="sky">
              {da.totalClassSessions} sesi kelas · {da.totalSubjectSessions} sesi mapel
            </StatusBadge>
          }
        >
          {monthly.length === 0 ? (
            <EmptyState
              title="Belum Ada Log Absensi Harian pada Semester Ini"
              description="Rekam absensi melalui menu Kelas & Kehadiran agar grafik tren bulanan dan pola harian tampil otomatis."
            />
          ) : (
            <div className="space-y-3">
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/40 p-3 overflow-x-auto">
                <svg
                  viewBox={`0 0 ${chartW} ${chartH}`}
                  className="w-full min-w-[380px] h-auto"
                  role="img"
                  aria-label="Grafik tren kehadiran bulanan"
                >
                  {[minRate, Math.round((minRate + 100) / 2), 100].map((v) => {
                    const y = padT + ((100 - v) / Math.max(10, 100 - minRate)) * innerH;
                    return (
                      <g key={v}>
                        <line
                          x1={padL}
                          y1={y}
                          x2={padL + innerW}
                          y2={y}
                          stroke="#e2e8f0"
                          strokeDasharray="3 3"
                        />
                        <text
                          x={padL - 6}
                          y={y + 3}
                          textAnchor="end"
                          fontSize="9.5"
                          fill="#64748b"
                        >
                          {v}%
                        </text>
                      </g>
                    );
                  })}
                  {pointCoords.length >= 2 && (
                    <>
                      <path d={areaPath} fill="#0369a1" fillOpacity="0.12" />
                      <path d={linePath} fill="none" stroke="#0369a1" strokeWidth="2.2" />
                    </>
                  )}
                  {pointCoords.map(({ x, y, m }) => (
                    <g key={m.monthKey}>
                      <circle
                        cx={x}
                        cy={y}
                        r="4.5"
                        fill="#0369a1"
                        stroke="#ffffff"
                        strokeWidth="1.5"
                      >
                        <title>{`${m.label}: Hadir ${m.attendanceRatePct ?? '—'}% (${m.sessionCount} sesi, S:${m.sakitCount} I:${m.ijinCount} A:${m.alfaCount})`}</title>
                      </circle>
                      <text
                        x={x}
                        y={y - 8}
                        textAnchor="middle"
                        fontSize="9.5"
                        fontWeight="600"
                        fill="#0c4a6e"
                      >
                        {fmt(m.attendanceRatePct, '%')}
                      </text>
                      <text
                        x={x}
                        y={chartH - 8}
                        textAnchor="middle"
                        fontSize="10"
                        fill="#475569"
                      >
                        {m.label}
                      </text>
                    </g>
                  ))}
                </svg>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                <span>
                  Status Sesi Mapel: <strong className="text-slate-800">{da.lockedSubjectSessions}</strong> terkunci ·{' '}
                  <strong className="text-slate-800">{da.submittedSubjectSessions}</strong> dikirim ·{' '}
                  <strong className="text-slate-800">{da.draftSubjectSessions}</strong> draft
                </span>
                <span className="inline-flex items-center gap-1 text-sky-700 font-medium">
                  <CalendarDays className="w-3.5 h-3.5" aria-hidden="true" />
                  {monthly.length} bulan tercatat
                </span>
              </div>
            </div>
          )}
        </SectionCard>

        <SectionCard
          className="lg:col-span-5"
          title="Pola Kehadiran per Hari (Senin – Sabtu)"
          description="Deteksi hari dengan tingkat ketidakhadiran tertinggi untuk evaluasi kedisiplinan mingguan."
          actions={
            da.highestAbsenceWeekday ? (
              <StatusBadge tone="amber">
                Terendah: {da.highestAbsenceWeekday.label} ({da.highestAbsenceWeekday.attendanceRatePct}%)
              </StatusBadge>
            ) : undefined
          }
        >
          {da.weekdayPattern.every((w) => w.sessionCount === 0) ? (
            <EmptyState
              title="Belum Ada Pola Harian"
              description="Data pola kehadiran per hari akan muncul setelah absensi harian mulai dicatat."
            />
          ) : (
            <div className="space-y-2.5">
              {da.weekdayPattern.map((w) => {
                const isLowest = da.highestAbsenceWeekday?.day === w.day;
                return (
                  <div key={w.day} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800 inline-flex items-center gap-1.5">
                        {w.label}
                        <span className="text-[11px] text-slate-400">({w.sessionCount} sesi)</span>
                      </span>
                      <span className="font-mono text-[11px] text-slate-600 tabular-nums">
                        S:{w.sakitCount} I:{w.ijinCount} A:{w.alfaCount} ·{' '}
                        <strong className={isLowest ? 'text-amber-700' : 'text-slate-900'}>
                          {fmt(w.attendanceRatePct, '%')}
                        </strong>
                      </span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          isLowest ? 'bg-amber-500' : 'bg-sky-600'
                        }`}
                        style={{ width: `${Math.min(100, Math.max(0, w.attendanceRatePct ?? 0))}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </SectionCard>
      </div>

      {/* Bottom Row: Extracurricular Analytics & Chronic Absentee Watchlist */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <SectionCard
          className="lg:col-span-7"
          title="Partisipasi Ekstrakurikuler & Dampak Akademik"
          description="Sebaran kegiatan ekstrakurikuler siswa beserta perbandingan capaian akademiknya."
          actions={
            <StatusBadge tone="sky">
              {rr.ekskulFilledCount}/{rr.totalStudents} siswa tercatat
            </StatusBadge>
          }
        >
          {rr.extracurricularBreakdown.length === 0 ? (
            <EmptyState
              title="Belum Ada Data Ekstrakurikuler"
              description="Isi kegiatan ekstrakurikuler siswa pada halaman Preview Rapor / Catatan Wali Kelas untuk melihat analisis partisipasi."
            />
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3">
                  <div className="text-[11px] text-slate-600">Rata-rata Siswa Ber-Ekskul</div>
                  <div className="font-mono text-lg font-bold text-emerald-800 tabular-nums mt-0.5">
                    {fmt(rr.withEkskulAvgScore)}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3">
                  <div className="text-[11px] text-slate-600">Rata-rata Belum Tercatat Ekskul</div>
                  <div className="font-mono text-lg font-bold text-slate-800 tabular-nums mt-0.5">
                    {fmt(rr.withoutEkskulAvgScore)}
                  </div>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead className="bg-slate-50 border-y border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2 px-3 text-left font-medium">Ekstrakurikuler</th>
                      <th className="py-2 px-3 text-right font-medium">Peserta</th>
                      <th className="py-2 px-3 text-right font-medium">SB / B / C</th>
                      <th className="py-2 px-3 text-right font-medium">Rata-rata Nilai</th>
                      <th className="py-2 px-3 text-right font-medium">Ketuntasan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rr.extracurricularBreakdown.map((ek) => (
                      <tr key={ek.name} className="hover:bg-slate-50/70">
                        <td className="py-2 px-3 font-medium text-slate-900 inline-flex items-center gap-1.5">
                          <Award className="w-3.5 h-3.5 text-sky-700 shrink-0" aria-hidden="true" />
                          {ek.name}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {ek.participantCount}
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-[11px] text-slate-600 tabular-nums">
                          {ek.sangatBaikCount} / {ek.baikCount} / {ek.cukupCount}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-semibold tabular-nums">
                          {fmt(ek.averageAcademicScore)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-emerald-700">
                          {fmt(ek.passRate, '%')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </SectionCard>

        <SectionCard
          className="lg:col-span-5"
          title="Pantauan Absensi Kronis"
          description="Siswa dengan Alfa ≥ 3 hari atau persentase kehadiran di bawah 88%."
          actions={
            <StatusBadge tone={report.chronicAbsentStudents.length > 0 ? 'rose' : 'emerald'}>
              {report.chronicAbsentStudents.length} Siswa
            </StatusBadge>
          }
        >
          {report.chronicAbsentStudents.length === 0 ? (
            <EmptyState
              title="Tidak Ada Absensi Kronis"
              description="Seluruh siswa dalam cakupan ini memiliki tingkat kehadiran baik (≥ 88% dan Alfa < 3 hari)."
            />
          ) : (
            <div className="space-y-2 max-h-[280px] overflow-y-auto pr-1">
              {report.chronicAbsentStudents.map((row: StudentAnalyticsRow) => (
                <button
                  key={row.student.id}
                  type="button"
                  onClick={() => onSelectStudentId(row.student.id)}
                  className="w-full text-left rounded-xl border border-rose-200/80 bg-rose-50/30 hover:bg-rose-50/70 px-3 py-2.5 transition-colors cursor-pointer flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 truncate">
                      {row.student.name}
                    </div>
                    <div className="text-[11px] text-slate-600 font-mono">
                      Kelas {row.student.rombel} · S:{row.totalSakit} I:{row.totalIjin}{' '}
                      <strong className="text-rose-700">A:{row.totalAlfa}</strong>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono text-xs font-bold text-rose-700 tabular-nums">
                      {fmt(row.attendancePct, '%')}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      Nilai: {fmt(row.averageScore)}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
};

// ============================================================
// 7. RAPOR READINESS & TEACHER / ASSIGNMENT PERFORMANCE TAB
// ============================================================

export const AnalyticsReadinessAndTeacherPanel: React.FC<{ report: AnalyticsReport }> = ({
  report,
}) => {
  const [assignmentFilter, setAssignmentFilter] = useState<'all' | 'incomplete_grades' | 'missing_plan'>('all');
  const rr = report.raporReadiness;

  const filteredAssignments = useMemo(() => {
    return report.assignmentReadiness.filter((a) => {
      if (assignmentFilter === 'incomplete_grades') return a.completionRate < 100;
      if (assignmentFilter === 'missing_plan') return !a.hasLearningPlan || a.resourceCount === 0;
      return true;
    });
  }, [report.assignmentReadiness, assignmentFilter]);

  return (
    <div className="space-y-5">
      <StatStrip
        columns={4}
        items={[
          {
            label: 'Siap Cetak Rapor',
            value: `${rr.overallReadinessPct}%`,
            hint: `${rr.readyForPrintCount}/${rr.totalStudents} siswa lengkap nilai + catatan wali`,
            tone: rr.overallReadinessPct >= 90 ? 'emerald' : rr.overallReadinessPct >= 60 ? 'amber' : 'rose',
          },
          {
            label: 'Nilai Mapel Lengkap',
            value: `${rr.gradesCompleteCount}/${rr.totalStudents}`,
            hint: 'Seluruh mapel wajib & pilihan terisi',
            tone: 'sky',
          },
          {
            label: 'Catatan Wali Kelas',
            value: `${rr.notesFilledCount}/${rr.totalStudents}`,
            hint: 'Tersedia di dokumen rapor semester',
          },
          {
            label: 'Guru / Penugasan Aktif',
            value: `${report.teacherPerformance.length} Guru`,
            hint: `${report.assignmentReadiness.length} penugasan mapel × rombel`,
          },
        ]}
      />

      {/* Rapor Readiness by Rombel */}
      <SectionCard
        title="Kesiapan Cetak Rapor per Rombongan Belajar"
        description="Pantauan kelengkapan nilai semua mata pelajaran, catatan wali kelas, dan ekstrakurikuler sebelum pencetakan rapor."
        actions={<ClipboardCheck className="w-4 h-4 text-sky-700" aria-hidden="true" />}
      >
        {rr.byRombel.length === 0 ? (
          <EmptyState
            title="Belum Ada Rombel"
            description="Tambahkan rombel dan siswa untuk memantau kesiapan cetak rapor."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-slate-50 border-y border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2.5 px-3 text-left font-medium">Rombel</th>
                  <th className="py-2.5 px-3 text-right font-medium">Total Siswa</th>
                  <th className="py-2.5 px-3 text-right font-medium">Nilai Lengkap</th>
                  <th className="py-2.5 px-3 text-right font-medium">Catatan Wali</th>
                  <th className="py-2.5 px-3 text-right font-medium">Ekstrakurikuler</th>
                  <th className="py-2.5 px-3 text-right font-medium">Siap Cetak</th>
                  <th className="py-2.5 px-3 text-left font-medium w-40">Progres</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rr.byRombel.map((r) => (
                  <tr key={r.rombel} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-semibold text-slate-900">Kelas {r.rombel}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{r.totalStudents}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {r.gradesCompleteCount}/{r.totalStudents}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {r.notesFilledCount}/{r.totalStudents}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {r.ekskulFilledCount}/{r.totalStudents}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums">
                      <StatusBadge
                        tone={
                          r.readinessPct === 100
                            ? 'emerald'
                            : r.readinessPct >= 60
                              ? 'amber'
                              : 'rose'
                        }
                      >
                        {r.readinessPct}%
                      </StatusBadge>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            r.readinessPct === 100
                              ? 'bg-emerald-600'
                              : r.readinessPct >= 60
                                ? 'bg-amber-500'
                                : 'bg-rose-500'
                          }`}
                          style={{ width: `${r.readinessPct}%` }}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {/* Teacher Performance & Workload Summary */}
      <SectionCard
        title="Progres Input Nilai & Perangkat Ajar per Guru"
        description="Ringkasan beban JP, progres penilaian, ketuntasan siswa, kelengkapan TP/KKTP/Materi, dan sesi absensi mapel."
        actions={<UserCheck className="w-4 h-4 text-sky-700" aria-hidden="true" />}
      >
        {report.teacherPerformance.length === 0 ? (
          <EmptyState
            title="Belum Ada Data Guru / Penugasan"
            description="Tetapkan penugasan guru pada Mata Pelajaran untuk melihat ringkasan progres per guru."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-slate-50 border-y border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2.5 px-3 text-left font-medium">Guru</th>
                  <th className="py-2.5 px-3 text-right font-medium">Mapel / Rombel</th>
                  <th className="py-2.5 px-3 text-right font-medium">JP/Pkn</th>
                  <th className="py-2.5 px-3 text-right font-medium">Input Nilai</th>
                  <th className="py-2.5 px-3 text-right font-medium">Rata-rata</th>
                  <th className="py-2.5 px-3 text-right font-medium">Ketuntasan</th>
                  <th className="py-2.5 px-3 text-right font-medium">TP / KKTP / Materi</th>
                  <th className="py-2.5 px-3 text-right font-medium">Absen Mapel</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.teacherPerformance.map((t) => (
                  <tr key={t.teacherKey} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-semibold text-slate-900 inline-flex items-center gap-1.5">
                      <GraduationCap className="w-3.5 h-3.5 text-sky-700 shrink-0" aria-hidden="true" />
                      {t.teacherName}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                      {t.subjectCount} mapel · {t.rombelCount} rombel
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {t.totalJpPerWeek > 0 ? `${t.totalJpPerWeek} JP` : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      <StatusBadge
                        tone={
                          t.completionRate === 100
                            ? 'emerald'
                            : t.completionRate >= 60
                              ? 'amber'
                              : 'rose'
                        }
                      >
                        {t.completionRate}%
                      </StatusBadge>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums text-slate-900">
                      {fmt(t.averageScore)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {fmt(t.passRate, '%')}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-[11px] text-slate-600 tabular-nums">
                      {t.tpCount} / {t.kktpCount} / {t.resourceCount}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {t.subjectAttendanceCount} sesi
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {/* Detailed Assignment Readiness Table */}
      <SectionCard
        title="Rincian Progres per Penugasan (Mapel × Rombel)"
        description="Deteksi cepat kelas/mapel yang input nilainya belum selesai atau perangkat ajarnya belum dilengkapi."
        actions={
          <div className="inline-flex items-center bg-slate-100 p-0.5 rounded-lg text-xs">
            {[
              { id: 'all', label: `Semua (${report.assignmentReadiness.length})` },
              {
                id: 'incomplete_grades',
                label: `Nilai < 100% (${report.assignmentReadiness.filter((a) => a.completionRate < 100).length})`,
              },
              {
                id: 'missing_plan',
                label: `Perangkat Belum Lengkap (${report.assignmentReadiness.filter((a) => !a.hasLearningPlan || a.resourceCount === 0).length})`,
              },
            ].map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setAssignmentFilter(btn.id as typeof assignmentFilter)}
                className={`px-2.5 py-1 rounded-md font-medium cursor-pointer transition-colors whitespace-nowrap ${
                  assignmentFilter === btn.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        }
      >
        {filteredAssignments.length === 0 ? (
          <EmptyState
            title="Semua Penugasan Sudah Lengkap"
            description="Tidak ada penugasan yang memerlukan tindak lanjut pada filter ini."
          />
        ) : (
          <div className="overflow-x-auto max-h-[360px] overflow-y-auto">
            <table className="w-full text-xs border-collapse">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 px-3 text-left font-medium">Guru</th>
                  <th className="py-2 px-3 text-left font-medium">Mata Pelajaran</th>
                  <th className="py-2 px-3 text-left font-medium">Rombel</th>
                  <th className="py-2 px-3 text-right font-medium">Input Nilai</th>
                  <th className="py-2 px-3 text-right font-medium">Rata-rata</th>
                  <th className="py-2 px-3 text-right font-medium">Ketuntasan</th>
                  <th className="py-2 px-3 text-right font-medium">Perangkat Ajar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAssignments.map((a) => (
                  <tr key={a.assignmentId} className="hover:bg-slate-50/70">
                    <td className="py-2 px-3 font-medium text-slate-900">{a.teacherName}</td>
                    <td className="py-2 px-3 text-slate-700">
                      <span className="font-mono text-[11px] text-slate-500 mr-1.5">{a.subjectCode}</span>
                      {a.subjectName}
                    </td>
                    <td className="py-2 px-3 font-mono font-semibold text-slate-800">
                      {a.rombel}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">
                      {a.gradedEntries}/{a.expectedEntries} ({a.completionRate}%)
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-semibold tabular-nums">
                      {fmt(a.averageScore)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">
                      {fmt(a.passRate, '%')}
                    </td>
                    <td className="py-2 px-3 text-right">
                      <span className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-600">
                        {a.hasLearningPlan ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                        )}
                        {a.tpCount} TP · {a.kktpCount} KKTP · {a.resourceCount} Materi
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
};
