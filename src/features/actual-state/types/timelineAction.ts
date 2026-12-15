/*
 * What a dialog on the timeline does to a draft, a plan or a record. 'plan' opens the planner
 * instead of a dialog; every other action has its dialog. See docs/history.md.
 */

import type { PlannedTask } from '@/domain/activities/gardenTimeline';
import type { TaskDetails } from '@/domain/activities/workModel';
import type { GardenEventDetails } from '@/domain/records/gardenHistory';
import type { SeedbedActual } from '@/domain/seedbed/recordedSeedbed';

export type TimelineAction =
  | 'copy'
  | 'rename'
  | 'plan'
  | 'done'
  | 'correct'
  | 'revise'
  | 'cancel'
  | 'remove'
  | 'deleteRecord';

/** An action that opens the timeline dialog. */
export type DialogAction = Exclude<TimelineAction, 'plan'>;

/** What the dialog saves: the work, the record, and the seedbed and product amounts actually used. */
export type TimelineSubmission = {
  readonly details: TaskDetails;
  readonly event: GardenEventDetails;
  readonly target?: PlannedTask;
  readonly actual?: readonly SeedbedActual[];
  readonly actualProductAmount?: number;
};

/** Saves what the dialog holds. */
export type TimelineSubmit = (submission: TimelineSubmission) => Promise<void>;
