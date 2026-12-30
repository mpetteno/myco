/*
 * A request from the seasonal calendar to plan work: it is passed on once, when the work
 * calendar is visible and its work has been read. A read that fails while it waits drops it,
 * so a later read does not open the planner unasked.
 */

import { useEffect, useEffectEvent, useRef } from 'react';

/** The request, whether it can be passed on yet, and what passing it on does. */
export type PlanRequestScope = {
  readonly visible: boolean;
  readonly request?: { readonly title: string; readonly revision: number };
  /** A read of the work runs. */
  readonly reading: boolean;
  /** Every part of the work has been read. */
  readonly loaded: boolean;
  /** The last read of a part failed. */
  readonly failed: boolean;
  readonly onPlan: (title: string) => void;
};

/** Passes each request revision on at most once, or drops it when the read it waits for fails. */
export function usePlanRequest({ visible, request, reading, loaded, failed, onPlan }: PlanRequestScope): void {
  const lastRevision = useRef<number>(0);
  // Reads the latest day and handlers, so the effect runs on its own triggers only.
  const plan = useEffectEvent((title: string) => onPlan(title));
  useEffect(() => {
    if (!visible || !request || request.revision === lastRevision.current || reading) return;
    if (failed) lastRevision.current = request.revision;
    else if (loaded) {
      lastRevision.current = request.revision;
      plan(request.title);
    }
  }, [visible, request, reading, loaded, failed]);
}
