/*
 * The turns the drafts of a garden plant its areas in, for a drawing of the recorded garden: a
 * record holds none, so Actual state draws those of the drafts. They are read for the drafts as
 * the workspace's list has them, which it keeps current (useDraftList.ts): a draft saved, closed,
 * reopened or deleted since is a read of its own, and the turns read last stay drawn while it
 * runs. A drawing that is not on screen reads nothing. A garden whose drafts are not listed, or
 * that has none, has no turns, and a read that failed draws none. What comes back is only ever
 * drawn: a save, and a comparison with what is saved, read the garden as recorded.
 * See docs/areas.md, "Staggered planting".
 */

import { useQuery } from '@tanstack/react-query';
import { use } from 'react';

import type { Bed } from '@/domain/layout/bed';
import { withGardenTurns } from '@/domain/layout/succession';
import { draftsQuery, gardenTurnsQuery } from '@/features/records/api/queries';
import { ScreenShownScope } from '@/shared/navigation/ScreenShownScope';

/** The garden whose drafts are asked, and whether the drawing is on screen: a hidden one reads nothing. */
export type DrawnInTurnsOptions = { readonly gardenId: string; readonly visible: boolean };

/**
 * The recorded garden `garden` as it is drawn: its row areas in the turns the drafts of its garden
 * plant them in. The garden itself comes back while no turns are read, or when none of its areas
 * is in turns; no garden gives none.
 */
export function useDrawnInTurns<Garden extends { readonly beds: readonly Bed[] }>(
  garden: Garden | undefined,
  { gardenId, visible }: DrawnInTurnsOptions,
): Garden | undefined {
  const screenShown = use(ScreenShownScope);
  // The list is the workspace's to read: here it is only looked at.
  const drafts = useQuery({ ...draftsQuery(gardenId), enabled: false }).data;
  const turns = useQuery({
    ...gardenTurnsQuery(gardenId, drafts ?? []),
    enabled: screenShown && visible && !!garden,
    // The turns of the drafts as they stood stay drawn until those of the drafts as they stand are read.
    placeholderData: (last, lastQuery) => (lastQuery?.queryKey[1] === gardenId ? last : undefined),
  }).data;
  return garden && turns && drafts?.length ? withGardenTurns(garden, turns) : garden;
}
