import type { CalendarActivity } from '@/domain/catalogue/referenceOptions';
import type {
  CalendarFilterChange,
  CalendarFilterValues,
} from '@/features/catalogue/growing-calendar/types/growingCalendar';
import { referenceText } from '@/features/catalogue/reference/utils/referenceText';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { SelectField } from '@/shared/ui/SelectField';
import { TextField } from '@/shared/ui/TextField';

type Props = {
  filters: CalendarFilterValues;
  onChange: CalendarFilterChange;
  activities: readonly CalendarActivity[];
  /** Whether the calendar is shown for a garden, which offers its crops only. */
  inGarden: boolean;
};

export function CalendarFilterFields({ filters, onChange, activities, inGarden }: Props) {
  const { t } = useI18n();
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          id="growing-search"
          label={t('seasonal.cropSearch')}
          type="search"
          value={filters.search}
          onChange={(event) => onChange({ search: event.target.value })}
        />
        <SelectField
          id="growing-activity"
          label={t('timeline.type')}
          value={filters.activity}
          onChange={(event) => onChange({ activity: event.target.value })}
        >
          <option value="">{t('calendar.allActivities')}</option>
          {activities.map((value) => (
            <option key={value} value={value}>
              {referenceText(t, value)}
            </option>
          ))}
        </SelectField>
      </div>
      {inGarden && (
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={filters.gardenOnly}
            onChange={(event) => onChange({ gardenOnly: event.target.checked })}
          />
          {t('seasonal.inGarden')}
        </label>
      )}
    </>
  );
}
