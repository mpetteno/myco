import { isoDay } from '@/domain/calendar/days';
import type { GardenDocument, SavedGarden } from '@/domain/gardens/gardenDocument';
import type { FrozenGroundWork } from '@/domain/layout/groundWork';
import type { GardenEvent } from '@/domain/records/gardenHistory';
import { compareEvents, dayKey, parseDay } from '@/domain/records/gardenHistory';

import type { ActivityChange } from './draftActivityPlan';
import type { TransplantBatch } from './transplantPositions';
import type { GardenTask } from './workModel';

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
export function formatDraftDate(createdAt: string, locale: string): string {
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
export const sameDocument = (a: GardenDocument, b: GardenDocument): boolean =>
  JSON.stringify(documentOf({ ...a, composters: a.composters ?? [] })) ===
  JSON.stringify(documentOf({ ...b, composters: b.composters ?? [] }));
export const latestRecorded = <T extends GardenEvent & { deleted?: boolean }>(events: T[], date = dayKey()): T | null =>
  [...events]
    .filter((event) => !event.deleted && event.status !== 'planned' && event.date <= date)
    .sort(compareEvents)
    .at(-1) ?? null;
export function shiftDay(day: string, delta: number): string | null {
  const date = parseDay(day);
  if (!date) return null;
  date.setUTCDate(date.getUTCDate() + delta);
  const value = isoDay(date);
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
  return isoDay(first);
}
