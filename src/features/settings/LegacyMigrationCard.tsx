import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Database,
  Download,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useWorkspace } from '../../app/providers/WorkspaceContext';
import {
  AnimatedCard,
  BTN_PRIMARY,
  BTN_SECONDARY,
  ConfirmModal,
  StatusBadge,
} from '../../shared/components';
import { formatCloudErrorMessage } from '../../services/raporStorage';
import { downloadTextFile } from '../../utils/dapodikEngine';
import { notifyError, notifySuccess } from '../../utils/notifications';

interface LegacyMigrationCardProps {
  isAdmin: boolean;
}

export const LegacyMigrationCard: React.FC<LegacyMigrationCardProps> = ({ isAdmin }) => {
  const {
    workspace,
    schoolMembers,
    legacyMigrationPlan,
    isRunningLegacyMigration,
    handleRunLegacyDataMigration,
  } = useWorkspace();

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [lastResultSummary, setLastResultSummary] = useState<string | null>(null);

  if (!isAdmin) return null;

  const { needsMigration, summaryCounts, subjectMerges, gradingMethodDescription, assignmentSyncItems } =
    legacyMigrationPlan;

  const handleDownloadBackupBeforeMigration = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      reason: 'pre_legacy_rule_migration_backup',
      workspace,
      schoolMembers,
    };
    const dateSlug = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      `Backup_Sebelum_Migrasi_${dateSlug}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8',
    );
    notifySuccess('Backup JSON sebelum migrasi berhasil diunduh.');
  };

  const handleConfirmRun = async () => {
    try {
      const executed = await handleRunLegacyDataMigration();
      setConfirmOpen(false);
      const c = executed.summaryCounts;
      const parts: string[] = [];
      if (c.subjectsRemoved > 0) {
        parts.push(`${c.subjectsRemoved} mapel duplikat digabung (${c.gradesRemapped} nilai dipetakan)`);
      }
      if (c.gradingMethodMigrated) {
        parts.push('kebijakan metode pengolahan nilai terpusat Admin ditetapkan');
      }
      if (c.assignmentsCreated > 0 || c.assignmentsRemapped > 0) {
        parts.push(`${c.assignmentsCreated + c.assignmentsRemapped} penugasan guru disinkronkan`);
      }
      if (c.learningPlansUpdated > 0) {
        parts.push(`${c.learningPlansUpdated} perangkat pembelajaran disesuaikan`);
      }
      if (c.membersUpdated > 0) {
        parts.push(`${c.membersUpdated} profil akses guru diselaraskan`);
      }
      const msg =
        parts.length > 0
          ? `Migrasi selesai tanpa kehilangan data: ${parts.join(', ')}.`
          : 'Semua data sudah sesuai dengan aturan terbaru.';
      setLastResultSummary(msg);
      notifySuccess(msg);
    } catch (err) {
      notifyError(`Migrasi data gagal: ${formatCloudErrorMessage(err)}`);
    }
  };

  return (
    <AnimatedCard
      delay={0.02}
      className={`bg-white border rounded-xl p-4 sm:p-5 space-y-4 text-xs ${
        needsMigration ? 'border-amber-300/90' : 'border-emerald-200/80'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div
            className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${
              needsMigration
                ? 'bg-amber-50 border-amber-200 text-amber-800'
                : 'bg-emerald-50 border-emerald-200 text-emerald-700'
            }`}
          >
            {needsMigration ? (
              <Database className="w-4 h-4" aria-hidden="true" />
            ) : (
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-slate-900">
                Migrasi Data Lama ke Aturan Terbaru
              </h2>
              <StatusBadge tone={needsMigration ? 'amber' : 'emerald'}>
                {needsMigration ? 'Perlu Migrasi' : 'Sudah Sesuai Aturan'}
              </StatusBadge>
            </div>
            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
              Menyelaraskan data sekolah lama agar mematuhi aturan: (1) <strong>1 Bidang = 1 Master Mapel</strong>, (2){' '}
              <strong>Metode Pengolahan Nilai Terpusat (Hanya Admin)</strong>, dan (3){' '}
              <strong>Sinkronisasi Penugasan Mapel &amp; Rombel Guru</strong> tanpa menghapus nilai historis.
            </p>
          </div>
        </div>
      </div>

      {lastResultSummary && (
        <div
          role="status"
          className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 font-medium flex items-start gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{lastResultSummary}</span>
        </div>
      )}

      {!needsMigration ? (
        <div className="p-3.5 rounded-lg bg-emerald-50/60 border border-emerald-200/70 text-emerald-950 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
          <span>
            Seluruh katalog mata pelajaran, metode pengolahan nilai sekolah, perangkat pembelajaran, dan penugasan guru sudah konsisten dengan aturan terbaru.
          </span>
        </div>
      ) : (
        <>
          {/* Ringkasan Angka Dry-Run */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
              <div className="text-[11px] text-slate-500">Mapel Duplikat Digabung</div>
              <div className="text-lg font-semibold text-slate-900 tabular-nums mt-0.5">
                {summaryCounts.subjectsRemoved}
              </div>
              <div className="text-[11px] text-slate-500">
                {summaryCounts.gradesRemapped} nilai dipetakan aman
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
              <div className="text-[11px] text-slate-500">Kebijakan Metode Nilai</div>
              <div className="text-sm font-semibold text-sky-900 mt-1">
                {summaryCounts.gradingMethodMigrated ? 'Akan Ditetapkan' : 'Sudah Aktif'}
              </div>
              <div className="text-[11px] text-slate-500">
                {summaryCounts.learningPlansUpdated} perangkat dibersihkan
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
              <div className="text-[11px] text-slate-500">Penugasan Guru Disinkron</div>
              <div className="text-lg font-semibold text-slate-900 tabular-nums mt-0.5">
                {summaryCounts.assignmentsCreated + summaryCounts.assignmentsRemapped}
              </div>
              <div className="text-[11px] text-slate-500">
                {summaryCounts.membersUpdated} akun guru diperbarui
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
              <div className="text-[11px] text-slate-500">Jadwal &amp; Absensi Mapel</div>
              <div className="text-lg font-semibold text-slate-900 tabular-nums mt-0.5">
                {summaryCounts.schedulesRemapped +
                  summaryCounts.sessionsRemapped +
                  summaryCounts.timetablesRemapped}
              </div>
              <div className="text-[11px] text-slate-500">referensi mapel dipetakan</div>
            </div>
          </div>

          {/* Detail Pratinjau Migrasi */}
          <div className="space-y-3 border border-slate-200 rounded-xl p-3.5 bg-slate-50/50">
            <div className="font-semibold text-slate-800">
              Pratinjau Perubahan (Dry-Run — Belum Diterapkan):
            </div>

            {subjectMerges.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-amber-900 uppercase tracking-wide">
                  1. Penggabungan Mapel per Bidang ({subjectMerges.length} bidang)
                </div>
                <div className="space-y-1.5">
                  {subjectMerges.map((m) => (
                    <div
                      key={m.fieldKey}
                      className="p-2.5 rounded-lg bg-white border border-slate-200/80 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-slate-900">{m.fieldLabel}:</span>
                        <span className="text-rose-700 line-through">
                          {m.mergedDuplicates.map((d) => `${d.name} (${d.code})`).join(', ')}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                        <span className="font-semibold text-emerald-800">
                          {m.winnerName} ({m.winnerCode})
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-500 tabular-nums">
                        {m.affectedGradesCount} nilai · {m.affectedAssignmentsCount} penugasan ·{' '}
                        {m.affectedSchedulesCount} jadwal
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {summaryCounts.gradingMethodMigrated && (
              <div className="space-y-1">
                <div className="text-[11px] font-semibold text-sky-900 uppercase tracking-wide">
                  2. Kebijakan Metode Pengolahan Nilai Sekolah (Hanya Admin)
                </div>
                <p className="text-slate-700 bg-white border border-slate-200/80 rounded-lg p-2.5">
                  {gradingMethodDescription}
                </p>
              </div>
            )}

            {assignmentSyncItems.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-indigo-900 uppercase tracking-wide">
                  3. Sinkronisasi Penugasan Guru &amp; Rombel ({assignmentSyncItems.length} guru)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {assignmentSyncItems.slice(0, 8).map((item) => (
                    <div
                      key={item.teacherUid}
                      className="p-2 rounded-lg bg-white border border-slate-200/80 flex items-center justify-between gap-2"
                    >
                      <span className="font-medium text-slate-900 truncate">{item.teacherName}</span>
                      <span className="text-[11px] text-slate-500 shrink-0 tabular-nums">
                        +{item.createdAssignments} penugasan · {item.assignedRombels.length} rombel
                      </span>
                    </div>
                  ))}
                </div>
                {assignmentSyncItems.length > 8 && (
                  <p className="text-[11px] text-slate-500">
                    +{assignmentSyncItems.length - 8} guru lainnya akan ikut disinkronkan.
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleDownloadBackupBeforeMigration}
              className={BTN_SECONDARY}
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Unduh Backup JSON Dulu</span>
            </button>

            <button
              type="button"
              disabled={isRunningLegacyMigration}
              onClick={() => setConfirmOpen(true)}
              className={BTN_PRIMARY}
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isRunningLegacyMigration ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>
                {isRunningLegacyMigration ? 'Menjalankan Migrasi...' : 'Jalankan Migrasi Data Lama'}
              </span>
            </button>
          </div>
        </>
      )}

      <ConfirmModal
        isOpen={confirmOpen}
        title="Konfirmasi Migrasi Data Lama"
        description={
          <div className="space-y-2">
            <p>
              Sistem akan menyelaraskan data sekolah ke aturan terbaru (menggabungkan{' '}
              <strong>{summaryCounts.subjectsRemoved} mapel duplikat</strong>, memetakan{' '}
              <strong>{summaryCounts.gradesRemapped} catatan nilai</strong>, menetapkan kebijakan
              metode nilai terpusat Admin, serta menyinkronkan{' '}
              <strong>
                {summaryCounts.assignmentsCreated + summaryCounts.assignmentsRemapped} penugasan guru
              </strong>
              ).
            </p>
            <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" aria-hidden="true" />
              <span>
                Seluruh nilai mentah siswa dipertahankan 100% dan tidak ada nilai historis yang dihapus.
                Disarankan mengunduh backup JSON terlebih dahulu sebelum melanjutkan.
              </span>
            </div>
          </div>
        }
        variant="primary"
        confirmLabel="Ya, Jalankan Migrasi Sekarang"
        cancelLabel="Batal"
        isProcessing={isRunningLegacyMigration}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => void handleConfirmRun()}
      />
    </AnimatedCard>
  );
};
