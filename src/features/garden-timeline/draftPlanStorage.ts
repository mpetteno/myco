import { parseDay } from '../history/gardenHistory';
import { activityTypes } from '../work-calendar/workModel';
import type { ScheduleRow } from './draftActivityPlan';
import type { DraftSource } from './gardenTimeline';
import { isGreenManureProfile } from './greenManurePlan';
import type { GreenManureDraft } from './greenManurePlan';

export type SavedPlanRow = Omit<ScheduleRow, 'seedbedPlan' | 'greenManureSowing'> & { id: string; activityKey?: string; greenManureDraft?: GreenManureDraft };

function storageKey(userId: string, gardenId: string, draftId?: string) {
  return `myco-draft-plan:${JSON.stringify([userId, gardenId, draftId])}`;
}

function validOptionalDate(date: unknown) {
  return date === undefined || (typeof date === 'string' && !!parseDay(date));
}

function isPlanRow(value: unknown): value is SavedPlanRow {
  if (!value || typeof value !== 'object') return false;
  const row = value as SavedPlanRow;
  return typeof row.id === 'string' && typeof row.title === 'string' && typeof row.notes === 'string' &&
    typeof row.bedId === 'string' && (row.areaId === undefined || typeof row.areaId === 'string') &&
    typeof row.plannedDate === 'string' && (!row.plannedDate || !!parseDay(row.plannedDate)) &&
    (row.activityKey === undefined || typeof row.activityKey === 'string') && activityTypes.includes(row.activityType) &&
    (row.greenManureDraft === undefined || (isGreenManureProfile(row.greenManureDraft?.profile) &&
      typeof row.greenManureDraft.cutDate === 'string' && (!row.greenManureDraft.cutDate || !!parseDay(row.greenManureDraft.cutDate)) &&
      validOptionalDate(row.greenManureDraft.nextCropDate) &&
      (row.greenManureDraft.cutDetails === undefined || (typeof row.greenManureDraft.cutDetails?.title === 'string' &&
        typeof row.greenManureDraft.cutDetails.notes === 'string')))) &&
    (row.greenManureCut === undefined || (isGreenManureProfile(row.greenManureCut?.profile) &&
      typeof row.greenManureCut.sowingId === 'string' &&
      validOptionalDate(row.greenManureCut.nextCropDate))) &&
    (row.workRecap === undefined || typeof row.workRecap === 'string') &&
    (row.workItems === undefined || (Array.isArray(row.workItems) && row.workItems.every(item =>
      item && typeof item.id === 'string' && typeof item.text === 'string' && typeof item.done === 'boolean')));
}

export function readDraftPlan(userId: string, source: DraftSource): SavedPlanRow[] {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(storageKey(userId, source.garden.id, source.draftId)) ?? '[]');
    return Array.isArray(saved) ? saved.filter(isPlanRow).map(row => ({
      id: row.id, activityType: row.activityType, activityKey: row.activityKey, bedId: row.bedId, areaId: row.areaId,
      plannedDate: row.plannedDate, title: row.title, notes: row.notes, workRecap: row.workRecap, workItems: row.workItems,
      greenManureDraft: row.greenManureDraft, greenManureCut: row.greenManureCut,
    })) : [];
  } catch {
    return [];
  }
}

export function writeDraftPlan(userId: string, source: DraftSource, rows: SavedPlanRow[]) {
  const key = storageKey(userId, source.garden.id, source.draftId);
  if (rows.length) window.localStorage.setItem(key, JSON.stringify(rows));
  else window.localStorage.removeItem(key);
}

export function clearDraftPlan(userId: string, gardenId: string, draftId: string) {
  try { window.localStorage.removeItem(storageKey(userId, gardenId, draftId)); }
  catch { /* The recorded draft is read-only in Plan even if browser storage is unavailable. */ }
}
