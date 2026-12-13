import type { Bed } from '@/features/beds/bed';
import type { GardenDocument, SavedGarden } from '@/features/gardens/gardenDocument';
import type { FrozenGroundWork } from '@/features/ground-work/groundWork';
import type { GardenEventSnapshot, GardenEvent } from '@/features/history/gardenHistory';
import { compareEvents, dayKey, parseDay } from '@/features/history/gardenHistory';
import type { GardenTask } from '@/features/work-calendar/workModel';

import type { ActivityChange } from './draftActivityPlan';
import type { TransplantBatch } from './transplantPositions';

export type GardenDraftSummary = {
  id: string;
  gardenId: string;
  title: string;
  version: number;
  createdAt: string;
  updatedAt: string;
  closedAt?: string;
  createdBy?: string;
  creatorLabel?: string;
};
export type GardenDraft = GardenDraftSummary & { document: GardenDocument };
export function formatDraftDate(createdAt: string, locale: string) {
  return new Date(createdAt).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });
}
export type DraftSource = { draftId?: string; version: number; title: string; garden: SavedGarden };
export type PlannedTask = GardenTask & {
  plannedSnapshot?: GardenDocument;
  sourceDraftId?: string;
  plannedSourceVersion?: number;
  greenManureSownOn?: string;
  activityChanges?: ActivityChange[];
  groundWork?: FrozenGroundWork;
  actualProductAmount?: number;
  groundAnchorChanged?: boolean;
  transplantBatch?: TransplantBatch;
  completedTransplantPositions?: string[];
  completedTransplantCount?: number;
  completedTransplantSeedbedCount?: number;
  sowingBatchId?: string;
};
export const documentOf = ({ name, dimensions, beds, seedbed, composters }: GardenDocument): GardenDocument => ({
  name,
  dimensions: structuredClone(dimensions),
  beds: structuredClone(beds),
  ...(seedbed ? { seedbed: structuredClone(seedbed) } : {}),
  ...(composters !== undefined ? { composters: structuredClone(composters) } : {}),
});
export const sameDocument = (a: GardenDocument, b: GardenDocument) =>
  JSON.stringify(documentOf({ ...a, composters: a.composters ?? [] })) ===
  JSON.stringify(documentOf({ ...b, composters: b.composters ?? [] }));
export const latestRecorded = <T extends GardenEvent & { deleted?: boolean }>(events: T[], date = dayKey()) =>
  [...events]
    .filter((event) => !event.deleted && event.status !== 'planned' && event.date <= date)
    .sort(compareEvents)
    .at(-1) ?? null;
export function shiftDay(day: string, delta: number): string | null {
  const date = parseDay(day);
  if (!date) return null;
  date.setUTCDate(date.getUTCDate() + delta);
  const value = date.toISOString().slice(0, 10);
  return parseDay(value) ? value : null;
}
export function dayInMonth(day: string, month: string): string | null {
  const first = parseDay(`${month}-01`),
    previous = parseDay(day);
  if (!first || !previous) return null;
  const last = new Date(first);
  last.setUTCMonth(last.getUTCMonth() + 1);
  last.setUTCDate(0);
  const date = Math.min(previous.getUTCDate(), last.getUTCDate());
  first.setUTCDate(date);
  return first.toISOString().slice(0, 10);
}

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
