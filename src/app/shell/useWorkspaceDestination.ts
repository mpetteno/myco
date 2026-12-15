/*
 * Which workspace screen is showing (gardens, catalogue or calendar) and the trail Back follows.
 * The chosen screen is saved per user, and the calendar falls back to the gardens without an open garden.
 */

import { useLayoutEffect, useState } from 'react';

import { readDestination, writeDestination } from '@/features/gardens/utils/workspaceSession';
import type { Destination } from '@/shared/navigation/workspaceNavigationContext';

/** A screen the user left, so Back can return to it with the garden picker as it was. */
export type TrailStep = { destination: Destination; picking: boolean };

type GardensState = { hasActive: boolean; settled: boolean };

export type WorkspaceDestination = {
  destination: Destination;
  /** The screen Back returns to, if any. */
  previous: TrailStep | undefined;
  /** Whether the catalogue has been opened, so that it stays mounted once it has. */
  catalogueVisited: boolean;
  picking: boolean;
  setPicking: (picking: boolean) => void;
  navigate: (next: Destination) => void;
  back: () => void;
  restart: (pickNext: boolean) => void;
};

/** Which workspace screen is showing, the way back from it, and whether the garden picker is open. */
export function useWorkspaceDestination(userId: string, { hasActive, settled }: GardensState): WorkspaceDestination {
  const [picking, setPicking] = useState(false);
  const [requestedDestination, setDestination] = useState<Destination>(() => readDestination(userId));
  const calendarUnavailable = requestedDestination === 'calendar' && !hasActive;
  const destination = calendarUnavailable ? 'gardens' : requestedDestination;
  const [catalogueVisited, setCatalogueVisited] = useState(destination === 'catalogue');
  const [trail, setTrail] = useState<readonly TrailStep[]>([]);
  const previous = trail.at(-1);

  // The calendar needs an open garden. Once the gardens have loaded without one, the request is dropped.
  if (calendarUnavailable && settled) setDestination('gardens');
  useLayoutEffect(() => {
    if (!calendarUnavailable) writeDestination(userId, destination);
  }, [userId, destination, calendarUnavailable]);

  function navigate(next: Destination) {
    if (next === destination) return;
    setTrail([...trail, { destination, picking }]);
    setPicking(false);
    if (next === 'catalogue') setCatalogueVisited(true);
    setDestination(next);
  }
  function back() {
    setTrail(trail.slice(0, -1));
    setDestination(previous?.destination ?? 'gardens');
    setPicking(previous?.picking ?? false);
  }
  // Back to the gardens screen with no way back, as after the open garden is deleted.
  function restart(pickNext: boolean) {
    setTrail([]);
    setDestination('gardens');
    setPicking(pickNext);
  }
  return { destination, previous, catalogueVisited, picking, setPicking, navigate, back, restart };
}
