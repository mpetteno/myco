/*
 * A whole list is read page by page, stopping at the first page that is not full. A page is the
 * most rows the API returns in one answer (max_rows in supabase/config.jsonc, "Max rows" of a
 * hosted project): were that smaller, every list would end at its first page. readAll counts rows, so the order of its pages must end in a unique
 * column, the id, and a row added meanwhile can still shift the pages. readAllAfter asks for the
 * rows after the last one read, by a column that only grows, so no row is read twice or skipped.
 * readPage reads one page of a list a person pages through.
 */

import type { ErrorTexts } from '@/shared/errors/dataError';
import { dataOf } from '@/shared/supabase/database';
import type { Answer } from '@/shared/supabase/database';
import { integer, rowsOf } from '@/shared/supabase/rows';
import type { DatabaseRow } from '@/shared/supabase/rows';

// How many rows one request reads when a list is fetched page by page.
const READ_PAGE_SIZE = 1000;

/**
 * Reads a whole list: `page` asks for the rows from `from` to `to`, both included, in an order
 * that ends in the id. Stops at the first page that is not full. A failure is thrown as the
 * app's error, in the caller's `texts`.
 */
export async function readAll(
  page: (from: number, to: number) => Answer,
  texts: ErrorTexts = {},
): Promise<DatabaseRow[]> {
  const all: DatabaseRow[] = [];
  for (let from = 0; ; from += READ_PAGE_SIZE) {
    const rows = rowsOf(await dataOf(page(from, from + READ_PAGE_SIZE - 1), texts));
    all.push(...rows);
    if (rows.length < READ_PAGE_SIZE) return all;
  }
}

/**
 * Reads a whole list by key. `page` asks for at most `limit` rows whose `order` column is above
 * `after`, in that order; `order` is a whole number above zero that never repeats in the list.
 * A failure is thrown as the app's error, in the caller's `texts`.
 */
export async function readAllAfter(
  order: string,
  page: (after: number, limit: number) => Answer,
  texts: ErrorTexts = {},
): Promise<DatabaseRow[]> {
  const all: DatabaseRow[] = [];
  let after = 0;
  while (true) {
    const rows = rowsOf(await dataOf(page(after, READ_PAGE_SIZE), texts));
    all.push(...rows);
    const last = rows.at(-1);
    if (rows.length < READ_PAGE_SIZE || !last) return all;
    after = integer(last, order);
  }
}

/**
 * Reads one page of `size` rows: `page` asks for one row more, which is not returned and only
 * says that more follow. A failure is thrown as the app's error, in the caller's `texts`.
 */
export async function readPage(
  size: number,
  page: (limit: number) => Answer,
  texts: ErrorTexts = {},
): Promise<{ rows: DatabaseRow[]; hasMore: boolean }> {
  const rows = rowsOf(await dataOf(page(size + 1), texts));
  return { rows: rows.slice(0, size), hasMore: rows.length > size };
}
