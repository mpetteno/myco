import { useRef } from 'react';

import type { GuideSearch } from '@/features/guide/types/guideSearch';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Chevron } from '@/shared/ui/Chevron';
import { StatusText } from '@/shared/ui/StatusText';
import { TextField } from '@/shared/ui/TextField';

import { GuideTopicList } from './GuideTopicList';

type Props = { search: GuideSearch; phoneLayout: boolean };

export function GuideIndex({ search, phoneLayout }: Props) {
  const { t } = useI18n();
  const searchField = useRef<HTMLInputElement>(null);
  const { query, indexOpen, updateSearch } = search;
  return (
    <aside
      aria-label={t('guide.index')}
      className="flex max-h-[50%] min-h-0 min-w-0 shrink-0 flex-col border-b border-stone-200 bg-white md:max-h-none md:border-r md:border-b-0 dark:border-stone-800 dark:bg-stone-900"
    >
      <div className="shrink-0 space-y-2 px-4 py-3 md:px-5 md:pt-6">
        {!phoneLayout && <h2 className="hidden text-base font-semibold md:block">{t('guide.index')}</h2>}
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <TextField
              ref={searchField}
              id="guide-search"
              type="search"
              label={t('guide.search')}
              value={query}
              onChange={(event) => updateSearch(event.target.value)}
            />
          </div>
          {!phoneLayout && <GuideIndexToggle search={search} />}
        </div>
        {phoneLayout && (
          <Button variant="secondary" width="auto" aria-haspopup="dialog" onClick={search.openIndex}>
            {t('guide.index')}
          </Button>
        )}
        {query && (
          <Button
            variant="secondary"
            onClick={() => {
              updateSearch('');
              searchField.current?.focus();
            }}
          >
            {t('guide.clear')}
          </Button>
        )}
        <StatusText>{search.terms.length > 0 && matchStatus(search.topics.length, t)}</StatusText>
      </div>
      {!phoneLayout && (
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
function GuideIndexToggle({ search: { indexOpen, toggleIndex } }: { search: GuideSearch }) {
  const { t } = useI18n();
  return (
    <Button
      variant="secondary"
      width="auto"
      aria-expanded={indexOpen}
      aria-controls="guide-topic-list"
      className="flex max-w-[48%] items-center gap-1 text-left md:hidden"
      onClick={toggleIndex}
    >
      {t('guide.index')}
      <Chevron className={indexOpen ? 'rotate-180' : ''} />
    </Button>
  );
}

// How many topics match the search.
function matchStatus(count: number, t: Translator): string {
  if (count === 0) return t('guide.noMatches');
  return count === 1 ? t('guide.oneMatch') : t('guide.matches', { count });
}
