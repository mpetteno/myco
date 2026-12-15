/*
 * The people a garden's owner shares it with, read when the panel opens, when the garden
 * changes, on Refresh and after a change. Only the owner reads them. Only the latest read started
 * changes the list: an older one that answers later is dropped.
 */

import { useEffect, useRef, useState } from 'react';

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
  /** Reads the list again after a change; the caller handles a failure. A read overtaken by a newer one changes nothing. */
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
  const latestRead = useRef(0);
  // A new read starts: show it as one, as the read's effect is about to begin it.
  if (useChanged([gardenId, isOwner, attempt]) && isOwner) {
    setLoading(true);
    setLoaded(false);
    setError(null);
  }

  useEffect(() => {
    if (!isOwner) return;
    let alive = true;
    const read = ++latestRead.current;
    const wanted = () => alive && read === latestRead.current;
    void listGardenMembers(gardenId)
      .then((list) => {
        if (wanted()) {
          setMembers(list);
          setLoaded(true);
        }
      })
      .catch((problem) => {
        if (wanted()) setError(gardenStorageError(problem));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [gardenId, isOwner, attempt]);

  async function reload() {
    const read = ++latestRead.current;
    setLoaded(false);
    try {
      const list = await listGardenMembers(gardenId);
      if (read !== latestRead.current) return;
      setMembers(list);
      setLoaded(true);
    } catch (problem) {
      if (read === latestRead.current) throw problem;
    }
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
