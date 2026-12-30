import type { Ref } from 'react';

import type { GuideEntry, GuideIntro } from '@/features/guide/types/guideSearch';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useI18n } from '@/shared/i18n/I18nProvider';

type Props = {
  intro: GuideIntro;
  /** The topics to read: all of them, or the ones the search found. */
  topics: readonly GuideEntry[];
  paneRef: Ref<HTMLDivElement>;
};

export function GuideReading({ intro, topics, paneRef }: Props) {
  const { t } = useI18n();
  const phoneLayout = usePhoneLayout();
  return (
    <div
      ref={paneRef}
      data-page-scroll
      className={
        phoneLayout
          ? 'min-w-0 pt-5'
          : 'min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-5 pb-[max(2rem,env(safe-area-inset-bottom))] sm:px-6 md:px-8 md:pt-7 xl:px-10'
      }
    >
      <section aria-labelledby="guide-start" className="space-y-3 border-b border-stone-200 pb-6 dark:border-stone-800">
        <h2 id="guide-start" className="text-xl font-semibold md:text-2xl">
          {t('guide.start')}
        </h2>
        <p className="max-w-[100ch] text-sm leading-relaxed sm:text-base">{intro.description}</p>
        <ol className="max-w-[100ch] list-decimal space-y-1 pl-5 text-sm leading-relaxed text-stone-700 dark:text-stone-300">
          {intro.workflow.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </section>
      <div className="divide-y divide-stone-200 dark:divide-stone-800">
        {topics.map(([id, topic]) => (
          <section key={id} aria-labelledby={`guide-topic-${id}`} className="space-y-3 py-6">
            <h2
              id={`guide-topic-${id}`}
              tabIndex={-1}
              className="scroll-mt-4 rounded-sm text-xl font-semibold focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-green-600"
            >
              {topic.title}
            </h2>
            <p className="max-w-[100ch] text-sm leading-relaxed sm:text-base">{topic.summary}</p>
            <ul className="max-w-[110ch] list-disc space-y-2 pl-5 text-sm leading-relaxed text-stone-700 dark:text-stone-300">
              {topic.details.map((detail) => (
                <li key={detail}>{detail}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
