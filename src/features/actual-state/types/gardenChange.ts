/*
 * What the change dialog does to a draft, a plan or a record. 'plan' opens the planner,
 * 'add' the dialog of work without a draft and 'undo' the question before completed work is undone; every other action is one of the change dialog. See docs/actual-state.md.
 */

import type { ActivityDetails, Activity } from '@/domain/activities/activities';
import type { AmendmentToSpread } from '@/domain/activities/amendments';
import type { RecordedWork } from '@/domain/records/records';
import type { SeedbedActual } from '@/domain/seedbed/recordedSeedbed';

const changeActions = [
  'copy',
  'rename',
  'plan',
  'add',
  'done',
  'correct',
  'revise',
  'cancel',
  'remove',
  'deleteRecord',
  'undo',
] as const;

export type ChangeAction = (typeof changeActions)[number];

/** An action that opens the change dialog. */
export type DialogAction = Exclude<ChangeAction, 'plan' | 'add' | 'undo'>;

/** What the dialog saves: the work, the record, and the seedbed and product amounts actually used. */
export type ChangeSubmission = {
  readonly details: ActivityDetails;
  readonly recordDetails: RecordedWork;
  readonly target?: Activity;
  readonly actual?: readonly SeedbedActual[];
  /** The materials to spread or really spread, when the dialog changed them. */
  readonly amendments?: readonly AmendmentToSpread[];
  /** Whether work added without a draft is already done. */
  readonly done?: boolean;
};

/** Saves what the dialog holds. */
export type SubmitChange = (submission: ChangeSubmission) => Promise<void>;
