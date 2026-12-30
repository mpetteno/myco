import type { GroundStory, StoryCrop } from '@/domain/advice/groundStory';
import { useStoryText } from '@/features/advice/hooks/useStoryText';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { formatList } from '@/shared/i18n/lists';

export function GroundStoryLines({ story }: { story: GroundStory }) {
  const { t, locale } = useI18n();
  const words = useStoryText();
  const { before, avoid, unknownPercent } = story;
  // Said also when what is there now gives a family to keep away: nothing came before it.
  const nothing = !before.length;
  if (nothing && !avoid.length) return <p>{t('suggestions.storyNothing')}</p>;

  // Vegetables by name, and a green manure as one word whatever was in it.
  const listed = (entries: readonly StoryCrop[]) =>
    [
      ...entries.filter((entry) => !entry.greenManure).map(words.crop),
      ...(entries.some((entry) => entry.greenManure) ? [t('suggestions.manureWord')] : []),
    ].join(' · ');
  const avoided = avoid.map((entry) =>
    entry.untilYear
      ? t('suggestions.avoidUntil', { family: words.family(entry), year: entry.untilYear })
      : t('suggestions.avoidNext', { family: words.family(entry) }),
  );
  return (
    <ul className="space-y-1">
      {nothing && <li>{t('suggestions.storyNothing')}</li>}
      {before.map(({ year, crops }) => (
        <li key={year}>{t('suggestions.storyYear', { year, crops: listed(crops) })}</li>
      ))}
      {avoided.length > 0 && <li>{t('suggestions.storyAvoid', { families: formatList(avoided, locale) })}</li>}
      {unknownPercent > 0 && <li>{t('suggestions.storyUnknown', { percent: unknownPercent })}</li>}
    </ul>
  );
}
