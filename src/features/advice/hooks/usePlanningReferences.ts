/*
 * The reference catalogue for the planner and the Advice sidebar, loaded once for the signed-in
 * account. `loaded` is true after a failure too, with `error` set; retry loads again.
 */

import { useEffect, useState } from 'react';

import type { ReferenceData } from '@/domain/catalogue/referenceModel';
import { loadReferenceData } from '@/features/catalogue/reference/api/referenceRepository';
import { useChanged } from '@/shared/hooks/useChanged';

type ReferenceState = { references: ReferenceData | null; error: boolean; loaded: boolean };

/** The reference catalogue as a screen reads it, and the way to load it again after a failure. */
export type PlanningReferences = ReferenceState & { retry: () => void };

const LOADING: ReferenceState = { references: null, error: false, loaded: false };

export function usePlanningReferences(userId: string | undefined): PlanningReferences {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<ReferenceState>(LOADING);
  // A new account loads again: show the loading state from the first render for it.
  if (useChanged([userId]) && userId) setState(LOADING);
  useEffect(() => {
    if (!userId) return;
    let active = true;
    void loadReferenceData(userId).then(
      (references) => {
        if (active) setState({ references, error: false, loaded: true });
      },
      () => {
        if (active) setState({ references: null, error: true, loaded: true });
      },
    );
    return () => {
      active = false;
    };
  }, [userId, attempt]);
  return {
    ...state,
    retry: () => {
      if (userId) setState(LOADING);
      setAttempt((value) => value + 1);
    },
  };
}
