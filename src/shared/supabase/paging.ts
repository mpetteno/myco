/*
 * A whole list is read page by page, stopping at the first page that is not full. A page must
 * therefore not exceed the most rows the API returns in one answer: max_rows, 1000 in
 * supabase/config.jsonc. The order of the pages must end in a unique column, the id, so that no
 * row is read twice or skipped.
 */

/** How many rows one request reads when a list is fetched page by page. */
export const READ_PAGE_SIZE = 200;

/**
 * Reads a whole list: `page` asks for the rows from `from` to `to`, both included, in an order
 * that ends in the id. Stops at the first page that is not full, or at the first error, which it
 * returns with the rows read so far.
 */
export async function readAll<Row, Failure>(
  page: (from: number, to: number) => PromiseLike<{ data: readonly Row[] | null; error: Failure | null }>,
): Promise<{ data: Row[]; error: Failure | null }> {
  const data: Row[] = [];
  for (let from = 0; ; from += READ_PAGE_SIZE) {
    const answer = await page(from, from + READ_PAGE_SIZE - 1);
    if (answer.error) return { data, error: answer.error };
    const rows = answer.data ?? [];
    data.push(...rows);
    if (rows.length < READ_PAGE_SIZE) return { data, error: null };
  }
}
