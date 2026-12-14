/*
 * The reference catalogue behind the seedbed's sowing advice, loaded only when the garden has a
 * region. Undefined while it loads, null when the load failed; retry loads again.
 */

import { useEffect, useState } from 'react';

import type { ReferenceData } from '@/domain/catalogue/referenceModel';
import { loadReferenceData } from '@/features/catalogue/reference/api/referenceRepository';
import { useChanged } from '@/shared/hooks/useChanged';

/** The loaded references and a way to load them again. */
export type SeedbedReferences = {
  /** Undefined while loading, null after a failed load. */
  readonly references: ReferenceData | null | undefined;
  readonly retry: () => void;
};

export function useSeedbedReferences(userId: string, region: string | undefined): SeedbedReferences {
  const [attempt, setAttempt] = useState(0);
  const [references, setReferences] = useState<ReferenceData | null>();
  // A new account or region loads again: show the loading state from the first render for it.
  if (useChanged([userId, region]) && region) setReferences(undefined);
  useEffect(() => {
    if (!region) return;
    let active = true;
    void loadReferenceData(userId).then(
      (value) => {
        if (active) setReferences(value);
      },
      () => {
        if (active) setReferences(null);
      },
    );
    return () => {
      active = false;
    };
  }, [userId, region, attempt]);
  return {
    references,
    retry: () => {
      if (region) setReferences(undefined);
      setAttempt((value) => value + 1);
    },
  };
}
