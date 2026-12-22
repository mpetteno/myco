/*
 * A read the store of loaded data can make, whole or a page at a time. An area declares its own
 * in its api/queries.ts. See docs/architecture.md, "Loaded data".
 */

import type { QueryClient, SkipToken } from '@tanstack/react-query';

/**
 * The key the answer is kept under, and the call that gives it. The call is handed the store,
 * for a read that takes part of its answer from another query. A query with nothing to read yet
 * has the library's `skipToken` for its call, and reads nothing until it has one.
 */
export type Query<Data> = {
  queryKey: readonly string[];
  queryFn: ((context: { client: QueryClient }) => Promise<Data>) | SkipToken;
};

/**
 * A read made a page at a time: the key the pages are kept under, the call that reads the page
 * that starts at `pageParam`, where the first page starts, and where the page after `last`
 * starts, absent when no page is left.
 */
export type PagedQuery<Page, Cursor> = {
  queryKey: readonly string[];
  queryFn: (context: { pageParam: Cursor }) => Promise<Page>;
  initialPageParam: Cursor;
  getNextPageParam: (last: Page) => Cursor | undefined;
};
