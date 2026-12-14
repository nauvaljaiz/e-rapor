import type { AssistantContext } from '../assistantKnowledge';
import type {
  ActiveTroubleshootingSession,
  ConversationalRoleFocus,
  DiagnosticOption,
  SanitizedIssueReport,
  TroubleshootingDefinition,
  TroubleshootingFixStep,
} from './types';

export function startTroubleshootingSession(
  ts: TroubleshootingDefinition,
  nowIso: string = new Date().toISOString(),
): ActiveTroubleshootingSession {
  return {
    troubleshootingId: ts.id,
    title: ts.title,
    currentQuestionIndex: 0,
    selectedAnswers: [],
    phase: ts.diagnosticQuestions.length > 0 ? 'diagnosing' : 'fixing',
    startedAt: nowIso,
    updatedAt: nowIso,
  };
}

export function answerDiagnosticQuestion(
  session: ActiveTroubleshootingSession,
  ts: TroubleshootingDefinition,
  optionId: string,
  nowIso: string = new Date().toISOString(),
): {
  session: ActiveTroubleshootingSession;
  matchedOption: DiagnosticOption | null;
  recommendedFixSteps: TroubleshootingFixStep[];
  nextQuestionPrompt: string | null;
} {
  const question = ts.diagnosticQuestions[session.currentQuestionIndex];
  if (!question) {
    return {
      session,
      matchedOption: null,
      recommendedFixSteps: ts.fixSteps,
      nextQuestionPrompt: null,
    };
  }

  const option = question.options.find((opt) => opt.id === optionId) || question.options[0];
  if (!option) {
    return {
      session,
      matchedOption: null,
      recommendedFixSteps: ts.fixSteps,
      nextQuestionPrompt: null,
    };
  }

  const selectedAnswers = [
    ...session.selectedAnswers.filter((a) => a.questionId !== question.id),
    {
      questionId: question.id,
      optionId: option.id,
      optionLabel: option.label,
      causeSummary: option.causeSummary,
      fixStepIds: option.fixStepIds,
    },
  ];

  // Check if there is a chained follow-up diagnostic question
  let nextIdx = -1;
  if (option.nextQuestionId) {
    nextIdx = ts.diagnosticQuestions.findIndex((q) => q.id === option.nextQuestionId);
  }

  if (nextIdx >= 0) {
    return {
      session: {
        ...session,
        currentQuestionIndex: nextIdx,
        selectedAnswers,
        phase: 'diagnosing',
        updatedAt: nowIso,
      },
      matchedOption: option,
      recommendedFixSteps: [],
      nextQuestionPrompt: ts.diagnosticQuestions[nextIdx].prompt,
    };
  }

  const fixSteps = getRecommendedFixSteps(ts, selectedAnswers);
  return {
    session: {
      ...session,
      selectedAnswers,
      phase: 'verifying',
      updatedAt: nowIso,
    },
    matchedOption: option,
    recommendedFixSteps: fixSteps,
    nextQuestionPrompt: null,
  };
}

export function getRecommendedFixSteps(
  ts: TroubleshootingDefinition,
  selectedAnswers: ActiveTroubleshootingSession['selectedAnswers'],
): TroubleshootingFixStep[] {
  const stepIds = new Set<string>();
  for (const ans of selectedAnswers) {
    for (const id of ans.fixStepIds) {
      stepIds.add(id);
    }
  }
  if (stepIds.size === 0) return ts.fixSteps;
  const matched = ts.fixSteps.filter((step) => stepIds.has(step.id));
  return matched.length > 0 ? matched : ts.fixSteps;
}

export function markTroubleshootingVerification(
  session: ActiveTroubleshootingSession,
  resolved: boolean,
  nowIso: string = new Date().toISOString(),
): ActiveTroubleshootingSession {
  return {
    ...session,
    phase: resolved ? 'resolved' : 'escalated',
    updatedAt: nowIso,
  };
}

const SENSITIVE_KEY_VALUE_PATTERN =
  /\b(?:password|kata\s*sandi|token|bearer|api[_-]?key|secret|firebase[_-]?uid)\b(?:\s*(?:saya|anda|ini|adalah|bearer))?(?:\s*[:=]\s*|\s+)\S+/gi;
const SENSITIVE_KEYWORD_ONLY_PATTERN =
  /\b(?:password|kata\s*sandi|token|bearer|api[_-]?key|secret|firebase[_-]?uid)\b/gi;
const SENSITIVE_EMAIL_PATTERN = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/gi;

export function sanitizeReportText(text: string): string {
  return text
    .replace(SENSITIVE_EMAIL_PATTERN, '[disensor]')
    .replace(SENSITIVE_KEY_VALUE_PATTERN, '[disensor]')
    .replace(SENSITIVE_KEYWORD_ONLY_PATTERN, '[disensor]')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function buildSanitizedIssueReport(params: {
  context: AssistantContext;
  roleFocus: ConversationalRoleFocus;
  activeGuideTitle?: string;
  activeGuideStep?: string;
  checklistCompletionText?: string;
  troubleshooting?: TroubleshootingDefinition | null;
  troubleshootingSession?: ActiveTroubleshootingSession | null;
  userSummary: string;
  nowIso?: string;
}): SanitizedIssueReport {
  const nowIso = params.nowIso || new Date().toISOString();
  const diagnosticSummary = (params.troubleshootingSession?.selectedAnswers || []).map(
    (ans) => `${ans.optionLabel} -> ${ans.causeSummary}`,
  );

  return {
    generatedAt: nowIso,
    appName: 'e-Rapor SD Kurikulum Merdeka',
    screen: params.context.screen,
    activeTab: params.context.activeTab,
    role: params.context.role,
    roleFocus: params.roleFocus,
    schoolName: params.context.schoolName,
    selectedRombel: params.context.selectedRombel,
    selectedSemester: params.context.selectedSemester,
    studentCount: params.context.studentCount,
    subjectCount: params.context.subjectCount,
    activeGuideTitle: params.activeGuideTitle,
    activeGuideStep: params.activeGuideStep,
    troubleshootingTitle: params.troubleshooting?.title,
    diagnosticSummary,
    checklistCompletionText: params.checklistCompletionText,
    escalationChecklist: params.troubleshooting?.escalationChecklist || [
      'Pastikan koneksi internet stabil lalu coba tombol Sinkronkan Cloud.',
      'Catat nama menu, rombel, dan pesan galat yang muncul di layar (tanpa kata sandi).',
      'Kirim laporan ringkasan ini kepada Admin Sekolah atau Operator e-Rapor.',
    ],
    userSummary: sanitizeReportText(params.userSummary || 'Kendala penggunaan e-Rapor'),
  };
}

export function formatIssueReportForCopy(report: SanitizedIssueReport): string {
  const lines: string[] = [
    '=== LAPORAN KENDALA e-RAPOR SD ===',
    `Waktu: ${new Date(report.generatedAt).toLocaleString('id-ID')}`,
    `Sekolah: ${report.schoolName || '-'}`,
    `Layar / Menu: ${report.screen}${report.activeTab ? ` (${report.activeTab})` : ''}`,
    `Peran: ${report.role} (Konteks: ${report.roleFocus})`,
    `Rombel / Semester: ${report.selectedRombel || '-'} / Semester ${report.selectedSemester || '-'}`,
    `Ringkasan Masalah: ${report.userSummary}`,
  ];

  if (report.activeGuideTitle) {
    lines.push(
      `Panduan Aktif: ${report.activeGuideTitle}${report.activeGuideStep ? ` — ${report.activeGuideStep}` : ''}`,
    );
  }
  if (report.checklistCompletionText) {
    lines.push(`Progres Checklist: ${report.checklistCompletionText}`);
  }
  if (report.troubleshootingTitle) {
    lines.push(`Topik Diagnosis: ${report.troubleshootingTitle}`);
  }
  if (report.diagnosticSummary.length > 0) {
    lines.push('Hasil Pemeriksaan Awal:');
    report.diagnosticSummary.forEach((d, idx) => lines.push(`  ${idx + 1}. ${d}`));
  }
  lines.push('Yang Perlu Diperiksa Admin / Tim Teknis:');
  report.escalationChecklist.forEach((c, idx) => lines.push(`  ${idx + 1}. ${c}`));
  lines.push('(Catatan Keamanan: Laporan ini tidak menyertakan kata sandi, token, maupun nilai pribadi siswa.)');

  return lines.join('\n');
}
