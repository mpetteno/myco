/*
 * The stand-in for taskRepository in the UI tests: the work of the calendars is the fixture's
 * `tasks`, and its records are `historyEvents`, none of them deleted.
 */

import type * as Real from '@/features/records/api/taskRepository';

import { clone, fixture, standsInFor } from './fixture';

export const loadWork: typeof Real.loadWork = async () => {
  const data = fixture();
  return {
    tasks: clone(data.tasks ?? []),
    events: clone((data.historyEvents ?? []).map((event) => ({ ...event, deleted: false }))),
  };
};

export const activityFromRow: typeof Real.activityFromRow = () => {
  throw new Error('The stand-in reads no database rows');
};

standsInFor<typeof Real>({ loadWork, activityFromRow });
