/*
 * What the notes screen of a garden is opened with, the filters of its list and the screen
 * it shows over the list. See docs/saved-gardens.md, "Garden Notes".
 */

import type { Note, NoteCategory, NoteTarget, NoteTargetKind } from '@/domain/notes/noteModel';

/** The category filter of the notes list: a category, notes without one, or all. */
export type CategoryFilter = NoteCategory | 'uncategorized' | '';

/** What the notes list is narrowed to. */
export type NoteFilters = { location?: NoteTarget; kind: NoteTargetKind | ''; category: CategoryFilter };

/** What the notes are read for: one place, or a kind of place, and a category. */
export type NoteListFilters = { target?: NoteTarget; kind: NoteTargetKind | ''; category: CategoryFilter };

/** The screen shown over the notes list: a new note, or one note to edit or delete. */
export type Screen = { kind: 'new'; direct?: boolean } | { kind: 'edit' | 'delete'; note: Note };

/** The reads of the notes the screen asked for: a refresh, or one after a save or a delete. */
export type NotesListRead = {
  /** One of them runs. */
  readonly pending: boolean;
  /** The last one failed. A list shows it while its own read stays failed. */
  readonly failed: boolean;
  /** Reads every list of the garden's notes again, as a refresh does. */
  readonly retry: () => void;
};

/** The garden whose notes are shown, and the places a note can be about. */
export type NotesGarden = {
  readonly id: string;
  readonly name: string;
  readonly targets: readonly NoteTarget[];
  /** The places could not be read, so the form offers to read them again. */
  readonly locationsUnavailable?: boolean;
  readonly onRetryLocations?: () => void;
};

/** Where the notes screen opens. */
export type NotesOpening = {
  /** Shows only the notes of this place. */
  readonly target?: NoteTarget;
  /** The place a new note is about when no filter names one. */
  readonly defaultTarget?: NoteTarget;
  /** Opens on a new note; leaving it closes the notes screen. */
  readonly startInForm?: boolean;
  readonly backLabel?: string;
};

/** How the notes screen is shown. */
export type NotesDisplay = {
  readonly phoneLayout?: boolean;
  /** Sits inside the phone's notes tab, under the workspace header. */
  readonly embedded?: boolean;
  /** The screen can be seen, so it takes the focus and the Back button. */
  readonly active?: boolean;
};

/** What the notes screen tells the screen that opened it. */
export type NotesEvents = {
  /** Tells whether a note form fills the screen. */
  readonly onScreenChange?: (open: boolean) => void;
  /** A note opened directly on the phone was saved. */
  readonly onSaved?: () => void;
  readonly onChooseGardens?: () => void;
};
