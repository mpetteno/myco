/*
 * The people a garden's owner shares it with, read when the panel opens, when the garden
 * changes and on Refresh. Only the owner reads them. A read that is no longer wanted is dropped.
 */

import { useEffect, useState } from 'react';

import { listGardenMembers } from '@/features/gardens/api/sharingRepository';
import type { GardenMember } from '@/features/gardens/api/sharingRepository';
import type { GardenStorageError } from '@/shared/errors/gardenErrors';
import { gardenStorageError } from '@/shared/errors/gardenErrors';
import { useChanged } from '@/shared/hooks/useChanged';

/** The garden's editors, the state of their read, and the ways to read them again. */
export type GardenMembers = {
  readonly members: readonly GardenMember[];
  readonly loading: boolean;
  /** The list on screen is the latest one read. */
  readonly loaded: boolean;
  readonly error: GardenStorageError | null;
  readonly showError: (problem: unknown) => void;
  readonly clearError: () => void;
  /** Reads the list again after a change; the caller handles a failure. */
  readonly reload: () => Promise<void>;
  readonly retry: () => void;
};

export function useGardenMembers(gardenId: string, isOwner: boolean): GardenMembers {
  const [members, setMembers] = useState<readonly GardenMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<GardenStorageError | null>(null);
  const [attempt, setAttempt] = useState(0);
  const showError = (problem: unknown) => setError(gardenStorageError(problem));
  // A new read starts: show it as one, as the read's effect is about to begin it.
  if (useChanged([gardenId, isOwner, attempt]) && isOwner) {
    setLoading(true);
    setLoaded(false);
    setError(null);
  }

  useEffect(() => {
    if (!isOwner) return;
    let alive = true;
    void listGardenMembers(gardenId)
      .then((list) => {
        if (alive) {
          setMembers(list);
          setLoaded(true);
        }
      })
      .catch((problem) => {
        if (alive) setError(gardenStorageError(problem));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [gardenId, isOwner, attempt]);

  async function reload() {
    setLoaded(false);
    setMembers(await listGardenMembers(gardenId));
    setLoaded(true);
  }

  return {
    members,
    loading,
    loaded,
    error,
    showError,
    clearError: () => setError(null),
    reload,
    retry: () => setAttempt((value) => value + 1),
  };
}
