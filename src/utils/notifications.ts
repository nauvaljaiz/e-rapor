export type NotificationVariant = 'success' | 'error' | 'warning' | 'info';

export interface AppNotification {
  id: string;
  variant: NotificationVariant;
  title: string;
  message: string;
  durationMs: number;
  count: number;
  createdAt: number;
  updatedAt: number;
}

export interface NotifyOptions {
  title?: string;
  durationMs?: number;
}

export const MAX_VISIBLE_NOTIFICATIONS = 4;

export function defaultNotificationTitle(variant: NotificationVariant): string {
  switch (variant) {
    case 'success':
      return 'Berhasil';
    case 'error':
      return 'Gagal';
    case 'warning':
      return 'Perhatian';
    case 'info':
      return 'Informasi';
  }
}

export function defaultNotificationDuration(variant: NotificationVariant): number {
  switch (variant) {
    case 'success':
      return 4200;
    case 'error':
      return 6500;
    case 'warning':
      return 5500;
    case 'info':
      return 3600;
  }
}

export function classifyNoticeVariant(message: string): NotificationVariant {
  const lower = message.trim().toLowerCase();
  if (!lower) return 'info';

  if (
    lower.includes('gagal') ||
    lower.includes('error') ||
    lower.includes('tidak valid') ||
    lower.includes('wajib') ||
    lower.includes('salah') ||
    lower.includes('konflik') ||
    lower.includes('ditolak') ||
    lower.includes('dibatalkan')
  ) {
    return 'error';
  }

  if (
    lower.includes('tertunda') ||
    lower.includes('menunggu') ||
    lower.includes('hanya dapat') ||
    lower.includes('lokal') ||
    lower.includes('belum terverifikasi') ||
    lower.includes('peringatan')
  ) {
    return 'warning';
  }

  if (lower.includes('menyinkronkan') || lower.includes('memuat')) {
    return 'info';
  }

  return 'success';
}

export function enqueueNotification(
  list: AppNotification[],
  input: {
    variant: NotificationVariant;
    message: string;
    title?: string;
    durationMs?: number;
  },
  options?: {
    maxItems?: number;
    now?: number;
    id?: string;
  },
): AppNotification[] {
  const cleanMessage = input.message.trim();
  if (!cleanMessage) return list;

  const now = options?.now ?? Date.now();
  const maxItems = options?.maxItems ?? MAX_VISIBLE_NOTIFICATIONS;
  const title = (input.title || defaultNotificationTitle(input.variant)).trim();
  const durationMs =
    typeof input.durationMs === 'number' && input.durationMs >= 0
      ? input.durationMs
      : defaultNotificationDuration(input.variant);

  const existingIdx = list.findIndex(
    (item) => item.variant === input.variant && item.message === cleanMessage,
  );

  if (existingIdx >= 0) {
    const existing = list[existingIdx];
    const updated: AppNotification = {
      ...existing,
      title,
      durationMs,
      count: existing.count + 1,
      updatedAt: now,
    };
    const rest = list.filter((_, idx) => idx !== existingIdx);
    return [updated, ...rest].slice(0, maxItems);
  }

  const id =
    options?.id || `notif_${now}_${Math.random().toString(36).slice(2, 8)}`;

  const nextItem: AppNotification = {
    id,
    variant: input.variant,
    title,
    message: cleanMessage,
    durationMs,
    count: 1,
    createdAt: now,
    updatedAt: now,
  };

  return [nextItem, ...list].slice(0, maxItems);
}

export function removeNotification(
  list: AppNotification[],
  id: string,
): AppNotification[] {
  const next = list.filter((item) => item.id !== id);
  return next.length === list.length ? list : next;
}

type NotificationListener = () => void;

let notificationsState: AppNotification[] = [];
let sequenceCounter = 0;
const listeners = new Set<NotificationListener>();

function emitChange(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeNotifications(listener: NotificationListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getNotificationsSnapshot(): AppNotification[] {
  return notificationsState;
}

export function pushNotification(
  variant: NotificationVariant,
  message: string,
  options?: NotifyOptions,
): string | null {
  const cleanMessage = message.trim();
  if (!cleanMessage) return null;

  sequenceCounter += 1;
  const generatedId = `notif_${Date.now()}_${sequenceCounter}`;
  const next = enqueueNotification(
    notificationsState,
    {
      variant,
      message: cleanMessage,
      title: options?.title,
      durationMs: options?.durationMs,
    },
    { id: generatedId },
  );

  if (next === notificationsState) return null;
  notificationsState = next;
  emitChange();
  return notificationsState[0]?.id ?? null;
}

export function notifySuccess(message: string, options?: NotifyOptions): string | null {
  return pushNotification('success', message, options);
}

export function notifyError(message: string, options?: NotifyOptions): string | null {
  return pushNotification('error', message, options);
}

export function notifyWarning(message: string, options?: NotifyOptions): string | null {
  return pushNotification('warning', message, options);
}

export function notifyInfo(message: string, options?: NotifyOptions): string | null {
  return pushNotification('info', message, options);
}

export function notifyNotice(message: string, options?: NotifyOptions): string | null {
  const variant = classifyNoticeVariant(message);
  return pushNotification(variant, message, options);
}

export function dismissNotification(id: string): void {
  const next = removeNotification(notificationsState, id);
  if (next === notificationsState) return;
  notificationsState = next;
  emitChange();
}

export function clearNotifications(): void {
  if (notificationsState.length === 0) return;
  notificationsState = [];
  emitChange();
}
