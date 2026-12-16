/*
 * The words for a draft, activity or record request the database refused or did not answer: a
 * message for each refusal code, and any other failure reads as a lost connection. Kept apart
 * from the repositories so the UI tests' stand-ins word their failures the same way.
 * See docs/database.md, "Functions the app calls".
 */

import type { ErrorTexts } from '@/shared/errors/dataError';
import { errorCodes } from '@/shared/supabase/errorCodes';

/** The words of this area for each refusal, and for a lost connection. */
export const timelineTexts: ErrorTexts = {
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
  offline: 'timeline.connection',
};
