import { useLayoutEffect, useRef } from 'react';

import { useGuideSearch } from '@/features/guide/hooks/useGuideSearch';
import { englishGuide } from '@/features/guide/utils/guideContent.en';
import { italianGuide } from '@/features/guide/utils/guideContent.it';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { SheetPanelScope } from '@/shared/navigation/SheetMenuScope';
import { ThemeToggle } from '@/shared/theme/ThemeToggle';
import { BackButton } from '@/shared/ui/BackButton';
import { EditorScreen } from '@/shared/ui/EditorScreen';
import { PageHeader } from '@/shared/ui/PageHeader';
import { PageTitle } from '@/shared/ui/PageTitle';
import { scrollPanelTop } from '@/shared/ui/scrollPanelTop';
import { Sheet } from '@/shared/ui/Sheet';

import { GuideIndex } from './GuideIndex';
import { GuideReading } from './GuideReading';
import { GuideTopicList } from './GuideTopicList';

export function GuidePage({ onBack }: { onBack: () => void }) {
  const { locale, t } = useI18n();
  const phoneLayout = usePhoneLayout();
  const guide = locale === 'it' ? italianGuide : englishGuide;
  const title = useRef<HTMLHeadingElement>(null);
  const readingPane = useRef<HTMLDivElement>(null);
  // On a phone the reading pane grows with its text and the sheet around it scrolls.
  function showTop() {
    if (phoneLayout) scrollPanelTop(readingPane.current);
    else if (readingPane.current) readingPane.current.scrollTop = 0;
  }
  const search = useGuideSearch(guide.topics, phoneLayout, showTop);

  useLayoutEffect(() => {
    title.current?.focus({ preventScroll: true });
  }, []);

  const content = (
    <div
      className={
        phoneLayout
          ? 'flex min-h-0 flex-1 flex-col'
          : 'flex min-h-0 flex-1 flex-col md:grid md:grid-cols-[clamp(15rem,22vw,21rem)_minmax(0,1fr)]'
      }
    >
      <GuideIndex search={search} phoneLayout={phoneLayout} />
      {phoneLayout && search.indexOpen && (
        <Sheet title={t('guide.index')} onClose={search.closeIndex}>
          <GuideTopicList search={search} />
        </Sheet>
      )}
      <GuideReading intro={guide.intro} topics={search.topics} phoneLayout={phoneLayout} paneRef={readingPane} />
    </div>
  );
  if (phoneLayout)
    return (
      <SheetPanelScope value="help">
        <Sheet full title={t('language.helpTitle')} backLabel={t('guide.back')} onClose={onBack}>
          {content}
        </Sheet>
      </SheetPanelScope>
    );

  return (
    <div data-workspace-screen="help" className="fixed inset-0 z-10">
      <EditorScreen
        toolbar={null}
        header={
          <PageHeader back={<BackButton label={t('guide.back')} onClick={onBack} />} actions={<ThemeToggle />}>
            <PageTitle ref={title} title={t('language.helpTitle')} />
          </PageHeader>
        }
      >
        {content}
      </EditorScreen>
    </div>
  );
}
