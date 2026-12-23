/*
 * How the events of a plan draft change its state (types/planModel.ts). A row edit, a removal,
 * a seedbed choice, the record dialog and the result of each request are events; the requests
 * themselves run in the hooks, which send what they learned. The three results that rebuild the
 * rows (the draft kept, the plan refreshed, activities adopted) set the rows, the baseline they are
 * compared with and the reviewed draft through one helper, `rebuilt`, which also drops the
 * seedbed changes, the refused row and the Undo of the suggested dates. An activity taken off the calendar comes back beside the
 * rows instead, as seedbed changes may wait while it is. See docs/architecture.md, "Follow the code".
 */

import { activityKey } from '@/domain/activities/activityProposals';
import { draftRowKey, greenManureDraftFromCut, savedRow } from '@/domain/activities/draftActivities';
import type { DraftActivity } from '@/domain/activities/draftActivities';
import type { SeedbedLinkChange } from '@/domain/activities/planSeedbed';
import { rowsWithDates, rowsWithoutDates } from '@/domain/activities/suggestedDates';
import { seedbedLinkKey } from '@/domain/seedbed/seedbed';
import type { SeedbedLinkTarget } from '@/domain/seedbed/seedbed';
import type { ReviewedDraftPlan } from '@/features/planning/types/draftPlan';
import type { PlanEdit, PlanEvent, PlanModel, PlanOpening, PlanResult } from '@/features/planning/types/planModel';

const results: ReadonlySet<PlanEvent['type']> = new Set<PlanResult['type']>([
  'noticesCleared',
  'rowsStored',
  'rowRefused',
  'reviewRead',
  'reviewReadFailed',
  'refreshStarted',
  'draftKept',
  'planRefreshed',
  'activitiesAdopted',
  'activityUnplanned',
]);

/** The model of a plan as it opens. */
export function openedPlan(opening: PlanOpening): PlanModel {
  return {
    ...opening,
    seedbedChanges: new Map(),
    saved: false,
    unplannedTitle: '',
    invalidRows: new Set(),
    activityStatus: undefined,
    removedStoredRowKeys: new Set(),
    stagedRemovals: [],
    pendingRefresh: undefined,
    suggestedDates: new Map(),
    recording: undefined,
    reviewRefreshNeeded: false,
  };
}

/** The plan after `event`. */
export function planReducer(model: PlanModel, event: PlanEvent): PlanModel {
  return isResult(event) ? answeredPlan(model, event) : editedPlan(model, event);
}

function isResult(event: PlanEvent): event is PlanResult {
  return results.has(event.type);
}

function editedPlan(model: PlanModel, event: PlanEdit): PlanModel {
  switch (event.type) {
    case 'rowAdded':
      return { ...model, saved: false, editedRows: [...model.editedRows, event.row] };
    case 'rowChanged':
      return changedRow(model, event);
    case 'rowDropped':
      return droppedRow(model, event.row, event.stored);
    case 'activityRevealed':
      return revealedActivity(model, event);
    case 'suggestedDatesUsed':
      return {
        ...withoutNotices(model),
        editedRows: rowsWithDates(model.editedRows, event.dates),
        suggestedDates: new Map([...model.suggestedDates, ...event.dates]),
      };
    case 'suggestedDatesUndone':
      return {
        ...withoutNotices(model),
        editedRows: rowsWithoutDates(model.editedRows, model.suggestedDates),
        // An activity whose removal waits comes back without its date too.
        stagedRemovals: model.stagedRemovals.map((removal) => ({
          ...removal,
          row: rowsWithoutDates([removal.row], model.suggestedDates)[0],
        })),
        suggestedDates: new Map(),
      };
    case 'removalStaged':
      return {
        ...model,
        saved: false,
        activityStatus: undefined,
        stagedRemovals: [...model.stagedRemovals, event.removal],
        editedRows: model.editedRows.filter((row) => row.id !== event.removal.row.id),
      };
    case 'removalUndone':
      return undoneRemoval(model, event.id);
    case 'manualTransplantReleased':
      return { ...model, seedbedChanges: withoutTransplant(model.seedbedChanges, event.id) };
    case 'manualTransplantChosen':
      return { ...model, seedbedChanges: chosenTransplant(model, event.id, event.link) };
    case 'recordingOpened':
      return { ...model, recording: event.recording };
    case 'recordingClosed':
      return { ...model, recording: undefined };
  }
}

function answeredPlan(model: PlanModel, event: PlanResult): PlanModel {
  switch (event.type) {
    case 'noticesCleared':
      return { ...model, unplannedTitle: '', activityStatus: undefined };
    case 'rowsStored':
      return { ...model, stored: event.stored };
    case 'rowRefused':
      return { ...model, invalidRows: new Set([event.id]) };
    case 'reviewRead':
      return readReview(model, event);
    case 'reviewReadFailed':
      return { ...model, reviewRefreshNeeded: true };
    case 'refreshStarted':
      return { ...model, stagedRemovals: [], pendingRefresh: event.refresh };
    case 'draftKept':
      return {
        ...rebuilt(model, { rows: event.rows, baseline: event.rows }),
        removedStoredRowKeys: new Set(),
        stagedRemovals: [],
        saved: true,
      };
    case 'planRefreshed':
      return {
        ...rebuilt(model, { reviewed: event.reviewed, rows: event.rows, baseline: event.baseline ?? event.rows }),
        activityFocus: undefined,
        pendingRefresh: undefined,
        ...(event.baseline ? {} : { removedStoredRowKeys: new Set<string>(), saved: true }),
      };
    case 'activitiesAdopted':
      return {
        ...rebuilt(model, event),
        saved: false,
        unplannedTitle: '',
        activityStatus: event.notice ?? model.activityStatus,
      };
    case 'activityUnplanned':
      return unplannedActivity(model, event);
  }
}

// The rows and the baseline set together, with the seedbed changes and the refused row gone:
// what every rebuild of the plan does.
function rebuilt(
  model: PlanModel,
  next: { reviewed?: ReviewedDraftPlan; rows: readonly DraftActivity[]; baseline: readonly DraftActivity[] },
): PlanModel {
  return {
    ...model,
    reviewed: next.reviewed ?? model.reviewed,
    editedRows: next.rows,
    savedRows: next.baseline,
    seedbedChanges: new Map(),
    invalidRows: new Set(),
    suggestedDates: new Map(),
  };
}

// What the last request left to say goes once the plan changes.
function withoutNotices(model: PlanModel): PlanModel {
  return { ...model, saved: false, unplannedTitle: '', activityStatus: undefined };
}

// A change to a green manure cut is copied onto the draft of the sowing that plans it.
function changedRow(model: PlanModel, { id, change, hidden, cut }: Extract<PlanEdit, { type: 'rowChanged' }>) {
  const joins = (rows: readonly DraftActivity[]) => !!hidden && !rows.some((row) => row.id === id);
  return {
    ...withoutNotices(model),
    savedRows: hidden && joins(model.savedRows) ? [...model.savedRows, hidden] : model.savedRows,
    editedRows:
      hidden && joins(model.editedRows)
        ? [...model.editedRows, { ...hidden, ...change }]
        : model.editedRows.map((row) => {
            if (row.id === id) return { ...row, ...change };
            return cut && cut.cutParentId === row.id ? withCutDraft(row, { ...cut, ...change }) : row;
          }),
  };
}

// The sowing's draft of its cut, after the cut changed.
function withCutDraft(row: DraftActivity, cut: DraftActivity): DraftActivity {
  if (!row.greenManureDraft) return row;
  return { ...row, greenManureDraft: greenManureDraftFromCut(cut, row.greenManureDraft.profile) };
}

function revealedActivity(model: PlanModel, { id, parent, date }: Extract<PlanEdit, { type: 'activityRevealed' }>) {
  const fillDate = (row: DraftActivity) =>
    row.id === id && date && !row.plannedDate ? { ...row, plannedDate: date } : row;
  const dated = date ? withoutNotices(model) : model;
  if (!parent) return date ? { ...dated, editedRows: model.editedRows.map(fillDate) } : dated;
  const shown = model.editedRows.some((row) => row.id === parent.id);
  return {
    ...dated,
    editedRows: shown ? model.editedRows.map(fillDate) : [...model.editedRows, fillDate(parent)],
    savedRows: model.savedRows.some((row) => row.id === parent.id) ? model.savedRows : [...model.savedRows, parent],
  };
}

function droppedRow(model: PlanModel, dropped: DraftActivity, stored: boolean): PlanModel {
  return {
    ...model,
    saved: false,
    editedRows: model.editedRows.filter((row) => row.id !== dropped.id),
    removedStoredRowKeys: stored
      ? new Set([...model.removedStoredRowKeys, draftRowKey(savedRow(dropped))])
      : model.removedStoredRowKeys,
  };
}

function undoneRemoval(model: PlanModel, id: string): PlanModel {
  const removal = model.stagedRemovals.find((value) => value.row.id === id);
  if (!removal) return model;
  return {
    ...model,
    stagedRemovals: model.stagedRemovals.filter((value) => value !== removal),
    editedRows: [...model.editedRows, removal.row],
  };
}

function withoutTransplant(changes: ReadonlyMap<string, SeedbedLinkChange>, id: string) {
  return new Map([...changes].filter(([, change]) => change.manualTransplantId !== id));
}

// The link a transplant added by hand takes its seedlings from, unless the draft has it already.
function chosenTransplant(model: PlanModel, id: string, link: SeedbedLinkTarget | undefined) {
  const next = withoutTransplant(model.seedbedChanges, id);
  if (!link) return next;
  const key = seedbedLinkKey(link);
  const previous = model.seedbedChanges.get(key);
  const saved = model.reviewed.source.garden.seedbed?.links.some((other) => seedbedLinkKey(other) === key);
  if (previous?.manualTransplantId === id) next.set(key, previous);
  else if (!next.has(key) && !saved) next.set(key, { link, manualTransplantId: id });
  return next;
}

// Each row keeps its proposal when the review still has one for it; a sowing batch keeps its seed plan.
function readReview(model: PlanModel, event: Extract<PlanResult, { type: 'reviewRead' }>): PlanModel {
  const reviewedRows = (rows: readonly DraftActivity[]) =>
    rows.flatMap((row) => {
      if (!row.proposal) return [row];
      const proposal = event.replacements.get(activityKey(row.proposal));
      if (!proposal) return [];
      return row.sowingBatchId ? [{ ...row, proposal }] : [{ ...row, proposal, seedbedLines: proposal.seedbedLines }];
    });
  const merge = (rows: readonly DraftActivity[]) => {
    const kept = model.activityFocus ? reviewedRows(rows) : [...reviewedRows(rows), ...event.added];
    const planned = new Set(kept.flatMap((row) => (row.proposal ? [activityKey(row.proposal)] : [])));
    return [...kept, ...event.positions.filter((row) => row.proposal && !planned.has(activityKey(row.proposal)))];
  };
  return {
    ...model,
    reviewed: event.reviewed,
    hiddenDefaultRows: model.activityFocus
      ? new Map(
          [...reviewedRows([...model.hiddenDefaultRows.values()]), ...event.added].flatMap((row) =>
            row.proposal ? [[activityKey(row.proposal), row] as const] : [],
          ),
        )
      : model.hiddenDefaultRows,
    editedRows: merge(model.editedRows),
    savedRows: merge(model.savedRows),
    reviewRefreshNeeded: false,
  };
}

function unplannedActivity(model: PlanModel, event: Extract<PlanResult, { type: 'activityUnplanned' }>): PlanModel {
  const { ids, keys } = event.dropped;
  const kept = (row: DraftActivity) => !ids.has(row.id) && !keys.has(draftRowKey(savedRow(row)));
  const back = [...event.restored, ...event.positions];
  return {
    ...model,
    reviewed: event.reviewed,
    editedRows: [...model.editedRows.filter(kept), ...back],
    savedRows: [...model.savedRows.filter(kept), ...back],
    unplannedTitle: event.title,
    saved: false,
  };
}
