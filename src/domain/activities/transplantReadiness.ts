/*
 * Which sowing supplies a transplant, and the dates that follow: seedlings are ready between the
 * shortest and the longest growing time the catalogue gives, in days from sowing. One sowing for
 * the same crop and destination is linked by itself; several ask the person to choose.
 * See docs/suggestions.md, "Transplants from the seedbed".
 */

import type { DateRange, ReadinessConstraint } from '@/domain/advice/activityTiming';
import { isoDay, LAST_DAY, MAX_YEAR } from '@/domain/calendar/days';
import { seedbedGrowingDays } from '@/domain/catalogue/referenceModel';
import type { ReferenceData } from '@/domain/catalogue/referenceModel';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import { parseDay } from '@/domain/records/gardenHistory';
import type { SeedbedPlanLine } from '@/domain/seedbed/recordedSeedbed';
import type { TranslationKey } from '@/shared/i18n/i18n';

type Destination = SeedbedPlanLine['sources'][number];

export type PlannedSowing = {
  readonly id: string;
  readonly date: string;
  readonly title: string;
  readonly lines: readonly SeedbedPlanLine[];
  readonly batchId?: string;
};

/** Why no sowing window can be worked out for a transplant, with the message for each reason. */
export const sowingWindowIssueMessages = {
  missingRange: 'planning.sowingWindow.missingRange',
  outsideCalendar: 'planning.sowingWindow.outsideCalendar',
} as const satisfies Record<string, TranslationKey>;

export type SowingWindowIssue = keyof typeof sowingWindowIssueMessages;

/** Why a transplant cannot be linked to a sowing yet, with the message for each reason. */
export const transplantBatchIssueMessages = {
  chooseBatch: 'planning.transplantBatch.chooseBatch',
  undated: 'planning.transplantBatch.undated',
  missingRange: 'planning.transplantBatch.missingRange',
  outsideCalendar: 'planning.transplantBatch.outsideCalendar',
} as const satisfies Record<string, TranslationKey>;

export type TransplantBatchIssue = keyof typeof transplantBatchIssueMessages;

export type SowingWindow = {
  readonly plant: SeedbedPlanLine['plant'];
  readonly transplantDate: string;
  readonly window?: DateRange;
  readonly issue?: SowingWindowIssue;
};

/** What the person chose for a transplant: a sowing per destination key, or one batch for all. */
export type BatchChoice = {
  readonly selections: Readonly<Record<string, string>>;
  readonly referencesLoaded: boolean;
  readonly explicitBatchId?: string;
};

type SowingOption = Pick<PlannedSowing, 'id' | 'date' | 'title'> & { readonly destinations: readonly Destination[] };

/** One crop of a transplant at one destination: the sowings that can supply it, and the one chosen. */
export type TransplantSupply = {
  readonly key: string;
  readonly plant: SeedbedPlanLine['plant'];
  readonly destination: Destination | undefined;
  readonly options: readonly SowingOption[];
  readonly selected?: SowingOption;
  readonly requiresSelection: boolean;
  readonly window?: DateRange;
  readonly issue?: TransplantBatchIssue;
};

export const seedbedDestinationKey = (plant: SeedbedPlanLine['plant'], destination?: Destination): string =>
  JSON.stringify([plantSelectionKey(plant), destination?.bedId, destination?.areaId]);

/** The supplies of a transplant: per crop and destination, the sowings to choose from and the window of the chosen one. */
export function transplantBatches(
  lines: readonly SeedbedPlanLine[],
  sowings: readonly PlannedSowing[],
  references: ReferenceData | null,
  choice: BatchChoice,
): TransplantSupply[] {
  return lines.flatMap(({ plant, sources }) => {
    const growingTime = references && seedbedGrowingDays(references, plant.id, plant.cultivarId);
    return (sources.length ? sources : [undefined]).flatMap((destination) => {
      const key = seedbedDestinationKey(plant, destination);
      const { options, selected, requiresSelection } = chooseSowing(sowings, { plant, destination, key }, choice);
      if (!options.length) return [];
      const batch = { key, plant, destination, options, selected, requiresSelection };
      return [withWindow(batch, growingTime, choice.referencesLoaded)];
    });
  });
}

export function sowingWindowsForTransplant(
  transplantDate: string,
  lines: readonly SeedbedPlanLine[],
  references: ReferenceData | null,
): SowingWindow[] {
  if (!parseDay(transplantDate)) return [];
  const plants = new Map(lines.map(({ plant }) => [plantSelectionKey(plant), plant]));
  return [...plants.values()].map((plant) => {
    const sowing = { plant, transplantDate };
    const growingTime = references && seedbedGrowingDays(references, plant.id, plant.cultivarId);
    if (!growingTime) return { ...sowing, issue: 'missingRange' };
    const end = offsetDate(transplantDate, -growingTime.minDays);
    if (!end) return { ...sowing, issue: 'outsideCalendar' };
    return { ...sowing, window: { start: offsetDate(transplantDate, -growingTime.maxDays) ?? '0001-01-01', end } };
  });
}

/** Pending while any item still lacks its window. */
export function combineReadiness(items: readonly { window?: DateRange }[]): ReadinessConstraint | undefined {
  if (!items.length) return undefined;
  const windows = items.flatMap((item) => item.window ?? []);
  return { windows, pending: windows.length !== items.length };
}

export function transplantReadiness(batches: readonly TransplantSupply[]): ReadinessConstraint | undefined {
  return combineReadiness(batches.filter((batch) => batch.selected || batch.requiresSelection));
}

const sameDestination = (a: Destination, b: Destination) => a.bedId === b.bedId && a.areaId === b.areaId;

function offsetDate(day: string, days: number) {
  const date = parseDay(day);
  if (!date) return undefined;
  date.setUTCDate(date.getUTCDate() + days);
  if (!Number.isFinite(date.getTime()) || date.getUTCFullYear() < 1 || date.getUTCFullYear() > MAX_YEAR)
    return undefined;
  return isoDay(date);
}

function sowingOptions(sowings: readonly PlannedSowing[], cropKey: string, destination: Destination | undefined) {
  const linked: SowingOption[] = [];
  const unassigned: SowingOption[] = [];
  for (const { id, date, title, lines } of sowings) {
    const crops = lines.filter((line) => plantSelectionKey(line.plant) === cropKey);
    const destinations = crops.flatMap((line) => line.sources);
    if (destination && destinations.some((source) => sameDestination(source, destination))) {
      linked.push({ id, date, title, destinations });
    } else if (crops.some((line) => line.buffer > 0 || !line.sources.length)) {
      unassigned.push({ id, date, title, destinations: [] });
    }
  }
  return { linked, unassigned };
}

// The sowings that can supply one crop at one destination, and the one chosen: the named batch,
// the only linked sowing, or the person's selection.
function chooseSowing(
  sowings: readonly PlannedSowing[],
  { plant, destination, key }: { plant: SeedbedPlanLine['plant']; destination: Destination | undefined; key: string },
  { selections, explicitBatchId }: BatchChoice,
): { options: readonly SowingOption[]; selected?: SowingOption; requiresSelection: boolean } {
  const cropKey = plantSelectionKey(plant);
  const { linked, unassigned } = sowingOptions(sowings, cropKey, destination);
  const requiresSelection = linked.length > 1;
  if (explicitBatchId) {
    const options = batchOptions(sowings, cropKey, explicitBatchId);
    return { options, selected: options[0], requiresSelection };
  }
  const options = linked.length ? linked : unassigned;
  const selected = linked.length === 1 ? linked[0] : options.find((option) => option.id === selections[key]);
  return { options, selected, requiresSelection };
}

// The sowings of one batch that hold the crop.
function batchOptions(sowings: readonly PlannedSowing[], cropKey: string, batchId: string): SowingOption[] {
  return sowings
    .filter((sowing) => (sowing.batchId ?? sowing.id) === batchId)
    .flatMap(({ id, date, title, lines }) =>
      lines.some((line) => plantSelectionKey(line.plant) === cropKey)
        ? [{ id, date, title, destinations: lines.flatMap((line) => line.sources) }]
        : [],
    );
}

// The chosen sowing's window, or why there is none yet.
function withWindow(
  batch: TransplantSupply,
  growingTime: ReturnType<typeof seedbedGrowingDays> | null,
  referencesLoaded: boolean,
): TransplantSupply {
  const { selected } = batch;
  if (!selected) return { ...batch, issue: batch.requiresSelection ? 'chooseBatch' : undefined };
  if (!parseDay(selected.date)) return { ...batch, issue: 'undated' };
  if (!referencesLoaded) return batch;
  if (!growingTime) return { ...batch, issue: 'missingRange' };
  const start = offsetDate(selected.date, growingTime.minDays);
  if (!start) return { ...batch, issue: 'outsideCalendar' };
  return { ...batch, window: { start, end: offsetDate(selected.date, growingTime.maxDays) ?? LAST_DAY } };
}
