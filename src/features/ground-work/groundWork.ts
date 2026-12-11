import type { Bed, BedBounds } from '../beds/bed';
import type { BedAreaPlan, PlanArea } from '../area-editor/areaPlan';

export const productUnits = ['g', 'kg', 'mL', 'L'] as const;
export type ProductUnit = typeof productUnits[number];
export type Dose = { amount: number; unit: ProductUnit; basis: 'fixed' | 'area' };
type RateFields = { rate_amount?: number | null; rate_unit?: ProductUnit | null };
export type ProductCategory = RateFields & { id: string; name: string; italian_name: string | null; version: number };
export const categoryName = (category: ProductCategory, locale: string) => locale === 'it' ? category.italian_name || category.name : category.name;
export type Product = RateFields & { id: string; name: string; category_id: string; notes: string; archived: boolean; version: number };
export type PreparationRate = {
  id: string; version: number; crop_id: string; cultivar_id: string | null;
  category_id: string | null; product_id: string | null; rate_amount: number; rate_unit: ProductUnit;
};
export type PreparationApplication = { productId: string; dose: Dose };
export type BedPreparationInput = { id: string; application: PreparationApplication | null };

export type WorkReason = {
  key: string; ruleId?: string; evidenceIds: string[]; signature: string;
  stage: 'before' | 'at' | 'after'; minDays?: number; maxDays?: number; sourceUrl?: string;
};
type WorkBase = { id: string; title: string; notes: string; reason?: WorkReason; reviewedBounds?: BedBounds };
export type ProductApplication = WorkBase & { type: 'apply_product'; productId: string; dose: Dose; preparation?: string };
export type GroundPreparation = WorkBase & { type: 'prepare_ground'; preparationFor?: string; application?: PreparationApplication; phase?: 'bed_preparation' };
export type GroundWork = ProductApplication | GroundPreparation;
export type GroundWorkScope = { bedId: string; areaId?: string; work: GroundWork };
export type WorkAnchor = { taskId?: string; date: string };
export type FrozenGroundWork = {
  work: GroundWork; bounds: BedBounds; product?: Product; total?: number; anchor?: WorkAnchor; planting?: unknown;
};

export const validAmount = (value: number) => Number.isFinite(value) && value > 0 && value <= Number.MAX_SAFE_INTEGER;
export function groundApplication(work?: GroundWork): PreparationApplication | undefined {
  return work?.type === 'apply_product' ? work : work?.application;
}

export function validPreparationApplication(application: PreparationApplication | null | undefined) {
  return !!application && typeof application.productId === 'string' && !!application.productId && !!application.dose
    && validAmount(application.dose.amount) && productUnits.includes(application.dose.unit) && ['fixed', 'area'].includes(application.dose.basis);
}

export function validGroundWork(rows: GroundWork[] | undefined, area: boolean) {
  if (rows === undefined) return true;
  if (!Array.isArray(rows) || rows.length > 100) return false;
  const ids = new Set<string>();
  return rows.every(row => {
    if (!row || typeof row.id !== 'string' || !row.id || ids.has(row.id)
      || typeof row.title !== 'string' || !row.title.trim() || row.title.length > 120
      || typeof row.notes !== 'string' || row.notes.length > 2000) return false;
    ids.add(row.id);
    return row.type === 'prepare_ground' || (row.type === 'apply_product' && area && validPreparationApplication(row)
      && (row.preparation === undefined || (typeof row.preparation === 'string' && row.preparation.length <= 2000)));
  });
}

export function absoluteFootprint(bed: BedBounds, area?: BedBounds): BedBounds {
  return area ? { xCm: bed.xCm + area.xCm, yCm: bed.yCm + area.yCm, widthCm: area.widthCm, lengthCm: area.lengthCm }
    : { xCm: bed.xCm, yCm: bed.yCm, widthCm: bed.widthCm, lengthCm: bed.lengthCm };
}

export function doseTotal(dose: Dose, bounds: BedBounds) {
  return dose.basis === 'fixed' ? dose.amount : dose.amount * bounds.widthCm * bounds.lengthCm / 10000;
}

export function formatAmount(amount: number, unit: ProductUnit, locale: string) {
  return `${amount.toLocaleString(locale, { maximumSignificantDigits: 8 })} ${unit}`;
}

export function compatibleUnits(unit: ProductUnit): readonly ProductUnit[] {
  return unit === 'g' || unit === 'kg' ? ['g', 'kg'] : ['mL', 'L'];
}

export function convertAmount(amount: number, from: ProductUnit, to: ProductUnit) {
  if (!compatibleUnits(from).includes(to)) return NaN;
  if (from === to) return amount;
  return from === 'kg' || from === 'L' ? amount * 1000 : amount / 1000;
}

export function productTotals(rows: { productId: string; name: string; amount: number; unit: ProductUnit }[]) {
  const sums = new Map<string, { name: string; amount: number; unit: ProductUnit }>();
  for (const { productId, name, amount, unit } of rows) {
    const [baseUnit] = compatibleUnits(unit);
    const key = `${productId}:${baseUnit}`;
    const baseAmount = convertAmount(amount, unit, baseUnit);
    sums.set(key, { name, amount: (sums.get(key)?.amount ?? 0) + baseAmount, unit: baseUnit });
  }
  return [...sums.values()].map(item => item.amount < 1000 ? item
    : { ...item, amount: item.amount / 1000, unit: item.unit === 'g' ? 'kg' as const : 'L' as const });
}

export function cloneGroundWork(rows: GroundWork[] | undefined) {
  if (!rows) return undefined;
  const ids = new Map(rows.map(row => [row.id, crypto.randomUUID()]));
  return rows.map(row => ({ ...structuredClone(row), id: ids.get(row.id)!,
    ...(row.type === 'prepare_ground' && row.preparationFor && { preparationFor: ids.get(row.preparationFor) }),
  }));
}

export function draftGroundWork(beds: Bed[]): GroundWorkScope[] {
  return beds.flatMap(bed => [
    ...(bed.areaPlan?.groundWork ?? []).map(work => ({ bedId: bed.id, work })),
    ...(bed.areaPlan?.areas ?? []).flatMap(area => (area.groundWork ?? []).map(work => ({ bedId: bed.id, areaId: area.id, work }))),
  ]);
}

export function cloneDraftGroundWork(beds: Bed[]) {
  return beds.map(bed => !bed.areaPlan ? bed : { ...bed, areaPlan: { ...bed.areaPlan,
    ...(bed.areaPlan.groundWork && { groundWork: cloneGroundWork(bed.areaPlan.groundWork) }),
    areas: bed.areaPlan.areas.map(area => area.groundWork ? { ...area, groundWork: cloneGroundWork(area.groundWork) } : area),
  } });
}

export function replaceGroundWork(plan: BedAreaPlan, areaId: string | undefined, rows: GroundWork[]): BedAreaPlan {
  return areaId ? { ...plan, areas: plan.areas.map(area => area.id === areaId ? { ...area, groundWork: rows } : area) }
    : { ...plan, groundWork: rows };
}

export function groundWorkRows(plan: BedAreaPlan, area?: PlanArea) {
  return (area ? area.groundWork : plan.groundWork) ?? [];
}
