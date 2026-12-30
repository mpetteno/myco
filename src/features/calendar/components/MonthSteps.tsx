import { useMonthGrid } from '@/features/calendar/hooks/monthGridContext';
import { monthAfter } from '@/features/calendar/utils/monthDays';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { FIRST_MONTH, LAST_MONTH, monthOf } from '@/shared/units/days';

import { MonthHeader } from './MonthHeader';

type Props = {
  onMonth: (month: string) => void;
  /** Without it the header has no Today button. */
  onToday?: () => void;
};

/** The header of a month grid whose arrows move one month, as far back as the grid's first day allows. */
export function MonthSteps({ onMonth, onToday }: Props) {
  const { t } = useI18n();
  const { month, minDay } = useMonthGrid();
  const firstMonth = (minDay && monthOf(minDay)) || FIRST_MONTH;
  function step(delta: number) {
    const next = monthAfter(month, delta);
    if (next) onMonth(next);
  }
  return (
    <MonthHeader
      previousLabel={t('calendar.previousMonth')}
      nextLabel={t('calendar.nextMonth')}
      onPrevious={month === firstMonth ? undefined : () => step(-1)}
      onNext={month === LAST_MONTH ? undefined : () => step(1)}
      onToday={onToday}
    />
  );
}
