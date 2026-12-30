/*
 * The gardens a person can open and the one open now. The open garden is the one the address
 * names (see docs/architecture.md, "Addresses"). The plain address opens the garden this tab
 * had open last, or else the most recently updated one, and becomes that garden's address. An
 * address naming a garden the person cannot open opens none, and says so. Choosing or creating
 * a garden while one is open adds an entry, so Back returns to it; with none open the new
 * garden takes the entry's place. A Back or Forward to an entry of another garden, which the
 * open garden's workspace lets through once its steps are done, opens that garden as a reload
 * of its address does: no garden is open while it is read. A garden chosen or made while a
 * load runs stays open, and the load's answer is dropped. A garden deleted or left is
 * remembered here so that a slower response cannot bring it back, and of two list reads only
 * the later one started is kept, with the gardens opened while it ran. A garden
 * opened again, from the list, by Back or by Reload after a conflict, drops what the store kept
 * of it, so its workspace reads it afresh. The store's copy of the list, which the full calendar
 * reads, follows this one: a read puts its list there, and a garden opened, renamed, deleted or
 * left changes it in place.
 * See docs/saved-gardens.md, "Garden identity and draft layouts".
 */

import { useQueryClient } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';

import type { GardenDocument, GardenListItem, SavedGarden } from '@/domain/gardens/gardenDocument';
import { createGarden, deleteGarden, listGardens, loadGarden } from '@/features/gardens/api/gardenRepository';
import { gardenKey, gardenListKey } from '@/features/gardens/api/queries';
import { leaveGarden } from '@/features/gardens/api/sharingRepository';
import { readActiveGarden, writeActiveGarden } from '@/features/gardens/utils/workspaceSession';
import { useSignedInUser } from '@/shared/account/SessionProvider';
import type { DataError } from '@/shared/errors/dataError';
import { errorText, toDataError } from '@/shared/errors/dataError';
import { useChanged } from '@/shared/hooks/useChanged';
import { useLatest } from '@/shared/hooks/useLatest';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { firstPage } from '@/shared/navigation/address';
import type { Place } from '@/shared/navigation/address';
import { useAddress, useAddressChange } from '@/shared/navigation/AddressProvider';

// Which garden a load opens: the one the address names, none for an address the app does not
// know, else the tab's last garden.
type Wanted = { readonly id: string } | 'none' | 'last';

const missingPlaces = ['garden', 'page'] as const;

/** What an address names that cannot be shown: a garden gone or not shared, or a page the app does not have. */
export type MissingPlace = (typeof missingPlaces)[number];

/** The gardens a person can open, the one open now, and what can be done with them. */
export type GardenList = {
  gardens: readonly GardenListItem[];
  active: SavedGarden | null;
  /** The address names a garden that is gone or not shared with this person, or a page the app does not have. */
  missing: MissingPlace | undefined;
  loading: boolean;
  error: string;
  editorVersion: number;
  updateListed: (garden: SavedGarden) => void;
  choose: (id: string) => Promise<void>;
  create: (document: GardenDocument, id: string) => Promise<void>;
  /** Opens a garden just made elsewhere, as from a file. */
  open: (garden: SavedGarden) => void;
  remove: (garden: SavedGarden) => Promise<void>;
  /** The signed-in editor leaves a garden someone shared with them. */
  leave: (garden: SavedGarden) => Promise<void>;
  refresh: () => Promise<void>;
  retry: () => void;
};

export function useGardens(): GardenList {
  const { t } = useI18n();
  const userId = useSignedInUser().id;
  const [gardens, setGardens] = useState<readonly GardenListItem[]>([]);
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
  // The garden whose address the hook answered last: the one it opened, or the one the address
  // named and it could not open. Known before React shows it, as an address change re-renders at once.
  const answered = useRef(addressedGarden(place));
  // Only the latest list read started may replace the list: an older one that answers later is dropped.
  const latestList = useRef(0);
  // The gardens opened by a choice or a creation, in turn: a load started before one keeps only its
  // list, and a list read before one keeps that garden too.
  const openings = useRef<readonly SavedGarden[]>([]);
  // A new read starts: show it as one, as the read's effect is about to begin it.
  if (useChanged([userId, attempt])) {
    setLoading(true);
    setFailure(undefined);
  }

  function updateListed(garden: SavedGarden) {
    if (deleted.current.has(garden.id)) return;
    setGardens((current) => withGarden(current, garden));
    storedListChanged(client, (current) => withGarden(current, garden));
  }

  // Takes in a list whose read started when the first `opened` gardens had been opened here.
  function listRead(list: readonly GardenListItem[], opened: number) {
    const kept = openings.current
      .slice(opened)
      .reduce(withGarden, list)
      .filter((item) => !deleted.current.has(item.id));
    setGardens(kept);
    client.setQueryData(gardenListKey, kept);
  }

  async function refresh() {
    const read = ++latestList.current;
    const opened = openings.current.length;
    const list = await listGardens();
    if (read === latestList.current) listRead(list, opened);
  }

  // Back or Forward reached an entry that names another garden: it opens as on a reload of its
  // address, its data read afresh, on its calendar for a calendar's entry.
  useAddressChange((reached) => {
    const addressed = addressedGarden(reached);
    if (addressed === undefined || addressed === answered.current) return;
    answered.current = addressed;
    client.removeQueries({ queryKey: gardenKey(addressed) });
    setActive(null);
    setAttempt((value) => value + 1);
  });

  // The read takes its list in through an effect event, so a new render does not start it again.
  const onListRead = useEffectEvent(listRead);
  useEffect(() => {
    let alive = true;
    const read = ++latestList.current;
    const opened = openings.current.length;
    openFirstGarden(userId, deleted.current, wantedGarden(latestPlace.current)).then(
      ({ list, garden }) => {
        if (!alive) return;
        if (read === latestList.current) onListRead(list, opened);
        setLoading(false);
        if (opened !== openings.current.length) return;
        const first = garden && !deleted.current.has(garden.id) ? garden : null;
        answered.current = first?.id ?? addressedGarden(latestPlace.current);
        setActive(first);
        // The plain address becomes the address of the garden it opened.
        if (first && latestPlace.current.screen === 'start') navigate(firstPage(first.id), 'replace');
      },
      (problem: unknown) => {
        if (!alive) return;
        setLoading(false);
        if (opened === openings.current.length) setFailure(toDataError(problem));
      },
    );
    return () => {
      alive = false;
    };
  }, [userId, attempt, latestPlace, navigate]);

  useLayoutEffect(() => {
    if (!loading && !failure) writeActiveGarden(userId, active?.id ?? null);
  }, [userId, active?.id, loading, failure]);

  // Opens `garden` and goes to its address, unless the address already names it: a new entry
  // when another garden was open, else in the place of the current one.
  function open(garden: SavedGarden) {
    updateListed(garden);
    openings.current = [...openings.current, garden];
    answered.current = garden.id;
    setActive(garden);
    // A load still running, or one that failed, gives way to the garden opened.
    setLoading(false);
    setFailure(undefined);
    if (addressedGarden(place) !== garden.id) navigate(firstPage(garden.id), active ? 'push' : 'replace');
  }
  async function choose(id: string) {
    const garden = await loadGarden(id);
    // A garden opened again reads its data afresh: what was kept of it goes first.
    client.removeQueries({ queryKey: gardenKey(id) });
    open(garden);
    setEditorVersion((value) => value + 1);
  }
  async function create(document: GardenDocument, id: string) {
    open(await createGarden(document, id));
  }
  function forget(garden: SavedGarden) {
    deleted.current.add(garden.id);
    setGardens((current) => current.filter((item) => item.id !== garden.id));
    storedListChanged(client, (current) => current.filter((item) => item.id !== garden.id));
    if (active?.id !== garden.id) return;
    answered.current = undefined;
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
    updateListed,
    choose,
    create,
    open,
    remove,
    leave,
    refresh,
    retry: () => setAttempt((value) => value + 1),
  };
}

// The list with `garden` in the place of the one with its id, or added.
function withGarden(list: readonly GardenListItem[], garden: SavedGarden): readonly GardenListItem[] {
  return list.some((item) => item.id === garden.id)
    ? list.map((item) => (item.id === garden.id ? garden : item))
    : [...list, garden];
}

// The store's copy of the list, which the full calendar reads, changed in place by a garden
// opened, renamed, deleted or left here; it stays as old as its last read.
function storedListChanged(
  client: QueryClient,
  change: (current: readonly GardenListItem[]) => readonly GardenListItem[],
) {
  const updatedAt = client.getQueryState(gardenListKey)?.dataUpdatedAt;
  client.setQueryData<readonly GardenListItem[]>(gardenListKey, (current) => current && change(current), {
    updatedAt,
  });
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

function missingPlace(place: Place, open: SavedGarden | null): MissingPlace | undefined {
  if (place.screen === 'unknown') return 'page';
  const addressed = addressedGarden(place);
  return addressed !== undefined && addressed !== open?.id ? 'garden' : undefined;
}

// The gardens to list and the one to open, as the list has it. The garden the address names is
// opened or, when it is gone or not shared, none is. Without one in the address: the garden this
// tab last had open, unless it is gone or no longer shared, else the first. Gardens deleted
// meanwhile are left out.
async function openFirstGarden(
  userId: string,
  deleted: ReadonlySet<string>,
  wanted: Wanted,
): Promise<{ list: GardenListItem[]; garden: SavedGarden | null }> {
  const list = (await listGardens()).filter((item) => !deleted.has(item.id));
  if (wanted === 'none') return { list, garden: null };
  const linked = typeof wanted === 'object';
  const firstId = linked ? wanted.id : readActiveGarden(userId);
  const listed = list.find((item) => item.id === firstId) ?? (linked ? undefined : list[0]);
  return { list, garden: listed ? { ...listed, beds: [] } : null };
}
