import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  ListTodo,
  Play,
  Search,
  Trash2,
} from 'lucide-react';
import { computeChecklistProgress } from '../../../utils/interactiveHelp/checklistEngine';
import {
  TODO_PRIORITY_LABELS,
  TODO_STATUS_LABELS,
} from '../../../utils/interactiveHelp/todoManager';
import type {
  TodoItem,
  TodoPriority,
  TodoStatus,
} from '../../../utils/interactiveHelp/types';

interface TodoDashboardPanelProps {
  todos: TodoItem[];
  largeText: boolean;
  onToggleTodoChecklist: (todoId: string, itemId: string) => void;
  onChangeStatus: (todoId: string, status: TodoStatus) => void;
  onChangePriority: (todoId: string, priority: TodoPriority) => void;
  onUpdateNote: (todoId: string, note: string) => void;
  onDeleteTodo: (todoId: string) => void;
  onResumeTodoGuide: (todo: TodoItem) => void;
  onBackToChat: () => void;
}

type SimpleTodoFilter = 'all' | 'active' | 'done';

export const TodoDashboardPanel: React.FC<TodoDashboardPanelProps> = ({
  todos,
  largeText,
  onToggleTodoChecklist,
  onChangeStatus,
  onChangePriority,
  onUpdateNote,
  onDeleteTodo,
  onResumeTodoGuide,
  onBackToChat,
}) => {
  const [filterTab, setFilterTab] = useState<SimpleTodoFilter>('all');
  const [search, setSearch] = useState('');
  const [expandedTodoIds, setExpandedTodoIds] = useState<Record<string, boolean>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const counts = useMemo(() => {
    const active = todos.filter(
      (t) => t.status !== 'selesai' && t.status !== 'dibatalkan',
    ).length;
    const done = todos.filter((t) => t.status === 'selesai').length;
    return { all: todos.length, active, done };
  }, [todos]);

  const visibleTodos = useMemo(() => {
    const q = search.trim().toLowerCase();
    return todos.filter((todo) => {
      if (filterTab === 'active' && (todo.status === 'selesai' || todo.status === 'dibatalkan')) {
        return false;
      }
      if (filterTab === 'done' && todo.status !== 'selesai') {
        return false;
      }
      if (!q) return true;
      return (
        todo.title.toLowerCase().includes(q) ||
        todo.userNote.toLowerCase().includes(q) ||
        todo.checklist.some((c) => c.label.toLowerCase().includes(q))
      );
    });
  }, [todos, filterTab, search]);

  const toggleExpand = (id: string, currentlyExpanded: boolean) => {
    setExpandedTodoIds((prev) => ({ ...prev, [id]: !currentlyExpanded }));
  };

  return (
    <div
      data-testid="assistant-todo-dashboard"
      className="flex-1 min-h-0 flex flex-col bg-white overflow-hidden"
    >
      {/* Clean Top Bar */}
      <div className="px-4 pt-3.5 pb-3 border-b border-slate-200/80 space-y-3 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm sm:text-[15px] font-bold text-slate-900">
              Daftar To-Do
            </h3>
            <p className="text-[11.5px] text-slate-500 tabular-nums mt-0.5">
              {counts.active} aktif
              <span className="mx-1.5 text-slate-300" aria-hidden="true">
                ·
              </span>
              {counts.done} selesai
            </p>
          </div>

          <button
            type="button"
            onClick={onBackToChat}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 whitespace-nowrap shrink-0 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Kembali ke Chat</span>
          </button>
        </div>

        {/* Simple Filter & Search (shown only when there are items) */}
        {todos.length > 0 && (
          <div className="space-y-2">
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: 'all', label: `Semua (${counts.all})` },
                  { id: 'active', label: `Aktif (${counts.active})` },
                  { id: 'done', label: `Selesai (${counts.done})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterTab(tab.id)}
                  className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap truncate ${
                    filterTab === tab.id
                      ? 'bg-white text-slate-900 font-semibold shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {todos.length > 3 && (
              <div className="relative">
                <Search
                  className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari pekerjaan atau checklist..."
                  aria-label="Cari daftar pekerjaan"
                  className="w-full h-8 pl-8 pr-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-sky-700"
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Scrollable Clean List */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-2.5 bg-slate-50/50">
        {visibleTodos.length === 0 ? (
          <div className="h-full min-h-[220px] flex flex-col items-center justify-center text-center px-4 py-8">
            <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mb-3">
              <ListTodo className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="text-sm font-semibold text-slate-900">
              {todos.length === 0
                ? 'Belum ada pekerjaan tersimpan'
                : 'Tidak ada pekerjaan di filter ini'}
            </div>
            <p className="text-xs text-slate-500 max-w-xs mt-1.5 leading-relaxed">
              {todos.length === 0
                ? 'Saat membuka panduan di Asisten, klik Simpan ke To-Do agar langkah dan checklist-nya tersimpan di sini.'
                : 'Coba pindah ke tab Semua untuk melihat seluruh daftar pekerjaan Bapak/Ibu.'}
            </p>
            {todos.length === 0 && (
              <button
                type="button"
                onClick={onBackToChat}
                className="mt-4 px-4 py-2 rounded-xl bg-sky-900 hover:bg-sky-950 text-white text-xs font-semibold transition-colors"
              >
                Tanya Asisten
              </button>
            )}
          </div>
        ) : (
          visibleTodos.map((todo) => {
            const progress = computeChecklistProgress(todo.checklist);
            const isDone = todo.status === 'selesai';
            const isExpanded =
              expandedTodoIds[todo.id] ?? (visibleTodos.length === 1 && !isDone);

            return (
              <div
                key={todo.id}
                data-testid={`todo-card-${todo.id}`}
                className="bg-white border border-slate-200/90 rounded-xl overflow-hidden"
              >
                {/* Clean Summary Row */}
                <div className="p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        onChangeStatus(todo.id, isDone ? 'sedang_dikerjakan' : 'selesai')
                      }
                      aria-label={isDone ? `Tandai ${todo.title} belum selesai` : `Tandai ${todo.title} selesai`}
                      className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                        isDone
                          ? 'bg-emerald-700 border-emerald-700 text-white'
                          : 'bg-white border-slate-300 hover:border-sky-700'
                      }`}
                    >
                      {isDone && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleExpand(todo.id, isExpanded)}
                      className="flex-1 min-w-0 text-left"
                    >
                      <div
                        className={`font-semibold leading-snug ${
                          largeText ? 'text-[15px]' : 'text-[13.5px]'
                        } ${isDone ? 'text-slate-500' : 'text-slate-900'}`}
                      >
                        {todo.title}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-slate-500 tabular-nums">
                        <span>
                          {progress.done}/{progress.total} checklist ({progress.percent}%)
                        </span>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span
                          className={`font-medium ${
                            isDone
                              ? 'text-emerald-700'
                              : todo.status === 'sedang_dikerjakan'
                                ? 'text-sky-800'
                                : todo.status === 'dibatalkan'
                                  ? 'text-slate-400'
                                  : 'text-amber-700'
                          }`}
                        >
                          {TODO_STATUS_LABELS[todo.status]}
                        </span>
                        {todo.priority === 'tinggi' && (
                          <>
                            <span className="text-slate-300" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-medium text-rose-700">Prioritas Tinggi</span>
                          </>
                        )}
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      {todo.guideId && (
                        <button
                          type="button"
                          onClick={() => onResumeTodoGuide(todo)}
                          title="Lanjutkan panduan ini di percakapan"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-sky-900 hover:bg-sky-950 text-white whitespace-nowrap transition-colors"
                        >
                          <Play className="w-3 h-3" aria-hidden="true" />
                          <span>Lanjut</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => toggleExpand(todo.id, isExpanded)}
                        aria-expanded={isExpanded}
                        aria-label={isExpanded ? 'Tutup rincian checklist' : 'Buka rincian checklist'}
                        className="w-8 h-8 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 inline-flex items-center justify-center transition-colors"
                      >
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="w-4 h-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Minimalist Progress Line */}
                  <div className="w-full h-1 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        isDone ? 'bg-emerald-600' : 'bg-sky-800'
                      }`}
                      style={{ width: `${progress.percent}%` }}
                    />
                  </div>
                </div>

                {/* Expandable Clean Details (Hairline separated, no nested boxes) */}
                {isExpanded && (
                  <div className="px-3.5 pb-3.5 pt-2.5 border-t border-slate-100 space-y-3">
                    {/* Flat Checklist Rows */}
                    <div className="space-y-1">
                      {todo.checklist.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          role="checkbox"
                          aria-checked={item.done}
                          onClick={() => onToggleTodoChecklist(todo.id, item.id)}
                          className={`w-full text-left px-2 py-1.5 rounded-lg flex items-start gap-2.5 transition-colors ${
                            item.done
                              ? 'bg-emerald-50/60 text-emerald-950'
                              : 'hover:bg-slate-50 text-slate-800'
                          }`}
                        >
                          <span
                            className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                              item.done
                                ? 'bg-emerald-700 border-emerald-700 text-white'
                                : 'bg-white border-slate-300'
                            }`}
                          >
                            {item.done && <Check className="w-3 h-3" aria-hidden="true" />}
                          </span>
                          <span
                            className={`flex-1 min-w-0 leading-snug ${
                              largeText ? 'text-[13.5px]' : 'text-xs'
                            } ${item.done ? 'font-medium' : ''}`}
                          >
                            {item.label}
                          </span>
                        </button>
                      ))}
                    </div>

                    {/* Compact Note + Inline Status/Priority/Delete */}
                    <div className="pt-2 border-t border-slate-100 space-y-2">
                      <input
                        type="text"
                        value={todo.userNote}
                        onChange={(e) => onUpdateNote(todo.id, e.target.value)}
                        placeholder="Catatan pribadi (opsional)..."
                        aria-label={`Catatan untuk ${todo.title}`}
                        maxLength={600}
                        className="w-full h-8 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-sky-700"
                      />

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
                        <div className="flex items-center gap-2">
                          <select
                            aria-label="Ubah status"
                            value={todo.status}
                            onChange={(e) => onChangeStatus(todo.id, e.target.value as TodoStatus)}
                            className="h-7 px-2 rounded-md bg-slate-50 border border-slate-200 font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-700"
                          >
                            {(Object.keys(TODO_STATUS_LABELS) as TodoStatus[]).map((st) => (
                              <option key={st} value={st}>
                                {TODO_STATUS_LABELS[st]}
                              </option>
                            ))}
                          </select>

                          <select
                            aria-label="Ubah prioritas"
                            value={todo.priority}
                            onChange={(e) =>
                              onChangePriority(todo.id, e.target.value as TodoPriority)
                            }
                            className="h-7 px-2 rounded-md bg-slate-50 border border-slate-200 font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-700"
                          >
                            {(Object.keys(TODO_PRIORITY_LABELS) as TodoPriority[]).map((p) => (
                              <option key={p} value={p}>
                                Prioritas: {TODO_PRIORITY_LABELS[p]}
                              </option>
                            ))}
                          </select>
                        </div>

                        {confirmDeleteId === todo.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteTodo(todo.id);
                                setConfirmDeleteId(null);
                              }}
                              className="px-2 py-1 rounded bg-rose-700 text-white font-semibold"
                            >
                              Ya, Hapus
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 rounded bg-slate-100 text-slate-700"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(todo.id)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-rose-700 hover:bg-rose-50 rounded-md font-medium transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Hapus</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
