/*
 * The keys and query of a garden's notes, read a page at a time from the newest by each list
 * of the notes screen. A saved or deleted note marks every list of its garden. See
 * docs/architecture.md, "Loaded data".
 */

import { noteTargetKey } from '@/domain/notes/noteModel';
import type { Note } from '@/domain/notes/noteModel';
import type { NoteListFilters } from '@/features/notes/types/gardenNotes';
import type { PagedQuery } from '@/shared/types/query';

import { listNotes } from './noteRepository';

/** The key under which every list of a garden's notes is kept. */
export const notesKey = (gardenId: string) => ['garden', gardenId, 'notes'] as const;

/**
 * The notes of a garden narrowed to `filters`, the newest first, kept under the garden's notes
 * and the filters. A page goes on from the last note of the page before it, while that page
 * says more are left.
 */
export const notesListQuery = (
  gardenId: string,
  filters: NoteListFilters,
): PagedQuery<{ notes: Note[]; hasMore: boolean }, Note | undefined> => ({
  queryKey: [
    'garden',
    gardenId,
    'notes',
    filters.target ? noteTargetKey(filters.target) : '',
    filters.kind,
    filters.category,
  ],
  queryFn: ({ pageParam }) => listNotes(gardenId, filters, pageParam),
  initialPageParam: undefined,
  getNextPageParam: (last) => (last.hasMore ? last.notes.at(-1) : undefined),
});
