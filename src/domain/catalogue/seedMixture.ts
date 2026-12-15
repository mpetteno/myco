/*
 * A seed mixture: one to fifty crops or varieties, none twice, each with its share of the seed
 * weight in percent, the shares adding up to 100. The database refuses the same. A snapshot
 * carries the crops themselves, so a saved sowing does not depend on the catalogue.
 * See docs/catalogues.md, "Seed mixtures".
 */

import { MAX_NAME_LENGTH, MAX_NOTES_LENGTH } from '@/domain/fieldLimits';
import type { PlantSnapshot } from '@/domain/layout/plantingPlan';
import { snapshotPlant } from '@/domain/layout/plantingPlan';
import { storageError } from '@/shared/errors/gardenErrors';
import { english } from '@/shared/i18n/i18n';
import type { Translator } from '@/shared/i18n/i18n';
import { FULL_PERCENT } from '@/shared/units/percent';

import type { Catalogue } from './catalogue';

export type SeedMixtureComponent = {
  readonly plantTypeId: string;
  readonly cultivarId: string | null;
  readonly percentage: number;
};

export type SeedMixture = {
  readonly id: string;
  readonly name: string;
  readonly notes: string;
  readonly version: number;
  readonly components: readonly SeedMixtureComponent[];
};

export type SeedMixtureDetails = Omit<SeedMixture, 'id' | 'version'>;

export type SeedMixtureSnapshot = Omit<SeedMixture, 'components'> & {
  readonly components: readonly { readonly plant: PlantSnapshot; readonly percentage: number }[];
};

export const MAX_MIXTURE_COMPONENTS = 50;

/** How far from the whole the shares of a mixture may add up, to allow for rounding. */
export const PERCENTAGE_TOLERANCE = 0.000001;

export function validateSeedMixture(details: SeedMixtureDetails, t: Translator = english): string | null {
  if (!details.name.trim() || details.name.trim().length > MAX_NAME_LENGTH || details.notes.length > MAX_NOTES_LENGTH)
    return t('catalogue.mixtureNameNotes');
  if (
    !Array.isArray(details.components) ||
    !details.components.length ||
    details.components.length > MAX_MIXTURE_COMPONENTS
  )
    return t('catalogue.mixtureComponentLimit');
  const keys = new Set<string>();
  for (const item of details.components) {
    const key = `${item.plantTypeId}:${item.cultivarId ?? ''}`;
    if (
      !item.plantTypeId ||
      !Number.isFinite(item.percentage) ||
      item.percentage <= 0 ||
      item.percentage > FULL_PERCENT ||
      keys.has(key)
    )
      return t('catalogue.mixtureInvalidComponent');
    keys.add(key);
  }
  if (
    Math.abs(details.components.reduce((sum, item) => sum + item.percentage, 0) - FULL_PERCENT) > PERCENTAGE_TOLERANCE
  )
    return t('catalogue.mixtureTotal');
  return null;
}

/** Throws, with a message key, when the catalogue no longer has one of the mixture's crops or varieties. */
export function snapshotSeedMixture(mixture: SeedMixture, catalogue: Catalogue): SeedMixtureSnapshot {
  return {
    ...structuredClone(mixture),
    components: mixture.components.map((component) => {
      const crop = catalogue.plants.find((item) => item.id === component.plantTypeId);
      const cultivar = component.cultivarId
        ? catalogue.cultivars?.find(
            (item) => item.id === component.cultivarId && item.plantTypeId === component.plantTypeId,
          )
        : undefined;
      if (!crop || (component.cultivarId && !cultivar)) throw storageError('catalogue.mixtureReferenceMissing');
      return { plant: snapshotPlant(crop, catalogue, cultivar), percentage: component.percentage };
    }),
  };
}
