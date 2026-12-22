/*
 * One list of a garden's notes, read through the store of loaded data a page at a time. Read
 * again, after a note was saved or deleted, it keeps as many pages as were shown. See
 * docs/architecture.md, "Loaded data".
 */

import { useInfiniteQuery } from '@tanstack/react-query';

import type { Note } from '@/domain/notes/noteModel';
import { notesListQuery } from '@/features/notes/api/queries';
import type { NoteListFilters } from '@/features/notes/types/gardenNotes';
import { toDataError } from '@/shared/errors/dataError';
import type { TranslationKey } from '@/shared/i18n/i18n';

/** The notes read so far, where the reading stands and the next step. */
export type NotesList = {
  readonly notes: readonly Note[];
  /** Older notes are left to read. */
  readonly hasMore: boolean;
  readonly loading: boolean;
  /** Why the last read failed, gone while it is read again. */
  readonly error: TranslationKey | undefined;
  /** Reads the next page, or again what failed. */
  readonly more: () => void;
};

/** The notes of garden `gardenId` narrowed to `filters`. */
export function useNotesList(gardenId: string, filters: NoteListFilters): NotesList {
  const read = useInfiniteQuery(notesListQuery(gardenId, filters));
  const failed = read.isError && !read.isFetching;
  return {
    notes: read.data?.pages.flatMap((page) => page.notes) ?? [],
    hasMore: read.hasNextPage,
    loading: read.isFetching,
    error: failed ? (toDataError(read.error).messageKey ?? 'notes.loadFailed') : undefined,
    more: () => {
      if (read.isError && !read.isFetchNextPageError) void read.refetch();
      else void read.fetchNextPage();
    },
  };
}
