export const productUnits = ['g', 'kg', 'mL', 'L'] as const;
export type ProductUnit = (typeof productUnits)[number];
type RateFields = { rate_amount?: number | null; rate_unit?: ProductUnit | null };
export const amendmentKinds = ['fertilizer', 'manure', 'compost', 'soil_amendment'] as const;
export type AmendmentKind = (typeof amendmentKinds)[number];
/** The message that names the reference material each kind's starter rate is for. */
export const amendmentReferenceLabels = {
  fertilizer: 'amendment.reference.fertilizer',
  manure: 'amendment.reference.manure',
  compost: 'amendment.reference.compost',
  soil_amendment: 'amendment.reference.soil_amendment',
} as const satisfies Record<AmendmentKind, TranslationKey>;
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

export const validAmount = (value: number): boolean =>
  Number.isFinite(value) && value > 0 && value <= Number.MAX_SAFE_INTEGER;
export function formatAmount(amount: number, unit: ProductUnit, locale: string): string {
  return `${amount.toLocaleString(locale, { maximumSignificantDigits: 8 })} ${unit}`;
}
export type GroundCatalogue = {
  products: Product[];
  categories: ProductCategory[];
  rates: PreparationRate[];
  isAdmin: boolean;
};
import type { TranslationKey } from '@/shared/i18n/i18n';
