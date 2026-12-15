/*
 * The soil amendment the planner suggests for a bed preparation: one category, chosen from crop
 * guidance, catalogue rates in grams per square metre and what the records show on that ground.
 * It reaches the checklist as an item known by its id prefix, and a checklist keeps at most one
 * suggested item. See docs/activities.md, "Preparation, maintenance and harvest".
 */

import type { GroundObservation } from '@/domain/advice/groundHistory';
import { areaPlants, groundArea, groundHistory, intersection, precedingCrops } from '@/domain/advice/groundHistory';
import { validAmount } from '@/domain/catalogue/productCatalogue';
import type { AmendmentKind, GroundCatalogue, ProductCategory } from '@/domain/catalogue/productCatalogue';
import { effectiveGuidance } from '@/domain/catalogue/referenceModel';
import type { ReferenceData } from '@/domain/catalogue/referenceModel';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { areaPlanFromBed, savedMulchPlan } from '@/domain/layout/areaPlan';
import type { PlanArea } from '@/domain/layout/areaPlan';
import type { Bed, BedBounds } from '@/domain/layout/bed';
import { absoluteFootprint, doseTotal } from '@/domain/layout/groundWork';
import type { PlantSnapshot } from '@/domain/layout/plantingPlan';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import { patternComponents } from '@/domain/layout/rowPattern';
import { compareEvents } from '@/domain/records/gardenHistory';
import type { GardenEventSnapshot } from '@/domain/records/gardenHistory';
import type { SeedbedPlant } from '@/domain/seedbed/seedbed';
import { GRAMS_PER_KG } from '@/shared/units/mass';

import type { Suggestion } from './draftActivityPlan';
import { MAX_WORK_ITEMS, MAX_WORK_ITEM_LENGTH } from './taskWork';
import type { TaskWork, WorkItem } from './taskWork';

const amendmentKinds: Record<string, AmendmentKind> = {
  fertilizer: 'fertilizer',
  manure: 'manure',
  compost: 'compost',
  'soil amendment': 'soil_amendment',
};

/** In grams per square metre. */
export const amendmentStarterRates: Record<AmendmentKind, number> = {
  fertilizer: 100,
  manure: 1200,
  compost: 1200,
  soil_amendment: 450,
};

const advicePrefix = 'bed-amendment-advice:';

const manualPrefix = 'bed-amendment-manual:';

export type AmendmentScope = {
  readonly bed: Bed;
  readonly wholeBed: boolean;
  readonly areas: readonly { readonly area: PlanArea; readonly number: number }[];
};

type AmendmentCrop = { readonly plant: SeedbedPlant; readonly transplant: boolean };

export type AmendmentTarget = {
  readonly areaId?: string;
  readonly number?: number;
  readonly bounds: BedBounds;
  readonly crops: readonly AmendmentCrop[];
};

export type AmendmentAdvice = {
  readonly id: string;
  readonly category: ProductCategory;
  readonly target: AmendmentTarget;
  readonly explicit: boolean;
  readonly abundant: boolean;
};

type AmendmentHistory = {
  readonly crops: readonly GroundObservation[];
  readonly organicCover: readonly BedBounds[];
};

// An estimate is shown to this precision, which hides the noise of the arithmetic.
const AMOUNT_SIGNIFICANT_DIGITS = 8;

/** A category without a kind is recognised by its English name. */
export function amendmentKind(category: ProductCategory): AmendmentKind | undefined {
  const name = category.name.trim().toLowerCase();
  return category.preparation_kind ?? (Object.hasOwn(amendmentKinds, name) ? amendmentKinds[name] : undefined);
}

export const hasAmendmentAdvice = (items: readonly WorkItem[]): boolean => items.some(isAdvice);

export function preparationAmendmentScope(garden: GardenDocument, activity: Suggestion): AmendmentScope | undefined {
  const bed = garden.beds.find((bed) => bed.id === activity.bedId);
  if (!bed || (activity.type !== 'prepare_ground' && activity.type !== 'layout')) return;
  const changes = (activity.changes ?? []).filter((change) => change.bed === bed.id);
  const areasChanged = new Set(
    changes
      .filter(
        (change) =>
          change.area && (change.facet === 'prepare-area' || (change.facet === 'area' && change.after != null)),
      )
      .map((change) => change.area),
  );
  const newBed = changes.some((change) => change.facet === 'bed' && change.before == null && change.after != null);
  if (activity.type === 'layout' && !newBed && !areasChanged.size) return;

  const wholeBed = !activity.areaId && (activity.type === 'prepare_ground' || newBed);
  const areas = areaPlanFromBed(bed)
    .areas.map((area, index) => ({ area, number: index + 1 }))
    .filter(({ area }) => (activity.areaId ? area.id === activity.areaId : wholeBed || areasChanged.has(area.id)));
  if (wholeBed || areas.length) return { bed, wholeBed, areas };
}

export function amendmentTargets(scope: AmendmentScope, transplants: readonly Suggestion[]): AmendmentTarget[] {
  const { bed } = scope;
  const areas = scope.areas.map(({ area, number }) => {
    const crops: AmendmentCrop[] = [];
    if (area.purpose === 'crop' && area.kind === 'rows') {
      const plants = patternComponents(area.pattern).map((entry) => entry.plant);
      crops.push(...areaPlants(area).map((plant) => ({ plant, transplant: false })));
      crops.push(
        ...plants
          .filter((plant) => area.pendingTransplantCropKeys?.includes(plantSelectionKey(plant)))
          .map((plant) => ({ plant, transplant: true })),
      );
      crops.push(...seedbedTransplants(transplants, bed.id, area.id));
    } else if (area.purpose === 'crop' && area.kind === 'broadcast' && area.sowing.kind === 'crop') {
      crops.push({ plant: area.sowing.plant, transplant: false });
    }
    return { areaId: area.id, number, bounds: absoluteFootprint(bed, area), crops: uniqueCrops(crops) };
  });
  if (!scope.wholeBed) return areas;
  const crops =
    areas.length && areas.every((area) => area.crops.length) ? uniqueCrops(areas.flatMap((area) => area.crops)) : [];
  return [{ bounds: absoluteFootprint(bed), crops }, ...areas];
}

export function amendmentHistory(events: readonly GardenEventSnapshot[], through: string): AmendmentHistory {
  const recorded = events.filter((event) => event.status !== 'planned' && event.date <= through).sort(compareEvents);
  const latest = recorded.at(-1);
  const organicCover = (latest?.document.beds ?? []).flatMap((bed) =>
    (savedMulchPlan(bed)?.areas ?? [])
      .filter((area) =>
        area.layers.some(
          ({ material }) =>
            material.role === 'green_manure_cuttings' ||
            ['compost', 'green manure cuttings'].includes(material.name.trim().toLowerCase()),
        ),
      )
      .map((area) => absoluteFootprint(bed, area)),
  );
  return { crops: groundHistory(recorded, through), organicCover };
}

export const priorAmendmentCrops = (history: AmendmentHistory | undefined, target: AmendmentTarget): PlantSnapshot[] =>
  history ? precedingCrops(history.crops, target.bounds).crops.map(({ observation }) => observation.plant) : [];

export function amendmentAdvice(
  targets: readonly AmendmentTarget[],
  catalogue: GroundCatalogue,
  references: ReferenceData | null,
  history?: AmendmentHistory,
): AmendmentAdvice | undefined {
  const categories = catalogue.categories.filter(amendmentKind);
  const candidates = targets.flatMap((target) => {
    if (!target.crops.length) return [];
    const guidance = target.crops.map(({ plant }) => {
      const care = references && effectiveGuidance(references, plant.id, plant.cultivarId);
      return {
        care,
        categories: new Set(
          catalogue.rates
            .filter(
              (rate) =>
                rate.category_id &&
                rate.plant_type_id === plant.id &&
                (rate.cultivar_id === null || rate.cultivar_id === plant.cultivarId),
            )
            .map((rate) => rate.category_id),
        ),
      };
    });
    const abundant = guidance.every(({ care }) => care?.organic_feed_level === 'abundant');
    const organic =
      guidance.every(({ care }) => ['medium', 'abundant'].includes(String(care?.organic_feed_level))) &&
      !history?.organicCover.some((bounds) => intersection(target.bounds, bounds));
    return categories.flatMap((category) => {
      const explicit = guidance.every(({ care, categories }) =>
        care?.preparation_category_id ? care.preparation_category_id === category.id : categories.has(category.id),
      );
      if (!explicit && !(organic && amendmentKind(category) === 'compost')) return [];
      const { xCm, yCm, widthCm, lengthCm } = target.bounds;
      const id = `${advicePrefix}${category.id}:${[xCm, yCm, widthCm, lengthCm].join(',')}`;
      return [{ id, category, target, explicit, abundant }];
    });
  });
  return candidates.sort(
    (a, b) =>
      Number(b.explicit) - Number(a.explicit) ||
      Number(b.abundant) - Number(a.abundant) ||
      groundArea(b.target.bounds) - groundArea(a.target.bounds) ||
      (a.target.number ?? 0) - (b.target.number ?? 0) ||
      a.category.id.localeCompare(b.category.id),
  )[0];
}

export function amendmentRate(category: ProductCategory | undefined): number | undefined {
  if (category?.rate_unit !== 'g' && category?.rate_unit !== 'kg') return;
  const grams = Number(category.rate_amount) * (category.rate_unit === 'kg' ? GRAMS_PER_KG : 1);
  return validAmount(grams) ? grams : undefined;
}

export function estimatedAmendmentGrams(rate: number | undefined, bounds: BedBounds): number | undefined {
  if (rate === undefined) return;
  const amount = doseTotal({ basis: 'area', unit: 'g', amount: rate }, bounds);
  return validAmount(amount) ? Number(amount.toPrecision(AMOUNT_SIGNIFICANT_DIGITS)) : undefined;
}

/** A suggested item takes the place of the one already listed. A full checklist is returned unchanged. */
export function addAmendmentTodo(items: readonly WorkItem[], text: string, adviceId?: string): readonly WorkItem[] {
  if (items.some((item) => item.id === adviceId)) return items;
  const remaining = adviceId ? items.filter((item) => !isAdvice(item)) : items;
  if (remaining.length >= MAX_WORK_ITEMS) return items;
  return [
    ...remaining,
    { id: adviceId ?? `${manualPrefix}${crypto.randomUUID()}`, text: text.slice(0, MAX_WORK_ITEM_LENGTH), done: false },
  ];
}

export function retainAmendmentTodos(work: TaskWork, previous: readonly WorkItem[]): TaskWork {
  const amendments = previous.filter(isAmendment);
  return { ...work, workItems: [...work.workItems.slice(0, MAX_WORK_ITEMS - amendments.length), ...amendments] };
}

export function amendmentTodoAvailable(items: readonly WorkItem[], adviceId?: string): boolean {
  return (adviceId ? items.filter((item) => !isAdvice(item)).length : items.length) < MAX_WORK_ITEMS;
}

const isAdvice = (item: WorkItem) => item.id.startsWith(advicePrefix);

const isAmendment = (item: WorkItem) => isAdvice(item) || item.id.startsWith(manualPrefix);

function uniqueCrops(crops: readonly AmendmentCrop[]) {
  const unique = new Map<string, AmendmentCrop>();
  for (const crop of crops) {
    if (!crop.plant.id) continue;
    const key = plantSelectionKey(crop.plant);
    if (!unique.has(key) || crop.transplant) unique.set(key, crop);
  }
  return [...unique.values()];
}

// The crops the seedbed transplants send to this area.
function seedbedTransplants(transplants: readonly Suggestion[], bedId: string, areaId: string): AmendmentCrop[] {
  return transplants.flatMap((activity) =>
    (activity.seedbedPlan ?? [])
      .filter(({ sources }) => sources.some((source) => source.bedId === bedId && source.areaId === areaId))
      .map(({ plant }) => ({ plant, transplant: true })),
  );
}
