/*
 * An area planted a part at a time: how many turns it takes, how many days pass between them, and
 * which plants go in at each. The setting is the draft's alone: a record says what stands in the
 * ground, so the database leaves it out (`private.draft_scene`) and no record has it. Actual state
 * draws it all the same, on the recorded garden, from the drafts: the turns of each area as the
 * database answers them (`load_garden_turns`), never saved with what it shows.
 * See docs/areas.md, "Staggered planting".
 */

import { MAX_SUCCESSION_DAYS, MAX_SUCCESSION_TURNS, MIN_SUCCESSION_TURNS } from '@/domain/catalogue/referenceTables';
import { hasOnlyFields } from '@/shared/types/hasOnlyFields';
import type { FieldsOf } from '@/shared/types/hasOnlyFields';
import { isObject } from '@/shared/types/isObject';

import type { PatternRowArea } from './areaPlan';
import type { Bed } from './bed';
import { cropSelectionKey } from './cropSnapshot';
import type { CropIdentity } from './cropSnapshot';

/** The turns of an area. */
export type Succession = {
  readonly turns: number;
  /** Not given, the catalogue's days for its crop. */
  readonly intervalDays?: number;
  /** The turns follow each other along the shorter side of the area, not the longer. */
  readonly turned?: true;
};

/** The turns the drafts of a garden plant its areas in, by area id, as the database answers them. */
export type GardenTurns = Readonly<Record<string, Succession>>;

/** How an area's plants are shared out, as its fields say it: the plants, the turns, and how many go in at each. */
export type TurnShares = { readonly count: number; readonly turns: number; readonly parts: string };

// The sides of an area and how its turns are laid out.
type StaggeredArea = Pick<PatternRowArea, 'succession' | 'widthCm' | 'lengthCm'>;

// A plant to share out among the turns.
type PlantPoint = { readonly positionId: string; readonly xCm: number; readonly yCm: number };

// A plant of a drawing, which says the area it stands in and its crop.
type DrawnPlant = PlantPoint & { readonly areaId: string; readonly crop: CropIdentity };

/** The turns an area starts with when the catalogue has none for its crop. */
export const DEFAULT_SUCCESSION_TURNS = 3;

const successionFields: FieldsOf<Succession> = { turns: true, intervalDays: true, turned: true };

export const validTurns = (turns: number): boolean =>
  Number.isSafeInteger(turns) && turns >= MIN_SUCCESSION_TURNS && turns <= MAX_SUCCESSION_TURNS;

export const validInterval = (days: number | undefined): boolean =>
  days === undefined || (Number.isSafeInteger(days) && days >= 1 && days <= MAX_SUCCESSION_DAYS);

/** Whether an area's turns, when it has them, can be saved. */
export const validSuccession = (succession: Succession | undefined): boolean =>
  succession === undefined || isSuccession(succession);

/** Whether `value`, as it is read, is the turns of an area: its fields and no other, each within its limits. */
export function isSuccession(value: unknown): value is Succession {
  if (!isObject(value) || !hasOnlyFields(value, successionFields)) return false;
  const { turns, intervalDays, turned } = value;
  return (
    typeof turns === 'number' &&
    validTurns(turns) &&
    (intervalDays === undefined || (typeof intervalDays === 'number' && validInterval(intervalDays))) &&
    (turned === undefined || turned === true)
  );
}

/**
 * The plants an area puts in at each turn, all its crops together; none for an area planted at once.
 * `points` are the plants of a drawing, of which the area's own are counted: the one place that
 * picks them, for the numbers on the drawing and the lines that say the shares. Each crop is shared
 * out on its own, so every turn of a mixture has its crops.
 */
export function areaTurns<Point extends DrawnPlant>(
  points: readonly Point[],
  area: StaggeredArea & Pick<PatternRowArea, 'id'>,
): Point[][] {
  const { succession } = area;
  if (!succession || !validTurns(succession.turns)) return [];
  const own = points.filter(({ areaId }) => areaId === area.id);
  const turns: Point[][] = [];
  const crops = new Set(own.map(({ crop }) => cropSelectionKey(crop)));
  for (const key of crops) {
    const plants = own.filter(({ crop }) => cropSelectionKey(crop) === key);
    plantsByTurn(plants, area, succession.turns).forEach((part, turn) => {
      turns[turn] = [...(turns[turn] ?? []), ...part];
    });
  }
  return turns;
}

/** How the plants of an area, among those of a drawing, are shared out among its turns. */
export function turnShares(
  points: readonly DrawnPlant[],
  area: StaggeredArea & Pick<PatternRowArea, 'id'>,
): TurnShares {
  const turns = areaTurns(points, area);
  return {
    count: turns.reduce((sum, plants) => sum + plants.length, 0),
    turns: turns.length,
    parts: turns.map((plants) => plants.length).join(', '),
  };
}

/** Whether some area of a document is planted a part at a time. */
export const plantedInTurns = ({ beds }: { readonly beds: readonly Bed[] }): boolean =>
  beds.some(({ areaPlan }) => areaPlan?.areas.some((area) => area.kind === 'rows' && !!area.succession));

/**
 * The document with each row area planted in the turns `turns` has for it, by area id: the
 * recorded garden as Actual state draws it, never as it is saved. An area of another kind, and one
 * `turns` does not name, stays as it is; so do a bed and a document that nothing changes in, which
 * come back as the same objects.
 */
export function withGardenTurns<Garden extends { readonly beds: readonly Bed[] }>(
  garden: Garden,
  turns: GardenTurns,
): Garden {
  const beds = garden.beds.map((bed) => bedInTurns(bed, turns));
  return beds.some((bed, index) => bed !== garden.beds[index]) ? { ...garden, beds } : garden;
}

/** The turns laid the other way across the area: rows become columns. */
export function withTurnsTurned({ turned, ...turns }: Partial<Succession>): Partial<Succession> {
  return turned ? turns : { ...turns, turned: true };
}

/**
 * The plants of each turn: equal parts, the first turns taking one more when they do not divide. The turns
 * follow each other along the longer side of the area, or the shorter once turned, so plants of one age
 * stand together. There are never more turns than plants.
 */
export function plantsByTurn<Point extends PlantPoint>(
  points: readonly Point[],
  { widthCm, lengthCm, succession }: StaggeredArea,
  turns: number,
): Point[][] {
  const count = Math.min(turns, points.length);
  const along = widthCm > lengthCm !== !!succession?.turned;
  const ordered = [...points].sort((a, b) => (along ? a.xCm - b.xCm || a.yCm - b.yCm : a.yCm - b.yCm || a.xCm - b.xCm));
  const share = Math.floor(ordered.length / count),
    extra = ordered.length % count;
  return Array.from({ length: count }, (_, turn) => {
    const start = turn * share + Math.min(turn, extra);
    return ordered.slice(start, start + share + (turn < extra ? 1 : 0));
  });
}

// A bed whose row areas named in `turns` are planted in them; the bed itself when none is.
function bedInTurns(bed: Bed, turns: GardenTurns): Bed {
  const plan = bed.areaPlan;
  if (!plan) return bed;
  const areas = plan.areas.map((area) =>
    area.kind === 'rows' && Object.hasOwn(turns, area.id) ? { ...area, succession: turns[area.id] } : area,
  );
  return areas.some((area, index) => area !== plan.areas[index]) ? { ...bed, areaPlan: { ...plan, areas } } : bed;
}
