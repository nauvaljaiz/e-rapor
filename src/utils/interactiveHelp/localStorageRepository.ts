import type { HelpAssistantStorageData } from './types';

export const HELP_STORAGE_SCHEMA_VERSION = 1;
const STORAGE_KEY_PREFIX = 'erapor_help_assistant_v1';

export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function getBrowserStorageAdapter(): StorageAdapter | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function createInMemoryStorageAdapter(): StorageAdapter {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

export function getAccountStorageKey(userId?: string | null): {
  accountKey: string;
  storageKey: string;
} {
  const cleanUid = (userId || '').trim();
  const accountKey = cleanUid ? `uid_${cleanUid}` : 'guest';
  return {
    accountKey,
    storageKey: `${STORAGE_KEY_PREFIX}:${accountKey}`,
  };
}

export function createEmptyStorageData(accountKey: string): HelpAssistantStorageData {
  return {
    schemaVersion: HELP_STORAGE_SCHEMA_VERSION,
    accountKey,
    activeConversationId: null,
    conversations: [],
    todos: [],
  };
}

export interface LoadStorageResult {
  data: HelpAssistantStorageData;
  corruptedRecovered: boolean;
  storageUnavailable: boolean;
}

export function loadHelpAssistantStorage(
  userId?: string | null,
  adapter: StorageAdapter | null = getBrowserStorageAdapter(),
): LoadStorageResult {
  const { accountKey, storageKey } = getAccountStorageKey(userId);
  if (!adapter) {
    return {
      data: createEmptyStorageData(accountKey),
      corruptedRecovered: false,
      storageUnavailable: true,
    };
  }

  let raw: string | null = null;
  try {
    raw = adapter.getItem(storageKey);
  } catch {
    return {
      data: createEmptyStorageData(accountKey),
      corruptedRecovered: false,
      storageUnavailable: true,
    };
  }

  if (!raw) {
    return {
      data: createEmptyStorageData(accountKey),
      corruptedRecovered: false,
      storageUnavailable: false,
    };
  }

  try {
    const parsed = JSON.parse(raw) as Partial<HelpAssistantStorageData>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !Array.isArray(parsed.conversations) ||
      !Array.isArray(parsed.todos)
    ) {
      throw new Error('Invalid storage structure');
    }

    const sanitizedConversations = parsed.conversations.filter(
      (c) => c && typeof c === 'object' && typeof c.id === 'string' && Array.isArray(c.messages),
    );
    const sanitizedTodos = parsed.todos.filter(
      (t) => t && typeof t === 'object' && typeof t.id === 'string' && Array.isArray(t.checklist),
    );

    const activeId =
      typeof parsed.activeConversationId === 'string' &&
      sanitizedConversations.some((c) => c.id === parsed.activeConversationId)
        ? parsed.activeConversationId
        : sanitizedConversations[0]?.id ?? null;

    return {
      data: {
        schemaVersion: HELP_STORAGE_SCHEMA_VERSION,
        accountKey,
        activeConversationId: activeId,
        conversations: sanitizedConversations,
        todos: sanitizedTodos,
        lastKnownContextTab: parsed.lastKnownContextTab,
      },
      corruptedRecovered: false,
      storageUnavailable: false,
    };
  } catch {
    // Corrupted JSON: reset safely so UI never crashes
    const fresh = createEmptyStorageData(accountKey);
    try {
      adapter.setItem(storageKey, JSON.stringify(fresh));
    } catch {
      // ignore write failure during recovery
    }
    return {
      data: fresh,
      corruptedRecovered: true,
      storageUnavailable: false,
    };
  }
}

export function saveHelpAssistantStorage(
  userId: string | null | undefined,
  data: HelpAssistantStorageData,
  adapter: StorageAdapter | null = getBrowserStorageAdapter(),
): boolean {
  if (!adapter) return false;
  const { accountKey, storageKey } = getAccountStorageKey(userId);
  try {
    const payload: HelpAssistantStorageData = {
      ...data,
      schemaVersion: HELP_STORAGE_SCHEMA_VERSION,
      accountKey,
    };
    adapter.setItem(storageKey, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function clearHelpAssistantStorage(
  userId: string | null | undefined,
  adapter: StorageAdapter | null = getBrowserStorageAdapter(),
): boolean {
  if (!adapter) return false;
  const { storageKey } = getAccountStorageKey(userId);
  try {
    adapter.removeItem(storageKey);
    return true;
  } catch {
    return false;
  }
}
