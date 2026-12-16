/*
 * A read the store of loaded data can make. An area declares its own in its api/queries.ts.
 * See docs/architecture.md, "Loaded data".
 */

/** The key the answer is kept under, and the call that gives it. */
export type Query<Data> = {
  queryKey: readonly string[];
  queryFn: () => Promise<Data>;
};
