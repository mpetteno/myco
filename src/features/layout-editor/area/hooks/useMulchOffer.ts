/*
 * The materials the mulch fields offer, by name in the reader's language. See docs/mulch.md,
 * "Layers attached to an area".
 */

import type { MulchCatalogue, MulchType } from '@/domain/catalogue/mulchCatalogue';
import { availableMaterials } from '@/domain/layout/mulchPlan';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';

/** The materials on offer. */
export type MulchOffer = {
  /** The catalogue's materials by id. */
  readonly available: ReadonlyMap<string, MulchType>;
  /** Their names, in order. */
  readonly materials: readonly { readonly id: string; readonly name: string }[];
};

export function useMulchOffer(catalogue: MulchCatalogue | null): MulchOffer {
  const { locale } = useI18n();
  const display = useCatalogueText();
  const available = availableMaterials(catalogue);
  const materials = [...available.values()]
    .map((type) => ({ id: type.id, name: display.material(type, { captured: false }) }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));
  return { available, materials };
}
