/*
 * The stand-in for noteRepository in the UI tests: the notes are the fixture's `notes`, filtered
 * and paged (`notesPageSize`) as the database would, with each query logged in `noteQueries` and
 * each save in `noteWrites`.
 * `noteDelete` and `photoUpload` let a test hold or fail a delete or an upload.
 */

import { targetKey } from '@/domain/notes/noteModel';
import type { Note } from '@/domain/notes/noteModel';
import { noteDeleteTexts, noteSaveTexts } from '@/features/notes/api/noteErrors';
import type * as Real from '@/features/notes/api/noteRepository';
import { dataError, toDataError } from '@/shared/errors/dataError';

import { wordedBy } from './failures';
import { answer, clone, fixture, logTo, passGate, refusal, replayed, standsInFor, wroteRow } from './fixture';

export const listNotes: typeof Real.listNotes = async (gardenId, filters, before) => {
  const data = fixture();
  logTo('noteQueries', clone({ gardenId, ...filters }));
  const { target, kind, category } = filters;
  const notes = (data.notes ?? []).filter(
    (note) =>
      (!target ||
        targetKey(target) === targetKey(note.target) ||
        (target.kind === 'seedbed' && note.target.kind === 'seedbed_crop')) &&
      (!kind || kind === note.target.kind) &&
      (!category || category === (note.category ?? 'uncategorized')),
  );
  const size = data.notesPageSize;
  if (!size) return { notes: clone(notes), hasMore: false };
  const rest = notes.sort(newestFirst).filter((note) => !before || newestFirst(note, before) > 0);
  return { notes: clone(rest.slice(0, size)), hasMore: rest.length > size };
};

type Cursor = Pick<Note, 'id' | 'date' | 'createdAt'>;

// The database's order: newest day first, then newest written, then the larger id.
const newestFirst = (a: Cursor, b: Cursor) =>
  b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id);

export const saveNote: typeof Real.saveNote = async (gardenId, note, expectedVersion, requestId) => {
  const data = fixture();
  logTo('noteWrites', clone({ gardenId, note, expectedVersion, requestId }));
  const row = `note ${note.id}`;
  // The database replays the note's last request, by what it hashes, before its version check.
  if (replayed(row, requestId, note, wordedBy(noteSaveTexts))) return;
  const current = data.notes?.find((item) => item.id === note.id);
  if ((current?.version ?? null) !== expectedVersion) throw wordedBy(noteSaveTexts)(refusal('40001'));
  wroteRow(row, requestId, note);
  const saved = { ...clone(note), version: (expectedVersion ?? 0) + 1, createdAt: new Date().toISOString() } as Note;
  data.notes = [saved, ...(data.notes ?? []).filter((item) => item.id !== note.id)];
  answer('saveNote', wordedBy(noteSaveTexts));
};

export const deleteNote: typeof Real.deleteNote = async (_gardenId, note) => {
  const data = fixture();
  await passGate(data.noteDelete, wordedBy(noteDeleteTexts));
  data.notes = data.notes?.filter((item) => item.id !== note.id);
};

export const stageNoteImage: typeof Real.stageNoteImage = async (gardenId, id, file) => {
  const upload = fixture().photoUpload;
  await passGate(upload && (() => upload(file)), uploadFailure);
  return `${gardenId}/${id}`;
};

// A failed upload, in the words the photo repository gives it.
const uploadFailure = (problem: unknown) => dataError('notes.uploadFailed', { kind: toDataError(problem).kind });

export const downloadNoteImage: typeof Real.downloadNoteImage = async () => new Blob(['photo'], { type: 'image/png' });

standsInFor<typeof Real>({ listNotes, saveNote, deleteNote, stageNoteImage, downloadNoteImage });
