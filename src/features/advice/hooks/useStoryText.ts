/* The words of what a piece of ground has had: its crops, its families and the one line of them. */

import type { FamilyToAvoid, GroundStory, StoryCrop } from '@/domain/advice/groundStory';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { formatList } from '@/shared/i18n/lists';

/** Names the crops and families of a story, and puts it in one line. */
export type StoryText = {
  crop: (entry: StoryCrop) => string;
  family: (entry: FamilyToAvoid) => string;
  /** What was grown last and what to keep away, for a list of areas. */
  line: (story: GroundStory) => string;
};

export function useStoryText(): StoryText {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const crop = (entry: StoryCrop) => display.crop(entry.crop);
  const family = ({ family: named }: FamilyToAvoid) =>
    display.field('plant_families', { id: named.familyId, version: named.familyVersion }, 'name', named.familyName);
  // The vegetables by name, and a green manure as one word whatever is in it.
  const brief = (entries: readonly StoryCrop[]) =>
    formatList(
      [
        ...entries.filter((entry) => !entry.greenManure).map(crop),
        ...(entries.some((entry) => entry.greenManure) ? [t('suggestions.manureWord')] : []),
      ],
      locale,
    );
  return {
    crop,
    family,
    line: ({ before, avoid }) => {
      const last = before.find((year) => year.crops.some((entry) => !entry.greenManure)) ?? before[0];
      return [
        last ? t('suggestions.lineBefore', { crops: brief(last.crops) }) : t('suggestions.lineNothing'),
        ...(avoid.length ? [t('suggestions.lineAvoid', { families: formatList(avoid.map(family), locale) })] : []),
      ].join(' · ');
    },
  };
}
