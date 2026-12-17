/*
 * Reads and saves products, their categories and preparation rates, straight to their tables.
 * A failed read has no words of its own: the screens say only that it failed. A refused save is
 * worded by productSaveTexts (groundErrors.ts), and a save that no row answers is a conflict.
 * See docs/catalogues.md, "Products and preparation".
 */

import type { GroundCatalogue, PreparationRate, Product, ProductCategory } from '@/domain/catalogue/productCatalogue';
import { getSupabaseClient } from '@/shared/supabase/client';
import { saveRow } from '@/shared/supabase/database';
import { readAll } from '@/shared/supabase/paging';
import type { Row } from '@/shared/supabase/rows';

import { productSaveTexts } from './groundErrors';

// The tables an administrator's client writes; preparation rates arrive only with a catalogue import.
type Tables = { products: Product; product_categories: ProductCategory };

const productColumns = 'id,category_id,name,notes,rate_amount,rate_unit,archived,photo_path,version';

const categoryColumns = 'id,name,rate_amount,rate_unit,preparation_kind,version';

const rateColumns = 'id,crop_id,cultivar_id,category_id,product_id,rate_amount,rate_unit,version';

/** The products, their categories and the preparation rates; the administrator flag is read apart (queries.ts). */
export async function loadGroundCatalogue(): Promise<Omit<GroundCatalogue, 'isAdmin'>> {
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

export async function saveGroundCatalogue<T extends keyof Tables>(
  table: T,
  values: Partial<Omit<Tables[T], 'id' | 'version'>>,
  current?: Pick<Tables[T], 'id' | 'version'>,
): Promise<Tables[T]> {
  const columns = table === 'products' ? productColumns : categoryColumns;
  // No row back is a conflict: the version changed or the entry is gone.
  const row = await saveRow(table, columns, { values: { ...values }, loaded: current }, productSaveTexts);
  return row as Tables[T];
}

// The rows of one table as the type that names its columns.
function typed<T>(rows: readonly Row[]): T[] {
  return rows as T[];
}
