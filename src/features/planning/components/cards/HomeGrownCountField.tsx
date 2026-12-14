import { useState } from 'react';

import { useI18n } from '@/shared/i18n/I18nProvider';
import { plainInput } from '@/shared/ui/classNames';

export function HomeGrownCountField({
  count,
  maximum,
  onCount,
}: {
  count: number;
  maximum: number;
  onCount: (count: number) => void;
}) {
  const { t } = useI18n();
  const [blank, setBlank] = useState(false);
  return (
    <label className="block text-sm">
      {t('timeline.plannedHomeGrown')}
      <input
        type="number"
        inputMode="numeric"
        min={0}
        step={1}
        max={maximum}
        className={plainInput}
        value={blank && count === 0 ? '' : count}
        onBlur={() => setBlank(false)}
        onChange={(event) => {
          const text = event.target.value;
          const value = Number(text);
          if (Number.isSafeInteger(value) && value >= 0 && value <= maximum) {
            setBlank(text === '');
            if (value !== count) onCount(value);
          }
        }}
      />
    </label>
  );
}
