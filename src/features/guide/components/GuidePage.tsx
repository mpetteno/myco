import { useLayoutEffect, useRef } from 'react';

import { useGuideSearch } from '@/features/guide/hooks/useGuideSearch';
import { englishGuide } from '@/features/guide/utils/guideContent.en';
import { italianGuide } from '@/features/guide/utils/guideContent.it';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { ThemeToggle } from '@/shared/theme/ThemeToggle';
import { EditorScreen } from '@/shared/ui/EditorScreen';
import { PageHeader } from '@/shared/ui/PageHeader';
import { Sheet } from '@/shared/ui/Sheet';

import { GuideIndex } from './GuideIndex';
import { GuideReading } from './GuideReading';
import { GuideTopicList } from './GuideTopicList';

export function GuidePage({ onBack }: { onBack: () => void }) {
  const { locale, t } = useI18n();
  const phone = usePhoneLayout();
  const guide = locale === 'it' ? italianGuide : englishGuide;
  const search = useGuideSearch(guide.topics, phone);
  const title = useRef<HTMLHeadingElement>(null);

  useLayoutEffect(() => {
    title.current?.focus({ preventScroll: true });
  }, []);

  const content = (
    <div
      className={
        phone
          ? 'flex min-h-0 flex-1 flex-col'
          : 'flex min-h-0 flex-1 flex-col md:grid md:grid-cols-[clamp(15rem,22vw,21rem)_minmax(0,1fr)]'
      }
    >
      <GuideIndex search={search} phone={phone} />
      {phone && search.indexOpen && (
        <Sheet title={t('guide.index')} onClose={() => search.setIndexOpen(false)}>
          <GuideTopicList search={search} />
        </Sheet>
      )}
      <GuideReading intro={guide.intro} search={search} phone={phone} />
    </div>
  );
  if (phone)
    return (
      <Sheet
        title={t('language.helpTitle')}
        onClose={onBack}
        phone={{ full: true, currentPanel: 'help', backLabel: t('guide.back') }}
      >
        {content}
      </Sheet>
    );

  return (
    <div data-workspace-screen="help" className="fixed inset-0 z-10">
      <EditorScreen
        toolbar={null}
        header={
          <PageHeader
            title={t('language.helpTitle')}
            back={{ label: t('guide.back'), onClick: onBack }}
            actions={<ThemeToggle />}
            heading={{ ref: title }}
          />
        }
      >
        {content}
      </EditorScreen>
    </div>
  );
}
