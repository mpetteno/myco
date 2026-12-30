/*
 * The seedbed as recorded, and the lines of a sowing or transplant plan. The seedlings left on a
 * day are those sown minus those transplanted, lost or discarded up to that day, crop by crop.
 * See docs/actual-state.md, "Seedbed".
 */

import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { Bed } from '@/domain/layout/bed';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import { isObject } from '@/shared/types/isObject';

import { MAX_MANUAL_SEEDS, seedbedCrop, summarizeSeedbed } from './seedbed';
import type { SeedbedGroup, SeedbedCrop } from './seedbed';

const seedbedActivityTypes = ['seedbed_sowing', 'transplant'] as const;
export type SeedbedActivityType = (typeof seedbedActivityTypes)[number];

const seedbedAdjustments = ['seedbed_loss', 'seedbed_discard'] as const;
export type SeedbedAdjustment = (typeof seedbedAdjustments)[number];

type AreaContribution = SeedbedGroup['sources'][number];

export type SeedbedLine = {
  readonly crop: SeedbedCrop;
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

export type SeedbedCropTotals = {
  readonly crop: SeedbedCrop;
  readonly sown: number;
  readonly transplanted: number;
  readonly lost: number;
  readonly discarded: number;
  readonly area?: AreaContribution;
};

export type SeedbedEvent = {
  readonly id: string;
  readonly activityId: string;
  readonly layoutRecordId?: string;
  readonly order: number;
  readonly date: string;
  readonly notes: string;
  readonly kind: SeedbedActivityType | SeedbedAdjustment;
  readonly changes: readonly SeedbedCropTotals[];
};

/** A crop still in the seedbed on a day, with how many plants remain. */
export type RemainingCrop = { readonly key: string; readonly crop: SeedbedCrop; readonly count: number };

export const isSeedbedActivityType = (type: string): type is SeedbedActivityType =>
  type === 'seedbed_sowing' || type === 'transplant';

export const isSeedbedOnlyActivity = (type: string): type is SeedbedAdjustment | 'seedbed_sowing' =>
  type === 'seedbed_sowing' || type === 'seedbed_loss' || type === 'seedbed_discard';

/**
 * Whether a stored value is a list of seedbed lines, each with its crop, the plants planned, the
 * spare ones and the areas they go to. The database checks the counts and the areas when it
 * schedules the plan (`private.valid_seedbed_lines`); these are the fields every line has.
 */
export function validSeedbedLines(value: unknown): value is readonly SeedbedLine[] {
  return (
    Array.isArray(value) &&
    value.every(
      (line) =>
        isObject(line) &&
        isObject(line.crop) &&
        typeof line.crop.id === 'string' &&
        typeof line.planned === 'number' &&
        typeof line.buffer === 'number' &&
        Array.isArray(line.sources) &&
        line.sources.every(
          (source) => isObject(source) && typeof source.bedId === 'string' && typeof source.areaId === 'string',
        ),
    )
  );
}

/** A line is known by its crop and the areas it is for, never by its counts, which change while they are typed. */
export const seedbedLineKey = (line: SeedbedLine): string =>
  JSON.stringify([cropSelectionKey(line.crop), ...line.sources.map((source) => [source.bedId, source.areaId])]);

export function transplantCandidates(beds: readonly Bed[]): SeedbedLine[] {
  return transplantLines(summarizeSeedbed(beds, undefined, 'all'));
}

export function seedbedLinesFor(draft: GardenDocument, type: SeedbedActivityType, bedId = ''): SeedbedLine[] {
  if (type === 'transplant') return transplantLines(summarizeSeedbed(draft.beds, draft.seedbed, 'linked'), bedId);
  // Seeds sown for the garden are planned with their transplants, so a sowing of the draft is a manual one.
  return (draft.seedbed?.manual ?? []).map(({ crop, seeds }) => ({
    crop: seedbedCrop(crop),
    planned: seeds,
    buffer: seeds,
    sources: [],
  }));
}

export function remainingInSeedbed(events: readonly SeedbedEvent[], date: string): RemainingCrop[] {
  const groups = new Map<string, RemainingCrop>();
  for (const event of events) {
    if (event.date > date) continue;
    for (const change of event.changes) {
      const key = cropSelectionKey(change.crop);
      const delta = change.sown - change.transplanted - change.lost - change.discarded;
      const previous = groups.get(key);
      groups.set(key, { key, crop: change.crop, count: (previous?.count ?? 0) + delta });
    }
  }
  return [...groups.values()].filter((group) => group.count > 0);
}

export const validActual = (count: number): boolean =>
  Number.isSafeInteger(count) && count >= 0 && count <= MAX_MANUAL_SEEDS;

function transplantLines(groups: readonly SeedbedGroup[], bedId = ''): SeedbedLine[] {
  return groups.flatMap(({ crop, sources }) =>
    sources
      .filter((source) => !bedId || source.bedId === bedId)
      .map((source) => ({ crop: seedbedCrop(crop), planned: source.count, buffer: 0, sources: [source] })),
  );
}
