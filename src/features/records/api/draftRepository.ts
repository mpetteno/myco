/*
 * Reads a garden's named drafts and calls the database functions that save, close and delete
 * them, with the planner's rows each draft keeps. A draft's document and its rows are checked by
 * their shape as they are read. Each save names the version the person saw, so a stale draft or
 * list is refused. See docs/database.md.
 */

import type { GardenDraft, GardenDraftSummary } from '@/domain/activities/gardenTimeline';
import { storedRow, validSavedPlanRows } from '@/domain/activities/plannerRows';
import type { SavedPlanRow } from '@/domain/activities/plannerRows';
import { validateGarden, validDocumentShape } from '@/domain/gardens/gardenDocument';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { invalidError } from '@/shared/errors/dataError';
import { getSupabaseClient } from '@/shared/supabase/client';
import { call, dataOf, readOne } from '@/shared/supabase/database';
import { readAll } from '@/shared/supabase/paging';
import { checked, optionalText, rowOf, rowsOf, text } from '@/shared/supabase/rows';
import type { Row } from '@/shared/supabase/rows';

import { draftSaveTexts, timelineTexts } from './timelineErrors';

/** The draft as the person saved it: `currentVersion` is the one they saw, none for a new draft. */
export type DraftChange = {
  readonly id: string;
  readonly currentVersion: number | undefined;
  readonly title: string;
  readonly document: GardenDocument;
};

/** The planner's rows of a draft that are not scheduled yet, and the version of their list: none before a save. */
export type DraftActivities = { readonly version: number | undefined; readonly rows: readonly SavedPlanRow[] };

const draftColumns = 'id,garden_id,title,version,created_at,updated_at,created_by,closed_at';

export async function listDrafts(gardenId: string): Promise<GardenDraftSummary[]> {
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
      timelineTexts,
    ),
  ]);
  const rows: GardenDraftSummary[] = read.map(summary);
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
    getSupabaseClient().from('garden_drafts').select(`${draftColumns},document`).eq('id', id).maybeSingle(),
    timelineTexts,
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

export async function removeDraft(current: GardenDraftSummary): Promise<void> {
  await call(
    'delete_garden_draft',
    {
      p_garden_id: current.gardenId,
      p_draft_id: current.id,
      p_expected_version: current.version,
    },
    { texts: timelineTexts },
  );
}

/** Closes or reopens the draft at the version that was loaded; closing leaves the version alone. */
export async function setDraftClosed(current: GardenDraftSummary, closed: boolean): Promise<GardenDraftSummary> {
  const data = await call(
    'set_garden_draft_closed',
    {
      p_garden_id: current.gardenId,
      p_draft_id: current.id,
      p_expected_version: current.version,
      p_closed: closed,
    },
    { oneRow: true, texts: timelineTexts },
  );
  return summary(rowOf(data));
}

export async function loadDraftActivities(draftId: string): Promise<DraftActivities> {
  const data = await dataOf(
    getSupabaseClient()
      .from('garden_draft_activities')
      .select('activities,version')
      .eq('draft_id', draftId)
      .maybeSingle(),
    timelineTexts,
  );
  return data ? activityList(rowOf(data)) : { version: undefined, rows: [] };
}

/**
 * Saves the whole list for the draft version the planner shows; `currentVersion` is the list's version as it
 * was loaded. Only the fields of a saved row go out, without empty checklist items.
 */
export async function saveDraftActivities(
  draft: Pick<GardenDraftSummary, 'gardenId' | 'id' | 'version'>,
  currentVersion: number | undefined,
  rows: readonly SavedPlanRow[],
  requestId: string,
): Promise<DraftActivities> {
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

const activityList = (row: Row): DraftActivities => ({
  version: Number(row.version),
  rows: checked(row, 'activities', validSavedPlanRows),
});

const summary = (row: Row): GardenDraftSummary => ({
  id: String(row.id),
  gardenId: String(row.garden_id),
  title: String(row.title),
  version: Number(row.version),
  createdAt: String(row.created_at),
  updatedAt: String(row.updated_at),
  createdBy: typeof row.created_by === 'string' ? row.created_by : undefined,
  closedAt: typeof row.closed_at === 'string' ? row.closed_at : undefined,
});

// A draft's document by its shape: the app's validation runs when it is saved, so a draft saved under older rules still opens.
const draft = (row: Row): GardenDraft => ({ ...summary(row), document: checked(row, 'document', validDocumentShape) });
