/*
 * Checks what the timeline dialog holds before it is saved, in the order the dialog reports
 * problems: the fields, the confirmation, a date in the future, the transplant positions and
 * sources, the seedbed quantities and the product amount. Recorded work cannot be dated ahead.
 */

import type { TransplantBatch } from '@/domain/activities/transplantPositions';
import type { TaskDetails } from '@/domain/activities/workModel';
import { validateTask } from '@/domain/activities/workModel';
import { MAX_TITLE_LENGTH } from '@/domain/fieldLimits';
import { validAmount } from '@/domain/layout/groundWork';
import type { GardenEventDetails } from '@/domain/records/gardenHistory';
import { dayKey, validateEventDetails } from '@/domain/records/gardenHistory';
import { validActual } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedActual } from '@/domain/seedbed/recordedSeedbed';
import type { DialogAction } from '@/features/actual-state/types/timelineAction';
import type { ActualFields } from '@/features/seedbed/components/SeedbedCompletionFields';
import type { Translator } from '@/shared/i18n/i18n';

/** A transplant being recorded: the positions planted and where the plants came from. */
export type TransplantCheck = {
  readonly batch: TransplantBatch;
  /** Whether the area of the transplant was found in the garden. */
  readonly placed: boolean;
  readonly positions: readonly string[];
  readonly sourceSplit: boolean;
  readonly homeGrown: number;
  readonly plannedHomeGrown: number;
  readonly sourcesConfirmed: boolean;
};

/** What the dialog holds when it is submitted. */
export type SubmissionCheck = {
  readonly action: DialogAction;
  readonly details: TaskDetails;
  readonly confirmed: boolean;
  /** Whether the work is a green manure cut, which has its own confirmation. */
  readonly cut: boolean;
  /** Whether a whole draft is recorded, which the message for a date after today names. */
  readonly recordDraft: boolean;
  readonly transplant?: TransplantCheck;
  readonly fields: readonly ActualFields[];
  /** Whether completed seedbed work is recorded with its quantities. */
  readonly seedbedDone: boolean;
  /** The product amount typed, when a product application is recorded. */
  readonly productAmount?: string;
};

/** The problem to show, or what to save. */
export type CheckedSubmission =
  | { readonly error: string }
  | {
      readonly error: null;
      readonly event: GardenEventDetails;
      readonly actual?: readonly SeedbedActual[];
      readonly actualProductAmount?: number;
    };

/** Whether a transplant asks for seedbed losses and discards: only when home-grown plants are planned or entered. */
export function transplantLossesShown({ plannedHomeGrown, sourceSplit, homeGrown }: TransplantCheck): boolean {
  return plannedHomeGrown > 0 || (sourceSplit && homeGrown > 0);
}

/** Checks the dialog and builds the record and the amounts to save. */
export function checkSubmission(check: SubmissionCheck, t: Translator): CheckedSubmission {
  const { details } = check;
  const event = { date: details.plannedDate, title: details.title, notes: details.notes };
  const problem = formProblem(check, event, t) ?? transplantProblem(check.transplant, t);
  if (problem !== null) return { error: problem };
  const actual = recordedActual(check);
  if (actual && !validActuals(actual)) return { error: t('seedbed.checkQuantities') };
  const actualProductAmount = check.productAmount === undefined ? undefined : Number(check.productAmount);
  if (actualProductAmount !== undefined && !validAmount(actualProductAmount)) return { error: t('ground.invalid') };
  return { error: null, event, actual, actualProductAmount };
}

function formProblem(
  { action, details, confirmed, cut, recordDraft }: SubmissionCheck,
  event: GardenEventDetails,
  t: Translator,
): string | null {
  const problem = fieldProblem(action, details, event, t);
  if (problem || (action === 'done' && !confirmed))
    return problem ?? t(cut ? 'greenManure.confirmCut' : 'timeline.doneHelp');
  // Work done and corrections of records are past only.
  if ((action === 'done' || action === 'correct') && event.date > dayKey())
    return t(recordDraft ? 'timeline.recordFutureDate' : 'timeline.workFutureDate');
  return null;
}

function fieldProblem(
  action: DialogAction,
  details: TaskDetails,
  event: GardenEventDetails,
  t: Translator,
): string | null {
  if (action === 'revise') return validateTask(details, t);
  if (action === 'copy' || action === 'rename')
    return !details.title.trim() || details.title.length > MAX_TITLE_LENGTH ? t('timeline.invalid') : null;
  if (action === 'done' || action === 'correct') return validateEventDetails(event, t);
  return null;
}

// A partial transplant whose plants came from both sources needs the home-grown count confirmed.
function transplantProblem(transplant: TransplantCheck | undefined, t: Translator): string | null {
  if (!transplant) return null;
  const { batch, placed, positions, sourceSplit, homeGrown, plannedHomeGrown, sourcesConfirmed } = transplant;
  if (!placed || !positions.length) return t('timeline.invalidTransplantPositions');
  if (!sourceSplit) return null;
  const unconfirmed =
    !sourcesConfirmed &&
    plannedHomeGrown > 0 &&
    plannedHomeGrown < batch.positions.length &&
    positions.length !== batch.positions.length;
  if (!validActual(homeGrown) || homeGrown > positions.length || unconfirmed)
    return t('timeline.confirmTransplantSources');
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
        ...(transplant.sourceSplit ? { seedbedCount: transplant.homeGrown } : {}),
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
