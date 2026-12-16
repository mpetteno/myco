/*
 * The stand-in for catalogueRemovalRepository in the UI tests: every removal is logged in
 * `removals`, refused with `removalError` through the app's own removal messages, held by
 * `removalWait`, and otherwise takes the entry out of the fixture's catalogue.
 */

import { removalTexts } from '@/features/catalogue/api/catalogueErrors';
import type * as Real from '@/features/catalogue/api/catalogueRemovalRepository';
import { toDataError } from '@/shared/errors/dataError';
import type { Mutable } from '@/shared/types/mutable';

import { fixture, logTo, refusal, standsInFor } from './fixture';

// The entry lists are read-only to the app; the fixture changes them in place, as the database would.
const writable = <T>(value: T): Mutable<T> => value as Mutable<T>;

const without = <T extends { readonly id: string }>(list: readonly T[], id: string): T[] =>
  list.filter((item) => item.id !== id);

export const removeCatalogueEntry: typeof Real.removeCatalogueEntry = async (kind, current) => {
  const data = fixture();
  logTo('removals', { kind, current });
  if (data.removalError) throw toDataError(refusal(data.removalError), removalTexts(kind));
  await data.removalWait?.();
  const catalogue = data.catalogue && writable(data.catalogue);
  const references = data.references && writable(data.references);
  const groundCatalogue = data.groundCatalogue && writable(data.groundCatalogue);
  const mulchCatalogue = data.mulchCatalogue && writable(data.mulchCatalogue);
  if (kind === 'seed_mixture' && data.seedMixtures) data.seedMixtures = without(data.seedMixtures, current.id);
  if (kind === 'mulch_category' && references)
    references.mulch_categories = without(references.mulch_categories, current.id);
  if (kind === 'plant_family' && catalogue) catalogue.families = without(catalogue.families, current.id);
  if (kind === 'crop' && catalogue) catalogue.plants = without(catalogue.plants, current.id);
  if (kind === 'cultivar' && references) references.plant_cultivars = without(references.plant_cultivars, current.id);
  if (kind === 'cultivar' && catalogue?.cultivars) catalogue.cultivars = without(catalogue.cultivars, current.id);
  if (kind === 'mulch_type' && mulchCatalogue) mulchCatalogue.types = without(mulchCatalogue.types, current.id);
  if (kind === 'product_category' && groundCatalogue)
    groundCatalogue.categories = without(groundCatalogue.categories, current.id);
};

standsInFor<typeof Real>({ removeCatalogueEntry });
