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
  [errorCodes.draftVersionRecorded]: 'timeline.draftVersionRecorded',
  [errorCodes.greenManureNotSown]: 'greenManure.waitForSowing',
  [errorCodes.greenManureCutLinked]: 'greenManure.removeCutFirst',
  [errorCodes.greenManureLayerLimit]: 'greenManure.layerLimit',
  [errorCodes.greenManureCutUnavailable]: 'greenManure.cutUnavailable',
  [errorCodes.greenManureCutBeforeSowing]: 'greenManure.cutDateOrder',
  [errorCodes.productUnavailable]: 'ground.chooseActive',
  [errorCodes.footprintChanged]: 'ground.footprintChanged',
  [errorCodes.recordDateInFuture]: 'timeline.recordFutureDate',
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
  if (problem instanceof GardenStorageError) return problem;
  if (problem instanceof Error && !('code' in problem)) return new GardenStorageError(problem.message);
  return storageErrorForCode(problem, timelineMessages) ?? storageError('timeline.connection');
}
