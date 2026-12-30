/*
 * The mulch material list: the materials grouped by category, and the plant page a living
 * material opens. See docs/mulch.md, "Categories and living mulch".
 */

import type { CatalogueText } from '@/domain/catalogue/catalogueTranslation';
import type { MulchCatalogue, MulchType } from '@/domain/catalogue/mulchCatalogue';
import type { MulchGroup } from '@/features/catalogue/mulch-materials/types/mulchGroup';
import type { PlantDetailTarget } from '@/features/catalogue/plants/types/plantDetail';

/** A group for each category. */
export function mulchGroups(
  catalogue: MulchCatalogue,
  matches: readonly MulchType[],
  display: CatalogueText,
): MulchGroup[] {
  return (catalogue.categories ?? []).map((category) => ({
    id: category.id,
    name: display.name('mulch_categories', category),
    living: category.code === 'living',
    items: matches.filter((item) => item.categoryId === category.id),
  }));
}

/** The plant page a material grown as living mulch opens: its cultivar, else its crop. */
export function plantTarget(item: MulchType): PlantDetailTarget | undefined {
  if (!item.cropId) return undefined;
  return item.cultivarId
    ? { kind: 'cultivar', id: item.cultivarId, cropId: item.cropId, name: item.name }
    : { kind: 'crop', id: item.cropId, name: item.name };
}

/** The plant pages of the materials of a group that open one. */
export function plantTargets(items: readonly MulchType[]): PlantDetailTarget[] {
  return items.map(plantTarget).filter((entry): entry is PlantDetailTarget => !!entry);
}
