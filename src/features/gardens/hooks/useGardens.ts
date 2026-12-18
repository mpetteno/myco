/*
 * The gardens a person can open and the one open now. The open garden is the one the address
 * names (see docs/architecture.md, "Addresses"). The plain address opens the garden this tab
 * had open last, or else the most recently updated one, and becomes that garden's address. An
 * address naming a garden the person cannot open opens none, and says so. Once a garden is
 * open, Back and Forward do not change it: an older entry that names another garden takes the
 * open garden's address, since leaving a garden needs the checks its list runs first. A garden deleted
 * or left is remembered here so that a slower response cannot bring it back, and of two list
 * reads only the later one started is kept. A garden chosen again, from the list or by Reload
 * after a conflict, drops what the store kept of it, so its workspace reads it afresh.
 * See docs/saved-gardens.md, "Garden identity and draft layouts".
 */

import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import type { GardenDocument, GardenSummary, SavedGarden } from '@/domain/gardens/gardenDocument';
import { createGarden, deleteGarden, listGardens, loadGarden } from '@/features/gardens/api/gardenRepository';
import { gardenKey } from '@/features/gardens/api/queries';
import { leaveGarden } from '@/features/gardens/api/sharingRepository';
import { readActiveGarden, writeActiveGarden } from '@/features/gardens/utils/workspaceSession';
import type { DataError } from '@/shared/errors/dataError';
import { errorText, toDataError } from '@/shared/errors/dataError';
import { useChanged } from '@/shared/hooks/useChanged';
import { useLatest } from '@/shared/hooks/useLatest';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { firstPage } from '@/shared/navigation/address';
import type { Place } from '@/shared/navigation/address';
import { useAddress } from '@/shared/navigation/AddressProvider';

// Which garden a load opens: the one the address names, none for an address the app does not
// know, else the tab's last garden.
type Wanted = { readonly id: string } | 'none' | 'last';

/** The gardens a person can open, the one open now, and what can be done with them. */
export type GardenList = {
  gardens: readonly GardenSummary[];
  active: SavedGarden | null;
  /** The address names a garden that is gone or not shared with this person, or a page the app does not have. */
  missing: 'garden' | 'page' | undefined;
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
  const [failure, setFailure] = useState<DataError>();
  const error = failure ? errorText(failure, t) : '';
  const [attempt, setAttempt] = useState(0);
  const [editorVersion, setEditorVersion] = useState(0);
  const client = useQueryClient();
  const { place, navigate } = useAddress();
  const latestPlace = useLatest(place);
  const deleted = useRef(new Set<string>());
  // The garden this hook opened last, known before React shows it.
  const openId = useRef<string>(undefined);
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
        const wanted = wantedGarden(latestPlace.current);
        const { list, garden } = await openFirstGarden(ownerId, deleted.current, wanted);
        if (alive) {
          if (read === latestList.current) setGardens(list.filter((item) => !deleted.current.has(item.id)));
          const opened = garden && !deleted.current.has(garden.id) ? garden : null;
          openId.current = opened?.id;
          setActive(opened);
          // The plain address becomes the address of the garden it opened.
          if (opened && latestPlace.current.screen === 'start') navigate(firstPage(opened.id), 'replace');
        }
      } catch (problem) {
        if (alive) setFailure(toDataError(problem));
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [ownerId, attempt, latestPlace, navigate]);

  useLayoutEffect(() => {
    if (!loading && !failure) writeActiveGarden(ownerId, active?.id ?? null);
  }, [ownerId, active?.id, loading, failure]);

  // Back or Forward reached an entry that names another garden than the open one: the open
  // garden stays, and the entry takes its address, on the calendar if it was a calendar's.
  useEffect(() => {
    const id = openId.current;
    const addressed = addressedGarden(place);
    if (id === undefined || addressed === undefined || addressed === id) return;
    navigate(place.screen === 'calendar' ? { screen: 'calendar', gardenId: id } : firstPage(id), 'replace');
  }, [place, navigate]);

  // Opens `garden` and puts its address where the current one is, unless the address already names it.
  function open(garden: SavedGarden) {
    remember(garden);
    openId.current = garden.id;
    setActive(garden);
    if (addressedGarden(place) !== garden.id) navigate(firstPage(garden.id), 'replace');
  }
  async function choose(id: string) {
    const garden = await loadGarden(id);
    // A garden opened again reads its data afresh: what was kept of it goes first.
    client.removeQueries({ queryKey: gardenKey(id) });
    open(garden);
    setEditorVersion((value) => value + 1);
  }
  async function create(document: GardenDocument, id: string) {
    open(await createGarden(ownerId, document, id));
  }
  function forget(garden: SavedGarden) {
    deleted.current.add(garden.id);
    setGardens((current) => current.filter((item) => item.id !== garden.id));
    if (active?.id !== garden.id) return;
    openId.current = undefined;
    setActive(null);
    navigate({ screen: 'start' }, 'replace');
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
    // Once a load has settled, the garden the address names is open, or could not be opened.
    missing: loading || failure ? undefined : missingPlace(place, active),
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

function wantedGarden(place: Place): Wanted {
  const id = addressedGarden(place);
  if (id !== undefined) return { id };
  return place.screen === 'unknown' ? 'none' : 'last';
}

// The garden an address names, if it names one.
function addressedGarden(place: Place): string | undefined {
  return place.screen === 'garden' || place.screen === 'calendar' ? place.gardenId : undefined;
}

function missingPlace(place: Place, open: SavedGarden | null): GardenList['missing'] {
  if (place.screen === 'unknown') return 'page';
  const addressed = addressedGarden(place);
  return addressed !== undefined && addressed !== open?.id ? 'garden' : undefined;
}

// The gardens to list and the one to open. The garden the address names is opened or, when it
// is gone or not shared, none is. Without one in the address: the garden this tab last had
// open, unless it is gone or no longer shared, else the first. Gardens deleted meanwhile are
// left out.
async function openFirstGarden(
  ownerId: string,
  deleted: ReadonlySet<string>,
  wanted: Wanted,
): Promise<{ list: GardenSummary[]; garden: SavedGarden | null }> {
  let list = (await listGardens()).filter((item) => !deleted.has(item.id));
  if (wanted === 'none') return { list, garden: null };
  const linked = typeof wanted === 'object';
  const firstId = linked ? wanted.id : readActiveGarden(ownerId);
  const listed = list.find((item) => item.id === firstId);
  let garden: SavedGarden | null = null;
  if (listed) {
    try {
      garden = await loadGarden(listed.id);
    } catch (problem) {
      const { kind } = toDataError(problem);
      if (kind !== 'gone' && kind !== 'denied') throw problem;
      list = list.filter((item) => item.id !== listed.id);
    }
  }
  const first = list[0];
  if (!garden && !linked && first) garden = await loadGarden(first.id);
  return { list, garden };
}
