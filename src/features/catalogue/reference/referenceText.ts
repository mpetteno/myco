import {
  calendarActivityLabels,
  countryLabels,
  feedLevelLabels,
  mulchCategoryLabels,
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
  ...mulchCategoryLabels,
  ...countryLabels,
  ...regionLabels,
};

/** A stored option in the reader's language. Any other value is shown as saved. */
export function referenceText(t: Translator, value: string): string {
  return optionKeys[value] ? t(optionKeys[value]) : value;
}
