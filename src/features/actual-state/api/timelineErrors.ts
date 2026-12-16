/*
 * The app's error for a refused draft, activity or record request: the database's refusal codes
 * become messages here, and any other failure reads as a lost connection. Kept apart from the
 * repositories so the UI tests' stand-ins throw the same errors.
 * See docs/database.md, "Functions the app calls".
 */

import { GardenStorageError, storageError, storageErrorForCode } from '@/shared/errors/gardenErrors';
import type { CodeMessages } from '@/shared/errors/gardenErrors';
import { errorCodes } from '@/shared/supabase/errorCodes';

const timelineMessages: CodeMessages = {
  [errorCodes.activityPrerequisite]: 'timeline.activityPrerequisite',
  [errorCodes.activityGeometry]: 'timeline.activityGeometry',
  [errorCodes.activityBackdated]: 'timeline.activityBackdated',
  [errorCodes.activityAlreadyPlanned]: 'timeline.activityPlanned',
  // A unique index refused the row: a duplicate the checks above did not foresee.
  [errorCodes.duplicate]: 'timeline.activityPlanned',
  [errorCodes.draftVersionRecorded]: 'timeline.draftVersionRecorded',
  [errorCodes.greenManureNotSown]: 'greenManure.waitForSowing',
  [errorCodes.greenManureCutLinked]: 'greenManure.removeCutFirst',
  [errorCodes.greenManureLayerLimit]: 'greenManure.layerLimit',
  [errorCodes.greenManureCutUnavailable]: 'greenManure.cutUnavailable',
  [errorCodes.greenManureCutBeforeSowing]: 'greenManure.cutDateOrder',
  [errorCodes.recordDateInFuture]: 'timeline.workFutureDate',
  [errorCodes.draftHasOpenActivities]: 'workspace.draftClosePending',
  [errorCodes.draftClosed]: 'workspace.draftReopenRequired',
  [errorCodes.transplantPositionsInvalid]: 'timeline.invalidTransplantPositions',
  [errorCodes.transplantAlreadyScheduled]: 'timeline.transplantDateAlreadyScheduled',
  [errorCodes.seedbedBalanceExceeded]: 'seedbed.balanceExceeded',
  [errorCodes.seedbedQuantitiesInvalid]: 'seedbed.checkQuantities',
  [errorCodes.rowChanged]: 'timeline.conflict',
  [errorCodes.notAllowed]: 'timeline.denied',
  [errorCodes.notFound]: 'timeline.denied',
  [errorCodes.bedConflict]: 'history.bedConflict',
  [errorCodes.invalidInput]: 'timeline.invalid',
  [errorCodes.checkFailed]: 'timeline.invalid',
  [errorCodes.numberOutOfRange]: 'timeline.invalid',
  [errorCodes.malformedValue]: 'timeline.invalid',
};

export function timelineError(problem: unknown): GardenStorageError {
  // Only the app's own errors keep their text; any other error without a code, a programming
  // fault included, reads as a lost connection.
  if (problem instanceof GardenStorageError) return problem;
  return storageErrorForCode(problem, timelineMessages) ?? storageError('timeline.connection');
}
