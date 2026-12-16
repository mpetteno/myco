import type { GuideSearch } from '@/features/guide/types/guideSearch';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { TextField } from '@/shared/ui/TextField';

import { GuideTopicList } from './GuideTopicList';

type Props = { search: GuideSearch; phone: boolean };

export function GuideIndex({ search, phone }: Props) {
  // The React Compiler cannot compile this: it reads, while rendering, an object that holds a ref.
  'use no memo';
  const { t } = useI18n();
  const { query, indexOpen, updateSearch } = search;
  return (
    <aside
      aria-label={t('guide.index')}
      className="flex max-h-[50%] min-h-0 min-w-0 shrink-0 flex-col border-b border-stone-200 bg-white md:max-h-none md:border-r md:border-b-0 dark:border-stone-800 dark:bg-stone-900"
    >
      <div className="shrink-0 space-y-2 px-4 py-3 md:px-5 md:pt-6">
        {!phone && <h2 className="hidden text-base font-semibold md:block">{t('guide.index')}</h2>}
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <TextField
              ref={search.searchField}
              id="guide-search"
              type="search"
              label={t('guide.search')}
              value={query}
              onChange={(event) => updateSearch(event.target.value)}
            />
          </div>
          {!phone && <GuideIndexToggle search={search} />}
        </div>
        {phone && (
          <Button variant="secondary" width="auto" aria-haspopup="dialog" onClick={() => search.setIndexOpen(true)}>
            {t('guide.index')}
          </Button>
        )}
        {query && (
          <Button
            variant="secondary"
            onClick={() => {
              updateSearch('');
              search.searchField.current?.focus();
            }}
          >
            {t('guide.clear')}
          </Button>
        )}
        <p role="status" className="text-sm text-stone-600 empty:sr-only dark:text-stone-400">
          {search.terms.length > 0 && matchStatus(search.topics.length, t)}
        </p>
      </div>
      {!phone && (
        <div
          id="guide-topic-list"
          className={`${indexOpen ? 'block' : 'hidden'} min-h-0 overflow-y-auto overscroll-contain px-3 pb-3 md:block md:px-4 md:pb-5`}
        >
          <GuideTopicList search={search} />
        </div>
      )}
    </aside>
  );
}

// The button that shows or hides the topic list on a narrow screen that is not a phone.
function GuideIndexToggle({ search: { indexOpen, setIndexOpen } }: { search: GuideSearch }) {
  const { t } = useI18n();
  return (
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
  );
}

// How many topics match the search.
function matchStatus(count: number, t: Translator): string {
  if (count === 0) return t('guide.noMatches');
  return count === 1 ? t('guide.oneMatch') : t('guide.matches', { count });
}
