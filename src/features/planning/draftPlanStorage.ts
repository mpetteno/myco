// The unscheduled planner rows of a draft, kept in this browser's local storage under the
// account, garden and draft. Stored text is not trusted: a row that fails the shape check is
// dropped when read. Nothing here reaches the database or another device.
// See docs/activities.md, "Schedule a draft".

import type { ScheduleRow } from '@/domain/activities/draftActivityPlan';
import type { DraftSource } from '@/domain/activities/gardenTimeline';
import { isGreenManureProfile } from '@/domain/activities/greenManurePlan';
import type { GreenManureDraft } from '@/domain/activities/greenManurePlan';
import { isTransplantBatch } from '@/domain/activities/transplantPositions';
import { activityTypes } from '@/domain/activities/workModel';
import { parseDay } from '@/domain/records/gardenHistory';
import type { SeedbedPlanLine } from '@/domain/seedbed/recordedSeedbed';

export type SavedPlanRow = Omit<ScheduleRow, 'seedbedPlan' | 'greenManureSowing'> & {
  id: string;
  activityKey?: string;
  greenManureDraft?: GreenManureDraft;
  sowingPlan?: readonly SeedbedPlanLine[];
};

function storageKey(userId: string, gardenId: string, draftId?: string) {
  return `myco-draft-plan:${JSON.stringify([userId, gardenId, draftId])}`;
}

function validOptionalDate(date: unknown) {
  return date === undefined || (typeof date === 'string' && !!parseDay(date));
}

function isPlanRow(value: unknown): value is SavedPlanRow {
  if (!value || typeof value !== 'object') return false;
  const row = value as SavedPlanRow;
  return (
    typeof row.id === 'string' &&
    typeof row.title === 'string' &&
    typeof row.notes === 'string' &&
    typeof row.bedId === 'string' &&
    (row.areaId === undefined || typeof row.areaId === 'string') &&
    typeof row.plannedDate === 'string' &&
    (!row.plannedDate || !!parseDay(row.plannedDate)) &&
    (row.activityKey === undefined || typeof row.activityKey === 'string') &&
    activityTypes.includes(row.activityType) &&
    (row.transplantCropKey === undefined ||
      (row.activityType === 'transplant' && typeof row.transplantCropKey === 'string')) &&
    (row.transplantBatch === undefined ||
      (row.activityType === 'transplant' && isTransplantBatch(row.transplantBatch))) &&
    (row.sowingBatchId === undefined ||
      (row.activityType === 'seedbed_sowing' &&
        typeof row.sowingBatchId === 'string' &&
        Array.isArray(row.sowingPlan) &&
        row.sowingPlan.length === 1 &&
        row.sowingPlan.every(
          (line) =>
            line &&
            typeof line.plant?.id === 'string' &&
            typeof line.plant.name === 'string' &&
            Number.isSafeInteger(line.planned) &&
            line.planned > 0 &&
            Number.isSafeInteger(line.buffer) &&
            Array.isArray(line.sources) &&
            line.sources.every(
              (source: SeedbedPlanLine['sources'][number]) =>
                typeof source?.bedId === 'string' &&
                typeof source.areaId === 'string' &&
                Number.isSafeInteger(source.count),
            ),
        ))) &&
    (row.greenManureDraft === undefined ||
      (isGreenManureProfile(row.greenManureDraft?.profile) &&
        typeof row.greenManureDraft.cutDate === 'string' &&
        (!row.greenManureDraft.cutDate || !!parseDay(row.greenManureDraft.cutDate)) &&
        validOptionalDate(row.greenManureDraft.nextCropDate) &&
        (row.greenManureDraft.cutDetails === undefined ||
          (typeof row.greenManureDraft.cutDetails?.title === 'string' &&
            typeof row.greenManureDraft.cutDetails.notes === 'string')))) &&
    (row.greenManureCut === undefined ||
      (isGreenManureProfile(row.greenManureCut?.profile) &&
        typeof row.greenManureCut.sowingId === 'string' &&
        validOptionalDate(row.greenManureCut.nextCropDate))) &&
    (row.workRecap === undefined || typeof row.workRecap === 'string') &&
    (row.workItems === undefined ||
      (Array.isArray(row.workItems) &&
        row.workItems.every(
          (item) =>
            item && typeof item.id === 'string' && typeof item.text === 'string' && typeof item.done === 'boolean',
        )))
  );
}

export function readDraftPlan(userId: string, source: DraftSource): SavedPlanRow[] {
  try {
    const saved: unknown = JSON.parse(
      window.localStorage.getItem(storageKey(userId, source.garden.id, source.draftId)) ?? '[]',
    );
    return Array.isArray(saved)
      ? saved.filter(isPlanRow).map((row) => ({
          id: row.id,
          activityType: row.activityType,
          activityKey: row.activityKey,
          bedId: row.bedId,
          areaId: row.areaId,
          plannedDate: row.plannedDate,
          title: row.title,
          notes: row.notes,
          workRecap: row.workRecap,
          workItems: row.workItems,
          greenManureDraft: row.greenManureDraft,
          greenManureCut: row.greenManureCut,
          transplantCropKey: row.transplantCropKey,
          transplantBatch: row.transplantBatch,
          sowingBatchId: row.sowingBatchId,
          sowingPlan: row.sowingPlan,
        }))
      : [];
  } catch {
    return [];
  }
}

/** Throws when the browser refuses the write, as when storage is full. Reading and clearing never throw. */
export function writeDraftPlan(userId: string, source: DraftSource, rows: readonly SavedPlanRow[]): void {
  const key = storageKey(userId, source.garden.id, source.draftId);
  if (rows.length) window.localStorage.setItem(key, JSON.stringify(rows));
  else window.localStorage.removeItem(key);
}

export function clearDraftPlan(userId: string, gardenId: string, draftId: string): void {
  try {
    window.localStorage.removeItem(storageKey(userId, gardenId, draftId));
  } catch {
    /* The recorded draft is read-only in Plan even if browser storage is unavailable. */
  }
}
