/*
 * Reads and saves products, their categories and preparation rates, straight to their tables,
 * and holds the hook that keeps that catalogue loaded; it reloads on retry or refresh, not on
 * window focus. A failed read is thrown as the database gives it; a refused save is the app's
 * error in the words of productSaveTexts, and a save that no row answers a conflict.
 * groundErrors.ts chooses the message. See docs/catalogues.md, "Products and preparation".
 */

import { useEffect, useState } from 'react';

import type { GroundCatalogue, PreparationRate, Product, ProductCategory } from '@/domain/catalogue/productCatalogue';
import { getSupabaseClient } from '@/shared/supabase/client';
import { saveRow } from '@/shared/supabase/database';
import { readAll } from '@/shared/supabase/paging';

import { productSaveTexts } from './groundErrors';

// The tables an administrator's client writes; preparation rates arrive only with a catalogue import.
type Tables = { products: Product; product_categories: ProductCategory };

/** The product catalogue as a screen reads it: the last one loaded, whether a load runs or failed, and the way to try again. */
export type ProductCatalogueState = {
  data: GroundCatalogue | undefined;
  error: boolean;
  loading: boolean;
  retry: () => void;
};

const productColumns = 'id,category_id,name,notes,rate_amount,rate_unit,archived,photo_path,version';

const categoryColumns = 'id,name,rate_amount,rate_unit,preparation_kind,version';

const rateColumns = 'id,crop_id,cultivar_id,category_id,product_id,rate_amount,rate_unit,version';

export async function loadGroundCatalogue(userId: string): Promise<GroundCatalogue> {
  const client = getSupabaseClient();
  const [products, categories, rates, admin] = await Promise.all([
    rows<Product>(
      readAll((from, to) => client.from('products').select(productColumns).order('name').order('id').range(from, to)),
    ),
    rows<ProductCategory>(
      readAll((from, to) =>
        client.from('product_categories').select(categoryColumns).order('name').order('id').range(from, to),
      ),
    ),
    rows<PreparationRate>(
      readAll((from, to) =>
        client.from('preparation_rates').select(rateColumns).order('crop_id').order('id').range(from, to),
      ),
    ),
    client.from('catalogue_administrators').select('user_id').eq('user_id', userId).maybeSingle(),
  ]);
  if (admin.error) throw admin.error;
  return { products, categories, rates, isAdmin: !!admin.data };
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

export function useGroundCatalogue(
  userId: string,
  { enabled = true, refresh = 0 }: { readonly enabled?: boolean; readonly refresh?: number } = {},
): ProductCatalogueState {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ userId: string; key: string; data?: GroundCatalogue; error?: true }>();
  const key = `${userId}:${revision}:${refresh}`;
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void loadGroundCatalogue(userId).then(
      (data) => {
        if (active) setResult({ userId, key, data });
      },
      () => {
        if (active)
          setResult((previous) => ({
            userId,
            key,
            data: previous?.userId === userId ? previous.data : undefined,
            error: true,
          }));
      },
    );
    return () => {
      active = false;
    };
  }, [enabled, key, userId]);
  return {
    data: result?.userId === userId ? result.data : undefined,
    error: result?.key === key && !!result.error,
    loading: enabled && result?.key !== key,
    retry: () => setRevision((value) => value + 1),
  };
}

// The rows of one table as the type that names its columns; a failed read is thrown as it came.
async function rows<T>(read: Promise<{ data: readonly unknown[]; error: unknown }>): Promise<T[]> {
  const { data, error } = await read;
  if (error) throw error;
  return data as T[];
}
