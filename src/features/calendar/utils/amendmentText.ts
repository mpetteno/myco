/* How the materials spread on a bed read: where each goes, and how much of each in all. */

import type { AmendmentToSpread, NumberedArea } from '@/domain/activities/amendments';
import type { AmendmentMaterial } from '@/domain/catalogue/baseDressing';
import type { CatalogueText } from '@/domain/catalogue/catalogueTranslation';
import { areaNumberList } from '@/domain/layout/areaOrder';
import type { Translator } from '@/shared/i18n/i18n';

/** The areas by their numbers, or the whole bed when there is none. */
export function amendmentPlace(areas: readonly NumberedArea[], t: Translator, locale: string): string {
  if (!areas.length) return t('amendment.wholeBed');
  const numbers = areaNumberList(
    areas.map(({ number }) => number),
    locale,
  );
  return t('mulch.areaNumbers', { count: areas.length, numbers });
}

/** The grams of each material, by its name. */
export function amendmentTotals(lines: readonly Pick<AmendmentToSpread, 'name' | 'grams'>[]): Map<string, number> {
  const totals = new Map<string, number>();
  for (const { name, grams } of lines) totals.set(name, (totals.get(name) ?? 0) + grams);
  return totals;
}

/** A material as the reader knows it: a product's own name, or its category's. */
export const materialName = ({ product, category }: AmendmentMaterial, display: CatalogueText): string =>
  product?.name ?? display.productCategory(category);
