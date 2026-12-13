export const productUnits = ['g', 'kg', 'mL', 'L'] as const;
export type ProductUnit = (typeof productUnits)[number];
type RateFields = { rate_amount?: number | null; rate_unit?: ProductUnit | null };
export type AmendmentKind = 'fertilizer' | 'manure' | 'compost' | 'soil_amendment';
export type ProductCategory = RateFields & {
  id: string;
  name: string;
  version: number;
  preparation_kind?: AmendmentKind | null;
};
export type Product = RateFields & {
  id: string;
  name: string;
  category_id: string;
  notes: string;
  photo_path?: string | null;
  archived: boolean;
  version: number;
};
export type PreparationRate = {
  id: string;
  version: number;
  plant_type_id: string;
  cultivar_id: string | null;
  category_id: string | null;
  product_id: string | null;
  rate_amount: number;
  rate_unit: ProductUnit;
};

export const validAmount = (value: number) => Number.isFinite(value) && value > 0 && value <= Number.MAX_SAFE_INTEGER;
export function formatAmount(amount: number, unit: ProductUnit, locale: string) {
  return `${amount.toLocaleString(locale, { maximumSignificantDigits: 8 })} ${unit}`;
}
export type GroundCatalogue = {
  products: Product[];
  categories: ProductCategory[];
  rates: PreparationRate[];
  isAdmin: boolean;
};
