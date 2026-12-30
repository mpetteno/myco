/*
 * Spent plants: one that died or came to the end of its cycle stands where it grew, marked, until
 * work from a draft takes it out. The recorded garden holds the marks; a draft holds none, shows
 * those of the recorded garden and names the plants it takes out. See docs/areas.md, "Spent plants".
 */

import type { Translator } from '@/shared/i18n/i18n';
import { isObject } from '@/shared/types/isObject';
import { sameData } from '@/shared/types/sameData';

import { spentPlantStates } from './areaPlan';
import type { AreaPlan, PatternRowArea, PlanArea, SpentPlant } from './areaPlan';
import { MAX_PLANTS_PER_BED } from './areaRows';
import type { Bed } from './bed';
import { patternComponents, positionComponent, validPlantPositionId } from './rowPattern';

/** The marks of an area's spent plants, by position. */
export type SpentMarks = Readonly<Record<string, SpentPlant>>;

/** How many plants were counted spent, of each kind; a kind with none is left out. */
export type SpentCount = { readonly dead?: number; readonly finished?: number };

// What marking the beds of a draft reads of a bed of the recorded garden.
type RecordedBed = Pick<Bed, 'id' | 'areaPlan'>;

const NO_MARKS: SpentMarks = {};

// The plan with marks made for a plan and the recorded areas last asked: a preview is kept by plan object.
const marked = new WeakMap<AreaPlan, { readonly recorded: readonly PlanArea[]; readonly plan: AreaPlan }>();

// The beds with marks made for a list of beds and the recorded beds last asked.
const markedBeds = new WeakMap<
  readonly Bed[],
  { readonly recorded: readonly RecordedBed[]; readonly beds: readonly Bed[] }
>();

/** Whether the positions a row area names, planted, spent or taken out, are positions of its pattern. */
export function validPlantPositions(area: PatternRowArea): boolean {
  const { occupiedPlantPositions: occupied, spentPlantPositions: spent, removedPlantPositions: removed } = area;
  // A position's middle number names a crop of the pattern, counted from 0.
  const crops = patternComponents(area.pattern).length;
  const named = (positions: unknown, least: number) =>
    Array.isArray(positions) &&
    positions.length >= least &&
    positions.length <= MAX_PLANTS_PER_BED &&
    positions.every((position) => validPlantPositionId(position) && positionComponent(position) < crops) &&
    new Set(positions).size === positions.length;
  if (occupied !== undefined && !named(occupied, 0)) return false;
  if (removed !== undefined && !named(removed, 1)) return false;
  if (spent === undefined) return true;
  if (!isObject(spent)) return false;
  const planted = occupied && new Set(occupied);
  const states: readonly unknown[] = spentPlantStates;
  return (
    named(Object.keys(spent), 1) &&
    Object.entries(spent).every(([position, state]) => states.includes(state) && (planted?.has(position) ?? true))
  );
}

/**
 * A draft's plan with the marks of the recorded garden on its plants, and no other; the plan itself
 * when it shows none, and until the recorded areas are known.
 */
export function withRecordedMarks(plan: AreaPlan, recorded: readonly PlanArea[] | undefined): AreaPlan {
  if (!recorded) return plan;
  const known = marked.get(plan);
  if (known?.recorded === recorded) return known.plan;
  const areas = plan.areas.map((area) => {
    const marks = recordedMarks(area, recorded);
    const bare = unmarked(area);
    return bare.kind === 'rows' && Object.keys(marks).length ? { ...bare, spentPlantPositions: marks } : bare;
  });
  const shown = areas.some((area, index) => area !== plan.areas[index]) ? { ...plan, areas } : plan;
  marked.set(plan, { recorded, plan: shown });
  return shown;
}

/** The beds of a draft, each plan with the marks of the same bed of the recorded garden; the beds themselves when none shows any. */
export function withRecordedBedMarks(
  beds: readonly Bed[],
  recorded: readonly RecordedBed[] | undefined,
): readonly Bed[] {
  if (!recorded) return beds;
  const known = markedBeds.get(beds);
  if (known?.recorded === recorded) return known.beds;
  const shown = beds.map((bed) => {
    const areaPlan =
      bed.areaPlan && withRecordedMarks(bed.areaPlan, recorded.find(({ id }) => id === bed.id)?.areaPlan?.areas);
    return areaPlan === bed.areaPlan ? bed : { ...bed, areaPlan };
  });
  const result = shown.some((bed, index) => bed !== beds[index]) ? shown : beds;
  markedBeds.set(beds, { recorded, beds: result });
  return result;
}

/** An area without the marks of its spent plants, as a draft holds it. */
export function unmarked(area: PlanArea): PlanArea {
  if (area.kind !== 'rows' || !area.spentPlantPositions) return area;
  const { spentPlantPositions: _marks, ...rest } = area;
  return rest;
}

/** Beds without the marks of their spent plants: what a draft starts from. */
export const withoutBedMarks = (beds: readonly Bed[]): Bed[] =>
  beds.map((bed) =>
    bed.areaPlan ? { ...bed, areaPlan: { ...bed.areaPlan, areas: bed.areaPlan.areas.map(unmarked) } } : bed,
  );

/**
 * An area of a draft without its spent plants: named as the plants the draft takes out. `marks`
 * are those the recorded garden has on it. The area itself when it has none.
 */
export function withoutSpentPlants(area: PlanArea, marks: SpentMarks): PlanArea {
  const positions = Object.keys(marks);
  if (area.kind !== 'rows' || !positions.length) return area;
  const removed = [...new Set([...(area.removedPlantPositions ?? []), ...positions])].sort();
  return { ...area, removedPlantPositions: removed };
}

/** The area of a draft with the plants it took out back in their places. */
export function withRemovedPlants(area: PlanArea): PlanArea {
  if (area.kind !== 'rows') return area;
  const { removedPlantPositions: _removed, ...kept } = area;
  return kept;
}

/** How many of the marks are of each kind. */
export function spentCount(marks: SpentMarks): SpentCount {
  const states = Object.values(marks);
  const dead = states.filter((state) => state === 'dead').length;
  return spentOf(dead, states.length - dead);
}

/** The spent plants of a count in words, each kind with its number; nothing for a count with none. */
export function spentText(t: Translator, { dead, finished }: SpentCount): string {
  const kinds = [
    dead ? t('editor.deadPlants', { count: dead }) : '',
    finished ? t('editor.finishedPlants', { count: finished }) : '',
  ];
  return kinds.filter(Boolean).join(' · ');
}

/** Two counts of spent plants as one. */
export const addSpent = (one: SpentCount, other: SpentCount): SpentCount =>
  spentOf((one.dead ?? 0) + (other.dead ?? 0), (one.finished ?? 0) + (other.finished ?? 0));

/** A count of spent plants, a kind with none left out. */
export const spentOf = (dead: number, finished: number): SpentCount => ({
  ...(dead && { dead }),
  ...(finished && { finished }),
});

// The marks the recorded garden has on plants an area of a draft still shows: those of the area
// recorded under its id with the same rows and size, on positions the draft neither freed nor
// takes out.
function recordedMarks(area: PlanArea, recorded: readonly PlanArea[] | undefined): SpentMarks {
  if (area.kind !== 'rows') return NO_MARKS;
  const known = recorded?.find(({ id }) => id === area.id);
  if (known?.kind !== 'rows' || !known.spentPlantPositions || !sameData(rowsOf(known), rowsOf(area))) return NO_MARKS;
  const planted = area.occupiedPlantPositions && new Set(area.occupiedPlantPositions);
  const removed = new Set(area.removedPlantPositions);
  return Object.fromEntries(
    Object.entries(known.spentPlantPositions).filter(
      ([position]) => (planted?.has(position) ?? true) && !removed.has(position),
    ),
  );
}

// How the rows are laid: everything but the place, the name, the mulch, what only a draft sets
// and what became of the plants.
function rowsOf(area: PatternRowArea): unknown {
  const { pattern, rowDirection, rowCount, rowSpacingCm, maxPlants, clearancesCm, widthCm, lengthCm, purpose } = area;
  return { pattern, rowDirection, rowCount, rowSpacingCm, maxPlants, clearancesCm, widthCm, lengthCm, purpose };
}
