/*
 * What the cards of a plan draft show: the day of each transplant card, the sowing of each
 * sowing card, and the scheduled transplants being edited. It is not the plan
 * (usePlanModel.ts): nothing here reads or changes the rows.
 */

import { useId, useState } from 'react';

import { draftActivityBed } from '@/domain/activities/activityProposals';
import { rowProposal } from '@/domain/activities/draftActivities';
import type { DraftActivity } from '@/domain/activities/draftActivities';
import type { PlanCards } from '@/features/planning/types/draftPlan';

import type { ScheduledTransplantEdit } from './plannerContext';

type OpenedFor = {
  savedRows: readonly DraftActivity[];
  manualTitle?: string;
  manualDate?: string;
};

/** What the cards show. The bed open at first is the one of the activity added with the plan. */
export function usePlanCards({ savedRows, manualTitle, manualDate }: OpenedFor): PlanCards {
  const [shownDayByCard, setShownDayByCard] = useState<Record<string, string>>({});
  const [shownSowingByCard, setShownSowingByCard] = useState<Record<string, string>>({});
  const [scheduledEdits, setScheduledEdits] = useState<Record<string, ScheduledTransplantEdit>>({});
  const [initiallyOpenBed] = useState(() => {
    // A new manual activity is the last row.
    const target = manualTitle || manualDate ? savedRows.at(-1) : undefined;
    return target ? draftActivityBed(rowProposal(target)) : undefined;
  });
  const removalReviewId = useId();
  return {
    shownDayByCard,
    showTransplantDay: (card, day) => setShownDayByCard((current) => ({ ...current, [card]: day })),
    shownSowingByCard,
    showSowing: (card, sowing) => setShownSowingByCard((current) => ({ ...current, [card]: sowing })),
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
