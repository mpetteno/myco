/*
 * The words for a draft, activity or record request the database refused or did not answer: a
 * message for each refusal that says more than the one text of its kind. Kept apart
 * from the repositories so the UI tests' stand-ins word their failures the same way.
 * See docs/database.md, "Functions the app calls".
 */

import { withAreaNumbers } from '@/domain/activities/areaMark';
import type { DataError, ErrorTexts } from '@/shared/errors/dataError';
import type { Message } from '@/shared/i18n/i18n';
import { photoTexts } from '@/shared/photos/photoErrors';
import { errorCodes } from '@/shared/supabase/errorCodes';
import { isObject } from '@/shared/types/isObject';

/** The words of this area for each refusal. A draft, activity or record that is denied or gone reads as access removed. */
export const activityTexts: ErrorTexts = {
  ...photoTexts,
  [errorCodes.activityPrerequisite]: 'activity.prerequisite',
  [errorCodes.activityGeometry]: invalidLayout,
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
  [errorCodes.laterWorkDepends]: laterWork,
  [errorCodes.mulchLayersBelowFirst]: 'activity.layersBelowFirst',
  [errorCodes.areaToClearFirst]: 'activity.clearingFirst',
  [errorCodes.plantsToRemoveGone]: 'activity.plantsGone',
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

/** The index, among the activities sent, of the one the database stopped at while it scheduled or recorded them; -1 when it names none. */
export function refusedActivity({ cause }: DataError): number {
  const details = cause && typeof cause === 'object' && 'details' in cause ? cause.details : undefined;
  const position = typeof details === 'string' ? /^activity (\d+)$/.exec(details) : null;
  return position ? Number(position[1]) - 1 : -1;
}

// The database names the bed and the composter that would overlap (private.composter_in_the_way),
// as the text of { bed, composter }; for any other invalid layout it names nothing.
function invalidLayout(detail: string): Message {
  const { bed, composter } = namesIn(detail);
  if (typeof bed !== 'string' || typeof composter !== 'string') return { key: 'activity.invalidLayout' };
  return { key: 'activity.composterInTheWay', values: { bed, composter } };
}

// The database names the work that comes first and its day (private.refuse_undo), as the text of
// { title, areaNumbers, date }: the title as it is saved, and the numbers of its areas when it names any.
function laterWork(detail: string): Message {
  const { title, areaNumbers, date } = namesIn(detail);
  if (typeof title !== 'string' || typeof date !== 'string') return { key: 'activity.undoLaterWork' };
  const activity = withAreaNumbers(title, typeof areaNumbers === 'string' ? areaNumbers : undefined);
  return { key: 'activity.undoBlocked', values: { activity, date: { day: date } } };
}

function namesIn(detail: string): Readonly<Record<string, unknown>> {
  try {
    const names: unknown = JSON.parse(detail);
    return isObject(names) ? names : {};
  } catch {
    return {};
  }
}
