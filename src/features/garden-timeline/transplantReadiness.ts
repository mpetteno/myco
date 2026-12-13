import { seedbedGrowingDays } from '@/features/catalogue-reference/referenceModel';
import type { ReferenceData } from '@/features/catalogue-reference/referenceModel';
import { parseDay } from '@/features/history/gardenHistory';
import { plantSelectionKey } from '@/features/planting/plantingPlan';
import type { SeedbedPlanLine } from '@/features/seedbed/recordedSeedbed';
import type { DateRange, ReadinessConstraint } from '@/features/suggestions/activityTiming';

type Destination = SeedbedPlanLine['sources'][number];
export type PlannedSowing = { id: string; date: string; title: string; lines: SeedbedPlanLine[]; batchId?: string };
export type SowingWindow = {
  plant: SeedbedPlanLine['plant'];
  transplantDate: string;
  window?: DateRange;
  issue?: 'missingRange' | 'outsideCalendar';
};
type SowingOption = Pick<PlannedSowing, 'id' | 'date' | 'title'> & { destinations: Destination[] };
type TransplantBatch = {
  key: string;
  plant: SeedbedPlanLine['plant'];
  destination: Destination | undefined;
  options: SowingOption[];
  selected?: SowingOption;
  requiresSelection: boolean;
  window?: DateRange;
  issue?: 'chooseBatch' | 'undated' | 'missingRange' | 'outsideCalendar';
};

const sameDestination = (a: Destination, b: Destination) => a.bedId === b.bedId && a.areaId === b.areaId;

export const seedbedDestinationKey = (plant: SeedbedPlanLine['plant'], destination?: Destination) =>
  JSON.stringify([plantSelectionKey(plant), destination?.bedId, destination?.areaId]);

function offsetDate(day: string, days: number) {
  const date = parseDay(day);
  if (!date) return undefined;
  date.setUTCDate(date.getUTCDate() + days);
  if (!Number.isFinite(date.getTime()) || date.getUTCFullYear() < 1 || date.getUTCFullYear() > 9999) return undefined;
  return date.toISOString().slice(0, 10);
}

function sowingOptions(sowings: PlannedSowing[], cropKey: string, destination: Destination | undefined) {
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

export function transplantBatches(
  lines: SeedbedPlanLine[],
  sowings: PlannedSowing[],
  references: ReferenceData | null,
  selections: Record<string, string>,
  referencesLoaded: boolean,
  explicitBatchId?: string,
): TransplantBatch[] {
  return lines.flatMap(({ plant, sources }) => {
    const cropKey = plantSelectionKey(plant);
    const growingTime = references && seedbedGrowingDays(references, plant.id, plant.cultivarId);
    return (sources.length ? sources : [undefined]).flatMap((destination) => {
      const key = seedbedDestinationKey(plant, destination);
      const { linked, unassigned } = sowingOptions(sowings, cropKey, destination);
      const options = explicitBatchId
        ? sowings
            .filter((sowing) => (sowing.batchId ?? sowing.id) === explicitBatchId)
            .flatMap(({ id, date, title, lines }) =>
              lines.some((line) => plantSelectionKey(line.plant) === cropKey)
                ? [{ id, date, title, destinations: lines.flatMap((line) => line.sources) }]
                : [],
            )
        : linked.length
          ? linked
          : unassigned;
      if (!options.length) return [];
      const selected = explicitBatchId
        ? options[0]
        : linked.length === 1
          ? linked[0]
          : options.find((option) => option.id === selections[key]);
      const batch = { key, plant, destination, options, selected, requiresSelection: linked.length > 1 };
      if (!selected) return [{ ...batch, issue: batch.requiresSelection ? 'chooseBatch' : undefined }];
      if (!parseDay(selected.date)) return [{ ...batch, issue: 'undated' }];
      if (!referencesLoaded) return [batch];
      if (!growingTime) return [{ ...batch, issue: 'missingRange' }];
      const start = offsetDate(selected.date, growingTime.minDays);
      if (!start) return [{ ...batch, issue: 'outsideCalendar' }];
      return [{ ...batch, window: { start, end: offsetDate(selected.date, growingTime.maxDays) ?? '9999-12-31' } }];
    });
  });
}

export function sowingWindowsForTransplant(
  transplantDate: string,
  lines: SeedbedPlanLine[],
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

export function combineReadiness(items: readonly { window?: DateRange }[]): ReadinessConstraint | undefined {
  if (!items.length) return undefined;
  const windows = items.flatMap((item) => item.window ?? []);
  return { windows, pending: windows.length !== items.length };
}

export function transplantReadiness(batches: TransplantBatch[]): ReadinessConstraint | undefined {
  return combineReadiness(batches.filter((batch) => batch.selected || batch.requiresSelection));
}
