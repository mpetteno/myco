/*
 * The reference catalogue for the planner and the Advice sidebar, loaded once for the signed-in
 * account. `loaded` is true after a failure too, with `error` set; retry loads again.
 */

import { useEffect, useState } from 'react';

import type { ReferenceData } from '@/domain/catalogue/referenceModel';
import { loadReferenceData } from '@/features/catalogue/reference/api/referenceRepository';

export function usePlanningReferences(userId: string | undefined): {
  references: ReferenceData | null;
  error: boolean;
  loaded: boolean;
  retry: () => void;
} {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ references: ReferenceData | null; error: boolean; loaded: boolean }>({
    references: null,
    error: false,
    loaded: false,
  });
  useEffect(() => {
    if (!userId) return;
    let active = true;
    setState({ references: null, error: false, loaded: false });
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
  return { ...state, retry: () => setAttempt((value) => value + 1) };
}
