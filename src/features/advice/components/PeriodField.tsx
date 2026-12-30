import type { AdvicePeriod } from '@/domain/advice/advicePeriod';
import { offeredPeriods, periodKey } from '@/domain/advice/advicePeriod';
import { useToday } from '@/shared/hooks/useToday';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { SelectField } from '@/shared/ui/SelectField';

const periodLabels = { spring: 'suggestions.spring', autumn: 'suggestions.autumn' } as const;

/** The season being planned: the one going on or one of the next three. */
export function PeriodField({
  id,
  value,
  onChoose,
}: {
  id: string;
  value: AdvicePeriod;
  onChoose: (period: AdvicePeriod) => void;
}) {
  const { t } = useI18n();
  const periods = offeredPeriods(useToday());

  function choose(key: string) {
    const period = periods.find((item) => periodKey(item) === key);
    if (period) onChoose(period);
  }

  return (
    <SelectField
      id={id}
      label={t('suggestions.period')}
      value={periodKey(value)}
      onChange={(event) => choose(event.target.value)}
    >
      {periods.map((period) => (
        <option key={periodKey(period)} value={periodKey(period)}>
          {t(periodLabels[period.season], { year: String(period.year) })}
        </option>
      ))}
    </SelectField>
  );
}
