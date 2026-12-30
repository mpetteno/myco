/*
 * The time zone every dated request sends, so the database works out "today" as the browser
 * does (localDay) and refuses a date after it. See docs/database.md, "Error codes".
 */

export function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}
