/*
 * The database codes the calendar-sync function answers with an HTTP status, named as in
 * src/shared/supabase/errorCodes.ts, which a deployed function cannot import. The error-code test
 * checks that the two agree. See docs/database.md, "Error codes".
 */

export const errorCodes = {
  notAllowed: '42501',
  rowChanged: '40001',
  invalidInput: '22023',
  malformedValue: '22P02',
} as const;
