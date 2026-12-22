/*
 * Checks what the timeline dialog holds before it is saved, in the order the dialog reports
 * problems: the fields, the confirmation, a date in the future, the transplant positions and
 * sources, the seedbed quantities and the product amount. Recorded work cannot be dated ahead.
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
import type { Message } from '@/shared/i18n/i18n';
import { localDay } from '@/shared/units/days';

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
  /** Whether the work is a green manure cut, which has its own confirmation. */
  readonly cut: boolean;
  /** Whether a whole draft is recorded, which the message for a date after today names. */
  readonly recordDraft: boolean;
  readonly transplant?: TransplantCheck;
  readonly fields: readonly ActualFields[];
  /** Whether completed seedbed work is recorded with its quantities. */
  readonly seedbedDone: boolean;
};

/** The problem to show, or what to save. */
export type CheckedSubmission =
  | { readonly error: Message }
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
  if (problem !== null) return { error: problem };
  const actual = recordedActual(check);
  if (actual && !validActuals(actual)) return { error: { key: 'seedbed.checkQuantities' } };
  return { error: null, recordDetails: event, actual };
}

function formProblem(
  { action, details, confirmed, cut, recordDraft }: SubmissionCheck,
  recordDetails: RecordDetails,
): Message | null {
  const problem = fieldProblem(action, details, recordDetails);
  if (problem || (action === 'done' && !confirmed))
    return problem ?? { key: cut ? 'greenManure.confirmCut' : 'timeline.doneHelp' };
  // Work done and corrections of records are past only.
  if ((action === 'done' || action === 'correct') && recordDetails.date > localDay())
    return { key: recordDraft ? 'timeline.recordFutureDate' : 'timeline.workFutureDate' };
  return null;
}

function fieldProblem(action: DialogAction, details: ActivityDetails, recordDetails: RecordDetails): Message | null {
  if (action === 'revise') return validateActivity(details);
  if (action === 'copy' || action === 'rename')
    return !details.title.trim() || details.title.length > MAX_TITLE_LENGTH ? { key: 'timeline.invalid' } : null;
  if (action === 'done' || action === 'correct') return validateRecordDetails(recordDetails);
  return null;
}

// A partial transplant whose plants came from both sources needs the home-grown count confirmed.
function transplantProblem(transplant: TransplantCheck | undefined): Message | null {
  if (!transplant) return null;
  const { batch, placed, positions, homeGrown, plannedHomeGrown, sourcesConfirmed } = transplant;
  if (!placed || !positions.length) return { key: 'timeline.invalidTransplantPositions' };
  const unconfirmed =
    !sourcesConfirmed &&
    plannedHomeGrown > 0 &&
    plannedHomeGrown < batch.positions.length &&
    positions.length !== batch.positions.length;
  if (!validActual(homeGrown) || homeGrown > positions.length || unconfirmed)
    return { key: 'timeline.confirmTransplantSources' };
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
