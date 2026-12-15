import { isoMonth, LAST_MONTH, monthOf } from '@/domain/calendar/days';
import { parseDay } from '@/domain/records/gardenHistory';
import type { MonthGridDisplay, MonthGridNavigation } from '@/features/calendar/types/monthGrid';
import { useI18n } from '@/shared/i18n/I18nProvider';

type Props = {
  month: string;
  navigation: MonthGridNavigation;
  display: MonthGridDisplay;
  minDay?: string;
};

export function MonthHeader({ month, navigation, display, minDay }: Props) {
  const { t, locale } = useI18n();
  const { disabled = false, compact = false, showToday = true } = display;
  const { onMonth, onToday, records } = navigation;
  const first = parseDay(`${month}-01`)!;
  function step(delta: number) {
    const next = new Date(first);
    next.setUTCMonth(next.getUTCMonth() + delta);
    const value = isoMonth(next);
    if (/^\d{4}-\d{2}$/.test(value) && value >= '0001-01') onMonth?.(value);
  }
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        className="min-h-11 min-w-11 cursor-pointer rounded-lg focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-40"
        aria-label={t(records ? 'workspace.previousRecord' : 'timeline.previousMonth')}
        disabled={disabled || (records ? !records.previous : month === ((minDay && monthOf(minDay)) || '0001-01'))}
        onClick={records ? records.previous : () => step(-1)}
      >
        ←
      </button>
      <h2 className="min-w-0 flex-1 text-center font-semibold wrap-anywhere" aria-live="polite">
        {first.toLocaleDateString(locale, { month: compact ? 'short' : 'long', year: 'numeric', timeZone: 'UTC' })}
      </h2>
      <button
        type="button"
        className="min-h-11 min-w-11 cursor-pointer rounded-lg focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-40"
        aria-label={t(records ? 'workspace.nextRecord' : 'timeline.nextMonth')}
        disabled={disabled || (records ? !records.next : month === LAST_MONTH)}
        onClick={records ? records.next : () => step(1)}
      >
        →
      </button>
      {showToday && (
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
