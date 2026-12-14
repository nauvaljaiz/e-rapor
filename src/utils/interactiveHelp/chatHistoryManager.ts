import { reconcileGuideSessionVersion } from './guideEngine';
import { getGuideById } from './guidesCatalog';
import type { HelpConversation, TodoItem } from './types';

export type HistoryDateGroupKey =
  | 'Hari ini'
  | 'Kemarin'
  | '7 hari terakhir'
  | 'Bulan sebelumnya';

export interface GroupedConversations {
  group: HistoryDateGroupKey;
  items: HelpConversation[];
}

export function getDateGroupForIso(
  isoString: string,
  nowDate: Date = new Date(),
): HistoryDateGroupKey {
  const target = new Date(isoString);
  if (Number.isNaN(target.getTime())) return 'Bulan sebelumnya';

  const startOfToday = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate()).getTime();
  const startOfTarget = new Date(
    target.getFullYear(),
    target.getMonth(),
    target.getDate(),
  ).getTime();

  const diffDays = Math.floor((startOfToday - startOfTarget) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return 'Hari ini';
  if (diffDays === 1) return 'Kemarin';
  if (diffDays <= 7) return '7 hari terakhir';
  return 'Bulan sebelumnya';
}

export function groupConversationsByDate(
  conversations: HelpConversation[],
  nowDate: Date = new Date(),
): GroupedConversations[] {
  const order: HistoryDateGroupKey[] = [
    'Hari ini',
    'Kemarin',
    '7 hari terakhir',
    'Bulan sebelumnya',
  ];
  const buckets = new Map<HistoryDateGroupKey, HelpConversation[]>();
  for (const k of order) buckets.set(k, []);

  const sorted = conversations
    .slice()
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  for (const conv of sorted) {
    const group = getDateGroupForIso(conv.updatedAt, nowDate);
    buckets.get(group)!.push(conv);
  }

  return order
    .map((group) => ({ group, items: buckets.get(group)! }))
    .filter((g) => g.items.length > 0);
}

export function searchConversations(
  conversations: HelpConversation[],
  query: string,
): HelpConversation[] {
  const clean = query.trim().toLowerCase();
  if (!clean) {
    return conversations.slice().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
  return conversations
    .filter((conv) => {
      if (conv.title.toLowerCase().includes(clean)) return true;
      if (conv.activeGuide?.title.toLowerCase().includes(clean)) return true;
      return conv.messages.some((m) => m.content.toLowerCase().includes(clean));
    })
    .slice()
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function renameConversation(
  conversations: HelpConversation[],
  conversationId: string,
  newTitle: string,
  nowIso: string = new Date().toISOString(),
): HelpConversation[] {
  const trimmed = newTitle.trim().slice(0, 80);
  if (!trimmed) return conversations;
  return conversations.map((c) =>
    c.id === conversationId ? { ...c, title: trimmed, updatedAt: nowIso } : c,
  );
}

export function deleteSingleConversation(params: {
  conversations: HelpConversation[];
  todos: TodoItem[];
  activeConversationId: string | null;
  targetConversationId: string;
}): {
  conversations: HelpConversation[];
  todos: TodoItem[];
  activeConversationId: string | null;
} {
  const remaining = params.conversations.filter((c) => c.id !== params.targetConversationId);
  // Keep user's To-Dos intact without broken link references
  const updatedTodos = params.todos.map((t) =>
    t.conversationId === params.targetConversationId ? { ...t, conversationId: undefined } : t,
  );
  const nextActive =
    params.activeConversationId === params.targetConversationId
      ? remaining[0]?.id ?? null
      : params.activeConversationId;

  return {
    conversations: remaining,
    todos: updatedTodos,
    activeConversationId: nextActive,
  };
}

export function deriveAutoConversationTitle(userPrompt: string): string {
  const clean = userPrompt.replace(/\s+/g, ' ').trim();
  if (!clean) return 'Percakapan Baru';
  return clean.length > 48 ? `${clean.slice(0, 45)}...` : clean;
}

export function reconcileConversationsWithCatalog(
  conversations: HelpConversation[],
  nowIso: string = new Date().toISOString(),
): HelpConversation[] {
  return conversations.map((conv) => {
    if (!conv.activeGuide) return conv;
    const latest = getGuideById(conv.activeGuide.guideId);
    if (!latest) return conv;
    const updatedGuide = reconcileGuideSessionVersion(conv.activeGuide, latest, nowIso);
    if (updatedGuide === conv.activeGuide) return conv;
    return {
      ...conv,
      activeGuide: updatedGuide,
    };
  });
}
