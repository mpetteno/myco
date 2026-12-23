/*
 * The state of a plan draft as one value, and the events that change it: what the person
 * changes (`PlanEdit`) and what a request learned (`PlanResult`). utils/planReducer.ts applies
 * them.
 */

import type { ActivityProposal } from '@/domain/activities/activityProposals';
import type { DraftActivity } from '@/domain/activities/draftActivities';
import type { SeedbedLinkChange } from '@/domain/activities/planSeedbed';
import type { ActivityDates } from '@/domain/activities/suggestedDates';
import type { SeedbedLinkTarget } from '@/domain/seedbed/seedbed';
import type {
  PlanNotice,
  Recording,
  PendingRefresh,
  StagedRemoval,
  ReviewedDraftPlan,
} from '@/features/planning/types/draftPlan';
import type { SavedDraftActivities } from '@/features/records/api/draftRepository';

/** What a plan draft holds between renders, besides its requests and what its cards show. */
export type PlanModel = {
  readonly reviewed: ReviewedDraftPlan;
  /** Seedbed links chosen in the planner and not saved yet, by link key. */
  readonly seedbedChanges: ReadonlyMap<string, SeedbedLinkChange>;
  /** The activity the plan was opened for; the rows of the others are hidden. */
  readonly activityFocus: string | undefined;
  /** The rows as last saved or rebuilt, which `rows` is compared with. */
  readonly savedRows: readonly DraftActivity[];
  readonly editedRows: readonly DraftActivity[];
  /** With a focus, the generated row of every activity, by activity key. */
  readonly hiddenDefaultRows: ReadonlyMap<string, DraftActivity>;
  readonly saved: boolean;
  /** The title of the activity last taken off the calendar. */
  readonly unplannedTitle: string;
  /** The row the last attempt to schedule or record stopped at. */
  readonly invalidRows: ReadonlySet<string>;
  readonly activityStatus: PlanNotice | undefined;
  /** The stored rows a removal took away: they stay off their cards until the plan is saved. */
  readonly removedStoredRowKeys: ReadonlySet<string>;
  readonly stagedRemovals: readonly StagedRemoval[];
  /** What the rows are rebuilt from after a save, kept until that succeeds. */
  readonly pendingRefresh: PendingRefresh | undefined;
  /** The days Use suggested dates gave, by the id of the activity, which its Undo takes away. */
  readonly suggestedDates: ActivityDates;
  /** The activity the record dialog is open for. */
  readonly recording: Recording | undefined;
  /** The review could not be read after a record: it has to be refreshed by hand. */
  readonly reviewRefreshNeeded: boolean;
  /** The rows saved with the draft, at the version a save sends back. */
  readonly stored: SavedDraftActivities;
};

/** What a plan opens with. */
export type PlanOpening = Pick<
  PlanModel,
  'reviewed' | 'activityFocus' | 'savedRows' | 'editedRows' | 'hiddenDefaultRows' | 'stored'
>;

/** What the person changed in a plan draft. The hook that sends it works out from the view what it needs. */
export type PlanEdit =
  | { readonly type: 'rowAdded'; readonly row: DraftActivity }
  // `hidden` is the row of a hidden activity that joins the edited rows; `cut` the green manure cut being changed.
  | {
      readonly type: 'rowChanged';
      readonly id: string;
      readonly change: Partial<DraftActivity>;
      readonly hidden?: DraftActivity;
      readonly cut?: DraftActivity;
    }
  // A row added for a transplant day goes; `stored` says it was kept, so it stays off its card until saved.
  | { readonly type: 'rowDropped'; readonly row: DraftActivity; readonly stored: boolean }
  // An activity is shown, with `parent` the hidden row that brings it, and `date` filled in when it has none.
  | { readonly type: 'activityRevealed'; readonly id: string; readonly parent?: DraftActivity; readonly date?: string }
  // Every activity without a date takes the one in `dates`; undone, those still on that day lose it.
  | { readonly type: 'suggestedDatesUsed'; readonly dates: ActivityDates }
  | { readonly type: 'suggestedDatesUndone' }
  | { readonly type: 'removalStaged'; readonly removal: StagedRemoval }
  | { readonly type: 'removalUndone'; readonly id: string }
  | { readonly type: 'manualTransplantReleased'; readonly id: string }
  // A transplant added by hand takes its seedlings from `link`, or from none.
  | { readonly type: 'manualTransplantChosen'; readonly id: string; readonly link?: SeedbedLinkTarget }
  | { readonly type: 'recordingOpened'; readonly recording: Recording }
  | { readonly type: 'recordingClosed' };

/** What a request of the plan learned, or what it stopped at. */
export type PlanResult =
  | { readonly type: 'noticesCleared' }
  | { readonly type: 'rowsStored'; readonly stored: SavedDraftActivities }
  | { readonly type: 'rowRefused'; readonly id: string }
  // The review was read again after a record. `replacements` gives each earlier proposal, by key, the
  // proposal that replaces it; `added` are the rows of new proposals; `positions` the rows of every
  // position proposal in reach, of which those no row plans yet are added.
  | {
      readonly type: 'reviewRead';
      readonly reviewed: ReviewedDraftPlan;
      readonly replacements: ReadonlyMap<string, ActivityProposal>;
      readonly added: readonly DraftActivity[];
      readonly positions: readonly DraftActivity[];
    }
  | { readonly type: 'reviewReadFailed' }
  | { readonly type: 'refreshStarted'; readonly refresh: PendingRefresh }
  // The draft did not change, so only the rows were saved.
  | { readonly type: 'draftKept'; readonly rows: readonly DraftActivity[] }
  // The plan was rebuilt from a saved draft. `baseline` is given when the rows could not be saved.
  | {
      readonly type: 'planRefreshed';
      readonly reviewed: ReviewedDraftPlan;
      readonly rows: readonly DraftActivity[];
      readonly baseline?: readonly DraftActivity[];
    }
  | {
      readonly type: 'activitiesAdopted';
      readonly reviewed: ReviewedDraftPlan;
      readonly rows: readonly DraftActivity[];
      readonly baseline: readonly DraftActivity[];
      readonly notice?: PlanNotice;
    }
  // An activity came back from the calendar: rows with `dropped` ids or stored keys give way to `restored`.
  | {
      readonly type: 'activityUnplanned';
      readonly reviewed: ReviewedDraftPlan;
      readonly restored: readonly DraftActivity[];
      readonly positions: readonly DraftActivity[];
      readonly dropped: { readonly ids: ReadonlySet<string>; readonly keys: ReadonlySet<string> };
      readonly title: string;
    };

export type PlanEvent = PlanEdit | PlanResult;
