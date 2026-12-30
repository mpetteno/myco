import type { CareToCome } from '@/domain/calendar/careAfterPlanting';
import { careThenText } from '@/domain/calendar/careThenText';
import { careCropsText, careName, careWhenText } from '@/features/calendar/utils/careText';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { subduedText } from '@/shared/ui/classNames';
import { Hint } from '@/shared/ui/Hint';

type Props = {
  title: string;
  /** What the days are worked out from, said under the title. */
  hint?: string;
  rows: readonly CareToCome[];
  /** Names the crops of each care, where the list is for several. */
  showCrops?: boolean;
};

/**
 * Care that is to come, a line each: what it is and the day it is first asked for, with how
 * often it comes back. It is read, not done from here: care to do has its own list
 * (CareDueSection). Nothing is drawn without rows.
 */
export function CareToComeList({ title, hint, rows, showCrops = false }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const words = { t, locale, display };
  if (!rows.length) return null;
  return (
    <section aria-label={title} className="space-y-2 text-sm">
      <h3 className="font-semibold">{title}</h3>
      {hint && <Hint size="sm">{hint}</Hint>}
      <ul className="space-y-1">
        {rows.map((row) => (
          <li key={row.rule.id} className="break-words">
            <span className="font-medium">{careName(row, words)}</span>
            <span className={subduedText}>
              {' · '}
              {[
                showCrops && careCropsText(row, words),
                careWhenText(row, words),
                row.secondDate && careThenText(row.rule, words, row.secondDate),
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
