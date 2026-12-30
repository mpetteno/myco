/*
 * What one day shown puts in front of the Actual state page: the activity or record in view,
 * the bed area it touched, its transplants and its seedbed work. The work alone
 * (`actualStateWork`) is what the page and the calendar's preview both draw, through
 * ShownStateBody. See docs/actual-state.md.
 */

import type { Activity } from '@/domain/activities/activities';
import { onlyOutcomeArea } from '@/domain/records/plantOutcomes';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';

import { isWholeDay, keptStateKey, plannedSowing } from './shownState';
import type { BedFocus, ShownState } from './shownState';

/** The work of a day shown, as the page and the preview draw it. */
export type ActualStateWork = {
  /**
   * The planned activity, or the activity a record completed: only those focus the page. Any
   * other shown state's activity, a seedbed record's or a work's, is not one.
   */
  readonly focusActivity?: Activity;
  readonly sowingActivity?: Activity;
  readonly seedbedSelection?: Activity;
  /** The seedbed record of a recorded transplant: its positions are the planned arrangement. */
  readonly transplant?: SeedbedEvent;
  readonly transplantPlan?: Activity['transplantBatch'];
};

/** The parts of a day shown the page reads. */
export type ActualStateFocus = ActualStateWork & {
  readonly key: string;
  /** A plant outcome of the bed in focus is reviewed, so the bed opens on its area. */
  readonly reviewingOutcome: boolean;
  readonly areaId?: string;
  /** Changes with the day, the area and the bed, so the bed's tools start afresh. */
  readonly bedKey: string;
};

/** Reads a day shown for the bed in focus. */
export function actualStateFocus(
  shownState: ShownState,
  {
    bedFocus,
    calendarOpen,
    seedbedEvents,
    today,
  }: { bedFocus?: BedFocus; calendarOpen: boolean; seedbedEvents?: readonly SeedbedEvent[]; today: string },
): ActualStateFocus {
  const key = keptStateKey(shownState);
  const work = actualStateWork(shownState, seedbedEvents);
  const outcome =
    shownState.kind === 'recorded' && !isWholeDay(shownState) && shownState.record.bedId === bedFocus?.id
      ? shownState.record.plantOutcome
      : undefined;
  // An outcome of several areas opens the whole bed.
  const areaId = work.focusActivity?.areaId ?? onlyOutcomeArea(outcome);
  return {
    ...work,
    key,
    reviewingOutcome: !!outcome && (calendarOpen || shownState.date !== today),
    areaId,
    bedKey: `${key}:${areaId ?? ''}:${bedFocus?.id ?? ''}`,
  };
}

/** The work of a day shown: its activity, a planned sowing or transplant, and a recorded transplant's seedbed record. */
export function actualStateWork(
  shownState: ShownState,
  seedbedEvents: readonly SeedbedEvent[] | undefined,
): ActualStateWork {
  const focusActivity =
    shownState.kind === 'planned' || shownState.kind === 'recorded' ? shownState.activity : undefined;
  return {
    focusActivity,
    sowingActivity: plannedSowing(shownState),
    seedbedSelection: shownState.kind === 'seedbed' ? shownState.activity : undefined,
    transplant:
      shownState.kind === 'recorded'
        ? seedbedEvents?.find((event) => event.layoutRecordId === shownState.record.id)
        : undefined,
    transplantPlan: shownState.kind === 'planned' ? focusActivity?.transplantBatch : undefined,
  };
}
