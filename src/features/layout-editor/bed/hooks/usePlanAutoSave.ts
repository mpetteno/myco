/*
 * Hands each valid plan that differs from the last one saved to onSavePlan, once; an unsaved
 * plan makes leaving the page ask first. See docs/areas.md, "Editor".
 */

import { useEffect, useEffectEvent, useRef, useState } from 'react';

import type { BedAreaPlan } from '@/domain/layout/areaPlan';
import type { BedPlanSave } from '@/domain/layout/bed';

/** What saving the plan needs: the plan, why it is invalid, and where a save goes and fails. */
export type PlanAutoSaveOptions = {
  readonly plan: BedAreaPlan;
  readonly validation: string | null;
  readonly onSavePlan: (plans: BedPlanSave) => string | null;
  /** Shows why the save was refused, or clears it with an empty text. */
  readonly showError: (error: string) => void;
};

/** Whether the plan differs from the one saved, and how to start over. */
export type PlanAutoSave = {
  readonly dirty: boolean;
  /** Takes the plan as the one saved. */
  readonly markSaved: (plan: BedAreaPlan) => void;
  /** Lets the current plan be saved again, even when its last save failed. */
  readonly forgetAttempt: () => void;
};

/**
 * Saves after the render that made the plan dirty and valid, and not again for the same plan
 * until forgetAttempt.
 */
export function usePlanAutoSave({ plan, validation, onSavePlan, showError }: PlanAutoSaveOptions): PlanAutoSave {
  const [savedKey, setSavedKey] = useState(() => JSON.stringify(plan));
  // Counts the forgotten attempts, so the save runs again after each.
  const [forgotten, setForgotten] = useState(0);
  const lastAutoAttempt = useRef<string | null>(null);
  const draftKey = JSON.stringify(plan),
    dirty = draftKey !== savedKey;
  const save = useEffectEvent((key: string) => {
    const problem = onSavePlan({ areaPlan: plan });
    showError(problem ?? '');
    if (!problem) setSavedKey(key);
  });
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  useEffect(() => {
    if (!dirty || validation || lastAutoAttempt.current === draftKey) return;
    lastAutoAttempt.current = draftKey;
    save(draftKey);
  }, [dirty, validation, draftKey, forgotten]);

  return {
    dirty,
    markSaved: (next: BedAreaPlan) => setSavedKey(JSON.stringify(next)),
    forgetAttempt: () => {
      lastAutoAttempt.current = null;
      setForgotten((count) => count + 1);
    },
  };
}
