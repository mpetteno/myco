/*
 * The crop catalogue for a manual seedbed sowing of a crop not yet in the seedbed. Undefined
 * while it loads, null when the load failed; a sowing of a listed crop loads nothing.
 */

import { useEffect, useState } from 'react';

import type { Catalogue } from '@/domain/catalogue/catalogue';
import type { SeedbedGroup } from '@/domain/seedbed/seedbed';
import { loadCatalogue } from '@/features/catalogue/api/catalogueRepository';
import { useChanged } from '@/shared/hooks/useChanged';

/** The loaded catalogue and a way to load it again. */
export type SowingCatalogue = {
  /** Undefined while loading, null after a failed load. */
  readonly catalogue: Catalogue | null | undefined;
  readonly retry: () => void;
};

export function useSowingCatalogue(userId: string, group: SeedbedGroup | undefined): SowingCatalogue {
  const [catalogue, setCatalogue] = useState<Catalogue | null>();
  const [attempt, setAttempt] = useState(0);
  // Another account or crop loads again: show the loading state from the first render for it.
  if (useChanged([group, userId]) && !group) setCatalogue(undefined);
  useEffect(() => {
    if (group) return;
    let active = true;
    void loadCatalogue(userId).then(
      (value) => {
        if (active) setCatalogue(value);
      },
      () => {
        if (active) setCatalogue(null);
      },
    );
    return () => {
      active = false;
    };
  }, [group, attempt, userId]);
  return {
    catalogue,
    retry: () => {
      if (!group) setCatalogue(undefined);
      setAttempt((value) => value + 1);
    },
  };
}
