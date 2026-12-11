import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowUp,
  ArrowUpRight,
  BookOpenCheck,
  ChevronRight,
  Loader2,
  MessageCircleQuestion,
  Mic,
  MicOff,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { EASE_SMOOTH } from './MotionPrimitives';
import { sendAssistantChatMessage } from '../services/assistantClient';
import {
  getContextualQuickPrompts,
  stripMarkdownForSpeech,
  TAB_LABELS,
  type AssistantChatTurn,
  type AssistantContext,
  type AssistantSuggestedAction,
  type AssistantTabId,
} from '../utils/assistantKnowledge';

interface ChatMessageItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  actions?: AssistantSuggestedAction[];
  followUpQuestions?: string[];
}

interface TeacherAssistantChatProps {
  context: AssistantContext;
  onNavigateTab?: (tab: AssistantTabId) => void;
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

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

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function renderInlineFormattedText(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-950">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="font-mono text-[0.9em] bg-slate-100 text-slate-900 px-1.5 py-0.5 rounded-md border border-slate-200/80"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function AssistantMessageBody({
  content,
  largeText,
}: {
  content: string;
  largeText: boolean;
}) {
  const lines = content.split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (!trimmed) {
      i++;
      continue;
    }

    const numberedStartMatch = trimmed.match(/^(?:\*\*)?(\d+)\.(?:\*\*)?\s+(.*)$/);
    if (numberedStartMatch) {
      const items: Array<{ num: string; text: string }> = [];
      while (i < lines.length) {
        const lineTrim = lines[i].trim();
        const match = lineTrim.match(/^(?:\*\*)?(\d+)\.(?:\*\*)?\s+(.*)$/);
        if (!match) break;
        items.push({ num: match[1], text: match[2] });
        i++;
      }
      blocks.push(
        <ol key={`ol-${i}`} className="space-y-2.5 my-2">
          {items.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2.5">
              <span
                className={`inline-flex items-center justify-center rounded-full bg-sky-50 text-sky-900 border border-sky-200/90 font-semibold shrink-0 tabular-nums ${
                  largeText ? 'w-7 h-7 text-sm mt-0.5' : 'w-6 h-6 text-xs mt-[1px]'
                }`}
              >
                {item.num}
              </span>
              <span className="flex-1 min-w-0 leading-[1.6]">{renderInlineFormattedText(item.text)}</span>
            </li>
          ))}
        </ol>,
      );
      continue;
    }

    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length) {
        const lineTrim = lines[i].trim();
        const match = lineTrim.match(/^[-*•]\s+(.*)$/);
        if (!match) break;
        items.push(match[1]);
        i++;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="space-y-1.5 my-1.5 pl-0.5">
          {items.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2.5">
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full bg-sky-700/75 shrink-0 mt-[9px]"
              />
              <span className="flex-1 min-w-0">{renderInlineFormattedText(item)}</span>
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    const headingMatch = trimmed.match(/^#{1,4}\s+(.*)$/);
    if (headingMatch) {
      blocks.push(
        <p key={`h-${i}`} className="font-semibold text-slate-950 mt-2.5 mb-0.5">
          {renderInlineFormattedText(headingMatch[1])}
        </p>,
      );
      i++;
      continue;
    }

    blocks.push(
      <p key={`p-${i}`} className="my-1">
        {renderInlineFormattedText(trimmed)}
      </p>,
    );
    i++;
  }

  return (
    <div
      className={`space-y-1.5 text-slate-700 break-words ${
        largeText ? 'text-[16.5px] sm:text-[17px] leading-[1.68]' : 'text-[14.5px] leading-[1.62]'
      }`}
    >
      {blocks}
    </div>
  );
}

export const TeacherAssistantChat: React.FC<TeacherAssistantChatProps> = ({
  context,
  onNavigateTab,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [largeText, setLargeText] = useState<boolean>(() => loadLargeTextPref());
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSlowLoading, setIsSlowLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastFailedQuestion, setLastFailedQuestion] = useState<string | null>(null);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  const speechSupported =
    typeof window !== 'undefined' && typeof window.speechSynthesis !== 'undefined';
  const voiceInputSupported = useMemo(() => Boolean(getSpeechRecognitionCtor()), []);

  const quickPrompts = useMemo(() => getContextualQuickPrompts(context), [context]);

  const contextLocationLabel = useMemo(() => {
    if (context.screen === 'login') return 'Halaman Masuk Akun';
    if (context.screen === 'verify-email') return 'Halaman Verifikasi Email';
    if (context.activeTab) return `Menu ${TAB_LABELS[context.activeTab]}`;
    return 'Ruang Kerja e-Rapor';
  }, [context.screen, context.activeTab]);

  const welcomeGreeting = useMemo(() => {
    const cleanName = context.userName?.trim();
    return cleanName ? `Halo, Bapak/Ibu ${cleanName}` : 'Halo, Bapak/Ibu Guru';
  }, [context.userName]);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isLoading, isOpen]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  }, [inputValue, largeText, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(() => {
      textareaRef.current?.focus();
    }, 150);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
    };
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
      recognitionRef.current?.stop();
      setIsListening(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isLoading) {
      setIsSlowLoading(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setIsSlowLoading(true);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [isLoading]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      stopSpeaking();
      recognitionRef.current?.stop();
    };
  }, []);

  const handleToggleLargeText = () => {
    setLargeText((prev) => {
      const next = !prev;
      saveLargeTextPref(next);
      return next;
    });
  };

  const handleToggleSpeak = (msg: ChatMessageItem) => {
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
    if (idVoice) {
      utterance.voice = idVoice;
    }
    utterance.onend = () => setSpeakingMessageId(null);
    utterance.onerror = () => setSpeakingMessageId(null);

    setSpeakingMessageId(msg.id);
    window.speechSynthesis.speak(utterance);
  };

  const handleToggleVoiceInput = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    try {
      const recognition = new Ctor();
      recognition.lang = 'id-ID';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim();
        if (transcript) {
          setInputValue((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
        }
      };
      recognition.onerror = () => setIsListening(false);
      recognition.onend = () => setIsListening(false);
      recognitionRef.current = recognition;
      setIsListening(true);
      recognition.start();
    } catch {
      setIsListening(false);
    }
  };

  const sendQuestion = async (rawQuestion: string, appendUserMessage = true) => {
    const cleanQuestion = rawQuestion.trim();
    if (!cleanQuestion || isLoading) return;

    stopSpeaking();
    setErrorMessage(null);
    setLastFailedQuestion(null);

    const userTurn: ChatMessageItem = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: cleanQuestion,
    };

    const nextMessages = appendUserMessage ? [...messages, userTurn] : messages;
    if (appendUserMessage) {
      setMessages(nextMessages);
      setInputValue('');
    }

    const turnsForApi: AssistantChatTurn[] = nextMessages.map((m) => ({
      role: m.role,
      content: m.content,
    }));

    setIsLoading(true);
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const data = await sendAssistantChatMessage(turnsForApi, context, controller.signal);
      const assistantMessage: ChatMessageItem = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        content: data.reply,
        actions: data.suggestedActions,
        followUpQuestions: data.followUpQuestions,
      };
      setMessages((prev) => [...prev, assistantMessage]);
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
      const msg =
        err instanceof Error
          ? err.message
          : 'Maaf, Asisten sedang mengalami kendala. Silakan coba lagi.';
      setErrorMessage(msg);
      setLastFailedQuestion(cleanQuestion);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    void sendQuestion(inputValue, true);
  };

  const handleResetChat = () => {
    abortControllerRef.current?.abort();
    stopSpeaking();
    setMessages([]);
    setErrorMessage(null);
    setLastFailedQuestion(null);
    setIsLoading(false);
    textareaRef.current?.focus();
  };

  const handleActionNavigate = (targetTab: AssistantTabId) => {
    if (!onNavigateTab) return;
    onNavigateTab(targetTab);
    if (typeof window !== 'undefined' && window.innerWidth < 640) {
      setIsOpen(false);
    }
  };

  return (
    <div className="no-print">
      {/* Compact Symmetrical Launcher Button */}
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
            aria-label="Buka Asisten Guru e-Rapor"
            className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50 h-12 px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white border border-slate-700/80 shadow-[0_12px_28px_-8px_rgba(15,23,42,0.38),0_2px_8px_rgba(15,23,42,0.12)] inline-flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:ring-offset-2"
          >
            <span className="w-7 h-7 rounded-lg bg-sky-500/20 text-sky-300 flex items-center justify-center shrink-0">
              <MessageCircleQuestion className="w-4 h-4" aria-hidden="true" />
            </span>
            <span className="text-sm font-semibold tracking-tight whitespace-nowrap">
              Tanya Asisten
            </span>
          </motion.button>
        )}
      </AnimatePresence>

      {/* Modern Symmetrical Chat Panel */}
      <AnimatePresence>
        {isOpen && (
          <motion.section
            key="teacher-assistant-panel"
            role="dialog"
            aria-modal="false"
            aria-label="Asisten Guru e-Rapor"
            data-testid="assistant-chat-panel"
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.2, ease: EASE_SMOOTH }}
            className="fixed inset-2.5 sm:inset-auto sm:bottom-6 sm:right-6 z-50 sm:w-[420px] md:w-[440px] sm:max-w-[calc(100vw-2.5rem)] sm:h-[min(660px,calc(100vh-3rem))] bg-white border border-slate-200/90 rounded-2xl sm:rounded-[22px] shadow-[0_24px_60px_-15px_rgba(15,23,42,0.22),0_4px_16px_-4px_rgba(15,23,42,0.08)] flex flex-col overflow-hidden"
          >
            {/* Unified Single-Row Symmetrical Header */}
            <header className="px-3.5 sm:px-4 py-3 bg-white border-b border-slate-200/80 flex items-center justify-between gap-2.5 shrink-0">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-200/75 text-sky-800 flex items-center justify-center shrink-0">
                  <BookOpenCheck className="w-[18px] h-[18px]" strokeWidth={2} aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-[15px] font-bold tracking-tight text-slate-900 leading-tight truncate">
                    Asisten e-Rapor
                  </h2>
                  <p className="text-xs text-slate-500 leading-tight truncate mt-0.5">
                    {contextLocationLabel}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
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
                  className={`w-10 h-10 rounded-xl border font-display text-[13px] font-bold tracking-tight inline-flex items-center justify-center transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 ${
                    largeText
                      ? 'bg-sky-900 text-white border-sky-900 shadow-xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  Aa
                </button>

                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={handleResetChat}
                    aria-label="Mulai percakapan baru"
                    title="Percakapan baru"
                    data-testid="assistant-reset-button"
                    className="w-10 h-10 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-600 hover:text-slate-900 border border-slate-200 inline-flex items-center justify-center transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
                  >
                    <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Tutup asisten"
                  title="Tutup"
                  data-testid="assistant-close-button"
                  className="w-10 h-10 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-600 hover:text-slate-900 border border-slate-200 inline-flex items-center justify-center transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </header>

            {/* Scrollable Message Viewport */}
            <div
              aria-live="polite"
              className="flex-1 overflow-y-auto bg-slate-50/70 px-4 py-5 space-y-4"
            >
              {messages.length === 0 ? (
                <div className="space-y-5">
                  {/* Centered Symmetrical Welcome Block */}
                  <div className="pt-2 pb-5 text-center border-b border-slate-200/75">
                    <div className="w-12 h-12 mx-auto rounded-2xl bg-white border border-slate-200/80 shadow-[0_6px_18px_-6px_rgba(15,23,42,0.1)] flex items-center justify-center text-sky-800">
                      <BookOpenCheck className="w-5 h-5" strokeWidth={1.9} aria-hidden="true" />
                    </div>
                    <h3
                      className={`mt-3.5 font-display font-bold tracking-tight text-slate-900 text-balance ${
                        largeText ? 'text-xl' : 'text-[17px]'
                      }`}
                    >
                      {welcomeGreeting}
                    </h3>
                    <p
                      className={`mt-1.5 text-slate-500 mx-auto max-w-[36ch] sm:max-w-[38ch] text-balance ${
                        largeText ? 'text-[15.5px] leading-relaxed' : 'text-[13.5px] leading-relaxed'
                      }`}
                    >
                      Tanyakan langkah pengisian nilai, letak tombol, atau panduan rapor secara
                      langsung.
                    </p>
                  </div>

                  {/* Clean Symmetrical Quick Prompts */}
                  <div className="space-y-2.5">
                    <div className="text-xs font-semibold text-slate-500 px-0.5">
                      Pertanyaan yang Sering Ditanyakan
                    </div>
                    <div className="space-y-2">
                      {quickPrompts.map((prompt) => (
                        <button
                          key={prompt.id}
                          type="button"
                          onClick={() => void sendQuestion(prompt.question, true)}
                          className={`group w-full text-left px-4 py-3 min-h-[48px] bg-white border border-slate-200/90 hover:border-sky-300 hover:bg-sky-50/40 rounded-xl text-slate-800 font-medium transition-all flex items-center justify-between gap-3 shadow-[0_1px_2px_rgba(15,23,42,0.02)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 ${
                            largeText ? 'text-[15.5px] leading-snug' : 'text-[13.5px] leading-snug'
                          }`}
                        >
                          <span className="flex-1 min-w-0 group-hover:text-sky-950">
                            {prompt.label}
                          </span>
                          <ChevronRight
                            className="w-4 h-4 text-slate-400 group-hover:text-sky-700 group-hover:translate-x-0.5 transition-all shrink-0"
                            aria-hidden="true"
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  {messages.map((msg, msgIndex) => {
                    const isLatestAssistant =
                      msg.role === 'assistant' && msgIndex === messages.length - 1;
                    const isSpeakingThis = speakingMessageId === msg.id;

                    if (msg.role === 'user') {
                      return (
                        <motion.div
                          key={msg.id}
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.16, ease: EASE_SMOOTH }}
                          className="flex justify-end"
                        >
                          <div
                            className={`max-w-[84%] bg-sky-900 text-white rounded-2xl rounded-br-md px-4 py-2.5 shadow-[0_2px_8px_-2px_rgba(12,74,110,0.28)] ${
                              largeText
                                ? 'text-[16.5px] leading-[1.6]'
                                : 'text-[14.5px] leading-[1.55]'
                            }`}
                          >
                            {msg.content}
                          </div>
                        </motion.div>
                      );
                    }

                    return (
                      <motion.div
                        key={msg.id}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.18, ease: EASE_SMOOTH }}
                        className="flex justify-start"
                      >
                        <div className="w-full bg-white border border-slate-200/90 rounded-2xl rounded-tl-md p-4 shadow-[0_1px_3px_rgba(15,23,42,0.03)] space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-500">Asisten</span>
                            {speechSupported && (
                              <button
                                type="button"
                                onClick={() => handleToggleSpeak(msg)}
                                className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 ${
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

                          <AssistantMessageBody content={msg.content} largeText={largeText} />

                          {/* Direct Navigation Action Buttons */}
                          {msg.actions && msg.actions.length > 0 && onNavigateTab && (
                            <div className="pt-1 flex flex-wrap gap-2">
                              {msg.actions.map((action) => (
                                <button
                                  key={action.targetTab}
                                  type="button"
                                  onClick={() => handleActionNavigate(action.targetTab)}
                                  className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl bg-sky-900 hover:bg-sky-950 text-white text-xs sm:text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
                                >
                                  <span>{action.label}</span>
                                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                </button>
                              ))}
                            </div>
                          )}

                          {/* Follow-up Question Suggestions on Latest Reply */}
                          {isLatestAssistant &&
                            !isLoading &&
                            msg.followUpQuestions &&
                            msg.followUpQuestions.length > 0 && (
                              <div className="pt-2 space-y-1.5">
                                <div className="text-xs font-medium text-slate-500">
                                  Tanya lanjutan
                                </div>
                                <div className="flex flex-col gap-1.5">
                                  {msg.followUpQuestions.map((q, qIdx) => (
                                    <button
                                      key={qIdx}
                                      type="button"
                                      onClick={() => void sendQuestion(q, true)}
                                      className={`group w-full text-left px-3.5 py-2.5 min-h-[42px] rounded-xl bg-slate-50/85 hover:bg-sky-50/60 border border-slate-200/80 hover:border-sky-300 text-slate-800 font-medium transition-colors flex items-center justify-between gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 ${
                                        largeText ? 'text-[14.5px]' : 'text-[13px]'
                                      }`}
                                    >
                                      <span className="flex-1 min-w-0">{q}</span>
                                      <ChevronRight
                                        className="w-3.5 h-3.5 text-slate-400 group-hover:text-sky-700 group-hover:translate-x-0.5 transition-all shrink-0"
                                        aria-hidden="true"
                                      />
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}
                        </div>
                      </motion.div>
                    );
                  })}
                </>
              )}

              {/* Loading Indicator */}
              {isLoading && (
                <div
                  role="status"
                  className="bg-white border border-slate-200/90 rounded-2xl rounded-tl-md px-4 py-3.5 flex items-center gap-3 text-slate-600 shadow-[0_1px_3px_rgba(15,23,42,0.03)]"
                >
                  <Loader2 className="w-4 h-4 text-sky-800 animate-spin shrink-0" aria-hidden="true" />
                  <span className={largeText ? 'text-[15.5px]' : 'text-[13.5px]'}>
                    {isSlowLoading
                      ? 'Sedang merangkai langkah lengkap, mohon tunggu sebentar...'
                      : 'Menyiapkan panduan untuk Bapak/Ibu...'}
                  </span>
                </div>
              )}

              {/* Error Banner with Retry */}
              {errorMessage && (
                <div
                  role="alert"
                  className="bg-rose-50/90 border border-rose-200 rounded-2xl px-4 py-3.5 space-y-2.5 text-rose-900"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                    <p
                      className={
                        largeText ? 'text-[15.5px] leading-relaxed' : 'text-[13.5px] leading-relaxed'
                      }
                    >
                      {errorMessage}
                    </p>
                  </div>
                  {lastFailedQuestion && (
                    <button
                      type="button"
                      onClick={() => void sendQuestion(lastFailedQuestion, false)}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-700"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Coba Lagi</span>
                    </button>
                  )}
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Unified Symmetrical Input Dock */}
            <form
              onSubmit={handleSubmitForm}
              className="bg-white border-t border-slate-200/80 px-3 pt-3 pb-2.5 shrink-0"
            >
              <label htmlFor="assistant-chat-input" className="sr-only">
                Ketik pertanyaan untuk asisten
              </label>
              <div className="rounded-2xl bg-slate-50 border border-slate-200/90 focus-within:bg-white focus-within:border-sky-700 focus-within:ring-2 focus-within:ring-sky-700/15 p-1.5 flex items-end gap-1.5 transition-all">
                <textarea
                  ref={textareaRef}
                  id="assistant-chat-input"
                  rows={1}
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void sendQuestion(inputValue, true);
                    }
                  }}
                  placeholder="Tulis pertanyaan di sini..."
                  disabled={isLoading}
                  className={`flex-1 min-w-0 min-h-[40px] max-h-[112px] py-2 pl-2.5 pr-1 bg-transparent border-0 text-slate-900 placeholder:text-slate-400 resize-none leading-snug focus:outline-none disabled:opacity-60 ${
                    largeText ? 'text-[16px]' : 'text-base sm:text-[14px]'
                  }`}
                />

                {voiceInputSupported && (
                  <button
                    type="button"
                    onClick={handleToggleVoiceInput}
                    disabled={isLoading}
                    aria-label={isListening ? 'Hentikan rekam suara' : 'Bicara untuk mengetik'}
                    title={isListening ? 'Sedang mendengarkan...' : 'Bicara langsung'}
                    className={`inline-flex items-center justify-center w-10 h-10 rounded-xl transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 ${
                      isListening
                        ? 'bg-rose-600 text-white'
                        : 'text-slate-500 hover:text-slate-900 hover:bg-slate-200/70'
                    }`}
                  >
                    {isListening ? (
                      <MicOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Mic className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                )}

                <button
                  type="submit"
                  disabled={!inputValue.trim() || isLoading}
                  aria-label="Kirim pertanyaan"
                  title="Kirim"
                  data-testid="assistant-send-button"
                  className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-sky-900 hover:bg-sky-950 text-white disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
                >
                  <ArrowUp className="w-4 h-4" strokeWidth={2.25} aria-hidden="true" />
                </button>
              </div>
              <p className="hidden sm:block text-[11px] text-slate-400 text-center mt-1.5">
                Enter untuk kirim · Shift+Enter untuk baris baru
              </p>
            </form>
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
};
