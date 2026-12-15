/*
 * The fields of a note being written and its save. A note needs text and a day that is not in
 * the future. A save that is tried again sends the same request id until a field changes.
 * See docs/saved-gardens.md, "Garden Notes".
 */

import { useRef, useState } from 'react';
import type { FormEvent } from 'react';

import type { Note, NoteCategory, NoteTarget } from '@/domain/notes/noteModel';
import { dayKey, parseDay } from '@/domain/records/gardenHistory';
import { noteError } from '@/features/notes/api/noteErrors';
import { saveNote, stageNoteImage } from '@/features/notes/api/noteRepository';
import type { TranslationKey } from '@/shared/i18n/i18n';
import type { PhotoDraft } from '@/shared/photos/usePhotoDraft';
import { usePhotoDraft } from '@/shared/photos/usePhotoDraft';

/** What the note form tells the notes screen. */
export type NoteFormEvents = {
  readonly onPending: (pending: boolean) => void;
  readonly onDirty: () => void;
  readonly onSaved: () => void;
  readonly onCancel: () => void;
};

/** What the note form is opened with. */
export type NoteFormOptions = {
  readonly gardenId: string;
  readonly note: Note | undefined;
  readonly initialTarget: NoteTarget;
  readonly pending: boolean;
  readonly events: NoteFormEvents;
};

/** The note's fields as they are being written. */
export type NoteValues = {
  readonly target: NoteTarget;
  readonly date: string;
  readonly body: string;
  readonly category: NoteCategory | '';
};

/** Changes one field; each change marks the form changed and clears its error. */
export type NoteEdits = {
  readonly target: (value: NoteTarget) => void;
  readonly date: (value: string) => void;
  readonly body: (value: string) => void;
  readonly category: (value: NoteCategory | '') => void;
  readonly photo: (value?: File | null) => void;
};

/** The note form's fields, its error and its save. */
export type NoteFormDraft = {
  readonly values: NoteValues;
  readonly edit: NoteEdits;
  readonly photo: PhotoDraft;
  readonly error: TranslationKey | undefined;
  /** The latest day a note can be about. */
  readonly today: string;
  readonly submit: (event: FormEvent<HTMLFormElement>) => Promise<void>;
};

export function useNoteForm({ gardenId, note, initialTarget, pending, events }: NoteFormOptions): NoteFormDraft {
  const today = dayKey();
  const [target, setTarget] = useState(initialTarget);
  const [date, setDate] = useState(note?.date ?? today);
  const [body, setBody] = useState(note?.body ?? '');
  const [category, setCategory] = useState<NoteCategory | ''>(note?.category ?? '');
  const photo = usePhotoDraft();
  const [error, setError] = useState<TranslationKey>();
  const [id] = useState(() => note?.id ?? crypto.randomUUID());
  const requestId = useRef<string>(undefined);
  const saving = useRef(false);

  function change() {
    events.onDirty();
    requestId.current = undefined;
    setError(undefined);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current || pending || photo.blocked) return;
    const trimmed = body.trim();
    if (!trimmed) {
      setError('notes.bodyRequired');
      return;
    }
    if (!parseDay(date) || date > today) {
      setError('notes.invalidDate');
      return;
    }
    const token = (requestId.current ??= crypto.randomUUID());
    saving.current = true;
    events.onPending(true);
    setError(undefined);
    try {
      const photoPath = await photo.resolve((imageId, file) => stageNoteImage(gardenId, imageId, file));
      const path = photoPath === undefined ? (note?.imagePath ?? null) : photoPath;
      await saveNote(
        gardenId,
        { id, target, date, body: trimmed, category: category || null, imagePath: path },
        note?.revision ?? null,
        token,
      );
      events.onSaved();
    } catch (problem) {
      setError(noteError(problem, 'notes.saveFailed'));
    } finally {
      saving.current = false;
      events.onPending(false);
    }
  }

  return {
    values: { target, date, body, category },
    edit: {
      target: (value) => {
        change();
        setTarget(value);
      },
      date: (value) => {
        change();
        setDate(value);
      },
      body: (value) => {
        change();
        setBody(value);
      },
      category: (value) => {
        change();
        setCategory(value);
      },
      photo: (value) => {
        change();
        photo.change(value);
      },
    },
    photo,
    error,
    today,
    submit,
  };
}
