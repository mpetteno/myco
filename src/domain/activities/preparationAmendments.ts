/*
 * The soil amendment the planner suggests for a bed preparation: one category, chosen from crop
 * guidance, catalogue rates in grams per square metre and what the records show on that ground.
 * It reaches the checklist as an item known by its id prefix, and a checklist keeps at most one
 * suggested item. See docs/activities.md, "Preparation, maintenance and harvest".
 */

import type { GroundObservation } from '@/domain/advice/groundHistory';
import { areaCrops, groundHistory, precedingCrops } from '@/domain/advice/groundHistory';
import { effectiveGuidance } from '@/domain/catalogue/cropGuidance';
import type { MulchRole } from '@/domain/catalogue/mulchCatalogue';
import { validAmount } from '@/domain/catalogue/productCatalogue';
import type { AmendmentKind, ProductCatalogue, ProductCategory } from '@/domain/catalogue/productCatalogue';
import type { ReferenceTablesWithCrops } from '@/domain/catalogue/referenceTables';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { areaPlanFromBed, mulchedAreas } from '@/domain/layout/areaPlan';
import type { PlanArea } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import type { CropSnapshot } from '@/domain/layout/cropSnapshot';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import type { RectCm } from '@/domain/layout/geometry';
import { areaCm2, intersect } from '@/domain/layout/geometry';
import { absoluteFootprint, doseTotal } from '@/domain/layout/groundWork';
import { compareRecords } from '@/domain/records/records';
import type { RecordWithScene } from '@/domain/records/records';
import type { SeedbedCrop } from '@/domain/seedbed/seedbed';
import { GRAMS_PER_KG } from '@/shared/units/mass';

import type { ActivityProposal } from './activityProposals';
import { MAX_WORK_ITEMS, MAX_WORK_ITEM_LENGTH } from './activityWork';
import type { ActivityWork, WorkItem } from './activityWork';

/** In grams per square metre. */
export const amendmentStarterRates: Record<AmendmentKind, number> = {
  fertilizer: 100,
  manure: 1200,
  compost: 1200,
  soil_amendment: 450,
};

// The materials that leave organic matter on the ground, known by their role, whatever their names.
const organicCoverRoles: readonly MulchRole[] = ['compost', 'green_manure_cuttings'];

const advicePrefix = 'bed-amendment-advice:';

const manualPrefix = 'bed-amendment-manual:';

export type AmendmentScope = {
  readonly bed: Bed;
  readonly wholeBed: boolean;
  readonly areas: readonly { readonly area: PlanArea; readonly number: number }[];
};

type AmendmentCrop = { readonly crop: SeedbedCrop; readonly transplant: boolean };

export type AmendmentTarget = {
  readonly areaId?: string;
  readonly number?: number;
  readonly bounds: RectCm;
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
  readonly organicCover: readonly RectCm[];
};

// An estimate is shown to this precision, which hides the noise of the arithmetic.
const AMOUNT_SIGNIFICANT_DIGITS = 8;

/** The kind a category is marked with; a category without one is no amendment, whatever its name. */
export const amendmentKind = (category: ProductCategory): AmendmentKind | undefined =>
  category.preparation_kind ?? undefined;

export const hasAmendmentAdvice = (items: readonly WorkItem[]): boolean => items.some(isAdvice);

export function preparationAmendmentScope(
  garden: GardenDocument,
  activity: ActivityProposal,
): AmendmentScope | undefined {
  const bed = garden.beds.find((bed) => bed.id === activity.bedId);
  if (!bed || activity.type !== 'layout') return undefined;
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
  if (!newBed && !areasChanged.size) return undefined;

  const wholeBed = !activity.areaId && newBed;
  const areas = areaPlanFromBed(bed)
    .areas.map((area, index) => ({ area, number: index + 1 }))
    .filter(({ area }) => (activity.areaId ? area.id === activity.areaId : wholeBed || areasChanged.has(area.id)));
  return wholeBed || areas.length ? { bed, wholeBed, areas } : undefined;
}

export function amendmentTargets(scope: AmendmentScope, transplants: readonly ActivityProposal[]): AmendmentTarget[] {
  const { bed } = scope;
  const areas = scope.areas.map(({ area, number }) => {
    const crops: AmendmentCrop[] = [];
    if (area.purpose === 'crop' && area.kind === 'rows') {
      crops.push(...areaCrops(area).map((crop) => ({ crop, transplant: false })));
      crops.push(...seedbedTransplants(transplants, bed.id, area.id));
    } else if (area.purpose === 'crop' && area.kind === 'broadcast' && area.sowing.kind === 'crop') {
      crops.push({ crop: area.sowing.crop, transplant: false });
    }
    return { areaId: area.id, number, bounds: absoluteFootprint(bed, area), crops: uniqueCrops(crops) };
  });
  if (!scope.wholeBed) return areas;
  const crops =
    areas.length && areas.every((area) => area.crops.length) ? uniqueCrops(areas.flatMap((area) => area.crops)) : [];
  return [{ bounds: absoluteFootprint(bed), crops }, ...areas];
}

export function amendmentHistory(records: readonly RecordWithScene[], through: string): AmendmentHistory {
  const recorded = records
    .filter((record) => record.status !== 'planned' && record.date <= through)
    .sort(compareRecords);
  const latest = recorded.at(-1);
  const organicCover = (latest?.scene.beds ?? []).flatMap((bed) =>
    mulchedAreas(bed.areaPlan)
      .filter((area) => area.mulch.some(({ material }) => material.role && organicCoverRoles.includes(material.role)))
      .map((area) => absoluteFootprint(bed, area)),
  );
  return { crops: groundHistory(recorded, through), organicCover };
}

export const priorAmendmentCrops = (history: AmendmentHistory | undefined, target: AmendmentTarget): CropSnapshot[] =>
  history ? precedingCrops(history.crops, target.bounds).crops.map(({ observation }) => observation.crop) : [];

export function amendmentAdvice(
  targets: readonly AmendmentTarget[],
  catalogue: ProductCatalogue,
  references: ReferenceTablesWithCrops | null,
  history?: AmendmentHistory,
): AmendmentAdvice | undefined {
  const categories = catalogue.categories.filter(amendmentKind);
  const candidates = targets.flatMap((target) => {
    if (!target.crops.length) return [];
    const guidance = target.crops.map(({ crop }) => {
      const care = references && effectiveGuidance(references, crop.id, crop.cultivarId);
      return {
        care,
        categories: new Set(
          catalogue.rates
            .filter(
              (rate) =>
                rate.category_id &&
                rate.crop_id === crop.id &&
                (rate.cultivar_id === null || rate.cultivar_id === crop.cultivarId),
            )
            .map((rate) => rate.category_id),
        ),
      };
    });
    const abundant = guidance.every(({ care }) => care?.organic_feed_level === 'abundant');
    const organic =
      guidance.every(({ care }) => care?.organic_feed_level === 'medium' || care?.organic_feed_level === 'abundant') &&
      !history?.organicCover.some((bounds) => intersect(target.bounds, bounds));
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
      areaCm2(b.target.bounds) - areaCm2(a.target.bounds) ||
      (a.target.number ?? 0) - (b.target.number ?? 0) ||
      a.category.id.localeCompare(b.category.id),
  )[0];
}

export function amendmentRate(category: ProductCategory | undefined): number | undefined {
  if (category?.rate_unit !== 'g' && category?.rate_unit !== 'kg') return;
  const grams = Number(category.rate_amount) * (category.rate_unit === 'kg' ? GRAMS_PER_KG : 1);
  return validAmount(grams) ? grams : undefined;
}

export function estimatedAmendmentGrams(rate: number | undefined, bounds: RectCm): number | undefined {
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

export function retainAmendmentTodos(work: ActivityWork, previous: readonly WorkItem[]): ActivityWork {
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
    if (!crop.crop.id) continue;
    const key = cropSelectionKey(crop.crop);
    if (!unique.has(key) || crop.transplant) unique.set(key, crop);
  }
  return [...unique.values()];
}

// The crops the seedbed transplants send to this area.
function seedbedTransplants(transplants: readonly ActivityProposal[], bedId: string, areaId: string): AmendmentCrop[] {
  return transplants.flatMap((activity) =>
    (activity.seedbedLines ?? [])
      .filter(({ sources }) => sources.some((source) => source.bedId === bedId && source.areaId === areaId))
      .map(({ crop }) => ({ crop, transplant: true })),
  );
}
