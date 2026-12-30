import type { PlantingActivity } from '@/domain/advice/activityTiming';
import type { PlantingSuggestion } from '@/domain/advice/suggestionCandidates';
import { formatWindows } from '@/domain/catalogue/calendarMonths';
import { useAdviceText } from '@/features/advice/hooks/useAdviceText';
import type { ChoosingIdeas } from '@/features/advice/types/choosingIdeas';
import { ideaWindows } from '@/features/advice/utils/ideaWindows';
import type { IdeaWindow } from '@/features/advice/utils/ideaWindows';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { subduedText, warningText } from '@/shared/ui/classNames';
import { Disclosure } from '@/shared/ui/Disclosure';
import { MONTHS_PER_YEAR, monthNumberOf, yearOf } from '@/shared/units/days';

import { IdeaChoice } from './IdeaChoice';

// What a line says of when, by the way the crop goes in.
const whenLabels = {
  seedbed_sowing: 'suggestions.rowSeedbed',
  direct_sowing: 'suggestions.rowSow',
  transplant: 'suggestions.rowTransplant',
} as const satisfies Record<PlantingActivity, TranslationKey>;

/**
 * An idea on one line, its name and the months it goes in, opened to read about it and plant it.
 * A line says so when the draft has the idea already, and a mixture when it is better not sown, as
 * no group says that of a mixture.
 */
export function IdeaRow({ idea, choosing }: { idea: PlantingSuggestion; choosing: ChoosingIdeas }) {
  const { t, locale } = useI18n();
  const { name } = useAdviceText();
  const next = nextWindow(ideaWindows(idea, choosing.windows).windows);
  const avoided = idea.category === 'green_manure' && idea.reasons.some((reason) => reason.caution);
  const when = next && t(whenLabels[next.activity], { months: formatWindows([monthsOfRange(next)], locale) });
  return (
    <article aria-label={name(idea)}>
      <Disclosure
        inline
        className="[&>summary>span]:flex-1"
        title={
          <span className="flex items-baseline justify-between gap-3">
            <span>{name(idea)}</span>
            {when && <span className={`shrink-0 text-xs font-normal ${subduedText}`}>{when}</span>}
          </span>
        }
        description={
          (idea.planned || avoided) && (
            <>
              {idea.planned && <span className="block">{t('suggestions.planned')}</span>}
              {avoided && <span className={`block ${warningText}`}>{t('suggestions.avoid')}</span>}
            </>
          )
        }
      >
        <IdeaChoice candidate={idea} choosing={choosing} />
      </Disclosure>
    </article>
  );
}

// The window a line says: of planting out and sowing in place, the one that opens first; the
// seedbed only for a crop with neither.
function nextWindow(windows: readonly IdeaWindow[]): IdeaWindow | undefined {
  const inPlace = windows.filter(({ activity }) => activity !== 'seedbed_sowing');
  const [first] = [...(inPlace.length ? inPlace : windows)].sort(
    (a, b) =>
      a.range.start.localeCompare(b.range.start) ||
      Number(a.activity !== 'transplant') - Number(b.activity !== 'transplant'),
  );
  return first;
}

// The months of a range of days; a range of a whole year ends in the month it starts in.
function monthsOfRange({ range: { start, end } }: IdeaWindow) {
  const first = monthNumberOf(start),
    last = monthNumberOf(end);
  return first === last && yearOf(start) !== yearOf(end)
    ? { start_month: 1, end_month: MONTHS_PER_YEAR }
    : { start_month: first, end_month: last };
}
