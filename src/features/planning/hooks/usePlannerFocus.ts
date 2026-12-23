/*
 * Where the focus goes in a plan draft. An activity inside a card first turns the card to its
 * sowing or its day (utils/cardOpening.ts). A change that moves an activity names it with
 * `focusAfterUpdate`: the render that shows the change turns the card, so the commit shows it
 * on the right sowing or day, and the keyboard focus follows in that commit's layout effect.
 */

import { useLayoutEffect, useState } from 'react';

import type { PlannerFocus, PlanViewed } from '@/features/planning/types/draftPlan';
import { cardOpening, focusDraftActivity } from '@/features/planning/utils/cardOpening';

// An activity to open once a change has rendered, with what the plan held when it was named:
// the rows, the review's activities and the recording. Without them it opens at once.
type Waiting = { readonly id: string; readonly before?: readonly unknown[] };

/** Opens an activity of the plan, and the activity the plan was opened for. */
export function usePlannerFocus(plan: PlanViewed): PlannerFocus {
  const { showSowing, showTransplantDay, initialFocus, savedRows, editedRows: rows, review, recording } = plan;
  const now = [rows, review.related, recording];
  const [waiting, setWaiting] = useState<Waiting | undefined>(() => {
    // A plan read again opens on the first row that kept what was typed in it.
    const first = rows.find((row) => !savedRows.includes(row)) ?? (initialFocus ? savedRows[0] : undefined);
    return first && { id: first.id };
  });
  // A new object for each opening, so the same element is focused again.
  const [focused, setFocused] = useState<{ readonly id: string }>();
  if (waiting && (!waiting.before || waiting.before.some((value, index) => value !== now[index]))) {
    setWaiting(undefined);
    openPlannerActivity(waiting.id);
  }
  useLayoutEffect(() => {
    if (focused) focusDraftActivity(focused.id);
  }, [focused]);

  function openPlannerActivity(id: string) {
    const opening = cardOpening(id, plan);
    if (opening.sowing) showSowing(opening.sowing.card, opening.sowing.id);
    if (opening.day) showTransplantDay(opening.day.card, opening.day.day);
    setFocused({ id: opening.focus });
  }

  return {
    openPlannerActivity,
    focusAfterUpdate: (id) => setWaiting(id ? { id, before: now } : undefined),
  };
}
