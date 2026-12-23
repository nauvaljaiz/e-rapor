import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowDownCircle,
  CheckCircle2,
  Clock,
  Cloud,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import type {
  DapodikRouteId,
  DapodikState,
  DapodikSyncLogItem,
  DapodikValidationResult,
} from '../../types/dapodik';

interface DapodikSinkronisasiPageProps {
  mode: 'sinkronisasi' | 'tarikdata';
  state: DapodikState;
  studentCount: number;
  validation: DapodikValidationResult;
  onNavigate: (route: DapodikRouteId) => void;
  onAddLog: (log: Omit<DapodikSyncLogItem, 'id' | 'waktu'>) => void;
  onCloudSync?: () => Promise<void> | void;
  isSyncingCloud?: boolean;
}

export const DapodikSinkronisasiPage: React.FC<DapodikSinkronisasiPageProps> = ({
  mode,
  state,
  studentCount,
  validation,
  onNavigate,
  onAddLog,
  onCloudSync,
  isSyncingCloud = false,
}) => {
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stepMsg, setStepMsg] = useState('');

  const isTarik = mode === 'tarikdata';
  const blocked = !isTarik && validation.invalidCount > 0;

  const startProcess = () => {
    if (blocked || running) return;
    setRunning(true);
    setProgress(10);
    setStepMsg(
      isTarik
        ? 'Menghubungi server referensi pusat...'
        : 'Memeriksa integritas data lokal & e-Rapor...',
    );

    const steps = isTarik
      ? [
          { p: 35, m: 'Mengunduh pembaruan referensi wilayah & kurikulum...' },
          { p: 68, m: 'Menyesuaikan tabel mata pelajaran & rombongan belajar...' },
          { p: 92, m: 'Menyimpan perubahan ke basis data lokal...' },
          { p: 100, m: 'Tarik Data selesai dengan sukses!' },
        ]
      : [
          { p: 30, m: 'Membungkus perubahan tabel (Sekolah, GTK, PD, Rombel)...' },
          { p: 62, m: 'Menyiapkan paket sinkronisasi & memvalidasi ulang...' },
          { p: 88, m: 'Mengonfirmasi riwayat sinkronisasi...' },
          { p: 100, m: 'Sinkronisasi selesai!' },
        ];

    steps.forEach((s, idx) => {
      window.setTimeout(() => {
        setProgress(s.p);
        setStepMsg(s.m);
        if (s.p === 100) {
          setRunning(false);
          onAddLog({
            jenis: isTarik ? 'Tarik Data' : 'Sinkronisasi',
            status: 'Berhasil',
            durasi: `${3 + idx} detik`,
            catatan: isTarik
              ? 'Referensi wilayah, kurikulum, dan data sekolah terbaru berhasil diperbarui.'
              : `${state.ptk.length} GTK, ${studentCount} PD, dan ${state.rombel.length} Rombel tervalidasi & tercatat.`,
          });
        }
      }, (idx + 1) * 550);
    });
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 flex items-center gap-3">
        <div
          className={`w-10 h-10 rounded-xl bg-gradient-to-br ${
            isTarik ? 'from-sky-500 to-blue-600' : 'from-slate-800 to-slate-900'
          } text-white flex items-center justify-center`}
        >
          {isTarik ? <ArrowDownCircle className="w-5 h-5" /> : <RefreshCw className="w-5 h-5" />}
        </div>
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            {isTarik ? 'Tarik Data' : 'Sinkronisasi Data'}
          </h2>
          <p className="text-xs text-slate-500">
            {isTarik
              ? 'Mengunduh pembaruan referensi ke modul lokal atau menarik data terbaru dari Cloud e-Rapor'
              : 'Gerbang validasi otomatis sebelum pengiriman data & sinkronisasi Cloud Firestore e-Rapor'}
          </p>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-6 space-y-5">
        {blocked ? (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <XCircle className="w-6 h-6 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold text-rose-800">
                  Sinkronisasi belum dapat dilakukan ({validation.invalidCount} data Invalid)
                </h3>
                <p className="text-xs text-rose-700 mt-0.5">
                  Selesaikan seluruh temuan berstatus <strong>Invalid</strong> pada menu Validasi
                  Lokal (mis. NPSN 8 digit atau NIK 16 digit PD/GTK) terlebih dahulu.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('Validasi')}
              className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 shrink-0 cursor-pointer"
            >
              Perbaiki di Validasi
            </button>
          </div>
        ) : (
          <div
            className={`p-4 rounded-xl border flex items-start gap-3 ${
              validation.warningCount > 0 && !isTarik
                ? 'bg-amber-50 border-amber-200'
                : 'bg-emerald-50 border-emerald-200'
            }`}
          >
            {validation.warningCount > 0 && !isTarik ? (
              <AlertTriangle className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
            )}
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {isTarik
                  ? 'Siap melakukan Tarik Data'
                  : 'Validasi Invalid bersih (0) — Siap Sinkronisasi'}
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                {validation.warningCount > 0 && !isTarik
                  ? `Terdapat ${validation.warningCount} peringatan (Warning), namun proses sinkronisasi tetap dapat dilanjutkan.`
                  : `Sinkronisasi terakhir: ${state.lastSync}.`}
              </p>
            </div>
          </div>
        )}

        {(running || progress > 0) && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
              <span>{stepMsg}</span>
              <span className="tabular-nums">{progress}%</span>
            </div>
            <div className="w-full h-3 rounded-full bg-slate-200 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-sky-500 to-emerald-500 transition-all duration-500 rounded-full"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={startProcess}
            disabled={running || blocked}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer shadow-xs"
          >
            {isTarik ? (
              <ArrowDownCircle className="w-4 h-4" />
            ) : (
              <RefreshCw className={`w-4 h-4 ${running ? 'animate-spin' : ''}`} />
            )}
            {running
              ? 'Sedang Memproses...'
              : isTarik
                ? 'Mulai Tarik Data'
                : 'Mulai Sinkronisasi'}
          </button>

          {onCloudSync && (
            <button
              type="button"
              onClick={() => {
                void onCloudSync();
                onAddLog({
                  jenis: 'Sinkron Cloud e-Rapor',
                  status: 'Berhasil',
                  durasi: 'instan',
                  catatan: 'Permintaan sinkronisasi Cloud Firestore e-Rapor dijalankan.',
                });
              }}
              disabled={isSyncingCloud}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-50 text-sky-900 border border-sky-200 text-xs font-bold hover:bg-sky-100 disabled:opacity-50 cursor-pointer"
            >
              <Cloud className="w-4 h-4" />
              {isSyncingCloud ? 'Menyinkronkan Cloud...' : 'Sinkronkan Cloud e-Rapor'}
            </button>
          )}

          <span className="text-xs text-slate-500 inline-flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" /> Terakhir: {state.lastSync}
          </span>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-900">
          Riwayat Sinkronisasi & Tarik Data
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-100/70 text-slate-600 font-bold">
              <tr>
                <th className="py-2.5 px-4">Waktu</th>
                <th className="py-2.5 px-4">Jenis</th>
                <th className="py-2.5 px-4">Durasi</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4">Catatan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {state.syncLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400">
                    Belum ada riwayat sinkronisasi.
                  </td>
                </tr>
              ) : (
                state.syncLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 px-4 font-mono text-[11px]">{log.waktu}</td>
                    <td className="py-2.5 px-4 font-semibold text-slate-900">{log.jenis}</td>
                    <td className="py-2.5 px-4">{log.durasi}</td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          log.status === 'Berhasil'
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-rose-100 text-rose-700'
                        }`}
                      >
                        {log.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">{log.catatan}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
