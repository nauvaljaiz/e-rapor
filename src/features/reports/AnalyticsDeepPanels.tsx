import React from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Lightbulb,
  Minus,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { RombelId } from '../../types/rapor';
import type {
  AnalyticsReport,
  StudentAnalyticsRow,
  StudentRiskLevel,
} from '../../utils/analytics';
import {
  BTN_PRIMARY,
  BTN_SECONDARY,
  EmptyState,
  Modal,
  SectionCard,
  StatStrip,
  StatusBadge,
} from '../../shared/components';

function formatVal(val: number | null, suffix = ''): string {
  if (val === null || Number.isNaN(val)) return '—';
  return `${val}${suffix}`;
}

function formatDelta(val: number | null, suffix = ''): string {
  if (val === null || Number.isNaN(val)) return '—';
  return `${val > 0 ? '+' : ''}${val}${suffix}`;
}

export const RISK_BADGE_MAP: Record<
  StudentRiskLevel,
  { label: string; tone: 'rose' | 'amber' | 'emerald' | 'sky' | 'neutral' }
> = {
  high: { label: 'Risiko Tinggi', tone: 'rose' },
  medium: { label: 'Perlu Bimbingan', tone: 'amber' },
  stable: { label: 'Tuntas Stabil', tone: 'emerald' },
  enrichment: { label: 'Pengayaan', tone: 'sky' },
  ungraded: { label: 'Belum Dinilai', tone: 'neutral' },
};

// ============================================================
// 1. AUTOMATED INSIGHTS & CROSS-SEMESTER COMPARISON
// ============================================================

export const AnalyticsInsightsAndSemesterPanel: React.FC<{
  report: AnalyticsReport;
  onSelectStudentId: (studentId: string) => void;
}> = ({ report, onSelectStudentId }) => {
  const { insights, semesterComparison: sc } = report;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
      {/* Automated Diagnostic Insights */}
      <SectionCard
        className="lg:col-span-6"
        title="Temuan & Rekomendasi Otomatis"
        description="Analisis prioritas yang dirangkum langsung dari capaian nilai, kompetensi, dan kehadiran."
        actions={<Lightbulb className="w-4 h-4 text-sky-700" aria-hidden="true" />}
      >
        {insights.length === 0 ? (
          <EmptyState
            title="Belum Ada Temuan Khusus"
            description="Lengkapi input nilai siswa agar sistem menghasilkan rekomendasi intervensi dan pengayaan."
          />
        ) : (
          <div className="space-y-2.5">
            {insights.map((ins) => {
              const Icon =
                ins.tone === 'rose'
                  ? ShieldAlert
                  : ins.tone === 'amber'
                    ? AlertTriangle
                    : ins.tone === 'emerald'
                      ? CheckCircle2
                      : Lightbulb;
              const borderCls =
                ins.tone === 'rose'
                  ? 'border-rose-200/80 bg-rose-50/40'
                  : ins.tone === 'amber'
                    ? 'border-amber-200/80 bg-amber-50/40'
                    : ins.tone === 'emerald'
                      ? 'border-emerald-200/80 bg-emerald-50/40'
                      : 'border-sky-200/80 bg-sky-50/40';
              return (
                <div
                  key={ins.id}
                  className={`rounded-xl border p-3.5 text-xs space-y-1 ${borderCls}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 inline-flex items-center gap-1.5">
                      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      {ins.title}
                    </span>
                    <StatusBadge tone={ins.tone}>{ins.category}</StatusBadge>
                  </div>
                  <p className="text-slate-600 leading-relaxed">{ins.detail}</p>
                  {ins.actionHint && (
                    <div className="text-[11px] font-medium text-slate-700 pt-0.5">
                      Tindak lanjut: {ins.actionHint}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </SectionCard>

      {/* Cross-Semester Comparison (Semester 1 vs Semester 2) */}
      <SectionCard
        className="lg:col-span-6"
        title={`Perbandingan Semester ${sc.currentSemester} vs Semester ${sc.otherSemester}`}
        description="Evaluasi pertumbuhan rata-rata nilai, ketuntasan, dan pergerakan capaian siswa antar semester."
        actions={
          <StatusBadge tone={sc.hasOtherSemesterData ? 'sky' : 'neutral'}>
            {sc.hasOtherSemesterData
              ? `${sc.otherGradedEntries} entri pembanding`
              : `Data Sem ${sc.otherSemester} kosong`}
          </StatusBadge>
        }
      >
        {!sc.hasOtherSemesterData ? (
          <EmptyState
            title={`Belum Ada Data Nilai Semester ${sc.otherSemester}`}
            description={`Isi nilai pada Semester ${sc.otherSemester} agar perbandingan perkembangan nilai antar semester tampil otomatis.`}
          />
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2.5 text-xs">
              <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 space-y-1">
                <div className="text-[11px] text-slate-500">Delta Rata-rata</div>
                <div
                  className={`font-mono text-lg font-bold tabular-nums ${
                    (sc.meanDelta ?? 0) > 0
                      ? 'text-emerald-700'
                      : (sc.meanDelta ?? 0) < 0
                        ? 'text-rose-700'
                        : 'text-slate-800'
                  }`}
                >
                  {formatDelta(sc.meanDelta)}
                </div>
                <div className="text-[11px] text-slate-500 tabular-nums">
                  Sem {sc.otherSemester}: {formatVal(sc.otherMeanScore)}
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 space-y-1">
                <div className="text-[11px] text-slate-500">Delta Ketuntasan</div>
                <div
                  className={`font-mono text-lg font-bold tabular-nums ${
                    (sc.passRateDelta ?? 0) > 0
                      ? 'text-emerald-700'
                      : (sc.passRateDelta ?? 0) < 0
                        ? 'text-rose-700'
                        : 'text-slate-800'
                  }`}
                >
                  {formatDelta(sc.passRateDelta, '%')}
                </div>
                <div className="text-[11px] text-slate-500 tabular-nums">
                  Sem {sc.otherSemester}: {formatVal(sc.otherPassRate, '%')}
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 space-y-1">
                <div className="text-[11px] text-slate-500">Tren Siswa</div>
                <div className="flex items-center gap-1.5 text-xs font-mono font-semibold pt-1">
                  <span className="text-emerald-700">↑{sc.improvedStudentsCount}</span>
                  <span className="text-slate-400">·</span>
                  <span className="text-slate-600">={sc.stableStudentsCount}</span>
                  <span className="text-slate-400">·</span>
                  <span className="text-rose-700">↓{sc.declinedStudentsCount}</span>
                </div>
                <div className="text-[10px] text-slate-500">Naik / Stabil / Turun</div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="space-y-1.5">
                <div className="font-semibold text-emerald-800 flex items-center gap-1">
                  <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Peningkatan Tertinggi</span>
                </div>
                {sc.topImprovers.length === 0 ? (
                  <p className="text-[11px] text-slate-400">Belum ada kenaikan nilai.</p>
                ) : (
                  <div className="space-y-1">
                    {sc.topImprovers.map((m) => (
                      <button
                        key={m.studentId}
                        type="button"
                        onClick={() => onSelectStudentId(m.studentId)}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg border border-slate-200/80 hover:bg-emerald-50/50 flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span className="truncate font-medium text-slate-800">
                          {m.name} <span className="text-slate-400">({m.rombel})</span>
                        </span>
                        <span className="font-mono font-semibold text-emerald-700 shrink-0 tabular-nums">
                          +{m.delta}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="font-semibold text-rose-800 flex items-center gap-1">
                  <TrendingDown className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Penurunan Terbesar</span>
                </div>
                {sc.sharpDecliners.length === 0 ? (
                  <p className="text-[11px] text-slate-400">Tidak ada penurunan nilai.</p>
                ) : (
                  <div className="space-y-1">
                    {sc.sharpDecliners.map((m) => (
                      <button
                        key={m.studentId}
                        type="button"
                        onClick={() => onSelectStudentId(m.studentId)}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg border border-slate-200/80 hover:bg-rose-50/50 flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span className="truncate font-medium text-slate-800">
                          {m.name} <span className="text-slate-400">({m.rombel})</span>
                        </span>
                        <span className="font-mono font-semibold text-rose-700 shrink-0 tabular-nums">
                          {m.delta}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </SectionCard>
    </div>
  );
};

// ============================================================
// 2. ROMBEL × SUBJECT HEATMAP MATRIX & GRADE LEVEL COMPARISON
// ============================================================

export const AnalyticsHeatmapAndGradeLevelPanel: React.FC<{
  report: AnalyticsReport;
  onSelectCellFilter: (rombel: RombelId, subjectId: string) => void;
}> = ({ report, onSelectCellFilter }) => {
  return (
    <div className="space-y-5">
      {/* Heatmap Matrix */}
      <SectionCard
        title="Peta Panas Capaian (Heatmap Rombel × Mata Pelajaran)"
        description="Klik sel mana pun untuk memfokuskan seluruh analisis ke kombinasi kelas dan mata pelajaran tersebut."
        actions={
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-xs bg-emerald-100 border border-emerald-300" />
              ≥ 85
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-xs bg-sky-100 border border-sky-300" />
              Tuntas
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-xs bg-amber-100 border border-amber-300" />
              Hampir KKM
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-xs bg-rose-100 border border-rose-300" />
              Di bawah KKM
            </span>
          </div>
        }
        noPadding
      >
        {report.activeRombels.length === 0 || report.activeSubjects.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="Matriks Belum Tersedia"
              description="Tambahkan rombel dan mata pelajaran untuk melihat peta panas capaian."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200/80 text-slate-600">
                <tr>
                  <th className="px-3.5 py-2.5 text-left font-semibold sticky left-0 bg-slate-50 border-r border-slate-200/80 w-24">
                    Rombel
                  </th>
                  {report.activeSubjects.map((sub) => (
                    <th
                      key={sub.id}
                      title={sub.name}
                      className="px-2.5 py-2.5 text-center font-semibold min-w-[78px] border-r last:border-r-0 border-slate-200/60"
                    >
                      <div className="font-mono text-sky-900">{sub.code}</div>
                      <div className="text-[10px] font-normal text-slate-500 truncate max-w-[90px] mx-auto">
                        {sub.shortName || sub.name}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.activeRombels.map((rombel) => (
                  <tr key={rombel}>
                    <td className="px-3.5 py-2 font-semibold text-slate-900 sticky left-0 bg-white border-r border-slate-200/80 whitespace-nowrap">
                      Kelas {rombel}
                    </td>
                    {report.activeSubjects.map((sub) => {
                      const cell = report.subjectRombelMatrix[rombel]?.[sub.id];
                      if (!cell || !cell.isAssigned) {
                        return (
                          <td
                            key={sub.id}
                            className="p-1.5 text-center text-slate-300 bg-slate-50/40 border-r last:border-r-0 border-slate-100"
                          >
                            —
                          </td>
                        );
                      }
                      const avg = cell.average;
                      const toneCls =
                        avg === null
                          ? 'bg-slate-50 text-slate-400 border-slate-200/60'
                          : avg >= 85
                            ? 'bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100'
                            : avg >= cell.kkm
                              ? 'bg-sky-50 text-sky-900 border-sky-200 hover:bg-sky-100'
                              : avg >= cell.kkm - 5
                                ? 'bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100'
                                : 'bg-rose-50 text-rose-900 border-rose-200 hover:bg-rose-100';
                      return (
                        <td
                          key={sub.id}
                          className="p-1 border-r last:border-r-0 border-slate-100"
                        >
                          <button
                            type="button"
                            onClick={() => onSelectCellFilter(rombel, sub.id)}
                            title={`Kelas ${rombel} · ${sub.name}: Rata-rata ${avg ?? '-'}, Tuntas ${cell.passRate ?? '-'}% (${cell.gradedCount}/${cell.totalCount})`}
                            className={`w-full py-1.5 px-1 rounded-lg border transition-colors cursor-pointer ${toneCls}`}
                          >
                            <div className="font-mono font-bold text-xs tabular-nums">
                              {avg ?? '—'}
                            </div>
                            <div className="font-mono text-[10px] opacity-80 tabular-nums">
                              {cell.passRate !== null ? `${cell.passRate}%` : `${cell.gradedCount}/${cell.totalCount}`}
                            </div>
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {/* Per-Grade-Level Comparison */}
      {report.gradeLevelBreakdown.length > 0 && (
        <SectionCard
          title="Perbandingan per Tingkat Kelas (Kelas 1 – 6)"
          description="Agregasi capaian rata-rata, ketuntasan, dan kehadiran menurut tingkat jenjang."
        >
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {report.gradeLevelBreakdown.map((g) => {
              const pct = g.average !== null ? Math.min(100, Math.max(0, g.average)) : 0;
              return (
                <div
                  key={g.gradeLevel}
                  className="rounded-xl border border-slate-200/80 p-4 bg-white space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{g.label}</div>
                      <div className="text-[11px] text-slate-500">
                        {g.rombelCount} rombel · {g.totalStudents} siswa
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                        {formatVal(g.average)}
                      </div>
                      <div className="text-[10px] text-slate-500">Median {formatVal(g.median)}</div>
                    </div>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        g.average === null
                          ? 'bg-slate-200'
                          : g.average >= 85
                            ? 'bg-emerald-600'
                            : g.average >= report.kkm
                              ? 'bg-sky-700'
                              : 'bg-rose-500'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-600 tabular-nums">
                    <span>
                      Tuntas:{' '}
                      <strong className="text-emerald-700">{formatVal(g.passRate, '%')}</strong>
                    </span>
                    <span>
                      Remedial: <strong className="text-rose-700">{g.remedialEntries}</strong>
                    </span>
                    <span>Hadir: {formatVal(g.attendancePct, '%')}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </SectionCard>
      )}
    </div>
  );
};

// ============================================================
// 3. ATTENDANCE VS SCORE SCATTER PLOT (SVG)
// ============================================================

export const AnalyticsAttendanceScatterPanel: React.FC<{
  report: AnalyticsReport;
  onSelectStudentId: (studentId: string) => void;
}> = ({ report, onSelectStudentId }) => {
  const points = report.studentRows.filter(
    (r) => r.attendancePct !== null && r.averageScore !== null,
  );
  const minAtt = points.length > 0 ? Math.min(70, Math.floor(Math.min(...points.map((p) => p.attendancePct!)) / 5) * 5) : 70;
  const maxAtt = 100;
  const attSpan = Math.max(5, maxAtt - minAtt);

  const mapX = (att: number) => 48 + ((att - minAtt) / attSpan) * 480;
  const mapY = (score: number) => 200 - (Math.max(0, Math.min(100, score)) / 100) * 168;
  const kkmY = mapY(report.kkm);

  return (
    <SectionCard
      title="Diagram Sebar (Scatter Plot): Kehadiran vs Nilai Akhir"
      description="Setiap titik mewakili satu siswa. Klik titik untuk membuka profil analisis siswa tersebut."
      actions={
        <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
            Pengayaan (≥90)
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-sky-700" />
            Tuntas
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-600" />
            Remedial (&lt;KKM)
          </span>
        </div>
      }
    >
      {points.length === 0 ? (
        <EmptyState
          title="Belum Ada Data Sebaran"
          description="Isi nilai siswa untuk melihat korelasi visual antara kehadiran dan nilai akhir."
        />
      ) : (
        <div className="w-full overflow-x-auto">
          <svg
            viewBox="0 0 560 236"
            role="img"
            aria-label="Diagram sebar kehadiran terhadap nilai akhir siswa"
            className="w-full min-w-[340px] h-auto"
          >
            {/* Horizontal grid lines (0, 25, 50, 75, 100) */}
            {[0, 25, 50, 75, 100].map((val) => {
              const y = mapY(val);
              return (
                <g key={val}>
                  <line
                    x1="48"
                    y1={y}
                    x2="528"
                    y2={y}
                    stroke="#e2e8f0"
                    strokeDasharray={val === 0 ? undefined : '3 3'}
                    strokeWidth="1"
                  />
                  <text
                    x="40"
                    y={y + 4}
                    textAnchor="end"
                    fill="#64748b"
                    fontSize="11"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {val}
                  </text>
                </g>
              );
            })}

            {/* KKM Threshold Line */}
            <line
              x1="48"
              y1={kkmY}
              x2="528"
              y2={kkmY}
              stroke="#e11d48"
              strokeDasharray="5 4"
              strokeWidth="1.25"
            />
            <text
              x="526"
              y={kkmY - 5}
              textAnchor="end"
              fill="#be123c"
              fontSize="10"
              fontWeight="600"
              fontFamily="JetBrains Mono, monospace"
            >
              KKM {report.kkm}
            </text>

            {/* X-axis ticks */}
            {[minAtt, Math.round((minAtt + maxAtt) / 2), maxAtt].map((attTick) => {
              const x = mapX(attTick);
              return (
                <text
                  key={attTick}
                  x={x}
                  y="222"
                  textAnchor="middle"
                  fill="#64748b"
                  fontSize="11"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {attTick}%
                </text>
              );
            })}
            <text
              x="288"
              y="234"
              textAnchor="middle"
              fill="#94a3b8"
              fontSize="10"
            >
              Persentase Kehadiran (%)
            </text>

            {/* Student Scatter Dots */}
            {points.map((row) => {
              const cx = mapX(row.attendancePct!);
              const cy = mapY(row.averageScore!);
              const fill =
                row.isPassed === false
                  ? '#e11d48'
                  : (row.averageScore ?? 0) >= 90
                    ? '#059669'
                    : '#0369a1';
              return (
                <circle
                  key={row.student.id}
                  cx={cx}
                  cy={cy}
                  r="5.5"
                  fill={fill}
                  fillOpacity="0.82"
                  stroke="#ffffff"
                  strokeWidth="1.5"
                  className="cursor-pointer"
                  onClick={() => onSelectStudentId(row.student.id)}
                >
                  <title>
                    {`${row.student.name} (Kelas ${row.student.rombel}) — Kehadiran ${row.attendancePct}%, Nilai Akhir ${row.averageScore}`}
                  </title>
                </circle>
              );
            })}
          </svg>
        </div>
      )}
    </SectionCard>
  );
};

// ============================================================
// 4. STUDENT ANALYTICS DETAIL MODAL
// ============================================================

export const StudentAnalyticsDetailModal: React.FC<{
  row: StudentAnalyticsRow | null;
  kkm: number;
  otherSemester: '1' | '2';
  onClose: () => void;
  onOpenStudentRapor: (studentId: string) => void;
}> = ({ row, kkm, otherSemester, onClose, onOpenStudentRapor }) => {
  const riskMeta = row ? RISK_BADGE_MAP[row.riskLevel] : null;

  return (
    <Modal
      open={Boolean(row)}
      onClose={onClose}
      size="lg"
      title={row ? row.student.name : 'Profil Analisis Siswa'}
      subtitle={
        row
          ? `NIS ${row.student.nis} · Kelas ${row.student.rombel} · ${row.student.gender === 'L' ? 'Laki-laki' : 'Perempuan'}`
          : undefined
      }
    >
      {row && riskMeta && (
        <div className="space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge tone={riskMeta.tone}>{riskMeta.label}</StatusBadge>
              <StatusBadge tone="neutral">
                Predikat {row.predikat.kode} ({row.predikat.label})
              </StatusBadge>
              <StatusBadge tone={row.isRaporReady ? 'emerald' : 'neutral'}>
                {row.isRaporReady ? 'Siap Cetak Rapor' : 'Rapor Belum Lengkap'}
              </StatusBadge>
              {row.isChronicAbsent && (
                <StatusBadge tone="rose">Absensi Kronis</StatusBadge>
              )}
              {row.semesterDelta !== null && (
                <StatusBadge
                  tone={
                    row.semesterDelta > 0
                      ? 'emerald'
                      : row.semesterDelta < 0
                        ? 'rose'
                        : 'neutral'
                  }
                >
                  <span className="inline-flex items-center gap-0.5">
                    {row.semesterDelta > 0 ? (
                      <ArrowUpRight className="w-3 h-3" />
                    ) : row.semesterDelta < 0 ? (
                      <ArrowDownRight className="w-3 h-3" />
                    ) : (
                      <Minus className="w-3 h-3" />
                    )}
                    {formatDelta(row.semesterDelta)} vs Sem {otherSemester}
                  </span>
                </StatusBadge>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenStudentRapor(row.student.id);
              }}
              className={BTN_PRIMARY}
            >
              <span>Buka Rapor Siswa</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <StatStrip
            columns={4}
            delay={0}
            items={[
              {
                label: 'Rata-rata Akhir',
                value: formatVal(row.averageScore),
                hint: `Min ${formatVal(row.minScore)} · Maks ${formatVal(row.maxScore)}`,
                tone: row.isPassed === false ? 'rose' : 'sky',
              },
              {
                label: 'Kehadiran',
                value: formatVal(row.attendancePct, '%'),
                hint: `S:${row.totalSakit} · I:${row.totalIjin} · A:${row.totalAlfa}`,
              },
              {
                label: 'Formatif / Sumatif / SAS',
                value: `${formatVal(row.avgFormatif)} / ${formatVal(row.avgSumatif)} / ${formatVal(row.avgSas)}`,
                hint:
                  row.formatifToSasDelta !== null
                    ? `Selisih SAS vs Formatif: ${formatDelta(row.formatifToSasDelta)}`
                    : 'Rata-rata komponen',
              },
              {
                label: 'Terkuat / Terlemah',
                value: row.strongestSubject ? `${row.strongestSubject.score}` : '—',
                hint:
                  row.strongestSubject && row.weakestSubject
                    ? `${row.strongestSubject.name} · Terendah: ${row.weakestSubject.name} (${row.weakestSubject.score})`
                    : 'Belum ada nilai',
              },
            ]}
          />

          {/* 6-Component Mini Profile */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5 space-y-2">
            <div className="font-semibold text-slate-800">Profil 6 Komponen Penilaian Siswa</div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {[
                { label: 'Kehadiran', val: row.attendancePct },
                { label: 'Keaktifan', val: row.avgKeaktifan },
                { label: 'Sikap', val: row.avgSikap },
                { label: 'Formatif', val: row.avgFormatif },
                { label: 'Sumatif', val: row.avgSumatif },
                { label: 'SAS', val: row.avgSas },
              ].map((c) => (
                <div key={c.label} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-600">{c.label}</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {formatVal(c.val)}
                    </span>
                  </div>
                  <div className="h-1.5 bg-slate-200/80 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        c.val !== null && c.val < kkm ? 'bg-rose-500' : 'bg-sky-700'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(0, c.val ?? 0))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {(row.hasCatatanWali || row.ekstrakurikuler) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-200/80 bg-white p-3 space-y-1">
                <div className="text-[11px] font-semibold text-slate-700">Catatan Wali Kelas</div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  {row.hasCatatanWali ? row.catatanWali : 'Belum diisi oleh wali kelas.'}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-white p-3 space-y-1">
                <div className="text-[11px] font-semibold text-slate-700">Ekstrakurikuler</div>
                <p className="text-[11px] text-slate-600">
                  {row.ekstrakurikuler
                    ? `${row.ekstrakurikuler}${row.predikatEkskul ? ` — ${row.predikatEkskul}` : ''}`
                    : 'Belum tercatat ekstrakurikuler.'}
                </p>
              </div>
            </div>
          )}

          {row.riskReasons.length > 0 && (
            <div className="rounded-xl bg-amber-50/70 border border-amber-200/80 p-3.5 space-y-1 text-amber-950">
              <div className="font-semibold">Catatan Deteksi Dini &amp; Intervensi:</div>
              <ul className="list-disc list-inside space-y-0.5 text-[11px]">
                {row.riskReasons.map((reason, idx) => (
                  <li key={idx}>{reason}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="border border-slate-200/80 rounded-xl overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200/80 text-slate-600">
                <tr>
                  <th className="px-3 py-2 text-left font-semibold">Mata Pelajaran</th>
                  <th className="px-2.5 py-2 text-right font-semibold">Formatif</th>
                  <th className="px-2.5 py-2 text-right font-semibold">Sumatif</th>
                  <th className="px-2.5 py-2 text-right font-semibold">SAS</th>
                  <th className="px-2.5 py-2 text-right font-semibold">Akhir</th>
                  <th className="px-2.5 py-2 text-right font-semibold">KKM</th>
                  <th className="px-3 py-2 text-right font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {row.subjectDetails.map((sd) => (
                  <tr key={sd.subjectId} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2 font-medium text-slate-900">
                      <span className="font-mono text-[11px] font-bold text-sky-900 mr-1.5">
                        {sd.code}
                      </span>
                      {sd.name}
                    </td>
                    <td className="px-2.5 py-2 text-right font-mono tabular-nums text-slate-600">
                      {formatVal(sd.formatif)}
                    </td>
                    <td className="px-2.5 py-2 text-right font-mono tabular-nums text-slate-600">
                      {formatVal(sd.sumatif)}
                    </td>
                    <td className="px-2.5 py-2 text-right font-mono tabular-nums text-slate-600">
                      {formatVal(sd.sas)}
                    </td>
                    <td className="px-2.5 py-2 text-right font-mono tabular-nums font-bold text-slate-900">
                      {formatVal(sd.score)}
                    </td>
                    <td className="px-2.5 py-2 text-right font-mono tabular-nums text-slate-500">
                      {sd.kkm || kkm}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {sd.isPassed === null ? (
                        <StatusBadge tone="neutral">Belum</StatusBadge>
                      ) : sd.isPassed ? (
                        <StatusBadge tone="emerald">Tuntas</StatusBadge>
                      ) : (
                        <StatusBadge tone="rose">Remedial</StatusBadge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="pt-2 flex justify-end">
            <button type="button" onClick={onClose} className={BTN_SECONDARY}>
              Tutup
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
};
