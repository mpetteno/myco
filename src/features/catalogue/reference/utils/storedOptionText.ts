/*
 * The word for a stored option of the reference catalogue, such as a planting method, a feed
 * level or a region, looked up across the label tables of every set. A value is found by its
 * text alone, so two sets must not use the same value for different things.
 * See docs/localization.md, "A value names its message through a table".
 */

import {
  calendarActivityLabels,
  careKindLabels,
  countryLabels,
  feedLevelLabels,
  mulchAdviceLabels,
  mulchCategoryLabels,
  mulchFormLabels,
  plantingMethodLabels,
  rotationRelationshipLabels,
  sunRequirementLabels,
} from '@/domain/catalogue/referenceOptions';
import { regionLabels } from '@/domain/gardens/gardenLocation';
import type { Translator, TranslationKey } from '@/shared/i18n/i18n';

// The words for the values a reference row stores, from each set's own table.
const optionKeys: Record<string, TranslationKey> = {
  ...plantingMethodLabels,
  ...sunRequirementLabels,
  ...feedLevelLabels,
  ...calendarActivityLabels,
  ...rotationRelationshipLabels,
  ...careKindLabels,
  ...mulchAdviceLabels,
  ...mulchFormLabels,
  ...mulchCategoryLabels,
  ...countryLabels,
  ...regionLabels,
};

/** A stored option in the reader's language. Any other value is shown as saved. */
export function storedOptionText(t: Translator, value: string): string {
  return optionKeys[value] ? t(optionKeys[value]) : value;
}
