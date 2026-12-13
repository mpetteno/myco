import type { Catalogue } from '@/features/catalogue/catalogue';
import type { PlantSnapshot } from '@/features/planting/plantingPlan';
import { snapshotPlant } from '@/features/planting/plantingPlan';
import { english } from '@/shared/i18n/i18n';
import type { Translator } from '@/shared/i18n/i18n';

export type SeedMixtureComponent = { plantTypeId: string; cultivarId: string | null; percentage: number };
export type SeedMixture = {
  id: string;
  name: string;
  notes: string;
  version: number;
  components: SeedMixtureComponent[];
};
export type SeedMixtureDetails = Omit<SeedMixture, 'id' | 'version'>;
export type SeedMixtureSnapshot = Omit<SeedMixture, 'components'> & {
  components: { plant: PlantSnapshot; percentage: number }[];
};
export function validateSeedMixture(details: SeedMixtureDetails, t: Translator = english): string | null {
  if (!details.name.trim() || details.name.trim().length > 100 || details.notes.length > 2000)
    return t('catalogue.mixtureNameNotes');
  if (!Array.isArray(details.components) || !details.components.length || details.components.length > 50)
    return t('catalogue.mixtureComponentLimit');
  const keys = new Set<string>();
  for (const item of details.components) {
    const key = `${item.plantTypeId}:${item.cultivarId ?? ''}`;
    if (
      !item.plantTypeId ||
      !Number.isFinite(item.percentage) ||
      item.percentage <= 0 ||
      item.percentage > 100 ||
      keys.has(key)
    )
      return t('catalogue.mixtureInvalidComponent');
    keys.add(key);
  }
  if (Math.abs(details.components.reduce((sum, item) => sum + item.percentage, 0) - 100) > 0.000001)
    return t('catalogue.mixtureTotal');
  return null;
}
export function snapshotSeedMixture(
  mixture: SeedMixture,
  catalogue: Catalogue,
  t: Translator = english,
): SeedMixtureSnapshot {
  return {
    ...structuredClone(mixture),
    components: mixture.components.map((component) => {
      const crop = catalogue.plants.find((item) => item.id === component.plantTypeId);
      const cultivar = component.cultivarId
        ? catalogue.cultivars?.find(
            (item) => item.id === component.cultivarId && item.plantTypeId === component.plantTypeId,
          )
        : undefined;
      if (!crop || (component.cultivarId && !cultivar)) throw Error(t('catalogue.mixtureReferenceMissing'));
      return { plant: snapshotPlant(crop, catalogue, cultivar), percentage: component.percentage };
    }),
  };
}
