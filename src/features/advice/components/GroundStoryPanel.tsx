import type { GroundStory } from '@/domain/advice/groundStory';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { detailCard } from '@/shared/ui/classNames';
import { Hint } from '@/shared/ui/Hint';

import { GroundStoryLines } from './GroundStoryLines';

/** What the ground has had, and a line when some of it is left bare. */
export function GroundStoryPanel({ story, cover }: { story: GroundStory | null; cover?: boolean }) {
  const { t } = useI18n();
  return (
    <>
      {story && (
        <section aria-label={t('suggestions.story')} className={detailCard}>
          <h4 className="font-semibold">{t('suggestions.story')}</h4>
          <GroundStoryLines story={story} />
        </section>
      )}
      {cover && <Hint>{t('suggestions.cover')}</Hint>}
    </>
  );
}
