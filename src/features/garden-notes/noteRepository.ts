import { getSupabaseClient } from '../../shared/supabase/client';
import type { TranslationKey } from '../../shared/i18n/i18n';
import type { Note, NoteCategory, NoteTarget, NoteTargetKind } from './noteModel';

const bucket = 'garden-note-images';
const pageSize = 20;
type NoteRow = {
  id: string; revision: number; target_kind: NoteTargetKind; target_id: string | null; bed_id: string | null;
  target_label: string | null; observed_on: string; created_at: string; body: string; category: NoteCategory | null; image_path: string | null;
};
type Filters = { target?: NoteTarget; kind: NoteTargetKind | ''; category: NoteCategory | 'uncategorized' | '' };
type NoteCursor = Pick<Note, 'id' | 'date' | 'createdAt'>;

function fromRow(row: NoteRow): Note {
  const target: NoteTarget = row.target_kind === 'garden' || row.target_kind === 'seedbed' ? { kind: row.target_kind }
    : row.target_kind === 'area' ? { kind: 'area', id: row.target_id!, bedId: row.bed_id!, label: row.target_label! }
    : { kind: row.target_kind, id: row.target_id!, label: row.target_label! };
  return { id: row.id, revision: row.revision, target, date: row.observed_on, createdAt: row.created_at,
    body: row.body, category: row.category, imagePath: row.image_path };
}

export async function listNotes(gardenId: string, { target, kind, category }: Filters, before?: NoteCursor) {
  let query = getSupabaseClient().from('garden_notes')
    .select('id,revision,target_kind,target_id,bed_id,target_label,observed_on,created_at,body,category,image_path')
    .eq('garden_id', gardenId);
  if (target?.kind === 'seedbed') query = query.in('target_kind', ['seedbed', 'seedbed_crop']);
  else if (target) {
    query = query.eq('target_kind', target.kind);
    if ('id' in target) query = query.eq('target_id', target.id);
    if (target.kind === 'area') query = query.eq('bed_id', target.bedId);
  } else if (kind) query = query.eq('target_kind', kind);
  if (category === 'uncategorized') query = query.is('category', null);
  else if (category) query = query.eq('category', category);
  if (before) query = query.or([
    `observed_on.lt.${before.date}`,
    `and(observed_on.eq.${before.date},created_at.lt.${before.createdAt})`,
    `and(observed_on.eq.${before.date},created_at.eq.${before.createdAt},id.lt.${before.id})`,
  ].join(','));
  const { data, error } = await query.order('observed_on', { ascending: false }).order('created_at', { ascending: false })
    .order('id', { ascending: false }).limit(pageSize + 1);
  if (error) throw error;
  return { notes: (data as NoteRow[]).slice(0, pageSize).map(fromRow), hasMore: data.length > pageSize };
}

export async function stageNoteImage(gardenId: string, imageId: string, file: File) {
  const client = getSupabaseClient();
  const path = `${gardenId}/${imageId}`;
  const args = { p_garden_id: gardenId, p_image_id: imageId };
  const existing = await client.rpc('stage_garden_note_image', args);
  if (existing.error) throw existing.error;
  if (!existing.data) {
    const { error } = await client.storage.from(bucket).upload(path, file, { contentType: file.type, cacheControl: '0' });
    if (error) {
      // The upload can succeed even when the response is lost.
      const retry = await client.rpc('stage_garden_note_image', args);
      if (retry.error) throw retry.error;
      if (!retry.data) throw { code: 'note-upload' };
    }
  }
  return path;
}

export async function downloadNoteImage(path: string) {
  const { data, error } = await getSupabaseClient().storage.from(bucket).download(path, {}, { cache: 'no-store' });
  if (error) throw error;
  return data;
}

type NoteContent = Pick<Note, 'id' | 'target' | 'date' | 'body' | 'category' | 'imagePath'>;
export async function saveNote(gardenId: string, note: NoteContent, expectedRevision: number | null, requestId: string) {
  const { target } = note;
  const { error } = await getSupabaseClient().rpc('save_garden_note', {
    p_garden_id: gardenId, p_id: note.id, p_expected_revision: expectedRevision, p_request_id: requestId,
    p_target_kind: target.kind, p_target_id: 'id' in target ? target.id : null,
    p_bed_id: target.kind === 'area' ? target.bedId : null, p_target_label: 'label' in target ? target.label.slice(0, 300) : null,
    p_observed_on: note.date, p_time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    p_body: note.body, p_category: note.category, p_image_path: note.imagePath,
  });
  if (error) throw error;
}

export async function deleteNote(gardenId: string, note: Note) {
  const { error } = await getSupabaseClient().rpc('delete_garden_note', {
    p_garden_id: gardenId, p_id: note.id, p_expected_revision: note.revision,
  });
  if (error) throw error;
}

export function noteError(error: unknown, fallback: TranslationKey): TranslationKey {
  const code = error && typeof error === 'object' && 'code' in error ? error.code : null;
  switch (code) {
    case '40001': return 'notes.conflict';
    case '42501': return 'notes.unavailable';
    case 'P4630': return 'notes.targetUnavailable';
    case 'P4631': return 'notes.imageExpired';
    case 'note-upload': return 'notes.uploadFailed';
    default: return fallback;
  }
}
