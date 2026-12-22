/*
 * The filters of the notes list. On the phone they are changed in a sheet: the sheet edits a
 * draft and the list follows only when it is applied (the rule of every filter sheet,
 * shared/ui/filterDraft.ts). Elsewhere a change applies at once.
 */

import { useReducer } from 'react';

import type { NoteFilters } from '@/features/notes/types/gardenNotes';
import { filterDraft, shownFilters } from '@/shared/ui/filterDraft';

/** The filters the list shows, the ones being edited, and the ways to change them. */
export type NoteFilterState = {
  readonly applied: NoteFilters;
  /** The sheet's draft while the phone's filter sheet is open. */
  readonly staged: NoteFilters | undefined;
  /** What the filter fields show: the draft while there is one. */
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
  const [state, send] = useReducer(filterDraft<NoteFilters>, { applied: emptyFilters });
  const { applied } = state;
  return {
    applied,
    staged: state.draft,
    fields: shownFilters(state),
    count: Number(!!applied.location || !!applied.kind) + Number(!!applied.category),
    update: (change) => send({ type: 'changed', change }),
    openSheet: () => send({ type: 'started' }),
    clearSheet: () => send({ type: 'cleared', empty: emptyFilters }),
    closeSheet: () => send({ type: 'closed' }),
    applySheet: () => send({ type: 'applied' }),
  };
}
