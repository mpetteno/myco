/*
 * What the crop field offers and how it is searched: every crop, each followed by its cultivars,
 * found by the name of the crop, of the cultivar or of the family.
 * See docs/catalogues.md, "Linked browsing".
 */

import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import type { CatalogueText } from '@/domain/catalogue/catalogueTranslation';
import type { CropSnapshot } from '@/domain/layout/cropSnapshot';
import { pickerKey } from '@/domain/layout/pickerKey';
import type { I18n } from '@/shared/i18n/i18n';
import { searchText, searchWords } from '@/shared/i18n/searchText';

/** The parts of a planted crop that the field shows. */
export type ChosenCrop = Pick<
  CropSnapshot,
  'id' | 'name' | 'typeVersion' | 'cultivarId' | 'cultivarName' | 'cultivarVersion'
>;

/** A crop or a cultivar on offer. */
export type CropChoice = {
  /** The key `snapshotFromPickerKey` reads. */
  readonly key: string;
  /** "Tomato", or "San Marzano · Tomato" for a cultivar. */
  readonly label: string;
  readonly family: string;
  readonly cultivar: boolean;
};

/** Everything the catalogue offers, A to Z by crop, in the person's language. */
export function cropChoices(catalogue: PlantCatalogue, display: CatalogueText, locale: string): CropChoice[] {
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, locale);
  const families = new Map(
    catalogue.families.map((family) => [family.id, display.name('plant_families', family)] as const),
  );
  const cultivars = (catalogue.cultivars ?? [])
    .map(({ id, cropId, ...cultivar }) => ({ id, cropId, name: display.name('plant_cultivars', { id, ...cultivar }) }))
    .sort(byName);
  return catalogue.crops
    .map((crop) => ({ id: crop.id, name: display.name('crops', crop), family: families.get(crop.familyId) ?? '' }))
    .sort(byName)
    .flatMap(({ id, name, family }) => [
      { key: pickerKey('crop', id), label: name, family, cultivar: false },
      ...cultivars
        .filter((cultivar) => cultivar.cropId === id)
        .map((cultivar) => ({
          key: pickerKey('cultivar', cultivar.id),
          label: withCultivar(cultivar.name, name),
          family,
          cultivar: true,
        })),
    ]);
}

/** The choices that hold every word of `query`; the crops alone while nothing is typed. */
export function matchingChoices(choices: readonly CropChoice[], query: string): readonly CropChoice[] {
  const words = searchWords(query);
  if (!words.length) return choices.filter((choice) => !choice.cultivar);
  return choices.filter(({ label, family }) => {
    const text = searchText(`${label} ${family}`);
    return words.every((word) => text.includes(word));
  });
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
  const cropName = known
    ? display.name('crops', known)
    : display.field('crops', { id: crop.id, version: crop.typeVersion }, 'name', crop.name);
  if (!crop.cultivarId) return known ? cropName : t('planting.savedReference', { name: cropName });
  const knownCultivar = catalogue.cultivars?.find((item) => item.id === crop.cultivarId);
  const cultivarName = knownCultivar
    ? display.name('plant_cultivars', knownCultivar)
    : display.field(
        'plant_cultivars',
        { id: crop.cultivarId, version: crop.cultivarVersion },
        'name',
        crop.cultivarName ?? '',
      );
  const name = withCultivar(cultivarName, cropName);
  return known && knownCultivar ? name : t('planting.savedReference', { name });
}

const withCultivar = (cultivar: string, crop: string) => `${cultivar} · ${crop}`;
