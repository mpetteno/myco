import { MONTHS_PER_YEAR } from '@/domain/calendar/days';
import type { CalendarFilters } from '@/features/catalogue/reference/types/growingCalendar';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

import { MonthField } from './MonthField';

type Props = {
  filters: CalendarFilters;
};

export function CalendarViewControls({ filters }: Props) {
  const { t } = useI18n();
  const { annual, setAnnual, month, setMonth } = filters;
  return (
    <>
      <div className="grid grid-cols-2 gap-2" aria-label={t('seasonal.view')}>
        <Button variant={annual ? 'secondary' : 'primary'} aria-pressed={!annual} onClick={() => setAnnual(false)}>
          {t('seasonal.monthly')}
        </Button>
        <Button variant={annual ? 'primary' : 'secondary'} aria-pressed={annual} onClick={() => setAnnual(true)}>
          {t('seasonal.annual')}
        </Button>
      </div>
      {!annual && (
        <div className="space-y-3">
          <div className="grid grid-cols-[auto_1fr_auto_auto] items-end gap-2">
            <Button
              variant="secondary"
              aria-label={t('seasonal.previousMonth')}
              onClick={() => setMonth(month === 1 ? MONTHS_PER_YEAR : month - 1)}
            >
              ←
            </Button>
            <MonthField
              id="growing-month"
              label={t('seasonal.month')}
              value={month}
              onChange={(event) => setMonth(Number(event.target.value))}
            />
            <Button
              variant="secondary"
              aria-label={t('seasonal.nextMonth')}
              onClick={() => setMonth((month % MONTHS_PER_YEAR) + 1)}
            >
              →
            </Button>
            <Button variant="secondary" onClick={() => setMonth(new Date().getMonth() + 1)}>
              {t('suggestions.today')}
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
