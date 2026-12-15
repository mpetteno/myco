/*
 * The codes the database refuses a request with, named by what they mean to the
 * app. Standard PostgreSQL codes come first, then the app's own: P45xx for
 * activities and the seedbed, P46xx for notes and photos.
 * See docs/database.md, "Error codes".
 */

export const errorCodes = {
  /** Not signed in, not a member, or not an administrator. */
  notAllowed: '42501',
  /** The row changed since it was loaded. */
  rowChanged: '40001',
  /** The row no longer exists. */
  notFound: 'P0002',
  /** A bed record conflicts with the recorded garden on that date. */
  bedConflict: 'P0001',
  /** An argument or a document the database does not accept. */
  invalidInput: '22023',
  /** A table check refused the row. */
  checkFailed: '23514',
  numberOutOfRange: '22003',
  textTooLong: '22001',
  malformedValue: '22P02',
  duplicate: '23505',
  /** Other rows still point to this one, or it points to a row that is gone. */
  brokenReference: '23503',
  /** The catalogue import is switched off in this environment. */
  importDisabled: '55000',
  /** The statement ran past its time limit. */
  timedOut: '57014',

  seedbedBalanceExceeded: 'P4501',
  seedbedQuantitiesInvalid: 'P4502',
  activityPrerequisite: 'P4510',
  activityGeometry: 'P4511',
  activityBackdated: 'P4512',
  activityAlreadyPlanned: 'P4513',
  draftVersionRecorded: 'P4514',
  greenManureNotSown: 'P4515',
  greenManureCutLinked: 'P4516',
  greenManureLayerLimit: 'P4517',
  greenManureCutUnavailable: 'P4518',
  greenManureCutBeforeSowing: 'P4519',
  productUnavailable: 'P4520',
  footprintChanged: 'P4521',
  recordDateInFuture: 'P4522',
  draftHasOpenActivities: 'P4523',
  draftClosed: 'P4524',
  transplantPositionsInvalid: 'P4525',
  transplantAlreadyScheduled: 'P4526',
  noteTargetUnavailable: 'P4630',
  photoUploadExpired: 'P4631',
} as const;

/** Every code of this class says a table constraint refused the data. */
export const CONSTRAINT_CLASS = '23';

/** The code a refused request carries, or null when the failure has none. */
export function errorCodeOf(problem: unknown): string | null {
  const code = problem && typeof problem === 'object' && 'code' in problem ? problem.code : null;
  return typeof code === 'string' ? code : null;
}
