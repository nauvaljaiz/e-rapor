import React, { useMemo, useState } from 'react';
import { Check, ClipboardCopy, X } from 'lucide-react';
import type { AssistantContext } from '../../../utils/assistantKnowledge';
import {
  buildChecklistStates,
  computeChecklistProgress,
} from '../../../utils/interactiveHelp/checklistEngine';
import {
  buildSanitizedIssueReport,
  formatIssueReportForCopy,
} from '../../../utils/interactiveHelp/troubleshootingEngine';
import type {
  ActiveGuideSession,
  ActiveTroubleshootingSession,
  ConversationalRoleFocus,
  GuideDefinition,
  TroubleshootingDefinition,
} from '../../../utils/interactiveHelp/types';

interface IssueReportCardProps {
  context: AssistantContext;
  roleFocus: ConversationalRoleFocus;
  activeGuideDef: GuideDefinition | null;
  activeGuideSession: ActiveGuideSession | null;
  activeTroubleshootingDef: TroubleshootingDefinition | null;
  activeTroubleshootingSession: ActiveTroubleshootingSession | null;
  onClose: () => void;
}

export const IssueReportCard: React.FC<IssueReportCardProps> = ({
  context,
  roleFocus,
  activeGuideDef,
  activeGuideSession,
  activeTroubleshootingDef,
  activeTroubleshootingSession,
  onClose,
}) => {
  const [userSummary, setUserSummary] = useState('');
  const [copied, setCopied] = useState(false);

  const checklistProgress = useMemo(() => {
    if (!activeGuideDef || !activeGuideSession) return null;
    const states = buildChecklistStates(activeGuideDef, activeGuideSession.checklistState);
    if (states.length === 0) return null;
    const prog = computeChecklistProgress(states);
    return `${prog.done}/${prog.total} (${prog.percent}%)`;
  }, [activeGuideDef, activeGuideSession]);

  const reportText = useMemo(() => {
    const report = buildSanitizedIssueReport({
      context,
      roleFocus,
      activeGuideTitle: activeGuideDef?.title,
      activeGuideStep:
        activeGuideDef && activeGuideSession
          ? activeGuideDef.steps[activeGuideSession.currentStepIndex]?.title
          : undefined,
      checklistCompletionText: checklistProgress ?? undefined,
      troubleshooting: activeTroubleshootingDef,
      troubleshootingSession: activeTroubleshootingSession,
      userSummary,
    });
    return formatIssueReportForCopy(report);
  }, [
    context,
    roleFocus,
    activeGuideDef,
    activeGuideSession,
    checklistProgress,
    activeTroubleshootingDef,
    activeTroubleshootingSession,
    userSummary,
  ]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(reportText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      data-testid="issue-report-panel"
      className="mx-3.5 sm:mx-4 mt-2.5 bg-white border border-rose-200 rounded-xl p-3 space-y-2 shadow-xs shrink-0"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs font-bold text-rose-900">Laporan Kendala untuk Admin</div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup panel laporan"
          className="p-1 text-slate-400 hover:text-slate-700 rounded"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
      <p className="text-[11px] text-slate-600 leading-relaxed">
        Ringkasan ini aman dikirim ke Admin Sekolah karena tidak menyertakan kata sandi, token,
        maupun nilai siswa.
      </p>
      <input
        type="text"
        value={userSummary}
        onChange={(e) => setUserSummary(e.target.value)}
        placeholder="Jelaskan singkat kendalanya..."
        aria-label="Ringkasan kendala"
        className="w-full h-8 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-sky-700"
      />
      <pre className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[10.5px] font-mono text-slate-700 whitespace-pre-wrap max-h-36 overflow-y-auto">
        {reportText}
      </pre>
      <button
        type="button"
        onClick={() => void handleCopy()}
        data-testid="copy-issue-report-button"
        className="w-full py-2 px-3 rounded-lg bg-sky-900 hover:bg-sky-950 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
      >
        {copied ? (
          <>
            <Check className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Laporan Berhasil Disalin</span>
          </>
        ) : (
          <>
            <ClipboardCopy className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Salin Laporan Kendala</span>
          </>
        )}
      </button>
    </div>
  );
};
