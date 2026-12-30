/*
 * Products for ground work and crop care, their categories and the rates a crop asks of them,
 * under the field names of the database's rows. A rate is an amount per square metre in g, kg,
 * mL or L, and a crop's rate names either one product or a whole category.
 * See docs/catalogues.md, "Products and preparation".
 */

import { massUnits } from '@/shared/units/mass';

/** The units a rate is given in: a weight's or a volume's. */
export const productUnits = [...massUnits, 'mL', 'L'] as const;

export type ProductUnit = (typeof productUnits)[number];

type RateFields = { readonly rate_amount?: number | null; readonly rate_unit?: ProductUnit | null };

/** An amount per square metre, in its unit. */
export type ProductRate = { readonly amount: number; readonly unit: ProductUnit };

/** What a category's form saves: its name and the rate a product of it takes, if any. */
export type CategoryDetails = { readonly name: string; readonly rate: ProductRate | null };

/** What a product's form saves. A photo path left out keeps the product's photo; null removes it. */
export type ProductDetails = CategoryDetails & {
  readonly categoryId: string;
  readonly notes: string;
  readonly photoPath?: string | null;
};

/** The kinds of material spread on the ground, in the order they are listed. */
export const amendmentKinds = ['compost', 'manure', 'pelleted_manure', 'fertilizer', 'soil_amendment'] as const;

export type AmendmentKind = (typeof amendmentKinds)[number];

export type ProductCategory = RateFields & {
  readonly id: string;
  readonly name: string;
  readonly version: number;
  readonly preparation_kind?: AmendmentKind | null;
};

export type Product = RateFields & {
  readonly id: string;
  readonly name: string;
  readonly category_id: string;
  readonly notes: string;
  readonly photo_path?: string | null;
  readonly archived: boolean;
  readonly version: number;
};

export type PreparationRate = {
  readonly id: string;
  readonly version: number;
  readonly crop_id: string;
  readonly cultivar_id: string | null;
  readonly category_id: string | null;
  readonly product_id: string | null;
  readonly rate_amount: number;
  readonly rate_unit: ProductUnit;
};

export type ProductCatalogue = {
  readonly products: readonly Product[];
  readonly categories: readonly ProductCategory[];
  readonly rates: readonly PreparationRate[];
};

export const validAmount = (value: number): boolean =>
  Number.isFinite(value) && value > 0 && value <= Number.MAX_SAFE_INTEGER;

export function formatAmount(amount: number, unit: ProductUnit, locale: string): string {
  return `${amount.toLocaleString(locale, { maximumSignificantDigits: 8 })} ${unit}`;
}
