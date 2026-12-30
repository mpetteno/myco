/*
 * Different crops of one family that stand close together in a bed, which share pests and
 * diseases: a caution, never a block. The distance is between the ground of the two crops, and
 * a pair the catalogue calls good companions is left out. Two areas of the same crop are one
 * planting, not relatives, and a green manure takes no part: it is cut before what comes next.
 * See docs/suggestions.md, "Crops of the same family".
 */

import { companionAdvice } from '@/domain/catalogue/catalogue';
import type { CompanionRule, PlantCatalogue } from '@/domain/catalogue/catalogue';
import { mixedPattern } from '@/domain/layout/areaPlan';
import type { AreaPlan, PlanArea } from '@/domain/layout/areaPlan';
import type { CropIdentity, CropSnapshot } from '@/domain/layout/cropSnapshot';
import type { SizeCm } from '@/domain/layout/garden';
import type { RectCm } from '@/domain/layout/geometry';
import { distanceCm } from '@/domain/layout/geometry';
import { previewPlan } from '@/domain/layout/planPreview';
import type { AreaPreview } from '@/domain/layout/planPreview';
import { plantedPatternComponents } from '@/domain/layout/rowPattern';

import { areaCrops } from './groundHistory';

/** How close two crops of one family are too close, up to and including it. */
export const RELATIVES_DISTANCE_CM = 200;

/** A crop of a plan and the ground it takes, in bed coordinates. */
export type CropGround = {
  readonly crop: CropSnapshot;
  readonly areaId: string;
  /** The pattern entry, in an area that mixes crops. */
  readonly componentId?: string;
  readonly region: RectCm;
};

/** The crops of one family that have another crop of it too close, each once and without its cultivar. */
export type FamilyRelatives = { readonly family: CropSnapshot; readonly crops: readonly CropIdentity[] };

/**
 * Every crop of a plan with its ground: the whole area, or its own rows and sections where crops
 * are mixed. The areas of green manure are left out.
 */
export function cropGround(plan: AreaPlan, bed: SizeCm): CropGround[] {
  const preview = previewPlan(plan, bed);
  return plan.areas
    .filter((area) => area.purpose === 'crop')
    .flatMap((area) => areaGround(area, preview.areas.get(area.id)));
}

/** The crops of the ground given that are relatives of `crop` and too close to where it grows. */
export function nearRelatives(
  crop: CropSnapshot,
  target: readonly RectCm[],
  { ground, rules }: { ground: readonly CropGround[]; rules: readonly CompanionRule[] },
): CropIdentity[] {
  return cropsOnce(
    ground
      .filter(
        (other) =>
          related(crop, other.crop, rules) &&
          target.some((region) => distanceCm(region, other.region) <= RELATIVES_DISTANCE_CM),
      )
      .map((other) => other.crop),
  );
}

/** The crops of a bed that stand too close to a relative, by family, in the order of the areas. */
export function bedRelatives(plan: AreaPlan, bed: SizeCm, { rules }: Pick<PlantCatalogue, 'rules'>): FamilyRelatives[] {
  const ground = cropGround(plan, bed);
  const families = new Map<string, CropSnapshot[]>();
  for (const { crop, region } of ground) {
    if (!nearRelatives(crop, [region], { ground, rules }).length) continue;
    families.set(crop.familyId, [...(families.get(crop.familyId) ?? []), crop]);
  }
  return [...families.values()].map((crops) => ({ family: crops[0], crops: cropsOnce(crops) }));
}

function areaGround(area: PlanArea, preview: AreaPreview | undefined): CropGround[] {
  const pattern = mixedPattern(area);
  if (!pattern || area.kind !== 'rows') return areaCrops(area).map((crop) => ({ crop, areaId: area.id, region: area }));
  if (area.occupiedPlantPositions?.length === 0) return [];
  return plantedPatternComponents(pattern, area.occupiedPlantPositions)
    .filter((entry) => entry.crop.id)
    .flatMap(({ id, crop }) => {
      const own = preview?.regions.filter((region) => region.componentId === id) ?? [];
      // Rows that cannot be laid out yet count as anywhere in their area.
      return (own.length ? own : [area]).map((region) => ({ crop, areaId: area.id, componentId: id, region }));
    });
}

// Different crops of one family, unless the catalogue says they go well together.
function related(crop: CropSnapshot, other: CropSnapshot, rules: readonly CompanionRule[]): boolean {
  if (!crop.familyId || crop.familyId !== other.familyId || crop.id === other.id) return false;
  return companionAdvice(crop, other, rules).relationship !== 'companion';
}

function cropsOnce(crops: readonly CropSnapshot[]): CropIdentity[] {
  return [...new Map(crops.map(({ id, name, typeVersion }) => [id, { id, name, typeVersion }])).values()];
}
