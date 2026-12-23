import { fillLevels } from '@/domain/layout/composter';
import type { ComposterReadings } from '@/features/composters/hooks/useComposterReadings';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { SelectField } from '@/shared/ui/SelectField';
import { FULL_PERCENT } from '@/shared/units/percent';

type Props = { fill: ComposterReadings; disabled?: boolean; formatLevel: Intl.NumberFormat };

export function FillLevelForm({ fill, disabled, formatLevel }: Props) {
  const { t } = useI18n();
  const { selected, percent, loading, saving, conflict } = fill;

  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        void fill.save();
      }}
    >
      <SelectField
        id="composter-fill-level"
        label={t('composter.filled')}
        value={selected ?? ''}
        disabled={disabled || loading || saving || conflict}
        onChange={(event) =>
          fill.choose(fillLevels.find((level) => event.target.value !== '' && level === Number(event.target.value)))
        }
      >
        {percent === undefined && <option value="">{t('composter.noReading')}</option>}
        {fillLevels.map((level) => (
          <option key={level} value={level}>
            {formatLevel.format(level / FULL_PERCENT)}
          </option>
        ))}
      </SelectField>
      <Button
        type="submit"
        disabled={disabled || loading || conflict || selected === percent}
        busy={saving}
        busyLabel={t('common.saving')}
      >
        {t('composter.saveReading')}
      </Button>
    </form>
  );
}
