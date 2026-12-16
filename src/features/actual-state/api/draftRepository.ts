/*
 * Reads a garden's named drafts and calls the database functions that save, close and delete
 * them, with the planner's rows each draft keeps. Each save names the version the person saw,
 * so a stale draft or list is refused. See docs/database.md.
 */

import type { GardenDraft, GardenDraftSummary } from '@/domain/activities/gardenTimeline';
import type { SavedPlanRow } from '@/domain/activities/plannerRows';
import type { WorkItem } from '@/domain/activities/taskWork';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { validateGarden } from '@/domain/gardens/gardenDocument';
import { validationError } from '@/shared/errors/gardenErrors';
import { getSupabaseClient } from '@/shared/supabase/client';
import { errorCodes } from '@/shared/supabase/errorCodes';
import { readAll } from '@/shared/supabase/paging';

import { timelineError } from './timelineErrors';
import { type Row } from './timelineRepository';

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
  const [labelsAnswer, read] = await Promise.all([
    client.rpc('list_garden_draft_creators', { p_garden_id: gardenId }).then((answer) => answer),
    readAll((from, to) =>
      client
        .from('garden_drafts')
        .select(draftColumns)
        .eq('garden_id', gardenId)
        .order('created_at')
        .order('id')
        .range(from, to),
    ),
  ]);
  if (read.error) throw timelineError(read.error);
  const rows: GardenDraftSummary[] = (read.data as unknown as readonly Row[]).map(summary);
  if (labelsAnswer.error) return rows.map((row) => ({ ...row, creatorLabelMissing: true }));
  const labels = new Map(
    ((labelsAnswer.data as readonly { user_id: string; display_label: string | null }[] | null) ?? []).map((row) => [
      row.user_id,
      row.display_label ?? undefined,
    ]),
  );
  return rows.map((row) => {
    if (!row.createdBy) return row;
    if (!labels.has(row.createdBy)) return { ...row, creatorLeft: true };
    return { ...row, creatorLabel: labels.get(row.createdBy) };
  });
}

export async function loadDraft(id: string): Promise<GardenDraft> {
  const { data, error } = await getSupabaseClient()
    .from('garden_drafts')
    .select(`${draftColumns},document`)
    .eq('id', id)
    .maybeSingle();
  if (error || !data) throw timelineError(error ?? { code: errorCodes.notAllowed });
  return draft(data);
}

export async function saveDraft(
  gardenId: string,
  { id, currentVersion, title, document }: DraftChange,
  requestId: string,
): Promise<GardenDraft> {
  const problem = validationError((t) => validateGarden(document, t));
  if (problem) throw problem;
  const { data, error } = await getSupabaseClient()
    .rpc('save_garden_draft', {
      p_garden_id: gardenId,
      p_draft_id: id,
      p_expected_version: currentVersion ?? null,
      p_request_id: requestId,
      p_title: title,
      p_document: document,
    })
    .single();
  if (error) throw timelineError(error);
  return draft(data as Row);
}

export async function removeDraft(current: GardenDraftSummary): Promise<void> {
  const { error } = await getSupabaseClient().rpc('delete_garden_draft', {
    p_garden_id: current.gardenId,
    p_draft_id: current.id,
    p_expected_version: current.version,
  });
  if (error) throw timelineError(error);
}

/** Closes or reopens the draft at the version that was loaded; closing leaves the version alone. */
export async function setDraftClosed(current: GardenDraftSummary, closed: boolean): Promise<GardenDraftSummary> {
  const { data, error } = await getSupabaseClient()
    .rpc('set_garden_draft_closed', {
      p_garden_id: current.gardenId,
      p_draft_id: current.id,
      p_expected_version: current.version,
      p_closed: closed,
    })
    .single();
  if (error) throw timelineError(error);
  return summary(data as Row);
}

export async function loadDraftActivities(draftId: string): Promise<DraftActivities> {
  const { data, error } = await getSupabaseClient()
    .from('garden_draft_activities')
    .select('activities,version')
    .eq('draft_id', draftId)
    .maybeSingle();
  if (error) throw timelineError(error);
  return data ? activityList(data) : { version: undefined, rows: [] };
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
  const { data, error } = await getSupabaseClient()
    .rpc('save_garden_draft_activities', {
      p_garden_id: draft.gardenId,
      p_draft_id: draft.id,
      p_draft_version: draft.version,
      p_expected_version: currentVersion ?? null,
      p_request_id: requestId,
      p_activities: rows.map(storedRow),
    })
    .single();
  if (error) throw timelineError(error);
  return activityList(data as Row);
}

const activityList = (row: Row): DraftActivities => ({
  version: Number(row.version),
  rows: row.activities as SavedPlanRow[],
});

const filledItems = (items: readonly WorkItem[] | undefined) => items?.filter((item) => item.text.trim());

// A row as the list keeps it: each field named, so what only the screen uses stays behind.
const storedRow = (row: SavedPlanRow): SavedPlanRow => {
  const manure = row.greenManureDraft;
  const cut = manure?.cutDetails;
  return {
    id: row.id,
    activityType: row.activityType,
    activityKey: row.activityKey,
    bedId: row.bedId,
    areaId: row.areaId,
    plannedDate: row.plannedDate,
    title: row.title,
    notes: row.notes,
    workRecap: row.workRecap,
    workItems: filledItems(row.workItems),
    greenManureDraft: manure && {
      profile: manure.profile,
      cutDate: manure.cutDate,
      nextCropDate: manure.nextCropDate,
      cutDetails: cut && {
        title: cut.title,
        notes: cut.notes,
        workRecap: cut.workRecap,
        workItems: filledItems(cut.workItems),
      },
    },
    greenManureCut: row.greenManureCut,
    transplantCropKey: row.transplantCropKey,
    transplantBatch: row.transplantBatch,
    sowingBatchId: row.sowingBatchId,
    sowingPlan: row.sowingPlan,
  };
};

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

const draft = (row: Row): GardenDraft => ({ ...summary(row), document: row.document as GardenDocument });
