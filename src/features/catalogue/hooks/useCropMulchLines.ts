/*
 * What the catalogue advises on mulching some crops, a line for each rule: whether to mulch,
 * laid as what and when. The rules are read with the reference tables every screen shares; there
 * is no line while they load, or for a crop without a mulch rule.
 * See docs/activities.md, "Advice on mulching".
 */

import { mulchRulesOf } from '@/domain/calendar/mulchAdvice';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import type { CropSnapshot } from '@/domain/layout/cropSnapshot';
import { referenceRead } from '@/features/catalogue/api/queries';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { mulchRuleText } from '@/features/catalogue/utils/careTiming';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { useWithPlantCatalogue } from './useWithPlantCatalogue';

const mulchLineNameRules = ['always', 'whenDifferent'] as const;

/**
 * How the lines name their crops: each line with its crop and cultivar, or, for the crops of one
 * area, without a name while they are advised alike and by the crop alone when they are not.
 */
export type MulchLineNames = (typeof mulchLineNameRules)[number];

/** The lines of advice for `crops`, each crop once, in their order, and each line once. */
export function useCropMulchLines(crops: readonly CropSnapshot[], names: MulchLineNames = 'always'): string[] {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const rules = useWithPlantCatalogue(referenceRead, { enabled: crops.length > 0 }).data?.care_rules ?? [];
  const unique = [...new Map(crops.map((crop) => [cropSelectionKey(crop), crop])).values()];
  const said = unique
    .map((crop) => ({ crop, texts: mulchRulesOf(rules, crop).map((rule) => mulchRuleText(rule, t, locale)) }))
    .filter(({ texts }) => texts.length);
  const alike = said.every(({ texts }) => texts.join('\n') === said[0].texts.join('\n'));
  if (names === 'whenDifferent' && alike) return said[0]?.texts ?? [];
  const named = (crop: CropSnapshot) => display.crop(names === 'always' ? crop : withoutCultivar(crop));
  return [...new Set(said.flatMap(({ crop, texts }) => texts.map((text) => `${named(crop)}: ${text}`)))];
}

// A crop as its line names it among the other crops of its area.
function withoutCultivar(crop: CropSnapshot): CropSnapshot {
  const { cultivarId: _id, cultivarName: _name, cultivarVersion: _version, ...plain } = crop;
  return plain;
}
