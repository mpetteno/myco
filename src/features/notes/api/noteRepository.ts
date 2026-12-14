/*
 * Reads the notes of a garden from garden_notes, newest observation first and 20 at a time,
 * saves and deletes them through save_garden_note and delete_garden_note, and uploads their
 * photos. A write names the loaded revision. A refusal is thrown as the database gives it;
 * noteError chooses the message. See docs/saved-gardens.md, "Garden Notes".
 */

import { MAX_NOTE_TARGET_LABEL_LENGTH } from '@/domain/notes/noteModel';
import type { Note, NoteCategory, NoteTarget, NoteTargetKind } from '@/domain/notes/noteModel';
import type { NoteListFilters } from '@/features/notes/types/gardenNotes';
import { messageForCode } from '@/shared/errors/gardenErrors';
import type { CodeMessages } from '@/shared/errors/gardenErrors';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { downloadPhoto, uploadStagedPhoto } from '@/shared/photos/photoRepository';
import { photoError } from '@/shared/photos/photoStorage';
import { getSupabaseClient } from '@/shared/supabase/client';
import { errorCodes } from '@/shared/supabase/errorCodes';
const PAGE_SIZE = 20;

type NoteRow = {
  id: string;
  revision: number;
  target_kind: NoteTargetKind;
  target_id: string | null;
  bed_id: string | null;
  target_label: string | null;
  observed_on: string;
  created_at: string;
  body: string;
  category: NoteCategory | null;
  photo_path: string | null;
};

type NoteCursor = Pick<Note, 'id' | 'date' | 'createdAt'>;

export const downloadNoteImage = downloadPhoto;

type NoteContent = Pick<Note, 'id' | 'target' | 'date' | 'body' | 'category' | 'imagePath'>;

const noteMessages: CodeMessages = {
  [errorCodes.rowChanged]: 'notes.conflict',
  [errorCodes.notAllowed]: 'notes.unavailable',
  [errorCodes.noteTargetUnavailable]: 'notes.targetUnavailable',
};

/** `before` is the last note already shown. The notes of the seedbed include those of its crops. */
export async function listNotes(
  gardenId: string,
  { target, kind, category }: NoteListFilters,
  before?: NoteCursor,
): Promise<{ notes: Note[]; hasMore: boolean }> {
  let query = getSupabaseClient()
    .from('garden_notes')
    .select('id,revision,target_kind,target_id,bed_id,target_label,observed_on,created_at,body,category,photo_path')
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
  const { data, error } = await query
    .order('observed_on', { ascending: false })
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(PAGE_SIZE + 1);
  if (error) throw error;
  return { notes: (data as readonly NoteRow[]).slice(0, PAGE_SIZE).map(fromRow), hasMore: data.length > PAGE_SIZE };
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
  expectedRevision: number | null,
  requestId: string,
): Promise<void> {
  const { target } = note;
  const { error } = await getSupabaseClient().rpc('save_garden_note', {
    p_garden_id: gardenId,
    p_id: note.id,
    p_expected_revision: expectedRevision,
    p_request_id: requestId,
    p_target_kind: target.kind,
    p_target_id: 'id' in target ? target.id : null,
    p_bed_id: target.kind === 'area' ? target.bedId : null,
    p_target_label: 'label' in target ? target.label.slice(0, MAX_NOTE_TARGET_LABEL_LENGTH) : null,
    p_observed_on: note.date,
    p_time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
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
    p_expected_revision: note.revision,
  });
  if (error) throw error;
}

export function noteError(error: unknown, fallback: TranslationKey): TranslationKey {
  return messageForCode(error, noteMessages) ?? photoError(error) ?? fallback;
}

function fromRow(row: NoteRow): Note {
  const target = targetFromRow(row);
  return {
    id: row.id,
    revision: row.revision,
    target,
    date: row.observed_on,
    createdAt: row.created_at,
    body: row.body,
    category: row.category,
    imagePath: row.photo_path,
  };
}

// The id, bed and label columns are set for every kind of place that has them.
function targetFromRow(row: NoteRow): NoteTarget {
  if (row.target_kind === 'garden' || row.target_kind === 'seedbed') return { kind: row.target_kind };
  if (row.target_kind === 'area')
    return { kind: 'area', id: row.target_id!, bedId: row.bed_id!, label: row.target_label! };
  return { kind: row.target_kind, id: row.target_id!, label: row.target_label! };
}
