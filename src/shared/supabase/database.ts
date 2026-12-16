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
export type Answer = PromiseLike<Reply>;

type Reply = { data: unknown; error: unknown };

// A reply that is not a failure.
type Success = { error: null };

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

/** The data of a database answer; a failure, or no answer, is thrown as the app's error. */
export async function dataOf(query: Answer, texts: ErrorTexts = {}): Promise<unknown> {
  const reply = await answered(query, texts);
  if (reply.error) throw toDataError(reply.error, texts);
  return reply.data;
}

/**
 * The data of an answer whose type the service declares: the account, the files and the Edge
 * Functions. A database answer has no type of its own: read it with dataOf and the row readers.
 */
export async function resultOf<Got extends Reply>(
  query: PromiseLike<Got>,
  texts: ErrorTexts = {},
): Promise<Extract<Got, Success>['data']> {
  const reply = await answered(query, texts);
  if (!succeeded(reply)) throw toDataError(reply.error, texts);
  return reply.data;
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

// The reply of a request; none is the app's error.
async function answered<Got>(query: PromiseLike<Got>, texts: ErrorTexts): Promise<Got> {
  try {
    return await query;
  } catch (problem) {
    throw toDataError(problem, texts);
  }
}

function succeeded<Got extends Reply>(reply: Got): reply is Extract<Got, Success> {
  return !reply.error;
}
