/*
 * The families, crops and cultivars a companion rule can link, with the label each shows:
 * a cultivar with its crop, a crop with its family.
 */

import { targetKey } from '@/domain/catalogue/catalogue';
import type { Catalogue, CompanionRule, CompanionTarget } from '@/domain/catalogue/catalogue';
import type { CatalogueText } from '@/domain/catalogue/catalogueTranslation';
import type { TranslationKey } from '@/shared/i18n/i18n';

/** One entry a rule can link, as the form lists it. */
export type CompanionChoice = { value: CompanionTarget; label: string };

/** Every entry a rule can link: cultivars, then families, then crops. */
export function companionTargets(
  { families, plants, cultivars = [] }: Pick<Catalogue, 'families' | 'plants' | 'cultivars'>,
  display: CatalogueText,
  unknownFamily: string,
): CompanionChoice[] {
  return [
    ...cultivars.map((item) => {
      const crop = plants.find((plant) => plant.id === item.plantTypeId);
      const name = display.name('plant_cultivars', item);
      return {
        value: { kind: 'cultivar' as const, id: item.id },
        label: crop ? `${display.name('plant_types', crop)} · ${name}` : name,
      };
    }),
    ...families.map((family) => ({
      value: { kind: 'family' as const, id: family.id },
      label: display.name('plant_families', family),
    })),
    ...plants.map((plant) => {
      const family = families.find((item) => item.id === plant.familyId);
      return {
        value: { kind: 'plant' as const, id: plant.id },
        label: `${display.name('plant_types', plant)} (${family ? display.name('plant_families', family) : unknownFamily})`,
      };
    }),
  ];
}

/** The first target of a rule: the saved one, the fixed one, or none yet. */
export function initialFirstTarget(current?: CompanionRule, fixedTarget?: CompanionTarget): string {
  if (current) return targetKey(current.first);
  return fixedTarget ? targetKey(fixedTarget) : '';
}

/** The form heading: adding, viewing or editing a rule. */
export function ruleHeading(current: CompanionRule | undefined, readOnly: boolean): TranslationKey {
  if (!current) return 'translation.addRule';
  return readOnly ? 'translation.rule' : 'translation.editRule';
}
