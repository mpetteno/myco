/*
 * The crops that stand in the garden as last recorded, area by area, for the care they ask for:
 * each crop of a row area that has a living plant, and what an area is sown broadcast with. A
 * green manure asks for none. Each comes with the day it was last planted there and how, when a
 * planting or a transplant that is done says: its own cultivar's day, else its crop's. And with
 * whether its area has mulch, or is given some by a mulch on the calendar, for the advice on
 * mulching it.
 * See docs/activities.md, "Care after planting".
 */

import type { Activity, ActivityType } from '@/domain/activities/activities';
import { plantedCropKey } from '@/domain/activities/plantedCrops';
import type { PlantedCrop } from '@/domain/activities/plantedCrops';
import { areaKey } from '@/domain/layout/areaPlan';
import type { PlanArea } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import { cropSelectionKey, selectionCropId } from '@/domain/layout/cropSnapshot';
import type { CropSnapshot } from '@/domain/layout/cropSnapshot';
import { previewPlan } from '@/domain/layout/planPreview';
import type { PlanPreview } from '@/domain/layout/planPreview';

/** An area as care names it: with its number in its bed. */
export type CareArea = { readonly id: string; readonly name: string; readonly number: number };

/** One crop that stands in one area of a bed. */
export type StandingCrop = {
  readonly bed: Pick<Bed, 'id' | 'name'>;
  readonly area: CareArea;
  readonly crop: CropSnapshot;
  /** The day it was last planted there; none when no planting that is done says. */
  readonly planted?: string;
  /** How it was planted that day: put in as a plant, or sown where it grows. */
  readonly method?: PlantingWay;
  /** Whether its area has a layer of mulch, or a mulch on the calendar lays one there. */
  readonly mulched: boolean;
};

// The ways a crop comes to stand in its area: put in as a plant, or sown where it grows.
const plantingWays = ['transplant', 'direct_sowing'] as const;

/** How a crop came to stand in its area. */
export type PlantingWay = (typeof plantingWays)[number];

/** The crops that grow in one area of a bed, with the area's number in the bed. */
export type AreaCrops = { readonly area: PlanArea; readonly number: number; readonly crops: readonly CropSnapshot[] };

// The latest planting of each crop choice, and of each crop, in each area.
type Plantings = ReadonlyMap<string, { readonly day: string; readonly method: PlantingWay }>;

/** The crops that stand in `beds`, each with the day `activities` say it was last planted. */
export function standingCrops(beds: readonly Bed[], activities: readonly Activity[]): StandingCrop[] {
  const plantings = plantingsOf(activities);
  const toMulch = new Set(
    activities.flatMap(({ status, mulched = [] }) => (status === 'planned' ? mulched.map(areaKey) : [])),
  );
  return beds.flatMap((bed) =>
    cropsByArea(bed).flatMap(({ area, number, crops }) => {
      const place = { bedId: bed.id, areaId: area.id };
      return crops.map((crop) => {
        const planted = { ...place, cropKey: cropSelectionKey(crop) };
        const planting = plantings.get(plantedCropKey(planted)) ?? plantings.get(anyCultivarKey(planted));
        return {
          bed: { id: bed.id, name: bed.name },
          area: { id: area.id, name: area.name, number },
          crop,
          planted: planting?.day,
          method: planting?.method,
          mulched: area.mulch.length > 0 || toMulch.has(areaKey(place)),
        };
      });
    }),
  );
}

/** How work that plants puts its crops in: a transplant as plants, any other work sown where they grow. */
export const plantingWayOf = (type: ActivityType): PlantingWay =>
  type === 'transplant' ? 'transplant' : 'direct_sowing';

/** The crops that grow in each area of a bed as it is drawn, in the order of its areas. */
export function cropsByArea(bed: Bed): AreaCrops[] {
  const preview = previewPlan(bed.areaPlan, bed);
  return (bed.areaPlan?.areas ?? []).map((area, index) => ({ area, number: index + 1, crops: cropsOf(area, preview) }));
}

// The crop choices of an area that grow for a crop, each once: those of its rows with a living plant, or its seed.
function cropsOf(area: PlanArea, preview: PlanPreview): CropSnapshot[] {
  if (area.purpose !== 'crop' || area.kind === 'unplanted') return [];
  const crops =
    area.kind === 'rows'
      ? (preview.areas.get(area.id)?.components ?? []).filter(({ plants }) => plants > 0).map(({ crop }) => crop)
      : sownCrops(area.sowing);
  const seen = new Set<string>();
  return crops.filter((crop) => {
    const key = cropSelectionKey(crop);
    return !seen.has(key) && !!seen.add(key);
  });
}

function sownCrops(sowing: Extract<PlanArea, { kind: 'broadcast' }>['sowing']): CropSnapshot[] {
  return sowing.kind === 'crop' ? [sowing.crop] : sowing.mixture.components.map(({ crop }) => crop);
}

function plantingsOf(activities: readonly Activity[]): Plantings {
  const plantings = new Map<string, { day: string; method: PlantingWay }>();
  for (const { status, completedDate: day, planted, activityType } of activities) {
    if (status !== 'completed' || !day) continue;
    const method = plantingWayOf(activityType);
    // Each planting counts for its crop choice, and for its crop whatever the cultivar.
    const keys = (planted ?? []).flatMap((crop) => [plantedCropKey(crop), anyCultivarKey(crop)]);
    for (const key of keys) if ((plantings.get(key)?.day ?? '') < day) plantings.set(key, { day, method });
  }
  return plantings;
}

// The key of a crop put in an area whatever its cultivar: that of the crop chosen with none.
const anyCultivarKey = (planted: PlantedCrop): string =>
  plantedCropKey({ ...planted, cropKey: cropSelectionKey({ id: selectionCropId(planted.cropKey) }) });
