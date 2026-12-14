import { useId } from 'react';

import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

export function AdviceDate({
  date,
  onChange,
  onToday,
}: {
  date: string;
  onChange: (day: string) => void;
  onToday: () => void;
}) {
  const { t } = useI18n();
  const id = useId();
  return (
    <div className="flex flex-wrap items-end gap-2">
      <label className="min-w-0 flex-1 text-sm" htmlFor={id}>
        {t('suggestions.date')}
        <input
          id={id}
          type="date"
          value={date}
          onChange={(event) => onChange(event.target.value)}
          className="block min-h-11 w-full rounded-lg border border-stone-300 bg-transparent px-2 dark:border-stone-700"
        />
      </label>
      <div>
        <Button variant="secondary" onClick={onToday}>
          {t('suggestions.today')}
        </Button>
      </div>
    </div>
  );
}
