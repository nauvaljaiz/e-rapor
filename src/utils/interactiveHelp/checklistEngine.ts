import type { ChecklistItemDefinition, ChecklistItemState, GuideDefinition } from './types';

export interface ChecklistProgressSummary {
  total: number;
  done: number;
  requiredTotal: number;
  requiredDone: number;
  percent: number;
  allDone: boolean;
  allRequiredDone: boolean;
}

export function extractGuideChecklistItems(guide: GuideDefinition): ChecklistItemState[] {
  const items: ChecklistItemState[] = [];
  for (const step of guide.steps) {
    for (const item of step.checklist) {
      items.push({
        id: item.id,
        label: item.label,
        required: item.required,
        stepId: step.id,
        done: false,
      });
    }
  }
  for (const vItem of guide.verificationChecklist) {
    items.push({
      id: vItem.id,
      label: vItem.label,
      required: vItem.required,
      stepId: '__verification__',
      done: false,
    });
  }
  return items;
}

export function buildChecklistStates(
  guide: GuideDefinition,
  checklistMap: Record<string, boolean>,
): ChecklistItemState[] {
  return extractGuideChecklistItems(guide).map((item) => ({
    ...item,
    done: Boolean(checklistMap[item.id]),
  }));
}

export function computeChecklistProgress(
  items: ReadonlyArray<Pick<ChecklistItemState, 'done' | 'required'>>,
): ChecklistProgressSummary {
  const total = items.length;
  let done = 0;
  let requiredTotal = 0;
  let requiredDone = 0;

  for (const item of items) {
    if (item.done) done++;
    if (item.required) {
      requiredTotal++;
      if (item.done) requiredDone++;
    }
  }

  const percent = total > 0 ? Math.round((done / total) * 100) : 0;
  return {
    total,
    done,
    requiredTotal,
    requiredDone,
    percent,
    allDone: total > 0 && done === total,
    allRequiredDone: requiredTotal === 0 ? done === total : requiredDone === requiredTotal,
  };
}

export function toggleChecklistMapItem(
  currentMap: Record<string, boolean>,
  itemId: string,
  nextValue?: boolean,
): Record<string, boolean> {
  const targetValue = typeof nextValue === 'boolean' ? nextValue : !currentMap[itemId];
  return {
    ...currentMap,
    [itemId]: targetValue,
  };
}

export function getStepChecklistItems(
  stepChecklist: ReadonlyArray<ChecklistItemDefinition>,
  checklistMap: Record<string, boolean>,
  stepId: string,
): ChecklistItemState[] {
  return stepChecklist.map((item) => ({
    ...item,
    stepId,
    done: Boolean(checklistMap[item.id]),
  }));
}

export function areStepRequiredItemsDone(
  stepChecklist: ReadonlyArray<ChecklistItemDefinition>,
  checklistMap: Record<string, boolean>,
): boolean {
  return stepChecklist.every((item) => !item.required || Boolean(checklistMap[item.id]));
}
