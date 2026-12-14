/* The words of a planting suggestion: its crop names and its reasons, in the reader's language. */

import type { PlantingSuggestion, SuggestionReason } from '@/domain/advice/suggestionEngine';
import type { CatalogueEntity } from '@/domain/catalogue/catalogueTranslation';
import {
  useCatalogueText,
  useCatalogueTranslations,
} from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { referenceText } from '@/features/catalogue/reference/utils/referenceText';
import { useI18n } from '@/shared/i18n/I18nProvider';

// The catalogue entries whose translated notes a reason quotes.
const noteEntities: Partial<Record<SuggestionReason['code'], CatalogueEntity>> = {
  'suggestions.depth': 'plant_depths',
  'suggestions.inSeason': 'plant_calendar_entries',
  'suggestions.companionGood': 'companion_rules',
  'suggestions.companionCaution': 'companion_rules',
  'suggestions.rotationGood': 'rotation_rules',
  'suggestions.rotationAvoid': 'rotation_rules',
};

/** Names a suggestion and words each of its reasons. */
export type AdviceText = {
  name: (candidate: PlantingSuggestion) => string;
  reason: (reason: SuggestionReason) => string;
};

export function useAdviceText(): AdviceText {
  const { t } = useI18n();
  const display = useCatalogueText();
  const translations = useCatalogueTranslations();
  return {
    name: (candidate: PlantingSuggestion) =>
      candidate.category === 'green_manure' && candidate.id.startsWith('mixture:')
        ? display.field('seed_mixtures', { id: candidate.id.slice(8) }, 'name', candidate.label)
        : candidate.plants.map(display.plant).join(', ') || candidate.label,
    reason: (reason: SuggestionReason) => {
      const values = { ...reason.values };
      if (reason.plant) values.plant = display.plant(reason.plant);
      if (reason.family)
        values.family = display.field(
          'plant_families',
          { id: reason.family.familyId, version: reason.family.familyVersion },
          'name',
          reason.family.familyName,
        );
      const noteEntity = noteEntities[reason.code] ?? null;
      const noteEntries = translations.data.entries.filter(
        (entry) => entry.entity === noteEntity && reason.sourceIds?.includes(entry.entry_id) && entry.source.notes,
      );
      if (noteEntity && values.notes && noteEntries.length) {
        values.notes = noteEntries
          .map((entry) => display.field(noteEntity, { id: entry.entry_id }, 'notes', entry.source.notes ?? ''))
          .join(' ');
      }
      if (values.activity) values.activity = referenceText(t, String(values.activity));
      if (values.method) values.method = referenceText(t, String(values.method));
      return t(reason.code, values);
    },
  };
}
