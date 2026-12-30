/*
 * The materials spread to feed the ground, as an activity keeps them: how much of each, on which
 * areas and on what ground. The planner names areas; the database adds their numbers and their
 * ground. See docs/activities.md, "Base dressing".
 */

import type { AmendmentMaterial } from '@/domain/catalogue/baseDressing';
import { amendmentKinds, validAmount } from '@/domain/catalogue/productCatalogue';
import type { AmendmentKind } from '@/domain/catalogue/productCatalogue';
import type { RectCm } from '@/domain/layout/geometry';
import { isObject } from '@/shared/types/isObject';
import { isOneOf } from '@/shared/types/isOneOf';

import type { ActivityDetails } from './activities';

/** The most materials one activity spreads. */
export const MAX_AMENDMENT_LINES = 50;

/** The most of one material, and the largest full dose for a square metre, in grams. */
export const MAX_AMENDMENT_GRAMS = 100_000_000;

// What a line's id keeps of its first area's, so that it stays within the length of an id.
const LINE_AREA_LENGTH = 80;

/** An area as an activity names it: with the number it has in its bed. */
export type NumberedArea = { readonly id: string; readonly number: number };

type AmendmentLine = {
  readonly id: string;
  readonly kind: AmendmentKind;
  /** The material as it was named when it was chosen. */
  readonly name: string;
  readonly categoryId?: string;
  readonly productId?: string;
  readonly grams: number;
  /** What feeds a demanding crop with this material alone, in grams per square metre; none for one that feeds no crop. */
  readonly fullDose?: number;
};

/** A material to spread as the planner writes it. No area is the whole bed. */
export type AmendmentToSpread = AmendmentLine & { readonly areaIds: readonly string[] };

/** A material of the catalogue as a line names it: with its name in the reader's language. */
export type NamedMaterial = Pick<AmendmentMaterial, 'kind' | 'category' | 'product' | 'fullDose'> & {
  readonly name: string;
};

/** What the gardener changed in the materials of a planned activity: the choice for each area, and the lines once edited. */
export type AmendmentEdits = {
  readonly choices?: Readonly<Record<string, string>>;
  readonly lines?: readonly AmendmentToSpread[];
};

/** A material of an activity, with its areas as they were numbered and the ground it covers, in garden coordinates. */
export type SpreadAmendment = AmendmentLine & {
  readonly areas: readonly NumberedArea[];
  readonly ground: readonly RectCm[];
};

/** Whether an activity keeps this much of a material, in grams: above zero, up to the most. */
export const validAmendmentGrams = (grams: number): boolean => validAmount(grams) && grams <= MAX_AMENDMENT_GRAMS;

/**
 * The line that spreads `grams` of a material of the catalogue on areas of a bed; no area is the
 * whole bed. A line added by hand comes with an `id` of its own. One worked out from advice has
 * at least one area and takes the id that names the first of them and what the material is, a
 * kind as a category or as a product: the same advice worked out again is the same line.
 */
export function materialLine(
  material: NamedMaterial,
  grams: number,
  areaIds: readonly string[],
  id = advisedLineId(material, areaIds),
): AmendmentToSpread {
  return {
    id,
    kind: material.kind,
    name: material.name,
    categoryId: material.category.id,
    productId: material.product?.id,
    grams,
    fullDose: material.fullDose,
    areaIds,
  };
}

/** Materials to spread as an activity shows them before the database places them: with the numbers of their areas. */
export function numberedAmendments(
  lines: readonly AmendmentToSpread[] | undefined,
  areas: readonly NumberedArea[],
): SpreadAmendment[] | undefined {
  return lines?.map(({ areaIds, ...line }) => ({
    ...line,
    areas: areas.filter((area) => areaIds.includes(area.id)),
    ground: [],
  }));
}

/** The materials of an activity as they are planned or sent again. */
export function amendmentsToSpread(lines: readonly SpreadAmendment[] = []): AmendmentToSpread[] {
  return lines.map(({ areas, ground: _ground, ...line }) => ({ ...line, areaIds: areas.map((area) => area.id) }));
}

/** Whether work can spread materials on the ground: a preparation or care, on a bed. */
export const feedsGround = ({ activityType, bedId }: Pick<ActivityDetails, 'activityType' | 'bedId'>): boolean =>
  !!bedId && (activityType === 'layout' || activityType === 'care');

/** Whether a stored value is a list of an activity's materials. The database checks every amount. */
export function validSpreadAmendments(value: unknown): value is readonly SpreadAmendment[] {
  return (
    Array.isArray(value) &&
    value.every(
      (line) =>
        isObject(line) &&
        typeof line.id === 'string' &&
        isOneOf(amendmentKinds, line.kind) &&
        typeof line.name === 'string' &&
        typeof line.grams === 'number' &&
        (line.fullDose === undefined || typeof line.fullDose === 'number') &&
        Array.isArray(line.areas) &&
        Array.isArray(line.ground),
    )
  );
}

// The id of a line worked out from advice, which has an area.
function advisedLineId(material: NamedMaterial, areaIds: readonly string[]): string {
  return `${areaIds[0].slice(0, LINE_AREA_LENGTH)}:${material.kind}:${material.product ? 'product' : 'category'}`;
}
