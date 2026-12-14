import {
  areStepRequiredItemsDone,
  buildChecklistStates,
  computeChecklistProgress,
  toggleChecklistMapItem,
  type ChecklistProgressSummary,
} from './checklistEngine';
import type { ActiveGuideSession, GuideDefinition, GuideStepDefinition } from './types';

export interface GuideAdvanceResult {
  session: ActiveGuideSession;
  blockedReason?: string;
  requiresRiskConfirmation?: {
    stepId: string;
    warningText: string;
  };
  completedNow: boolean;
}

export function createGuideSession(
  guide: GuideDefinition,
  nowIso: string = new Date().toISOString(),
  existingChecklist?: Record<string, boolean>,
): ActiveGuideSession {
  const initialMap: Record<string, boolean> = {};
  for (const step of guide.steps) {
    for (const item of step.checklist) {
      initialMap[item.id] = Boolean(existingChecklist?.[item.id]);
    }
  }
  for (const vItem of guide.verificationChecklist) {
    initialMap[vItem.id] = Boolean(existingChecklist?.[vItem.id]);
  }

  return {
    guideId: guide.id,
    guideVersion: guide.version,
    title: guide.title,
    currentStepIndex: 0,
    status: 'active',
    checklistState: initialMap,
    skippedStepIds: [],
    confirmedRiskAck: false,
    startedAt: nowIso,
    updatedAt: nowIso,
  };
}

export function reconcileGuideSessionVersion(
  session: ActiveGuideSession,
  latestGuide: GuideDefinition,
  nowIso: string = new Date().toISOString(),
): ActiveGuideSession {
  if (session.guideVersion === latestGuide.version) {
    return session;
  }

  const nextChecklist: Record<string, boolean> = {};
  for (const step of latestGuide.steps) {
    for (const item of step.checklist) {
      nextChecklist[item.id] = Boolean(session.checklistState[item.id]);
    }
  }
  for (const vItem of latestGuide.verificationChecklist) {
    nextChecklist[vItem.id] = Boolean(session.checklistState[vItem.id]);
  }

  const boundedStepIndex = Math.max(
    0,
    Math.min(session.currentStepIndex, Math.max(0, latestGuide.steps.length - 1)),
  );

  return {
    ...session,
    guideVersion: latestGuide.version,
    title: latestGuide.title,
    currentStepIndex: boundedStepIndex,
    checklistState: nextChecklist,
    versionUpdatedNotice: `Panduan "${latestGuide.title}" telah diperbarui ke versi v${latestGuide.version}. Progres checklist Bapak/Ibu yang sudah dicentang tetap dipertahankan.`,
    updatedAt: nowIso,
  };
}

export function getCurrentGuideStep(
  session: ActiveGuideSession,
  guide: GuideDefinition,
): GuideStepDefinition | null {
  return guide.steps[session.currentStepIndex] || null;
}

export function getGuideProgress(
  session: ActiveGuideSession,
  guide: GuideDefinition,
): ChecklistProgressSummary {
  const items = buildChecklistStates(guide, session.checklistState);
  return computeChecklistProgress(items);
}

export function toggleGuideChecklistItem(
  session: ActiveGuideSession,
  itemId: string,
  nextValue?: boolean,
  nowIso: string = new Date().toISOString(),
): ActiveGuideSession {
  return {
    ...session,
    checklistState: toggleChecklistMapItem(session.checklistState, itemId, nextValue),
    updatedAt: nowIso,
  };
}

export function markCurrentStepDoneAndAdvance(
  session: ActiveGuideSession,
  guide: GuideDefinition,
  nowIso: string = new Date().toISOString(),
  acknowledgeRisk: boolean = false,
): GuideAdvanceResult {
  const step = getCurrentGuideStep(session, guide);
  if (!step) {
    return { session, completedNow: false };
  }

  if (step.isDestructiveOrBulk && step.riskWarning && !acknowledgeRisk && !session.confirmedRiskAck) {
    return {
      session,
      requiresRiskConfirmation: {
        stepId: step.id,
        warningText: step.riskWarning,
      },
      completedNow: false,
    };
  }

  // Mark checklist items on this step as completed when user clicks "Tandai selesai"
  let nextMap = { ...session.checklistState };
  for (const item of step.checklist) {
    nextMap = { ...nextMap, [item.id]: true };
  }

  const isLastStep = session.currentStepIndex >= guide.steps.length - 1;
  if (!isLastStep) {
    return {
      session: {
        ...session,
        status: 'active',
        currentStepIndex: session.currentStepIndex + 1,
        checklistState: nextMap,
        confirmedRiskAck: acknowledgeRisk ? true : session.confirmedRiskAck,
        updatedAt: nowIso,
      },
      completedNow: false,
    };
  }

  // Check if all required checklist items including verification items are satisfied
  // When finishing last step, automatically check verification items only if user explicitly finishes
  for (const vItem of guide.verificationChecklist) {
    nextMap = { ...nextMap, [vItem.id]: true };
  }

  return {
    session: {
      ...session,
      status: 'completed',
      checklistState: nextMap,
      confirmedRiskAck: acknowledgeRisk ? true : session.confirmedRiskAck,
      updatedAt: nowIso,
      completedAt: nowIso,
    },
    completedNow: true,
  };
}

export function goToNextGuideStep(
  session: ActiveGuideSession,
  guide: GuideDefinition,
  nowIso: string = new Date().toISOString(),
): GuideAdvanceResult {
  const step = getCurrentGuideStep(session, guide);
  if (!step) {
    return { session, completedNow: false };
  }

  if (step.required && !areStepRequiredItemsDone(step.checklist, session.checklistState)) {
    return {
      session,
      blockedReason:
        `Langkah "${step.title}" bersifat wajib. Silakan centang semua item wajib atau klik **Tandai Langkah Selesai** sebelum lanjut ke langkah berikutnya.`,
      completedNow: false,
    };
  }

  const isLastStep = session.currentStepIndex >= guide.steps.length - 1;
  if (!isLastStep) {
    return {
      session: {
        ...session,
        status: 'active',
        currentStepIndex: session.currentStepIndex + 1,
        updatedAt: nowIso,
      },
      completedNow: false,
    };
  }

  const items = buildChecklistStates(guide, session.checklistState);
  const progress = computeChecklistProgress(items);
  if (!progress.allRequiredDone) {
    return {
      session,
      blockedReason:
        'Masih ada item wajib atau verifikasi akhir pada checklist yang belum dicentang. Pastikan seluruh langkah wajib sudah dikerjakan sebelum menyelesaikan panduan.',
      completedNow: false,
    };
  }

  return {
    session: {
      ...session,
      status: 'completed',
      updatedAt: nowIso,
      completedAt: nowIso,
    },
    completedNow: true,
  };
}

export function goToPreviousGuideStep(
  session: ActiveGuideSession,
  nowIso: string = new Date().toISOString(),
): ActiveGuideSession {
  return {
    ...session,
    status: 'active',
    currentStepIndex: Math.max(0, session.currentStepIndex - 1),
    updatedAt: nowIso,
  };
}

export function skipCurrentGuideStep(
  session: ActiveGuideSession,
  guide: GuideDefinition,
  nowIso: string = new Date().toISOString(),
): GuideAdvanceResult {
  const step = getCurrentGuideStep(session, guide);
  if (!step) {
    return { session, completedNow: false };
  }

  if (step.required) {
    return {
      session,
      blockedReason:
        `Langkah "${step.title}" termasuk langkah penting/wajib sehingga tidak dapat dilewati. Jika Bapak/Ibu ingin berhenti sejenak, pilih **Hentikan Sementara**.`,
      completedNow: false,
    };
  }

  const skippedStepIds = session.skippedStepIds.includes(step.id)
    ? session.skippedStepIds
    : [...session.skippedStepIds, step.id];

  const isLastStep = session.currentStepIndex >= guide.steps.length - 1;
  if (!isLastStep) {
    return {
      session: {
        ...session,
        status: 'active',
        currentStepIndex: session.currentStepIndex + 1,
        skippedStepIds,
        updatedAt: nowIso,
      },
      completedNow: false,
    };
  }

  return {
    session: {
      ...session,
      skippedStepIds,
      updatedAt: nowIso,
    },
    completedNow: false,
  };
}

export function pauseGuideSession(
  session: ActiveGuideSession,
  nowIso: string = new Date().toISOString(),
): ActiveGuideSession {
  return {
    ...session,
    status: 'paused',
    updatedAt: nowIso,
  };
}

export function resumeGuideSession(
  session: ActiveGuideSession,
  nowIso: string = new Date().toISOString(),
): ActiveGuideSession {
  if (session.status === 'completed' || session.status === 'cancelled') {
    return session;
  }
  return {
    ...session,
    status: 'active',
    updatedAt: nowIso,
  };
}

export function cancelGuideSession(
  session: ActiveGuideSession,
  nowIso: string = new Date().toISOString(),
): ActiveGuideSession {
  return {
    ...session,
    status: 'cancelled',
    updatedAt: nowIso,
  };
}

export function jumpToGuideStep(
  session: ActiveGuideSession,
  guide: GuideDefinition,
  targetIndex: number,
  nowIso: string = new Date().toISOString(),
): ActiveGuideSession {
  const safeIndex = Math.max(0, Math.min(targetIndex, Math.max(0, guide.steps.length - 1)));
  return {
    ...session,
    status: 'active',
    currentStepIndex: safeIndex,
    updatedAt: nowIso,
  };
}
