import type { GardenListItem } from '@/domain/gardens/gardenDocument';
import type { CalendarFilters } from '@/features/calendar/types/workCalendar';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { CheckboxField } from '@/shared/ui/CheckboxField';

type Props = {
  gardens: readonly GardenListItem[];
  values: CalendarFilters;
  onChange: (change: Partial<CalendarFilters>) => void;
};

export function GardenChoice({ gardens, values, onChange }: Props) {
  const { t } = useI18n();
  if (values.scope !== 'selected') return null;
  return (
    <fieldset className="flex flex-wrap gap-3 rounded-lg border border-stone-200 p-3 dark:border-stone-700">
      <legend className="text-sm font-medium">{t('calendar.chooseGardens')}</legend>
      {gardens.map((item) => (
        <CheckboxField
          key={item.id}
          label={item.name}
          checked={values.selected.includes(item.id)}
          onChange={(event) =>
            onChange({
              selected: event.target.checked
                ? [...values.selected, item.id]
                : values.selected.filter((id) => id !== item.id),
              bed: '',
            })
          }
        />
      ))}
    </fieldset>
  );
}
