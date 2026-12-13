import type { PlannedTask } from '@/domain/activities/gardenTimeline';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { Bed } from '@/domain/layout/bed';
import type { GardenEventSnapshot } from '@/domain/records/gardenHistory';

export type GardenWorkspacePage = 'inspect' | 'drafts';
export type GardenWorkspaceView = 'layout' | 'seedbed';
export type BedFocus = Pick<Bed, 'id' | 'name'>;
export type GardenInspection =
  | { kind: 'empty'; date: string }
  | { kind: 'recorded'; date: string; event: GardenEventSnapshot; task?: PlannedTask }
  | { kind: 'seedbed'; date: string; task: PlannedTask }
  | { kind: 'work'; date: string; task: PlannedTask }
  | { kind: 'planned'; date: string; task: PlannedTask };
export type GardenCorrection = { key: string; event: GardenEventSnapshot; task?: PlannedTask };

export function inspectionDocument(inspection: GardenInspection): GardenDocument | undefined {
  if (inspection.kind === 'recorded') return inspection.event.document;
  if (inspection.kind === 'planned' && inspection.task.activityType !== 'seedbed_sowing')
    return inspection.task.plannedSnapshot;
}

export function inspectionKey(inspection: GardenInspection) {
  if (inspection.kind === 'recorded') return `${inspection.event.id}:${inspection.event.eventVersion}`;
  if (inspection.kind === 'planned' || inspection.kind === 'seedbed' || inspection.kind === 'work')
    return `${inspection.task.id}:${inspection.task.version}`;
  return 'empty';
}
