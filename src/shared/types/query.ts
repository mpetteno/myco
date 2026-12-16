/*
 * A read the store of loaded data can make. An area declares its own in its api/queries.ts.
 * See docs/architecture.md, "Loaded data".
 */

import type { QueryClient } from '@tanstack/react-query';

/**
 * The key the answer is kept under, and the call that gives it. The call is handed the store,
 * for a read that takes part of its answer from another query.
 */
export type Query<Data> = {
  queryKey: readonly string[];
  queryFn: (context: { client: QueryClient }) => Promise<Data>;
};
