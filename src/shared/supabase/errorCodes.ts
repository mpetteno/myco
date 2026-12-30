/*
 * The codes the database refuses a request with, named by what they mean to the
 * app. Standard PostgreSQL codes come first, then the app's own: P45xx for
 * activities and the seedbed, P46xx for notes and photos. Each name also has a
 * kind, which says what the failure is to the person whatever the operation.
 * See docs/database.md, "Error codes".
 */

export const errorCodes = {
  /** Not signed in, not a member, or not an administrator. */
  notAllowed: '42501',
  /** The row changed since it was loaded. */
  rowChanged: '40001',
  /** The row no longer exists. */
  notFound: 'P0002',
  /** An argument or a document the database does not accept. */
  invalidInput: '22023',
  /** A table check refused the row. */
  checkFailed: '23514',
  numberOutOfRange: '22003',
  textTooLong: '22001',
  malformedValue: '22P02',
  malformedDate: '22007',
  dateOutOfRange: '22008',
  /** A value the row cannot be without. */
  missingValue: '23502',
  duplicate: '23505',
  /** Other rows still point to this one, or it points to a row that is gone. */
  brokenReference: '23503',
  /** The catalogue import is switched off in this environment. */
  importDisabled: '55000',
  /** The statement ran past its time limit. */
  timedOut: '57014',

  seedbedBalanceExceeded: 'P4501',
  seedbedQuantitiesInvalid: 'P4502',
  /** A bed record conflicts with the recorded garden on that date. */
  bedConflict: 'P4503',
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
  recordDateInFuture: 'P4522',
  draftHasOpenActivities: 'P4523',
  draftClosed: 'P4524',
  transplantPositionsInvalid: 'P4525',
  transplantAlreadyScheduled: 'P4526',
  /** Later work depends on the work to undo; the detail names it. */
  laterWorkDepends: 'P4527',
  /** A mulch layer goes on others the garden does not have yet. */
  mulchLayersBelowFirst: 'P4528',
  /** Layout work needs the place of an area that goes and still holds plants or mulch. */
  areaToClearFirst: 'P4529',
  /** None of the plants a planned removal takes out stands any more. */
  plantsToRemoveGone: 'P4530',
  noteTargetUnavailable: 'P4630',
  photoUploadExpired: 'P4631',
} as const;

/** The app's name for a database code. */
export type ErrorCodeName = keyof typeof errorCodes;

const kindsOfError = ['offline', 'denied', 'gone', 'conflict', 'invalid', 'refused', 'unknown'] as const;

/**
 * What a failure is to the person, whatever was asked:
 * - `offline`: no answer came.
 * - `denied`: not signed in, not a member, or not allowed to do this.
 * - `gone`: the row no longer exists.
 * - `conflict`: the row changed since it was loaded.
 * - `invalid`: the database does not accept what was sent.
 * - `refused`: a rule of the app said no; the code's name says which.
 * - `unknown`: the server answered with something the app has no name for.
 */
export type ErrorKind = (typeof kindsOfError)[number];

// The kind of each named code. A duplicate, a broken reference, a switched-off import and a
// timeout are refusals: what they mean depends on the operation.
const errorKinds: Readonly<Record<ErrorCodeName, ErrorKind>> = {
  notAllowed: 'denied',
  rowChanged: 'conflict',
  notFound: 'gone',
  invalidInput: 'invalid',
  checkFailed: 'invalid',
  numberOutOfRange: 'invalid',
  textTooLong: 'invalid',
  malformedValue: 'invalid',
  malformedDate: 'invalid',
  dateOutOfRange: 'invalid',
  missingValue: 'invalid',
  duplicate: 'refused',
  brokenReference: 'refused',
  importDisabled: 'refused',
  timedOut: 'refused',

  seedbedBalanceExceeded: 'refused',
  seedbedQuantitiesInvalid: 'refused',
  bedConflict: 'refused',
  activityPrerequisite: 'refused',
  activityGeometry: 'refused',
  activityBackdated: 'refused',
  activityAlreadyPlanned: 'refused',
  draftVersionRecorded: 'refused',
  greenManureNotSown: 'refused',
  greenManureCutLinked: 'refused',
  greenManureLayerLimit: 'refused',
  greenManureCutUnavailable: 'refused',
  greenManureCutBeforeSowing: 'refused',
  recordDateInFuture: 'refused',
  draftHasOpenActivities: 'refused',
  draftClosed: 'refused',
  transplantPositionsInvalid: 'refused',
  transplantAlreadyScheduled: 'refused',
  laterWorkDepends: 'refused',
  mulchLayersBelowFirst: 'refused',
  areaToClearFirst: 'refused',
  plantsToRemoveGone: 'refused',
  noteTargetUnavailable: 'refused',
  photoUploadExpired: 'refused',
};

const namesByCode: ReadonlyMap<string, ErrorCodeName> = new Map(
  Object.keys(errorCodes)
    .filter(isCodeName)
    .map((name) => [errorCodes[name], name]),
);

/** Every code of this class says a table constraint refused the data. */
export const CONSTRAINT_CLASS = '23';

/** The code a refused request carries, or null when the failure has none. */
export function errorCodeOf(problem: unknown): string | null {
  const code = problem && typeof problem === 'object' && 'code' in problem ? problem.code : null;
  return typeof code === 'string' ? code : null;
}

/** The app's name for a database code, if it has one. */
export function errorNameOfCode(code: string): ErrorCodeName | undefined {
  return namesByCode.get(code);
}

/** The kind of a database code: `unknown` for a code the app has no name for. */
export function errorKindOfCode(code: string): ErrorKind {
  const name = namesByCode.get(code);
  return name ? errorKinds[name] : 'unknown';
}

function isCodeName(name: string): name is ErrorCodeName {
  return Object.hasOwn(errorCodes, name);
}
