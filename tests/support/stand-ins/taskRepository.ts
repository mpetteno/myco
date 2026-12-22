/*
 * The stand-in for taskRepository in the UI tests: the work of the calendars is the fixture's
 * `tasks` and `historyEvents` of the gardens asked for, none of the records deleted, as the
 * repository reads them by garden. Each read is counted in `workReads`, and `timelineLoad` can
 * hold or fail it.
 */

import { taskTexts } from '@/features/records/api/taskErrors';
import type * as Real from '@/features/records/api/taskRepository';

import { wordedBy } from './failures';
import { clone, fixture, passGate, standsInFor } from './fixture';

export const loadGardensWork: typeof Real.loadGardensWork = async (gardenIds) => {
  const data = fixture();
  data.workReads = (data.workReads ?? 0) + 1;
  await passGate(data.timelineLoad, wordedBy(taskTexts));
  const asked = new Set(gardenIds);
  return {
    tasks: clone((data.tasks ?? []).filter((task) => asked.has(task.gardenId))),
    events: clone(
      (data.historyEvents ?? [])
        .filter((event) => asked.has(event.gardenId))
        .map((event) => ({ ...event, deleted: false })),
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
