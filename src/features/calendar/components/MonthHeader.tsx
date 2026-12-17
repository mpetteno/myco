import { useMonthGrid } from '@/features/calendar/hooks/monthGridContext';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { parseDay } from '@/shared/units/days';

type Props = {
  previousLabel: string;
  nextLabel: string;
  /** Not given, the arrow is off. */
  onPrevious: (() => void) | undefined;
  onNext: (() => void) | undefined;
  /** With it a Today button follows the arrows. */
  onToday?: () => void;
};

const arrow =
  'min-h-11 min-w-11 cursor-pointer rounded-lg focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-40';

/** The name of the month between two arrows: what `MonthSteps` and `RecordSteps` draw. */
export function MonthHeader({ previousLabel, nextLabel, onPrevious, onNext, onToday }: Props) {
  const { t, locale } = useI18n();
  const { month, disabled, compact } = useMonthGrid();
  const first = parseDay(`${month}-01`)!;
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        className={arrow}
        aria-label={previousLabel}
        disabled={disabled || !onPrevious}
        onClick={onPrevious}
      >
        ←
      </button>
      <h2 className="min-w-0 flex-1 text-center font-semibold wrap-anywhere" aria-live="polite">
        {first.toLocaleDateString(locale, { month: compact ? 'short' : 'long', year: 'numeric', timeZone: 'UTC' })}
      </h2>
      <button type="button" className={arrow} aria-label={nextLabel} disabled={disabled || !onNext} onClick={onNext}>
        →
      </button>
      {onToday && (
        <button
          type="button"
          className="min-h-11 cursor-pointer rounded-lg px-2 text-sm underline"
          disabled={disabled}
          onClick={onToday}
        >
          {t('timeline.today')}
        </button>
      )}
    </div>
  );
}
