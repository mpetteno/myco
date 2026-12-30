/*
 * Checks what the change dialog holds before it is saved, in the order the dialog reports
 * problems: the fields, the confirmation, a date in the future, the transplant positions and
 * sources, the seedbed quantities and the product amount. Recorded work cannot be dated ahead.
 * A problem names the field it is about, when one field says it all.
 */

import type { ActivityDetails } from '@/domain/activities/activities';
import { validateActivity } from '@/domain/activities/activities';
import type { TransplantBatch } from '@/domain/activities/transplantPositions';
import { MAX_TITLE_LENGTH } from '@/domain/fieldLimits';
import type { RecordDetails } from '@/domain/records/records';
import { validateRecordDetails } from '@/domain/records/records';
import { validActual } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedActual } from '@/domain/seedbed/recordedSeedbed';
import type { DialogAction } from '@/features/actual-state/types/gardenChange';
import type { ActualFields } from '@/features/seedbed/types/recordedSeedbedLoad';
import { localDay } from '@/shared/units/days';

import { answeredProblem } from './changeProblems';
import type { ChangeProblem } from './changeProblems';

/** A transplant being recorded: the positions planted and where the plants came from. */
export type TransplantCheck = {
  readonly batch: TransplantBatch;
  /** Whether the area of the transplant was found in the garden. */
  readonly placed: boolean;
  readonly positions: readonly string[];
  readonly homeGrown: number;
  readonly plannedHomeGrown: number;
  readonly sourcesConfirmed: boolean;
};

/** What the dialog holds when it is submitted. */
export type SubmissionCheck = {
  readonly action: DialogAction;
  readonly details: ActivityDetails;
  readonly confirmed: boolean;
  /** Whether a whole draft is recorded, which the messages for a missing confirmation and a date after today name. */
  readonly recordDraft: boolean;
  readonly transplant?: TransplantCheck;
  readonly fields: readonly ActualFields[];
  /** Whether completed seedbed work is recorded with its quantities. */
  readonly seedbedDone: boolean;
};

/** The problem to show, or what to save. */
export type CheckedSubmission =
  | ChangeProblem
  | {
      readonly error: null;
      readonly recordDetails: RecordDetails;
      readonly actual?: readonly SeedbedActual[];
    };

/** Whether a transplant asks for seedbed losses and discards: only when home-grown plants are planned or entered. */
export function transplantLossesShown({ plannedHomeGrown, homeGrown }: TransplantCheck): boolean {
  return plannedHomeGrown > 0 || homeGrown > 0;
}

/** Checks the dialog and builds the record and the amounts to save. */
export function checkSubmission(check: SubmissionCheck): CheckedSubmission {
  const { details } = check;
  const event = { date: details.plannedDate, title: details.title, notes: details.notes };
  const problem = formProblem(check, event) ?? transplantProblem(check.transplant);
  if (problem !== null) return problem;
  const actual = recordedActual(check);
  if (actual && !validActuals(actual)) return { error: { key: 'seedbed.checkQuantities' } };
  return { error: null, recordDetails: event, actual };
}

function formProblem(
  { action, details, confirmed, recordDraft }: SubmissionCheck,
  recordDetails: RecordDetails,
): ChangeProblem | null {
  const problem = fieldProblem(action, details, recordDetails);
  if (problem) return problem;
  // The box says what is confirmed in its label's own words, for a cut that the cut is right: under it, what
  // is missing is that it is ticked, said of the draft's garden or of the one activity.
  if (action === 'done' && !confirmed)
    return { error: { key: recordDraft ? 'draft.recordHelp' : 'activity.doneHelp' }, field: 'confirmation' };
  // Work done and corrections of records are past only.
  if ((action === 'done' || action === 'correct') && recordDetails.date > localDay())
    return { error: { key: recordDraft ? 'draft.recordFutureDate' : 'activity.futureDate' }, field: 'date' };
  return null;
}

function fieldProblem(
  action: DialogAction,
  details: ActivityDetails,
  recordDetails: RecordDetails,
): ChangeProblem | null {
  if (action === 'revise') return answeredProblem(validateActivity(details));
  if (action === 'copy' || action === 'rename')
    return !details.title.trim() || details.title.length > MAX_TITLE_LENGTH
      ? { error: { key: 'activity.invalidDraft' }, field: 'title' }
      : null;
  if (action === 'done' || action === 'correct') return answeredProblem(validateRecordDetails(recordDetails));
  return null;
}

// A partial transplant whose plants came from both sources needs the home-grown count confirmed.
function transplantProblem(transplant: TransplantCheck | undefined): ChangeProblem | null {
  if (!transplant) return null;
  const { batch, placed, positions, homeGrown, plannedHomeGrown, sourcesConfirmed } = transplant;
  if (!placed || !positions.length) return { error: { key: 'activity.invalidTransplantPositions' } };
  const unconfirmed =
    !sourcesConfirmed &&
    plannedHomeGrown > 0 &&
    plannedHomeGrown < batch.positions.length &&
    positions.length !== batch.positions.length;
  if (!validActual(homeGrown) || homeGrown > positions.length || unconfirmed)
    return { error: { key: 'activity.confirmTransplantSources' }, field: 'homeGrown' };
  return null;
}

function recordedActual({ transplant, fields, seedbedDone }: SubmissionCheck): readonly SeedbedActual[] | undefined {
  if (transplant) {
    const selected = new Set(transplant.positions);
    // Counts typed in fields that were hidden again are not sent.
    const losses = transplantLossesShown(transplant) ? fields[0] : undefined;
    return [
      {
        positions: transplant.batch.positions.filter((position) => selected.has(position)),
        actual: transplant.positions.length,
        lost: Number(losses?.lost ?? ''),
        discarded: Number(losses?.discarded ?? ''),
        seedbedCount: transplant.homeGrown,
      },
    ];
  }
  if (!seedbedDone) return undefined;
  return fields.map((field) => ({
    actual: field.actual.trim() ? Number(field.actual) : NaN,
    lost: Number(field.lost),
    discarded: Number(field.discarded),
  }));
}

function validActuals(actual: readonly SeedbedActual[]): boolean {
  return (
    actual.every(({ actual, lost, discarded }) => [actual, lost, discarded].every(validActual)) &&
    actual.some((field) => field.actual > 0)
  );
}
