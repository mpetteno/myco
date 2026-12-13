import { targetKey } from '../../../src/features/garden-notes/noteModel';

export async function listNotes(gardenId, filters) {
  const fixture = globalThis.__editorFixture;
  fixture.noteQueries ??= [];
  fixture.noteQueries.push(structuredClone({ gardenId, ...filters }));
  const notes = (fixture.notes ?? []).filter(
    (note) =>
      (!filters.target ||
        targetKey(filters.target) === targetKey(note.target) ||
        (filters.target.kind === 'seedbed' && note.target.kind === 'seedbed_crop')) &&
      (!filters.kind || filters.kind === note.target.kind) &&
      (!filters.category || filters.category === (note.category ?? 'uncategorized')),
  );
  return { notes: structuredClone(notes), hasMore: false };
}

export async function saveNote(gardenId, note, expectedRevision, requestId) {
  const fixture = globalThis.__editorFixture;
  fixture.noteWrites ??= [];
  fixture.noteWrites.push(structuredClone({ gardenId, note, expectedRevision, requestId }));
  await fixture.noteSave?.();
  fixture.notes = [
    { ...structuredClone(note), revision: (expectedRevision ?? 0) + 1, createdAt: new Date().toISOString() },
    ...(fixture.notes ?? []).filter((item) => item.id !== note.id),
  ];
}

export async function deleteNote(_gardenId, note) {
  const fixture = globalThis.__editorFixture;
  fixture.notes = fixture.notes.filter((item) => item.id !== note.id);
}

export async function stageNoteImage(gardenId, id, file) {
  await globalThis.__editorFixture.photoUpload?.(file);
  return `${gardenId}/${id}`;
}

export async function downloadNoteImage() {
  return new Blob(['photo'], { type: 'image/png' });
}

export const noteError = (_error, fallback) => fallback;

export const preparePhoto = async (file) => new File([file], 'note-photo.webp', { type: 'image/webp' });
