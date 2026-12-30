/*
 * Reads a garden's named drafts and calls the database functions that save, close and delete
 * them, with the planner's rows each draft keeps. A draft's document and its rows are checked by
 * their shape as they are read. Each save names the version the person saw, so a stale draft or
 * list is refused. It also reads the turns the drafts plant the garden's areas in, which Actual
 * state draws on the recorded garden. See docs/database.md.
 */

import { storedRow, validSavedDraftActivities } from '@/domain/activities/draftActivities';
import type { SavedDraftActivity } from '@/domain/activities/draftActivities';
import { validMissedAreas } from '@/domain/activities/drafts';
import type { GardenDraft, DraftListItem } from '@/domain/activities/drafts';
import { validateGarden, validDocumentShape } from '@/domain/gardens/gardenDocument';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { isSuccession } from '@/domain/layout/succession';
import type { GardenTurns } from '@/domain/layout/succession';
import { invalidError } from '@/shared/errors/dataError';
import { getSupabaseClient } from '@/shared/supabase/client';
import { call, dataOf, readOne } from '@/shared/supabase/database';
import { readAll } from '@/shared/supabase/paging';
import { checked, integer, optionalText, rowOf, rowsOf, text } from '@/shared/supabase/rows';
import type { DatabaseRow } from '@/shared/supabase/rows';

import { draftSaveTexts, activityTexts } from './activityErrors';

/** The draft as the person saved it: `currentVersion` is the one they saw, none for a new draft. */
export type DraftChange = {
  readonly id: string;
  readonly currentVersion: number | undefined;
  readonly title: string;
  readonly document: GardenDocument;
};

/** The planner's rows of a draft that are not scheduled yet, and the version of their list: none before a save. */
export type SavedDraftActivities = {
  readonly version: number | undefined;
  readonly rows: readonly SavedDraftActivity[];
};

const draftColumns = 'id,garden_id,title,version,created_at,updated_at,created_by,closed_at';

export async function listDrafts(gardenId: string): Promise<DraftListItem[]> {
  const client = getSupabaseClient();
  // The labels go out beside the pages; a failure there leaves the list without names, marked.
  // A creator the labels do not list has left the garden.
  const [creators, read] = await Promise.all([
    call('list_garden_draft_creators', { p_garden_id: gardenId }).then(rowsOf, () => null),
    readAll(
      (from, to) =>
        client
          .from('garden_drafts')
          .select(draftColumns)
          .eq('garden_id', gardenId)
          .order('created_at')
          .order('id')
          .range(from, to),
      activityTexts,
    ),
  ]);
  const rows: DraftListItem[] = read.map(summary);
  if (!creators) return rows.map((row) => ({ ...row, creatorLabelMissing: true }));
  const labels = new Map(creators.map((row) => [text(row, 'user_id'), optionalText(row, 'display_label')]));
  return rows.map((row) => {
    if (!row.createdBy) return row;
    if (!labels.has(row.createdBy)) return { ...row, creatorLeft: true };
    return { ...row, creatorLabel: labels.get(row.createdBy) };
  });
}

export async function loadDraft(id: string): Promise<GardenDraft> {
  const row = await readOne(
    getSupabaseClient()
      .from('garden_drafts')
      .select(`${draftColumns},document,missed_areas`)
      .eq('id', id)
      .maybeSingle(),
    activityTexts,
  );
  return draft(row);
}

export async function saveDraft(
  gardenId: string,
  { id, currentVersion, title, document }: DraftChange,
  requestId: string,
): Promise<GardenDraft> {
  const problem = invalidError(validateGarden(document));
  if (problem) throw problem;
  const data = await call(
    'save_garden_draft',
    {
      p_garden_id: gardenId,
      p_draft_id: id,
      p_expected_version: currentVersion ?? null,
      p_request_id: requestId,
      p_title: title,
      p_document: document,
    },
    { oneRow: true, texts: draftSaveTexts },
  );
  return draft(rowOf(data));
}

/** Deletes the draft at the version that was loaded; `withPlanned` deletes the activities still planned from it too. */
export async function deleteDraft(current: DraftListItem, withPlanned: boolean): Promise<void> {
  await call(
    'delete_garden_draft',
    {
      p_garden_id: current.gardenId,
      p_draft_id: current.id,
      p_expected_version: current.version,
      p_with_planned: withPlanned,
    },
    { texts: activityTexts },
  );
}

/** Closes or reopens the draft at the version that was loaded; closing leaves the version alone. */
export async function setDraftClosed(current: DraftListItem, closed: boolean): Promise<DraftListItem> {
  const data = await call(
    'set_garden_draft_closed',
    {
      p_garden_id: current.gardenId,
      p_draft_id: current.id,
      p_expected_version: current.version,
      p_closed: closed,
    },
    { oneRow: true, texts: activityTexts },
  );
  return summary(rowOf(data));
}

export async function loadDraftActivities(draftId: string): Promise<SavedDraftActivities> {
  const data = await dataOf(
    getSupabaseClient()
      .from('garden_draft_activities')
      .select('activities,version')
      .eq('draft_id', draftId)
      .maybeSingle(),
    activityTexts,
  );
  return data ? activityList(rowOf(data)) : { version: undefined, rows: [] };
}

/**
 * Saves the whole list for the draft version the planner shows; `currentVersion` is the list's version as it
 * was loaded. Only the fields of a saved row go out, without empty checklist items.
 */
export async function saveDraftActivities(
  draft: Pick<DraftListItem, 'gardenId' | 'id' | 'version'>,
  currentVersion: number | undefined,
  rows: readonly SavedDraftActivity[],
  requestId: string,
): Promise<SavedDraftActivities> {
  const data = await call(
    'save_garden_draft_activities',
    {
      p_garden_id: draft.gardenId,
      p_draft_id: draft.id,
      p_draft_version: draft.version,
      p_expected_version: currentVersion ?? null,
      p_request_id: requestId,
      p_activities: rows.map(storedRow),
    },
    { oneRow: true, texts: draftSaveTexts },
  );
  return activityList(rowOf(data));
}

/**
 * The turns the drafts of a garden plant its areas in, by area id. For each area the open draft
 * changed last that holds it counts, or else the closed one changed last; an area that draft
 * plants at once is not named.
 */
export async function loadGardenTurns(gardenId: string): Promise<GardenTurns> {
  const turns = rowOf(await call('load_garden_turns', { p_garden_id: gardenId }, { texts: activityTexts }));
  return Object.fromEntries(Object.keys(turns).map((areaId) => [areaId, checked(turns, areaId, isSuccession)]));
}

const activityList = (row: DatabaseRow): SavedDraftActivities => ({
  version: integer(row, 'version'),
  rows: checked(row, 'activities', validSavedDraftActivities),
});

const summary = (row: DatabaseRow): DraftListItem => ({
  id: text(row, 'id'),
  gardenId: text(row, 'garden_id'),
  title: text(row, 'title'),
  version: integer(row, 'version'),
  createdAt: text(row, 'created_at'),
  updatedAt: text(row, 'updated_at'),
  createdBy: optionalText(row, 'created_by'),
  closedAt: optionalText(row, 'closed_at'),
});

// A draft's document by its shape: the app's validation runs when it is saved, so a draft saved under older rules still opens.
const draft = (row: DatabaseRow): GardenDraft => ({
  ...summary(row),
  document: checked(row, 'document', validDocumentShape),
  missedAreas: checked(row, 'missed_areas', validMissedAreas),
});
