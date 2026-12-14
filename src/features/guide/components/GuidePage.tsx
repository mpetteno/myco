import { useLayoutEffect, useRef, useState } from 'react';

import { englishGuide } from '@/features/guide/utils/guideContent.en';
import { italianGuide } from '@/features/guide/utils/guideContent.it';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { ThemeToggle } from '@/shared/theme/ThemeToggle';
import { Button } from '@/shared/ui/Button';
import { EditorScreen } from '@/shared/ui/EditorScreen';
import { PageHeader } from '@/shared/ui/PageHeader';
import { Sheet } from '@/shared/ui/Sheet';
import { TextField } from '@/shared/ui/TextField';

export function GuidePage({ onBack }: { onBack: () => void }) {
  const { locale, t } = useI18n();
  const phone = usePhoneLayout();
  const guide = locale === 'it' ? italianGuide : englishGuide;
  const [query, setQuery] = useState('');
  const [indexOpen, setIndexOpen] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const readingPane = useRef<HTMLDivElement>(null);
  const terms = searchText(query).split(' ').filter(Boolean);
  const topics = Object.entries(guide.topics).filter(([, topic]) => {
    if (!terms.length) return true;
    const text = searchText([topic.title, topic.summary, ...topic.details, topic.keywords].join(' '));
    return terms.every((term) => text.includes(term));
  });

  useLayoutEffect(() => {
    title.current?.focus({ preventScroll: true });
  }, []);

  function updateSearch(value: string) {
    setQuery(value);
    if (!phone && value.trim()) setIndexOpen(true);
    const pane = phone ? readingPane.current?.closest('[data-phone-overlay] [data-page-scroll]') : readingPane.current;
    if (pane) pane.scrollTop = 0;
  }

  function jumpToTopic(id: string) {
    const heading = document.getElementById(`guide-topic-${id}`);
    setIndexOpen(false);
    requestAnimationFrame(() => {
      heading?.focus({ preventScroll: true });
      heading?.scrollIntoView?.({ block: 'start' });
    });
  }

  const topicList =
    topics.length > 0 ? (
      <nav aria-label={t('guide.index')}>
        <ul className="grid gap-x-2 md:grid-cols-1">
          {topics.map(([id, topic]) => (
            <li key={id} className="min-w-0">
              <button
                type="button"
                className="min-h-11 w-full cursor-pointer rounded-md px-2 py-1.5 text-left text-sm leading-snug text-green-800 underline-offset-2 hover:bg-green-50 hover:underline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-green-600 dark:text-green-400 dark:hover:bg-green-950"
                onClick={() => jumpToTopic(id)}
              >
                {topic.title}
              </button>
            </li>
          ))}
        </ul>
      </nav>
    ) : (
      <p className="text-sm">{t('guide.noMatches')}</p>
    );

  const topicIndex = (
    <Button variant="secondary" width="auto" aria-haspopup="dialog" onClick={() => setIndexOpen(true)}>
      {t('guide.index')}
    </Button>
  );
  const content = (
    <div
      className={
        phone
          ? 'flex min-h-0 flex-1 flex-col'
          : 'flex min-h-0 flex-1 flex-col md:grid md:grid-cols-[clamp(15rem,22vw,21rem)_minmax(0,1fr)]'
      }
    >
      <aside
        aria-label={t('guide.index')}
        className="flex max-h-[50%] min-h-0 min-w-0 shrink-0 flex-col border-b border-stone-200 bg-white md:max-h-none md:border-r md:border-b-0 dark:border-stone-800 dark:bg-stone-900"
      >
        <div className="shrink-0 space-y-2 px-4 py-3 md:px-5 md:pt-6">
          {!phone && <h2 className="hidden text-base font-semibold md:block">{t('guide.index')}</h2>}
          <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <TextField
                ref={search}
                id="guide-search"
                type="search"
                label={t('guide.search')}
                value={query}
                onChange={(event) => updateSearch(event.target.value)}
              />
            </div>
            {!phone && (
              <button
                type="button"
                aria-expanded={indexOpen}
                aria-controls="guide-topic-list"
                className="flex min-h-12 max-w-[48%] shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-stone-300 px-2.5 text-left text-sm font-medium hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-green-600 md:hidden dark:border-stone-700 dark:hover:bg-stone-800"
                onClick={() => setIndexOpen(!indexOpen)}
              >
                {t('guide.index')}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 16 16"
                  width="16"
                  height="16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  className={`shrink-0 ${indexOpen ? 'rotate-180' : ''}`}
                >
                  <path d="m4 6 4 4 4-4" />
                </svg>
              </button>
            )}
          </div>
          {phone && topicIndex}
          {query && (
            <Button
              variant="secondary"
              onClick={() => {
                updateSearch('');
                search.current?.focus();
              }}
            >
              {t('guide.clear')}
            </Button>
          )}
          <p role="status" className="text-sm text-stone-600 empty:sr-only dark:text-stone-400">
            {terms.length > 0 &&
              (topics.length === 0
                ? t('guide.noMatches')
                : topics.length === 1
                  ? t('guide.oneMatch')
                  : t('guide.matches', { count: topics.length }))}
          </p>
        </div>
        {!phone && (
          <div
            id="guide-topic-list"
            className={`${indexOpen ? 'block' : 'hidden'} min-h-0 overflow-y-auto overscroll-contain px-3 pb-3 md:block md:px-4 md:pb-5`}
          >
            {topicList}
          </div>
        )}
      </aside>
      {phone && indexOpen && (
        <Sheet title={t('guide.index')} onClose={() => setIndexOpen(false)}>
          {topicList}
        </Sheet>
      )}
      <div
        ref={readingPane}
        data-page-scroll
        className={
          phone
            ? 'min-w-0 pt-5'
            : 'min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-5 pb-[max(2rem,env(safe-area-inset-bottom))] sm:px-6 md:px-8 md:pt-7 xl:px-10'
        }
      >
        <section
          aria-labelledby="guide-start"
          className="space-y-3 border-b border-stone-200 pb-6 dark:border-stone-800"
        >
          <h2 id="guide-start" className="text-xl font-semibold md:text-2xl">
            {t('guide.start')}
          </h2>
          <p className="max-w-[100ch] text-sm leading-relaxed sm:text-base">{guide.intro.description}</p>
          <ol className="max-w-[100ch] list-decimal space-y-1 pl-5 text-sm leading-relaxed text-stone-700 dark:text-stone-300">
            {guide.intro.workflow.map((step) => (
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

function searchText(value: string) {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}
