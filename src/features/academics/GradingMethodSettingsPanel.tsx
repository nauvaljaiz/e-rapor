import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  Eye,
  FileText,
  History,
  Info,
  RotateCcw,
  Save,
  Scale,
  SlidersHorizontal,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type {
  AssessmentItemStatus,
  AssignmentLearningPlan,
  GradingCalculationMethod,
  GradingConfig,
  KktpMode,
  RemedialPolicy,
  ScoreConversionConfig,
  Student,
  StudentSubjectGrade,
  SubjectGradingMethodConfig,
  SubjectInfo,
  TeachingAssignment,
  TpAggregationMethod,
} from '../../types/rapor';
import {
  computeSubjectGradeWithMethod,
  createDefaultSchoolGradingMethodConfig,
  createDefaultSubjectGradingMethodConfig,
  DEFAULT_CONVERSION_PRESETS,
  DEFAULT_PREDICATE_BANDS,
  GRADING_METHOD_CATALOG,
  GRADING_METHOD_LABELS,
  REMEDIAL_POLICY_LABELS,
  validateGradingMethodConfig,
} from '../../utils/gradingMethods';
import {
  createEmptyGrade,
  getSlmKeys,
  getSubjectsForRombel,
  getTpKeys,
  resolveSubjectForRombel,
} from '../../utils/grading';
import {
  BTN_PRIMARY,
  BTN_SECONDARY,
  ConfirmModal,
  INPUT_CLS,
  SELECT_CLS,
  SlidingTabIndicator,
  StatusBadge,
} from '../../shared/components';

type SupportSubTab = 'kktp' | 'conversion' | 'predicates' | 'description' | 'progress';

interface GradingMethodSettingsPanelProps {
  assignment?: TeachingAssignment;
  masterSubject?: SubjectInfo;
  learningPlan?: AssignmentLearningPlan;
  schoolConfig: GradingConfig;
  students: Student[];
  grades: Record<string, StudentSubjectGrade>;
  actorUid: string;
  actorName: string;
  readOnly?: boolean;
  /** Mode kebijakan terpusat sekolah (Hanya Admin — berlaku untuk seluruh mapel & rombel). */
  isSchoolWide?: boolean;
  /** Override konfigurasi dasar yang ditampilkan (mis. kebijakan sekolah pada mode baca-saja guru). */
  overrideBaselineConfig?: SubjectGradingMethodConfig | null;
  allSubjects?: SubjectInfo[];
  schoolAcademicYear?: string;
  schoolSemester?: '1' | '2';
  onSaveConfig: (nextConfig: SubjectGradingMethodConfig) => Promise<void>;
}

const COMPONENT_LABELS: Array<{
  key: keyof SubjectGradingMethodConfig['includeComponents'];
  label: string;
}> = [
  { key: 'kehadiran', label: 'Kehadiran' },
  { key: 'keaktifan', label: 'Keaktifan' },
  { key: 'sikap', label: 'Sikap' },
  { key: 'formatif', label: 'Formatif (TP)' },
  { key: 'sumatif', label: 'Sumatif (SLM)' },
  { key: 'sas', label: 'SAS' },
];

export const GradingMethodSettingsPanel: React.FC<GradingMethodSettingsPanelProps> = ({
  assignment,
  masterSubject,
  learningPlan,
  schoolConfig,
  students,
  grades,
  actorUid,
  actorName,
  readOnly = false,
  isSchoolWide = false,
  overrideBaselineConfig,
  allSubjects = [],
  schoolAcademicYear = '2025/2026',
  schoolSemester = '1',
  onSaveConfig,
}) => {
  const effectiveAcademicYear = assignment?.academicYear || schoolAcademicYear;
  const effectiveSemester = assignment?.semester || schoolSemester;

  const hasSavedBaseline = Boolean(
    overrideBaselineConfig ||
      (isSchoolWide ? schoolConfig.gradingMethodConfig : learningPlan?.gradingMethodConfig),
  );

  const baselineConfig = useMemo<SubjectGradingMethodConfig>(() => {
    if (overrideBaselineConfig) {
      return overrideBaselineConfig;
    }
    if (isSchoolWide) {
      if (schoolConfig.gradingMethodConfig) {
        return schoolConfig.gradingMethodConfig;
      }
      return createDefaultSchoolGradingMethodConfig({
        academicYear: effectiveAcademicYear,
        semester: effectiveSemester,
        schoolConfig,
        actorUid,
        actorName,
      });
    }
    if (learningPlan?.gradingMethodConfig) {
      return learningPlan.gradingMethodConfig;
    }
    if (assignment && masterSubject) {
      return createDefaultSubjectGradingMethodConfig({
        academicYear: assignment.academicYear,
        semester: assignment.semester,
        rombel: assignment.rombel,
        subject: masterSubject,
        teacherUid: assignment.teacherUid,
        schoolConfig,
        learningPlan,
        actorUid,
        actorName,
      });
    }
    return createDefaultSchoolGradingMethodConfig({
      academicYear: effectiveAcademicYear,
      semester: effectiveSemester,
      schoolConfig,
      actorUid,
      actorName,
    });
  }, [
    overrideBaselineConfig,
    isSchoolWide,
    schoolConfig,
    learningPlan,
    assignment,
    masterSubject,
    effectiveAcademicYear,
    effectiveSemester,
    actorUid,
    actorName,
  ]);

  const [draft, setDraft] = useState<SubjectGradingMethodConfig>(() =>
    structuredClone(baselineConfig),
  );
  const [supportTab, setSupportTab] = useState<SupportSubTab>('kktp');

  // In school-wide mode, Admin can pick any (rombel, subject, student) for realistic live simulation
  const availableSimRombels = useMemo(() => {
    const set = new Set<string>();
    for (const s of students) {
      if (s.rombel) set.add(s.rombel);
    }
    return Array.from(set).sort();
  }, [students]);

  const [simRombel, setSimRombel] = useState<string>(
    () => assignment?.rombel || availableSimRombels[0] || '4A',
  );

  useEffect(() => {
    if (assignment?.rombel) {
      setSimRombel(assignment.rombel);
    } else if (availableSimRombels.length > 0 && !availableSimRombels.includes(simRombel)) {
      setSimRombel(availableSimRombels[0]);
    }
  }, [assignment?.rombel, availableSimRombels, simRombel]);

  const simSubjectsForRombel = useMemo(() => {
    if (!isSchoolWide) return masterSubject ? [masterSubject] : [];
    const pool = allSubjects.filter((s) => s.isActive !== false);
    const inRombel = getSubjectsForRombel(simRombel, pool);
    return inRombel.length > 0 ? inRombel : pool;
  }, [isSchoolWide, masterSubject, allSubjects, simRombel]);

  const [simSubjectId, setSimSubjectId] = useState<string>(
    () => masterSubject?.id || simSubjectsForRombel[0]?.id || '',
  );

  useEffect(() => {
    if (!isSchoolWide && masterSubject) {
      setSimSubjectId(masterSubject.id);
    } else if (
      simSubjectsForRombel.length > 0 &&
      !simSubjectsForRombel.some((s) => s.id === simSubjectId)
    ) {
      setSimSubjectId(simSubjectsForRombel[0].id);
    }
  }, [isSchoolWide, masterSubject, simSubjectsForRombel, simSubjectId]);

  const simStudents = useMemo(() => {
    if (!isSchoolWide) return students;
    return students.filter((s) => s.rombel === simRombel);
  }, [isSchoolWide, students, simRombel]);

  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    () => simStudents[0]?.id || '__sample__',
  );
  const [isSaving, setIsSaving] = useState(false);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const simulationRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setDraft(structuredClone(baselineConfig));
  }, [baselineConfig]);

  useEffect(() => {
    if (simStudents.length > 0 && !simStudents.some((s) => s.id === selectedStudentId)) {
      setSelectedStudentId(simStudents[0].id);
    } else if (simStudents.length === 0) {
      setSelectedStudentId('__sample__');
    }
  }, [simStudents, selectedStudentId]);

  const activeSimSubject = useMemo<SubjectInfo>(() => {
    const raw =
      (!isSchoolWide && masterSubject) ||
      simSubjectsForRombel.find((s) => s.id === simSubjectId) ||
      simSubjectsForRombel[0] || {
        id: 'sample_mapel',
        code: 'MP',
        name: 'Contoh Mata Pelajaran',
        shortName: 'Mapel',
        kkm: schoolConfig.kkm ?? 70,
        rombels: [simRombel],
        tpCount: 4,
        slmCount: 2,
        tpLabels: [
          'Tujuan Pembelajaran 1',
          'Tujuan Pembelajaran 2',
          'Tujuan Pembelajaran 3',
          'Tujuan Pembelajaran 4',
        ],
      };
    return resolveSubjectForRombel(raw, simRombel);
  }, [isSchoolWide, masterSubject, simSubjectsForRombel, simSubjectId, schoolConfig.kkm, simRombel]);

  const tpKeys = useMemo(
    () =>
      getTpKeys(
        Math.max(
          1,
          (!isSchoolWide && learningPlan?.learningTargets.length) || activeSimSubject.tpCount || 4,
        ),
      ),
    [isSchoolWide, learningPlan?.learningTargets.length, activeSimSubject.tpCount],
  );
  const slmKeys = useMemo(
    () => getSlmKeys((!isSchoolWide ? learningPlan?.slmCount : undefined) ?? activeSimSubject.slmCount ?? 2),
    [isSchoolWide, learningPlan?.slmCount, activeSimSubject.slmCount],
  );

  const isDirty = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(baselineConfig),
    [draft, baselineConfig],
  );

  const validation = useMemo(() => validateGradingMethodConfig(draft), [draft]);

  // Count how many graded student-subject entries will be recalculated by this change
  const affectedGradedStudentsCount = useMemo(() => {
    let count = 0;
    if (isSchoolWide) {
      for (const rec of Object.values(grades)) {
        if (rec.semester !== effectiveSemester) continue;
        const hasAny =
          rec.participation?.keaktifan !== null ||
          rec.participation?.sikap !== null ||
          Object.values(rec.formative || {}).some((v) => typeof v === 'number') ||
          Object.values(rec.summative || {}).some((v) => typeof v === 'number');
        if (hasAny) count++;
      }
      return count;
    }
    if (!assignment) return 0;
    for (const st of students) {
      const key = `${assignment.semester}_${assignment.rombel}_${assignment.subjectId}_${st.id}`;
      const rec = grades[key];
      if (!rec) continue;
      const hasAny =
        rec.participation?.keaktifan !== null ||
        rec.participation?.sikap !== null ||
        Object.values(rec.formative || {}).some((v) => typeof v === 'number') ||
        Object.values(rec.summative || {}).some((v) => typeof v === 'number');
      if (hasAny) count++;
    }
    return count;
  }, [isSchoolWide, students, grades, assignment, effectiveSemester]);

  // Build live simulation using ACTUAL student data and the EXACT same engine
  const simulationResult = useMemo(() => {
    const targetStudent = simStudents.find((s) => s.id === selectedStudentId) || null;
    const simSubject: SubjectInfo = {
      ...activeSimSubject,
      tpCount: tpKeys.length,
      slmCount: slmKeys.length,
      tpLabels: tpKeys.map(
        (k, idx) =>
          (isSchoolWide
            ? activeSimSubject.tpLabels[idx]
            : draft.kktp.perTp[k]?.tpLabel || learningPlan?.learningTargets[idx]?.title) ||
          activeSimSubject.tpLabels[idx] ||
          `TP ${idx + 1}`,
      ),
      gradingMethodConfig: draft,
    };

    if (targetStudent) {
      const gradeKey = `${effectiveSemester}_${simRombel}_${simSubject.id}_${targetStudent.id}`;
      const actualGrade =
        grades[gradeKey] ||
        createEmptyGrade(
          targetStudent.id,
          simRombel,
          simSubject.id,
          effectiveSemester,
        );
      // Optional previous semester comparison (Sem 1 when viewing Sem 2)
      let prevScore: number | null = null;
      if (effectiveSemester === '2') {
        const prevKey = `1_${simRombel}_${simSubject.id}_${targetStudent.id}`;
        const prevGrade = grades[prevKey];
        if (prevGrade) {
          prevScore = computeSubjectGradeWithMethod({
            studentName: targetStudent.name,
            subject: simSubject,
            grade: prevGrade,
            methodConfig: draft,
            schoolConfig,
          }).nilaiRapor;
        }
      }
      return {
        isSample: false,
        studentName: targetStudent.name,
        summary: computeSubjectGradeWithMethod({
          studentName: targetStudent.name,
          subject: simSubject,
          grade: actualGrade,
          methodConfig: draft,
          schoolConfig,
          previousPeriodScore: prevScore,
        }),
      };
    }

    // Fallback realistic sample only when class has 0 students yet
    const sampleGrade: StudentSubjectGrade = {
      ...createEmptyGrade('sample', simRombel, simSubject.id, effectiveSemester),
      attendance: { sakit: 1, ijin: 0, alfa: 0 },
      participation: { keaktifan: 86, sikap: 88 },
      formative: { tp1: 78, tp2: 86, tp3: 92, tp4: null },
      summative: { slm1: 84, slm2: 90, sas: 88 },
    };
    return {
      isSample: true,
      studentName: 'Contoh Siswa (Simulasi)',
      summary: computeSubjectGradeWithMethod({
        studentName: 'Contoh Siswa',
        subject: simSubject,
        grade: sampleGrade,
        methodConfig: draft,
        schoolConfig,
        previousPeriodScore: 81,
      }),
    };
  }, [
    simStudents,
    selectedStudentId,
    activeSimSubject,
    tpKeys,
    slmKeys,
    isSchoolWide,
    draft,
    learningPlan?.learningTargets,
    effectiveSemester,
    simRombel,
    grades,
    schoolConfig,
  ]);

  const handleSelectMethod = (method: GradingCalculationMethod) => {
    if (readOnly) return;
    setDraft((prev) => ({ ...prev, method }));
  };

  const handleConfirmSave = async () => {
    if (!validation.valid || readOnly) return;
    setIsSaving(true);
    try {
      const nextVersion = hasSavedBaseline ? baselineConfig.version + 1 : 1;
      const nowIso = new Date().toISOString();
      const methodChanged = baselineConfig.method !== draft.method;
      const summaryParts: string[] = [];
      if (methodChanged) {
        summaryParts.push(
          `Metode diubah dari ${GRADING_METHOD_LABELS[baselineConfig.method]} ke ${GRADING_METHOD_LABELS[draft.method]}`,
        );
      } else {
        summaryParts.push(
          `Memperbarui parameter metode ${GRADING_METHOD_LABELS[draft.method]}`,
        );
      }
      const nextConfig: SubjectGradingMethodConfig = {
        ...draft,
        ...(isSchoolWide
          ? {
              id: 'school_global_grading_method',
              rombel: 'ALL',
              subjectId: 'ALL',
              teacherUid: 'school_admin',
              academicYear: effectiveAcademicYear,
              semester: effectiveSemester,
            }
          : {}),
        version: nextVersion,
        updatedAt: nowIso,
        updatedBy: actorUid,
        updatedByName: actorName,
        changeHistory: [
          {
            version: nextVersion,
            timestamp: nowIso,
            actorUid,
            actorName,
            previousMethod: hasSavedBaseline ? baselineConfig.method : undefined,
            nextMethod: draft.method,
            summary: summaryParts.join('; '),
          },
          ...(draft.changeHistory || []),
        ].slice(0, 30),
      };
      await onSaveConfig(nextConfig);
      setConfirmSaveOpen(false);
    } finally {
      setIsSaving(false);
    }
  };

  const meta = simulationResult.summary.gradingMethodMeta;

  return (
    <div className="space-y-6" data-testid="grading-method-settings-panel">
      {/* Scope Context Header */}
      <div className="p-4 rounded-xl bg-slate-50/90 border border-slate-200/80 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-900">
              {isSchoolWide
                ? 'Kebijakan Metode Pengolahan Nilai Sekolah'
                : `${activeSimSubject.name} · Kelas ${simRombel}`}
            </span>
            <StatusBadge tone="sky">
              Metode Aktif: {GRADING_METHOD_LABELS[draft.method]}
            </StatusBadge>
            <StatusBadge tone="neutral">Versi v{baselineConfig.version}</StatusBadge>
            {isSchoolWide && <StatusBadge tone="emerald">Hanya Admin · Berlaku Semua Mapel</StatusBadge>}
            {readOnly && <StatusBadge tone="amber">Ditetapkan Admin (Baca Saja)</StatusBadge>}
          </div>
          <p className="text-slate-500">
            {readOnly ? (
              <>
                Metode pengolahan nilai hanya dapat diubah oleh <strong>Admin Sekolah</strong> dan berlaku seragam untuk seluruh mata pelajaran &amp; rombel (<strong>TA {effectiveAcademicYear} · Semester {effectiveSemester}</strong>). Anda tetap dapat melihat simulasi perhitungan pada kelas ini.
              </>
            ) : isSchoolWide ? (
              <>
                Pengaturan ini ditetapkan oleh <strong>Admin Sekolah</strong> untuk <strong>TA {effectiveAcademicYear} · Semester {effectiveSemester}</strong> dan otomatis diterapkan ke seluruh mata pelajaran, rombel, Input Nilai, Leger, Rapor, PDF, Excel, dan Analitik.
              </>
            ) : (
              <>
                Konfigurasi ini berlaku untuk <strong>TA {effectiveAcademicYear} · Semester {effectiveSemester}</strong> · Guru: <strong>{assignment?.teacherName || actorName}</strong>.
              </>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => simulationRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
          className={BTN_SECONDARY}
        >
          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Preview Hasil</span>
        </button>
      </div>

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* BAGIAN 1 — METODE PERHITUNGAN UTAMA                             */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      <section className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-semibold text-slate-900">
              1. Metode Perhitungan Utama
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Pilih satu metode pengolahan nilai asesmen menjadi nilai akhir rapor untuk mata pelajaran ini.
            </p>
          </div>
          <StatusBadge tone="sky">Hanya 1 metode aktif</StatusBadge>
        </div>

        {/* 5 Symmetric Method Radio Cards */}
        <div
          role="radiogroup"
          aria-label="Pilihan metode pengolahan nilai"
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3"
        >
          {GRADING_METHOD_CATALOG.map((item) => {
            const active = draft.method === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={readOnly}
                data-testid={`method-card-${item.id}`}
                onClick={() => handleSelectMethod(item.id)}
                className={`text-left p-4 rounded-xl border transition-all flex flex-col justify-between gap-3 ${
                  active
                    ? 'bg-sky-50/80 border-sky-700 ring-1 ring-sky-700/20'
                    : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/50'
                } ${readOnly ? 'opacity-80 cursor-default' : 'cursor-pointer'}`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs sm:text-[13px] font-bold text-slate-900 leading-snug">
                      {item.name}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 inline-flex items-center gap-1 ${
                        active
                          ? 'bg-sky-800 text-white'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {active && <Check className="w-2.5 h-2.5" aria-hidden="true" />}
                      {active ? 'Aktif' : 'Pilih'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">{item.description}</p>
                  <p className="text-[11px] text-slate-500 leading-relaxed">{item.howItWorks}</p>
                </div>

                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/80 space-y-1 text-[11px]">
                  <div className="font-mono text-[10px] font-semibold text-sky-900">
                    {item.formulaLabel}
                  </div>
                  <div className="text-slate-600">
                    {item.exampleLines.join(' · ')} →{' '}
                    <strong className="text-slate-900">{item.exampleResult}</strong>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Contextual Parameters for Selected Method */}
        <div className="pt-3 border-t border-slate-200 space-y-4">
          {draft.method !== 'tp_mastery' && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-800">
                Komponen Asesmen yang Diikutsertakan
              </div>
              <div className="flex flex-wrap gap-2">
                {COMPONENT_LABELS.map((comp) => {
                  const enabled = draft.includeComponents[comp.key];
                  return (
                    <label
                      key={comp.key}
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                        enabled
                          ? 'bg-sky-50 border-sky-200 text-sky-900 font-medium'
                          : 'bg-white border-slate-200 text-slate-500'
                      }`}
                    >
                      <input
                        type="checkbox"
                        disabled={readOnly}
                        checked={enabled}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            includeComponents: {
                              ...prev.includeComponents,
                              [comp.key]: e.target.checked,
                            },
                          }))
                        }
                        className="accent-sky-800"
                      />
                      <span>{comp.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Weighted Average Controls */}
          {draft.method === 'weighted_average' && (
            <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-slate-900">
                    Pengaturan Bobot per Komponen (%)
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Komponen dengan bobot 0% tidak ikut masuk ke penyebut perhitungan.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <span
                    className={`text-xs font-mono font-bold tabular-nums px-2.5 py-1 rounded-md border ${
                      validation.activeWeightTotal === 100
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}
                  >
                    Total Bobot Aktif: {validation.activeWeightTotal}%
                  </span>
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={readOnly}
                      checked={draft.normalizeWeights}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, normalizeWeights: e.target.checked }))
                      }
                      className="accent-sky-800"
                    />
                    <span>Normalisasi Bobot Otomatis</span>
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                {COMPONENT_LABELS.map((comp) => {
                  const enabled = draft.includeComponents[comp.key];
                  return (
                    <label
                      key={comp.key}
                      className={`p-2.5 rounded-lg border bg-white space-y-1 text-xs ${
                        enabled ? 'border-slate-200' : 'border-slate-200/60 opacity-50'
                      }`}
                    >
                      <span className="block text-[11px] font-medium text-slate-600">
                        {comp.label}
                      </span>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          disabled={readOnly || !enabled}
                          value={draft.weights[comp.key]}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              weights: {
                                ...prev.weights,
                                [comp.key]: Math.max(0, Number(e.target.value) || 0),
                              },
                            }))
                          }
                          className="w-full h-8 px-2 text-center font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-700"
                        />
                        <span className="text-[11px] text-slate-400">%</span>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Latest Score: Execution Dates & Status per Assessment */}
          {draft.method === 'latest_score' && (
            <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200 space-y-3">
              <div>
                <div className="text-xs font-semibold text-slate-900">
                  Tanggal Pelaksanaan &amp; Status Asesmen
                </div>
                <p className="text-[11px] text-slate-500">
                  Nilai terakhir dipilih berdasarkan <strong>tanggal pelaksanaan asesmen</strong> (bukan waktu edit). Asesmen berstatus <strong>Draft</strong> atau <strong>Dibatalkan</strong> otomatis dikecualikan.
                </p>
              </div>
              <div className="border border-slate-200 rounded-lg bg-white overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3">Asesmen</th>
                      <th className="py-2 px-3">Tanggal Pelaksanaan</th>
                      <th className="py-2 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {[...tpKeys, ...slmKeys, 'sas'].map((key) => {
                      const currentMeta = draft.assessmentMeta[key] || {
                        sourceKey: key,
                        label: key.toUpperCase(),
                        category: key.startsWith('tp')
                          ? 'formatif'
                          : key.startsWith('slm')
                            ? 'sumatif'
                            : 'sas',
                        status: 'final' as AssessmentItemStatus,
                      };
                      return (
                        <tr key={key}>
                          <td className="py-1.5 px-3 font-medium text-slate-800">
                            {currentMeta.label || key.toUpperCase()}
                          </td>
                          <td className="py-1.5 px-3">
                            <input
                              type="date"
                              disabled={readOnly}
                              value={currentMeta.assessmentDate || ''}
                              onChange={(e) =>
                                setDraft((prev) => ({
                                  ...prev,
                                  assessmentMeta: {
                                    ...prev.assessmentMeta,
                                    [key]: { ...currentMeta, assessmentDate: e.target.value },
                                  },
                                }))
                              }
                              className="h-8 px-2 text-xs border border-slate-300 rounded-md bg-white"
                            />
                          </td>
                          <td className="py-1.5 px-3">
                            <select
                              disabled={readOnly}
                              value={currentMeta.status}
                              onChange={(e) =>
                                setDraft((prev) => ({
                                  ...prev,
                                  assessmentMeta: {
                                    ...prev.assessmentMeta,
                                    [key]: {
                                      ...currentMeta,
                                      status: e.target.value as AssessmentItemStatus,
                                    },
                                  },
                                }))
                              }
                              className="h-8 px-2 text-xs border border-slate-300 rounded-md bg-white"
                            >
                              <option value="final">Final (Dihitung)</option>
                              <option value="draft">Draft (Dikecualikan)</option>
                              <option value="cancelled">Dibatalkan (Dikecualikan)</option>
                            </select>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TP Mastery Controls */}
          {draft.method === 'tp_mastery' && (
            <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="font-semibold text-slate-800">
                    Cara Menggabungkan Hasil Antar-TP
                  </span>
                  <select
                    disabled={readOnly}
                    value={draft.tpAggregationMethod}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        tpAggregationMethod: e.target.value as TpAggregationMethod,
                      }))
                    }
                    className={SELECT_CLS}
                  >
                    <option value="average">Rata-rata antar-TP</option>
                    <option value="weighted_average">Rata-rata Berbobot antar-TP</option>
                    <option value="highest_score">Nilai Tertinggi antar-TP</option>
                    <option value="latest_score">Nilai TP Terakhir</option>
                  </select>
                </label>
                <div className="p-2.5 rounded-lg bg-sky-50 border border-sky-200 text-[11px] text-sky-900 flex items-start gap-2">
                  <Info className="w-3.5 h-3.5 text-sky-700 shrink-0 mt-0.5" />
                  <span>
                    TP yang belum memiliki nilai asesmen ditandai <strong>Belum Dinilai</strong> dan <strong>tidak otomatis diberi nilai 0</strong>.
                  </span>
                </div>
              </div>

              {draft.tpAggregationMethod === 'weighted_average' && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {tpKeys.map((tpKey, idx) => (
                    <label
                      key={tpKey}
                      className="p-2.5 rounded-lg border border-slate-200 bg-white space-y-1 text-xs"
                    >
                      <span className="block text-[11px] font-medium text-slate-700 truncate">
                        {tpKey.toUpperCase()} — {draft.kktp.perTp[tpKey]?.tpLabel || `TP ${idx + 1}`}
                      </span>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          disabled={readOnly}
                          value={draft.tpWeights[tpKey] ?? 0}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              tpWeights: {
                                ...prev.tpWeights,
                                [tpKey]: Math.max(0, Number(e.target.value) || 0),
                              },
                            }))
                          }
                          className="w-full h-8 px-2 text-center font-mono tabular-nums border border-slate-300 rounded-md"
                        />
                        <span className="text-[11px] text-slate-400">%</span>
                      </div>
                    </label>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Remedial Policy */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
            <label className="space-y-1">
              <span className="font-semibold text-slate-800">
                Aturan Pengolahan Nilai Remedial
              </span>
              <select
                disabled={readOnly}
                value={draft.remedialPolicy}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    remedialPolicy: e.target.value as RemedialPolicy,
                  }))
                }
                className={SELECT_CLS}
              >
                {(Object.keys(REMEDIAL_POLICY_LABELS) as RemedialPolicy[]).map((pol) => (
                  <option key={pol} value={pol}>
                    {REMEDIAL_POLICY_LABELS[pol].label}
                  </option>
                ))}
              </select>
            </label>
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex items-center">
              {REMEDIAL_POLICY_LABELS[draft.remedialPolicy].desc}
            </div>
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* BAGIAN 2 — PENGATURAN PENDUKUNG                                 */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      <section className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-4">
        <div>
          <h3 className="text-sm sm:text-base font-semibold text-slate-900">
            2. Pengaturan Pendukung Pengolahan Nilai
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Konfigurasi KKTP, konversi skala nilai, rentang predikat, deskripsi capaian berbasis bukti, dan analisis perkembangan.
          </p>
        </div>

        <div className="inline-flex max-w-full overflow-x-auto items-center gap-1 p-1 bg-slate-100/90 border border-slate-200/80 rounded-xl">
          {(
            [
              { id: 'kktp', label: 'KKTP per TP', icon: Target },
              { id: 'conversion', label: 'Konversi Nilai', icon: Scale },
              { id: 'predicates', label: 'Predikat', icon: Award },
              { id: 'description', label: 'Deskripsi Capaian', icon: FileText },
              { id: 'progress', label: 'Analisis Perkembangan', icon: BarChart3 },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = supportTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSupportTab(tab.id)}
                className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                  active ? 'text-sky-900 font-semibold' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {active && (
                  <SlidingTabIndicator
                    layoutId="grading-method-support-tab"
                    className="bg-white border border-slate-200/90 rounded-lg shadow-xs"
                  />
                )}
                <Icon className="w-3.5 h-3.5 relative z-10" aria-hidden="true" />
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Sub-tab A: KKTP */}
        {supportTab === 'kktp' && (
          <div className="space-y-3 text-xs">
            <div className="p-3 rounded-lg bg-sky-50/70 border border-sky-200 text-[11px] text-sky-900">
              KKTP digunakan untuk menentukan <strong>status ketercapaian tiap TP</strong> (Tercapai / Perlu Bimbingan), bukan sebagai rumus rata-rata nilai akhir.
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-medium text-slate-700">Pendekatan KKTP</span>
                <select
                  disabled={readOnly}
                  value={draft.kktp.mode}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      kktp: { ...prev.kktp, mode: e.target.value as KktpMode },
                    }))
                  }
                  className={SELECT_CLS}
                >
                  <option value="hybrid">Gabungan (Angka + Kriteria Deskriptif)</option>
                  <option value="numeric">Interval Nilai / Angka</option>
                  <option value="descriptive">Kriteria Deskriptif</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-700">Ambang KKTP Default (0–100)</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  disabled={readOnly}
                  value={draft.kktp.defaultThreshold}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      kktp: {
                        ...prev.kktp,
                        defaultThreshold: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                      },
                    }))
                  }
                  className={`${INPUT_CLS} font-mono`}
                />
              </label>
            </div>
            <div className="border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-3 w-20">TP</th>
                    <th className="py-2 px-3">Judul Tujuan Pembelajaran</th>
                    <th className="py-2 px-3 w-28 text-center">Batas KKTP</th>
                    <th className="py-2 px-3">Kriteria Deskriptif</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {tpKeys.map((tpKey, idx) => {
                    const entry = draft.kktp.perTp[tpKey] || {
                      tpKey,
                      tpLabel:
                        (!isSchoolWide && learningPlan?.learningTargets[idx]?.title) ||
                        activeSimSubject.tpLabels[idx] ||
                        `TP ${idx + 1}`,
                      threshold: draft.kktp.defaultThreshold,
                      descriptiveCriteria: '',
                    };
                    return (
                      <tr key={tpKey}>
                        <td className="py-2 px-3 font-mono font-bold text-sky-900">
                          {tpKey.toUpperCase()}
                        </td>
                        <td className="py-2 px-3 text-slate-800">{entry.tpLabel}</td>
                        <td className="py-1.5 px-3 text-center">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            disabled={readOnly}
                            value={entry.threshold}
                            onChange={(e) =>
                              setDraft((prev) => ({
                                ...prev,
                                kktp: {
                                  ...prev.kktp,
                                  perTp: {
                                    ...prev.kktp.perTp,
                                    [tpKey]: {
                                      ...entry,
                                      threshold: Math.max(
                                        0,
                                        Math.min(100, Number(e.target.value) || 0),
                                      ),
                                    },
                                  },
                                },
                              }))
                            }
                            className="w-20 h-8 px-2 text-center font-mono border border-slate-300 rounded-md bg-white"
                          />
                        </td>
                        <td className="py-1.5 px-3">
                          <input
                            type="text"
                            disabled={readOnly}
                            value={entry.descriptiveCriteria || ''}
                            placeholder="Deskripsi kriteria ketercapaian TP..."
                            onChange={(e) =>
                              setDraft((prev) => ({
                                ...prev,
                                kktp: {
                                  ...prev.kktp,
                                  perTp: {
                                    ...prev.kktp.perTp,
                                    [tpKey]: { ...entry, descriptiveCriteria: e.target.value },
                                  },
                                },
                              }))
                            }
                            className="w-full h-8 px-2.5 border border-slate-300 rounded-md bg-white text-xs"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Sub-tab B: Konversi Nilai */}
        {supportTab === 'conversion' && (
          <div className="space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={readOnly}
                  checked={draft.conversion.enabled}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      conversion: { ...prev.conversion, enabled: e.target.checked },
                    }))
                  }
                  className="accent-sky-800"
                />
                <span>Aktifkan Konversi Skala Nilai</span>
              </label>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  disabled={readOnly || !draft.conversion.enabled}
                  value={draft.conversion.scaleType}
                  onChange={(e) => {
                    const nextScale = e.target.value as ScoreConversionConfig['scaleType'];
                    setDraft((prev) => ({
                      ...prev,
                      conversion: {
                        ...prev.conversion,
                        scaleType: nextScale,
                        ranges:
                          nextScale !== 'custom'
                            ? DEFAULT_CONVERSION_PRESETS[nextScale].map((r) => ({ ...r }))
                            : prev.conversion.ranges,
                      },
                    }));
                  }}
                  className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
                >
                  <option value="scale_100">Skala 0–100</option>
                  <option value="scale_4">Skala 0–4 (IPK)</option>
                  <option value="category">Skala Kategori (Mahir/Cakap/Layak)</option>
                  <option value="custom">Skala Kustom Sekolah</option>
                </select>

                <select
                  disabled={readOnly}
                  aria-label="Presisi desimal nilai"
                  value={draft.conversion.decimalPrecision}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      conversion: {
                        ...prev.conversion,
                        decimalPrecision: Number(e.target.value) as 0 | 1 | 2,
                      },
                    }))
                  }
                  className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
                >
                  <option value={0}>Bulat (0 desimal)</option>
                  <option value={1}>1 angka desimal (0.0)</option>
                  <option value={2}>2 angka desimal (0.00)</option>
                </select>
              </div>
            </div>

            {draft.conversion.enabled && (
              <div className="border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3 w-24">Min</th>
                      <th className="py-2 px-3 w-24">Maks</th>
                      <th className="py-2 px-3 w-36">Nilai Konversi</th>
                      <th className="py-2 px-3">Label Kategori</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {draft.conversion.ranges.map((range, idx) => (
                      <tr key={idx}>
                        <td className="py-1.5 px-3">
                          <input
                            type="number"
                            disabled={readOnly}
                            value={range.min}
                            onChange={(e) =>
                              setDraft((prev) => ({
                                ...prev,
                                conversion: {
                                  ...prev.conversion,
                                  ranges: prev.conversion.ranges.map((r, i) =>
                                    i === idx ? { ...r, min: Number(e.target.value) } : r,
                                  ),
                                },
                              }))
                            }
                            className="w-20 h-8 px-2 text-center font-mono border border-slate-300 rounded-md"
                          />
                        </td>
                        <td className="py-1.5 px-3">
                          <input
                            type="number"
                            disabled={readOnly}
                            value={range.max}
                            onChange={(e) =>
                              setDraft((prev) => ({
                                ...prev,
                                conversion: {
                                  ...prev.conversion,
                                  ranges: prev.conversion.ranges.map((r, i) =>
                                    i === idx ? { ...r, max: Number(e.target.value) } : r,
                                  ),
                                },
                              }))
                            }
                            className="w-20 h-8 px-2 text-center font-mono border border-slate-300 rounded-md"
                          />
                        </td>
                        <td className="py-1.5 px-3">
                          <input
                            type="text"
                            disabled={readOnly}
                            value={range.outputValue}
                            onChange={(e) =>
                              setDraft((prev) => ({
                                ...prev,
                                conversion: {
                                  ...prev.conversion,
                                  ranges: prev.conversion.ranges.map((r, i) =>
                                    i === idx ? { ...r, outputValue: e.target.value } : r,
                                  ),
                                },
                              }))
                            }
                            className="w-full h-8 px-2 border border-slate-300 rounded-md"
                          />
                        </td>
                        <td className="py-1.5 px-3">
                          <input
                            type="text"
                            disabled={readOnly}
                            value={range.label}
                            onChange={(e) =>
                              setDraft((prev) => ({
                                ...prev,
                                conversion: {
                                  ...prev.conversion,
                                  ranges: prev.conversion.ranges.map((r, i) =>
                                    i === idx ? { ...r, label: e.target.value } : r,
                                  ),
                                },
                              }))
                            }
                            className="w-full h-8 px-2 border border-slate-300 rounded-md"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Sub-tab C: Predikat */}
        {supportTab === 'predicates' && (
          <div className="space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-slate-600">
                Sesuaikan rentang predikat (0–100) tanpa celah dan tanpa tumpang tindih.
              </p>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      predicates: {
                        enabled: true,
                        bands: DEFAULT_PREDICATE_BANDS.map((b) => ({ ...b })),
                      },
                    }))
                  }
                  className="text-[11px] font-medium text-sky-800 hover:underline cursor-pointer"
                >
                  Reset ke Rentang Standar (90/80/70/0)
                </button>
              )}
            </div>
            <div className="border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-3 w-20 text-center">Kode</th>
                    <th className="py-2 px-3">Label Predikat</th>
                    <th className="py-2 px-3 w-24 text-center">Min</th>
                    <th className="py-2 px-3 w-24 text-center">Maks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {draft.predicates.bands.map((band, idx) => (
                    <tr key={band.code}>
                      <td className="py-1.5 px-3 text-center font-mono font-bold text-sky-900">
                        {band.code}
                      </td>
                      <td className="py-1.5 px-3">
                        <input
                          type="text"
                          disabled={readOnly}
                          value={band.label}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              predicates: {
                                ...prev.predicates,
                                bands: prev.predicates.bands.map((b, i) =>
                                  i === idx ? { ...b, label: e.target.value } : b,
                                ),
                              },
                            }))
                          }
                          className="w-full h-8 px-2 border border-slate-300 rounded-md"
                        />
                      </td>
                      <td className="py-1.5 px-3 text-center">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          disabled={readOnly}
                          value={band.min}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              predicates: {
                                ...prev.predicates,
                                bands: prev.predicates.bands.map((b, i) =>
                                  i === idx ? { ...b, min: Number(e.target.value) } : b,
                                ),
                              },
                            }))
                          }
                          className="w-20 h-8 px-2 text-center font-mono border border-slate-300 rounded-md"
                        />
                      </td>
                      <td className="py-1.5 px-3 text-center">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          disabled={readOnly}
                          value={band.max}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              predicates: {
                                ...prev.predicates,
                                bands: prev.predicates.bands.map((b, i) =>
                                  i === idx ? { ...b, max: Number(e.target.value) } : b,
                                ),
                              },
                            }))
                          }
                          className="w-20 h-8 px-2 text-center font-mono border border-slate-300 rounded-md"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Sub-tab D: Deskripsi Capaian */}
        {supportTab === 'description' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            {(
              [
                {
                  key: 'includeAchievedTps',
                  title: 'Sertakan TP yang Sudah Tercapai',
                  desc: 'Menampilkan kompetensi yang telah memenuhi batas KKTP.',
                },
                {
                  key: 'includeImprovementTps',
                  title: 'Sertakan TP yang Perlu Ditingkatkan',
                  desc: 'Menampilkan saran penguatan untuk TP di bawah KKTP.',
                },
                {
                  key: 'highlightTopCompetency',
                  title: 'Sorot Kompetensi Paling Menonjol',
                  desc: 'Mengutamakan TP dengan capaian tertinggi pada kalimat pembuka.',
                },
                {
                  key: 'requireAssessmentEvidence',
                  title: 'Wajib Berbasis Bukti Asesmen',
                  desc: 'Mencegah klaim kompetensi apabila belum ada bukti nilai asesmen.',
                },
                {
                  key: 'allowManualEdit',
                  title: 'Izinkan Edit Manual Sebelum Terbit',
                  desc: 'Guru tetap dapat menyunting deskripsi otomatis di Input Nilai / Rapor.',
                },
              ] as const
            ).map((opt) => (
              <label
                key={opt.key}
                className="flex items-start justify-between gap-3 p-3 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer"
              >
                <div>
                  <div className="font-semibold text-slate-900">{opt.title}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{opt.desc}</div>
                </div>
                <input
                  type="checkbox"
                  disabled={readOnly}
                  checked={draft.description[opt.key]}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      description: { ...prev.description, [opt.key]: e.target.checked },
                    }))
                  }
                  className="mt-0.5 accent-sky-800"
                />
              </label>
            ))}
          </div>
        )}

        {/* Sub-tab E: Analisis Perkembangan */}
        {supportTab === 'progress' && (
          <div className="space-y-3 text-xs">
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
              <strong>Informasi Tambahan:</strong> Analisis perkembangan membantu memantau tren belajar siswa, tetapi <strong>tidak pernah mengubah rumus nilai akhir rapor</strong>.
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(
                [
                  { key: 'enabled', label: 'Aktifkan Panel Analisis Perkembangan' },
                  { key: 'trackByPeriod', label: 'Lacak Perkembangan Antarpengukuran' },
                  { key: 'trackByTp', label: 'Lacak Capaian per Tujuan Pembelajaran (TP)' },
                  { key: 'trackByCompetency', label: 'Ringkasan Kekuatan & Area Penguatan' },
                  { key: 'comparePreviousPeriod', label: 'Bandingkan dengan Semester Sebelumnya' },
                ] as const
              ).map((opt) => (
                <label
                  key={opt.key}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer"
                >
                  <span className="font-medium text-slate-800">{opt.label}</span>
                  <input
                    type="checkbox"
                    disabled={readOnly}
                    checked={draft.progressAnalysis[opt.key]}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        progressAnalysis: {
                          ...prev.progressAnalysis,
                          [opt.key]: e.target.checked,
                        },
                      }))
                    }
                    className="accent-sky-800"
                  />
                </label>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* BAGIAN 3 — SIMULASI PERHITUNGAN (DATA AKTUAL)                   */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      <section
        ref={simulationRef}
        data-testid="grading-method-simulation"
        className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-semibold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-sky-700" aria-hidden="true" />
              <span>3. Simulasi Perhitungan (Live Preview)</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Menggunakan data asesmen aktual siswa dan rumus pengolahan nilai yang persis sama dengan rapor.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isSchoolWide && availableSimRombels.length > 0 && (
              <select
                aria-label="Pilih rombel untuk simulasi"
                value={simRombel}
                onChange={(e) => setSimRombel(e.target.value)}
                className="h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700"
              >
                {availableSimRombels.map((r) => (
                  <option key={r} value={r}>
                    Kelas {r}
                  </option>
                ))}
              </select>
            )}
            {isSchoolWide && simSubjectsForRombel.length > 0 && (
              <select
                aria-label="Pilih mata pelajaran untuk simulasi"
                value={simSubjectId}
                onChange={(e) => setSimSubjectId(e.target.value)}
                className="h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 max-w-[200px]"
              >
                {simSubjectsForRombel.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}
            <div className="min-w-[210px]">
              <select
                aria-label="Pilih siswa untuk simulasi"
                value={selectedStudentId}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className={SELECT_CLS}
              >
                {simStudents.length === 0 ? (
                  <option value="__sample__">Contoh Siswa (Simulasi)</option>
                ) : (
                  simStudents.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name} (NIS {st.nis})
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>
        </div>

        {/* Result KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200/80 border border-slate-200/80 rounded-xl overflow-hidden text-xs">
          <div className="bg-white p-3.5">
            <div className="text-[11px] text-slate-500">Hasil Nilai Akhir</div>
            <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
              {simulationResult.summary.nilaiRapor !== null
                ? simulationResult.summary.nilaiRapor
                : '—'}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Metode: {GRADING_METHOD_LABELS[draft.method]}
            </div>
          </div>
          <div className="bg-white p-3.5">
            <div className="text-[11px] text-slate-500">Hasil Konversi</div>
            <div className="text-xl font-bold text-sky-800 tabular-nums mt-1">
              {meta?.convertedValue ?? '—'}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {meta?.convertedLabel || (draft.conversion.enabled ? 'Terkonversi' : 'Skala 0–100')}
            </div>
          </div>
          <div className="bg-white p-3.5">
            <div className="text-[11px] text-slate-500">Predikat</div>
            <div className="text-xl font-bold text-emerald-700 mt-1">
              {simulationResult.summary.predikat.kode}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {simulationResult.summary.predikat.label}
            </div>
          </div>
          <div className="bg-white p-3.5">
            <div className="text-[11px] text-slate-500">Asesmen Dihitung</div>
            <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">
              {meta?.includedItems.length || 0}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {meta?.excludedItems.length || 0} dikecualikan
            </div>
          </div>
        </div>

        {/* Uncomputable Reason */}
        {meta?.uncomputableReason && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <strong>Nilai akhir belum dapat dihitung:</strong> {meta.uncomputableReason}
            </div>
          </div>
        )}

        {/* Included & Excluded Assessments + TP Breakdown */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          {/* Asesmen Digunakan */}
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-3.5 py-2 bg-emerald-50/70 border-b border-slate-200 font-semibold text-emerald-900 flex items-center justify-between">
              <span>Asesmen yang Digunakan ({meta?.includedItems.length || 0})</span>
              {draft.method === 'weighted_average' && (
                <span className="text-[10px] font-mono">Dengan Bobot</span>
              )}
            </div>
            <div className="divide-y divide-slate-100 max-h-52 overflow-y-auto">
              {(meta?.includedItems || []).length === 0 ? (
                <div className="p-4 text-center text-slate-400">
                  Belum ada nilai asesmen final yang memenuhi kriteria.
                </div>
              ) : (
                (meta?.includedItems || []).map((it) => (
                  <div key={it.id} className="px-3.5 py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 truncate">{it.label}</div>
                      <div className="text-[11px] text-slate-500 flex flex-wrap gap-1.5">
                        <span className="capitalize">{it.category}</span>
                        {it.assessmentDate && <span>· {it.assessmentDate}</span>}
                        {it.remedialApplied && (
                          <span className="text-sky-700 font-medium">
                            · Remedial ({it.remedialApplied.originalScore}→{it.remedialApplied.resolvedScore})
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0 font-mono">
                      <div className="font-bold text-slate-900">{it.effectiveScore}</div>
                      {draft.method === 'weighted_average' && (
                        <div className="text-[10px] text-slate-500">bobot {it.weight}%</div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Asesmen Dikecualikan */}
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 font-semibold text-slate-700">
              Nilai Dikecualikan &amp; Alasannya ({meta?.excludedItems.length || 0})
            </div>
            <div className="divide-y divide-slate-100 max-h-52 overflow-y-auto">
              {(meta?.excludedItems || []).length === 0 ? (
                <div className="p-4 text-center text-slate-400">
                  Tidak ada asesmen yang dikecualikan.
                </div>
              ) : (
                (meta?.excludedItems || []).map((it) => (
                  <div key={it.id} className="px-3.5 py-2 flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-700 truncate">{it.label}</span>
                    <span className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200/80 px-2 py-0.5 rounded shrink-0">
                      {it.excludedReason}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* TP Achievement Breakdown */}
        {meta && meta.tpBreakdowns.length > 0 && (
          <div className="border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="py-2 px-3">Tujuan Pembelajaran (TP)</th>
                  <th className="py-2 px-3 text-center">Nilai TP</th>
                  <th className="py-2 px-3 text-center">KKTP</th>
                  <th className="py-2 px-3 text-center">Status Ketercapaian</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {meta.tpBreakdowns.map((tp) => (
                  <tr key={tp.tpKey}>
                    <td className="py-2 px-3 font-medium text-slate-800">
                      <span className="font-mono text-sky-900 mr-1.5">{tp.tpKey.toUpperCase()}</span>
                      {tp.tpLabel}
                    </td>
                    <td className="py-2 px-3 text-center font-mono font-bold tabular-nums">
                      {tp.score !== null ? tp.score : '—'}
                    </td>
                    <td className="py-2 px-3 text-center font-mono text-slate-500 tabular-nums">
                      {tp.kktpThreshold}
                    </td>
                    <td className="py-2 px-3 text-center">
                      {tp.status === 'achieved' ? (
                        <StatusBadge tone="emerald">Tercapai</StatusBadge>
                      ) : tp.status === 'needs_improvement' ? (
                        <StatusBadge tone="rose">Perlu Penguatan</StatusBadge>
                      ) : (
                        <StatusBadge tone="neutral">Belum Dinilai</StatusBadge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Description Preview */}
        <div className="p-3.5 rounded-xl bg-sky-50/70 border border-sky-200 space-y-1 text-xs">
          <div className="font-semibold text-sky-900 flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5" />
            <span>Pratinjau Deskripsi Capaian Kompetensi ({simulationResult.studentName})</span>
          </div>
          <p className="text-slate-800 leading-relaxed">{simulationResult.summary.deskripsi}</p>
        </div>

        {/* Progress Analysis (Informational Only) */}
        {meta?.progressAnalysis && (
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-slate-900 inline-flex items-center gap-1.5">
                {meta.progressAnalysis.trendDirection === 'improving' ? (
                  <TrendingUp className="w-4 h-4 text-emerald-600" />
                ) : meta.progressAnalysis.trendDirection === 'declining' ? (
                  <TrendingDown className="w-4 h-4 text-rose-600" />
                ) : (
                  <BarChart3 className="w-4 h-4 text-sky-700" />
                )}
                <span>Analisis Perkembangan (Informasi Tambahan)</span>
              </span>
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                <StatusBadge tone="emerald">{meta.progressAnalysis.achievedTpCount} TP Tercapai</StatusBadge>
                <StatusBadge tone="amber">{meta.progressAnalysis.needsImprovementTpCount} Perlu Penguatan</StatusBadge>
                <StatusBadge tone="neutral">{meta.progressAnalysis.unassessedTpCount} Belum Dinilai</StatusBadge>
              </div>
            </div>
            <p className="text-slate-600">{meta.progressAnalysis.summaryText}</p>
            {meta.progressAnalysis.previousPeriodDelta !== null &&
              meta.progressAnalysis.previousPeriodDelta !== undefined && (
                <p className="text-[11px] text-slate-600">
                  Perbandingan dengan semester sebelumnya ({meta.progressAnalysis.previousPeriodScore}):{' '}
                  <strong
                    className={
                      meta.progressAnalysis.previousPeriodDelta >= 0
                        ? 'text-emerald-700'
                        : 'text-rose-700'
                    }
                  >
                    {meta.progressAnalysis.previousPeriodDelta >= 0 ? '+' : ''}
                    {meta.progressAnalysis.previousPeriodDelta} poin
                  </strong>
                </p>
              )}
          </div>
        )}
      </section>

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* BAGIAN 4 — VALIDASI, SIMPAN & RIWAYAT KONFIGURASI               */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      <section className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-4">
        {validation.errors.length > 0 && (
          <div role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-900 space-y-1">
            <div className="font-semibold flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-rose-600" />
              <span>Konfigurasi belum valid:</span>
            </div>
            <ul className="list-disc pl-5 space-y-0.5">
              {validation.errors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        {validation.warnings.length > 0 && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-0.5">
            {validation.warnings.map((w, i) => (
              <div key={i}>• {w}</div>
            ))}
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs">
            {isDirty ? (
              <span className="font-semibold text-amber-800">
                Ada perubahan konfigurasi pengolahan nilai yang belum disimpan.
              </span>
            ) : (
              <span className="text-slate-500 inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                {isSchoolWide || readOnly
                  ? `Kebijakan sekolah versi v${baselineConfig.version} sedang aktif untuk seluruh mata pelajaran & kelas.`
                  : `Konfigurasi versi v${baselineConfig.version} sedang aktif untuk rapor kelas ${simRombel}.`}
              </span>
            )}
          </div>

          {!readOnly && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  simulationRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }
                className={BTN_SECONDARY}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Preview Hasil</span>
              </button>
              <button
                type="button"
                disabled={!isDirty || isSaving}
                onClick={() => setDraft(structuredClone(baselineConfig))}
                className={BTN_SECONDARY}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Kembalikan Sebelumnya</span>
              </button>
              <button
                type="button"
                disabled={!isDirty || !validation.valid || isSaving}
                onClick={() => setConfirmSaveOpen(true)}
                className={BTN_PRIMARY}
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSaving ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Riwayat Versi Konfigurasi */}
        {(draft.changeHistory || []).length > 0 && (
          <div className="pt-3 border-t border-slate-200 space-y-2">
            <div className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
              <History className="w-3.5 h-3.5 text-slate-500" />
              <span>Riwayat Perubahan Konfigurasi</span>
            </div>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg max-h-40 overflow-y-auto text-xs">
              {(draft.changeHistory || []).slice(0, 10).map((entry) => (
                <div
                  key={`${entry.version}-${entry.timestamp}`}
                  className="px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <span className="font-mono font-bold text-sky-900 mr-1.5">v{entry.version}</span>
                    <span className="text-slate-800">{entry.summary}</span>
                  </div>
                  <span className="text-[11px] text-slate-500">
                    {entry.actorName} · {entry.timestamp.slice(0, 16).replace('T', ' ')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      <ConfirmModal
        isOpen={confirmSaveOpen}
        title="Konfirmasi Simpan Metode Pengolahan Nilai"
        description={
          <div className="space-y-2">
            <p>
              Anda akan menyimpan metode{' '}
              <strong>{GRADING_METHOD_LABELS[draft.method]}</strong> (Versi{' '}
              <strong>v{hasSavedBaseline ? baselineConfig.version + 1 : 1}</strong>){' '}
              {isSchoolWide ? (
                <>
                  sebagai <strong>kebijakan seragam seluruh sekolah</strong> (semua mata pelajaran &amp; rombel, TA{' '}
                  {effectiveAcademicYear} Semester {effectiveSemester}).
                </>
              ) : (
                <>
                  untuk <strong>{activeSimSubject.name} · Kelas {simRombel}</strong> (TA{' '}
                  {effectiveAcademicYear} Semester {effectiveSemester}).
                </>
              )}
            </p>
            {affectedGradedStudentsCount > 0 && (
              <p className="text-amber-800 font-medium">
                Perhatian: Terdapat {affectedGradedStudentsCount} catatan nilai siswa yang sudah terisi.
                Seluruh nilai akhir rapor, predikat, leger, analitik, dan deskripsi otomatis akan
                dihitung ulang mengikuti metode ini tanpa menghapus nilai asesmen historis.
              </p>
            )}
          </div>
        }
        variant="primary"
        confirmLabel="Ya, Terapkan ke Semua"
        cancelLabel="Batal"
        isProcessing={isSaving}
        onCancel={() => setConfirmSaveOpen(false)}
        onConfirm={() => void handleConfirmSave()}
      />
    </div>
  );
};
