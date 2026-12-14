/*
 * What the work calendar is given by the workspace, what it loads, and the filters of its
 * agenda. See docs/history.md.
 */

import type { GardenTask, WorkEntry, WorkEvent } from '@/domain/activities/workModel';

/** The work of the chosen gardens; loaded is set once a load has finished. */
export type WorkData = { tasks: readonly GardenTask[]; events: readonly WorkEvent[]; loaded?: boolean };

/** How the calendar reaches the workspace: loading work, opening an entry, planning on a day. */
export type TimelineWorkCalendar = {
  revision: number;
  load: (gardenIds: readonly string[]) => Promise<WorkData>;
  initialDay?: string;
  onEntry: (entry: WorkEntry) => Promise<void>;
  onPlan: (day: string, title?: string) => void;
};

/** Which gardens, beds, statuses and activity types the agenda shows. */
export type CalendarFilters = {
  scope: string;
  selected: readonly string[];
  bed: string;
  status: string;
  activity: string;
};
