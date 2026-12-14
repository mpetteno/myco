/*
 * The seedbed as recorded, and the lines of a sowing or transplant plan. The seedlings left on a
 * day are those sown minus those transplanted, lost or discarded up to that day, crop by crop.
 * See docs/history.md, "Seedbed".
 */

import type { ReferenceData } from '@/domain/catalogue/referenceModel';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { Bed } from '@/domain/layout/bed';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';

import { bufferedSowingSources, MAX_MANUAL_SEEDS, seedbedPlant, summarizeSeedbed } from './seedbed';
import type { SeedbedGroup, SeedbedLink, SeedbedPlant } from './seedbed';

export type SeedbedPlanType = 'seedbed_sowing' | 'transplant';

export type SeedbedAdjustment = 'loss' | 'discard';

type AreaContribution = SeedbedGroup['sources'][number];

export type SeedbedPlanLine = {
  readonly plant: SeedbedPlant;
  readonly planned: number;
  readonly buffer: number;
  readonly sources: readonly AreaContribution[];
};

export type SeedbedActual = {
  readonly actual: number;
  readonly lost: number;
  readonly discarded: number;
  readonly positions?: readonly string[];
  readonly seedbedCount?: number;
};

export type SeedbedChange = {
  readonly plant: SeedbedPlant;
  readonly sown: number;
  readonly transplanted: number;
  readonly lost: number;
  readonly discarded: number;
  readonly area?: AreaContribution;
};

export type SeedbedEvent = {
  readonly id: string;
  readonly taskId: string;
  readonly layoutEventId?: string;
  readonly order: number;
  readonly date: string;
  readonly notes: string;
  readonly kind: SeedbedPlanType | SeedbedAdjustment;
  readonly changes: readonly SeedbedChange[];
};

export const isSeedbedPlanType = (type: string): type is SeedbedPlanType =>
  type === 'seedbed_sowing' || type === 'transplant';

export const isSeedbedOnlyActivity = (type: string): type is 'seedbed_discard' | 'seedbed_loss' | 'seedbed_sowing' =>
  type === 'seedbed_sowing' || type === 'seedbed_loss' || type === 'seedbed_discard';

export function transplantCandidates(beds: readonly Bed[]): SeedbedPlanLine[] {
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
  lines: readonly SeedbedPlanLine[],
  links: ReadonlyMap<string, SeedbedLink>,
  references: ReferenceData | null,
): SeedbedPlanLine[] {
  return lines.map((line) => {
    const sources = bufferedSowingSources(line.plant, line.sources, links, references);
    return { ...line, planned: line.buffer + sources.reduce((total, source) => total + source.count, 0), sources };
  });
}

export function remainingInSeedbed(
  events: readonly SeedbedEvent[],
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

function transplantLines(groups: readonly SeedbedGroup[], bedId = ''): SeedbedPlanLine[] {
  return groups.flatMap(({ plant, sources }) =>
    sources
      .filter((source) => !bedId || source.bedId === bedId)
      .map((source) => ({ plant: seedbedPlant(plant), planned: source.count, buffer: 0, sources: [source] })),
  );
}
