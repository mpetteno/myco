import type { GuideSearch } from '@/features/guide/types/guideSearch';
import { useI18n } from '@/shared/i18n/I18nProvider';

export function GuideTopicList({ search }: { search: GuideSearch }) {
  const { t } = useI18n();
  if (!search.topics.length) return <p className="text-sm">{t('guide.noMatches')}</p>;
  return (
    <nav aria-label={t('guide.index')}>
      <ul className="grid gap-x-2 md:grid-cols-1">
        {search.topics.map(([id, topic]) => (
          <li key={id} className="min-w-0">
            <button
              type="button"
              className="min-h-11 w-full cursor-pointer rounded-md px-2 py-1.5 text-left text-sm leading-snug text-green-800 underline-offset-2 hover:bg-green-50 hover:underline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-green-600 dark:text-green-400 dark:hover:bg-green-950"
              onClick={() => search.jumpToTopic(id)}
            >
              {topic.title}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
