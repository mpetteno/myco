import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import type { PlantingSuggestion } from '@/domain/advice/suggestionCandidates';
import { useAdviceText } from '@/features/advice/hooks/useAdviceText';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Disclosure } from '@/shared/ui/Disclosure';

import { AdviceReasons } from './AdviceReasons';
import { type WindowContext, CropWindows } from './CropWindows';

// How many suggested crops are listed before "show more".
const CANDIDATES_SHOWN = 5;

export function CropChoices({
  candidates,
  mixed,
  apply,
  disabled,
  ...windowContext
}: WindowContext & {
  candidates: readonly PlantingSuggestion[];
  mixed?: boolean;
  apply?: (candidate: PlantingSuggestion) => void;
  disabled?: boolean;
}) {
  const { t } = useI18n();
  const { name } = useAdviceText();
  const [expanded, setExpanded] = useState(false);
  const list = useRef<HTMLDivElement>(null);

  // The button goes as the rest appears, so the focus goes to the first idea it brought.
  function showMore() {
    flushSync(() => setExpanded(true));
    list.current?.querySelectorAll('article')[CANDIDATES_SHOWN]?.focus();
  }

  return (
    <div ref={list} className="space-y-3">
      <h4 className="font-medium">{t(mixed ? 'suggestions.componentCandidates' : 'suggestions.candidates')}</h4>
      {!candidates.length && <p>{t('suggestions.empty')}</p>}
      {(expanded ? candidates : candidates.slice(0, CANDIDATES_SHOWN)).map((candidate) => (
        <article
          aria-label={name(candidate)}
          key={candidate.id}
          tabIndex={-1}
          className="space-y-2 rounded-xl border border-stone-200 p-3 dark:border-stone-700"
        >
          <h5 className="font-semibold">{name(candidate)}</h5>
          {candidate.category === 'green_manure' && <p className="text-xs">{t('suggestions.greenManure')}</p>}
          <CropWindows candidate={candidate} {...windowContext} />
          <AdviceReasons items={candidate.reasons.filter((reason) => reason.caution)} />
          {candidate.reasons.some((reason) => !reason.caution) && (
            <Disclosure inline title={t('planning.why')}>
              <AdviceReasons items={candidate.reasons.filter((reason) => !reason.caution)} />
            </Disclosure>
          )}
          {apply && candidate.action && (
            <Button variant="secondary" disabled={disabled} onClick={() => apply(candidate)}>
              {t(applyLabel(candidate, mixed))}
            </Button>
          )}
        </article>
      ))}
      {!expanded && candidates.length > CANDIDATES_SHOWN && (
        <Button variant="secondary" onClick={showMore}>
          {t('suggestions.more')}
        </Button>
      )}
    </div>
  );
}

function applyLabel(candidate: PlantingSuggestion, mixed?: boolean): TranslationKey {
  if (mixed) return 'suggestions.replaceComponent';
  return candidate.category === 'green_manure' ? 'suggestions.useMixture' : 'suggestions.use';
}
