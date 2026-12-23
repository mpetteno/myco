import { monthName } from '@/domain/catalogue/calendarMonths';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { MONTHS_PER_YEAR } from '@/shared/units/days';

// A month the entry can be done in, and one it cannot.
const activeClass = 'bg-green-200 font-semibold text-green-950 dark:bg-green-800 dark:text-green-50';
const inactiveClass = 'bg-stone-100 text-stone-500 dark:bg-stone-800 dark:text-stone-400';

type Props = {
  /** The entry's windows in words, the strip's name. */
  label: string;
  /** Whether the entry can be done in a month, 1 to 12. */
  isActive: (month: number) => boolean;
};

export function AnnualMonthStrip({ label, isActive }: Props) {
  const { locale } = useI18n();
  return (
    <div role="img" aria-label={label} className="grid grid-cols-12 gap-0.5">
      {Array.from({ length: MONTHS_PER_YEAR }, (_, monthIndex) => (
        <span
          key={monthIndex}
          title={monthName(monthIndex + 1, locale, 'long')}
          className={`rounded py-2 text-center text-[10px] sm:text-xs ${isActive(monthIndex + 1) ? activeClass : inactiveClass}`}
        >
          {monthName(monthIndex + 1, locale).slice(0, 1)}
        </span>
      ))}
    </div>
  );
}
