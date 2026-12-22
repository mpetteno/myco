/*
 * What one inspected day puts in front of the Actual state page: the activity or record in view,
 * the bed area it touched, its transplants and its seedbed work. The work alone
 * (`inspectionWork`) is what the page and the calendar's preview both draw, through
 * InspectionBody. See docs/history.md.
 */

import type { Activity } from '@/domain/activities/gardenTimeline';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';

import { plannedSowing, sceneKey } from './gardenInspection';
import type { BedFocus, GardenInspection } from './gardenInspection';

/** The work of an inspected day, as the page and the preview draw it. */
export type InspectionWork = {
  /**
   * The planned activity, or the activity a record completed: only those focus the page. Any
   * other inspection's activity, a seedbed record's or a work's, is not one.
   */
  readonly focusActivity?: Activity;
  readonly sowingActivity?: Activity;
  readonly seedbedSelection?: Activity;
  /** The seedbed record of a recorded transplant: its positions are the planned arrangement. */
  readonly transplant?: SeedbedEvent;
  readonly transplantPlan?: Activity['transplantBatch'];
};

/** The parts of an inspected day the page reads. */
export type InspectionFocus = InspectionWork & {
  readonly key: string;
  /** A plant outcome of the bed in focus is reviewed, so the bed opens on its area. */
  readonly reviewingOutcome: boolean;
  readonly areaId?: string;
  /** Changes with the day, the area and the bed, so the bed's tools start afresh. */
  readonly bedKey: string;
};

/** Reads an inspected day for the bed in focus. */
export function inspectionFocus(
  inspection: GardenInspection,
  {
    bedFocus,
    calendarOpen,
    seedbedEvents,
    today,
  }: { bedFocus?: BedFocus; calendarOpen: boolean; seedbedEvents?: readonly SeedbedEvent[]; today: string },
): InspectionFocus {
  const key = sceneKey(inspection);
  const work = inspectionWork(inspection, seedbedEvents);
  const outcome =
    inspection.kind === 'recorded' && inspection.record.bedId === bedFocus?.id
      ? inspection.record.plantOutcome
      : undefined;
  const areaId = work.focusActivity?.areaId ?? outcome?.areaId;
  return {
    ...work,
    key,
    reviewingOutcome: !!outcome && (calendarOpen || inspection.date !== today),
    areaId,
    bedKey: `${key}:${areaId ?? ''}:${bedFocus?.id ?? ''}`,
  };
}

/** The work of an inspected day: its activity, a planned sowing or transplant, and a recorded transplant's seedbed record. */
export function inspectionWork(
  inspection: GardenInspection,
  seedbedEvents: readonly SeedbedEvent[] | undefined,
): InspectionWork {
  const focusActivity =
    inspection.kind === 'planned' || inspection.kind === 'recorded' ? inspection.activity : undefined;
  return {
    focusActivity,
    sowingActivity: plannedSowing(inspection),
    seedbedSelection: inspection.kind === 'seedbed' ? inspection.activity : undefined,
    transplant:
      inspection.kind === 'recorded'
        ? seedbedEvents?.find((event) => event.layoutRecordId === inspection.record.id)
        : undefined,
    transplantPlan: inspection.kind === 'planned' ? focusActivity?.transplantBatch : undefined,
  };
}
