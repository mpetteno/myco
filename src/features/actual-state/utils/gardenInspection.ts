/*
 * What Actual state is showing: no record yet, a record, a planned activity, or completed work
 * that left no record (seedbed work, or work that changed no layout). The key changes with the
 * version of the record or activity, so a view keyed by it starts afresh after a correction. A
 * record read as its day is the latest by then, and newer work read in the background shows the
 * day's latest record in its place, with the scene of the older one: its panels and selection
 * stay until the record shown changes version.
 * See docs/history.md, "Recorded state by date".
 */

import type { PlannedTask } from '@/domain/activities/gardenTimeline';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { Bed } from '@/domain/layout/bed';
import type { GardenEventSnapshot } from '@/domain/records/gardenHistory';
import type { TranslationKey } from '@/shared/i18n/i18n';

export type BedFocus = Pick<Bed, 'id' | 'name'>;

export type GardenInspection =
  | { kind: 'empty'; date: string }
  | {
      kind: 'recorded';
      date: string;
      event: GardenEventSnapshot;
      task?: PlannedTask;
      /** Read as its day: the latest record by then, which a newer record of the day replaces. */
      latestOfDay?: true;
      /** The scene this record took the place of in the background, which it keeps (see `sceneKey`). */
      follows?: string;
    }
  | { kind: 'seedbed'; date: string; task: PlannedTask }
  | { kind: 'work'; date: string; task: PlannedTask }
  | { kind: 'planned'; date: string; task: PlannedTask };

export type GardenCorrection = { key: string; event: GardenEventSnapshot; task?: PlannedTask };

/** The garden an inspection draws: a record's, or the plan's for planned work in the garden. */
export function inspectionDocument(inspection: GardenInspection): GardenDocument | undefined {
  if (inspection.kind === 'recorded') return inspection.event.document;
  if (inspection.kind === 'planned' && !plannedSowing(inspection)) return inspection.task.plannedSnapshot;
}

/** Why an inspection draws nothing: the bed asked for is not in its garden, or it has no garden. */
export function missingMessage(inspection: GardenInspection, document: GardenDocument | undefined): TranslationKey {
  if (document) return 'editor.missingBedHistory';
  return inspection.kind === 'planned' ? 'workspace.planSourceMissing' : 'workspace.noState';
}

/** A planned seedbed sowing: planned work with no garden to draw, shown as its seedbed lines. */
export function plannedSowing(inspection: GardenInspection): PlannedTask | undefined {
  if (inspection.kind === 'planned' && inspection.task.activityType === 'seedbed_sowing') return inspection.task;
}

/** What the page starts afresh on: the record or activity shown, or the scene a record took the place of. */
export function sceneKey(inspection: GardenInspection): string {
  return inspection.kind === 'recorded' && inspection.follows ? inspection.follows : inspectionKey(inspection);
}

export function inspectionKey(inspection: GardenInspection): string {
  if (inspection.kind === 'recorded') return `${inspection.event.id}:${inspection.event.eventVersion}`;
  if (inspection.kind === 'planned' || inspection.kind === 'seedbed' || inspection.kind === 'work')
    return `${inspection.task.id}:${inspection.task.version}`;
  return 'empty';
}
