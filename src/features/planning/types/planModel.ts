/*
 * The state of a plan draft as one value, and the events that change it: what the person
 * changes (`PlanEdit`) and what a request learned (`PlanResult`). utils/planReducer.ts applies
 * them.
 */

import type { Suggestion } from '@/domain/activities/draftActivityPlan';
import type { PlannerRow } from '@/domain/activities/plannerRows';
import type { SeedbedLinkChange } from '@/domain/activities/plannerSeedbed';
import type { SeedbedLinkTarget } from '@/domain/seedbed/seedbed';
import type {
  PlanNotice,
  Recording,
  RefreshContext,
  Removal,
  ReviewContext,
} from '@/features/planning/types/planDraftTypes';
import type { DraftActivities } from '@/features/records/api/draftRepository';

/** What a plan draft holds between renders, besides its requests and what its cards show. */
export type PlanModel = {
  readonly context: ReviewContext;
  /** Seedbed links chosen in the planner and not saved yet, by link key. */
  readonly seedbedChanges: ReadonlyMap<string, SeedbedLinkChange>;
  /** The activity the plan was opened for; the rows of the others are hidden. */
  readonly activityFocus: string | undefined;
  /** The rows as last saved or rebuilt, which `rows` is compared with. */
  readonly initialRows: readonly PlannerRow[];
  readonly rows: readonly PlannerRow[];
  /** With a focus, the generated row of every activity, by activity key. */
  readonly overviewDefaults: ReadonlyMap<string, PlannerRow>;
  readonly saved: boolean;
  /** The title of the activity last taken off the calendar. */
  readonly unplannedTitle: string;
  /** The row the last attempt to schedule or record stopped at. */
  readonly invalidRows: ReadonlySet<string>;
  readonly activityStatus: PlanNotice | undefined;
  /** The stored rows a removal took away: they stay off their cards until the plan is saved. */
  readonly removedLocalBatches: ReadonlySet<string>;
  readonly stagedRemovals: readonly Removal[];
  /** What the rows are rebuilt from after a save, kept until that succeeds. */
  readonly refreshContext: RefreshContext | undefined;
  /** The activity the record dialog is open for. */
  readonly recording: Recording | undefined;
  /** The review could not be read after a record: it has to be refreshed by hand. */
  readonly reviewRefreshNeeded: boolean;
  /** The rows saved with the draft, at the version a save sends back. */
  readonly stored: DraftActivities;
};

/** What a plan opens with. */
export type PlanOpening = Pick<PlanModel, 'context' | 'activityFocus' | 'initialRows' | 'overviewDefaults' | 'stored'>;

/** What the person changed in a plan draft. The hook that sends it works out from the view what it needs. */
export type PlanEdit =
  | { readonly type: 'rowAdded'; readonly row: PlannerRow }
  // `hidden` is the row of a hidden activity that joins the edited rows; `cut` the green manure cut being changed.
  | {
      readonly type: 'rowChanged';
      readonly id: string;
      readonly change: Partial<PlannerRow>;
      readonly hidden?: PlannerRow;
      readonly cut?: PlannerRow;
    }
  // A row added for a transplant day goes; `stored` says it was kept, so it stays off its card until saved.
  | { readonly type: 'rowDropped'; readonly row: PlannerRow; readonly stored: boolean }
  // An activity is shown, with `parent` the hidden row that brings it, and `date` filled in when it has none.
  | { readonly type: 'activityRevealed'; readonly id: string; readonly parent?: PlannerRow; readonly date?: string }
  | { readonly type: 'removalStaged'; readonly removal: Removal }
  | { readonly type: 'removalUndone'; readonly id: string }
  | { readonly type: 'manualTransplantReleased'; readonly id: string }
  // A transplant added by hand takes its seedlings from `link`, or from none.
  | { readonly type: 'manualTransplantChosen'; readonly id: string; readonly link?: SeedbedLinkTarget }
  | { readonly type: 'recordingOpened'; readonly recording: Recording }
  | { readonly type: 'recordingClosed' };

/** What a request of the plan learned, or what it stopped at. */
export type PlanResult =
  | { readonly type: 'noticesCleared' }
  | { readonly type: 'rowsStored'; readonly stored: DraftActivities }
  | { readonly type: 'rowRefused'; readonly id: string }
  // The review was read again after a record. `reviewed` gives each earlier proposal, by key, the
  // proposal that replaces it; `added` are the rows of new proposals; `positions` the rows of every
  // position proposal in reach, of which those no row plans yet are added.
  | {
      readonly type: 'reviewRead';
      readonly context: ReviewContext;
      readonly reviewed: ReadonlyMap<string, Suggestion>;
      readonly added: readonly PlannerRow[];
      readonly positions: readonly PlannerRow[];
    }
  | { readonly type: 'reviewReadFailed' }
  | { readonly type: 'refreshStarted'; readonly refresh: RefreshContext }
  // The draft did not change, so only the rows were saved.
  | { readonly type: 'draftKept'; readonly rows: readonly PlannerRow[] }
  // The plan was rebuilt from a saved draft. `baseline` is given when the rows could not be saved.
  | {
      readonly type: 'planRefreshed';
      readonly context: ReviewContext;
      readonly rows: readonly PlannerRow[];
      readonly baseline?: readonly PlannerRow[];
    }
  | {
      readonly type: 'activitiesAdopted';
      readonly context: ReviewContext;
      readonly rows: readonly PlannerRow[];
      readonly baseline: readonly PlannerRow[];
      readonly notice?: PlanNotice;
    }
  // An activity came back from the calendar: rows with `dropped` ids or stored keys give way to `restored`.
  | {
      readonly type: 'activityUnplanned';
      readonly context: ReviewContext;
      readonly restored: readonly PlannerRow[];
      readonly positions: readonly PlannerRow[];
      readonly dropped: { readonly ids: ReadonlySet<string>; readonly keys: ReadonlySet<string> };
      readonly title: string;
    };

export type PlanEvent = PlanEdit | PlanResult;
