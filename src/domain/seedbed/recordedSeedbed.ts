import type { ReferenceData } from '@/domain/catalogue/referenceModel';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { Bed } from '@/domain/layout/bed';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';

import { bufferedSowingSources, MAX_MANUAL_SEEDS, seedbedPlant, summarizeSeedbed } from './seedbed';
import type { SeedbedGroup, SeedbedLink, SeedbedPlant } from './seedbed';

export type SeedbedPlanType = 'seedbed_sowing' | 'transplant';
export type SeedbedAdjustment = 'loss' | 'discard';
type AreaContribution = SeedbedGroup['sources'][number];
export type SeedbedPlanLine = { plant: SeedbedPlant; planned: number; buffer: number; sources: AreaContribution[] };
export type SeedbedActual = {
  actual: number;
  lost: number;
  discarded: number;
  positions?: string[];
  seedbedCount?: number;
};
export type SeedbedChange = {
  plant: SeedbedPlant;
  sown: number;
  transplanted: number;
  lost: number;
  discarded: number;
  area?: AreaContribution;
};
export type SeedbedEvent = {
  id: string;
  taskId: string;
  layoutEventId?: string;
  order: number;
  date: string;
  notes: string;
  kind: SeedbedPlanType | SeedbedAdjustment;
  changes: SeedbedChange[];
};

export const isSeedbedPlanType = (type: string): type is SeedbedPlanType =>
  type === 'seedbed_sowing' || type === 'transplant';
export const isSeedbedOnlyActivity = (type: string): type is 'seedbed_discard' | 'seedbed_loss' | 'seedbed_sowing' =>
  type === 'seedbed_sowing' || type === 'seedbed_loss' || type === 'seedbed_discard';

function transplantLines(groups: SeedbedGroup[], bedId = ''): SeedbedPlanLine[] {
  return groups.flatMap(({ plant, sources }) =>
    sources
      .filter((source) => !bedId || source.bedId === bedId)
      .map((source) => ({ plant: seedbedPlant(plant), planned: source.count, buffer: 0, sources: [source] })),
  );
}

export function transplantCandidates(beds: Bed[]): SeedbedPlanLine[] {
  return transplantLines(summarizeSeedbed(beds, undefined, 'all'));
}

export function seedbedPlanLines(draft: GardenDocument, type: SeedbedPlanType, bedId = ''): SeedbedPlanLine[] {
  if (type === 'transplant') return transplantLines(summarizeSeedbed(draft.beds, draft.seedbed, 'linked'), bedId);
  return summarizeSeedbed(draft.beds, draft.seedbed).map((group) => ({
    plant: seedbedPlant(group.plant),
    planned: group.linked + group.manual,
    buffer: group.manual,
    sources: group.sources,
  }));
}

export function bufferedSowingPlan(
  lines: SeedbedPlanLine[],
  links: ReadonlyMap<string, SeedbedLink>,
  references: ReferenceData | null,
): SeedbedPlanLine[] {
  return lines.map((line) => {
    const sources = bufferedSowingSources(line.plant, line.sources, links, references);
    return { ...line, planned: line.buffer + sources.reduce((total, source) => total + source.count, 0), sources };
  });
}

export function remainingInSeedbed(
  events: SeedbedEvent[],
  date: string,
): { key: string; plant: SeedbedPlant; count: number }[] {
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
  return [...groups.values()].filter((group) => group.count > 0);
}

export const validActual = (count: number): boolean =>
  Number.isSafeInteger(count) && count >= 0 && count <= MAX_MANUAL_SEEDS;
