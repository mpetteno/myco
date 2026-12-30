import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import type { PlantingSuggestion } from '@/domain/advice/suggestionCandidates';
import type { ChoosingIdeas } from '@/features/advice/types/choosingIdeas';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { subduedText } from '@/shared/ui/classNames';
import { Disclosure } from '@/shared/ui/Disclosure';

import { IdeaRow } from './IdeaRow';

// How many ideas of a group are listed before "show more".
const IDEAS_SHOWN = 5;

export function IdeaGroup({
  title,
  ideas,
  folded,
  choosing,
}: {
  title: string;
  ideas: readonly PlantingSuggestion[];
  /** Closed until it is asked for. */
  folded?: boolean;
  choosing: ChoosingIdeas;
}) {
  const { t } = useI18n();
  const [expanded, setExpanded] = useState(false);
  // A closed group opens to begin with when it holds what the draft has in the area.
  const [holdsPlanned] = useState(() => ideas.some((idea) => idea.planned));
  const list = useRef<HTMLUListElement>(null);
  if (!ideas.length) return null;

  // The button goes as the rest appears, so the focus goes to the first idea it brought.
  function showMore() {
    flushSync(() => setExpanded(true));
    list.current?.children[IDEAS_SHOWN]?.querySelector('summary')?.focus();
  }

  const heading = `text-xs font-semibold tracking-wide uppercase ${subduedText}`;
  const rows = (
    <div className="space-y-2">
      <ul
        ref={list}
        aria-label={title}
        className="divide-y divide-stone-200 rounded-xl border border-stone-200 px-3 dark:divide-stone-700 dark:border-stone-700"
      >
        {(expanded ? ideas : ideas.slice(0, IDEAS_SHOWN)).map((idea) => (
          <li key={idea.id} className="py-1">
            <IdeaRow idea={idea} choosing={choosing} />
          </li>
        ))}
      </ul>
      {!expanded && ideas.length > IDEAS_SHOWN && (
        <Button variant="secondary" onClick={showMore}>
          {t('suggestions.more')}
        </Button>
      )}
    </div>
  );
  return folded ? (
    <Disclosure
      inline
      open={holdsPlanned || undefined}
      title={<span className={heading}>{t('suggestions.counted', { title, count: ideas.length })}</span>}
    >
      {rows}
    </Disclosure>
  ) : (
    <section className="space-y-1.5">
      <h5 className={heading}>{title}</h5>
      {rows}
    </section>
  );
}
