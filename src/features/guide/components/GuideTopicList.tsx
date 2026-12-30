import type { GuideSearch } from '@/features/guide/types/guideSearch';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

export function GuideTopicList({ search }: { search: GuideSearch }) {
  const { t } = useI18n();
  if (!search.topics.length) return <p className="text-sm">{t('guide.noMatches')}</p>;
  return (
    <nav aria-label={t('guide.index')}>
      <ul className="grid gap-x-2 md:grid-cols-1">
        {search.topics.map(([id, topic]) => (
          <li key={id} className="min-w-0">
            <Button
              variant="link"
              width="full"
              type="button"
              className="py-1.5 leading-snug"
              onClick={() => search.jumpToTopic(id)}
            >
              {topic.title}
            </Button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
