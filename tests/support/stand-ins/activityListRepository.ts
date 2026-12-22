/*
 * The stand-in for taskRepository in the UI tests: the work of the calendars is the fixture's
 * `activities` and `records` of the gardens asked for, none of the records deleted, as the
 * repository reads them by garden. Each read is counted in `workReads`, and `timelineLoad` can
 * hold or fail it.
 */

import { activityListTexts } from '@/features/records/api/activityListErrors';
import type * as Real from '@/features/records/api/activityListRepository';

import { wordedBy } from './failures';
import { clone, fixture, passGate, standsInFor } from './fixture';

export const loadGardensWork: typeof Real.loadGardensWork = async (gardenIds) => {
  const data = fixture();
  data.workReads = (data.workReads ?? 0) + 1;
  await passGate(data.timelineLoad, wordedBy(activityListTexts));
  const asked = new Set(gardenIds);
  return {
    activities: clone((data.activities ?? []).filter((activity) => asked.has(activity.gardenId))),
    records: clone(
      (data.records ?? [])
        .filter((record) => asked.has(record.gardenId))
        .map((record) => ({ ...record, deleted: false })),
    ),
  };
};

export const activityFromRow: typeof Real.activityFromRow = () => {
  throw new Error('The stand-in reads no database rows');
};

export const draftSourceFromRow: typeof Real.draftSourceFromRow = () => {
  throw new Error('The stand-in reads no database rows');
};

standsInFor<typeof Real>({ loadGardensWork, activityFromRow, draftSourceFromRow });
