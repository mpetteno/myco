/*
 * Which workspace screen is showing (gardens, catalogue or calendar), as the address says, and
 * the way back from it. Going to a screen adds a history entry, so Back on the screen and the
 * browser's Back return through the same entries; Back on the screen to another garden's entry
 * shows the open garden in its place. A calendar's address shows the gardens while no garden
 * is open. The garden list is not in the address: when the person leaves it for another
 * screen, Back shows it again.
 * See docs/architecture.md, "Addresses".
 */

import { useState } from 'react';

import { useChanged } from '@/shared/hooks/useChanged';
import { firstPage } from '@/shared/navigation/address';
import type { AppPlace, Place } from '@/shared/navigation/address';
import { useAddress } from '@/shared/navigation/AddressProvider';
import type { Destination } from '@/shared/navigation/workspaceNavigationContext';

/** What Back shows: a screen, or the garden list the person left open. */
export type BackTarget = Destination | 'list';

/** The garden list over the screens: closed, open on the gardens, or open on the form for a new one. */
export type GardenListState = 'closed' | 'gardens' | 'newGarden';

export type WorkspaceDestination = {
  destination: Destination;
  /** What Back returns to. The gardens, when the entry before is not one the app added. */
  behind: BackTarget;
  /** Whether the catalogue has been opened, so that it stays mounted once it has. */
  catalogueVisited: boolean;
  list: GardenListState;
  /** Opens the garden list, on the gardens unless `on` says the form for a new one. */
  openList: (on?: 'gardens' | 'newGarden') => void;
  closeList: () => void;
  navigate: (next: Destination) => void;
  back: () => void;
  /** Leaves the calendar for the garden's pages, in the place of the calendar's entry. */
  showGarden: () => void;
};

/**
 * Which workspace screen is showing, the way back from it, and whether the garden list is
 * open. `gardenId` is the open garden, the one whose calendar and pages the screens show.
 */
export function useWorkspaceDestination(gardenId: string | undefined): WorkspaceDestination {
  const address = useAddress();
  const [list, setList] = useState<GardenListState>('closed');
  // The screen the garden list was open on when the person left it for another screen, and what it showed.
  const [listLeft, setListLeft] = useState<{ on: Destination; list: GardenListState }>();
  const listLeftOn = listLeft?.on;
  const hasGarden = gardenId !== undefined;
  const destination = destinationOf(address.place, hasGarden);
  const [catalogueVisited, setCatalogueVisited] = useState(destination === 'catalogue');
  const screenBehind = address.previous ? destinationOf(address.previous, hasGarden) : 'gardens';
  // The entry before is one of the app's, and not another garden's: Back on the screen leads there.
  const behindIsOwn = !!address.previous && (!hasGarden || [gardenId, undefined].includes(gardenOf(address.previous)));

  if (destination === 'catalogue' && !catalogueVisited) setCatalogueVisited(true);
  // Back or Forward reached the screen the list was left on: the list shows again.
  if (useChanged([destination]) && listLeft && destination === listLeft.on) {
    setList(listLeft.list);
    setListLeft(undefined);
  }

  function navigate(next: Destination) {
    if (next === destination || (next === 'calendar' && !hasGarden)) return;
    if (list !== 'closed') setListLeft({ on: destination, list });
    else if (next === listLeftOn) setListLeft(undefined);
    setList('closed');
    address.navigate(placeOf(next, gardenId));
  }
  // Back to the entry before. Without one of the app's, as after a link to the catalogue, or with
  // one of another garden, the open garden's pages take this entry's place.
  function back() {
    if (behindIsOwn) address.back();
    else address.navigate(placeOf('gardens', gardenId), 'replace');
  }
  // Back, when the entry before is the garden's pages; otherwise they take the calendar's place,
  // so that Back from them leads where Back from the calendar did.
  function showGarden() {
    if (behindIsOwn && screenBehind === 'gardens') address.back();
    else address.navigate(placeOf('gardens', gardenId), 'replace');
  }
  return {
    destination,
    behind: listLeftOn !== undefined && listLeftOn === screenBehind ? 'list' : screenBehind,
    catalogueVisited,
    list,
    openList: (on = 'gardens') => setList(on),
    closeList: () => setList('closed'),
    navigate,
    back,
    showGarden,
  };
}

// The screen an address shows. A calendar needs its garden open: until then the gardens show.
function destinationOf(place: Place, hasGarden: boolean): Destination {
  if (place.screen === 'catalogue') return 'catalogue';
  return place.screen === 'calendar' && hasGarden ? 'calendar' : 'gardens';
}

// The garden a place belongs to, if any.
function gardenOf(place: Place): string | undefined {
  return place.screen === 'garden' || place.screen === 'calendar' ? place.gardenId : undefined;
}

// The place of a screen: the open garden's first page or calendar, or the start without a garden.
function placeOf(destination: Destination, gardenId: string | undefined): AppPlace {
  if (destination === 'catalogue') return { screen: 'catalogue' };
  if (gardenId === undefined) return { screen: 'start' };
  return destination === 'calendar' ? { screen: 'calendar', gardenId } : firstPage(gardenId);
}
