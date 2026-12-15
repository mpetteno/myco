import { MAX_MONTH_WINDOWS } from '@/domain/catalogue/calendarMonths';
import type { MonthWindow } from '@/domain/catalogue/calendarMonths';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

import { MonthField } from './MonthField';

type Props = {
  windows: readonly MonthWindow[];
  disabled: boolean;
  onChange: (windows: readonly MonthWindow[]) => void;
};

export function CalendarWindowsField({ windows, disabled, onChange }: Props) {
  const { t } = useI18n();
  return (
    <fieldset className="space-y-2">
      <legend>{t('catalogue.monthWindows')}</legend>
      {windows.map((window, index) => (
        // oxlint-disable-next-line react/no-array-index-key -- the rows have no identity and every field is controlled; by position, the focus stays on the same control when a row is removed
        <div key={index} className="grid grid-cols-2 items-end gap-2">
          {(['start_month', 'end_month'] as const).map((key) => (
            <MonthField
              key={key}
              id={`window-${index}-${key}`}
              label={t(key === 'start_month' ? 'catalogue.startMonth' : 'catalogue.endMonth')}
              required
              disabled={disabled}
              value={String(window[key])}
              onChange={(e) =>
                onChange(windows.map((item, i) => (i === index ? { ...item, [key]: Number(e.target.value) } : item)))
              }
            />
          ))}
          <Button
            type="button"
            variant="secondary"
            disabled={disabled}
            onClick={() => onChange(windows.filter((_, i) => i !== index))}
          >
            {t('catalogue.removeWindow')}
          </Button>
        </div>
      ))}
      <Button
        type="button"
        variant="secondary"
        disabled={disabled || windows.length >= MAX_MONTH_WINDOWS}
        onClick={() => onChange([...windows, { start_month: 1, end_month: 1 }])}
      >
        {t('catalogue.addWindow')}
      </Button>
      <p className="text-sm">{t('catalogue.noWindows')}</p>
    </fieldset>
  );
}
