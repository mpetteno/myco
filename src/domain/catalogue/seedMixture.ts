/*
 * A seed mixture: one to fifty crops or varieties, none twice, each with its share of the seed
 * weight in percent, the shares adding up to 100. The database refuses the same. A snapshot
 * carries the crops themselves, so a saved sowing does not depend on the catalogue.
 * See docs/catalogues.md, "Seed mixtures".
 */

import { MAX_NAME_LENGTH, MAX_NOTES_LENGTH } from '@/domain/fieldLimits';
import type { PlantSnapshot } from '@/domain/layout/plantingPlan';
import { plantSelectionKey, snapshotPlant } from '@/domain/layout/plantingPlan';
import { english } from '@/shared/i18n/i18n';
import type { Message, Translator } from '@/shared/i18n/i18n';
import { FULL_PERCENT } from '@/shared/units/percent';

import type { Catalogue } from './catalogue';

export type SeedMixtureComponent = {
  readonly cropId: string;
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
  readonly components: readonly { readonly crop: PlantSnapshot; readonly percentage: number }[];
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
    const key = plantSelectionKey({ id: item.cropId, cultivarId: item.cultivarId ?? undefined });
    if (
      !item.cropId ||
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

/**
 * The mixture with each of its crops as the catalogue has it now, or the problem when the
 * catalogue no longer has one of its crops or varieties.
 */
export function snapshotSeedMixture(
  mixture: SeedMixture,
  catalogue: Catalogue,
): { readonly mixture: SeedMixtureSnapshot } | { readonly error: Message } {
  const components: SeedMixtureSnapshot['components'][number][] = [];
  for (const component of mixture.components) {
    const crop = catalogue.plants.find((item) => item.id === component.cropId);
    const cultivar = component.cultivarId
      ? catalogue.cultivars?.find((item) => item.id === component.cultivarId && item.cropId === component.cropId)
      : undefined;
    if (!crop || (component.cultivarId && !cultivar)) return { error: { key: 'catalogue.mixtureReferenceMissing' } };
    components.push({ crop: snapshotPlant(crop, catalogue, cultivar), percentage: component.percentage });
  }
  return { mixture: { ...structuredClone(mixture), components } };
}
