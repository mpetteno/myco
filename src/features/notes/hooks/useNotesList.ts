/*
 * One list of a garden's notes, read through the store of loaded data a page at a time while
 * its screen is shown. Read again, after a note was saved or deleted, it keeps as many pages as
 * were shown. A read the screen asked for, Load more and the first read say when they fail; a
 * read the store makes on its own, on a focus or a reconnect, fails quietly under the notes
 * shown. See docs/architecture.md, "Loaded data".
 */

import { useInfiniteQuery } from '@tanstack/react-query';
import { useContext } from 'react';

import type { Note } from '@/domain/notes/noteModel';
import { notesListQuery } from '@/features/notes/api/queries';
import type { NoteListFilters, NotesListRead } from '@/features/notes/types/gardenNotes';
import { toDataError } from '@/shared/errors/dataError';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { ScreenShownScope } from '@/shared/navigation/ScreenShownScope';

/** The notes read so far, where the reading stands and the next step. */
export type NotesList = {
  readonly notes: readonly Note[];
  /** Older notes are left to read. */
  readonly hasMore: boolean;
  /** The first read, Load more or a read the screen asked for runs. */
  readonly loading: boolean;
  /** Why the read failed, gone while it is read again. */
  readonly error: TranslationKey | undefined;
  /** Reads the next page, or again what failed. */
  readonly more: () => void;
};

/** The notes of garden `gardenId` narrowed to `filters`; `asked` holds the reads its screen asked for. */
export function useNotesList(gardenId: string, filters: NoteListFilters, asked: NotesListRead): NotesList {
  const shown = useContext(ScreenShownScope);
  const read = useInfiniteQuery({ ...notesListQuery(gardenId, filters), enabled: shown });
  const nextPageFailed = read.isFetchNextPageError;
  const said = read.data === undefined || nextPageFailed || asked.failed;
  const failed = read.isError && !read.isFetching && said;
  return {
    notes: read.data?.pages.flatMap((page) => page.notes) ?? [],
    hasMore: read.hasNextPage,
    loading: read.isPending || read.isFetchingNextPage || (asked.pending && read.isFetching),
    error: failed ? (toDataError(read.error).messageKey ?? 'notes.loadFailed') : undefined,
    more: () => {
      if (read.isError && !nextPageFailed) asked.retry();
      else void read.fetchNextPage();
    },
  };
}
