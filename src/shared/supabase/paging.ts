/*
 * A repository that reads a whole list asks for it page by page and stops at the first page
 * that is not full. A page must therefore not exceed the most rows the API returns in one
 * answer: max_rows, 1000 in supabase/config.jsonc.
 */

/** How many rows one request reads when a list is fetched page by page. */
export const READ_PAGE_SIZE = 200;
