/*
 * Reads and saves products, their categories and preparation rates, straight to their tables,
 * and holds the hook that keeps that catalogue loaded and reloads it when the window regains
 * focus. A refusal is thrown as the database gives it and a stale version as a plain error;
 * groundErrors.ts chooses the message. See docs/catalogues.md, "Products and preparation".
 */

import { useEffect, useState } from 'react';

import type { GroundCatalogue, PreparationRate, Product, ProductCategory } from '@/domain/catalogue/productCatalogue';
import { getSupabaseClient } from '@/shared/supabase/client';
import { READ_PAGE_SIZE } from '@/shared/supabase/paging';

type Tables = { products: Product; product_categories: ProductCategory; preparation_rates: PreparationRate };

export async function loadGroundCatalogue(userId: string): Promise<GroundCatalogue> {
  const client = getSupabaseClient();
  async function rows<T>(table: keyof Tables, order: string) {
    const result: T[] = [];
    for (let offset = 0; ; offset += READ_PAGE_SIZE) {
      const { data, error } = await client
        .from(table)
        .select('*')
        .order(order)
        .order('id')
        .range(offset, offset + READ_PAGE_SIZE - 1);
      if (error) throw error;
      result.push(...(data as readonly T[]));
      if (data.length < READ_PAGE_SIZE) return result;
    }
  }
  const [products, categories, rates, admin] = await Promise.all([
    rows<Product>('products', 'name'),
    rows<ProductCategory>('product_categories', 'name'),
    rows<PreparationRate>('preparation_rates', 'plant_type_id'),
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
  const query = getSupabaseClient().from(table);
  const payload: Record<string, unknown> = { ...values };
  const { data, error } = current
    ? await query.update(payload).eq('id', current.id).eq('version', current.version).select('*').maybeSingle()
    : await query.insert(payload).select('*').single();
  if (error) throw error;
  if (!data) throw new Error('conflict');
  return data;
}

export function useGroundCatalogue(
  userId: string,
  enabled = true,
  refresh = 0,
): { data: GroundCatalogue | undefined; error: boolean; loading: boolean; retry: () => void } {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ userId: string; key: string; data?: GroundCatalogue; error?: true }>();
  const key = `${userId}:${revision}:${refresh}`;
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const retryOnFocus = () => setRevision((value) => value + 1);
    window.addEventListener('focus', retryOnFocus);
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
      window.removeEventListener('focus', retryOnFocus);
    };
  }, [enabled, key, userId]);
  return {
    data: result?.userId === userId ? result.data : undefined,
    error: result?.key === key && !!result.error,
    loading: enabled && result?.key !== key,
    retry: () => setRevision((value) => value + 1),
  };
}

export async function removePreparationRate(rate: PreparationRate): Promise<void> {
  const { data, error } = await getSupabaseClient()
    .from('preparation_rates')
    .delete()
    .eq('id', rate.id)
    .eq('version', rate.version)
    .select('id')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('conflict');
}
