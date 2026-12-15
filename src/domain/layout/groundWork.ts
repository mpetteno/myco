/*
 * Ground work: a product to apply or ground to prepare, kept in a draft on a bed's plan or on
 * one of its areas. Only an area can receive a product. A dose is a fixed amount or an amount
 * per m², in g, kg, mL or L; a weight and a volume never convert into one another.
 * See docs/activities.md, "Preparation, maintenance and harvest".
 */

import { productUnits, validAmount } from '@/domain/catalogue/productCatalogue';
import type { Product, ProductUnit } from '@/domain/catalogue/productCatalogue';
import { MAX_NOTES_LENGTH, MAX_TITLE_LENGTH } from '@/domain/fieldLimits';
import { CM2_PER_M2 } from '@/shared/units/area';

import type { BedAreaPlan, PlanArea } from './areaPlan';
import type { Bed, BedBounds } from './bed';

export { formatAmount, productUnits, validAmount } from '@/domain/catalogue/productCatalogue';
export type { PreparationRate, Product, ProductCategory, ProductUnit } from '@/domain/catalogue/productCatalogue';

export type Dose = { readonly amount: number; readonly unit: ProductUnit; readonly basis: 'fixed' | 'area' };

export type PreparationApplication = { readonly productId: string; readonly dose: Dose };

export type BedPreparationInput = { readonly id: string; readonly application: PreparationApplication | null };

export type WorkReason = {
  readonly key: string;
  readonly ruleId?: string;
  readonly evidenceIds: readonly string[];
  readonly signature: string;
  readonly stage: 'before' | 'at' | 'after';
  readonly minDays?: number;
  readonly maxDays?: number;
  readonly sourceUrl?: string;
};

type WorkBase = {
  readonly id: string;
  readonly title: string;
  readonly notes: string;
  readonly reason?: WorkReason;
  readonly reviewedBounds?: BedBounds;
};

export type ProductApplication = WorkBase & {
  readonly type: 'apply_product';
  readonly productId: string;
  readonly dose: Dose;
  readonly preparation?: string;
};

export type GroundPreparation = WorkBase & {
  readonly type: 'prepare_ground';
  readonly preparationFor?: string;
  readonly application?: PreparationApplication;
  readonly phase?: 'bed_preparation';
};

export type GroundWork = ProductApplication | GroundPreparation;

export type GroundWorkScope = { readonly bedId: string; readonly areaId?: string; readonly work: GroundWork };

export type WorkAnchor = { readonly taskId?: string; readonly date: string };

export type FrozenGroundWork = {
  readonly work: GroundWork;
  readonly bounds: BedBounds;
  readonly product?: Product;
  readonly total?: number;
  readonly anchor?: WorkAnchor;
  readonly planting?: unknown;
};

/** The most ground work one bed or area keeps. */
export const MAX_GROUND_WORK_ROWS = 100;

// Grams in a kilogram and millilitres in a litre.
const SMALL_UNITS_PER_LARGE = 1000;

export function groundApplication(work?: GroundWork): PreparationApplication | undefined {
  return work?.type === 'apply_product' ? work : work?.application;
}

export function validPreparationApplication(application: PreparationApplication | null | undefined): boolean {
  return (
    !!application &&
    typeof application.productId === 'string' &&
    !!application.productId &&
    !!application.dose &&
    validAmount(application.dose.amount) &&
    productUnits.includes(application.dose.unit) &&
    ['fixed', 'area'].includes(application.dose.basis)
  );
}

export function validGroundWork(rows: readonly GroundWork[] | undefined, area: boolean): boolean {
  if (rows === undefined) return true;
  if (!Array.isArray(rows) || rows.length > MAX_GROUND_WORK_ROWS) return false;
  const ids = new Set<string>();
  return rows.every((row) => {
    if (
      !row ||
      typeof row.id !== 'string' ||
      !row.id ||
      ids.has(row.id) ||
      typeof row.title !== 'string' ||
      !row.title.trim() ||
      row.title.length > MAX_TITLE_LENGTH ||
      typeof row.notes !== 'string' ||
      row.notes.length > MAX_NOTES_LENGTH
    )
      return false;
    ids.add(row.id);
    return (
      row.type === 'prepare_ground' ||
      (row.type === 'apply_product' &&
        area &&
        validPreparationApplication(row) &&
        (row.preparation === undefined ||
          (typeof row.preparation === 'string' && row.preparation.length <= MAX_NOTES_LENGTH)))
    );
  });
}

export function absoluteFootprint(bed: BedBounds, area?: BedBounds): BedBounds {
  return area
    ? { xCm: bed.xCm + area.xCm, yCm: bed.yCm + area.yCm, widthCm: area.widthCm, lengthCm: area.lengthCm }
    : { xCm: bed.xCm, yCm: bed.yCm, widthCm: bed.widthCm, lengthCm: bed.lengthCm };
}

export function doseTotal(dose: Dose, bounds: BedBounds): number {
  return dose.basis === 'fixed' ? dose.amount : (dose.amount * bounds.widthCm * bounds.lengthCm) / CM2_PER_M2;
}

export function compatibleUnits(unit: ProductUnit): readonly ProductUnit[] {
  return unit === 'g' || unit === 'kg' ? ['g', 'kg'] : ['mL', 'L'];
}

/** Between g and kg, or between mL and L. NaN when one unit is a weight and the other a volume. */
export function convertAmount(amount: number, from: ProductUnit, to: ProductUnit): number {
  if (!compatibleUnits(from).includes(to)) return NaN;
  if (from === to) return amount;
  return from === 'kg' || from === 'L' ? amount * SMALL_UNITS_PER_LARGE : amount / SMALL_UNITS_PER_LARGE;
}

export function productTotals(
  rows: readonly { productId: string; name: string; amount: number; unit: ProductUnit }[],
): { name: string; amount: number; unit: ProductUnit }[] {
  const sums = new Map<string, { name: string; amount: number; unit: ProductUnit }>();
  for (const { productId, name, amount, unit } of rows) {
    const [baseUnit] = compatibleUnits(unit);
    const key = `${productId}:${baseUnit}`;
    const baseAmount = convertAmount(amount, unit, baseUnit);
    sums.set(key, { name, amount: (sums.get(key)?.amount ?? 0) + baseAmount, unit: baseUnit });
  }
  return [...sums.values()].map((item) =>
    item.amount < SMALL_UNITS_PER_LARGE
      ? item
      : {
          ...item,
          amount: item.amount / SMALL_UNITS_PER_LARGE,
          unit: item.unit === 'g' ? ('kg' as const) : ('L' as const),
        },
  );
}

export function cloneGroundWork(rows: readonly GroundWork[] | undefined): GroundWork[] | undefined {
  if (!rows) return undefined;
  const ids = new Map(rows.map((row) => [row.id, crypto.randomUUID()]));
  return rows.map((row) => ({
    ...structuredClone(row),
    id: ids.get(row.id)!,
    ...(row.type === 'prepare_ground' && row.preparationFor && { preparationFor: ids.get(row.preparationFor) }),
  }));
}

export function draftGroundWork(beds: readonly Bed[]): GroundWorkScope[] {
  return beds.flatMap((bed) => [
    ...(bed.areaPlan?.groundWork ?? []).map((work) => ({ bedId: bed.id, work })),
    ...(bed.areaPlan?.areas ?? []).flatMap((area) =>
      (area.groundWork ?? []).map((work) => ({ bedId: bed.id, areaId: area.id, work })),
    ),
  ]);
}

export function cloneDraftGroundWork(beds: readonly Bed[]): Bed[] {
  return beds.map((bed) =>
    !bed.areaPlan
      ? bed
      : {
          ...bed,
          areaPlan: {
            ...bed.areaPlan,
            ...(bed.areaPlan.groundWork && { groundWork: cloneGroundWork(bed.areaPlan.groundWork) }),
            areas: bed.areaPlan.areas.map((area) =>
              area.groundWork ? { ...area, groundWork: cloneGroundWork(area.groundWork) } : area,
            ),
          },
        },
  );
}

export function replaceGroundWork(
  plan: BedAreaPlan,
  areaId: string | undefined,
  rows: readonly GroundWork[],
): BedAreaPlan {
  return areaId
    ? { ...plan, areas: plan.areas.map((area) => (area.id === areaId ? { ...area, groundWork: rows } : area)) }
    : { ...plan, groundWork: rows };
}

export function groundWorkRows(plan: BedAreaPlan, area?: PlanArea): readonly GroundWork[] {
  return (area ? area.groundWork : plan.groundWork) ?? [];
}
