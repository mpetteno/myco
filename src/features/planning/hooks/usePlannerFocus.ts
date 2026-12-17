/*
 * Where the focus goes in a plan draft. An activity inside a card first turns the card to its
 * sowing or its day. A change that moves an activity names it with `focusAfterUpdate`,
 * and the focus follows once the change has rendered.
 */

import { useEffect, useEffectEvent, useRef } from 'react';

import { focusDraftActivity } from '@/features/planning/components/DraftActivityGroups';
import type { PlannerFocus, PlanViewed } from '@/features/planning/types/planDraftTypes';

/** Opens an activity of the plan, and the activity the plan was opened for. */
export function usePlannerFocus(plan: PlanViewed): PlannerFocus {
  // The React Compiler cannot compile this: it uses a function above its declaration.
  'use no memo';
  const { sowingCardForItem, cardForItem, setActiveSowings, setTransplantDays } = plan;
  const { initialFocus, initialRows, rows, review, recording } = plan;
  const activityFocusAfterUpdate = useRef<string>(undefined);
  // Effect events read the latest render, so the effects below run on their own triggers only.
  const openInitialActivity = useEffectEvent(() => {
    if (initialFocus && initialRows[0]) openPlannerActivity(initialRows[0].id);
  });
  const openMovedActivity = useEffectEvent(() => {
    if (!activityFocusAfterUpdate.current) return;
    openPlannerActivity(activityFocusAfterUpdate.current);
    activityFocusAfterUpdate.current = undefined;
  });
  useEffect(() => openInitialActivity(), []);
  // A change to the rows, the review or the recording is when a moved activity has rendered.
  useEffect(() => openMovedActivity(), [rows, review.related, recording]);

  function openPlannerActivity(id: string) {
    const sowing = sowingCardForItem.get(id);
    if (sowing) {
      setActiveSowings((current) => ({ ...current, [sowing.id]: id }));
      focusDraftActivity(sowing.id);
      return;
    }
    const card = cardForItem.get(id);
    if (!card) {
      focusDraftActivity(id);
      return;
    }
    const item = card.items.find((item) => item.id === id);
    const date = item?.kind === 'draft' ? item.row.plannedDate : item?.row.date;
    if (date) setTransplantDays((current) => ({ ...current, [card.id]: date }));
    focusDraftActivity(card.id);
  }

  function focusAfterUpdate(id: string | undefined) {
    activityFocusAfterUpdate.current = id;
  }

  return { openPlannerActivity, focusAfterUpdate };
}
