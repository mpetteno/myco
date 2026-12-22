/*
 * The fields of a note being written and its save, through useSave. A note needs text and a
 * day that is not in the future. A save tried again with the same fields and photo, even from
 * a new form after a lost answer, sends the same note id, request id and photo path; an edit
 * made after a lost answer keeps the form's note id, and once the form has saved, the words
 * whose answer was lost free that id. A saved note marks every list of the garden's notes, and
 * those on screen are read again before the form answers. See docs/saved-gardens.md, "Garden Notes".
 */

import { useRef, useState } from 'react';
import type { FormEvent, RefObject } from 'react';

import type { Note, NoteCategory, NoteTarget } from '@/domain/notes/noteModel';
import { saveNote, stageNoteImage } from '@/features/notes/api/noteRepository';
import { notesKey } from '@/features/notes/api/queries';
import { mayHaveWritten } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';
import { useToday } from '@/shared/hooks/useToday';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import type { PhotoDraft } from '@/shared/photos/usePhotoDraft';
import { usePhotoDraft } from '@/shared/photos/usePhotoDraft';
import { parseDay } from '@/shared/units/days';

/** What the note form tells the notes screen. */
export type NoteFormEvents = {
  readonly onPending: (pending: boolean) => void;
  readonly onDirty: () => void;
  readonly onSaved: () => void;
  readonly onCancel: () => void;
  /** The leave prompt's Discard: the changes are dropped. */
  readonly onDiscard: () => void;
};

/** What the note form is opened with. */
export type NoteFormOptions = {
  readonly gardenId: string;
  readonly note: Note | undefined;
  readonly initialTarget: NoteTarget;
  readonly pending: boolean;
  /** A field was changed since the form opened. */
  readonly dirty: boolean;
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
  /** Saves the note; answers whether it was saved. */
  readonly submit: (event: FormEvent<HTMLFormElement>) => Promise<boolean>;
  /** Attached to the form, so the leave prompt can save it. */
  readonly form: RefObject<HTMLFormElement | null>;
};

// What a note says, as it is sent, and the photo chosen for it, which is sent apart.
type NoteSend = {
  readonly fields: {
    readonly target: NoteTarget;
    readonly date: string;
    readonly body: string;
    readonly category: NoteCategory | null;
  };
  readonly photo: PhotoKey;
};

// The chosen photo, as part of what names a save: kept, removed, or the file chosen.
type PhotoKey = 'kept' | 'removed' | readonly [string, number, number, string];

export function useNoteForm({ gardenId, note, initialTarget, pending, dirty, events }: NoteFormOptions): NoteFormDraft {
  const today = useToday();
  const [target, setTarget] = useState(initialTarget);
  const [date, setDate] = useState(note?.date ?? today);
  const [body, setBody] = useState(note?.body ?? '');
  const [category, setCategory] = useState<NoteCategory | ''>(note?.category ?? '');
  const photo = usePhotoDraft();
  const [invalid, setInvalid] = useState<TranslationKey>();
  // A new note's id once an answer for it was lost: an edit after it is the same note.
  const sentAs = useRef<string>(undefined);
  // The id the last save sent, and what this form sent whose answer was lost.
  const tried = useRef<string>(undefined);
  const lost = useRef<NoteSend[]>([]);
  const saving = useSave<NoteSend, void>({
    name: 'note',
    // A new note's id, the request's, then the photo's; a note that exists keeps its own id.
    requestIds: 3,
    key: (sent) => JSON.stringify([gardenId, note?.id, note?.version, sent]),
    save: async ({ fields }, [newId, requestId, imageId]) => {
      events.onPending(true);
      const id = note?.id ?? sentAs.current ?? newId;
      tried.current = id;
      const stage = (photoId: string, file: File) => stageNoteImage(gardenId, photoId, file);
      const photoPath = await photo.resolve(stage, imageId);
      const path = photoPath === undefined ? (note?.imagePath ?? null) : photoPath;
      await saveNote(gardenId, { id, ...fields, imagePath: path }, note?.version ?? null, requestId);
    },
    marks: () => [notesKey(gardenId)],
  });
  const form = useFormLeave({ dirty: dirty || pending, pending, submit, discard: events.onDiscard });
  const failure = saving.failure && (saving.failure.messageKey ?? 'notes.saveFailed');

  function change() {
    events.onDirty();
    setInvalid(undefined);
    saving.clear();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || photo.blocked) return false;
    const trimmed = body.trim();
    if (!trimmed) {
      setInvalid('notes.bodyRequired');
      return false;
    }
    if (!parseDay(date) || date > today) {
      setInvalid('notes.invalidDate');
      return false;
    }
    setInvalid(undefined);
    const sent: NoteSend = {
      fields: { target, date, body: trimmed, category: category || null },
      photo: photoKey(photo.value),
    };
    const outcome = await saving.run(sent);
    // A press while the note saves changes nothing: the save that runs answers for both.
    if (outcome.status === 'busy') return false;
    if (outcome.status === 'failed' && mayHaveWritten(outcome.failure)) {
      sentAs.current = tried.current;
      lost.current.push(sent);
    }
    if (outcome.status === 'saved') {
      // The note now holds what this form saved: what it sent before is not that note.
      for (const earlier of lost.current) saving.forget(earlier);
      lost.current = [];
      events.onSaved();
    }
    events.onPending(false);
    return outcome.status === 'saved';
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
    error: invalid ?? failure,
    today,
    submit,
    form,
  };
}

// The chosen photo as it names a save.
function photoKey(value: File | null | undefined): PhotoKey {
  if (value === undefined) return 'kept';
  return value === null ? 'removed' : [value.name, value.size, value.lastModified, value.type];
}
