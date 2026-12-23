import React, { useState } from 'react';

interface BarDatum {
  label: string;
  siswa: number;
  kapasitas: number;
}

export const DapodikRombelBarChart: React.FC<{ data: BarDatum[] }> = ({ data }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (data.length === 0) {
    return (
      <div className="h-56 flex items-center justify-center text-xs text-slate-500">
        Belum ada data rombongan belajar reguler untuk ditampilkan.
      </div>
    );
  }

  const maxVal = Math.max(10, ...data.flatMap((d) => [d.siswa, d.kapasitas]));
  const niceMax = Math.ceil(maxVal / 10) * 10;
  const ticks = [
    0,
    Math.round(niceMax * 0.25),
    Math.round(niceMax * 0.5),
    Math.round(niceMax * 0.75),
    niceMax,
  ];
  const chartHeight = 168;
  const chartTop = 18;
  const colWidth = Math.max(46, Math.min(72, 560 / Math.max(1, data.length)));
  const svgWidth = Math.max(360, data.length * colWidth + 56);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-end gap-4 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-xs bg-sky-800" aria-hidden="true" />
          Siswa Aktif
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-xs bg-slate-300" aria-hidden="true" />
          Kapasitas
        </span>
      </div>
      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${svgWidth} 220`} className="w-full min-w-[320px] h-56">
          {ticks.map((t) => {
            const y = chartTop + chartHeight - (t / niceMax) * chartHeight;
            return (
              <g key={t}>
                <line
                  x1="36"
                  x2={svgWidth - 12}
                  y1={y}
                  y2={y}
                  stroke="#e2e8f0"
                  strokeDasharray="3 3"
                />
                <text
                  x="30"
                  y={y + 3.5}
                  textAnchor="end"
                  fontSize="10.5"
                  fill="#64748b"
                >
                  {t}
                </text>
              </g>
            );
          })}

          {data.map((d, idx) => {
            const groupX = 44 + idx * colWidth;
            const barW = Math.min(18, (colWidth - 16) / 2);
            const hSiswa = (d.siswa / niceMax) * chartHeight;
            const hKap = (d.kapasitas / niceMax) * chartHeight;
            const ySiswa = chartTop + chartHeight - hSiswa;
            const yKap = chartTop + chartHeight - hKap;
            const isHovered = hoveredIdx === idx;
            return (
              <g
                key={d.label}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-default"
              >
                {isHovered && (
                  <rect
                    x={groupX - 4}
                    y={chartTop}
                    width={barW * 2 + 12}
                    height={chartHeight}
                    rx="4"
                    fill="#f8fafc"
                  />
                )}
                <rect
                  x={groupX}
                  y={ySiswa}
                  width={barW}
                  height={Math.max(0, hSiswa)}
                  rx="3"
                  fill={isHovered ? '#0c4a6e' : '#075985'}
                />
                <rect
                  x={groupX + barW + 4}
                  y={yKap}
                  width={barW}
                  height={Math.max(0, hKap)}
                  rx="3"
                  fill={isHovered ? '#94a3b8' : '#cbd5e1'}
                />
                <text
                  x={groupX + barW + 2}
                  y={chartTop + chartHeight + 17}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight={isHovered ? '600' : '500'}
                  fill={isHovered ? '#0f172a' : '#475569'}
                >
                  {d.label}
                </text>
                {isHovered && (
                  <text
                    x={groupX + barW + 2}
                    y={Math.max(12, Math.min(ySiswa, yKap) - 6)}
                    textAnchor="middle"
                    fontSize="10.5"
                    fontWeight="600"
                    fill="#0f172a"
                  >
                    {d.siswa}/{d.kapasitas}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};

interface DonutDatum {
  label: string;
  value: number;
  color: string;
}

export const DapodikBuildingDonutChart: React.FC<{ data: DonutDatum[] }> = ({ data }) => {
  const total = data.reduce((acc, d) => acc + d.value, 0);
  if (total === 0) {
    return (
      <div className="h-56 flex items-center justify-center text-xs text-slate-500 text-center px-4">
        Belum ada data bangunan tercatat pada sekolah ini.
      </div>
    );
  }

  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative w-36 h-36">
        <svg viewBox="0 0 160 160" className="w-full h-full -rotate-90">
          {data.map((slice) => {
            const pct = slice.value / total;
            const dash = pct * circumference;
            const currentOffset = offset;
            offset += dash;
            return (
              <circle
                key={slice.label}
                cx="80"
                cy="80"
                r={radius}
                fill="none"
                stroke={slice.color}
                strokeWidth="20"
                strokeDasharray={`${Math.max(0, dash - 2)} ${circumference}`}
                strokeDashoffset={-currentOffset}
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="text-2xl font-bold text-slate-900 tabular-nums">{total}</span>
          <span className="text-[11px] text-slate-500">Bangunan</span>
        </div>
      </div>

      <div className="flex flex-wrap justify-center gap-x-4 gap-y-1.5 text-xs text-slate-600">
        {data.map((slice) => (
          <span key={slice.label} className="inline-flex items-center gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-xs shrink-0"
              style={{ backgroundColor: slice.color }}
              aria-hidden="true"
            />
            <span>
              {slice.label}:{' '}
              <strong className="text-slate-900 tabular-nums">{slice.value}</strong>
            </span>
          </span>
        ))}
      </div>
    </div>
  );
};
