import { MonthField } from '@/features/catalogue/components/MonthField';
import type {
  SeasonalFilterChange,
  SeasonalFilterValues,
} from '@/features/catalogue/seasonal-guidance/types/seasonalGuidance';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { MONTHS_PER_YEAR } from '@/shared/units/days';

type Props = {
  filters: SeasonalFilterValues;
  onChange: SeasonalFilterChange;
};

export function CalendarViewControls({ filters, onChange }: Props) {
  const { t } = useI18n();
  const { annual, month } = filters;
  const setAnnual = (value: boolean) => onChange({ annual: value });
  const setMonth = (value: number) => onChange({ month: value });
  return (
    <>
      <div role="group" className="grid grid-cols-2 gap-2" aria-label={t('seasonal.view')}>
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
