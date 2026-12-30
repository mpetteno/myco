/*
 * Which sowing supplies a transplant, and the dates that follow: seedlings are ready between the
 * shortest and the longest growing time the catalogue gives, in days from sowing. One sowing for
 * the same crop and destination is linked by itself; several ask the person to choose.
 * See docs/suggestions.md, "Transplants from the seedbed".
 */

import type { DateRange, ReadinessConstraint } from '@/domain/advice/activityTiming';
import { seedbedGrowingDays } from '@/domain/catalogue/cropGuidance';
import type { GrowingDays } from '@/domain/catalogue/cropGuidance';
import type { ReferenceTablesWithCrops } from '@/domain/catalogue/referenceTables';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import type { SeedbedLine } from '@/domain/seedbed/recordedSeedbed';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { addDays, addDaysOrLast, FIRST_DAY, parseDay } from '@/shared/units/days';

type Destination = SeedbedLine['sources'][number];

export type PlannedSowing = {
  readonly id: string;
  readonly date: string;
  /** The title of the sowing as it is shown (`withAreaNumbers`). */
  readonly title: string;
  readonly lines: readonly SeedbedLine[];
  readonly batchId?: string;
};

/** Why no sowing window can be worked out for a transplant, with the message for each reason. */
export const sowingWindowIssueMessages = {
  missingRange: 'planning.sowingWindow.missingRange',
  outsideCalendar: 'planning.sowingWindow.outsideCalendar',
} as const satisfies Record<string, TranslationKey>;

export type SowingWindowIssue = keyof typeof sowingWindowIssueMessages;

export type SowingWindow = {
  readonly crop: SeedbedLine['crop'];
  readonly transplantDate: string;
  readonly window?: DateRange;
  readonly issue?: SowingWindowIssue;
};

/** The sowing batch the transplant names, if any. */
export type BatchChoice = {
  readonly referencesLoaded: boolean;
  readonly explicitBatchId?: string;
};

type SowingOption = Pick<PlannedSowing, 'id' | 'date' | 'title'> & { readonly destinations: readonly Destination[] };

/** One crop of a transplant at one destination: the sowings that can supply it, and the one chosen. */
export type TransplantSupply = {
  readonly crop: SeedbedLine['crop'];
  readonly destination: Destination | undefined;
  readonly options: readonly SowingOption[];
  readonly selected?: SowingOption;
  readonly requiresSelection: boolean;
  readonly window?: DateRange;
};

/** The supplies of a transplant: per crop and destination, the sowings to choose from and the window of the chosen one. */
export function transplantBatches(
  lines: readonly SeedbedLine[],
  sowings: readonly PlannedSowing[],
  references: ReferenceTablesWithCrops | null,
  choice: BatchChoice,
): TransplantSupply[] {
  return lines.flatMap(({ crop, sources }) => {
    const growingTime = references && seedbedGrowingDays(references, crop.id, crop.cultivarId);
    return (sources.length ? sources : [undefined]).flatMap((destination) => {
      const { options, selected, requiresSelection } = chooseSowing(sowings, { crop, destination }, choice);
      if (!options.length) return [];
      const batch = { crop, destination, options, selected, requiresSelection };
      return [withWindow(batch, growingTime, choice.referencesLoaded)];
    });
  });
}

export function sowingWindowsForTransplant(
  transplantDate: string,
  lines: readonly SeedbedLine[],
  references: ReferenceTablesWithCrops | null,
): SowingWindow[] {
  if (!parseDay(transplantDate)) return [];
  const crops = new Map(lines.map(({ crop }) => [cropSelectionKey(crop), crop]));
  return [...crops.values()].map((crop) => {
    const sowing = { crop, transplantDate };
    const growingTime = references && seedbedGrowingDays(references, crop.id, crop.cultivarId);
    if (!growingTime) return { ...sowing, issue: 'missingRange' };
    const end = addDays(transplantDate, -growingTime.minDays);
    if (!end) return { ...sowing, issue: 'outsideCalendar' };
    return { ...sowing, window: { start: addDays(transplantDate, -growingTime.maxDays) ?? FIRST_DAY, end } };
  });
}

/** One text for the sowing window of a crop for a transplant on a day: the same for the same crop choice and day. */
export const sowingWindowKey = ({ crop, transplantDate }: Pick<SowingWindow, 'crop' | 'transplantDate'>): string =>
  JSON.stringify([cropSelectionKey(crop), transplantDate]);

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

function sowingOptions(sowings: readonly PlannedSowing[], cropKey: string, destination: Destination | undefined) {
  const linked: SowingOption[] = [];
  const unassigned: SowingOption[] = [];
  for (const { id, date, title, lines } of sowings) {
    const crops = lines.filter((line) => cropSelectionKey(line.crop) === cropKey);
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
// else the only linked sowing.
function chooseSowing(
  sowings: readonly PlannedSowing[],
  { crop, destination }: { crop: SeedbedLine['crop']; destination: Destination | undefined },
  { explicitBatchId }: BatchChoice,
): { options: readonly SowingOption[]; selected?: SowingOption; requiresSelection: boolean } {
  const cropKey = cropSelectionKey(crop);
  const { linked, unassigned } = sowingOptions(sowings, cropKey, destination);
  const requiresSelection = linked.length > 1;
  if (explicitBatchId) {
    const options = batchOptions(sowings, cropKey, explicitBatchId);
    return { options, selected: options[0], requiresSelection };
  }
  const options = linked.length ? linked : unassigned;
  const selected = linked.length === 1 ? linked[0] : undefined;
  return { options, selected, requiresSelection };
}

// The sowings of one batch that hold the crop.
function batchOptions(sowings: readonly PlannedSowing[], cropKey: string, batchId: string): SowingOption[] {
  return sowings
    .filter((sowing) => (sowing.batchId ?? sowing.id) === batchId)
    .flatMap(({ id, date, title, lines }) =>
      lines.some((line) => cropSelectionKey(line.crop) === cropKey)
        ? [{ id, date, title, destinations: lines.flatMap((line) => line.sources) }]
        : [],
    );
}

// The chosen sowing's window, when it can be worked out.
function withWindow(
  batch: TransplantSupply,
  growingTime: GrowingDays | null | undefined,
  referencesLoaded: boolean,
): TransplantSupply {
  const { selected } = batch;
  if (!selected || !parseDay(selected.date) || !referencesLoaded || !growingTime) return batch;
  const start = addDays(selected.date, growingTime.minDays);
  if (!start) return batch;
  return { ...batch, window: { start, end: addDaysOrLast(selected.date, growingTime.maxDays) } };
}
