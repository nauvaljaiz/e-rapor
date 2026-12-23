import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUp,
  ArrowUpRight,
  BookOpenCheck,
  ChevronDown,
  ChevronUp,
  History,
  ListTodo,
  Maximize2,
  MessageCircleQuestion,
  Minimize2,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { EASE_SMOOTH, subTabVariants, TAB_INDICATOR_SPRING } from '../../shared/components/MotionPrimitives';
import {
  isTabAllowedForContext,
  stripMarkdownForSpeech,
  TAB_LABELS,
  type AssistantContext,
  type AssistantTabId,
} from '../../utils/assistantKnowledge';
import { getStaticAssistantResponse } from '../../utils/assistantStatic';
import { notifyWarning } from '../../utils/notifications';
import {
  advanceGuideStepAction,
  applyGuideChecklistToggle,
  applyTodoChecklistToggle,
  createInitialConversation,
  formatGuideStepMessage,
  handleDiagnosticOptionChoice,
  handleTroubleshootingVerificationChoice,
  processUserMessageInConversation,
  selectRoleFocusInConversation,
  startGuideInConversation,
  startTroubleshootingInConversation,
} from '../../utils/interactiveHelp/assistantOrchestrator';
import {
  deleteSingleConversation,
  reconcileConversationsWithCatalog,
  renameConversation,
} from '../../utils/interactiveHelp/chatHistoryManager';
import { jumpToGuideStep } from '../../utils/interactiveHelp/guideEngine';
import { getGuideById } from '../../utils/interactiveHelp/guidesCatalog';
import {
  loadHelpAssistantStorage,
  saveHelpAssistantStorage,
} from '../../utils/interactiveHelp/localStorageRepository';
import {
  createTodoFromGuide,
  syncTodoWithGuideSession,
  updateTodoNote,
  updateTodoPriority,
  updateTodoStatus,
} from '../../utils/interactiveHelp/todoManager';
import { getTroubleshootingById } from '../../utils/interactiveHelp/troubleshootingCatalog';
import type {
  ConversationalRoleFocus,
  HelpAssistantStorageData,
  HelpConversation,
  HelpMessage,
  MessageChoice,
  TodoItem,
  TodoPriority,
  TodoStatus,
} from '../../utils/interactiveHelp/types';
import { AssistantMessageMarkdown } from './panels/AssistantMessageMarkdown';
import { GuideStepPanel } from './panels/GuideStepPanel';
import { HistorySidebarPanel } from './panels/HistorySidebarPanel';
import { IssueReportCard } from './panels/IssueReportCard';
import { TodoDashboardPanel } from './panels/TodoDashboardPanel';

interface TeacherAssistantChatProps {
  context: AssistantContext;
  onNavigateTab?: (tab: AssistantTabId) => void;
}

const LARGE_TEXT_STORAGE_KEY = 'erapor_assistant_large_text';

function loadLargeTextPref(): boolean {
  try {
    return localStorage.getItem(LARGE_TEXT_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function saveLargeTextPref(enabled: boolean): void {
  try {
    localStorage.setItem(LARGE_TEXT_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage failures
  }
}

function initializeStorageForContext(context: AssistantContext): {
  storage: HelpAssistantStorageData;
  corruptedRecovered: boolean;
  storageUnavailable: boolean;
} {
  const loaded = loadHelpAssistantStorage(context.userId);
  const reconciled = reconcileConversationsWithCatalog(loaded.data.conversations);

  if (reconciled.length === 0) {
    const firstConv = createInitialConversation(context);
    const initial: HelpAssistantStorageData = {
      ...loaded.data,
      activeConversationId: firstConv.id,
      conversations: [firstConv],
    };
    saveHelpAssistantStorage(context.userId, initial);
    return {
      storage: initial,
      corruptedRecovered: loaded.corruptedRecovered,
      storageUnavailable: loaded.storageUnavailable,
    };
  }

  const nextData: HelpAssistantStorageData = {
    ...loaded.data,
    conversations: reconciled,
    activeConversationId:
      loaded.data.activeConversationId &&
      reconciled.some((c) => c.id === loaded.data.activeConversationId)
        ? loaded.data.activeConversationId
        : reconciled[0].id,
  };
  return {
    storage: nextData,
    corruptedRecovered: loaded.corruptedRecovered,
    storageUnavailable: loaded.storageUnavailable,
  };
}

export const TeacherAssistantChat: React.FC<TeacherAssistantChatProps> = ({
  context,
  onNavigateTab,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [compactMode, setCompactMode] = useState(true);
  const [mobilePane, setMobilePane] = useState<'history' | 'chat'>('chat');
  const [mainMode, setMainMode] = useState<'chat' | 'todo'>('chat');
  const [reportOpen, setReportOpen] = useState(false);
  const [largeText, setLargeText] = useState<boolean>(() => loadLargeTextPref());

  const [storageState, setStorageState] = useState<HelpAssistantStorageData>(
    () => initializeStorageForContext(context).storage,
  );
  const [storageNotice, setStorageNotice] = useState<string | null>(null);
  const [guideWarning, setGuideWarning] = useState<string | null>(null);
  const [guideExpanded, setGuideExpanded] = useState(false);

  const [inputValue, setInputValue] = useState('');
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);

  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const loadedUserIdRef = useRef<string | undefined>(context.userId);

  const speechSupported =
    typeof window !== 'undefined' && typeof window.speechSynthesis !== 'undefined';

  // Account-isolated reload whenever userId changes (guest <-> teacher <-> admin)
  useEffect(() => {
    if (loadedUserIdRef.current !== context.userId) {
      loadedUserIdRef.current = context.userId;
      const init = initializeStorageForContext(context);
      setStorageState(init.storage);
      setMainMode('chat');
      setGuideWarning(null);
      if (init.corruptedRecovered) {
        const msg = 'Sebagian riwayat lokal sempat rusak dan sudah dipulihkan dengan aman.';
        setStorageNotice(msg);
        notifyWarning(msg);
      } else if (init.storageUnavailable) {
        const msg = 'Penyimpanan lokal peramban terbatas; sesi hanya bertahan di halaman ini.';
        setStorageNotice(msg);
        notifyWarning(msg);
      } else {
        setStorageNotice(null);
      }
    }
  }, [context]);

  // Persist every storageState update atomically to account-isolated key
  useEffect(() => {
    saveHelpAssistantStorage(context.userId, storageState);
  }, [context.userId, storageState]);

  const activeConversation = useMemo<HelpConversation>(() => {
    const found = storageState.conversations.find(
      (c) => c.id === storageState.activeConversationId,
    );
    return found || storageState.conversations[0] || createInitialConversation(context);
  }, [storageState.conversations, storageState.activeConversationId, context]);

  const activeGuideDef = useMemo(() => {
    if (!activeConversation.activeGuide) return null;
    return getGuideById(activeConversation.activeGuide.guideId) || null;
  }, [activeConversation.activeGuide]);

  const activeTroubleshootingDef = useMemo(() => {
    if (!activeConversation.activeTroubleshooting) return null;
    return getTroubleshootingById(activeConversation.activeTroubleshooting.troubleshootingId) || null;
  }, [activeConversation.activeTroubleshooting]);

  const linkedTodo = useMemo(() => {
    if (!activeConversation.activeGuide) return null;
    return (
      storageState.todos.find(
        (t) =>
          t.guideId === activeConversation.activeGuide?.guideId &&
          t.status !== 'dibatalkan',
      ) || null
    );
  }, [storageState.todos, activeConversation.activeGuide]);

  const unfinishedGuidesCount = useMemo(
    () =>
      storageState.conversations.filter(
        (c) =>
          c.activeGuide &&
          (c.activeGuide.status === 'active' || c.activeGuide.status === 'paused'),
      ).length,
    [storageState.conversations],
  );

  const openTodosCount = useMemo(
    () =>
      storageState.todos.filter((t) => t.status !== 'selesai' && t.status !== 'dibatalkan')
        .length,
    [storageState.todos],
  );

  const contextLocationLabel = useMemo(() => {
    if (context.screen === 'login') return 'Halaman Masuk Akun';
    if (context.screen === 'verify-email') return 'Halaman Verifikasi Email';
    if (context.activeTab) return `Menu ${TAB_LABELS[context.activeTab]}`;
    return 'Ruang Kerja e-Rapor';
  }, [context.screen, context.activeTab]);

  useEffect(() => {
    if (isOpen && mainMode === 'chat' && messagesContainerRef.current) {
      const container = messagesContainerRef.current;
      const frame = window.requestAnimationFrame(() => {
        container.scrollTo({
          top: container.scrollHeight,
          behavior: 'smooth',
        });
      });
      return () => window.cancelAnimationFrame(frame);
    }
  }, [activeConversation.messages.length, isOpen, mainMode]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 108)}px`;
  }, [inputValue, largeText, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const stopSpeaking = () => {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    setSpeakingMessageId(null);
  };

  useEffect(() => {
    if (!isOpen) {
      stopSpeaking();
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  const updateActiveConversation = (
    updater: (conv: HelpConversation, todos: TodoItem[]) => {
      conv: HelpConversation;
      todos?: TodoItem[];
    },
  ) => {
    setStorageState((prev) => {
      const target =
        prev.conversations.find((c) => c.id === prev.activeConversationId) ||
        prev.conversations[0];
      if (!target) {
        const fresh = createInitialConversation(context);
        const res = updater(fresh, prev.todos);
        return {
          ...prev,
          activeConversationId: res.conv.id,
          conversations: [res.conv],
          todos: res.todos || prev.todos,
        };
      }
      const res = updater(target, prev.todos);
      const exists = prev.conversations.some((c) => c.id === target.id);
      return {
        ...prev,
        activeConversationId: res.conv.id,
        conversations: exists
          ? prev.conversations.map((c) => (c.id === target.id ? res.conv : c))
          : [res.conv, ...prev.conversations],
        todos: res.todos || prev.todos,
      };
    });
  };

  const handleToggleLargeText = () => {
    setLargeText((prev) => {
      const next = !prev;
      saveLargeTextPref(next);
      return next;
    });
  };

  const handleToggleSpeak = (msg: HelpMessage) => {
    if (!speechSupported) return;
    if (speakingMessageId === msg.id) {
      stopSpeaking();
      return;
    }

    stopSpeaking();
    const cleanText = stripMarkdownForSpeech(msg.content);
    if (!cleanText) return;

    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = 'id-ID';
    utterance.rate = 0.94;
    const voices = window.speechSynthesis.getVoices();
    const idVoice = voices.find((v) => v.lang.toLowerCase().startsWith('id'));
    if (idVoice) utterance.voice = idVoice;
    utterance.onend = () => setSpeakingMessageId(null);
    utterance.onerror = () => setSpeakingMessageId(null);

    setSpeakingMessageId(msg.id);
    window.speechSynthesis.speak(utterance);
  };

  const handleSendMessage = (rawQuestion: string) => {
    const cleanQuestion = rawQuestion.trim();
    if (!cleanQuestion) return;

    stopSpeaking();
    setGuideWarning(null);
    setMainMode('chat');
    setMobilePane('chat');
    setInputValue('');

    updateActiveConversation((conv, todos) => {
      const res = processUserMessageInConversation({
        conv,
        userText: cleanQuestion,
        context,
        todos,
      });
      return { conv: res.conv, todos: res.todos };
    });
  };

  const handleLookupStaticFallback = (questionText: string) => {
    const data = getStaticAssistantResponse(questionText, context);
    const staticMsg: HelpMessage = {
      id: `static-${Date.now()}`,
      role: 'assistant',
      kind: 'faq_answer',
      createdAt: new Date().toISOString(),
      content: data.reply,
      actions: data.suggestedActions,
      followUpQuestions: data.followUpQuestions,
    };
    updateActiveConversation((conv) => ({
      conv: {
        ...conv,
        updatedAt: new Date().toISOString(),
        messages: [...conv.messages, staticMsg],
      },
    }));
  };

  const handleSelectRoleFocus = (focus: ConversationalRoleFocus) => {
    setMainMode('chat');
    setMobilePane('chat');
    updateActiveConversation((conv) => ({
      conv: selectRoleFocusInConversation(conv, focus, context),
    }));
  };

  const handleStartGuide = (guideId: string) => {
    setGuideWarning(null);
    setMainMode('chat');
    setMobilePane('chat');
    updateActiveConversation((conv, todos) => {
      const res = startGuideInConversation({ conv, guideId, context, todos });
      return { conv: res.conv, todos };
    });
  };

  const handleStartTroubleshooting = (tsId: string) => {
    setGuideWarning(null);
    setMainMode('chat');
    setMobilePane('chat');
    updateActiveConversation((conv) => ({
      conv: startTroubleshootingInConversation({ conv, troubleshootingId: tsId, context }),
    }));
  };

  const handleCreateTodoFromActiveGuide = () => {
    if (!activeGuideDef) return;
    updateActiveConversation((conv, todos) => {
      const existing = todos.find(
        (t) => t.guideId === activeGuideDef.id && t.status !== 'dibatalkan',
      );
      if (existing && conv.activeGuide) {
        const synced = syncTodoWithGuideSession(existing, conv.activeGuide, activeGuideDef);
        return {
          conv,
          todos: todos.map((t) => (t.id === existing.id ? synced : t)),
        };
      }
      const created = createTodoFromGuide({
        guide: activeGuideDef,
        guideSession: conv.activeGuide,
        conversationId: conv.id,
      });
      const confirmMsg: HelpMessage = {
        id: `todo-msg-${Date.now()}`,
        role: 'assistant',
        kind: 'todo_created',
        createdAt: new Date().toISOString(),
        content: `Daftar pekerjaan **${created.title}** sudah ditambahkan ke **Daftar To-Do** lengkap dengan ${created.checklist.length} item checklist.`,
      };
      return {
        conv: {
          ...conv,
          linkedTodoIds: [...conv.linkedTodoIds, created.id],
          messages: [...conv.messages, confirmMsg],
          updatedAt: new Date().toISOString(),
        },
        todos: [created, ...todos],
      };
    });
  };

  const handleChoiceClick = (choice: MessageChoice) => {
    switch (choice.type) {
      case 'select_role':
        if (choice.payload) {
          handleSelectRoleFocus(choice.payload as ConversationalRoleFocus);
        }
        break;
      case 'start_guide':
        if (choice.payload) handleStartGuide(choice.payload);
        break;
      case 'resume_guide':
        updateActiveConversation((conv, todos) => {
          const res = advanceGuideStepAction({
            conv,
            todos,
            action: 'resume',
            context,
          });
          return { conv: res.conv, todos: res.todos };
        });
        break;
      case 'start_troubleshooting':
        if (choice.payload) handleStartTroubleshooting(choice.payload);
        break;
      case 'ask_question':
        if (choice.payload) handleSendMessage(choice.payload);
        break;
      case 'create_todo':
        if (choice.payload) {
          const g = getGuideById(choice.payload);
          if (g) {
            updateActiveConversation((conv, todos) => {
              const existing = todos.find(
                (t) => t.guideId === g.id && t.status !== 'dibatalkan',
              );
              if (existing) {
                return { conv, todos };
              }
              const created = createTodoFromGuide({
                guide: g,
                guideSession: conv.activeGuide,
                conversationId: conv.id,
              });
              const msg: HelpMessage = {
                id: `todo-${Date.now()}`,
                role: 'assistant',
                kind: 'todo_created',
                createdAt: new Date().toISOString(),
                content: `Baik Bapak/Ibu, panduan **${g.title}** sudah disimpan ke **Daftar To-Do** (${created.checklist.length} butir checklist).`,
              };
              return {
                conv: {
                  ...conv,
                  linkedTodoIds: [...conv.linkedTodoIds, created.id],
                  messages: [...conv.messages, msg],
                },
                todos: [created, ...todos],
              };
            });
          }
        }
        break;
      case 'answer_diagnostic':
        if (choice.payload) {
          updateActiveConversation((conv) => ({
            conv: handleDiagnosticOptionChoice({
              conv,
              optionId: choice.payload!,
              context,
            }),
          }));
        }
        break;
      case 'verify_resolved':
        updateActiveConversation((conv) => ({
          conv: handleTroubleshootingVerificationChoice({
            conv,
            resolved: choice.payload === 'resolved',
          }),
        }));
        break;
      case 'open_report':
        setReportOpen(true);
        setMainMode('chat');
        setMobilePane('chat');
        break;
      default:
        break;
    }
  };

  const handleToggleChecklistItem = (itemId: string) => {
    setGuideWarning(null);
    updateActiveConversation((conv, todos) =>
      applyGuideChecklistToggle({ conv, todos, itemId }),
    );
  };

  const handleGuideStepAction = (
    action: 'next_mark_done' | 'next_only' | 'prev' | 'skip' | 'pause' | 'resume' | 'cancel',
    acknowledgeRisk?: boolean,
  ) => {
    setGuideWarning(null);
    updateActiveConversation((conv, todos) => {
      const res = advanceGuideStepAction({
        conv,
        todos,
        action,
        context,
        acknowledgeRisk,
      });
      if (res.warningMessage) {
        setGuideWarning(res.warningMessage);
        notifyWarning(res.warningMessage);
      }
      return { conv: res.conv, todos: res.todos };
    });
  };

  const handleJumpToStep = (stepIndex: number) => {
    if (!activeGuideDef) return;
    setGuideWarning(null);
    updateActiveConversation((conv) => {
      if (!conv.activeGuide) return { conv };
      const jumped = jumpToGuideStep(conv.activeGuide, activeGuideDef, stepIndex);
      const stepMsg = formatGuideStepMessage(activeGuideDef, stepIndex, context);
      return {
        conv: {
          ...conv,
          activeGuide: jumped,
          messages: [...conv.messages, stepMsg],
          updatedAt: new Date().toISOString(),
        },
      };
    });
  };

  const handleCreateNewConversation = () => {
    stopSpeaking();
    setGuideWarning(null);
    setMainMode('chat');
    setMobilePane('chat');

    const fresh = createInitialConversation(context);
    setStorageState((prev) => ({
      ...prev,
      activeConversationId: fresh.id,
      conversations: [fresh, ...prev.conversations],
    }));
  };

  const handleSelectConversation = (conversationId: string) => {
    setGuideWarning(null);
    setMobilePane('chat');
    setStorageState((prev) => ({
      ...prev,
      activeConversationId: conversationId,
    }));
  };

  const handleRenameConversation = (conversationId: string, newTitle: string) => {
    setStorageState((prev) => ({
      ...prev,
      conversations: renameConversation(prev.conversations, conversationId, newTitle),
    }));
  };

  const handleDeleteConversation = (conversationId: string) => {
    setStorageState((prev) => {
      const res = deleteSingleConversation({
        conversations: prev.conversations,
        todos: prev.todos,
        activeConversationId: prev.activeConversationId,
        targetConversationId: conversationId,
      });
      if (res.conversations.length === 0) {
        const fresh = createInitialConversation(context);
        return {
          ...prev,
          conversations: [fresh],
          todos: res.todos,
          activeConversationId: fresh.id,
        };
      }
      return {
        ...prev,
        conversations: res.conversations,
        todos: res.todos,
        activeConversationId: res.activeConversationId,
      };
    });
  };

  const handleDeleteAllHistory = () => {
    const fresh = createInitialConversation(context);
    setStorageState((prev) => ({
      ...prev,
      conversations: [fresh],
      activeConversationId: fresh.id,
      todos: prev.todos.map((t) => ({ ...t, conversationId: undefined })),
    }));
  };

  const handleResumeTodoGuide = (todo: TodoItem) => {
    if (!todo.guideId) return;
    setMainMode('chat');
    setMobilePane('chat');
    setStorageState((prev) => {
      const existingMap = Object.fromEntries(todo.checklist.map((c) => [c.id, c.done]));
      const targetConv = todo.conversationId
        ? prev.conversations.find((c) => c.id === todo.conversationId)
        : undefined;

      if (targetConv) {
        if (targetConv.activeGuide && targetConv.activeGuide.guideId === todo.guideId) {
          const g = getGuideById(todo.guideId);
          const resumed = {
            ...targetConv.activeGuide,
            status: 'active' as const,
            checklistState: { ...targetConv.activeGuide.checklistState, ...existingMap },
          };
          const stepMsg = g
            ? formatGuideStepMessage(g, resumed.currentStepIndex, context)
            : null;
          const updatedConv: HelpConversation = {
            ...targetConv,
            activeGuide: resumed,
            messages: stepMsg ? [...targetConv.messages, stepMsg] : targetConv.messages,
            updatedAt: new Date().toISOString(),
          };
          return {
            ...prev,
            activeConversationId: updatedConv.id,
            conversations: prev.conversations.map((c) =>
              c.id === updatedConv.id ? updatedConv : c,
            ),
          };
        }
        const started = startGuideInConversation({
          conv: targetConv,
          guideId: todo.guideId!,
          context,
          todos: prev.todos,
          existingChecklistMap: existingMap,
        });
        return {
          ...prev,
          activeConversationId: started.conv.id,
          conversations: prev.conversations.map((c) =>
            c.id === started.conv.id ? started.conv : c,
          ),
        };
      }

      const freshConv = createInitialConversation(context, undefined, todo.title);
      const started = startGuideInConversation({
        conv: freshConv,
        guideId: todo.guideId!,
        context,
        todos: prev.todos,
        existingChecklistMap: existingMap,
      });
      return {
        ...prev,
        activeConversationId: started.conv.id,
        conversations: [started.conv, ...prev.conversations],
        todos: prev.todos.map((t) =>
          t.id === todo.id ? { ...t, conversationId: started.conv.id } : t,
        ),
      };
    });
  };

  const handleActionNavigate = (targetTab: AssistantTabId) => {
    if (!onNavigateTab || !isTabAllowedForContext(targetTab, context)) return;
    onNavigateTab(targetTab);
    if (typeof window !== 'undefined' && window.innerWidth < 640) {
      setIsOpen(false);
    }
  };

  const latestUserQuestion = useMemo(() => {
    for (let i = activeConversation.messages.length - 1; i >= 0; i--) {
      if (activeConversation.messages[i].role === 'user') {
        return activeConversation.messages[i].content;
      }
    }
    return '';
  }, [activeConversation.messages]);

  return (
    <div className="no-print">
      {/* Floating Launcher */}
      <AnimatePresence>
        {!isOpen && (
          <motion.button
            key="assistant-trigger"
            type="button"
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: 0.2, ease: EASE_SMOOTH }}
            onClick={() => setIsOpen(true)}
            data-testid="assistant-trigger-button"
            aria-label="Buka Asisten Pendamping e-Rapor"
            className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50 h-12 px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white border border-slate-700/80 shadow-[0_12px_28px_-8px_rgba(15,23,42,0.38),0_2px_8px_rgba(15,23,42,0.12)] inline-flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:ring-offset-2"
          >
            <span className="w-7 h-7 rounded-lg bg-sky-500/20 text-sky-300 flex items-center justify-center shrink-0">
              <MessageCircleQuestion className="w-4 h-4" aria-hidden="true" />
            </span>
            <span className="text-sm font-semibold tracking-tight whitespace-nowrap">
              Tanya Asisten
            </span>
            {(unfinishedGuidesCount > 0 || openTodosCount > 0) && (
              <span
                title="Ada panduan atau To-Do yang belum selesai"
                className="w-2 h-2 rounded-full bg-amber-400 shrink-0"
              />
            )}
          </motion.button>
        )}
      </AnimatePresence>

      {/* Interactive Help Workspace Dialog */}
      <AnimatePresence>
        {isOpen && (
          <>
            {!compactMode && (
              <motion.div
                key="assistant-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16, ease: EASE_SMOOTH }}
                onClick={() => setIsOpen(false)}
                aria-hidden="true"
                className="hidden lg:block fixed inset-0 bg-slate-900/25 backdrop-blur-[1px] z-40"
              />
            )}

            <motion.section
              key="teacher-assistant-panel"
              role="dialog"
              aria-modal={!compactMode}
              aria-label="Interactive Help Assistant e-Rapor"
              data-testid="assistant-chat-panel"
              initial={{ opacity: 0, y: 16, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.985 }}
              transition={{ duration: 0.2, ease: EASE_SMOOTH }}
              className={
                compactMode
                  ? 'fixed inset-2.5 sm:inset-auto sm:bottom-6 sm:right-6 z-50 sm:w-[440px] sm:max-w-[calc(100vw-2.5rem)] sm:h-[min(680px,calc(100vh-3rem))] bg-white border border-slate-200/80 rounded-2xl shadow-[0_24px_60px_-15px_rgba(15,23,42,0.22)] flex flex-col overflow-hidden'
                  : 'fixed inset-2 sm:inset-4 lg:inset-6 z-50 lg:max-w-[960px] lg:max-h-[760px] lg:m-auto bg-white border border-slate-200/80 rounded-2xl shadow-[0_28px_70px_-16px_rgba(15,23,42,0.26)] flex flex-col overflow-hidden'
              }
            >
              {/* Unified Top Header (div to avoid duplicate top-level banner landmark) */}
              <div className="px-3.5 sm:px-4 py-2.5 bg-white border-b border-slate-200/80 flex items-center justify-between gap-2.5 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-200/80 text-sky-900 flex items-center justify-center shrink-0">
                    <BookOpenCheck className="w-[18px] h-[18px]" strokeWidth={2} aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-display text-sm sm:text-[15px] font-bold text-slate-900 leading-tight truncate">
                      <span className={compactMode ? 'inline' : 'sm:hidden'}>Asisten e-Rapor</span>
                      {!compactMode && (
                        <span className="hidden sm:inline">Asisten Pendamping e-Rapor</span>
                      )}
                    </h2>
                    <p className="text-[11px] sm:text-xs text-slate-500 leading-tight truncate mt-0.5">
                      {contextLocationLabel}
                      {openTodosCount > 0 ? ` · ${openTodosCount} To-Do aktif` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const nextMode = mainMode === 'todo' ? 'chat' : 'todo';
                      setMainMode(nextMode);
                      if (nextMode === 'todo') {
                        setMobilePane('chat');
                      }
                    }}
                    aria-label={`Buka daftar To-Do (${openTodosCount} aktif)`}
                    title={`To-Do (${openTodosCount} aktif)`}
                    className={`hidden sm:inline-flex items-center justify-center gap-1.5 h-9 relative ${
                      compactMode ? 'w-9 px-0' : 'px-3'
                    } rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                      mainMode === 'todo'
                        ? 'bg-sky-900 text-white border-sky-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <ListTodo className="w-4 h-4 shrink-0" aria-hidden="true" />
                    {!compactMode && <span>To-Do ({openTodosCount})</span>}
                    {compactMode && openTodosCount > 0 && (
                      <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-white text-[10px] font-bold leading-4 text-center">
                        {openTodosCount}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setCompactMode((prev) => !prev)}
                    aria-label={compactMode ? 'Perluas tampilan asisten' : 'Ringkas ukuran panel'}
                    title={compactMode ? 'Perluas Tampilan' : 'Tampilan Ringkas'}
                    className="hidden lg:inline-flex w-9 h-9 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200 items-center justify-center transition-colors cursor-pointer"
                  >
                    {compactMode ? (
                      <Maximize2 className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Minimize2 className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleLargeText}
                    aria-pressed={largeText}
                    aria-label={
                      largeText
                        ? 'Kecilkan huruf ke ukuran normal'
                        : 'Perbesar huruf agar lebih mudah dibaca'
                    }
                    data-testid="assistant-font-toggle"
                    title={largeText ? 'Ukuran huruf normal' : 'Perbesar huruf'}
                    className={`w-10 h-10 sm:w-9 sm:h-9 rounded-xl border font-display text-xs font-bold inline-flex items-center justify-center transition-colors cursor-pointer ${
                      largeText
                        ? 'bg-sky-900 text-white border-sky-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Aa
                  </button>

                  <button
                    type="button"
                    onClick={handleCreateNewConversation}
                    aria-label="Mulai percakapan baru"
                    title="Percakapan baru"
                    data-testid="assistant-reset-button"
                    className="w-10 h-10 sm:w-9 sm:h-9 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-600 hover:text-slate-900 border border-slate-200 inline-flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    aria-label="Tutup asisten"
                    title="Tutup"
                    data-testid="assistant-close-button"
                    className="w-10 h-10 sm:w-9 sm:h-9 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-600 hover:text-slate-900 border border-slate-200 inline-flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Mobile / Compact Pane Switcher (includes To-Do so mobile users can always access saved tasks) */}
              <div
                className={`${
                  compactMode ? 'grid' : 'grid lg:hidden'
                } grid-cols-3 border-b border-slate-200/80 bg-slate-50 text-xs shrink-0`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setMobilePane('chat');
                    setMainMode('chat');
                  }}
                  className={`relative min-h-[40px] py-2 px-2 font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    mobilePane === 'chat' && mainMode === 'chat'
                      ? 'text-sky-950 bg-white font-semibold'
                      : 'text-slate-600'
                  }`}
                >
                  <MessageCircleQuestion className="w-3.5 h-3.5 relative z-10" aria-hidden="true" />
                  <span className="relative z-10">Asisten</span>
                  {mobilePane === 'chat' && mainMode === 'chat' && (
                    <motion.span
                      layoutId="assistant-mobile-pane-indicator"
                      transition={TAB_INDICATOR_SPRING}
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-0.5 bg-sky-800"
                    />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setMobilePane('history')}
                  className={`relative min-h-[40px] py-2 px-2 font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    mobilePane === 'history'
                      ? 'text-sky-950 bg-white font-semibold'
                      : 'text-slate-600'
                  }`}
                >
                  <History className="w-3.5 h-3.5 relative z-10" aria-hidden="true" />
                  <span className="relative z-10">Riwayat</span>
                  {mobilePane === 'history' && (
                    <motion.span
                      layoutId="assistant-mobile-pane-indicator"
                      transition={TAB_INDICATOR_SPRING}
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-0.5 bg-sky-800"
                    />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobilePane('chat');
                    setMainMode('todo');
                  }}
                  className={`relative min-h-[40px] py-2 px-2 font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    mobilePane === 'chat' && mainMode === 'todo'
                      ? 'text-sky-950 bg-white font-semibold'
                      : 'text-slate-600'
                  }`}
                >
                  <ListTodo className="w-3.5 h-3.5 relative z-10" aria-hidden="true" />
                  <span className="relative z-10">
                    To-Do{openTodosCount > 0 ? ` (${openTodosCount})` : ''}
                  </span>
                  {mobilePane === 'chat' && mainMode === 'todo' && (
                    <motion.span
                      layoutId="assistant-mobile-pane-indicator"
                      transition={TAB_INDICATOR_SPRING}
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-0.5 bg-sky-800"
                    />
                  )}
                </button>
              </div>

              {storageNotice && (
                <div className="px-4 py-2 bg-amber-50 border-b border-amber-200 text-xs text-amber-900 shrink-0">
                  {storageNotice}
                </div>
              )}

              {/* 2-Column Responsive Workspace Body */}
              <div
                className={`flex-1 min-h-0 overflow-hidden ${
                  compactMode
                    ? 'flex flex-col'
                    : 'flex flex-col lg:grid lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)]'
                }`}
              >
                {/* Column 1: History Sidebar */}
                <div
                  className={
                    compactMode
                      ? mobilePane === 'history'
                        ? 'flex-1 min-h-0 flex flex-col overflow-hidden'
                        : 'hidden'
                      : `${
                          mobilePane === 'history' ? 'flex-1 min-h-0 flex flex-col' : 'hidden'
                        } lg:block lg:col-span-4 lg:h-full min-h-0 overflow-hidden`
                  }
                >
                  <HistorySidebarPanel
                    conversations={storageState.conversations}
                    activeConversationId={activeConversation.id}
                    todos={storageState.todos}
                    mainMode={mainMode}
                    onSelectMainMode={(m) => {
                      setMainMode(m);
                      setMobilePane('chat');
                    }}
                    onSelectConversation={handleSelectConversation}
                    onCreateNewConversation={handleCreateNewConversation}
                    onRenameConversation={handleRenameConversation}
                    onDeleteConversation={handleDeleteConversation}
                    onDeleteAllHistory={handleDeleteAllHistory}
                  />
                </div>

                {/* Column 2: Main Conversation OR To-Do Dashboard */}
                <div
                  className={
                    compactMode
                      ? mobilePane === 'chat'
                        ? 'flex-1 min-h-0 flex flex-col overflow-hidden bg-slate-50/50'
                        : 'hidden'
                      : `${
                          mobilePane === 'chat' ? 'flex-1 flex' : 'hidden'
                        } lg:flex lg:col-span-8 lg:h-full flex-col min-h-0 overflow-hidden bg-slate-50/50`
                  }
                >
                  <AnimatePresence mode="wait" initial={false}>
                  {mainMode === 'todo' ? (
                    <motion.div
                      key="assistant-mode-todo"
                      variants={subTabVariants}
                      initial="initial"
                      animate="animate"
                      exit="exit"
                      className="flex-1 min-h-0 flex flex-col overflow-hidden"
                    >
                    <TodoDashboardPanel
                      todos={storageState.todos}
                      largeText={largeText}
                      onToggleTodoChecklist={(todoId, itemId) =>
                        setStorageState((prev) => {
                          const res = applyTodoChecklistToggle({
                            convList: prev.conversations,
                            todos: prev.todos,
                            todoId,
                            itemId,
                          });
                          return {
                            ...prev,
                            conversations: res.convList,
                            todos: res.todos,
                          };
                        })
                      }
                      onChangeStatus={(todoId, status: TodoStatus) =>
                        setStorageState((prev) => ({
                          ...prev,
                          todos: prev.todos.map((t) =>
                            t.id === todoId ? updateTodoStatus(t, status) : t,
                          ),
                        }))
                      }
                      onChangePriority={(todoId, priority: TodoPriority) =>
                        setStorageState((prev) => ({
                          ...prev,
                          todos: prev.todos.map((t) =>
                            t.id === todoId ? updateTodoPriority(t, priority) : t,
                          ),
                        }))
                      }
                      onUpdateNote={(todoId, note) =>
                        setStorageState((prev) => ({
                          ...prev,
                          todos: prev.todos.map((t) =>
                            t.id === todoId ? updateTodoNote(t, note) : t,
                          ),
                        }))
                      }
                      onDeleteTodo={(todoId) =>
                        setStorageState((prev) => ({
                          ...prev,
                          todos: prev.todos.filter((t) => t.id !== todoId),
                        }))
                      }
                      onResumeTodoGuide={handleResumeTodoGuide}
                      onBackToChat={() => setMainMode('chat')}
                    />
                    </motion.div>
                  ) : (
                    <motion.div
                      key="assistant-mode-chat"
                      variants={subTabVariants}
                      initial="initial"
                      animate="animate"
                      exit="exit"
                      className="flex-1 min-h-0 flex flex-col overflow-hidden"
                    >
                      {reportOpen && (
                        <IssueReportCard
                          context={context}
                          roleFocus={activeConversation.roleContext}
                          activeGuideDef={activeGuideDef}
                          activeGuideSession={activeConversation.activeGuide}
                          activeTroubleshootingDef={activeTroubleshootingDef}
                          activeTroubleshootingSession={activeConversation.activeTroubleshooting}
                          onClose={() => setReportOpen(false)}
                        />
                      )}

                      {/* Collapsible Active Guide Summary Strip (prevents clipping & preserves chat space) */}
                      {activeGuideDef &&
                        activeConversation.activeGuide &&
                        activeConversation.activeGuide.status !== 'cancelled' && (
                          <div className="px-3.5 sm:px-4 py-2 bg-sky-50/80 border-b border-sky-200/80 shrink-0 flex items-center justify-between gap-2">
                            <div className="min-w-0 flex items-center gap-2 text-xs">
                              <span className="px-1.5 py-0.5 rounded bg-sky-900 text-white text-[10px] font-semibold tabular-nums shrink-0">
                                Langkah {Math.min(activeConversation.activeGuide.currentStepIndex + 1, activeGuideDef.steps.length)}/{activeGuideDef.steps.length}
                              </span>
                              <span className="font-semibold text-sky-950 truncate">
                                {activeGuideDef.title}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setGuideExpanded((prev) => {
                                  const next = !prev;
                                  if (next) {
                                    window.requestAnimationFrame(() => {
                                      messagesContainerRef.current?.scrollTo({
                                        top: 0,
                                        behavior: 'smooth',
                                      });
                                    });
                                  }
                                  return next;
                                });
                              }}
                              aria-expanded={guideExpanded}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-sky-200 text-[11px] font-semibold text-sky-900 hover:bg-sky-50 shrink-0 cursor-pointer"
                            >
                              <span>{guideExpanded ? 'Ringkas' : 'Detail Panduan'}</span>
                              {guideExpanded ? (
                                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                            </button>
                          </div>
                        )}

                      {/* Scrollable Chat Messages & Expandable Guide Area */}
                      <div
                        ref={messagesContainerRef}
                        aria-live="polite"
                        className="flex-1 overflow-y-auto px-3.5 sm:px-5 py-4 space-y-3.5 min-h-0"
                      >
                        {guideExpanded &&
                          activeGuideDef &&
                          activeConversation.activeGuide &&
                          activeConversation.activeGuide.status !== 'cancelled' && (
                            <GuideStepPanel
                              guide={activeGuideDef}
                              session={activeConversation.activeGuide}
                              context={context}
                              largeText={largeText}
                              hasLinkedTodo={Boolean(linkedTodo)}
                              warningMessage={guideWarning}
                              pendingRiskWarning={
                                activeConversation.pendingRiskAction?.warningText || null
                              }
                              onToggleChecklistItem={handleToggleChecklistItem}
                              onStepAction={handleGuideStepAction}
                              onJumpToStep={handleJumpToStep}
                              onCreateTodo={handleCreateTodoFromActiveGuide}
                              onAskAboutCurrentStep={(stepTitle) =>
                                setInputValue(`Saya ingin bertanya tentang langkah "${stepTitle}": `)
                              }
                              onNavigateTab={handleActionNavigate}
                            />
                          )}

                        {/* Message History */}
                        {activeConversation.messages.map((msg, idx) => {
                          const isLatestAssistant =
                            msg.role === 'assistant' &&
                            idx === activeConversation.messages.length - 1;
                          const isSpeakingThis = speakingMessageId === msg.id;

                          if (msg.role === 'user') {
                            return (
                              <div key={msg.id} className="flex justify-end">
                                <div
                                  className={`max-w-[85%] bg-sky-900 text-white rounded-2xl rounded-br-md px-4 py-2.5 shadow-xs ${
                                    largeText
                                      ? 'text-[16px] leading-[1.6]'
                                      : 'text-[14px] leading-[1.55]'
                                  }`}
                                >
                                  {msg.content}
                                </div>
                              </div>
                            );
                          }

                          return (
                            <div key={msg.id} className="flex justify-start">
                              <div className="w-full bg-white border border-slate-200/90 rounded-2xl rounded-tl-md p-3.5 sm:p-4 shadow-2xs space-y-3">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-semibold text-slate-500">
                                    Asisten e-Rapor
                                  </span>
                                  {speechSupported && (
                                    <button
                                      type="button"
                                      onClick={() => handleToggleSpeak(msg)}
                                      className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg text-xs font-medium transition-colors ${
                                        isSpeakingThis
                                          ? 'bg-amber-50 text-amber-900 border border-amber-200'
                                          : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                                      }`}
                                    >
                                      {isSpeakingThis ? (
                                        <>
                                          <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                                          <span>Hentikan</span>
                                        </>
                                      ) : (
                                        <>
                                          <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                                          <span>Bacakan</span>
                                        </>
                                      )}
                                    </button>
                                  )}
                                </div>

                                <AssistantMessageMarkdown
                                  content={msg.content}
                                  largeText={largeText}
                                />

                                {/* Direct Tab Navigation Buttons */}
                                {msg.actions && msg.actions.length > 0 && onNavigateTab && (
                                  <div className="flex flex-wrap gap-2">
                                    {msg.actions
                                      .filter((a) => isTabAllowedForContext(a.targetTab, context))
                                      .map((action) => (
                                        <button
                                          key={`${msg.id}-${action.targetTab}`}
                                          type="button"
                                          onClick={() => handleActionNavigate(action.targetTab)}
                                          className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl bg-sky-900 hover:bg-sky-950 text-white text-xs font-semibold transition-colors"
                                        >
                                          <span>{action.label}</span>
                                          <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                                        </button>
                                      ))}
                                  </div>
                                )}

                                {/* Interactive Choices (Role, Guide, Diagnostic, Verification, To-Do) */}
                                {msg.choices && msg.choices.length > 0 && (
                                  <div className="pt-1 flex flex-col gap-1.5">
                                    {msg.choices.map((choice) => (
                                      <button
                                        key={choice.id}
                                        type="button"
                                        onClick={() => handleChoiceClick(choice)}
                                        className={`w-full text-left px-3.5 py-2.5 min-h-[40px] rounded-xl border font-medium transition-colors flex items-center justify-between gap-2 ${
                                          choice.type === 'verify_resolved' &&
                                          choice.payload === 'resolved'
                                            ? 'bg-emerald-50/70 border-emerald-200 hover:border-emerald-400 text-emerald-950'
                                            : choice.type === 'open_report'
                                              ? 'bg-rose-50/60 border-rose-200 hover:border-rose-400 text-rose-900'
                                              : 'bg-slate-50/85 hover:bg-sky-50/70 border-slate-200 hover:border-sky-300 text-slate-800'
                                        } ${largeText ? 'text-[14.5px]' : 'text-xs sm:text-[13px]'}`}
                                      >
                                        <span className="flex-1 min-w-0">{choice.label}</span>
                                        <ArrowUpRight
                                          className="w-3.5 h-3.5 opacity-60 shrink-0"
                                          aria-hidden="true"
                                        />
                                      </button>
                                    ))}
                                  </div>
                                )}

                                {/* Static Guide Fallback Lookup when orchestrator falls back */}
                                {isLatestAssistant &&
                                  msg.kind === 'fallback' &&
                                  latestUserQuestion && (
                                    <div className="pt-1">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleLookupStaticFallback(latestUserQuestion)
                                        }
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-sky-50 text-sky-900 border border-sky-200 hover:bg-sky-100"
                                      >
                                        <BookOpenCheck className="w-3.5 h-3.5" aria-hidden="true" />
                                        <span>Cari di Panduan Lengkap</span>
                                      </button>
                                    </div>
                                  )}

                                {/* Follow-Up Suggestions */}
                                {isLatestAssistant &&
                                  msg.followUpQuestions &&
                                  msg.followUpQuestions.length > 0 && (
                                    <div className="pt-1 space-y-1.5">
                                      <div className="text-[11px] font-medium text-slate-500">
                                        Pertanyaan lanjutan
                                      </div>
                                      <div className="flex flex-col gap-1.5">
                                        {msg.followUpQuestions.map((q, qIdx) => (
                                          <button
                                            key={qIdx}
                                            type="button"
                                            onClick={() => handleSendMessage(q)}
                                            className="w-full text-left px-3 py-2 rounded-xl bg-slate-50 hover:bg-sky-50/70 border border-slate-200 hover:border-sky-300 text-xs font-medium text-slate-800"
                                          >
                                            {q}
                                          </button>
                                        ))}
                                      </div>
                                    </div>
                                  )}
                              </div>
                            </div>
                          );
                        })}

                      </div>

                      {/* Input Bar */}
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleSendMessage(inputValue);
                        }}
                        className="bg-white border-t border-slate-200 px-3 pt-2.5 pb-2.5 shrink-0"
                      >
                        <label htmlFor="assistant-chat-input" className="sr-only">
                          Jelaskan apa yang ingin Bapak/Ibu lakukan
                        </label>
                        <div className="rounded-2xl bg-slate-50 border border-slate-200 focus-within:bg-white focus-within:border-sky-700 focus-within:ring-2 focus-within:ring-sky-700/15 p-1.5 flex items-end gap-1.5 transition-all">
                          <textarea
                            ref={textareaRef}
                            id="assistant-chat-input"
                            name="assistantChatInput"
                            rows={largeText ? 2 : 1}
                            value={inputValue}
                            onChange={(e) => setInputValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                handleSendMessage(inputValue);
                              }
                            }}
                            placeholder="Jelaskan apa yang ingin Bapak/Ibu lakukan..."
                            className={`no-scrollbar flex-1 min-w-0 max-h-[112px] py-2 pl-2.5 pr-1 bg-transparent border-0 text-slate-900 placeholder:text-slate-400 resize-none leading-snug focus:outline-none ${
                              largeText
                                ? 'min-h-[60px] text-[16px]'
                                : 'min-h-[52px] sm:min-h-[42px] text-sm'
                            }`}
                          />

                          <button
                            type="submit"
                            disabled={!inputValue.trim()}
                            aria-label="Kirim pertanyaan"
                            title="Kirim"
                            data-testid="assistant-send-button"
                            className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-sky-900 hover:bg-sky-950 text-white disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed transition-colors shrink-0"
                          >
                            <ArrowUp className="w-4 h-4" strokeWidth={2.25} aria-hidden="true" />
                          </button>
                        </div>
                      </form>
                    </motion.div>
                  )}
                  </AnimatePresence>
                </div>
              </div>
            </motion.section>
          </>
        )}
      </AnimatePresence>
    </div>
  );
};
