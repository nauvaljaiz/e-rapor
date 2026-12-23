import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { EASE_SMOOTH } from './MotionPrimitives';

export type ConfirmModalVariant = 'primary' | 'success' | 'danger';

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  description: React.ReactNode;
  variant?: ConfirmModalVariant;
  confirmLabel?: string;
  cancelLabel?: string;
  isProcessing?: boolean;
  confirmDisabled?: boolean;
  confirmTestId?: string;
  onCancel: () => void;
  onConfirm: () => void | Promise<void>;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  description,
  variant = 'primary',
  confirmLabel = 'Ya, Lanjutkan',
  cancelLabel = 'Batal',
  isProcessing = false,
  confirmDisabled = false,
  confirmTestId,
  onCancel,
  onConfirm,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isProcessing) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isProcessing, onCancel]);

  const variantStyles =
    variant === 'danger'
      ? {
          iconWrap: 'bg-rose-100 text-rose-700 border-rose-200',
          confirmBtn: 'bg-rose-700 hover:bg-rose-800 text-white focus:ring-rose-600',
          Icon: AlertTriangle,
        }
      : variant === 'success'
        ? {
            iconWrap: 'bg-emerald-100 text-emerald-700 border-emerald-200',
            confirmBtn: 'bg-emerald-700 hover:bg-emerald-800 text-white focus:ring-emerald-600',
            Icon: CheckCircle2,
          }
        : {
            iconWrap: 'bg-sky-100 text-sky-800 border-sky-200',
            confirmBtn: 'bg-sky-800 hover:bg-sky-900 text-white focus:ring-sky-700',
            Icon: Info,
          };

  const Icon = variantStyles.Icon;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="confirm-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: EASE_SMOOTH }}
          onClick={() => {
            if (!isProcessing) onCancel();
          }}
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <motion.div
            key="confirm-modal-card"
            role={variant === 'danger' ? 'alertdialog' : 'dialog'}
            aria-modal="true"
            aria-labelledby="confirm-modal-title"
            aria-describedby="confirm-modal-desc"
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 6 }}
            transition={{ duration: 0.18, ease: EASE_SMOOTH }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white border border-slate-200/80 rounded-xl shadow-lg overflow-hidden"
          >
            <div className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${variantStyles.iconWrap}`}
                  >
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h3
                      id="confirm-modal-title"
                      className="text-base font-bold text-slate-900 leading-snug"
                    >
                      {title}
                    </h3>
                    <div
                      id="confirm-modal-desc"
                      className="text-xs sm:text-[13px] text-slate-600 mt-1.5 leading-relaxed"
                    >
                      {description}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={onCancel}
                  aria-label="Tutup modal konfirmasi"
                  className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors shrink-0 disabled:opacity-40"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2">
              <button
                type="button"
                disabled={isProcessing}
                onClick={onCancel}
                className="w-full sm:w-auto min-h-[40px] sm:min-h-0 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 disabled:opacity-50 transition-colors"
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                data-testid={confirmTestId}
                disabled={isProcessing || confirmDisabled}
                onClick={() => void onConfirm()}
                className={`w-full sm:w-auto min-h-[40px] sm:min-h-0 px-4 py-2 text-xs font-medium rounded-lg focus:outline-none focus:ring-2 focus:ring-offset-1 disabled:opacity-50 transition-colors ${variantStyles.confirmBtn}`}
              >
                {isProcessing ? 'Memproses...' : confirmLabel}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
