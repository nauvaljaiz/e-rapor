import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  Calculator,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  FileText,
  History,
  Layers,
  Lock,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import type {
  AssignmentLearningPlan,
  GradingConfig,
  LearningResourceItem,
  LearningResourceKind,
  LearningTargetCriterion,
  LearningTargetItem,
  RombelId,
  Semester,
  Student,
  StudentSubjectGrade,
  SubjectGradingMethodConfig,
  SubjectInfo,
  TeachingAssignment,
  TeachingSchedule,
} from '../../types/rapor';
import {
  AccessDeniedState,
  AnimatedSection,
  BTN_DANGER,
  BTN_PRIMARY,
  BTN_SECONDARY,
  ConfirmModal,
  EmptyState,
  FormField,
  INPUT_CLS,
  PageContainer,
  PageHeader,
  ReferenceCodeBadge,
  SELECT_CLS,
  StatusBadge,
  TEXTAREA_CLS,
} from '../../shared/components';
import { getIsoWeekdayLabel } from '../../utils/attendanceAccess';
import {
  appendLearningPlanHistory,
  canAccessTeachingAssignment,
  checkTpGradeDependency,
  computeLearningPlanCompleteness,
  createInitialLearningPlanForAssignment,
  getActiveAssignmentsForTeacher,
  sanitizeLearningResource,
} from '../../utils/teachingAssignments';
import { formatCloudErrorMessage } from '../../core/errors';
import { notifyError, notifySuccess } from '../../utils/notifications';
import { GRADING_METHOD_LABELS } from '../../utils/gradingMethods';
import { DEFAULT_GRADING_CONFIG } from '../../utils/grading';
import { GradingMethodSettingsPanel } from './GradingMethodSettingsPanel';

interface MySubjectsPageProps {
  currentUserUid: string;
  teacherName: string;
  isAdmin: boolean;
  academicYear: string;
  selectedSemester: Semester;
  subjects: SubjectInfo[];
  students: Student[];
  grades: Record<string, StudentSubjectGrade>;
  schoolConfig?: GradingConfig;
  schedules: Record<string, TeachingSchedule>;
  assignments: Record<string, TeachingAssignment>;
  learningPlans: Record<string, AssignmentLearningPlan>;
  selectedAssignmentId?: string;
  onOpenAssignment: (assignmentId: string) => void;
  onBackToList: () => void;
  onSaveLearningPlan: (
    assignmentId: string,
    plan: AssignmentLearningPlan,
  ) => Promise<AssignmentLearningPlan>;
  onOpenGradebook: (rombel: RombelId, subjectId: string) => void;
  onOpenClassSchedule: (rombel: RombelId) => void;
}

type LearningTab = 'tp' | 'kktp' | 'materi' | 'metode_nilai' | 'jadwal_riwayat';

export const MySubjectsPage: React.FC<MySubjectsPageProps> = ({
  currentUserUid,
  teacherName,
  isAdmin,
  academicYear,
  selectedSemester,
  subjects,
  students,
  grades,
  schoolConfig = DEFAULT_GRADING_CONFIG,
  schedules,
  assignments,
  learningPlans,
  selectedAssignmentId,
  onOpenAssignment,
  onBackToList,
  onSaveLearningPlan,
  onOpenGradebook,
  onOpenClassSchedule,
}) => {
  const subjectById = useMemo(
    () => new Map(subjects.map((s) => [s.id, s])),
    [subjects],
  );

  const myActiveAssignments = useMemo(
    () =>
      getActiveAssignmentsForTeacher(Object.values(assignments), currentUserUid, {
        academicYear,
        semester: selectedSemester,
      }),
    [assignments, currentUserUid, academicYear, selectedSemester],
  );

  // If URL specifies an assignmentId, strictly enforce ownership (blocks URL parameter tampering!)
  if (selectedAssignmentId) {
    const targetAssignment = assignments[selectedAssignmentId] || null;
    if (!canAccessTeachingAssignment(targetAssignment, currentUserUid, isAdmin)) {
      return (
        <AccessDeniedState
          pathname={`/akademik/mata-pelajaran/${selectedAssignmentId}`}
          roleLabel="Guru Mata Pelajaran"
          onBackDashboard={onBackToList}
        />
      );
    }

    const masterSubject = subjectById.get(targetAssignment!.subjectId);
    if (!masterSubject) {
      return (
        <EmptyState
          title="Master mata pelajaran tidak ditemukan"
          description="Hubungi Operator/Admin Sekolah untuk memeriksa katalog mata pelajaran."
          action={
            <button type="button" onClick={onBackToList} className={BTN_SECONDARY}>
              Kembali ke Mata Pelajaran Saya
            </button>
          }
        />
      );
    }

    const assignedRombelsForSubject = myActiveAssignments
      .filter((a) => a.subjectId === targetAssignment!.subjectId)
      .map((a) => a.rombel);

    return (
      <AssignmentLearningWorkspace
        assignment={targetAssignment!}
        masterSubject={masterSubject}
        assignedRombelsForSubject={assignedRombelsForSubject}
        savedPlan={learningPlans[targetAssignment!.id] || null}
        students={students.filter((s) => s.rombel === targetAssignment!.rombel)}
        grades={grades}
        schoolConfig={schoolConfig}
        schedules={Object.values(schedules).filter(
          (sch) =>
            sch.isActive &&
            sch.teacherUid === targetAssignment!.teacherUid &&
            sch.subjectId === targetAssignment!.subjectId &&
            sch.rombel === targetAssignment!.rombel &&
            sch.semester === targetAssignment!.semester,
        )}
        actorUid={currentUserUid}
        actorName={teacherName}
        onBack={onBackToList}
        onSavePlan={(plan) => onSaveLearningPlan(targetAssignment!.id, plan)}
        onOpenGradebook={() =>
          onOpenGradebook(targetAssignment!.rombel, targetAssignment!.subjectId)
        }
        onOpenClassSchedule={() => onOpenClassSchedule(targetAssignment!.rombel)}
      />
    );
  }

  return (
    <PageContainer testId="my-subjects-page">
      <PageHeader
        title="Atur Mata Pelajaran Saya"
        description="Mata pelajaran dan rombel yang Anda ajar menyesuaikan penugasan resmi dari Admin Sekolah (tidak dapat diubah oleh akun guru). Kelola KKM penugasan, SLM, TP, KKTP, dan perangkat pembelajaran untuk setiap kelas yang ditugaskan."
        meta={
          <>
            <StatusBadge tone="sky">Guru Pengampu</StatusBadge>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span>{teacherName}</span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="tabular-nums">
              TA {academicYear} · Semester {selectedSemester}
            </span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="tabular-nums font-medium text-slate-700">
              {myActiveAssignments.length} Penugasan Aktif
            </span>
          </>
        }
      />

      {myActiveAssignments.length === 0 ? (
        <EmptyState
          title="Belum ada penugasan mata pelajaran aktif"
          description="Mata pelajaran dan penugasan dikelola terpusat oleh Operator/Admin Sekolah. Setelah Admin menugaskan mata pelajaran dan rombel kepada akun Anda, seluruh kartu pembelajaran akan muncul otomatis di sini."
        />
      ) : (
        <AnimatedSection delay={0.04} className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {myActiveAssignments.map((asg) => {
            const master = subjectById.get(asg.subjectId);
            const plan = learningPlans[asg.id];
            const completeness = computeLearningPlanCompleteness(plan);
            const asgSchedules = Object.values(schedules).filter(
              (sch) =>
                sch.isActive &&
                sch.teacherUid === currentUserUid &&
                sch.subjectId === asg.subjectId &&
                sch.rombel === asg.rombel &&
                sch.semester === asg.semester,
            );
            const rombelStudentCount = students.filter((s) => s.rombel === asg.rombel).length;

            return (
              <article
                key={asg.id}
                className="bg-white border border-slate-200/80 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-900 border border-sky-200/70 text-[11px] font-semibold font-mono">
                          {master?.code || asg.subjectId.toUpperCase()}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-semibold">
                          Kelas {asg.rombel}
                        </span>
                        <StatusBadge tone="emerald">Aktif</StatusBadge>
                      </div>
                      {(asg.referenceCode || master?.referenceCode) && (
                        <div className="flex items-center gap-1.5 flex-wrap mt-1.5">
                          {asg.referenceCode && (
                            <ReferenceCodeBadge
                              code={asg.referenceCode}
                              label="Kode Penugasan"
                              size="xs"
                            />
                          )}
                          {master?.referenceCode && (
                            <ReferenceCodeBadge
                              code={master.referenceCode}
                              label="Kode Mapel"
                              size="xs"
                            />
                          )}
                        </div>
                      )}
                      <h2 className="text-base font-semibold text-slate-900 mt-2 leading-snug">
                        {master?.name || asg.subjectId}
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {asg.curriculum} · TA {asg.academicYear} Sem {asg.semester}
                      </p>
                    </div>
                  </div>

                  {/* Schedule & Student Info */}
                  <div className="p-3 rounded-lg bg-slate-50/80 border border-slate-200/70 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Siswa di Kelas {asg.rombel}</span>
                      <span className="font-semibold text-slate-900 tabular-nums">
                        {rombelStudentCount} siswa
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Jadwal Mengajar</span>
                      <span className="font-medium text-slate-800 truncate max-w-[180px]">
                        {asgSchedules.length > 0
                          ? asgSchedules
                              .map(
                                (s) =>
                                  `${getIsoWeekdayLabel(s.dayOfWeek)} ${s.startTime}`,
                              )
                              .join(', ')
                          : 'Belum dijadwalkan'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Metode Nilai (Sekolah)</span>
                      <span className="font-medium text-sky-900 truncate max-w-[180px]">
                        {schoolConfig.gradingMethodConfig
                          ? `${GRADING_METHOD_LABELS[schoolConfig.gradingMethodConfig.method]} (v${schoolConfig.gradingMethodConfig.version})`
                          : 'Standar Sekolah'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Kelengkapan Perangkat</span>
                      <StatusBadge
                        tone={
                          completeness.percent >= 85
                            ? 'emerald'
                            : completeness.percent >= 40
                              ? 'sky'
                              : 'amber'
                        }
                      >
                        {completeness.label} ({completeness.percent}%)
                      </StatusBadge>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 tabular-nums">
                    <span>{completeness.tpCount} TP</span>
                    <span>·</span>
                    <span>{completeness.kktpCount} KKTP</span>
                    <span>·</span>
                    <span>{completeness.resourceCount} Materi/ATP</span>
                    {asg.jpPerWeek && (
                      <>
                        <span>·</span>
                        <span>{asg.jpPerWeek} JP/minggu</span>
                      </>
                    )}
                  </div>
                </div>

                {/* Teacher Academic Actions ONLY (zero Master Subject or Assignment mutations!) */}
                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenAssignment(asg.id)}
                    className={`${BTN_PRIMARY} flex-1`}
                  >
                    <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Kelola TP &amp; KKTP</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenGradebook(asg.rombel, asg.subjectId)}
                    className={BTN_SECONDARY}
                  >
                    <ClipboardList className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Nilai</span>
                  </button>
                </div>
              </article>
            );
          })}
        </AnimatedSection>
      )}
    </PageContainer>
  );
};

interface AssignmentLearningWorkspaceProps {
  assignment: TeachingAssignment;
  masterSubject: SubjectInfo;
  assignedRombelsForSubject?: RombelId[];
  savedPlan: AssignmentLearningPlan | null;
  students: Student[];
  grades: Record<string, StudentSubjectGrade>;
  schoolConfig: GradingConfig;
  schedules: TeachingSchedule[];
  actorUid: string;
  actorName: string;
  onBack: () => void;
  onSavePlan: (plan: AssignmentLearningPlan) => Promise<AssignmentLearningPlan>;
  onOpenGradebook: () => void;
  onOpenClassSchedule: () => void;
}

const AssignmentLearningWorkspace: React.FC<AssignmentLearningWorkspaceProps> = ({
  assignment,
  masterSubject,
  assignedRombelsForSubject = [],
  savedPlan,
  students,
  grades,
  schoolConfig,
  schedules,
  actorUid,
  actorName,
  onBack,
  onSavePlan,
  onOpenGradebook,
  onOpenClassSchedule,
}) => {
  const [activeTab, setActiveTab] = useState<LearningTab>('tp');
  const [planDraft, setPlanDraft] = useState<AssignmentLearningPlan>(() =>
    savedPlan ? structuredClone(savedPlan) : createInitialLearningPlanForAssignment(assignment, masterSubject),
  );
  const [selectedTpId, setSelectedTpId] = useState<string>(
    () => planDraft.learningTargets[0]?.id || '',
  );
  const [isSaving, setIsSaving] = useState(false);
  const [dirtySection, setDirtySection] = useState<'TP' | 'KKTP' | 'Materi' | 'Pengaturan' | null>(
    null,
  );
  const [pendingDeleteTp, setPendingDeleteTp] = useState<{
    index: number;
    tp: LearningTargetItem;
    affectedStudents: number;
  } | null>(null);

  // Resource creation draft
  const [resKind, setResKind] = useState<LearningResourceKind>('Materi');
  const [resTitle, setResTitle] = useState('');
  const [resUnit, setResUnit] = useState('');
  const [resDesc, setResDesc] = useState('');
  const [resUrl, setResUrl] = useState('');

  useEffect(() => {
    const next = savedPlan
      ? structuredClone(savedPlan)
      : createInitialLearningPlanForAssignment(assignment, masterSubject);
    setPlanDraft(next);
    setSelectedTpId((curr) =>
      next.learningTargets.some((t) => t.id === curr)
        ? curr
        : next.learningTargets[0]?.id || '',
    );
    setDirtySection(null);
  }, [savedPlan, assignment, masterSubject]);

  const markDirty = (section: 'TP' | 'KKTP' | 'Materi' | 'Pengaturan') => {
    setDirtySection(section);
  };

  const handleAddTp = () => {
    if (planDraft.learningTargets.length >= 10) {
      notifyError('Maksimal 10 Tujuan Pembelajaran per penugasan.');
      return;
    }
    const nextOrder = planDraft.learningTargets.length + 1;
    const newTp: LearningTargetItem = {
      id: `tp_${Date.now()}_${nextOrder}`,
      order: nextOrder,
      code: `TP.${nextOrder}`,
      title: `Tujuan Pembelajaran ${nextOrder}`,
      description: '',
      unitOrTopic: `Unit ${nextOrder}`,
      kktpItems: [
        {
          id: `kktp_${Date.now()}_1`,
          order: 1,
          title: `Kriteria ${nextOrder}.1`,
          description: '',
          indicator: '',
          assessmentType: 'Formatif',
          passingThreshold: planDraft.kkmOverride ?? masterSubject.kkm ?? 70,
        },
      ],
      updatedAt: new Date().toISOString(),
    };
    setPlanDraft((prev) => ({
      ...prev,
      learningTargets: [...prev.learningTargets, newTp],
    }));
    setSelectedTpId(newTp.id);
    markDirty('TP');
  };

  const handleUpdateTp = (tpId: string, patch: Partial<LearningTargetItem>) => {
    setPlanDraft((prev) => ({
      ...prev,
      learningTargets: prev.learningTargets.map((tp) =>
        tp.id === tpId ? { ...tp, ...patch, updatedAt: new Date().toISOString() } : tp,
      ),
    }));
    markDirty('TP');
  };

  const handleMoveTp = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= planDraft.learningTargets.length) return;
    setPlanDraft((prev) => {
      const next = [...prev.learningTargets];
      const [moved] = next.splice(index, 1);
      next.splice(targetIdx, 0, moved);
      return {
        ...prev,
        learningTargets: next.map((tp, i) => ({ ...tp, order: i + 1 })),
      };
    });
    markDirty('TP');
  };

  const handleRequestDeleteTp = (index: number, tp: LearningTargetItem) => {
    if (planDraft.learningTargets.length <= 1) {
      notifyError('Minimal harus terdapat 1 Tujuan Pembelajaran.');
      return;
    }
    const dep = checkTpGradeDependency({
      tpIndex: index,
      subjectId: assignment.subjectId,
      rombel: assignment.rombel,
      semester: assignment.semester,
      grades,
    });
    setPendingDeleteTp({ index, tp, affectedStudents: dep.affectedStudentCount });
  };

  const confirmDeleteTp = () => {
    if (!pendingDeleteTp) return;
    setPlanDraft((prev) => {
      const filtered = prev.learningTargets
        .filter((_, idx) => idx !== pendingDeleteTp.index)
        .map((tp, i) => ({ ...tp, order: i + 1 }));
      return {
        ...prev,
        learningTargets: filtered,
      };
    });
    setPendingDeleteTp(null);
    markDirty('TP');
  };

  const selectedTp = useMemo(
    () =>
      planDraft.learningTargets.find((t) => t.id === selectedTpId) ||
      planDraft.learningTargets[0] ||
      null,
    [planDraft.learningTargets, selectedTpId],
  );

  const handleAddKktp = (tpId: string) => {
    const target = planDraft.learningTargets.find((t) => t.id === tpId);
    if (!target) return;
    if (target.kktpItems.length >= 8) {
      notifyError('Maksimal 8 KKTP per Tujuan Pembelajaran.');
      return;
    }
    const nextOrder = target.kktpItems.length + 1;
    const newK: LearningTargetCriterion = {
      id: `kktp_${Date.now()}_${nextOrder}`,
      order: nextOrder,
      title: `Kriteria ${target.order}.${nextOrder}`,
      description: '',
      indicator: '',
      assessmentType: 'Formatif',
      passingThreshold: planDraft.kkmOverride ?? masterSubject.kkm ?? 70,
    };
    handleUpdateTp(tpId, { kktpItems: [...target.kktpItems, newK] });
    markDirty('KKTP');
  };

  const handleUpdateKktp = (
    tpId: string,
    kktpId: string,
    patch: Partial<LearningTargetCriterion>,
  ) => {
    const target = planDraft.learningTargets.find((t) => t.id === tpId);
    if (!target) return;
    handleUpdateTp(tpId, {
      kktpItems: target.kktpItems.map((k) => (k.id === kktpId ? { ...k, ...patch } : k)),
    });
    markDirty('KKTP');
  };

  const handleDeleteKktp = (tpId: string, kktpId: string) => {
    const target = planDraft.learningTargets.find((t) => t.id === tpId);
    if (!target || target.kktpItems.length <= 1) {
      notifyError('Minimal harus terdapat 1 KKTP untuk setiap TP.');
      return;
    }
    handleUpdateTp(tpId, {
      kktpItems: target.kktpItems
        .filter((k) => k.id !== kktpId)
        .map((k, idx) => ({ ...k, order: idx + 1 })),
    });
    markDirty('KKTP');
  };

  const handleAddResource = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resTitle.trim()) {
      notifyError('Judul materi/perangkat pembelajaran wajib diisi.');
      return;
    }
    const item: LearningResourceItem = sanitizeLearningResource({
      kind: resKind,
      title: resTitle,
      unitOrTopic: resUnit,
      description: resDesc,
      urlOrRef: resUrl,
    });
    setPlanDraft((prev) => ({
      ...prev,
      learningResources: [item, ...prev.learningResources],
    }));
    setResTitle('');
    setResUnit('');
    setResDesc('');
    setResUrl('');
    markDirty('Materi');
  };

  const handleDeleteResource = (resId: string) => {
    setPlanDraft((prev) => ({
      ...prev,
      learningResources: prev.learningResources.filter((r) => r.id !== resId),
    }));
    markDirty('Materi');
  };

  const handleSaveAll = async () => {
    setIsSaving(true);
    try {
      const section = dirtySection || 'TP';
      const summary = `Menyimpan perangkat pembelajaran (${planDraft.learningTargets.length} TP, ${planDraft.learningTargets.reduce((s, t) => s + t.kktpItems.length, 0)} KKTP, ${planDraft.learningResources.length} materi/perangkat).`;
      const planWithHistory: AssignmentLearningPlan = {
        ...planDraft,
        // Strictly lock subject, rombel, teacher, and period to the official Admin assignment
        assignmentId: assignment.id,
        subjectId: assignment.subjectId,
        rombel: assignment.rombel,
        teacherUid: assignment.teacherUid,
        academicYear: assignment.academicYear,
        semester: assignment.semester,
        history: appendLearningPlanHistory(planDraft.history, {
          actorUid,
          actorName,
          section,
          summary,
        }),
      };
      await onSavePlan(planWithHistory);
      setDirtySection(null);
      notifySuccess(
        'Perangkat pembelajaran (TP, KKTP, & Materi) berhasil disimpan dan terhubung ke Input Nilai.',
      );
    } catch (err) {
      notifyError(formatCloudErrorMessage(err));
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveGradingMethod = async (_nextConfig: SubjectGradingMethodConfig) => {
    notifyError('Metode Pengolahan Nilai hanya dapat diubah oleh Admin Sekolah.');
  };

  // Student achievement summary for selected TP
  const selectedTpIndex = selectedTp
    ? planDraft.learningTargets.findIndex((t) => t.id === selectedTp.id)
    : -1;
  const selectedTpMastery = useMemo(() => {
    if (selectedTpIndex < 0) return { graded: 0, passed: 0, avg: null as number | null };
    const tpKey = `tp${selectedTpIndex + 1}` as `tp${number}`;
    const kkm = planDraft.kkmOverride ?? masterSubject.kkm ?? 70;
    const vals: number[] = [];
    for (const st of students) {
      const key = `${assignment.semester}_${assignment.rombel}_${assignment.subjectId}_${st.id}`;
      const rec = grades[key];
      const sc = rec?.formative?.[tpKey];
      if (typeof sc === 'number' && !Number.isNaN(sc)) vals.push(sc);
    }
    const passed = vals.filter((v) => v >= kkm).length;
    const avg =
      vals.length > 0 ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
    return { graded: vals.length, passed, avg };
  }, [selectedTpIndex, students, grades, assignment, planDraft.kkmOverride, masterSubject.kkm]);

  return (
    <PageContainer testId="assignment-learning-workspace">
      <PageHeader
        title={`${masterSubject.name} — Kelas ${assignment.rombel}`}
        description="Kelola KKM penugasan, SLM, TP, KKTP, dan materi pembelajaran. Mata pelajaran serta rombel yang diajar dikunci sesuai penugasan resmi dari Admin Sekolah."
        meta={
          <>
            <StatusBadge tone="sky">{masterSubject.code}</StatusBadge>
            <StatusBadge tone="neutral">{assignment.curriculum}</StatusBadge>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="tabular-nums">
              TA {assignment.academicYear} · Semester {assignment.semester}
            </span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="tabular-nums">{students.length} siswa</span>
            {dirtySection && (
              <>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <StatusBadge tone="amber">Belum disimpan</StatusBadge>
              </>
            )}
          </>
        }
        actions={
          <>
            <button type="button" onClick={onBack} className={BTN_SECONDARY}>
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Kembali</span>
            </button>
            <button type="button" onClick={onOpenGradebook} className={BTN_SECONDARY}>
              <ClipboardList className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Input Nilai</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSaveAll()}
              disabled={isSaving}
              className={BTN_PRIMARY}
            >
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isSaving ? 'Menyimpan...' : 'Simpan Perangkat'}</span>
            </button>
          </>
        }
      />

      {/* Locked Subject & Rombel Assignment Card (Strictly controlled by Admin) */}
      <div
        data-testid="teacher-locked-assignment-scope"
        className="bg-slate-50/90 border border-slate-200/80 rounded-xl p-4 space-y-3 text-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-semibold text-slate-900 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
            <span>Mata Pelajaran &amp; Rombel Ditugaskan Admin (Terkunci)</span>
          </div>
          <StatusBadge tone="neutral">Diatur oleh Admin Sekolah</StatusBadge>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-white border border-slate-200/80 rounded-lg px-3 py-2">
            <div className="text-[11px] text-slate-500">Mata Pelajaran</div>
            <div className="font-semibold text-slate-900 mt-0.5 flex items-center gap-1.5">
              <span>{masterSubject.name}</span>
              <span className="font-mono text-[11px] text-sky-800">({masterSubject.code})</span>
            </div>
          </div>
          <div className="bg-white border border-slate-200/80 rounded-lg px-3 py-2">
            <div className="text-[11px] text-slate-500">Rombel yang Diajar</div>
            <div className="font-semibold text-slate-900 mt-0.5">
              Kelas {assignment.rombel}
              {assignedRombelsForSubject.length > 1 && (
                <span className="text-[11px] font-normal text-slate-500 ml-1.5">
                  (Semua tugas mapel ini: {assignedRombelsForSubject.join(', ')})
                </span>
              )}
            </div>
          </div>
          <div className="bg-white border border-slate-200/80 rounded-lg px-3 py-2">
            <div className="text-[11px] text-slate-500">Kurikulum &amp; Periode</div>
            <div className="font-semibold text-slate-900 mt-0.5">
              {assignment.curriculum} · TA {assignment.academicYear} Sem {assignment.semester}
            </div>
          </div>
        </div>
        <p className="text-[11px] text-slate-500">
          Mata pelajaran dan daftar rombel hanya dapat diubah melalui penugasan oleh Admin Sekolah. Selain keduanya, Anda bebas mengatur KKM penugasan, jumlah SLM, TP, KKTP, catatan pembelajaran, dan materi ajar di bawah ini.
        </p>
      </div>

      {/* Read-only Master Subject & Official CP Reference */}
      {masterSubject.cpReference && (
        <div className="bg-sky-50/70 border border-sky-200/80 rounded-xl p-4 text-xs space-y-1">
          <div className="font-semibold text-sky-950 flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5 text-sky-800" aria-hidden="true" />
            <span>Referensi Capaian Pembelajaran (CP) Resmi Sekolah — Baca Saja</span>
          </div>
          <p className="text-sky-900/90 leading-relaxed whitespace-pre-line">
            {masterSubject.cpReference}
          </p>
        </div>
      )}

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200/80 w-fit text-xs">
        {[
          { id: 'tp' as const, label: `Tujuan Pembelajaran (${planDraft.learningTargets.length})`, icon: Layers },
          { id: 'kktp' as const, label: 'Kriteria Ketercapaian (KKTP)', icon: CheckCircle2 },
          { id: 'materi' as const, label: `Materi & Perangkat (${planDraft.learningResources.length})`, icon: FileText },
          { id: 'metode_nilai' as const, label: 'Metode Pengolahan Nilai', icon: Calculator },
          { id: 'jadwal_riwayat' as const, label: 'Jadwal & Riwayat', icon: History },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-lg font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                active
                  ? 'bg-white text-sky-900 font-semibold shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: TUJUAN PEMBELAJARAN (TP) */}
      {activeTab === 'tp' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200/80 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Daftar Tujuan Pembelajaran (TP) — Kelas {assignment.rombel}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Urutan dan nama TP langsung tersinkron ke kolom Formatif di halaman Input Nilai.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-2 text-xs text-slate-600">
                <span>KKM Kelas {assignment.rombel}:</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  aria-label={`KKM Kelas ${assignment.rombel}`}
                  value={planDraft.kkmOverride ?? masterSubject.kkm ?? 70}
                  onChange={(e) => {
                    const val = Math.max(0, Math.min(100, Math.round(Number(e.target.value) || 0)));
                    setPlanDraft((p) => ({ ...p, kkmOverride: val }));
                    markDirty('Pengaturan');
                  }}
                  className="w-20 h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-mono font-semibold text-slate-900 text-center"
                />
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-slate-600">
                <span>Jumlah SLM:</span>
                <select
                  value={planDraft.slmCount}
                  onChange={(e) => {
                    setPlanDraft((p) => ({ ...p, slmCount: Number(e.target.value) }));
                    markDirty('Pengaturan');
                  }}
                  className="h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-900"
                >
                  {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                    <option key={n} value={n}>
                      {n} SLM
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                onClick={handleAddTp}
                disabled={planDraft.learningTargets.length >= 10}
                className={BTN_PRIMARY}
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Tambah TP</span>
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {planDraft.learningTargets.map((tp, idx) => (
              <div
                key={tp.id}
                className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-900 font-mono text-xs font-semibold">
                      TP {idx + 1}
                    </span>
                    {tp.referenceCode && (
                      <ReferenceCodeBadge code={tp.referenceCode} label="Kode TP" size="xs" />
                    )}
                    <span className="text-xs text-slate-500">
                      {tp.kktpItems.length} KKTP terhubung
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleMoveTp(idx, -1)}
                      disabled={idx === 0}
                      title="Naikkan urutan TP"
                      aria-label="Naikkan urutan TP"
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveTp(idx, 1)}
                      disabled={idx === planDraft.learningTargets.length - 1}
                      title="Turunkan urutan TP"
                      aria-label="Turunkan urutan TP"
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTpId(tp.id);
                        setActiveTab('kktp');
                      }}
                      className={BTN_SECONDARY}
                    >
                      <span>Atur KKTP</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRequestDeleteTp(idx, tp)}
                      disabled={planDraft.learningTargets.length <= 1}
                      className={BTN_DANGER}
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-2">
                    <FormField label="Kode TP">
                      <input
                        type="text"
                        value={tp.code}
                        onChange={(e) => handleUpdateTp(tp.id, { code: e.target.value })}
                        className={`${INPUT_CLS} font-mono`}
                      />
                    </FormField>
                  </div>
                  <div className="sm:col-span-4">
                    <FormField label="Unit / Materi Pokok">
                      <input
                        type="text"
                        value={tp.unitOrTopic}
                        onChange={(e) => handleUpdateTp(tp.id, { unitOrTopic: e.target.value })}
                        placeholder="Mis. Bab 1 Bilangan Cacah"
                        className={INPUT_CLS}
                      />
                    </FormField>
                  </div>
                  <div className="sm:col-span-6">
                    <FormField label="Judul Ringkas TP (tampil di tabel nilai & rapor)" required>
                      <input
                        type="text"
                        value={tp.title}
                        onChange={(e) => handleUpdateTp(tp.id, { title: e.target.value })}
                        className={INPUT_CLS}
                      />
                    </FormField>
                  </div>
                  <div className="sm:col-span-12">
                    <FormField label="Deskripsi Lengkap Tujuan Pembelajaran">
                      <textarea
                        rows={2}
                        value={tp.description}
                        onChange={(e) => handleUpdateTp(tp.id, { description: e.target.value })}
                        placeholder="Uraikan kompetensi dan lingkup materi yang diharapkan dicapai peserta didik..."
                        className={TEXTAREA_CLS}
                      />
                    </FormField>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: KKTP */}
      {activeTab === 'kktp' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-4 bg-white border border-slate-200/80 rounded-xl p-4 space-y-2">
            <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider px-1">
              Pilih Tujuan Pembelajaran
            </h3>
            {planDraft.learningTargets.map((tp, idx) => {
              const active = selectedTp?.id === tp.id;
              return (
                <button
                  key={tp.id}
                  type="button"
                  onClick={() => setSelectedTpId(tp.id)}
                  className={`w-full text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                    active
                      ? 'bg-sky-50 border-sky-200/80 text-sky-950'
                      : 'bg-white border-slate-200/70 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>
                      {tp.code || `TP.${idx + 1}`} · {tp.unitOrTopic || `Unit ${idx + 1}`}
                    </span>
                    <StatusBadge tone="neutral">{tp.kktpItems.length} KKTP</StatusBadge>
                  </div>
                  <div className="text-xs mt-1 truncate">{tp.title}</div>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-8 space-y-4">
            {selectedTp && (
              <>
                <div className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                      KKTP untuk {selectedTp.code}: {selectedTp.title}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      Ketercapaian siswa saat ini:{' '}
                      {selectedTpMastery.graded > 0
                        ? `${selectedTpMastery.passed}/${selectedTpMastery.graded} tuntas (rata-rata ${selectedTpMastery.avg})`
                        : 'belum ada nilai siswa pada TP ini'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAddKktp(selectedTp.id)}
                    disabled={selectedTp.kktpItems.length >= 8}
                    className={BTN_PRIMARY}
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Tambah KKTP</span>
                  </button>
                </div>

                {selectedTp.kktpItems.map((k, kIdx) => (
                  <div
                    key={k.id}
                    className="bg-white border border-slate-200/80 rounded-xl p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                      <span className="text-xs font-semibold text-sky-900">
                        KKTP {kIdx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteKktp(selectedTp.id, k.id)}
                        disabled={selectedTp.kktpItems.length <= 1}
                        className={BTN_DANGER}
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                      <div className="sm:col-span-6">
                        <FormField label="Nama Kriteria (tampil di kolom KKTP)" required>
                          <input
                            type="text"
                            value={k.title}
                            onChange={(e) =>
                              handleUpdateKktp(selectedTp.id, k.id, { title: e.target.value })
                            }
                            className={INPUT_CLS}
                          />
                        </FormField>
                      </div>
                      <div className="sm:col-span-3">
                        <FormField label="Jenis Asesmen">
                          <select
                            value={k.assessmentType}
                            onChange={(e) =>
                              handleUpdateKktp(selectedTp.id, k.id, {
                                assessmentType: e.target.value as LearningTargetCriterion['assessmentType'],
                              })
                            }
                            className={SELECT_CLS}
                          >
                            <option value="Formatif">Formatif</option>
                            <option value="Sumatif">Sumatif</option>
                            <option value="Unjuk Kerja">Unjuk Kerja</option>
                            <option value="Proyek">Proyek</option>
                            <option value="Observasi">Observasi</option>
                          </select>
                        </FormField>
                      </div>
                      <div className="sm:col-span-3">
                        <FormField label="Ambang Tuntas">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={k.passingThreshold}
                            onChange={(e) =>
                              handleUpdateKktp(selectedTp.id, k.id, {
                                passingThreshold: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                              })
                            }
                            className={`${INPUT_CLS} font-mono`}
                          />
                        </FormField>
                      </div>
                      <div className="sm:col-span-6">
                        <FormField label="Deskripsi Kriteria">
                          <input
                            type="text"
                            value={k.description}
                            onChange={(e) =>
                              handleUpdateKktp(selectedTp.id, k.id, {
                                description: e.target.value,
                              })
                            }
                            placeholder="Penjelasan ruang lingkup kriteria..."
                            className={INPUT_CLS}
                          />
                        </FormField>
                      </div>
                      <div className="sm:col-span-6">
                        <FormField label="Indikator Ketercapaian">
                          <input
                            type="text"
                            value={k.indicator}
                            onChange={(e) =>
                              handleUpdateKktp(selectedTp.id, k.id, { indicator: e.target.value })
                            }
                            placeholder="Mis. Menjawab benar minimal 4 dari 5 soal"
                            className={INPUT_CLS}
                          />
                        </FormField>
                      </div>
                    </div>
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: MATERI & PERANGKAT AJAR */}
      {activeTab === 'materi' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={handleAddResource}
            className="lg:col-span-5 bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-3.5"
          >
            <h2 className="text-sm font-semibold text-slate-900">
              Tambah Materi / Perangkat Pembelajaran
            </h2>
            <FormField label="Jenis Perangkat">
              <select
                value={resKind}
                onChange={(e) => setResKind(e.target.value as LearningResourceKind)}
                className={SELECT_CLS}
              >
                <option value="ATP">Alur Tujuan Pembelajaran (ATP)</option>
                <option value="Materi">Materi Pembelajaran</option>
                <option value="Modul Ajar">Modul Ajar / RPP</option>
                <option value="Asesmen">Instrumen Asesmen</option>
              </select>
            </FormField>
            <FormField label="Judul Perangkat" required>
              <input
                type="text"
                value={resTitle}
                onChange={(e) => setResTitle(e.target.value)}
                placeholder="Mis. Modul Ajar Bab 1 Operasi Bilangan"
                className={INPUT_CLS}
                required
              />
            </FormField>
            <FormField label="Unit / Bab Terkait">
              <input
                type="text"
                value={resUnit}
                onChange={(e) => setResUnit(e.target.value)}
                placeholder="Mis. Bab 1"
                className={INPUT_CLS}
              />
            </FormField>
            <FormField label="Ringkasan / Catatan">
              <textarea
                rows={2}
                value={resDesc}
                onChange={(e) => setResDesc(e.target.value)}
                className={TEXTAREA_CLS}
              />
            </FormField>
            <FormField label="Tautan / Referensi Dokumen (Opsional)">
              <input
                type="text"
                value={resUrl}
                onChange={(e) => setResUrl(e.target.value)}
                placeholder="https://... atau nomor modul"
                className={INPUT_CLS}
              />
            </FormField>
            <button type="submit" className={`${BTN_PRIMARY} w-full`}>
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Tambahkan ke Daftar</span>
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {planDraft.learningResources.length === 0 ? (
              <EmptyState
                title="Belum ada materi atau modul ajar"
                description="Tambahkan ATP, materi ajar, modul ajar, atau instrumen asesmen untuk penugasan ini lalu klik Simpan Perangkat."
              />
            ) : (
              planDraft.learningResources.map((res) => (
                <div
                  key={res.id}
                  className="bg-white border border-slate-200/80 rounded-xl p-4 flex items-start justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge tone="sky">{res.kind}</StatusBadge>
                      {res.unitOrTopic && <StatusBadge tone="neutral">{res.unitOrTopic}</StatusBadge>}
                    </div>
                    <div className="text-sm font-semibold text-slate-900">{res.title}</div>
                    {res.description && (
                      <p className="text-xs text-slate-600 leading-relaxed">{res.description}</p>
                    )}
                    {res.urlOrRef && (
                      <p className="text-[11px] font-mono text-sky-800 truncate">{res.urlOrRef}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteResource(res.id)}
                    className={BTN_DANGER}
                    aria-label="Hapus perangkat"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 4: METODE PENGOLAHAN NILAI (BACA SAJA — DIATUR ADMIN SEKOLAH) */}
      {activeTab === 'metode_nilai' && (
        <GradingMethodSettingsPanel
          assignment={assignment}
          masterSubject={masterSubject}
          learningPlan={planDraft}
          students={students}
          grades={grades}
          schoolConfig={schoolConfig}
          overrideBaselineConfig={schoolConfig.gradingMethodConfig || null}
          actorUid={actorUid}
          actorName={actorName}
          readOnly
          onSaveConfig={handleSaveGradingMethod}
        />
      )}

      {/* TAB 5: JADWAL & RIWAYAT */}
      {activeTab === 'jadwal_riwayat' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">Jadwal Mengajar Anda</h2>
              <button type="button" onClick={onOpenClassSchedule} className={BTN_SECONDARY}>
                <span>Absensi Mapel</span>
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
            {schedules.length === 0 ? (
              <p className="text-xs text-slate-500">
                Belum ada slot jadwal mengajar aktif yang ditetapkan oleh Operator/Admin untuk mata pelajaran dan rombel ini.
              </p>
            ) : (
              <div className="space-y-2">
                {schedules.map((sch) => (
                  <div
                    key={sch.id}
                    className="p-3 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-2 font-semibold text-slate-900">
                      <CalendarDays className="w-3.5 h-3.5 text-sky-800" aria-hidden="true" />
                      <span>{getIsoWeekdayLabel(sch.dayOfWeek)}</span>
                    </div>
                    <span className="font-mono text-slate-700 tabular-nums">
                      {sch.startTime} – {sch.endTime}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-7 bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Riwayat Perubahan Perangkat Pembelajaran
            </h2>
            {planDraft.history.length === 0 ? (
              <p className="text-xs text-slate-500">
                Riwayat akan tercatat otomatis setiap kali Anda menyimpan perubahan TP, KKTP, atau materi.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {planDraft.history.map((h) => (
                  <div key={h.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        <StatusBadge tone="sky">{h.section}</StatusBadge>
                        <span className="font-medium text-slate-900">{h.actorName}</span>
                      </div>
                      <p className="text-slate-600">{h.summary}</p>
                    </div>
                    <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                      {h.timestamp.slice(0, 16).replace('T', ' ')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(pendingDeleteTp)}
        variant="danger"
        title="Hapus Tujuan Pembelajaran?"
        description={
          pendingDeleteTp ? (
            <div className="space-y-2">
              <p>
                Hapus <strong>{pendingDeleteTp.tp.title}</strong> dari daftar TP Kelas{' '}
                {assignment.rombel}?
              </p>
              {pendingDeleteTp.affectedStudents > 0 && (
                <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" aria-hidden="true" />
                  <span>
                    Perhatian: terdapat <strong>{pendingDeleteTp.affectedStudents} siswa</strong>{' '}
                    yang sudah memiliki nilai pada TP ini. Menghapus TP akan menggeser urutan kolom
                    TP di Input Nilai.
                  </span>
                </div>
              )}
            </div>
          ) : (
            ''
          )
        }
        confirmLabel="Ya, Hapus TP"
        onCancel={() => setPendingDeleteTp(null)}
        onConfirm={confirmDeleteTp}
      />
    </PageContainer>
  );
};
