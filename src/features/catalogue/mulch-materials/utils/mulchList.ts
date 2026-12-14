/*
 * The mulch material list: the materials a search finds, grouped by category with the
 * unclassified ones last, the plant page a living material opens, and a saved material put in
 * its place. See docs/mulch.md, "Categories and living mulch".
 */

import type { CatalogueText } from '@/domain/catalogue/catalogueTranslation';
import type { MulchCatalogue, MulchType } from '@/domain/catalogue/mulchCatalogue';
import type { MulchGroup } from '@/features/catalogue/mulch-materials/types/mulchEditing';
import type { PlantDetailTarget } from '@/features/catalogue/plants/types/plantDetail';

export type MulchListOptions = {
  readonly data: MulchCatalogue;
  /** The search, trimmed and in lower case. */
  readonly query: string;
  readonly display: CatalogueText;
  readonly locale: string;
};

/** The available materials the search finds, by name in the reader's language. */
export function matchingMaterials({ data, query, display, locale }: MulchListOptions): MulchType[] {
  const name = (item: MulchType) => display.material(item, { captured: false });
  return data.types
    .filter(
      (item) =>
        item.available !== false &&
        `${item.name} ${name(item)} ${display.field('mulch_types', { id: item.id }, 'notes', item.notes)}`
          .toLocaleLowerCase(locale)
          .includes(query),
    )
    .sort((a, b) => name(a).localeCompare(name(b), locale));
}

/** A group for each category, then one named `unclassifiedName` for materials without a known category. */
export function mulchGroups(
  data: MulchCatalogue,
  matches: readonly MulchType[],
  { display, unclassifiedName }: { display: CatalogueText; unclassifiedName: string },
): MulchGroup[] {
  const categories = data.categories ?? [];
  return [
    ...categories.map((category) => ({
      id: category.id,
      name: display.name('mulch_categories', category),
      living: category.code === 'living',
      items: matches.filter((item) => item.categoryId === category.id),
    })),
    {
      id: 'unclassified',
      name: unclassifiedName,
      living: false,
      items: matches.filter((item) => !categories.some((category) => category.id === item.categoryId)),
    },
  ];
}

/** The plant page a material grown as living mulch opens: its cultivar, else its crop. */
export function plantTarget(item: MulchType): PlantDetailTarget | undefined {
  if (!item.plantTypeId) return undefined;
  return item.cultivarId
    ? { kind: 'cultivar', id: item.cultivarId, cropId: item.plantTypeId, name: item.name }
    : { kind: 'crop', id: item.plantTypeId, name: item.name };
}

/** The plant pages of the materials of a group that open one. */
export function plantTargets(items: readonly MulchType[]): PlantDetailTarget[] {
  return items.map(plantTarget).filter((entry): entry is PlantDetailTarget => !!entry);
}

/** The catalogue with `entry` saved: replaced where it was, or added, and sorted by name. */
export function withSavedMaterial(current: MulchCatalogue | null, entry: MulchType): MulchCatalogue | null {
  if (!current) return current;
  const types = current.types.some((item) => item.id === entry.id)
    ? current.types.map((item) => (item.id === entry.id ? entry : item))
    : [...current.types, entry];
  return { ...current, types: types.sort((a, b) => a.name.localeCompare(b.name)) };
}
