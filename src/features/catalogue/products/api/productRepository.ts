/*
 * Reads products, their categories and preparation rates, and saves a product or a category
 * from its form's details, straight to their tables; preparation rates arrive only with a
 * catalogue import.
 * A failed read has no words of its own: the screens say only that it failed. A refused save is
 * worded by productSaveTexts (productErrors.ts), and a save that no row answers is a conflict.
 * See docs/catalogues.md, "Products and preparation".
 */

import type {
  CategoryDetails,
  ProductCatalogue,
  PreparationRate,
  Product,
  ProductCategory,
  ProductDetails,
  ProductRate,
} from '@/domain/catalogue/productCatalogue';
import { getSupabaseClient } from '@/shared/supabase/client';
import { saveRow } from '@/shared/supabase/database';
import { readAll } from '@/shared/supabase/paging';
import type { DatabaseRow } from '@/shared/supabase/rows';

import { productSaveTexts } from './productErrors';

// The row a save updates: its id and the version it was read at.
type Loaded = { readonly id: string; readonly version: number };

const productColumns = 'id,category_id,name,notes,rate_amount,rate_unit,archived,photo_path,version';

const categoryColumns = 'id,name,rate_amount,rate_unit,preparation_kind,version';

const rateColumns = 'id,crop_id,cultivar_id,category_id,product_id,rate_amount,rate_unit,version';

/** The products, their categories and the preparation rates. */
export async function loadProductCatalogue(): Promise<ProductCatalogue> {
  const client = getSupabaseClient();
  const [products, categories, rates] = await Promise.all([
    readAll((from, to) => client.from('products').select(productColumns).order('name').order('id').range(from, to)),
    readAll((from, to) =>
      client.from('product_categories').select(categoryColumns).order('name').order('id').range(from, to),
    ),
    readAll((from, to) =>
      client.from('preparation_rates').select(rateColumns).order('crop_id').order('id').range(from, to),
    ),
  ]);
  return {
    products: typed<Product>(products),
    categories: typed<ProductCategory>(categories),
    rates: typed<PreparationRate>(rates),
  };
}

/** Saves a product category: `current` at its version, or a new one under the id `created`. */
export async function saveProductCategory(
  details: CategoryDetails,
  current?: Loaded,
  created?: string,
): Promise<ProductCategory> {
  const values = { name: details.name.trim(), ...rateValues(details.rate) };
  const row = await saveRow(
    'product_categories',
    categoryColumns,
    { values, loaded: current, created },
    productSaveTexts,
  );
  const [saved] = typed<ProductCategory>([row]);
  return saved;
}

/** Saves a product: `current` at its version, or a new one under the id `created`. */
export async function saveProduct(details: ProductDetails, current?: Loaded, created?: string): Promise<Product> {
  const { photoPath } = details;
  const values = {
    name: details.name.trim(),
    category_id: details.categoryId,
    notes: details.notes.trim(),
    ...rateValues(details.rate),
    ...(photoPath === undefined ? {} : { photo_path: photoPath }),
  };
  const row = await saveRow('products', productColumns, { values, loaded: current, created }, productSaveTexts);
  const [saved] = typed<Product>([row]);
  return saved;
}

/** Archives a product, or restores it: its flag only, at the version it was read. No row back is a conflict. */
export async function archiveProduct(current: Product, archived: boolean): Promise<Product> {
  const row = await saveRow('products', productColumns, { values: { archived }, loaded: current }, productSaveTexts);
  const [saved] = typed<Product>([row]);
  return saved;
}

// The two rate columns of a rate; no rate clears both.
function rateValues(rate: ProductRate | null) {
  return { rate_amount: rate?.amount ?? null, rate_unit: rate?.unit ?? null };
}

// The rows of one table as the type that names its columns.
function typed<T>(rows: readonly DatabaseRow[]): T[] {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- each select names the columns of its table, and the type it is read as names the same (question 6zm-3)
  return rows as T[];
}
