/*
 * How the events of a plan draft change its state (types/planModel.ts). A row edit, a removal,
 * a seedbed choice, the record dialog and the result of each request are events; the requests
 * themselves run in the hooks, which send what they learned. The three results that rebuild the
 * rows (the draft kept, the plan refreshed, tasks adopted) set the rows, the baseline they are
 * compared with and the review context through one helper, `rebuilt`, which also drops the
 * seedbed changes and the refused row. An activity taken off the calendar comes back beside the
 * rows instead, as seedbed changes may wait while it is. See docs/architecture.md, "Follow the code".
 */

import { activityKey } from '@/domain/activities/draftActivityPlan';
import { draftRowKey, savedRow } from '@/domain/activities/plannerRows';
import type { PlannerRow } from '@/domain/activities/plannerRows';
import type { SeedbedChange } from '@/domain/activities/plannerSeedbed';
import { seedbedLinkKey } from '@/domain/seedbed/seedbed';
import type { SeedbedLinkTarget } from '@/domain/seedbed/seedbed';
import type { ReviewContext } from '@/features/planning/types/planDraftTypes';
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
  'tasksAdopted',
  'activityUnplanned',
]);

/** The model of a plan as it opens. */
export function openedPlan(opening: PlanOpening): PlanModel {
  return {
    ...opening,
    seedbedChanges: new Map(),
    rows: opening.initialRows,
    saved: false,
    unplannedTitle: '',
    invalidRows: new Set(),
    activityStatus: undefined,
    removedLocalBatches: new Set(),
    stagedRemovals: [],
    refreshContext: undefined,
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
      return { ...model, saved: false, rows: [...model.rows, event.row] };
    case 'rowChanged':
      return changedRow(model, event);
    case 'rowDropped':
      return droppedRow(model, event.row, event.stored);
    case 'activityRevealed':
      return revealedActivity(model, event);
    case 'removalStaged':
      return {
        ...model,
        saved: false,
        activityStatus: undefined,
        stagedRemovals: [...model.stagedRemovals, event.removal],
        rows: model.rows.filter((row) => row.id !== event.removal.row.id),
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
      return { ...model, stagedRemovals: [], refreshContext: event.refresh };
    case 'draftKept':
      return {
        ...rebuilt(model, { rows: event.rows, baseline: event.rows }),
        removedLocalBatches: new Set(),
        stagedRemovals: [],
        saved: true,
      };
    case 'planRefreshed':
      return {
        ...rebuilt(model, { context: event.context, rows: event.rows, baseline: event.baseline ?? event.rows }),
        activityFocus: undefined,
        refreshContext: undefined,
        ...(event.baseline ? {} : { removedLocalBatches: new Set<string>(), saved: true }),
      };
    case 'tasksAdopted':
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
  next: { context?: ReviewContext; rows: readonly PlannerRow[]; baseline: readonly PlannerRow[] },
): PlanModel {
  return {
    ...model,
    context: next.context ?? model.context,
    rows: next.rows,
    initialRows: next.baseline,
    seedbedChanges: new Map(),
    invalidRows: new Set(),
  };
}

// A change to a green manure cut is copied onto the draft of the sowing that plans it.
function changedRow(model: PlanModel, { id, change, hidden, cut }: Extract<PlanEdit, { type: 'rowChanged' }>) {
  const joins = (rows: readonly PlannerRow[]) => !!hidden && !rows.some((row) => row.id === id);
  return {
    ...model,
    saved: false,
    unplannedTitle: '',
    activityStatus: undefined,
    initialRows: hidden && joins(model.initialRows) ? [...model.initialRows, hidden] : model.initialRows,
    rows:
      hidden && joins(model.rows)
        ? [...model.rows, { ...hidden, ...change }]
        : model.rows.map((row) => {
            if (row.id === id) return { ...row, ...change };
            return cut && cut.cutParentId === row.id ? withCutDraft(row, { ...cut, ...change }) : row;
          }),
  };
}

// The sowing's draft of its cut, after the cut changed.
function withCutDraft(row: PlannerRow, cut: PlannerRow): PlannerRow {
  if (!row.greenManureDraft) return row;
  return {
    ...row,
    greenManureDraft: {
      profile: row.greenManureDraft.profile,
      cutDate: cut.plannedDate,
      nextCropDate: cut.greenManureCut?.nextCropDate,
      cutDetails: { title: cut.title, notes: cut.notes, workRecap: cut.workRecap, workItems: cut.workItems },
    },
  };
}

function revealedActivity(model: PlanModel, { id, parent, date }: Extract<PlanEdit, { type: 'activityRevealed' }>) {
  const fillDate = (row: PlannerRow) =>
    row.id === id && date && !row.plannedDate ? { ...row, plannedDate: date } : row;
  const dated = date ? { ...model, saved: false, unplannedTitle: '', activityStatus: undefined } : model;
  if (!parent) return date ? { ...dated, rows: model.rows.map(fillDate) } : dated;
  const shown = model.rows.some((row) => row.id === parent.id);
  return {
    ...dated,
    rows: shown ? model.rows.map(fillDate) : [...model.rows, fillDate(parent)],
    initialRows: model.initialRows.some((row) => row.id === parent.id)
      ? model.initialRows
      : [...model.initialRows, parent],
  };
}

function droppedRow(model: PlanModel, dropped: PlannerRow, stored: boolean): PlanModel {
  return {
    ...model,
    saved: false,
    rows: model.rows.filter((row) => row.id !== dropped.id),
    removedLocalBatches: stored
      ? new Set([...model.removedLocalBatches, draftRowKey(savedRow(dropped))])
      : model.removedLocalBatches,
  };
}

function undoneRemoval(model: PlanModel, id: string): PlanModel {
  const removal = model.stagedRemovals.find((value) => value.row.id === id);
  if (!removal) return model;
  return {
    ...model,
    stagedRemovals: model.stagedRemovals.filter((value) => value !== removal),
    rows: [...model.rows, removal.row],
  };
}

function withoutTransplant(changes: ReadonlyMap<string, SeedbedChange>, id: string) {
  return new Map([...changes].filter(([, change]) => change.manualTransplantId !== id));
}

// The link a transplant added by hand takes its seedlings from, unless the draft has it already.
function chosenTransplant(model: PlanModel, id: string, link: SeedbedLinkTarget | undefined) {
  const next = withoutTransplant(model.seedbedChanges, id);
  if (!link) return next;
  const key = seedbedLinkKey(link);
  const previous = model.seedbedChanges.get(key);
  const saved = model.context.source.garden.seedbed?.links.some((other) => seedbedLinkKey(other) === key);
  if (previous?.manualTransplantId === id) next.set(key, previous);
  else if (!next.has(key) && !saved) next.set(key, { link, manualTransplantId: id });
  return next;
}

// Each row keeps its proposal when the review still has one for it; a sowing batch keeps its seed plan.
function readReview(model: PlanModel, event: Extract<PlanResult, { type: 'reviewRead' }>): PlanModel {
  const reviewedRows = (rows: readonly PlannerRow[]) =>
    rows.flatMap((row) => {
      if (!row.suggestion) return [row];
      const suggestion = event.reviewed.get(activityKey(row.suggestion));
      if (!suggestion) return [];
      return row.sowingBatchId
        ? [{ ...row, suggestion }]
        : [{ ...row, suggestion, seedbedPlan: suggestion.seedbedPlan }];
    });
  const merge = (rows: readonly PlannerRow[]) => {
    const kept = model.activityFocus ? reviewedRows(rows) : [...reviewedRows(rows), ...event.added];
    const planned = new Set(kept.flatMap((row) => (row.suggestion ? [activityKey(row.suggestion)] : [])));
    return [...kept, ...event.positions.filter((row) => row.suggestion && !planned.has(activityKey(row.suggestion)))];
  };
  return {
    ...model,
    context: event.context,
    overviewDefaults: model.activityFocus
      ? new Map(
          [...reviewedRows([...model.overviewDefaults.values()]), ...event.added].flatMap((row) =>
            row.suggestion ? [[activityKey(row.suggestion), row] as const] : [],
          ),
        )
      : model.overviewDefaults,
    rows: merge(model.rows),
    initialRows: merge(model.initialRows),
    reviewRefreshNeeded: false,
  };
}

function unplannedActivity(model: PlanModel, event: Extract<PlanResult, { type: 'activityUnplanned' }>): PlanModel {
  const { ids, keys } = event.dropped;
  const kept = (row: PlannerRow) => !ids.has(row.id) && !keys.has(draftRowKey(savedRow(row)));
  const back = [...event.restored, ...event.positions];
  return {
    ...model,
    context: event.context,
    rows: [...model.rows.filter(kept), ...back],
    initialRows: [...model.initialRows.filter(kept), ...back],
    unplannedTitle: event.title,
    saved: false,
  };
}
