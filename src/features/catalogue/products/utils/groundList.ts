/*
 * The list of products or product categories: the entries a search finds, by name in the
 * reader's language, and the products grouped by category with the unclassified ones last.
 * See docs/catalogues.md, "Products and preparation".
 */

import type { CatalogueText } from '@/domain/catalogue/catalogueTranslation';
import type { GroundCatalogue } from '@/domain/catalogue/productCatalogue';
import { isProduct } from '@/features/catalogue/products/utils/groundEntry';
import type { GroundEntry, GroundSection } from '@/features/catalogue/products/utils/groundEntry';

export type GroundListOptions = {
  readonly catalogue: GroundCatalogue;
  readonly section: GroundSection;
  /** The search, trimmed and in lower case. */
  readonly query: string;
  readonly display: CatalogueText;
  readonly locale: string;
};

/** A heading of the list and its entries; categories are listed without a heading. */
export type GroundGroup = {
  readonly id: string;
  readonly label: string | undefined;
  readonly items: readonly GroundEntry[];
};

/** The name of a product or a category in the reader's language. */
export function groundEntryName(entry: GroundEntry, display: CatalogueText): string {
  return isProduct(entry) ? display.name('products', entry) : display.productCategory(entry);
}

/** The entries of the section that the search finds in a name, a product's category or its notes, sorted by name. */
export function matchingGroundEntries({
  catalogue,
  section,
  query,
  display,
  locale,
}: GroundListOptions): GroundEntry[] {
  const { categories, products } = catalogue;
  const entries: readonly GroundEntry[] = section === 'products' ? products : categories;
  const name = (entry: GroundEntry) => groundEntryName(entry, display);
  return entries
    .filter((entry) => {
      const category = isProduct(entry) ? categories.find((item) => item.id === entry.category_id) : undefined;
      return [
        entry.name,
        name(entry),
        category && display.productCategory(category),
        isProduct(entry)
          ? display.field('products', { id: entry.id, version: entry.version }, 'notes', entry.notes)
          : undefined,
      ].some((part) => part?.toLocaleLowerCase(locale).includes(query));
    })
    .sort((a, b) => name(a).localeCompare(name(b), locale));
}

/** Products by category, then those whose category is gone under `unclassified`; categories in one group. */
export function groundGroups(
  { catalogue, section, display }: Pick<GroundListOptions, 'catalogue' | 'section' | 'display'>,
  filtered: readonly GroundEntry[],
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
