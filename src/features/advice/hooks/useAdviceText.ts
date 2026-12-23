/* The words of a planting suggestion: its crop names and its reasons, in the reader's language. */

import type { PlantingSuggestion } from '@/domain/advice/suggestionCandidates';
import type { SuggestionReason } from '@/domain/advice/suggestionReasons';
import type { CatalogueEntity } from '@/domain/catalogue/catalogueTranslation';
import { parsePickerKey } from '@/domain/layout/pickerKey';
import {
  useCatalogueText,
  useCatalogueTranslations,
} from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { storedOptionText } from '@/features/catalogue/reference/utils/storedOptionText';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { formatDay } from '@/shared/units/days';

// The catalogue entries whose translated notes a reason quotes.
const noteEntities: Partial<Record<SuggestionReason['code'], CatalogueEntity>> = {
  'suggestions.depth': 'plant_depths',
  'suggestions.inSeason': 'plant_calendar_entries',
  'suggestions.companionGood': 'companion_rules',
  'suggestions.companionCaution': 'companion_rules',
  'suggestions.rotationGood': 'rotation_rules',
  'suggestions.rotationAvoid': 'rotation_rules',
};

// The notes of these stand at the end of the reason, which reads without them too.
const ruleEntities: readonly (CatalogueEntity | null)[] = ['companion_rules', 'rotation_rules'];

/** Names a suggestion and words each of its reasons. */
export type AdviceText = {
  name: (candidate: PlantingSuggestion) => string;
  reason: (reason: SuggestionReason) => string;
};

export function useAdviceText(): AdviceText {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const translations = useCatalogueTranslations();
  return {
    name: (candidate: PlantingSuggestion) => {
      const pick = parsePickerKey(candidate.id);
      return candidate.category === 'green_manure' && pick.kind === 'mixture'
        ? display.field('seed_mixtures', { id: pick.id }, 'name', candidate.label)
        : candidate.crops.map(display.crop).join(', ') || candidate.label;
    },
    reason: (reason: SuggestionReason) => {
      const values = { ...reason.values };
      if (reason.crop) values.crop = display.crop(reason.crop);
      if (reason.family)
        values.family = display.field(
          'plant_families',
          { id: reason.family.familyId, version: reason.family.familyVersion },
          'name',
          reason.family.familyName,
        );
      const noteEntity = noteEntities[reason.code] ?? null;
      const noteEntries = translations.translations.entries.filter(
        (entry) => entry.entity === noteEntity && reason.sourceIds?.includes(entry.entry_id) && entry.source.notes,
      );
      if (noteEntity && values.notes && noteEntries.length) {
        values.notes = noteEntries
          .map((entry) => display.field(noteEntity, { id: entry.entry_id }, 'notes', entry.source.notes ?? ''))
          .join(' ');
      }
      // The notes of a rule follow the sentence after a colon; a sentence with none ends there.
      if (ruleEntities.includes(noteEntity)) values.notes = values.notes ? `: ${values.notes}` : '';
      if (values.date) values.date = formatDay(String(values.date), locale);
      if (values.activity) values.activity = storedOptionText(t, String(values.activity));
      if (values.method) values.method = storedOptionText(t, String(values.method));
      return t(reason.code, values);
    },
  };
}
