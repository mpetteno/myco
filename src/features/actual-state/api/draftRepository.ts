/*
 * Reads a garden's named drafts and calls the database functions that save, close and delete
 * them. Each save names the version the person saw, so a stale draft is refused. See docs/database.md.
 */

import type { GardenDraft, GardenDraftSummary } from '@/domain/activities/gardenTimeline';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { validateGarden } from '@/domain/gardens/gardenDocument';
import { GardenStorageError } from '@/shared/errors/gardenErrors';
import { getSupabaseClient } from '@/shared/supabase/client';
import { errorCodes } from '@/shared/supabase/errorCodes';
import { READ_PAGE_SIZE } from '@/shared/supabase/paging';

import { timelineError } from './timelineErrors';
import { type Row } from './timelineRepository';

/** The draft as the person saved it: `currentVersion` is the one they saw, none for a new draft. */
export type DraftChange = {
  readonly id: string;
  readonly currentVersion: number | undefined;
  readonly title: string;
  readonly document: GardenDocument;
};

const draftColumns = 'id,garden_id,title,version,created_at,updated_at,created_by,closed_at';

export async function listDrafts(gardenId: string): Promise<GardenDraftSummary[]> {
  const client = getSupabaseClient();
  const labelsRequest = client.rpc('list_garden_draft_creators', { p_garden_id: gardenId });
  const rows: GardenDraftSummary[] = [];
  for (let offset = 0; ; offset += READ_PAGE_SIZE) {
    const { data, error } = await client
      .from('garden_drafts')
      .select(draftColumns)
      .eq('garden_id', gardenId)
      .order('created_at')
      .order('id')
      .range(offset, offset + READ_PAGE_SIZE - 1);
    if (error) throw timelineError(error);
    rows.push(...(data as unknown as readonly Row[]).map(summary));
    if (data.length < READ_PAGE_SIZE) break;
  }
  const { data } = await labelsRequest;
  const labels = new Map(
    ((data as readonly { user_id: string; display_label: string | null }[] | null) ?? []).map((row) => [
      row.user_id,
      row.display_label ?? undefined,
    ]),
  );
  return rows.map((row) => ({ ...row, creatorLabel: row.createdBy ? labels.get(row.createdBy) : undefined }));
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
  const problem = validateGarden(document);
  if (problem) throw new GardenStorageError(problem);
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

/** Closing leaves the draft's version alone, so a change elsewhere is detected by `updatedAt`. */
export async function setDraftClosed(current: GardenDraftSummary, closed: boolean): Promise<GardenDraftSummary> {
  const { data, error } = await getSupabaseClient()
    .rpc('set_garden_draft_closed', {
      p_garden_id: current.gardenId,
      p_draft_id: current.id,
      p_expected_updated_at: current.updatedAt,
      p_closed: closed,
    })
    .single();
  if (error) throw timelineError(error);
  return summary(data as Row);
}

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
