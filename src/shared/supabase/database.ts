/*
 * The ways a repository asks the database, each throwing the app's one error (DataError) for
 * whatever went wrong: a refusal by its code, no answer as offline. `texts` are the caller's
 * words for a code or a kind of failure. The table, the columns and a function's arguments stay
 * written out where the helper is called: tests/architecture/database-surface.test.mjs reads
 * them there and checks them against the database.
 * See docs/architecture.md, "Backend boundary".
 */

import { dataErrorOfKind, toDataError } from '@/shared/errors/dataError';
import type { ErrorTexts } from '@/shared/errors/dataError';
import { getSupabaseClient } from '@/shared/supabase/client';
import { rowOf } from '@/shared/supabase/rows';
import type { Row } from '@/shared/supabase/rows';

/** What a query or a function call of the Supabase client resolves to. */
export type Answer = PromiseLike<{ data: unknown; error: unknown }>;

/** The values of a row to save, and the row they were loaded from: none for a new row. */
export type RowSave = {
  readonly values: Readonly<Record<string, unknown>>;
  readonly loaded?: { readonly id: string; readonly version: number };
};

type CallOptions = {
  /** The function answers one row: anything else is a failure. */
  readonly oneRow?: boolean;
  readonly texts?: ErrorTexts;
};

/** The data of an answer; a failure, or no answer, is thrown as the app's error. */
export async function dataOf(query: Answer, texts: ErrorTexts = {}): Promise<unknown> {
  let answer;
  try {
    answer = await query;
  } catch (problem) {
    throw toDataError(problem, texts);
  }
  if (answer.error) throw toDataError(answer.error, texts);
  return answer.data;
}

/** Reads the one row of a query that ends in `maybeSingle()`. No row is `gone`. */
export async function readOne(query: Answer, texts: ErrorTexts = {}): Promise<Row> {
  const data = await dataOf(query, texts);
  if (data === null || data === undefined) throw dataErrorOfKind('gone', texts);
  return rowOf(data);
}

/**
 * Saves one row of a table that keeps a version, and returns it as `columns` name it. A loaded
 * row is updated where its id and version still match; no row back means it changed, went away
 * or may no longer be edited, which is a `conflict`. Without a loaded row the values are inserted.
 */
export async function saveRow(
  table: string,
  columns: string,
  { values, loaded }: RowSave,
  texts: ErrorTexts = {},
): Promise<Row> {
  const target = getSupabaseClient().from(table);
  const data = await dataOf(
    loaded
      ? target.update(values).eq('id', loaded.id).eq('version', loaded.version).select(columns).maybeSingle()
      : target.insert(values).select(columns).single(),
    texts,
  );
  if (data === null || data === undefined) throw dataErrorOfKind('conflict', texts);
  return rowOf(data);
}

/** Runs a database function and returns what it answers. */
export function call(
  name: string,
  args?: Readonly<Record<string, unknown>>,
  { oneRow = false, texts }: CallOptions = {},
): Promise<unknown> {
  const request = getSupabaseClient().rpc(name, args);
  return dataOf(oneRow ? request.single() : request, texts);
}
