/*
 * The gardens a person can open and the one open now. On load it opens the garden this tab last
 * had open, or else the most recently updated one, and keeps the tab's memory in step. A
 * garden deleted or left is remembered here so that a slower response cannot bring it back,
 * and of two list reads only the later one started is kept.
 * See docs/saved-gardens.md, "Garden identity and draft layouts".
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import type { GardenDocument, GardenSummary, SavedGarden } from '@/domain/gardens/gardenDocument';
import { createGarden, deleteGarden, listGardens, loadGarden } from '@/features/gardens/api/gardenRepository';
import { leaveGarden } from '@/features/gardens/api/sharingRepository';
import { readActiveGarden, writeActiveGarden } from '@/features/gardens/utils/workspaceSession';
import type { GardenStorageError } from '@/shared/errors/gardenErrors';
import { storageErrorText, gardenStorageError } from '@/shared/errors/gardenErrors';
import { useChanged } from '@/shared/hooks/useChanged';
import { useI18n } from '@/shared/i18n/I18nProvider';

/** The gardens a person can open, the one open now, and what can be done with them. */
export type GardenList = {
  gardens: readonly GardenSummary[];
  active: SavedGarden | null;
  loading: boolean;
  error: string;
  editorVersion: number;
  remember: (garden: SavedGarden) => void;
  choose: (id: string) => Promise<void>;
  create: (document: GardenDocument, id: string) => Promise<void>;
  remove: (garden: SavedGarden) => Promise<void>;
  /** The signed-in editor leaves a garden someone shared with them. */
  leave: (garden: SavedGarden) => Promise<void>;
  refresh: () => Promise<void>;
  retry: () => void;
};

export function useGardens(ownerId: string): GardenList {
  // The React Compiler cannot compile this: a `try` with `finally`.
  'use no memo';
  const { t } = useI18n();
  const [gardens, setGardens] = useState<readonly GardenSummary[]>([]);
  const [active, setActive] = useState<SavedGarden | null>(null);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState<GardenStorageError>();
  const error = failure ? storageErrorText(failure, t) : '';
  const [attempt, setAttempt] = useState(0);
  const [editorVersion, setEditorVersion] = useState(0);
  const deleted = useRef(new Set<string>());
  // Only the latest list read started may replace the list: an older one that answers later is dropped.
  const latestList = useRef(0);
  // A new read starts: show it as one, as the read's effect is about to begin it.
  if (useChanged([ownerId, attempt])) {
    setLoading(true);
    setFailure(undefined);
  }

  const remember = useCallback((garden: SavedGarden) => {
    if (deleted.current.has(garden.id)) return;
    setGardens((current) =>
      current.some((item) => item.id === garden.id)
        ? current.map((item) => (item.id === garden.id ? garden : item))
        : [...current, garden],
    );
  }, []);
  const refresh = useCallback(async () => {
    const read = ++latestList.current;
    const list = await listGardens();
    if (read === latestList.current) setGardens(list.filter((item) => !deleted.current.has(item.id)));
  }, []);

  useEffect(() => {
    let alive = true;
    const read = ++latestList.current;
    void (async () => {
      try {
        const { list, garden } = await openFirstGarden(ownerId, deleted.current);
        if (alive) {
          if (read === latestList.current) setGardens(list.filter((item) => !deleted.current.has(item.id)));
          setActive(garden && !deleted.current.has(garden.id) ? garden : null);
        }
      } catch (problem) {
        if (alive) setFailure(gardenStorageError(problem));
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [ownerId, attempt]);

  useLayoutEffect(() => {
    if (!loading && !failure) writeActiveGarden(ownerId, active?.id ?? null);
  }, [ownerId, active?.id, loading, failure]);

  async function choose(id: string) {
    const garden = await loadGarden(id);
    remember(garden);
    setActive(garden);
    setEditorVersion((value) => value + 1);
  }
  async function create(document: GardenDocument, id: string) {
    const garden = await createGarden(ownerId, document, id);
    remember(garden);
    setActive(garden);
  }
  function forget(garden: SavedGarden) {
    deleted.current.add(garden.id);
    setGardens((current) => current.filter((item) => item.id !== garden.id));
    setActive((current) => (current?.id === garden.id ? null : current));
  }
  async function remove(garden: SavedGarden) {
    await deleteGarden(garden);
    forget(garden);
  }
  async function leave(garden: SavedGarden) {
    await leaveGarden(garden.id);
    forget(garden);
  }

  return {
    gardens,
    active,
    loading,
    error,
    editorVersion,
    remember,
    choose,
    create,
    remove,
    leave,
    refresh,
    retry: () => setAttempt((value) => value + 1),
  };
}

// The gardens to list and the one to open: the one this tab last had open, unless it is gone
// or no longer shared, else the first. Gardens deleted meanwhile are left out.
async function openFirstGarden(
  ownerId: string,
  deleted: ReadonlySet<string>,
): Promise<{ list: GardenSummary[]; garden: SavedGarden | null }> {
  let list = (await listGardens()).filter((item) => !deleted.has(item.id));
  const rememberedId = readActiveGarden(ownerId);
  const remembered = list.find((item) => item.id === rememberedId);
  let garden: SavedGarden | null = null;
  if (remembered) {
    try {
      garden = await loadGarden(remembered.id);
    } catch (problem) {
      const { translationKey } = gardenStorageError(problem);
      if (translationKey !== 'editor.gardenGone' && translationKey !== 'editor.permission') throw problem;
      list = list.filter((item) => item.id !== remembered.id);
    }
  }
  const first = list[0];
  if (!garden && first) garden = await loadGarden(first.id);
  return { list, garden };
}
