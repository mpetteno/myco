/*
 * Reads the notes of a garden from garden_notes, newest observation first and 20 at a time,
 * saves and deletes them through save_garden_note and delete_garden_note, and uploads their
 * photos. A write names the loaded version. A refused write is thrown as the database gives it
 * and a failed read as the app's error; noteError (noteErrors.ts) chooses the message either way.
 * See docs/saved-gardens.md, "Garden Notes".
 */

import { MAX_NOTE_TARGET_LABEL_LENGTH, noteCategories, noteTargetKinds } from '@/domain/notes/noteModel';
import type { Note, NoteTarget } from '@/domain/notes/noteModel';
import type { NoteListFilters } from '@/features/notes/types/gardenNotes';
import { downloadPhoto, uploadStagedPhoto } from '@/shared/photos/photoRepository';
import { getSupabaseClient } from '@/shared/supabase/client';
import { readPage } from '@/shared/supabase/paging';
import { checked, integer, oneOf, optionalText, text } from '@/shared/supabase/rows';
import type { Row } from '@/shared/supabase/rows';
import { browserTimeZone } from '@/shared/supabase/timeZone';

import { noteTexts } from './noteErrors';

const PAGE_SIZE = 20;

const isTargetKind = oneOf(noteTargetKinds);

const isCategory = oneOf(noteCategories);

type NoteCursor = Pick<Note, 'id' | 'date' | 'createdAt'>;

export const downloadNoteImage = downloadPhoto;

type NoteContent = Pick<Note, 'id' | 'target' | 'date' | 'body' | 'category' | 'imagePath'>;

/** `before` is the last note already shown. The notes of the seedbed include those of its crops. */
export async function listNotes(
  gardenId: string,
  { target, kind, category }: NoteListFilters,
  before?: NoteCursor,
): Promise<{ notes: Note[]; hasMore: boolean }> {
  let query = getSupabaseClient()
    .from('garden_notes')
    .select('id,version,target_kind,target_id,bed_id,target_label,observed_on,created_at,body,category,photo_path')
    .eq('garden_id', gardenId);
  if (target?.kind === 'seedbed') query = query.in('target_kind', ['seedbed', 'seedbed_crop']);
  else if (target) {
    query = query.eq('target_kind', target.kind);
    if ('id' in target) query = query.eq('target_id', target.id);
    if (target.kind === 'area') query = query.eq('bed_id', target.bedId);
  } else if (kind) query = query.eq('target_kind', kind);
  if (category === 'uncategorized') query = query.is('category', null);
  else if (category) query = query.eq('category', category);
  if (before)
    query = query.or(
      [
        `observed_on.lt.${before.date}`,
        `and(observed_on.eq.${before.date},created_at.lt.${before.createdAt})`,
        `and(observed_on.eq.${before.date},created_at.eq.${before.createdAt},id.lt.${before.id})`,
      ].join(','),
    );
  const page = query
    .order('observed_on', { ascending: false })
    .order('created_at', { ascending: false })
    .order('id', { ascending: false });
  const { rows, hasMore } = await readPage(PAGE_SIZE, (limit) => page.limit(limit), noteTexts);
  return { notes: rows.map(fromRow), hasMore };
}

export function stageNoteImage(gardenId: string, imageId: string, file: File): Promise<string> {
  return uploadStagedPhoto(`${gardenId}/${imageId}`, file, async () => {
    const { data, error } = await getSupabaseClient().rpc('stage_note_photo', {
      p_garden_id: gardenId,
      p_photo_id: imageId,
    });
    if (error) throw error;
    return data === true;
  });
}

export async function saveNote(
  gardenId: string,
  note: NoteContent,
  expectedVersion: number | null,
  requestId: string,
): Promise<void> {
  const { target } = note;
  const { error } = await getSupabaseClient().rpc('save_garden_note', {
    p_garden_id: gardenId,
    p_id: note.id,
    p_expected_version: expectedVersion,
    p_request_id: requestId,
    p_target_kind: target.kind,
    p_target_id: 'id' in target ? target.id : null,
    p_bed_id: target.kind === 'area' ? target.bedId : null,
    p_target_label: 'label' in target ? target.label.slice(0, MAX_NOTE_TARGET_LABEL_LENGTH) : null,
    p_observed_on: note.date,
    p_time_zone: browserTimeZone(),
    p_body: note.body,
    p_category: note.category,
    p_photo_path: note.imagePath,
  });
  if (error) throw error;
}

export async function deleteNote(gardenId: string, note: Note): Promise<void> {
  const { error } = await getSupabaseClient().rpc('delete_garden_note', {
    p_garden_id: gardenId,
    p_id: note.id,
    p_expected_version: note.version,
  });
  if (error) throw error;
}

function fromRow(row: Row): Note {
  return {
    id: text(row, 'id'),
    version: integer(row, 'version'),
    target: targetFromRow(row),
    date: text(row, 'observed_on'),
    createdAt: text(row, 'created_at'),
    body: text(row, 'body'),
    category: row.category === null ? null : checked(row, 'category', isCategory),
    imagePath: optionalText(row, 'photo_path') ?? null,
  };
}

// The id and label columns are set for every kind of place that has them, and the bed for an area.
function targetFromRow(row: Row): NoteTarget {
  const kind = checked(row, 'target_kind', isTargetKind);
  if (kind === 'garden' || kind === 'seedbed') return { kind };
  const place = { id: text(row, 'target_id'), label: text(row, 'target_label') };
  return kind === 'area' ? { kind, ...place, bedId: text(row, 'bed_id') } : { kind, ...place };
}
