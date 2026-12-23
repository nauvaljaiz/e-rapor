import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { EASE_SMOOTH } from './MotionPrimitives';
import {
  dismissNotification,
  getNotificationsSnapshot,
  subscribeNotifications,
  type AppNotification,
  type NotificationVariant,
} from '../../utils/notifications';

const VARIANT_STYLES: Record<
  NotificationVariant,
  {
    container: string;
    iconWrap: string;
    title: string;
    badge: string;
    Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  }
> = {
  success: {
    container: 'bg-white/95 border-emerald-200',
    iconWrap: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
    title: 'text-slate-900',
    badge: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    Icon: CheckCircle2,
  },
  error: {
    container: 'bg-white/95 border-rose-200',
    iconWrap: 'bg-rose-50 text-rose-700 border-rose-200/80',
    title: 'text-slate-900',
    badge: 'bg-rose-50 text-rose-800 border-rose-200',
    Icon: AlertCircle,
  },
  warning: {
    container: 'bg-white/95 border-amber-200',
    iconWrap: 'bg-amber-50 text-amber-700 border-amber-200/80',
    title: 'text-slate-900',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    Icon: AlertTriangle,
  },
  info: {
    container: 'bg-white/95 border-sky-200',
    iconWrap: 'bg-sky-50 text-sky-700 border-sky-200/80',
    title: 'text-slate-900',
    badge: 'bg-sky-50 text-sky-800 border-sky-200',
    Icon: Info,
  },
};

const NotificationCard: React.FC<{ item: AppNotification }> = ({ item }) => {
  const [paused, setPaused] = useState(false);
  const style = VARIANT_STYLES[item.variant];
  const Icon = style.Icon;

  useEffect(() => {
    if (paused || item.durationMs <= 0) return;
    const timer = window.setTimeout(() => {
      dismissNotification(item.id);
    }, item.durationMs);
    return () => window.clearTimeout(timer);
  }, [item.id, item.durationMs, item.updatedAt, paused]);

  const role = item.variant === 'error' || item.variant === 'warning' ? 'alert' : 'status';
  const ariaLive = item.variant === 'error' ? 'assertive' : 'polite';

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: -12, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -8, scale: 0.97 }}
      transition={{ duration: 0.2, ease: EASE_SMOOTH }}
      role={role}
      aria-live={ariaLive}
      aria-atomic="true"
      data-testid={`app-popup-${item.variant}`}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className={`pointer-events-auto w-full rounded-xl border backdrop-blur-md shadow-[0_14px_34px_-12px_rgba(15,23,42,0.18),0_4px_12px_-4px_rgba(15,23,42,0.08)] p-3.5 flex items-start gap-3 ${style.container}`}
    >
      <div
        className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${style.iconWrap}`}
      >
        <Icon className="w-4 h-4" aria-hidden={true} />
      </div>

      <div className="min-w-0 flex-1 pt-0.5">
        <div className="flex items-center gap-2">
          <span className={`text-[13px] font-semibold leading-tight ${style.title}`}>
            {item.title}
          </span>
          {item.count > 1 && (
            <span
              className={`px-1.5 py-0.5 text-[10px] font-semibold tabular-nums rounded border ${style.badge}`}
            >
              ×{item.count}
            </span>
          )}
        </div>
        <p className="mt-1 text-xs leading-relaxed text-slate-600 break-words">
          {item.message}
        </p>
      </div>

      <button
        type="button"
        onClick={() => dismissNotification(item.id)}
        aria-label="Tutup notifikasi"
        data-testid="app-popup-close"
        className="min-h-[32px] min-w-[32px] -mt-1 -mr-1 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 transition-colors shrink-0"
      >
        <X className="w-4 h-4" aria-hidden={true} />
      </button>
    </motion.div>
  );
};

export const NotificationViewport: React.FC = () => {
  const notifications = useSyncExternalStore(
    subscribeNotifications,
    getNotificationsSnapshot,
    getNotificationsSnapshot,
  );

  useEffect(() => {
    if (notifications.length === 0) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        const latest = notifications[0];
        if (latest) {
          dismissNotification(latest.id);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [notifications]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      data-testid="app-popup-viewport"
      className="no-print pointer-events-none fixed z-[75] inset-x-3 top-3 sm:inset-x-auto sm:top-4 sm:right-4 sm:w-[400px] max-w-[calc(100vw-1.5rem)] flex flex-col gap-2.5"
    >
      <AnimatePresence initial={false} mode="popLayout">
        {notifications.map((item) => (
          <NotificationCard key={item.id} item={item} />
        ))}
      </AnimatePresence>
    </div>,
    document.body,
  );
};
