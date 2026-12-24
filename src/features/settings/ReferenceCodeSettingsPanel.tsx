import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Hash,
  History,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldAlert,
  SlidersHorizontal,
} from 'lucide-react';
import {
  BTN_PRIMARY,
  BTN_SECONDARY,
  ConfirmModal,
  INPUT_CLS,
  ReferenceCodeBadge,
  SELECT_CLS,
  StatusBadge,
} from '../../shared/components';
import { useWorkspace } from '../../app/providers/WorkspaceContext';
import type {
  ReferenceCodeConfig,
  ReferenceEntityRuleConfig,
  ReferenceEntityType,
  ReferenceSequenceScope,
} from '../../types/referenceCode';
import {
  buildAuditActionLabel,
  buildRuleExample,
  extractPrimaryYearFromAcademicYear,
  REFERENCE_ENTITY_TYPES,
  sanitizeReferencePrefix,
} from '../../utils/referenceCodes';
import { notifyError, notifySuccess } from '../../utils/notifications';

type PanelSubTab = 'config' | 'migration' | 'override' | 'audit';

export const ReferenceCodeSettingsPanel: React.FC = () => {
  const {
    workspace,
    schoolMembers,
    verifiedAdmin,
    user,
    referenceCodeConfig,
    referenceCodeAuditLogs,
    isMigratingReferenceCodes,
    handleUpdateReferenceCodeConfig,
    handleResetReferenceSequence,
    handleRunReferenceCodeMigration,
    handleRegenerateReferenceCode,
    handleRefreshReferenceCodeAudit,
  } = useWorkspace();

  const canManage = verifiedAdmin || !user;

  const [activeTab, setActiveTab] = useState<PanelSubTab>('config');
  const [draftConfig, setDraftConfig] = useState<ReferenceCodeConfig>(referenceCodeConfig);
  const [isSavingConfig, setIsSavingConfig] = useState(false);

  // Reset sequence state
  const [resetEntityType, setResetEntityType] = useState<ReferenceEntityType>('student');
  const [resetSequenceVal, setResetSequenceVal] = useState('0');
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  // Controlled Admin override / regeneration state
  const [overrideEntityType, setOverrideEntityType] = useState<'teacher' | 'subject' | 'student'>('teacher');
  const [overrideTargetId, setOverrideTargetId] = useState('');
  const [overrideCustomCode, setOverrideCustomCode] = useState('');
  const [overrideReason, setOverrideReason] = useState('');
  const [confirmOverrideOpen, setConfirmOverrideOpen] = useState(false);
  const [isApplyingOverride, setIsApplyingOverride] = useState(false);

  // Audit filter
  const [auditQuery, setAuditQuery] = useState('');

  React.useEffect(() => {
    setDraftConfig(referenceCodeConfig);
  }, [referenceCodeConfig]);

  const coverageStats = useMemo(() => {
    const classProfiles = Object.values(workspace.school.classProfiles || {});
    const assignments = Object.values(workspace.teachingAssignments || {});
    const schedules = Object.values(workspace.schedules || {});
    const attLogs = Object.values(workspace.attendanceLogs || {});
    const subjAtt = Object.values(workspace.subjectAttendanceSessions || {});
    const notes = Object.values(workspace.notes || {});

    const rows = [
      {
        label: 'Guru & GTK',
        coded: schoolMembers.filter((m) => Boolean(m.referenceCode)).length,
        total: schoolMembers.length,
        prefix: referenceCodeConfig.rules.teacher.prefix,
      },
      {
        label: 'Master Mata Pelajaran',
        coded: workspace.subjects.filter((s) => Boolean(s.referenceCode)).length,
        total: workspace.subjects.length,
        prefix: referenceCodeConfig.rules.subject.prefix,
      },
      {
        label: 'Peserta Didik',
        coded: workspace.students.filter((s) => Boolean(s.referenceCode)).length,
        total: workspace.students.length,
        prefix: referenceCodeConfig.rules.student.prefix,
      },
      {
        label: 'Rombongan Belajar',
        coded: classProfiles.filter((c) => Boolean(c.referenceCode)).length,
        total: classProfiles.length,
        prefix: referenceCodeConfig.rules.rombel.prefix,
      },
      {
        label: 'Penugasan Guru',
        coded: assignments.filter((a) => Boolean(a.referenceCode)).length,
        total: assignments.length,
        prefix: referenceCodeConfig.rules.teaching_assignment.prefix,
      },
      {
        label: 'Jadwal Pelajaran',
        coded: schedules.filter((s) => Boolean(s.referenceCode)).length,
        total: schedules.length,
        prefix: referenceCodeConfig.rules.schedule.prefix,
      },
      {
        label: 'Absensi Kelas & Mapel',
        coded:
          attLogs.filter((a) => Boolean(a.referenceCode)).length +
          subjAtt.filter((s) => Boolean(s.referenceCode)).length,
        total: attLogs.length + subjAtt.length,
        prefix: `${referenceCodeConfig.rules.class_attendance.prefix}/${referenceCodeConfig.rules.subject_attendance.prefix}`,
      },
      {
        label: 'Catatan Rapor',
        coded: notes.filter((n) => Boolean(n.referenceCode)).length,
        total: notes.length,
        prefix: referenceCodeConfig.rules.report_card.prefix,
      },
    ];
    const totalEntities = rows.reduce((sum, r) => sum + r.total, 0);
    const totalCoded = rows.reduce((sum, r) => sum + r.coded, 0);
    return { rows, totalEntities, totalCoded, uncoded: totalEntities - totalCoded };
  }, [workspace, schoolMembers, referenceCodeConfig]);

  const overrideOptions = useMemo(() => {
    if (overrideEntityType === 'teacher') {
      return schoolMembers.map((m) => ({
        id: m.uid,
        name: m.displayName,
        code: m.referenceCode || '-',
      }));
    }
    if (overrideEntityType === 'subject') {
      return workspace.subjects.map((s) => ({
        id: s.id,
        name: s.name,
        code: s.referenceCode || '-',
      }));
    }
    return workspace.students.map((s) => ({
      id: s.id,
      name: `${s.name} (${s.rombel})`,
      code: s.referenceCode || '-',
    }));
  }, [overrideEntityType, schoolMembers, workspace.subjects, workspace.students]);

  const selectedOverrideItem = useMemo(
    () => overrideOptions.find((o) => o.id === overrideTargetId) || overrideOptions[0] || null,
    [overrideOptions, overrideTargetId],
  );

  const filteredAuditLogs = useMemo(() => {
    const q = auditQuery.trim().toLowerCase();
    if (!q) return referenceCodeAuditLogs;
    return referenceCodeAuditLogs.filter(
      (log) =>
        (log.code && log.code.toLowerCase().includes(q)) ||
        (log.previousCode && log.previousCode.toLowerCase().includes(q)) ||
        log.summary.toLowerCase().includes(q) ||
        log.actorName.toLowerCase().includes(q) ||
        log.entityType.toLowerCase().includes(q),
    );
  }, [referenceCodeAuditLogs, auditQuery]);

  if (!canManage) return null;

  const isConfigDirty = JSON.stringify(draftConfig) !== JSON.stringify(referenceCodeConfig);

  const updateRule = (
    entityType: ReferenceEntityType,
    patch: Partial<ReferenceEntityRuleConfig>,
  ) => {
    setDraftConfig((prev) => {
      const current = prev.rules[entityType];
      const nextRule: ReferenceEntityRuleConfig = { ...current, ...patch };
      nextRule.example = buildRuleExample(nextRule);
      return {
        ...prev,
        rules: {
          ...prev.rules,
          [entityType]: nextRule,
        },
      };
    });
  };

  const handleSaveConfig = async () => {
    setIsSavingConfig(true);
    try {
      await handleUpdateReferenceCodeConfig(draftConfig);
      notifySuccess('Konfigurasi format kode referensi berhasil disimpan. Kode lama tetap aman.');
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Gagal menyimpan konfigurasi kode.');
    } finally {
      setIsSavingConfig(false);
    }
  };

  const handleConfirmResetSequence = async () => {
    const rule = referenceCodeConfig.rules[resetEntityType];
    const scopeKey =
      rule.scope === 'academic_year'
        ? extractPrimaryYearFromAcademicYear(workspace.school.academicYear)
        : 'global';
    try {
      await handleResetReferenceSequence(resetEntityType, scopeKey, Number(resetSequenceVal) || 0);
      notifySuccess(
        `Counter ${rule.label} (${scopeKey}) diperbarui. Seluruh kode yang sudah tersimpan tetap utuh.`,
      );
      setConfirmResetOpen(false);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Gagal mereset counter.');
    }
  };

  const handleConfirmOverride = async () => {
    if (!selectedOverrideItem) return;
    setIsApplyingOverride(true);
    try {
      const nextCode = await handleRegenerateReferenceCode({
        entityType: overrideEntityType,
        entityId: selectedOverrideItem.id,
        previousCode: selectedOverrideItem.code !== '-' ? selectedOverrideItem.code : undefined,
        customCode: overrideCustomCode.trim() || undefined,
        reason: overrideReason.trim() || 'Koreksi administratif oleh Admin',
      });
      notifySuccess(`Kode ${selectedOverrideItem.name} berhasil diperbarui menjadi ${nextCode}.`);
      setOverrideCustomCode('');
      setOverrideReason('');
      setConfirmOverrideOpen(false);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Gagal mengubah kode referensi.');
    } finally {
      setIsApplyingOverride(false);
    }
  };

  const tabs: Array<{ id: PanelSubTab; label: string; icon: React.ReactNode }> = [
    { id: 'config', label: 'Konfigurasi Format', icon: <SlidersHorizontal className="w-3.5 h-3.5" /> },
    { id: 'migration', label: 'Cakupan & Migrasi', icon: <Database className="w-3.5 h-3.5" /> },
    { id: 'override', label: 'Koreksi Kode (Admin)', icon: <ShieldAlert className="w-3.5 h-3.5" /> },
    {
      id: 'audit',
      label: `Audit Log (${referenceCodeAuditLogs.length})`,
      icon: <History className="w-3.5 h-3.5" />,
    },
  ];

  return (
    <section className="bg-white border border-slate-200/80 rounded-xl p-5 sm:p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-200/80">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-sky-800 text-white flex items-center justify-center shrink-0">
            <Hash className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-slate-900">
                Sistem Kode Referensi Otomatis
              </h2>
              <StatusBadge tone="sky">v{referenceCodeConfig.version}</StatusBadge>
              {workspace.school.academicYearCode && (
                <ReferenceCodeBadge
                  code={workspace.school.academicYearCode}
                  label="Kode Tahun Ajaran"
                  size="xs"
                />
              )}
            </div>
            <p className="text-xs text-slate-600 mt-1 max-w-2xl leading-relaxed">
              Kelola format prefix, panjang nomor urut, dan ruang lingkup generator kode referensi terpusat untuk guru, mapel, siswa, rombel, penugasan, jadwal, dan dokumen akademik.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleRunReferenceCodeMigration()}
          disabled={isMigratingReferenceCodes}
          className={BTN_SECONDARY}
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${isMigratingReferenceCodes ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>
            {isMigratingReferenceCodes
              ? 'Memigrasi Data...'
              : coverageStats.uncoded > 0
                ? `Migrasi ${coverageStats.uncoded} Data Lama`
                : 'Cek & Migrasi Data Lama'}
          </span>
        </button>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200/80 pb-3">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                if (tab.id === 'audit') void handleRefreshReferenceCodeAudit();
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-sky-800 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: Konfigurasi Format */}
      {activeTab === 'config' && (
        <div className="space-y-4">
          <div className="overflow-x-auto border border-slate-200/80 rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-slate-200/80 text-slate-600">
                <tr>
                  <th className="px-3.5 py-2.5 font-semibold">Entitas</th>
                  <th className="px-3 py-2.5 font-semibold w-28">Prefix</th>
                  <th className="px-3 py-2.5 font-semibold w-24">Pemisah</th>
                  <th className="px-3 py-2.5 font-semibold w-24">Digit Urut</th>
                  <th className="px-3 py-2.5 font-semibold w-36">Ruang Lingkup</th>
                  <th className="px-3.5 py-2.5 font-semibold">Contoh Format</th>
                  <th className="px-3 py-2.5 font-semibold text-center w-20">Aktif</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {REFERENCE_ENTITY_TYPES.map((key) => {
                  const rule = draftConfig.rules[key];
                  return (
                    <tr key={key} className="hover:bg-slate-50/60">
                      <td className="px-3.5 py-2.5 font-medium text-slate-900">{rule.label}</td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          maxLength={6}
                          value={rule.prefix}
                          onChange={(e) =>
                            updateRule(key, {
                              prefix: sanitizeReferencePrefix(e.target.value, rule.prefix),
                            })
                          }
                          aria-label={`Prefix ${rule.label}`}
                          className="w-20 h-8 px-2 text-xs font-mono uppercase bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-700"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <select
                          value={rule.separator}
                          onChange={(e) =>
                            updateRule(key, { separator: e.target.value as '-' | '_' | '/' })
                          }
                          aria-label={`Pemisah ${rule.label}`}
                          className="h-8 px-2 text-xs font-mono bg-white border border-slate-200 rounded-md"
                        >
                          <option value="-">-</option>
                          <option value="_">_</option>
                          <option value="/">/</option>
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        {rule.padLength === 0 ? (
                          <span className="text-[11px] text-slate-400">Deterministik</span>
                        ) : (
                          <select
                            value={rule.padLength}
                            onChange={(e) => updateRule(key, { padLength: Number(e.target.value) })}
                            aria-label={`Panjang nomor urut ${rule.label}`}
                            className="h-8 px-2 text-xs font-mono bg-white border border-slate-200 rounded-md"
                          >
                            <option value={3}>3 digit</option>
                            <option value={4}>4 digit</option>
                            <option value={5}>5 digit</option>
                          </select>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <select
                          value={rule.scope}
                          onChange={(e) =>
                            updateRule(key, { scope: e.target.value as ReferenceSequenceScope })
                          }
                          aria-label={`Ruang lingkup ${rule.label}`}
                          className="h-8 px-2 text-xs bg-white border border-slate-200 rounded-md"
                        >
                          <option value="global">Global Sekolah</option>
                          <option value="academic_year">Per Tahun Ajaran</option>
                        </select>
                      </td>
                      <td className="px-3.5 py-2">
                        <ReferenceCodeBadge
                          code={rule.example}
                          label={`Contoh ${rule.label}`}
                          size="xs"
                          copyable={false}
                        />
                      </td>
                      <td className="px-3 py-2 text-center">
                        <input
                          type="checkbox"
                          checked={rule.enabled}
                          onChange={(e) => updateRule(key, { enabled: e.target.checked })}
                          aria-label={`Aktifkan kode ${rule.label}`}
                          className="w-4 h-4 rounded border-slate-300 text-sky-800 focus:ring-sky-700"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-[11px] text-slate-500">
              Perubahan prefix/format hanya berlaku untuk data baru. Seluruh kode yang sudah tersimpan tetap dipertahankan agar referensi historis tidak putus.
            </p>
            <div className="flex items-center gap-2">
              {isConfigDirty && (
                <button
                  type="button"
                  onClick={() => setDraftConfig(referenceCodeConfig)}
                  className={BTN_SECONDARY}
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Batal</span>
                </button>
              )}
              <button
                type="button"
                disabled={!isConfigDirty || isSavingConfig}
                onClick={() => void handleSaveConfig()}
                className={BTN_PRIMARY}
              >
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isSavingConfig ? 'Menyimpan...' : 'Simpan Konfigurasi Kode'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Cakupan & Migrasi Data Lama */}
      {activeTab === 'migration' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
              <div className="text-[11px] font-medium text-slate-500">Total Entitas Tercatat</div>
              <div className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">
                {coverageStats.totalEntities}
              </div>
            </div>
            <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/60 p-3.5">
              <div className="text-[11px] font-medium text-emerald-700">Sudah Memiliki Kode</div>
              <div className="text-xl font-bold text-emerald-900 tabular-nums mt-0.5">
                {coverageStats.totalCoded}
              </div>
            </div>
            <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 p-3.5">
              <div className="text-[11px] font-medium text-amber-800">Belum Berkode</div>
              <div className="text-xl font-bold text-amber-950 tabular-nums mt-0.5">
                {coverageStats.uncoded}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {coverageStats.rows.map((row) => {
              const complete = row.total === 0 || row.coded === row.total;
              return (
                <div
                  key={row.label}
                  className="rounded-xl border border-slate-200/80 bg-white p-3.5 flex flex-col justify-between gap-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800">{row.label}</span>
                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                      {row.prefix}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="font-semibold text-slate-900">
                      {row.coded} / {row.total}
                    </span>
                    {complete ? (
                      <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Lengkap
                      </span>
                    ) : (
                      <span className="text-[11px] text-amber-700 font-medium">
                        {row.total - row.coded} perlu migrasi
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Safe Counter Reset */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 space-y-3">
            <div>
              <h3 className="text-xs font-semibold text-slate-900">
                Penyetelan Ulang Nomor Urut (Counter Sequence)
              </h3>
              <p className="text-[11px] text-slate-600 mt-0.5">
                Menyetel ulang counter hanya memengaruhi nomor urut berikutnya. Kode lama tidak diubah dan indeks keunikan otomatis melewati nomor yang sudah terpakai.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
              <div className="sm:col-span-5">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Jenis Entitas
                </label>
                <select
                  value={resetEntityType}
                  onChange={(e) => setResetEntityType(e.target.value as ReferenceEntityType)}
                  className={SELECT_CLS}
                >
                  {REFERENCE_ENTITY_TYPES.filter(
                    (k) => referenceCodeConfig.rules[k].padLength > 0,
                  ).map((k) => (
                    <option key={k} value={k}>
                      {referenceCodeConfig.rules[k].label} ({referenceCodeConfig.rules[k].prefix})
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-4">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Nomor Terakhir (Mulai dari N+1)
                </label>
                <input
                  type="number"
                  min={0}
                  value={resetSequenceVal}
                  onChange={(e) => setResetSequenceVal(e.target.value)}
                  className={INPUT_CLS}
                />
              </div>
              <div className="sm:col-span-3">
                <button
                  type="button"
                  onClick={() => setConfirmResetOpen(true)}
                  className={`${BTN_SECONDARY} w-full justify-center`}
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Setel Counter</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Koreksi Kode Terkontrol (Admin Only) */}
      {activeTab === 'override' && (
        <div className="space-y-4">
          <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900">
            <strong>Koreksi Khusus Admin:</strong> Secara default kode bersifat tetap dan tidak berubah saat nama diedit. Gunakan fitur ini hanya untuk koreksi administratif. Kode lama otomatis disimpan sebagai riwayat alias dan dicatat ke Audit Log.
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Jenis Entitas
              </label>
              <select
                value={overrideEntityType}
                onChange={(e) => {
                  setOverrideEntityType(e.target.value as 'teacher' | 'subject' | 'student');
                  setOverrideTargetId('');
                }}
                className={SELECT_CLS}
              >
                <option value="teacher">Guru &amp; GTK</option>
                <option value="subject">Master Mata Pelajaran</option>
                <option value="student">Peserta Didik</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Pilih Data
              </label>
              <select
                value={selectedOverrideItem?.id || ''}
                onChange={(e) => setOverrideTargetId(e.target.value)}
                className={SELECT_CLS}
              >
                {overrideOptions.length === 0 ? (
                  <option value="">Belum ada data</option>
                ) : (
                  overrideOptions.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} · [{item.code}]
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Kode Baru Kustom (Opsional — kosongkan untuk regenerasi otomatis)
              </label>
              <input
                type="text"
                value={overrideCustomCode}
                onChange={(e) => setOverrideCustomCode(e.target.value.toUpperCase())}
                placeholder={referenceCodeConfig.rules[overrideEntityType].example}
                className={`${INPUT_CLS} font-mono uppercase`}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Alasan Perubahan (Tercatat di Audit Log)
              </label>
              <input
                type="text"
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
                placeholder="Mis. Penyesuaian kode referensi SK tahun berjalan"
                className={INPUT_CLS}
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <div className="text-xs text-slate-600 flex items-center gap-2">
              <span>Kode saat ini:</span>
              {selectedOverrideItem && selectedOverrideItem.code !== '-' ? (
                <ReferenceCodeBadge code={selectedOverrideItem.code} size="sm" />
              ) : (
                <span className="text-slate-400">Belum berkode</span>
              )}
            </div>
            <button
              type="button"
              disabled={!selectedOverrideItem || isApplyingOverride}
              onClick={() => setConfirmOverrideOpen(true)}
              className={BTN_PRIMARY}
            >
              <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Terapkan Koreksi Kode</span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 4: Audit Log */}
      {activeTab === 'audit' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={auditQuery}
                onChange={(e) => setAuditQuery(e.target.value)}
                placeholder="Cari kode, entitas, atau pelaku..."
                className={`${INPUT_CLS} pl-8`}
              />
            </div>
            <button
              type="button"
              onClick={() => void handleRefreshReferenceCodeAudit()}
              className={BTN_SECONDARY}
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Segarkan Log</span>
            </button>
          </div>

          {filteredAuditLogs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">
              Belum ada catatan audit kode referensi yang sesuai filter.
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200/80 rounded-xl max-h-[340px]">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 border-b border-slate-200/80 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Waktu</th>
                    <th className="px-3 py-2 font-semibold">Aksi</th>
                    <th className="px-3 py-2 font-semibold">Kode</th>
                    <th className="px-3 py-2 font-semibold">Ringkasan</th>
                    <th className="px-3 py-2 font-semibold">Pelaku</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAuditLogs.slice(0, 80).map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2 font-mono text-[11px] text-slate-500 whitespace-nowrap tabular-nums">
                        {log.timestamp.slice(0, 19).replace('T', ' ')}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <StatusBadge
                          tone={
                            log.action === 'error'
                              ? 'rose'
                              : log.action === 'regenerate' || log.action === 'sequence_reset'
                                ? 'amber'
                                : log.action === 'migration'
                                  ? 'sky'
                                  : 'emerald'
                          }
                        >
                          {buildAuditActionLabel(log.action)}
                        </StatusBadge>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {log.code ? <ReferenceCodeBadge code={log.code} size="xs" /> : '—'}
                      </td>
                      <td className="px-3 py-2 text-slate-700">{log.summary}</td>
                      <td className="px-3 py-2 text-slate-600 whitespace-nowrap">{log.actorName}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <ConfirmModal
        isOpen={confirmResetOpen}
        title="Konfirmasi Penyetelan Counter"
        description={`Counter untuk ${referenceCodeConfig.rules[resetEntityType].label} akan disetel ke ${resetSequenceVal}. Seluruh kode lama yang sudah tersimpan tetap dipertahankan dan tidak akan terduplikasi.`}
        variant="primary"
        confirmLabel="Ya, Setel Counter"
        cancelLabel="Batal"
        onCancel={() => setConfirmResetOpen(false)}
        onConfirm={() => void handleConfirmResetSequence()}
      />

      <ConfirmModal
        isOpen={confirmOverrideOpen && Boolean(selectedOverrideItem)}
        title="Konfirmasi Koreksi Kode Referensi"
        description={
          selectedOverrideItem
            ? `Ubah kode referensi untuk ${selectedOverrideItem.name} (kode saat ini: ${selectedOverrideItem.code})? Kode lama akan diarsipkan sebagai alias dan perubahan dicatat permanen di Audit Log.`
            : ''
        }
        variant="danger"
        confirmLabel="Ya, Terapkan Koreksi"
        cancelLabel="Batal"
        onCancel={() => setConfirmOverrideOpen(false)}
        onConfirm={() => void handleConfirmOverride()}
      />
    </section>
  );
};
