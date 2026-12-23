/*
 * The list of products or product categories: the entries a search finds, by name in the
 * reader's language, and the products grouped by category with the unclassified ones last.
 * See docs/catalogues.md, "Products and preparation".
 */

import type { CatalogueText } from '@/domain/catalogue/catalogueTranslation';
import type { ProductCatalogue } from '@/domain/catalogue/productCatalogue';
import { isProduct } from '@/features/catalogue/products/utils/productEntry';
import type { ProductEntry, ProductSection } from '@/features/catalogue/products/utils/productEntry';
import { searchEntries } from '@/features/catalogue/utils/catalogueList';

export type ProductListOptions = {
  readonly catalogue: ProductCatalogue;
  readonly section: ProductSection;
  /** The search as typed. */
  readonly search: string;
  readonly display: CatalogueText;
  readonly locale: string;
};

/** A heading of the list and its entries; categories are listed without a heading. */
export type GroundGroup = {
  readonly id: string;
  readonly label: string | undefined;
  readonly items: readonly ProductEntry[];
};

/** The name of a product or a category in the reader's language. */
export function productEntryName(entry: ProductEntry, display: CatalogueText): string {
  return isProduct(entry) ? display.name('products', entry) : display.productCategory(entry);
}

/** The entries of the section that the search finds in a name, a product's category or its notes, sorted by name. */
export function matchingProductEntries({
  catalogue,
  section,
  search,
  display,
  locale,
}: ProductListOptions): ProductEntry[] {
  const { categories, products } = catalogue;
  const entries: readonly ProductEntry[] = section === 'products' ? products : categories;
  const name = (entry: ProductEntry) => productEntryName(entry, display);
  return searchEntries(entries, {
    search,
    locale,
    name,
    texts: (entry) => {
      if (!isProduct(entry)) return [entry.name, name(entry)];
      const category = categories.find((item) => item.id === entry.category_id);
      const notes = display.field('products', { id: entry.id, version: entry.version }, 'notes', entry.notes);
      return [entry.name, name(entry), category && display.productCategory(category), notes];
    },
  });
}

/** Products by category, then those whose category is gone under `unclassified`; categories in one group. */
export function groundGroups(
  { catalogue, section, display }: Pick<ProductListOptions, 'catalogue' | 'section' | 'display'>,
  filtered: readonly ProductEntry[],
  unclassified: string,
): GroundGroup[] {
  if (section !== 'products') return [{ id: 'all', label: undefined, items: filtered }];
  const { categories } = catalogue;
  return [
    ...categories.map((category) => ({
      id: category.id,
      label: display.productCategory(category),
      items: filtered.filter((entry) => isProduct(entry) && entry.category_id === category.id),
    })),
    {
      id: 'unclassified',
      label: unclassified,
      items: filtered.filter(
        (entry) => isProduct(entry) && !categories.some((category) => category.id === entry.category_id),
      ),
    },
  ];
}
