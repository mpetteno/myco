/*
 * A request from the seasonal calendar to plan work: it is passed on once, when the work
 * calendar is visible and its work has loaded. A load that fails drops it, so a later load
 * does not open the planner unasked.
 */

import { useEffect, useEffectEvent, useRef } from 'react';

import { useLatest } from '@/shared/hooks/useLatest';

/** The request, whether it can be passed on yet, and what passing it on does. */
export type PlanRequestScope = {
  readonly visible: boolean;
  readonly request?: { readonly title: string; readonly revision: number };
  readonly loading: boolean;
  readonly loaded: boolean | undefined;
  readonly onPlan: (title: string) => void;
};

/** Passes each request revision on at most once, and returns what drops the waiting one. */
export function usePlanRequest({ visible, request, loading, loaded, onPlan }: PlanRequestScope): () => void {
  const lastRevision = useRef<number>(0);
  const latest = useLatest(request);
  // Reads the latest day and handlers, so the effect runs on its own triggers only.
  const plan = useEffectEvent((title: string) => onPlan(title));
  useEffect(() => {
    if (!visible || !request || request.revision === lastRevision.current || !loaded || loading) return;
    lastRevision.current = request.revision;
    plan(request.title);
  }, [visible, request, loading, loaded]);
  return () => {
    if (latest.current) lastRevision.current = latest.current.revision;
  };
}
