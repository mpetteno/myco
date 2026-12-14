/*
 * The filters of the notes list. On the phone they are changed in a sheet: the sheet edits a
 * staged copy and the list follows only when it is applied. Elsewhere a change applies at once.
 */

import { useState } from 'react';

import type { NoteFilters } from '@/features/notes/types/gardenNotes';

/** The filters the list shows, the ones being edited, and the ways to change them. */
export type NoteFilterState = {
  readonly applied: NoteFilters;
  /** The sheet's copy while the phone's filter sheet is open. */
  readonly staged: NoteFilters | undefined;
  /** What the filter fields show: the staged copy while there is one. */
  readonly fields: NoteFilters;
  /** How many filters are set: the place or its kind, and the category. */
  readonly count: number;
  readonly update: (change: Partial<NoteFilters>) => void;
  readonly openSheet: () => void;
  readonly clearSheet: () => void;
  readonly closeSheet: () => void;
  readonly applySheet: () => void;
};

const emptyFilters: NoteFilters = { kind: '', category: '' };

export function useNoteFilters(): NoteFilterState {
  const [applied, setApplied] = useState(emptyFilters);
  const [staged, setStaged] = useState<NoteFilters>();

  function update(change: Partial<NoteFilters>) {
    if (staged) setStaged({ ...staged, ...change });
    else setApplied((current) => ({ ...current, ...change }));
  }

  function applySheet() {
    if (!staged) return;
    setApplied(staged);
    setStaged(undefined);
  }

  return {
    applied,
    staged,
    fields: staged ?? applied,
    count: Number(!!applied.location || !!applied.kind) + Number(!!applied.category),
    update,
    openSheet: () => setStaged(applied),
    clearSheet: () => setStaged(emptyFilters),
    closeSheet: () => setStaged(undefined),
    applySheet,
  };
}
