import type { DateRange } from '@/domain/advice/activityTiming';
import type { GroundCatalogue } from '@/domain/catalogue/productCatalogue';
import { effectiveGuidance } from '@/domain/catalogue/referenceModel';
import type { ReferenceData } from '@/domain/catalogue/referenceModel';
import type { BedBounds } from '@/domain/layout/bed';
import { convertAmount, compatibleUnits, doseTotal, validAmount } from '@/domain/layout/groundWork';
import type {
  Dose,
  PreparationApplication,
  PreparationRate,
  Product,
  ProductCategory,
  ProductUnit,
} from '@/domain/layout/groundWork';
import type { PlantSnapshot } from '@/domain/layout/plantingPlan';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import type { Translator } from '@/shared/i18n/i18n';

import { shiftDay } from './gardenTimeline';
import type { WorkItem } from './taskWork';

/** The ground is prepared ten to fifteen days before planting. */
const PREPARATION_SHORTEST_LEAD_DAYS = 10;
const PREPARATION_LATEST_LEAD_DAYS = 15;
/** How many rounding steps apart two doses may be and still count as the same after a unit change. */
const DOSE_ROUNDING_STEPS = 4;

export type PreparationSelection = { tillOnly?: boolean; productId?: string; amount?: string; unit?: ProductUnit };

export const uniqueCrops = (plants: PlantSnapshot[]): PlantSnapshot[] => [
  ...new Map(plants.filter((plant) => plant.id).map((plant) => [plantSelectionKey(plant), plant])).values(),
];

export function preparationChecklist(t: Translator, applyProduct: boolean): WorkItem[] {
  const till = { id: 'till', text: t('phase.till'), done: false };
  return applyProduct ? [till, { id: 'feed', text: t('phase.feed'), done: false }] : [till];
}

export function preparationRate(
  plant: PlantSnapshot,
  product: Product,
  category: ProductCategory | undefined,
  rates: PreparationRate[],
): Dose | undefined {
  const matching = rates.filter(
    (rate) =>
      rate.plant_type_id === plant.id && (rate.product_id === product.id || rate.category_id === product.category_id),
  );
  function forCultivar(cultivarId: string | null) {
    return (
      matching.find((rate) => rate.cultivar_id === cultivarId && rate.product_id === product.id) ??
      matching.find((rate) => rate.cultivar_id === cultivarId && rate.category_id === product.category_id)
    );
  }
  const rate =
    (plant.cultivarId ? forCultivar(plant.cultivarId) : undefined) ??
    forCultivar(null) ??
    (product.rate_amount != null ? product : category);
  return rate?.rate_amount != null && rate.rate_unit && validAmount(rate.rate_amount)
    ? { basis: 'area', amount: rate.rate_amount, unit: rate.rate_unit }
    : undefined;
}

export function sharedPreparationRate(doses: (Dose | undefined)[]): Dose | undefined {
  const first = doses[0];
  return first &&
    doses.every(
      (dose) =>
        dose &&
        compatibleUnits(first.unit).includes(dose.unit) &&
        Math.abs(convertAmount(dose.amount, dose.unit, first.unit) - first.amount) <=
          Number.EPSILON * Math.abs(first.amount) * DOSE_ROUNDING_STEPS,
    )
    ? first
    : undefined;
}

export function productRates(
  plants: PlantSnapshot[],
  catalogue: GroundCatalogue | undefined,
  productId?: string,
): { plant: PlantSnapshot; dose: Dose | undefined }[] {
  const product = catalogue?.products.find((item) => item.id === productId);
  const category = catalogue?.categories.find((item) => item.id === product?.category_id);
  return product && catalogue
    ? uniqueCrops(plants).map((plant) => ({ plant, dose: preparationRate(plant, product, category, catalogue.rates) }))
    : [];
}

export function preparationDose(
  plants: PlantSnapshot[],
  catalogue: GroundCatalogue | undefined,
  selection?: PreparationSelection,
): PreparationApplication | undefined {
  if (selection?.tillOnly || !selection?.productId) return undefined;
  const dose: Dose | undefined =
    selection.amount === undefined
      ? sharedPreparationRate(productRates(plants, catalogue, selection.productId).map((row) => row.dose))
      : { basis: 'fixed', amount: Number(selection.amount), unit: selection.unit ?? 'g' };
  if (dose && validAmount(dose.amount)) return { productId: selection.productId, dose };
}

export function preferredPreparationCategory(
  plants: PlantSnapshot[],
  references: ReferenceData | null,
): string | undefined {
  if (!references || !plants.length) return undefined;
  const categories = plants.map(
    (plant) => effectiveGuidance(references, plant.id, plant.cultivarId).preparation_category_id,
  );
  return typeof categories[0] === 'string' && categories.every((id) => id === categories[0])
    ? categories[0]
    : undefined;
}

/** The water one crop of an area wants at each watering, from the reference data. */
export type CropIrrigation = {
  plant: PlantSnapshot;
  /** Litres per square metre; undefined when the reference data gives no usable amount. */
  rate: number | undefined;
  notes: string;
  /** The guidance entry the notes come from. */
  notesSourceId: string | undefined;
  reduceBeforeHarvest: boolean;
  stopBeforeHarvest: boolean;
};
/** The watering of an area: one line per crop, and one amount for the area when the crops agree. */
export type AreaIrrigation = {
  crops: CropIrrigation[];
  /** The rate every crop shares, in litres per square metre; undefined when they differ. */
  sharedRate: number | undefined;
  /** Litres for the whole area at the shared rate. */
  total: number | undefined;
};
export function irrigationForArea(
  plants: PlantSnapshot[],
  references: ReferenceData,
  bounds: BedBounds,
): AreaIrrigation {
  const crops = uniqueCrops(plants).map((plant) => {
    const guidance = effectiveGuidance(references, plant.id, plant.cultivarId);
    const rate = Number(guidance.irrigation_l_m2_per_watering);
    const notesEntries = references.plant_guidance.filter(
      (row) => row.plant_type_id === plant.id && row.watering_notes != null,
    );
    const notesSourceId = (
      notesEntries.find((row) => plant.cultivarId && row.cultivar_id === plant.cultivarId) ??
      notesEntries.find((row) => !row.cultivar_id)
    )?.id;
    return {
      plant,
      rate: validAmount(rate) ? rate : undefined,
      notes: String(guidance.watering_notes ?? ''),
      notesSourceId: typeof notesSourceId === 'string' ? notesSourceId : undefined,
      reduceBeforeHarvest: guidance.reduce_water_before_harvest === true,
      stopBeforeHarvest: guidance.stop_water_before_harvest === true,
    };
  });
  const first = crops[0]?.rate;
  const sharedRate = first !== undefined && crops.every((crop) => crop.rate === first) ? first : undefined;
  return {
    crops,
    sharedRate,
    total: sharedRate === undefined ? undefined : doseTotal({ basis: 'area', amount: sharedRate, unit: 'L' }, bounds),
  };
}

export function preparationWindows(planting: readonly DateRange[], today?: string): DateRange[] {
  const windows: DateRange[] = [];
  for (const range of planting) {
    const earliest = shiftDay(range.start, -PREPARATION_LATEST_LEAD_DAYS),
      end = shiftDay(range.end, -PREPARATION_SHORTEST_LEAD_DAYS);
    if (!earliest || !end || (today && end < today)) continue;
    const start = today && today > earliest ? today : earliest;
    const last = windows.at(-1);
    if (last && start <= (shiftDay(last.end, 1) ?? last.end)) last.end = end > last.end ? end : last.end;
    else windows.push({ start, end });
  }
  return windows;
}

export function compatiblePlantingWindows(planting: readonly DateRange[], preparation: string): DateRange[] {
  const start = shiftDay(preparation, PREPARATION_SHORTEST_LEAD_DAYS),
    end = shiftDay(preparation, PREPARATION_LATEST_LEAD_DAYS);
  if (!start || !end) return [];
  return planting.flatMap((range) =>
    range.end >= start && range.start <= end
      ? [
          {
            start: range.start > start ? range.start : start,
            end: range.end < end ? range.end : end,
          },
        ]
      : [],
  );
}
