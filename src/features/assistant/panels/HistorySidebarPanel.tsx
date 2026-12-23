import React, { useMemo, useState } from 'react';
import {
  Check,
  MessageSquare,
  Pencil,
  Play,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  groupConversationsByDate,
  searchConversations,
} from '../../../utils/interactiveHelp/chatHistoryManager';
import type { HelpConversation, TodoItem } from '../../../utils/interactiveHelp/types';

interface HistorySidebarPanelProps {
  conversations: HelpConversation[];
  activeConversationId: string | null;
  todos: TodoItem[];
  mainMode: 'chat' | 'todo';
  onSelectMainMode: (mode: 'chat' | 'todo') => void;
  onSelectConversation: (conversationId: string) => void;
  onCreateNewConversation: () => void;
  onRenameConversation: (conversationId: string, title: string) => void;
  onDeleteConversation: (conversationId: string) => void;
  onDeleteAllHistory: () => void;
}

const GROUP_DISPLAY_LABELS: Record<string, string> = {
  'Hari Ini': 'Hari ini',
  Kemarin: 'Kemarin',
  'Lebih Lama': 'Sebelumnya',
};

export const HistorySidebarPanel: React.FC<HistorySidebarPanelProps> = ({
  conversations,
  activeConversationId,
  mainMode,
  onSelectMainMode,
  onSelectConversation,
  onCreateNewConversation,
  onRenameConversation,
  onDeleteConversation,
  onDeleteAllHistory,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyUnfinishedGuides, setOnlyUnfinishedGuides] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const unfinishedCount = useMemo(
    () =>
      conversations.filter(
        (c) =>
          c.activeGuide &&
          (c.activeGuide.status === 'active' || c.activeGuide.status === 'paused'),
      ).length,
    [conversations],
  );

  const filtered = useMemo(() => {
    const byQuery = searchConversations(conversations, searchQuery);
    if (!onlyUnfinishedGuides) return byQuery;
    return byQuery.filter(
      (c) =>
        c.activeGuide &&
        (c.activeGuide.status === 'active' || c.activeGuide.status === 'paused'),
    );
  }, [conversations, searchQuery, onlyUnfinishedGuides]);

  const grouped = useMemo(() => groupConversationsByDate(filtered), [filtered]);
  const showGroupHeaders = grouped.length > 1;

  return (
    <aside
      data-testid="assistant-history-sidebar"
      aria-label="Riwayat percakapan"
      className="h-full flex flex-col bg-white border-r border-slate-200/80 min-h-0"
    >
      {/* Clean Top Bar */}
      <div className="px-4 pt-3.5 pb-3 border-b border-slate-200/80 space-y-2.5 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-display text-sm sm:text-[15px] font-bold text-slate-900">
              Riwayat Chat
            </h3>
            <p className="text-[11.5px] text-slate-500 tabular-nums mt-0.5 truncate">
              {conversations.length} percakapan
              {unfinishedCount > 0 && (
                <>
                  <span className="mx-1.5 text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-sky-800 font-medium">
                    {unfinishedCount} panduan berjalan
                  </span>
                </>
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              onSelectMainMode('chat');
              onCreateNewConversation();
            }}
            data-testid="assistant-new-chat-button"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-900 hover:bg-sky-950 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Chat Baru</span>
          </button>
        </div>

        {/* Search & Optional Unfinished Guide Filter (only shown when useful) */}
        {(conversations.length > 1 || unfinishedCount > 0) && (
          <div className="space-y-2">
            {conversations.length > 1 && (
              <div className="relative">
                <Search
                  className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari percakapan..."
                  aria-label="Cari riwayat percakapan"
                  className="w-full h-8 pl-8 pr-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-sky-700"
                />
              </div>
            )}

            {unfinishedCount > 0 && conversations.length > 1 && (
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setOnlyUnfinishedGuides(false)}
                  className={`py-1 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    !onlyUnfinishedGuides
                      ? 'bg-white text-slate-900 font-semibold shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Semua ({conversations.length})
                </button>
                <button
                  type="button"
                  onClick={() => setOnlyUnfinishedGuides(true)}
                  className={`py-1 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    onlyUnfinishedGuides
                      ? 'bg-white text-sky-950 font-semibold shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Panduan ({unfinishedCount})
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Scrollable Conversation List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3 min-h-0 bg-slate-50/40">
        {grouped.length === 0 ? (
          <div className="h-full min-h-[180px] flex flex-col items-center justify-center text-center px-4 py-8">
            <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mb-2.5">
              <MessageSquare className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="text-sm font-semibold text-slate-800">
              {searchQuery.trim()
                ? 'Percakapan tidak ditemukan'
                : 'Belum ada riwayat chat'}
            </div>
            <p className="text-xs text-slate-500 mt-1 max-w-xs leading-relaxed">
              {searchQuery.trim()
                ? 'Coba kata kunci lain untuk mencari percakapan sebelumnya.'
                : 'Percakapan Bapak/Ibu dengan asisten akan tersimpan otomatis di sini.'}
            </p>
          </div>
        ) : (
          grouped.map(({ group, items }) => (
            <div key={group} className="space-y-1.5">
              {showGroupHeaders && (
                <div className="px-1.5 text-[11.5px] font-semibold text-slate-500">
                  {GROUP_DISPLAY_LABELS[group] || group}
                </div>
              )}

              {items.map((conv) => {
                const isActive = conv.id === activeConversationId && mainMode === 'chat';
                const isEditing = editingId === conv.id;
                const isConfirmDelete = confirmDeleteId === conv.id;
                const guideStatus = conv.activeGuide?.status;
                const isGuideRunning =
                  guideStatus === 'active' || guideStatus === 'paused';

                return (
                  <div
                    key={conv.id}
                    className={`group rounded-xl border transition-colors ${
                      isActive
                        ? 'bg-white border-sky-300 shadow-2xs'
                        : 'bg-white/80 border-slate-200/80 hover:border-slate-300 hover:bg-white'
                    }`}
                  >
                    {isEditing ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          onRenameConversation(conv.id, editTitle);
                          setEditingId(null);
                        }}
                        className="p-2 flex items-center gap-1.5"
                      >
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          autoFocus
                          maxLength={80}
                          aria-label="Judul percakapan"
                          className="flex-1 min-w-0 h-8 px-2.5 text-xs bg-white border border-sky-400 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-700/20"
                        />
                        <button
                          type="submit"
                          aria-label="Simpan judul"
                          className="w-8 h-8 inline-flex items-center justify-center text-emerald-700 hover:bg-emerald-50 rounded-lg"
                        >
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          aria-label="Batal ubah judul"
                          className="w-8 h-8 inline-flex items-center justify-center text-slate-500 hover:bg-slate-100 rounded-lg"
                        >
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </form>
                    ) : isConfirmDelete ? (
                      <div className="p-2.5 bg-rose-50/80 rounded-xl flex items-center justify-between gap-2 text-xs">
                        <span className="text-rose-900 font-medium truncate">
                          Hapus chat ini?
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            data-testid={`confirm-delete-chat-${conv.id}`}
                            onClick={() => {
                              onDeleteConversation(conv.id);
                              setConfirmDeleteId(null);
                            }}
                            className="px-2.5 py-1 rounded-md bg-rose-700 text-white font-semibold"
                          >
                            Hapus
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1 rounded-md bg-white border border-slate-200 text-slate-700"
                          >
                            Batal
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1 pr-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectMainMode('chat');
                            onSelectConversation(conv.id);
                          }}
                          className="flex-1 min-w-0 text-left px-3 py-2.5"
                        >
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`text-[13px] truncate ${
                                isActive
                                  ? 'font-semibold text-sky-950'
                                  : 'font-medium text-slate-800'
                              }`}
                            >
                              {conv.title}
                            </span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11.5px] text-slate-500 tabular-nums">
                            <span>{conv.messages.length} pesan</span>
                            {conv.activeGuide && (
                              <>
                                <span className="text-slate-300" aria-hidden="true">
                                  ·
                                </span>
                                <span
                                  className={`inline-flex items-center gap-1 font-medium ${
                                    guideStatus === 'completed'
                                      ? 'text-emerald-700'
                                      : isGuideRunning
                                        ? 'text-sky-800'
                                        : 'text-slate-400'
                                  }`}
                                >
                                  {isGuideRunning && (
                                    <Play className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                                  )}
                                  {guideStatus === 'completed'
                                    ? 'Panduan selesai'
                                    : guideStatus === 'paused'
                                      ? 'Panduan dijeda'
                                      : guideStatus === 'active'
                                        ? 'Panduan aktif'
                                        : 'Panduan dibatalkan'}
                                </span>
                              </>
                            )}
                          </div>
                        </button>

                        <div className="flex items-center gap-0.5 shrink-0 sm:opacity-60 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(conv.id);
                              setEditTitle(conv.title);
                              setConfirmDeleteId(null);
                            }}
                            aria-label={`Ubah judul ${conv.title}`}
                            title="Ubah judul"
                            className="w-7 h-7 inline-flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg"
                          >
                            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteId(conv.id);
                              setEditingId(null);
                            }}
                            aria-label={`Hapus percakapan ${conv.title}`}
                            title="Hapus percakapan"
                            className="w-7 h-7 inline-flex items-center justify-center text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded-lg"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))
        )}
      </div>

      {/* Minimal Footer */}
      {conversations.length > 0 && (
        <div className="px-3 py-2 border-t border-slate-200/80 bg-white shrink-0">
          {confirmClearAll ? (
            <div className="rounded-lg bg-rose-50 border border-rose-200 px-2.5 py-2 flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-rose-900 truncate">
                Hapus semua ({conversations.length}) riwayat?
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  data-testid="confirm-clear-all-history"
                  onClick={() => {
                    onDeleteAllHistory();
                    setConfirmClearAll(false);
                  }}
                  className="px-2.5 py-1 rounded-md bg-rose-700 text-white font-semibold"
                >
                  Hapus
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="px-2.5 py-1 rounded-md bg-white border border-slate-200 text-slate-700"
                >
                  Batal
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClearAll(true)}
              data-testid="clear-all-history-button"
              className="w-full py-1.5 px-2.5 rounded-lg text-xs font-medium text-slate-500 hover:text-rose-700 hover:bg-rose-50 flex items-center justify-center gap-1.5 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Hapus Semua Riwayat</span>
            </button>
          )}
        </div>
      )}
    </aside>
  );
};
