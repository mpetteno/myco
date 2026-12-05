import type { GardenDocument } from '../gardens/gardenDocument';
import { plantSelectionKey } from '../planting/plantingPlan';
import { MAX_MANUAL_SEEDS, seedbedPlant, summarizeSeedbed } from './seedbed';
import type { SeedbedGroup, SeedbedPlant } from './seedbed';

export type SeedbedPlanType = 'seedbed_sowing' | 'transplant';
export type SeedbedAdjustment = 'loss' | 'discard';
type AreaContribution = SeedbedGroup['sources'][number];
export type SeedbedPlanLine = { plant: SeedbedPlant; planned: number; buffer: number; sources: AreaContribution[] };
export type SeedbedActual = { actual: number; lost: number; discarded: number };
export type SeedbedChange = { plant: SeedbedPlant; sown: number; transplanted: number; lost: number; discarded: number; area?: AreaContribution };
export type SeedbedEvent = {
  id: string; taskId: string; layoutEventId?: string; order: number; date: string; notes: string;
  kind: SeedbedPlanType | SeedbedAdjustment; changes: SeedbedChange[];
};

export const isSeedbedPlanType = (type: string): type is SeedbedPlanType => type === 'seedbed_sowing' || type === 'transplant';
export const isSeedbedOnlyActivity = (type: string) => type === 'seedbed_sowing' || type === 'seedbed_loss' || type === 'seedbed_discard';

export function seedbedPlanLines(draft: GardenDocument, type: SeedbedPlanType, bedId = ''): SeedbedPlanLine[] {
  return summarizeSeedbed(draft.beds, draft.seedbed, type === 'transplant').flatMap(group => {
    const plant = seedbedPlant(group.plant);
    if (type === 'seedbed_sowing') return [{ plant, planned: group.linked + group.manual, buffer: group.manual, sources: group.sources }];
    return group.sources.filter(source => !bedId || source.bedId === bedId)
      .map(source => ({ plant, planned: source.count, buffer: 0, sources: [source] }));
  });
}

export function remainingInSeedbed(events: SeedbedEvent[], date: string) {
  const groups = new Map<string, { key: string; plant: SeedbedPlant; count: number }>();
  for (const event of events) {
    if (event.date > date) continue;
    for (const change of event.changes) {
      const key = plantSelectionKey(change.plant);
      const delta = change.sown - change.transplanted - change.lost - change.discarded;
      const previous = groups.get(key);
      groups.set(key, { key, plant: change.plant, count: (previous?.count ?? 0) + delta });
    }
  }
  return [...groups.values()].filter(group => group.count > 0);
}

export const validActual = (count: number) => Number.isSafeInteger(count) && count >= 0 && count <= MAX_MANUAL_SEEDS;
