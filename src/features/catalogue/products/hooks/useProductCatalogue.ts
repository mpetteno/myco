/*
 * The product catalogue as a screen reads it, through the shared query: the last one read stays
 * on screen while it is read again; and as the catalogue's Products sections show it, with the
 * administrator flag beside it (useCatalogueSection). See docs/catalogues.md, "Products and
 * preparation".
 */

import { useQuery } from '@tanstack/react-query';

import type { ProductCatalogue } from '@/domain/catalogue/productCatalogue';
import { productsQuery } from '@/features/catalogue/api/queries';
import { useCatalogueSection } from '@/features/catalogue/hooks/useCatalogueSection';
import type { CatalogueSectionLoad } from '@/features/catalogue/hooks/useCatalogueSection';

/** The product catalogue: the last one read, whether a read runs or failed, and the way to read again. */
export type ProductCatalogueState = {
  catalogue: ProductCatalogue | undefined;
  /** The read failed and there is nothing to show. */
  loadFailed: boolean;
  /** A read runs and there is nothing to show yet. */
  loading: boolean;
  retry: () => void;
};

/** Reads the product catalogue; nothing is read while `enabled` is false. */
export function useProductCatalogue({ enabled = true }: { readonly enabled?: boolean } = {}): ProductCatalogueState {
  const { data, isError, isFetching, refetch } = useQuery({ ...productsQuery, enabled });
  return {
    catalogue: data,
    loadFailed: data === undefined && isError && !isFetching,
    loading: data === undefined && isFetching,
    retry: () => void refetch(),
  };
}

/** The product catalogue of the catalogue's Products sections; `onReset` runs before each reload they ask for. */
export function useProductSection(onReset: () => void): CatalogueSectionLoad<ProductCatalogue> {
  return useCatalogueSection(useQuery(productsQuery), onReset);
}
