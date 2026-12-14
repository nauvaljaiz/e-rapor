import { buildChecklistStates, computeChecklistProgress } from './checklistEngine';
import type {
  ActiveGuideSession,
  ChecklistItemState,
  GuideDefinition,
  HelpCategoryId,
  TodoItem,
  TodoPriority,
  TodoStatus,
} from './types';

export interface TodoFilterOptions {
  status?: TodoStatus | 'all';
  category?: HelpCategoryId | 'all';
  search?: string;
}

function deriveTodoStatusFromChecklist(
  checklist: ChecklistItemState[],
  currentStatus: TodoStatus,
): TodoStatus {
  if (currentStatus === 'dibatalkan' || currentStatus === 'menunggu') {
    return currentStatus;
  }
  const progress = computeChecklistProgress(checklist);
  if (progress.total > 0 && progress.allDone) {
    return 'selesai';
  }
  if (progress.done > 0) {
    return 'sedang_dikerjakan';
  }
  return 'belum_dimulai';
}

export function createTodoFromGuide(params: {
  guide: GuideDefinition;
  guideSession?: ActiveGuideSession | null;
  conversationId?: string;
  priority?: TodoPriority;
  userNote?: string;
  nowIso?: string;
}): TodoItem {
  const nowIso = params.nowIso || new Date().toISOString();
  const checklistMap = params.guideSession?.checklistState || {};
  const checklist = buildChecklistStates(params.guide, checklistMap);
  const derivedStatus = deriveTodoStatusFromChecklist(checklist, 'belum_dimulai');

  return {
    id: `todo-${params.guide.id}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    title: params.guide.title,
    category: params.guide.category,
    status: derivedStatus,
    priority: params.priority || 'normal',
    guideId: params.guide.id,
    guideVersion: params.guide.version,
    conversationId: params.conversationId,
    checklist,
    userNote: params.userNote || '',
    createdAt: nowIso,
    updatedAt: nowIso,
    completedAt: derivedStatus === 'selesai' ? nowIso : undefined,
  };
}

export function toggleTodoChecklistItem(
  todo: TodoItem,
  itemId: string,
  nextDone?: boolean,
  nowIso: string = new Date().toISOString(),
): TodoItem {
  const checklist = todo.checklist.map((item) => {
    if (item.id !== itemId) return item;
    return {
      ...item,
      done: typeof nextDone === 'boolean' ? nextDone : !item.done,
    };
  });

  const nextStatus = deriveTodoStatusFromChecklist(checklist, todo.status);
  return {
    ...todo,
    checklist,
    status: nextStatus,
    updatedAt: nowIso,
    completedAt: nextStatus === 'selesai' ? todo.completedAt || nowIso : undefined,
  };
}

export function syncTodoWithGuideSession(
  todo: TodoItem,
  session: ActiveGuideSession,
  guide: GuideDefinition,
  nowIso: string = new Date().toISOString(),
): TodoItem {
  if (todo.guideId !== session.guideId) return todo;
  const checklist = buildChecklistStates(guide, session.checklistState);
  let nextStatus: TodoStatus;
  if (session.status === 'cancelled') {
    nextStatus = 'dibatalkan';
  } else if (session.status === 'completed') {
    nextStatus = 'selesai';
  } else if (session.status === 'paused') {
    nextStatus = todo.status === 'menunggu' ? 'menunggu' : 'sedang_dikerjakan';
  } else {
    nextStatus = deriveTodoStatusFromChecklist(checklist, todo.status);
  }

  return {
    ...todo,
    guideVersion: guide.version,
    checklist,
    status: nextStatus,
    updatedAt: nowIso,
    completedAt: nextStatus === 'selesai' ? todo.completedAt || nowIso : undefined,
  };
}

export function updateTodoStatus(
  todo: TodoItem,
  status: TodoStatus,
  nowIso: string = new Date().toISOString(),
): TodoItem {
  let checklist = todo.checklist;
  if (status === 'selesai') {
    checklist = todo.checklist.map((item) => ({ ...item, done: true }));
  }
  return {
    ...todo,
    status,
    checklist,
    updatedAt: nowIso,
    completedAt: status === 'selesai' ? todo.completedAt || nowIso : undefined,
  };
}

export function updateTodoPriority(
  todo: TodoItem,
  priority: TodoPriority,
  nowIso: string = new Date().toISOString(),
): TodoItem {
  return {
    ...todo,
    priority,
    updatedAt: nowIso,
  };
}

export function updateTodoNote(
  todo: TodoItem,
  userNote: string,
  nowIso: string = new Date().toISOString(),
): TodoItem {
  return {
    ...todo,
    userNote: userNote.slice(0, 600),
    updatedAt: nowIso,
  };
}

export function filterTodos(todos: TodoItem[], options: TodoFilterOptions = {}): TodoItem[] {
  const statusFilter = options.status || 'all';
  const categoryFilter = options.category || 'all';
  const query = (options.search || '').trim().toLowerCase();

  return todos
    .filter((todo) => {
      if (statusFilter !== 'all' && todo.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && todo.category !== categoryFilter) return false;
      if (query) {
        const hay = `${todo.title} ${todo.userNote} ${todo.checklist.map((c) => c.label).join(' ')}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    })
    .slice()
    .sort((a, b) => {
      const doneA = a.status === 'selesai' || a.status === 'dibatalkan' ? 1 : 0;
      const doneB = b.status === 'selesai' || b.status === 'dibatalkan' ? 1 : 0;
      if (doneA !== doneB) return doneA - doneB;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
}

export const TODO_STATUS_LABELS: Record<TodoStatus, string> = {
  belum_dimulai: 'Belum dimulai',
  sedang_dikerjakan: 'Sedang dikerjakan',
  menunggu: 'Menunggu',
  selesai: 'Selesai',
  dibatalkan: 'Dibatalkan',
};

export const TODO_PRIORITY_LABELS: Record<TodoPriority, string> = {
  rendah: 'Rendah',
  normal: 'Normal',
  tinggi: 'Tinggi',
};
