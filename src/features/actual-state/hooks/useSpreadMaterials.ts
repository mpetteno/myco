/*
 * The materials really spread by work being recorded: those planned until the person changes
 * them. Only a change is sent, as the database takes the planned ones otherwise.
 */

import { useState } from 'react';

import type { Activity } from '@/domain/activities/activities';
import { amendmentsToSpread, feedsGround } from '@/domain/activities/amendments';
import type { AmendmentToSpread, NumberedArea } from '@/domain/activities/amendments';
import { bedAreas } from '@/domain/activities/preparationAmendments';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { DialogAction } from '@/features/actual-state/types/gardenChange';

/** The materials of the dialog: what its field shows, nothing for work that feeds no ground, and what was changed. */
export type SpreadMaterials = {
  readonly field?: {
    readonly lines: readonly AmendmentToSpread[];
    readonly areas: readonly NumberedArea[];
    readonly onChange: (lines: readonly AmendmentToSpread[]) => void;
  };
  readonly changed: readonly AmendmentToSpread[] | undefined;
};

/** The materials spread by `activity`, for the dialog that records it. */
export function useSpreadMaterials(
  action: DialogAction,
  garden: GardenDocument,
  activity: Activity | undefined,
): SpreadMaterials {
  const [changed, setChanged] = useState<readonly AmendmentToSpread[]>();
  if (action !== 'done' || !activity || !feedsGround(activity)) return { changed: undefined };
  return {
    field: {
      lines: changed ?? amendmentsToSpread(activity.amendments),
      areas: bedAreas(activity.plannedSnapshot ?? garden, activity.bedId),
      onChange: (lines) => setChanged(lines),
    },
    changed,
  };
}
