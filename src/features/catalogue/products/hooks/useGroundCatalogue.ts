/*
 * The product catalogue as a screen reads it, through the shared query: the last one read stays
 * on screen while it is read again. See docs/catalogues.md, "Products and preparation".
 */

import { useQuery, useQueryClient } from '@tanstack/react-query';

import type { GroundCatalogue } from '@/domain/catalogue/productCatalogue';
import { markOtherCatalogueReads, productsKey, productsQuery } from '@/features/catalogue/api/queries';

/** The product catalogue: the last one read, whether a read runs or failed, and the way to read again. */
export type ProductCatalogueState = {
  data: GroundCatalogue | undefined;
  /** The read failed and there is nothing to show. */
  error: boolean;
  /** A read runs and there is nothing to show yet. */
  loading: boolean;
  retry: () => void;
  /** After a save or a removal: reads the products again, and the other catalogue reads with them. */
  changed: () => void;
};

/** Reads the product catalogue; nothing is read while `enabled` is false. */
export function useGroundCatalogue({ enabled = true }: { readonly enabled?: boolean } = {}): ProductCatalogueState {
  const client = useQueryClient();
  const { data, isError, isFetching, refetch } = useQuery({ ...productsQuery, enabled });
  return {
    data,
    error: data === undefined && isError && !isFetching,
    loading: data === undefined && isFetching,
    retry: () => void refetch(),
    changed: () => {
      void refetch();
      markOtherCatalogueReads(client, productsKey);
    },
  };
}
