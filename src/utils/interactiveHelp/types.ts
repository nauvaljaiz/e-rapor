import type {
  AssistantContext,
  AssistantRole,
  AssistantSuggestedAction,
  AssistantTabId,
} from '../assistantKnowledge';

export type HelpCategoryId =
  | 'penggunaan'
  | 'pengelolaan_data'
  | 'penilaian'
  | 'rapor'
  | 'akun_pengaturan'
  | 'troubleshooting';

export const HELP_CATEGORY_LABELS: Record<HelpCategoryId, string> = {
  penggunaan: 'Penggunaan Aplikasi',
  pengelolaan_data: 'Pengelolaan Data',
  penilaian: 'Penilaian',
  rapor: 'Rapor',
  akun_pengaturan: 'Akun & Pengaturan',
  troubleshooting: 'Troubleshooting',
};

export type ConversationalRoleFocus = 'guru_mapel' | 'wali_kelas' | 'admin' | 'guest';

export type TodoStatus =
  | 'belum_dimulai'
  | 'sedang_dikerjakan'
  | 'menunggu'
  | 'selesai'
  | 'dibatalkan';

export type TodoPriority = 'rendah' | 'normal' | 'tinggi';

export interface ChecklistItemDefinition {
  id: string;
  label: string;
  required: boolean;
}

export interface ChecklistItemState extends ChecklistItemDefinition {
  done: boolean;
  stepId?: string;
}

export interface GuideStepDefinition {
  id: string;
  title: string;
  instruction: string;
  uiLocation?: string;
  targetTab?: AssistantTabId;
  actionLabel?: string;
  required: boolean;
  isDestructiveOrBulk?: boolean;
  riskWarning?: string;
  checklist: ChecklistItemDefinition[];
  tip?: string;
}

export interface GuideDefinition {
  id: string;
  version: number;
  title: string;
  category: HelpCategoryId;
  summary: string;
  allowedRoles: AssistantRole[];
  roleFocusHints?: ConversationalRoleFocus[];
  targetTab?: AssistantTabId;
  estimatedMinutes: number;
  prerequisites: string[];
  riskNotice?: string;
  steps: GuideStepDefinition[];
  verificationChecklist: ChecklistItemDefinition[];
  completionMessage: string;
  relatedTroubleshootingIds?: string[];
}

export interface DiagnosticOption {
  id: string;
  label: string;
  causeSummary: string;
  fixStepIds: string[];
  nextQuestionId?: string;
}

export interface DiagnosticQuestion {
  id: string;
  prompt: string;
  options: DiagnosticOption[];
}

export interface TroubleshootingFixStep {
  id: string;
  title: string;
  instruction: string;
  uiLocation?: string;
  targetTab?: AssistantTabId;
  actionLabel?: string;
}

export interface TroubleshootingDefinition {
  id: string;
  version: number;
  title: string;
  category: HelpCategoryId;
  allowedRoles: AssistantRole[];
  targetTab?: AssistantTabId;
  symptoms: string[];
  causes: string[];
  diagnosticQuestions: DiagnosticQuestion[];
  fixSteps: TroubleshootingFixStep[];
  verificationPrompt: string;
  escalationChecklist: string[];
  keywords: string[];
}

export interface FaqEntry {
  id: string;
  title: string;
  category: HelpCategoryId;
  allowedRoles: AssistantRole[];
  tabHint?: AssistantTabId;
  questionVariants: string[];
  keywords: string[];
  shortAnswer: string;
  steps?: string[];
  suggestedActions?: AssistantSuggestedAction[];
  followUpQuestions?: string[];
  relatedGuideId?: string;
  relatedTroubleshootingId?: string;
}

export type GuideSessionStatus = 'active' | 'paused' | 'completed' | 'cancelled';

export interface ActiveGuideSession {
  guideId: string;
  guideVersion: number;
  title: string;
  currentStepIndex: number;
  status: GuideSessionStatus;
  checklistState: Record<string, boolean>;
  skippedStepIds: string[];
  confirmedRiskAck: boolean;
  versionUpdatedNotice?: string;
  startedAt: string;
  updatedAt: string;
  completedAt?: string;
}

export interface ActiveTroubleshootingSession {
  troubleshootingId: string;
  title: string;
  currentQuestionIndex: number;
  selectedAnswers: Array<{
    questionId: string;
    optionId: string;
    optionLabel: string;
    causeSummary: string;
    fixStepIds: string[];
  }>;
  phase: 'diagnosing' | 'fixing' | 'verifying' | 'resolved' | 'escalated';
  startedAt: string;
  updatedAt: string;
}

export interface MessageChoice {
  id: string;
  label: string;
  type:
    | 'select_role'
    | 'start_guide'
    | 'start_troubleshooting'
    | 'ask_question'
    | 'create_todo'
    | 'answer_diagnostic'
    | 'verify_resolved'
    | 'confirm_risk'
    | 'open_report'
    | 'resume_guide';
  payload?: string;
}

export type HelpMessageKind =
  | 'greeting'
  | 'role_prompt'
  | 'role_confirmed'
  | 'faq_answer'
  | 'clarification'
  | 'guide_step'
  | 'guide_paused'
  | 'guide_completed'
  | 'troubleshooting_question'
  | 'troubleshooting_fix'
  | 'warning'
  | 'todo_created'
  | 'ai_reply'
  | 'fallback';

export interface HelpMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  kind?: HelpMessageKind;
  category?: HelpCategoryId;
  actions?: AssistantSuggestedAction[];
  followUpQuestions?: string[];
  choices?: MessageChoice[];
  guideId?: string;
  stepId?: string;
  troubleshootingId?: string;
  checklistItemIds?: string[];
}

export interface HelpConversation {
  id: string;
  title: string;
  roleContext: ConversationalRoleFocus;
  authRoleAtCreation: AssistantRole;
  createdAt: string;
  updatedAt: string;
  messages: HelpMessage[];
  activeGuide: ActiveGuideSession | null;
  activeTroubleshooting: ActiveTroubleshootingSession | null;
  linkedTodoIds: string[];
  lastCategory?: HelpCategoryId;
  pendingRiskAction?: {
    actionType: 'start_guide' | 'advance_step';
    guideId: string;
    stepId?: string;
    warningText: string;
  } | null;
}

export interface TodoItem {
  id: string;
  title: string;
  category: HelpCategoryId;
  status: TodoStatus;
  priority: TodoPriority;
  guideId?: string;
  guideVersion?: number;
  conversationId?: string;
  checklist: ChecklistItemState[];
  userNote: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

export interface HelpAssistantStorageData {
  schemaVersion: number;
  accountKey: string;
  activeConversationId: string | null;
  conversations: HelpConversation[];
  todos: TodoItem[];
  lastKnownContextTab?: AssistantTabId;
}

export interface SanitizedIssueReport {
  generatedAt: string;
  appName: string;
  screen: AssistantContext['screen'];
  activeTab?: AssistantTabId;
  role: AssistantRole;
  roleFocus: ConversationalRoleFocus;
  schoolName?: string;
  selectedRombel?: string;
  selectedSemester?: '1' | '2';
  studentCount?: number;
  subjectCount?: number;
  activeGuideTitle?: string;
  activeGuideStep?: string;
  troubleshootingTitle?: string;
  diagnosticSummary: string[];
  checklistCompletionText?: string;
  escalationChecklist: string[];
  userSummary: string;
}
