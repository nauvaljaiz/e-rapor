import { isTabAllowedForContext, type AssistantContext } from '../assistantKnowledge';
import { deriveAutoConversationTitle } from './chatHistoryManager';
import { computeChecklistProgress } from './checklistEngine';
import {
  cancelGuideSession,
  createGuideSession,
  getCurrentGuideStep,
  getGuideProgress,
  goToNextGuideStep,
  goToPreviousGuideStep,
  markCurrentStepDoneAndAdvance,
  pauseGuideSession,
  resumeGuideSession,
  skipCurrentGuideStep,
  toggleGuideChecklistItem,
} from './guideEngine';
import { getGuideById } from './guidesCatalog';
import { filterAllowedActionsForContext, matchUserIntent } from './intentMatcher';
import {
  buildGreetingMessageContent,
  buildRoleSelectedReply,
  isFocusAllowedForAuthRole,
  resolveUserRoleContext,
} from './roleResolver';
import {
  createTodoFromGuide,
  syncTodoWithGuideSession,
  toggleTodoChecklistItem,
} from './todoManager';
import { getTroubleshootingById } from './troubleshootingCatalog';
import {
  answerDiagnosticQuestion,
  getRecommendedFixSteps,
  markTroubleshootingVerification,
  startTroubleshootingSession,
} from './troubleshootingEngine';
import {
  HELP_CATEGORY_LABELS,
  type ConversationalRoleFocus,
  type GuideDefinition,
  type HelpCategoryId,
  type HelpConversation,
  type HelpMessage,
  type MessageChoice,
  type TodoItem,
  type TroubleshootingDefinition,
} from './types';

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function createInitialConversation(
  context: AssistantContext,
  nowIso: string = new Date().toISOString(),
  customTitle?: string,
): HelpConversation {
  const resolution = resolveUserRoleContext(context);
  const initialFocus = resolution.defaultFocus;
  const greeting = buildGreetingMessageContent(context, resolution, initialFocus);

  const greetingMsg: HelpMessage = {
    id: makeId('msg'),
    role: 'assistant',
    content: greeting.content,
    createdAt: nowIso,
    kind: greeting.isRolePrompt ? 'role_prompt' : 'greeting',
    choices: greeting.choices,
  };

  return {
    id: makeId('conv'),
    title: customTitle || 'Sesi Bantuan Baru',
    roleContext: initialFocus,
    authRoleAtCreation: resolution.authRole,
    createdAt: nowIso,
    updatedAt: nowIso,
    messages: [greetingMsg],
    activeGuide: null,
    activeTroubleshooting: null,
    linkedTodoIds: [],
    pendingRiskAction: null,
  };
}

export function selectRoleFocusInConversation(
  conv: HelpConversation,
  requestedFocus: ConversationalRoleFocus,
  context: AssistantContext,
  nowIso: string = new Date().toISOString(),
): HelpConversation {
  const reply = buildRoleSelectedReply(requestedFocus, context.role, context.userName);
  const userLabel =
    requestedFocus === 'admin'
      ? 'Saya sebagai Admin Sekolah'
      : requestedFocus === 'wali_kelas'
        ? 'Saya sebagai Wali Kelas'
        : 'Saya sebagai Guru Mata Pelajaran';

  const userMsg: HelpMessage = {
    id: makeId('msg'),
    role: 'user',
    content: userLabel,
    createdAt: nowIso,
  };

  const assistantMsg: HelpMessage = {
    id: makeId('msg'),
    role: 'assistant',
    content: reply.content,
    createdAt: nowIso,
    kind: 'role_confirmed',
    choices: reply.choices,
  };

  return {
    ...conv,
    roleContext: reply.effectiveFocus,
    updatedAt: nowIso,
    messages: [...conv.messages, userMsg, assistantMsg],
  };
}

export function formatGuideStepMessage(
  guide: GuideDefinition,
  stepIndex: number,
  context: AssistantContext,
  versionNotice?: string,
): HelpMessage {
  const step = guide.steps[stepIndex];
  const actions =
    step.targetTab && isTabAllowedForContext(step.targetTab, context)
      ? [{ label: step.actionLabel || 'Buka Menu Terkait', targetTab: step.targetTab }]
      : undefined;

  const lines: string[] = [];
  if (versionNotice) {
    lines.push(`ℹ️ ${versionNotice}`);
  }
  lines.push(
    `**Panduan: ${guide.title}** — Langkah ${stepIndex + 1} dari ${guide.steps.length}: **${step.title}**`,
  );
  lines.push(step.instruction);
  if (step.uiLocation) {
    lines.push(`📍 **Lokasi di layar:** ${step.uiLocation}`);
  }
  if (step.tip) {
    lines.push(`💡 **Tips:** ${step.tip}`);
  }
  if (step.isDestructiveOrBulk && step.riskWarning) {
    lines.push(`⚠️ **Perhatian Penting:** ${step.riskWarning}`);
  }

  return {
    id: makeId('msg'),
    role: 'assistant',
    content: lines.join('\n\n'),
    createdAt: new Date().toISOString(),
    kind: 'guide_step',
    category: guide.category,
    guideId: guide.id,
    stepId: step.id,
    actions,
    checklistItemIds: step.checklist.map((c) => c.id),
  };
}

export function startGuideInConversation(params: {
  conv: HelpConversation;
  guideId: string;
  context: AssistantContext;
  todos: TodoItem[];
  nowIso?: string;
  existingChecklistMap?: Record<string, boolean>;
}): { conv: HelpConversation; blockedByPermission: boolean } {
  const nowIso = params.nowIso || new Date().toISOString();
  const guide = getGuideById(params.guideId);
  if (!guide) return { conv: params.conv, blockedByPermission: false };

  // Enforce permission strictly
  if (!guide.allowedRoles.includes(params.context.role)) {
    const blockedMsg: HelpMessage = {
      id: makeId('msg'),
      role: 'assistant',
      content:
        `Maaf Bapak/Ibu, panduan **${guide.title}** merupakan fitur khusus **Admin Sekolah**.\n\n` +
        `Akun yang sedang aktif login saat ini berstatus **${params.context.role === 'teacher' ? 'Guru' : 'Belum Login Admin'}**, sehingga akses ke halaman atau tindakan Admin dibatasi oleh sistem. Silakan hubungi Admin Sekolah untuk menjalankan pengaturan tersebut.`,
      createdAt: nowIso,
      kind: 'warning',
      category: guide.category,
    };
    return {
      conv: {
        ...params.conv,
        updatedAt: nowIso,
        messages: [...params.conv.messages, blockedMsg],
      },
      blockedByPermission: true,
    };
  }

  // Reuse linked checklist progress if an existing Todo already tracks this guide
  const existingTodo = params.todos.find(
    (t) => t.guideId === guide.id && t.status !== 'dibatalkan',
  );
  const existingMap =
    params.existingChecklistMap ||
    (existingTodo
      ? Object.fromEntries(existingTodo.checklist.map((c) => [c.id, c.done]))
      : undefined);

  const session = createGuideSession(guide, nowIso, existingMap);
  const stepMsg = formatGuideStepMessage(guide, 0, params.context);

  const introLines: string[] = [
    `Baik Bapak/Ibu, saya akan mendampingi langkah demi langkah untuk **${guide.title}** (perkiraan ${guide.estimatedMinutes} menit).`,
  ];
  if (guide.prerequisites.length > 0) {
    introLines.push(`**Persiapan awal:**\n${guide.prerequisites.map((p) => `- ${p}`).join('\n')}`);
  }
  if (guide.riskNotice) {
    introLines.push(`⚠️ **Catatan Risiko:** ${guide.riskNotice}`);
  }

  const introMsg: HelpMessage = {
    id: makeId('msg'),
    role: 'assistant',
    content: introLines.join('\n\n'),
    createdAt: nowIso,
    kind: 'guide_step',
    category: guide.category,
    guideId: guide.id,
    choices: existingTodo
      ? undefined
      : [
          {
            id: makeId('todo-opt'),
            label: 'Simpan panduan ini ke Daftar To-Do',
            type: 'create_todo',
            payload: guide.id,
          },
        ],
  };

  const shouldRenameTitle =
    params.conv.title === 'Sesi Bantuan Baru' || params.conv.title === 'Percakapan Baru';

  return {
    blockedByPermission: false,
    conv: {
      ...params.conv,
      title: shouldRenameTitle ? guide.title : params.conv.title,
      activeGuide: session,
      activeTroubleshooting: null,
      lastCategory: guide.category,
      updatedAt: nowIso,
      messages: [...params.conv.messages, introMsg, stepMsg],
    },
  };
}

export function startTroubleshootingInConversation(params: {
  conv: HelpConversation;
  troubleshootingId: string;
  context: AssistantContext;
  nowIso?: string;
}): HelpConversation {
  const nowIso = params.nowIso || new Date().toISOString();
  const ts = getTroubleshootingById(params.troubleshootingId);
  if (!ts) return params.conv;

  const session = startTroubleshootingSession(ts, nowIso);
  const firstQ = ts.diagnosticQuestions[0];

  const diagMsg: HelpMessage = {
    id: makeId('msg'),
    role: 'assistant',
    kind: 'troubleshooting_question',
    category: 'troubleshooting',
    troubleshootingId: ts.id,
    createdAt: nowIso,
    content:
      `Baik Bapak/Ibu, mari kita periksa bersama kendala **${ts.title}** agar cepat teratasi.\n\n` +
      `**Diagnosis 1:** ${firstQ ? firstQ.prompt : 'Mari ikuti langkah pemeriksaan berikut.'}`,
    choices: firstQ
      ? firstQ.options.map((opt) => ({
          id: `diag-${opt.id}`,
          label: opt.label,
          type: 'answer_diagnostic' as const,
          payload: opt.id,
        }))
      : undefined,
  };

  const shouldRenameTitle =
    params.conv.title === 'Sesi Bantuan Baru' || params.conv.title === 'Percakapan Baru';

  return {
    ...params.conv,
    title: shouldRenameTitle ? ts.title : params.conv.title,
    activeTroubleshooting: session,
    lastCategory: 'troubleshooting',
    updatedAt: nowIso,
    messages: [...params.conv.messages, diagMsg],
  };
}

export function handleDiagnosticOptionChoice(params: {
  conv: HelpConversation;
  optionId: string;
  context: AssistantContext;
  nowIso?: string;
}): HelpConversation {
  const nowIso = params.nowIso || new Date().toISOString();
  const activeTs = params.conv.activeTroubleshooting;
  if (!activeTs) return params.conv;
  const ts = getTroubleshootingById(activeTs.troubleshootingId);
  if (!ts) return params.conv;

  const result = answerDiagnosticQuestion(activeTs, ts, params.optionId, nowIso);
  const userChoiceMsg: HelpMessage = {
    id: makeId('msg'),
    role: 'user',
    content: result.matchedOption?.label || params.optionId,
    createdAt: nowIso,
  };

  if (result.nextQuestionPrompt) {
    const nextQ = ts.diagnosticQuestions[result.session.currentQuestionIndex];
    const nextQMsg: HelpMessage = {
      id: makeId('msg'),
      role: 'assistant',
      kind: 'troubleshooting_question',
      category: 'troubleshooting',
      troubleshootingId: ts.id,
      createdAt: nowIso,
      content: `**Diagnosis lanjutan:** ${result.nextQuestionPrompt}`,
      choices: nextQ.options.map((opt) => ({
        id: `diag-${opt.id}`,
        label: opt.label,
        type: 'answer_diagnostic',
        payload: opt.id,
      })),
    };
    return {
      ...params.conv,
      activeTroubleshooting: result.session,
      updatedAt: nowIso,
      messages: [...params.conv.messages, userChoiceMsg, nextQMsg],
    };
  }

  const fixSteps = result.recommendedFixSteps.length > 0
    ? result.recommendedFixSteps
    : getRecommendedFixSteps(ts, result.session.selectedAnswers);

  const actions = fixSteps
    .map((s) =>
      s.targetTab && isTabAllowedForContext(s.targetTab, params.context)
        ? { label: s.actionLabel || 'Buka Menu Terkait', targetTab: s.targetTab }
        : null,
    )
    .filter((a): a is { label: string; targetTab: NonNullable<typeof a>['targetTab'] } => a !== null)
    .filter((a, idx, arr) => arr.findIndex((x) => x.targetTab === a.targetTab) === idx);

  const numberedFixText = fixSteps
    .map(
      (s, idx) =>
        `${idx + 1}. **${s.title}**: ${s.instruction}${s.uiLocation ? ` _(Lokasi: ${s.uiLocation})_` : ''}`,
    )
    .join('\n');

  const fixMsg: HelpMessage = {
    id: makeId('msg'),
    role: 'assistant',
    kind: 'troubleshooting_fix',
    category: 'troubleshooting',
    troubleshootingId: ts.id,
    createdAt: nowIso,
    actions,
    content:
      `**Kemungkinan penyebab:** ${result.matchedOption?.causeSummary || ts.causes[0]}\n\n` +
      `**Langkah perbaikan yang dapat Bapak/Ibu lakukan sekarang:**\n${numberedFixText}\n\n` +
      `${ts.verificationPrompt}`,
    choices: [
      {
        id: makeId('verif-ok'),
        label: 'Ya, masalah sudah teratasi',
        type: 'verify_resolved',
        payload: 'resolved',
      },
      {
        id: makeId('verif-fail'),
        label: 'Belum teratasi, bantu eskalasi / lapor',
        type: 'verify_resolved',
        payload: 'unresolved',
      },
    ],
  };

  return {
    ...params.conv,
    activeTroubleshooting: result.session,
    updatedAt: nowIso,
    messages: [...params.conv.messages, userChoiceMsg, fixMsg],
  };
}

export function handleTroubleshootingVerificationChoice(params: {
  conv: HelpConversation;
  resolved: boolean;
  nowIso?: string;
}): HelpConversation {
  const nowIso = params.nowIso || new Date().toISOString();
  const activeTs = params.conv.activeTroubleshooting;
  if (!activeTs) return params.conv;
  const ts = getTroubleshootingById(activeTs.troubleshootingId);
  if (!ts) return params.conv;

  const updatedSession = markTroubleshootingVerification(activeTs, params.resolved, nowIso);
  const userMsg: HelpMessage = {
    id: makeId('msg'),
    role: 'user',
    content: params.resolved ? 'Ya, masalah sudah teratasi' : 'Belum teratasi',
    createdAt: nowIso,
  };

  const assistantMsg: HelpMessage = params.resolved
    ? {
        id: makeId('msg'),
        role: 'assistant',
        kind: 'guide_completed',
        category: 'troubleshooting',
        troubleshootingId: ts.id,
        createdAt: nowIso,
        content:
          `Alhamdulillah, senang sekali mendengarnya Bapak/Ibu! Masalah **${ts.title}** sudah teratasi.\n\n` +
          `Jika Bapak/Ibu ingin melanjutkan panduan pekerjaan sebelumnya atau bertanya hal lain, silakan langsung tulis atau pilih dari riwayat panduan.`,
        choices:
          params.conv.activeGuide && params.conv.activeGuide.status === 'paused'
            ? [
                {
                  id: makeId('resume-after-ts'),
                  label: `Lanjutkan panduan "${params.conv.activeGuide.title}"`,
                  type: 'resume_guide',
                  payload: params.conv.activeGuide.guideId,
                },
              ]
            : undefined,
      }
    : {
        id: makeId('msg'),
        role: 'assistant',
        kind: 'warning',
        category: 'troubleshooting',
        troubleshootingId: ts.id,
        createdAt: nowIso,
        content:
          `Baik Bapak/Ibu, tidak apa-apa jika belum teratasi. Agar Admin Sekolah atau tim teknis bisa menindaklanjuti lebih cepat, hal yang perlu diperiksa:\n` +
          `${ts.escalationChecklist.map((c, idx) => `${idx + 1}. ${c}`).join('\n')}\n\n` +
          `Bapak/Ibu dapat menekan tombol **Laporkan masalah ini** di bawah untuk menyalin ringkasan kendala tanpa menyertakan kata sandi maupun data pribadi siswa.`,
        choices: [
          {
            id: makeId('open-report'),
            label: 'Laporkan masalah ini',
            type: 'open_report',
            payload: ts.id,
          },
        ],
      };

  return {
    ...params.conv,
    activeTroubleshooting: updatedSession,
    updatedAt: nowIso,
    messages: [...params.conv.messages, userMsg, assistantMsg],
  };
}

export function processUserMessageInConversation(params: {
  conv: HelpConversation;
  userText: string;
  context: AssistantContext;
  todos: TodoItem[];
  nowIso?: string;
}): {
  conv: HelpConversation;
  todos: TodoItem[];
  shouldSuggestAiFallback: boolean;
} {
  const nowIso = params.nowIso || new Date().toISOString();
  const cleanText = params.userText.trim();
  if (!cleanText) {
    return { conv: params.conv, todos: params.todos, shouldSuggestAiFallback: false };
  }

  const userMsg: HelpMessage = {
    id: makeId('msg'),
    role: 'user',
    content: cleanText,
    createdAt: nowIso,
  };

  let workingConv: HelpConversation = {
    ...params.conv,
    title:
      params.conv.title === 'Sesi Bantuan Baru' || params.conv.title === 'Percakapan Baru'
        ? deriveAutoConversationTitle(cleanText)
        : params.conv.title,
    updatedAt: nowIso,
    messages: [...params.conv.messages, userMsg],
  };
  let workingTodos = params.todos;

  const intent = matchUserIntent({
    query: cleanText,
    context: params.context,
    roleFocus: workingConv.roleContext,
    activeGuide: workingConv.activeGuide,
    activeTroubleshooting: workingConv.activeTroubleshooting,
  });

  if (intent.kind === 'role_switch_request') {
    const reply = buildRoleSelectedReply(
      intent.requestedFocus,
      params.context.role,
      params.context.userName,
    );
    const botMsg: HelpMessage = {
      id: makeId('msg'),
      role: 'assistant',
      kind: 'role_confirmed',
      createdAt: nowIso,
      content: reply.content,
      choices: reply.choices,
    };
    return {
      conv: {
        ...workingConv,
        roleContext: reply.effectiveFocus,
        messages: [...workingConv.messages, botMsg],
      },
      todos: workingTodos,
      shouldSuggestAiFallback: false,
    };
  }

  if (intent.kind === 'command_create_todo') {
    const activeGuideDef = workingConv.activeGuide
      ? getGuideById(workingConv.activeGuide.guideId)
      : undefined;
    if (!activeGuideDef) {
      const botMsg: HelpMessage = {
        id: makeId('msg'),
        role: 'assistant',
        kind: 'fallback',
        createdAt: nowIso,
        content:
          'Untuk menyimpan daftar To-Do otomatis lengkap dengan checklist-nya, silakan pilih atau mulai salah satu panduan pekerjaan terlebih dahulu (misalnya Mengisi Nilai, Atur Mapel, Rapor PDF, atau Impor Siswa).',
      };
      return {
        conv: { ...workingConv, messages: [...workingConv.messages, botMsg] },
        todos: workingTodos,
        shouldSuggestAiFallback: false,
      };
    }

    const existing = workingTodos.find(
      (t) => t.guideId === activeGuideDef.id && t.status !== 'dibatalkan',
    );
    if (existing) {
      const synced = syncTodoWithGuideSession(
        existing,
        workingConv.activeGuide!,
        activeGuideDef,
        nowIso,
      );
      workingTodos = workingTodos.map((t) => (t.id === existing.id ? synced : t));
      const botMsg: HelpMessage = {
        id: makeId('msg'),
        role: 'assistant',
        kind: 'todo_created',
        createdAt: nowIso,
        content: `Daftar To-Do untuk **${activeGuideDef.title}** sudah tersedia dan progres checklist-nya baru saja disinkronkan.`,
      };
      return {
        conv: { ...workingConv, messages: [...workingConv.messages, botMsg] },
        todos: workingTodos,
        shouldSuggestAiFallback: false,
      };
    }

    const newTodo = createTodoFromGuide({
      guide: activeGuideDef,
      guideSession: workingConv.activeGuide,
      conversationId: workingConv.id,
      nowIso,
    });
    workingTodos = [newTodo, ...workingTodos];
    const botMsg: HelpMessage = {
      id: makeId('msg'),
      role: 'assistant',
      kind: 'todo_created',
      createdAt: nowIso,
      content:
        `Siap Bapak/Ibu! Pekerjaan **${newTodo.title}** lengkap dengan ${newTodo.checklist.length} butir checklist sudah disimpan ke **Daftar To-Do**.\n\n` +
        `Bapak/Ibu bisa mencentang checklist kapan saja dari tab To-Do maupun dari percakapan ini.`,
    };
    return {
      conv: {
        ...workingConv,
        linkedTodoIds: [...workingConv.linkedTodoIds, newTodo.id],
        messages: [...workingConv.messages, botMsg],
      },
      todos: workingTodos,
      shouldSuggestAiFallback: false,
    };
  }

  if (
    workingConv.activeGuide &&
    (intent.kind === 'command_guide_next' ||
      intent.kind === 'command_guide_prev' ||
      intent.kind === 'command_guide_pause' ||
      intent.kind === 'command_guide_cancel' ||
      intent.kind === 'command_guide_resume')
  ) {
    const guideDef = getGuideById(workingConv.activeGuide.guideId);
    if (guideDef) {
      if (intent.kind === 'command_guide_pause') {
        const paused = pauseGuideSession(workingConv.activeGuide, nowIso);
        const progress = getGuideProgress(paused, guideDef);
        const botMsg: HelpMessage = {
          id: makeId('msg'),
          role: 'assistant',
          kind: 'guide_paused',
          guideId: guideDef.id,
          createdAt: nowIso,
          content:
            `Baik Bapak/Ibu, panduan **${guideDef.title}** dijeda sementara. Progres checklist Bapak/Ibu (${progress.done}/${progress.total} selesai) tetap tersimpan aman dan bisa dilanjutkan kapan saja.`,
          choices: [
            {
              id: makeId('res-btn'),
              label: 'Lanjutkan panduan ini',
              type: 'resume_guide',
              payload: guideDef.id,
            },
            {
              id: makeId('todo-btn'),
              label: 'Simpan ke Daftar To-Do',
              type: 'create_todo',
              payload: guideDef.id,
            },
          ],
        };
        return {
          conv: {
            ...workingConv,
            activeGuide: paused,
            messages: [...workingConv.messages, botMsg],
          },
          todos: workingTodos,
          shouldSuggestAiFallback: false,
        };
      }

      if (intent.kind === 'command_guide_cancel') {
        const cancelled = cancelGuideSession(workingConv.activeGuide, nowIso);
        const botMsg: HelpMessage = {
          id: makeId('msg'),
          role: 'assistant',
          kind: 'guide_paused',
          createdAt: nowIso,
          content: `Baik Bapak/Ibu, sesi panduan **${guideDef.title}** telah diakhiri. Silakan beri tahu bila ada hal lain yang ingin dibantu.`,
        };
        return {
          conv: {
            ...workingConv,
            activeGuide: cancelled,
            messages: [...workingConv.messages, botMsg],
          },
          todos: workingTodos,
          shouldSuggestAiFallback: false,
        };
      }

      if (intent.kind === 'command_guide_resume') {
        const resumed = resumeGuideSession(workingConv.activeGuide, nowIso);
        const stepMsg = formatGuideStepMessage(
          guideDef,
          resumed.currentStepIndex,
          params.context,
        );
        return {
          conv: {
            ...workingConv,
            activeGuide: resumed,
            messages: [...workingConv.messages, stepMsg],
          },
          todos: workingTodos,
          shouldSuggestAiFallback: false,
        };
      }

      if (intent.kind === 'command_guide_prev') {
        const prev = goToPreviousGuideStep(workingConv.activeGuide, nowIso);
        const stepMsg = formatGuideStepMessage(guideDef, prev.currentStepIndex, params.context);
        return {
          conv: {
            ...workingConv,
            activeGuide: prev,
            messages: [...workingConv.messages, stepMsg],
          },
          todos: workingTodos,
          shouldSuggestAiFallback: false,
        };
      }

      if (intent.kind === 'command_guide_next') {
        const res = goToNextGuideStep(workingConv.activeGuide, guideDef, nowIso);
        if (res.blockedReason) {
          const botMsg: HelpMessage = {
            id: makeId('msg'),
            role: 'assistant',
            kind: 'warning',
            guideId: guideDef.id,
            createdAt: nowIso,
            content: res.blockedReason,
          };
          return {
            conv: { ...workingConv, messages: [...workingConv.messages, botMsg] },
            todos: workingTodos,
            shouldSuggestAiFallback: false,
          };
        }
        const nextMsg = res.completedNow
          ? {
              id: makeId('msg'),
              role: 'assistant' as const,
              kind: 'guide_completed' as const,
              guideId: guideDef.id,
              createdAt: nowIso,
              content: `✅ **Panduan Selesai!**\n\n${guideDef.completionMessage}`,
            }
          : formatGuideStepMessage(guideDef, res.session.currentStepIndex, params.context);
        workingTodos = workingTodos.map((t) =>
          syncTodoWithGuideSession(t, res.session, guideDef, nowIso),
        );
        return {
          conv: {
            ...workingConv,
            activeGuide: res.session,
            messages: [...workingConv.messages, nextMsg],
          },
          todos: workingTodos,
          shouldSuggestAiFallback: false,
        };
      }
    }
  }

  // Handle troubleshooting intent
  if (intent.kind === 'troubleshooting_match') {
    const convWithTs = startTroubleshootingInConversation({
      conv: workingConv,
      troubleshootingId: intent.troubleshooting.id,
      context: params.context,
      nowIso,
    });
    return {
      conv: convWithTs,
      todos: workingTodos,
      shouldSuggestAiFallback: false,
    };
  }

  // Handle guide match
  if (intent.kind === 'guide_match') {
    const started = startGuideInConversation({
      conv: workingConv,
      guideId: intent.guide.id,
      context: params.context,
      todos: workingTodos,
      nowIso,
    });
    return {
      conv: started.conv,
      todos: workingTodos,
      shouldSuggestAiFallback: false,
    };
  }

  // Handle FAQ match (preserve existing knowledge, offer guide + checklist + To-Do)
  if (intent.kind === 'faq_match') {
    const faq = intent.faq;
    if (!faq.allowedRoles.includes(params.context.role)) {
      const restrictedMsg: HelpMessage = {
        id: makeId('msg'),
        role: 'assistant',
        kind: 'warning',
        category: faq.category,
        createdAt: nowIso,
        content:
          `Informasi **${faq.title}** berkaitan dengan menu khusus **Admin Sekolah**.\n\n` +
          `${faq.shortAnswer}\n\n` +
          `Karena Bapak/Ibu saat ini login sebagai **Guru**, menu Admin tersebut dikunci oleh sistem hak akses aplikasi.`,
      };
      return {
        conv: { ...workingConv, messages: [...workingConv.messages, restrictedMsg] },
        todos: workingTodos,
        shouldSuggestAiFallback: false,
      };
    }

    const lines: string[] = [faq.shortAnswer];
    if (faq.steps && faq.steps.length > 0) {
      lines.push(faq.steps.map((s, idx) => `${idx + 1}. ${s}`).join('\n'));
    }

    const choices: MessageChoice[] = [];
    if (faq.relatedGuideId) {
      const g = getGuideById(faq.relatedGuideId);
      if (g && g.allowedRoles.includes(params.context.role)) {
        choices.push({
          id: makeId('start-g'),
          label: `Bimbing bertahap: ${g.title}`,
          type: 'start_guide',
          payload: g.id,
        });
      }
    }
    if (faq.relatedTroubleshootingId) {
      choices.push({
        id: makeId('start-ts'),
        label: 'Alami kendala? Buka Troubleshooting',
        type: 'start_troubleshooting',
        payload: faq.relatedTroubleshootingId,
      });
    }

    const botMsg: HelpMessage = {
      id: makeId('msg'),
      role: 'assistant',
      kind: 'faq_answer',
      category: faq.category,
      createdAt: nowIso,
      content: lines.join('\n\n'),
      actions: filterAllowedActionsForContext(faq, params.context),
      followUpQuestions: faq.followUpQuestions,
      choices,
    };
    return {
      conv: {
        ...workingConv,
        lastCategory: faq.category,
        messages: [...workingConv.messages, botMsg],
      },
      todos: workingTodos,
      shouldSuggestAiFallback: false,
    };
  }

  // Handle clarification when ambiguous
  if (intent.kind === 'clarification') {
    const choices: MessageChoice[] = intent.candidates.map((c) => ({
      id: makeId('clarify'),
      label: c.label,
      type:
        c.type === 'troubleshooting'
          ? 'start_troubleshooting'
          : c.type === 'guide'
            ? 'start_guide'
            : 'ask_question',
      payload: c.type === 'faq' ? c.label : c.id,
    }));

    const botMsg: HelpMessage = {
      id: makeId('msg'),
      role: 'assistant',
      kind: 'clarification',
      createdAt: nowIso,
      content:
        'Agar saya bisa mendampingi dengan tepat dan tidak salah tebak, maksud Bapak/Ibu lebih dekat ke yang mana?',
      choices,
    };
    return {
      conv: { ...workingConv, messages: [...workingConv.messages, botMsg] },
      todos: workingTodos,
      shouldSuggestAiFallback: false,
    };
  }

  if (
    intent.kind === 'command_guide_next' ||
    intent.kind === 'command_guide_prev' ||
    intent.kind === 'command_guide_pause' ||
    intent.kind === 'command_guide_cancel' ||
    intent.kind === 'command_guide_resume'
  ) {
    const noGuideMsg: HelpMessage = {
      id: makeId('msg'),
      role: 'assistant',
      kind: 'fallback',
      createdAt: nowIso,
      content:
        'Saat ini belum ada panduan bertahap yang sedang aktif pada percakapan ini. Silakan pilih salah satu panduan pekerjaan terlebih dahulu agar saya bisa mendampingi langkah demi langkah.',
      choices: [
        {
          id: makeId('ng-input'),
          label: 'Panduan Mengisi & Simpan Nilai',
          type: 'start_guide',
          payload: 'guide-guru-input-nilai',
        },
        {
          id: makeId('ng-rapor'),
          label: 'Panduan Catatan & Cetak Rapor PDF',
          type: 'start_guide',
          payload: 'guide-wali-rapor',
        },
      ],
    };
    return {
      conv: { ...workingConv, messages: [...workingConv.messages, noGuideMsg] },
      todos: workingTodos,
      shouldSuggestAiFallback: false,
    };
  }

  // Honest fallback (never hallucinate nonexistent features)
  const categoryIds: HelpCategoryId[] =
    intent.kind === 'out_of_scope_unknown'
      ? intent.suggestedCategories
      : ['penggunaan', 'troubleshooting'];
  const categoryLabels = categoryIds
    .map((id) => `- **${HELP_CATEGORY_LABELS[id]}**`)
    .join('\n');

  const fallbackMsg: HelpMessage = {
    id: makeId('msg'),
    role: 'assistant',
    kind: 'fallback',
    createdAt: nowIso,
    content:
      `Mohon maaf Bapak/Ibu, saya ingin menjawab dengan jujur: panduan atau fitur yang persis seperti itu **belum tersedia** (atau belum tercakup di daftar fitur aplikasi e-Rapor SD saat ini).\n\n` +
      `Sebagai informasi, aplikasi saat ini belum memiliki fitur kirim WhatsApp otomatis, ekspor Word (.docx), maupun sinkronisasi langsung ke Dapodik/server pusat. Untuk dokumen nilai, tersedia ekspor **Excel (.xlsx)** dan cetak/unduh **Rapor PDF**.\n\n` +
      `Kategori bantuan paling relevan yang bisa saya dampingi saat ini:\n${categoryLabels}\n\n` +
      `Bapak/Ibu bisa ceritakan sedikit lebih detail apa yang muncul di layar, atau laporkan kendala ini.`,
    choices: [
      {
        id: makeId('fb-input'),
        label: 'Panduan Mengisi & Simpan Nilai',
        type: 'start_guide',
        payload: 'guide-guru-input-nilai',
      },
      {
        id: makeId('fb-rapor'),
        label: 'Panduan Catatan & Cetak Rapor PDF',
        type: 'start_guide',
        payload: 'guide-wali-rapor',
      },
      {
        id: makeId('fb-report'),
        label: 'Laporkan masalah ini',
        type: 'open_report',
        payload: 'general',
      },
    ],
  };

  return {
    conv: { ...workingConv, messages: [...workingConv.messages, fallbackMsg] },
    todos: workingTodos,
    shouldSuggestAiFallback: true,
  };
}

export function applyGuideChecklistToggle(params: {
  conv: HelpConversation;
  todos: TodoItem[];
  itemId: string;
  nowIso?: string;
}): { conv: HelpConversation; todos: TodoItem[] } {
  const nowIso = params.nowIso || new Date().toISOString();
  if (!params.conv.activeGuide) {
    return { conv: params.conv, todos: params.todos };
  }
  const guide = getGuideById(params.conv.activeGuide.guideId);
  const nextSession = toggleGuideChecklistItem(params.conv.activeGuide, params.itemId, undefined, nowIso);
  const nextTodos = guide
    ? params.todos.map((t) => syncTodoWithGuideSession(t, nextSession, guide, nowIso))
    : params.todos;

  return {
    conv: {
      ...params.conv,
      activeGuide: nextSession,
      updatedAt: nowIso,
    },
    todos: nextTodos,
  };
}

export function applyTodoChecklistToggle(params: {
  convList: HelpConversation[];
  todos: TodoItem[];
  todoId: string;
  itemId: string;
  nowIso?: string;
}): { convList: HelpConversation[]; todos: TodoItem[] } {
  const nowIso = params.nowIso || new Date().toISOString();
  let changedTodo: TodoItem | undefined;

  const nextTodos = params.todos.map((t) => {
    if (t.id !== params.todoId) return t;
    const updated = toggleTodoChecklistItem(t, params.itemId, undefined, nowIso);
    changedTodo = updated;
    return updated;
  });

  if (!changedTodo || !changedTodo.guideId) {
    return { convList: params.convList, todos: nextTodos };
  }

  const targetTodo = changedTodo;
  const newMap = Object.fromEntries(targetTodo.checklist.map((c) => [c.id, c.done]));
  const progress = computeChecklistProgress(targetTodo.checklist);

  const nextConvList = params.convList.map((c) => {
    if (!c.activeGuide || c.activeGuide.guideId !== targetTodo.guideId) return c;
    return {
      ...c,
      activeGuide: {
        ...c.activeGuide,
        checklistState: { ...c.activeGuide.checklistState, ...newMap },
        status:
          progress.total > 0 && progress.allDone
            ? ('completed' as const)
            : c.activeGuide.status === 'completed'
              ? ('active' as const)
              : c.activeGuide.status,
        updatedAt: nowIso,
      },
      updatedAt: nowIso,
    };
  });

  return { convList: nextConvList, todos: nextTodos };
}

export function advanceGuideStepAction(params: {
  conv: HelpConversation;
  todos: TodoItem[];
  action: 'next_mark_done' | 'next_only' | 'prev' | 'skip' | 'pause' | 'resume' | 'cancel';
  context: AssistantContext;
  acknowledgeRisk?: boolean;
  nowIso?: string;
}): {
  conv: HelpConversation;
  todos: TodoItem[];
  warningMessage?: string;
  requiresRiskConfirmation?: { stepId: string; warningText: string };
} {
  const nowIso = params.nowIso || new Date().toISOString();
  const active = params.conv.activeGuide;
  if (!active) return { conv: params.conv, todos: params.todos };
  const guide = getGuideById(active.guideId);
  if (!guide) return { conv: params.conv, todos: params.todos };

  let nextSession = active;
  let extraMsg: HelpMessage | null = null;

  if (params.action === 'prev') {
    nextSession = goToPreviousGuideStep(active, nowIso);
    extraMsg = formatGuideStepMessage(guide, nextSession.currentStepIndex, params.context);
  } else if (params.action === 'pause') {
    nextSession = pauseGuideSession(active, nowIso);
    const prog = getGuideProgress(nextSession, guide);
    extraMsg = {
      id: makeId('msg'),
      role: 'assistant',
      kind: 'guide_paused',
      guideId: guide.id,
      createdAt: nowIso,
      content: `Panduan **${guide.title}** dijeda di Langkah ${nextSession.currentStepIndex + 1} (${prog.done}/${prog.total} checklist selesai). Bapak/Ibu dapat melanjutkannya kapan saja.`,
    };
  } else if (params.action === 'resume') {
    nextSession = resumeGuideSession(active, nowIso);
    extraMsg = formatGuideStepMessage(guide, nextSession.currentStepIndex, params.context);
  } else if (params.action === 'cancel') {
    nextSession = cancelGuideSession(active, nowIso);
    extraMsg = {
      id: makeId('msg'),
      role: 'assistant',
      kind: 'guide_paused',
      createdAt: nowIso,
      content: `Panduan **${guide.title}** telah diakhiri.`,
    };
  } else if (params.action === 'skip') {
    const res = skipCurrentGuideStep(active, guide, nowIso);
    if (res.blockedReason) {
      return {
        conv: params.conv,
        todos: params.todos,
        warningMessage: res.blockedReason,
      };
    }
    nextSession = res.session;
    extraMsg = formatGuideStepMessage(guide, nextSession.currentStepIndex, params.context);
  } else if (params.action === 'next_only') {
    const res = goToNextGuideStep(active, guide, nowIso);
    if (res.blockedReason) {
      return {
        conv: params.conv,
        todos: params.todos,
        warningMessage: res.blockedReason,
      };
    }
    nextSession = res.session;
    extraMsg = res.completedNow
      ? {
          id: makeId('msg'),
          role: 'assistant',
          kind: 'guide_completed',
          guideId: guide.id,
          createdAt: nowIso,
          content: `✅ **Panduan Selesai!**\n\n${guide.completionMessage}`,
        }
      : formatGuideStepMessage(guide, nextSession.currentStepIndex, params.context);
  } else {
    const res = markCurrentStepDoneAndAdvance(
      active,
      guide,
      nowIso,
      Boolean(params.acknowledgeRisk),
    );
    if (res.requiresRiskConfirmation) {
      return {
        conv: {
          ...params.conv,
          pendingRiskAction: {
            actionType: 'advance_step',
            guideId: guide.id,
            stepId: res.requiresRiskConfirmation.stepId,
            warningText: res.requiresRiskConfirmation.warningText,
          },
        },
        todos: params.todos,
        requiresRiskConfirmation: res.requiresRiskConfirmation,
      };
    }
    nextSession = res.session;
    extraMsg = res.completedNow
      ? {
          id: makeId('msg'),
          role: 'assistant',
          kind: 'guide_completed',
          guideId: guide.id,
          createdAt: nowIso,
          content: `✅ **Panduan Selesai!**\n\n${guide.completionMessage}`,
        }
      : formatGuideStepMessage(guide, nextSession.currentStepIndex, params.context);
  }

  const nextTodos = params.todos.map((t) =>
    syncTodoWithGuideSession(t, nextSession, guide, nowIso),
  );

  return {
    conv: {
      ...params.conv,
      activeGuide: nextSession,
      pendingRiskAction: null,
      updatedAt: nowIso,
      messages: extraMsg ? [...params.conv.messages, extraMsg] : params.conv.messages,
    },
    todos: nextTodos,
  };
}

export { getCurrentGuideStep, isFocusAllowedForAuthRole };
