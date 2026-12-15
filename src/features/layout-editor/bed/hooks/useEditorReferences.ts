/*
 * The catalogues the bed editor's pickers offer: crops, seed mixtures and mulch materials, loaded
 * again on Retry or for another user. See docs/areas.md, "Editor".
 */

import { useEffect, useState } from 'react';

import type { Catalogue } from '@/domain/catalogue/catalogue';
import type { MulchCatalogue } from '@/domain/catalogue/mulchCatalogue';
import type { SeedMixture } from '@/domain/catalogue/seedMixture';
import { catalogueError } from '@/features/catalogue/api/catalogueErrors';
import { loadCatalogue } from '@/features/catalogue/api/catalogueRepository';
import { mulchCatalogueError } from '@/features/catalogue/mulch-materials/api/mulchCatalogueErrors';
import { loadMulchCatalogue } from '@/features/catalogue/mulch-materials/api/mulchCatalogueRepository';
import { loadSeedMixtures } from '@/features/catalogue/seed-mixtures/api/seedMixtureRepository';
import type { GardenStorageError } from '@/shared/errors/gardenErrors';

/** The catalogues as loaded so far, whether a load is running, and why the last one failed. */
export type EditorReferences = {
  readonly catalogue: Catalogue | null;
  readonly mixtures: readonly SeedMixture[];
  readonly mulchCatalogue: MulchCatalogue | null;
  readonly loading: boolean;
  readonly referenceError: GardenStorageError | null;
  /** Counts the loads asked for, so suggestions can load again with them. */
  readonly attempt: number;
  readonly retry: () => void;
};

type LoadStatus = { readonly loading: boolean; readonly error: GardenStorageError | null };

const startingLoad: LoadStatus = { loading: true, error: null };

/**
 * Loads the catalogues for the user, keeping what each part returned when another part fails.
 * A retry, or another user, shows the load as running again at once.
 */
export function useEditorReferences(userId: string): EditorReferences {
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null);
  const [mixtures, setMixtures] = useState<readonly SeedMixture[]>([]);
  const [mulchCatalogue, setMulchCatalogue] = useState<MulchCatalogue | null>(null);
  const [status, setStatus] = useState<LoadStatus>(startingLoad);
  const [attempt, setAttempt] = useState(0);
  const [loadedUser, setLoadedUser] = useState(userId);
  if (loadedUser !== userId) {
    setLoadedUser(userId);
    setStatus(startingLoad);
  }
  useEffect(() => {
    let alive = true;
    void Promise.allSettled([loadCatalogue(userId), loadSeedMixtures(), loadMulchCatalogue(userId)]).then(
      ([plants, seeds, mulch]) => {
        if (!alive) return;
        if (plants.status === 'fulfilled') setCatalogue(plants.value);
        if (seeds.status === 'fulfilled') setMixtures(seeds.value);
        if (mulch.status === 'fulfilled') setMulchCatalogue(mulch.value);
        setStatus({ loading: false, error: loadFailure([plants, seeds], mulch) });
      },
    );
    return () => {
      alive = false;
    };
  }, [userId, attempt]);
  function retry() {
    setStatus(startingLoad);
    setAttempt((value) => value + 1);
  }

  return {
    catalogue,
    mixtures,
    mulchCatalogue,
    loading: status.loading,
    referenceError: status.error,
    attempt,
    retry,
  };
}

// Why the load failed, named after the catalogue that failed; seed mixtures belong to the plant one.
function loadFailure(
  plantParts: readonly PromiseSettledResult<unknown>[],
  mulch: PromiseSettledResult<unknown>,
): GardenStorageError | null {
  const plants = plantParts.find((result) => result.status === 'rejected');
  if (plants) return catalogueError(plants.reason);
  return mulch.status === 'rejected' ? mulchCatalogueError(mulch.reason) : null;
}
