/*
 * What one inspected day puts in front of the Actual state page: the activity or record in view,
 * the bed area it touched, its transplants and its seedbed work. See docs/history.md.
 */

import type { PlannedTask } from '@/domain/activities/gardenTimeline';
import { dayKey } from '@/domain/records/gardenHistory';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';

import { inspectionKey } from './gardenInspection';
import type { BedFocus, GardenInspection } from './gardenInspection';

/** The parts of an inspected day the page reads. */
export type InspectionFocus = {
  readonly key: string;
  readonly task?: PlannedTask;
  /** A plant outcome of the bed in focus is reviewed, so the bed opens on its area. */
  readonly reviewingOutcome: boolean;
  readonly areaId?: string;
  /** Changes with the day, the area and the bed, so the bed's tools start afresh. */
  readonly bedKey: string;
  readonly sowingPlan?: PlannedTask;
  readonly seedbedSelection?: PlannedTask;
  readonly transplant?: SeedbedEvent;
  readonly transplantPlan?: PlannedTask['transplantBatch'];
};

/** Reads an inspected day for the bed in focus. */
export function inspectionFocus(
  inspection: GardenInspection,
  {
    bedFocus,
    calendarOpen,
    seedbedEvents,
  }: { bedFocus?: BedFocus; calendarOpen: boolean; seedbedEvents?: readonly SeedbedEvent[] },
): InspectionFocus {
  const key = inspectionKey(inspection);
  const task = inspection.kind === 'planned' || inspection.kind === 'recorded' ? inspection.task : undefined;
  const outcome =
    inspection.kind === 'recorded' && inspection.event.bedId === bedFocus?.id
      ? inspection.event.plantOutcome
      : undefined;
  const areaId = task?.areaId ?? outcome?.areaId;
  return {
    key,
    task,
    reviewingOutcome: !!outcome && (calendarOpen || inspection.date !== dayKey()),
    areaId,
    bedKey: `${key}:${areaId ?? ''}:${bedFocus?.id ?? ''}`,
    sowingPlan:
      inspection.kind === 'planned' && inspection.task.activityType === 'seedbed_sowing' ? inspection.task : undefined,
    seedbedSelection: inspection.kind === 'seedbed' ? inspection.task : undefined,
    transplant:
      inspection.kind === 'recorded'
        ? seedbedEvents?.find((event) => event.layoutEventId === inspection.event.id)
        : undefined,
    transplantPlan: inspection.kind === 'planned' ? task?.transplantBatch : undefined,
  };
}
