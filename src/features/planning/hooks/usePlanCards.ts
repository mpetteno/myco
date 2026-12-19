/*
 * What the cards of a plan draft show: the day of each transplant card, the sowing of each
 * sowing card, and the scheduled transplants being edited. It is not the plan
 * (usePlanModel.ts): nothing here reads or changes the rows.
 */

import { useId, useState } from 'react';

import { draftActivityBed } from '@/domain/activities/draftActivityPlan';
import { rowActivity } from '@/domain/activities/plannerRows';
import type { PlannerRow } from '@/domain/activities/plannerRows';
import type { PlanCards } from '@/features/planning/types/planDraftTypes';

import type { ScheduledTransplantEdit } from './plannerContext';

type Opened = { initialRows: readonly PlannerRow[]; initialFocus?: string; manualTitle?: string; manualDate?: string };

/** What the cards show. The bed open at first is the one of the activity the plan was opened for, or added. */
export function usePlanCards({ initialRows, initialFocus, manualTitle, manualDate }: Opened): PlanCards {
  const [transplantDays, setTransplantDays] = useState<Record<string, string>>({});
  const [activeSowings, setActiveSowings] = useState<Record<string, string>>({});
  const [scheduledEdits, setScheduledEdits] = useState<Record<string, ScheduledTransplantEdit>>({});
  const [initiallyOpenBed] = useState(() => {
    const target = initiallyOpenRow({ initialRows, initialFocus, manualTitle, manualDate });
    return target ? draftActivityBed(rowActivity(target)) : undefined;
  });
  const removalReviewId = useId();
  return {
    transplantDays,
    showTransplantDay: (card, day) => setTransplantDays((current) => ({ ...current, [card]: day })),
    activeSowings,
    showSowing: (card, sowing) => setActiveSowings((current) => ({ ...current, [card]: sowing })),
    scheduledEdits,
    openScheduledEdit: (id, edit) => setScheduledEdits((current) => ({ ...current, [id]: edit })),
    changeScheduledBatch: (id, batch) =>
      setScheduledEdits((current) => ({ ...current, [id]: { ...current[id], batch } })),
    clearScheduledEdit: (id) =>
      setScheduledEdits((current) => Object.fromEntries(Object.entries(current).filter(([key]) => key !== id))),
    initiallyOpenBed,
    removalReviewId,
  };
}

// A new manual activity opens the last row; an activity the plan was opened for opens the first.
function initiallyOpenRow({ initialRows, initialFocus, manualTitle, manualDate }: Opened): PlannerRow | undefined {
  if (manualTitle || manualDate) return initialRows.at(-1);
  return initialFocus ? initialRows[0] : undefined;
}
