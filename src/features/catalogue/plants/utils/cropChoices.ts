/*
 * What the crop field, the cultivar field and the format field offer: every crop, found by its
 * name or its family's, and the cultivars and the formats of the crop chosen. See docs/catalogues.md, "Linked browsing".
 */

import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import type { CatalogueText } from '@/domain/catalogue/catalogueTranslation';
import { cropFormats } from '@/domain/layout/cropSnapshot';
import type { CropSnapshot } from '@/domain/layout/cropSnapshot';
import type { I18n } from '@/shared/i18n/i18n';
import { searchText, searchWords } from '@/shared/i18n/searchText';
import { inTextOrder } from '@/shared/i18n/textOrder';

/** The parts of a planted crop that the fields show. */
export type ChosenCrop = Pick<
  CropSnapshot,
  'id' | 'name' | 'typeVersion' | 'cultivarId' | 'cultivarName' | 'cultivarVersion' | 'format'
>;

/** A crop on offer. */
export type CropChoice = {
  readonly id: string;
  readonly name: string;
  readonly family: string;
};

/** A cultivar on offer. */
export type CultivarChoice = {
  readonly id: string;
  readonly name: string;
};

/** A format on offer. */
export type FormatChoice = {
  readonly value: string;
  readonly name: string;
};

/** Every crop of the catalogue, A to Z in the person's language. */
export function cropChoices(catalogue: PlantCatalogue, display: CatalogueText, locale: string): CropChoice[] {
  const families = new Map(
    catalogue.families.map((family) => [family.id, display.name('plant_families', family)] as const),
  );
  const crops = catalogue.crops.map((crop) => ({
    id: crop.id,
    name: display.name('crops', crop),
    family: families.get(crop.familyId) ?? '',
  }));
  return inTextOrder(crops, (crop) => crop.name, locale);
}

/** The crops that hold every word of `query` in their name or their family's; all while nothing is typed. */
export function matchingChoices(choices: readonly CropChoice[], query: string): readonly CropChoice[] {
  const words = searchWords(query);
  return choices.filter(({ name, family }) => {
    const text = searchText(`${name} ${family}`);
    return words.every((word) => text.includes(word));
  });
}

/**
 * The cultivars of the crop planted, A to Z in the person's language. A planted one that left the
 * catalogue comes first, as a saved reference.
 */
export function cultivarChoices(
  crop: ChosenCrop | undefined,
  catalogue: PlantCatalogue,
  display: CatalogueText,
  { t, locale }: Pick<I18n, 't' | 'locale'>,
): CultivarChoice[] {
  if (!crop) return [];
  const offered = inTextOrder(
    (catalogue.cultivars ?? [])
      .filter((cultivar) => cultivar.cropId === crop.id)
      .map((cultivar) => ({ id: cultivar.id, name: display.name('plant_cultivars', cultivar) })),
    (cultivar) => cultivar.name,
    locale,
  );
  const { cultivarId, cultivarVersion, cultivarName = '' } = crop;
  if (!cultivarId || offered.some((cultivar) => cultivar.id === cultivarId)) return offered;
  const name = display.field('plant_cultivars', { id: cultivarId, version: cultivarVersion }, 'name', cultivarName);
  return [{ id: cultivarId, name: t('planting.savedReference', { name }) }, ...offered];
}

/**
 * The formats to choose from for the crop planted, in the catalogue's order. A planted one the
 * catalogue no longer lists comes first, as a saved reference.
 */
export function formatChoices(crop: ChosenCrop | undefined, catalogue: PlantCatalogue, t: I18n['t']): FormatChoice[] {
  if (!crop) return [];
  const offered = cropFormats(crop, catalogue).map((format) => ({ value: format, name: format }));
  const { format } = crop;
  if (!format || offered.some((item) => item.value === format)) return offered;
  return [{ value: format, name: t('planting.savedReference', { name: format }) }, ...offered];
}

/** What the closed field says of the crop planted. One that left the catalogue is a saved reference. */
export function chosenCropText(
  crop: ChosenCrop | undefined,
  catalogue: PlantCatalogue,
  display: CatalogueText,
  t: I18n['t'],
): string {
  if (!crop) return '';
  const known = catalogue.crops.find((item) => item.id === crop.id);
  if (known) return display.name('crops', known);
  const name = display.field('crops', { id: crop.id, version: crop.typeVersion }, 'name', crop.name);
  return t('planting.savedReference', { name });
}
