import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ListChecks,
  ListTodo,
  Pause,
  Play,
  SkipForward,
  XCircle,
} from 'lucide-react';
import { isTabAllowedForContext, type AssistantContext, type AssistantTabId } from '../../../utils/assistantKnowledge';
import { computeChecklistProgress, getStepChecklistItems } from '../../../utils/interactiveHelp/checklistEngine';
import type { ActiveGuideSession, GuideDefinition } from '../../../utils/interactiveHelp/types';

interface GuideStepPanelProps {
  guide: GuideDefinition;
  session: ActiveGuideSession;
  context: AssistantContext;
  largeText: boolean;
  hasLinkedTodo: boolean;
  warningMessage?: string | null;
  pendingRiskWarning?: string | null;
  onToggleChecklistItem: (itemId: string) => void;
  onStepAction: (
    action: 'next_mark_done' | 'next_only' | 'prev' | 'skip' | 'pause' | 'resume' | 'cancel',
    acknowledgeRisk?: boolean,
  ) => void;
  onJumpToStep: (stepIndex: number) => void;
  onCreateTodo: () => void;
  onAskAboutCurrentStep: (stepTitle: string) => void;
  onNavigateTab?: (tab: AssistantTabId) => void;
}

export const GuideStepPanel: React.FC<GuideStepPanelProps> = ({
  guide,
  session,
  context,
  largeText,
  hasLinkedTodo,
  warningMessage,
  pendingRiskWarning,
  onToggleChecklistItem,
  onStepAction,
  onJumpToStep,
  onCreateTodo,
  onAskAboutCurrentStep,
  onNavigateTab,
}) => {
  const [showAllSteps, setShowAllSteps] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);

  const currentStep = guide.steps[session.currentStepIndex];
  const allItems = [
    ...guide.steps.flatMap((s) =>
      s.checklist.map((c) => ({ ...c, done: Boolean(session.checklistState[c.id]) })),
    ),
    ...guide.verificationChecklist.map((c) => ({
      ...c,
      done: Boolean(session.checklistState[c.id]),
    })),
  ];
  const progress = computeChecklistProgress(allItems);
  const stepChecklist = currentStep
    ? getStepChecklistItems(currentStep.checklist, session.checklistState, currentStep.id)
    : [];

  const canNavigateTarget =
    currentStep?.targetTab &&
    isTabAllowedForContext(currentStep.targetTab, context) &&
    onNavigateTab;

  if (session.status === 'cancelled') {
    return null;
  }

  return (
    <section
      data-testid="active-guide-card"
      aria-label={`Panduan aktif: ${guide.title}`}
      className="bg-white border border-sky-200 rounded-xl p-3 space-y-2 shadow-xs"
    >
      {/* Header + Progress Bar */}
      <div className="space-y-1.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1 flex items-center gap-1.5 text-xs text-sky-900 font-semibold pt-0.5">
            <ListChecks className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{guide.title}</span>
            <span className="font-mono text-[11px] text-slate-500 font-normal shrink-0">
              v{guide.version}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setIsCollapsed((prev) => !prev)}
            aria-expanded={!isCollapsed}
            aria-label={isCollapsed ? 'Tampilkan detail langkah' : 'Ringkas kartu langkah'}
            title={isCollapsed ? 'Tampilkan detail langkah' : 'Ringkas'}
            className="inline-flex items-center justify-center w-7 h-7 rounded-lg text-slate-600 bg-slate-50 border border-slate-200 hover:bg-slate-100 shrink-0"
          >
            {isCollapsed ? (
              <ChevronDown className="w-4 h-4" aria-hidden="true" />
            ) : (
              <ChevronUp className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-slate-600 tabular-nums">
            <span>
              Langkah {Math.min(session.currentStepIndex + 1, guide.steps.length)}/{guide.steps.length}
            </span>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span className="font-medium text-sky-900">
              Checklist: {progress.done}/{progress.total} ({progress.percent}%)
            </span>
            {session.status === 'paused' && (
              <span className="font-semibold text-amber-700">· Dijeda</span>
            )}
            {session.status === 'completed' && (
              <span className="font-semibold text-emerald-700">· Selesai</span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!hasLinkedTodo && (
              <button
                type="button"
                onClick={onCreateTodo}
                data-testid="guide-save-todo-button"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11.5px] font-medium bg-sky-50 text-sky-900 border border-sky-200 hover:bg-sky-100 whitespace-nowrap"
              >
                <ListTodo className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Simpan ke To-Do</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowAllSteps((prev) => !prev)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11.5px] font-medium bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100 whitespace-nowrap"
            >
              <span>Semua Langkah</span>
              {showAllSteps ? (
                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Real Progress Bar */}
      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            session.status === 'completed' ? 'bg-emerald-600' : 'bg-sky-800'
          }`}
          style={{ width: `${progress.percent}%` }}
        />
      </div>

      {session.versionUpdatedNotice && (
        <div className="rounded-lg bg-sky-50 border border-sky-200 px-3 py-2 text-xs text-sky-900">
          {session.versionUpdatedNotice}
        </div>
      )}

      {/* Collapsible All Steps List */}
      {!isCollapsed && showAllSteps && (
        <div className="border border-slate-200 rounded-lg bg-slate-50/70 p-2 space-y-1 max-h-44 overflow-y-auto">
          {guide.steps.map((st, idx) => {
            const isCurrent = idx === session.currentStepIndex && session.status !== 'completed';
            const stepItemsDone =
              st.checklist.length > 0 && st.checklist.every((c) => Boolean(session.checklistState[c.id]));
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => onJumpToStep(idx)}
                className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs flex items-center justify-between gap-2 transition-colors ${
                  isCurrent
                    ? 'bg-white border border-sky-300 text-sky-950 font-semibold'
                    : 'hover:bg-white text-slate-700'
                }`}
              >
                <span className="truncate">
                  {idx + 1}. {st.title}
                </span>
                <span className="text-[11px] shrink-0">
                  {stepItemsDone ? (
                    <span className="text-emerald-700 font-semibold">Selesai</span>
                  ) : st.required ? (
                    <span className="text-slate-500">Wajib</span>
                  ) : (
                    <span className="text-slate-400">Opsional</span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Paused or Active Step View */}
      {!isCollapsed &&
        (session.status === 'paused' ? (
        <div className="rounded-lg bg-amber-50/80 border border-amber-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="text-xs text-amber-950">
            Panduan sedang dijeda di <strong>Langkah {session.currentStepIndex + 1}</strong>.
            Checklist Bapak/Ibu tetap tersimpan.
          </div>
          <button
            type="button"
            onClick={() => onStepAction('resume')}
            data-testid="guide-resume-button"
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-800 hover:bg-sky-900 text-white whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Lanjutkan Panduan</span>
          </button>
        </div>
      ) : session.status === 'completed' ? (
        <div className="rounded-lg bg-emerald-50/80 border border-emerald-200 p-3 flex items-start gap-2.5 text-xs text-emerald-950">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <div className="font-semibold">Seluruh langkah panduan sudah diselesaikan.</div>
            <p className="text-emerald-900 leading-relaxed">{guide.completionMessage}</p>
          </div>
        </div>
      ) : (
        currentStep && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4
                className={`font-semibold text-slate-900 ${
                  largeText ? 'text-[15.5px]' : 'text-[13.5px]'
                }`}
              >
                {session.currentStepIndex + 1}. {currentStep.title}
              </h4>
              <span className="text-[11px] font-medium text-slate-500">
                {currentStep.required ? 'Langkah Wajib' : 'Dapat Dilewati'}
              </span>
            </div>

            {currentStep.uiLocation && (
              <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200/80 rounded-lg px-2.5 py-1.5">
                <span className="font-semibold text-slate-700">Lokasi: </span>
                {currentStep.uiLocation}
              </div>
            )}

            {/* Step Checklist Items */}
            {stepChecklist.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                  Checklist Langkah Ini
                </div>
                {stepChecklist.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="checkbox"
                    aria-checked={item.done}
                    data-testid={`guide-checklist-${item.id}`}
                    onClick={() => onToggleChecklistItem(item.id)}
                    className={`w-full text-left px-3 py-2 rounded-lg border flex items-start gap-2.5 transition-colors ${
                      item.done
                        ? 'bg-emerald-50/70 border-emerald-200 text-slate-700'
                        : 'bg-white border-slate-200 hover:border-sky-300 text-slate-800'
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
                      className={`flex-1 min-w-0 ${
                        largeText ? 'text-[14.5px]' : 'text-xs'
                      } ${item.done ? 'text-emerald-950 font-medium' : 'font-medium'}`}
                    >
                      {item.label}
                      {item.required && !item.done && (
                        <span className="ml-1 text-[11px] font-normal text-amber-700">
                          (wajib)
                        </span>
                      )}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {/* Warning / Blocked Message */}
            {warningMessage && (
              <div
                role="alert"
                className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-950"
              >
                {warningMessage}
              </div>
            )}

            {/* Destructive / Bulk Risk Confirmation */}
            {pendingRiskWarning && (
              <div
                role="alert"
                data-testid="guide-risk-warning"
                className="rounded-lg bg-rose-50 border border-rose-200 p-3 space-y-2 text-xs text-rose-950"
              >
                <div className="flex items-start gap-2 font-semibold">
                  <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>Konfirmasi Risiko Tindakan</span>
                </div>
                <p className="leading-relaxed">{pendingRiskWarning}</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-testid="guide-confirm-risk-button"
                    onClick={() => onStepAction('next_mark_done', true)}
                    className="px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white font-semibold"
                  >
                    Saya Mengerti, Tandai Selesai &amp; Lanjut
                  </button>
                </div>
              </div>
            )}

            {/* Step Controls */}
            <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {session.currentStepIndex > 0 && (
                  <button
                    type="button"
                    onClick={() => onStepAction('prev')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Sebelumnya</span>
                  </button>
                )}

                <button
                  type="button"
                  data-testid="guide-mark-step-done"
                  onClick={() => onStepAction('next_mark_done')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white"
                >
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {session.currentStepIndex >= guide.steps.length - 1
                      ? 'Selesaikan Panduan'
                      : 'Tandai Selesai & Lanjut'}
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="guide-next-step"
                  onClick={() => onStepAction('next_only')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-sky-800 hover:bg-sky-900 text-white"
                >
                  <span>Berikutnya</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>

                {!currentStep.required && session.currentStepIndex < guide.steps.length - 1 && (
                  <button
                    type="button"
                    onClick={() => onStepAction('skip')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
                  >
                    <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Lewati</span>
                  </button>
                )}

                {canNavigateTarget && currentStep.targetTab && (
                  <button
                    type="button"
                    onClick={() => onNavigateTab(currentStep.targetTab!)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-sky-50 border border-sky-200 text-sky-900 hover:bg-sky-100"
                  >
                    <span>{currentStep.actionLabel || 'Buka Menu'}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onAskAboutCurrentStep(currentStep.title)}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-sky-900 hover:bg-sky-50"
                >
                  Tanya langkah ini
                </button>
                <button
                  type="button"
                  data-testid="guide-pause-button"
                  onClick={() => onStepAction('pause')}
                  title="Hentikan sementara"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Jeda</span>
                </button>
                <button
                  type="button"
                  onClick={() => onStepAction('cancel')}
                  title="Akhiri panduan"
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium text-rose-700 hover:bg-rose-50"
                >
                  <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        )
      ))}
    </section>
  );
};
