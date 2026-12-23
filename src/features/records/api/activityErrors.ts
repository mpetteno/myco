/*
 * The words for a draft, activity or record request the database refused or did not answer: a
 * message for each refusal that says more than the one text of its kind. Kept apart
 * from the repositories so the UI tests' stand-ins word their failures the same way.
 * See docs/database.md, "Functions the app calls".
 */

import type { DataError, ErrorTexts } from '@/shared/errors/dataError';
import { errorCodes } from '@/shared/supabase/errorCodes';

/** The words of this area for each refusal. A draft, activity or record that is denied or gone reads as access removed. */
export const activityTexts: ErrorTexts = {
  [errorCodes.activityPrerequisite]: 'activity.prerequisite',
  [errorCodes.activityGeometry]: 'activity.invalidLayout',
  [errorCodes.activityBackdated]: 'activity.backdated',
  [errorCodes.activityAlreadyPlanned]: 'activity.alreadyPlanned',
  // A unique index refused the row: a duplicate the checks above did not foresee.
  [errorCodes.duplicate]: 'activity.alreadyPlanned',
  [errorCodes.draftVersionRecorded]: 'planning.versionRecorded',
  [errorCodes.greenManureNotSown]: 'greenManure.waitForSowing',
  [errorCodes.greenManureCutLinked]: 'greenManure.removeCutFirst',
  [errorCodes.greenManureLayerLimit]: 'greenManure.layerLimit',
  [errorCodes.greenManureCutUnavailable]: 'greenManure.cutUnavailable',
  [errorCodes.greenManureCutBeforeSowing]: 'greenManure.cutDateOrder',
  [errorCodes.recordDateInFuture]: 'activity.futureDate',
  [errorCodes.draftHasOpenActivities]: 'draft.closePending',
  [errorCodes.draftClosed]: 'draft.reopenRequired',
  [errorCodes.transplantPositionsInvalid]: 'activity.invalidTransplantPositions',
  [errorCodes.transplantAlreadyScheduled]: 'activity.transplantAlreadyScheduled',
  [errorCodes.seedbedBalanceExceeded]: 'seedbed.balanceExceeded',
  [errorCodes.seedbedQuantitiesInvalid]: 'seedbed.checkQuantities',
  denied: 'error.accessRemoved',
  gone: 'error.accessRemoved',
  [errorCodes.bedConflict]: 'record.bedConflict',
  [errorCodes.invalidInput]: 'activity.invalidDraft',
  [errorCodes.checkFailed]: 'activity.invalidDraft',
  [errorCodes.numberOutOfRange]: 'activity.invalidDraft',
  [errorCodes.malformedValue]: 'activity.invalidDraft',
};

/** Saving a draft or its planner rows: what the person typed is still on screen. */
export const draftSaveTexts: ErrorTexts = { ...activityTexts, offline: 'error.offlineEditsKept' };

/** The index, among the activities sent, of the one the database stopped at while it scheduled them; -1 when it names none. */
export function refusedActivity({ cause }: DataError): number {
  const details = cause && typeof cause === 'object' && 'details' in cause ? cause.details : undefined;
  const position = typeof details === 'string' ? /^activity (\d+)$/.exec(details) : null;
  return position ? Number(position[1]) - 1 : -1;
}
