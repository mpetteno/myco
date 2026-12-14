import { activityTypes, activityTypeLabels, workStatusLabels, calendarStatuses } from '@/domain/activities/workModel';
import type { Filters } from '@/features/calendar/api/calendarSyncRepository';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

type Props = {
  filters: Filters;
  onFiltersChange: (update: (current: Filters) => Filters) => void;
  /** Set while a request runs or a reset or disable waits for confirmation. */
  locked: boolean;
  subscribed: boolean;
  onSave: () => void;
};

export function CalendarSyncFilters({ filters, onFiltersChange, locked, subscribed, onSave }: Props) {
  const { t } = useI18n();
  const allTypes = filters.activityTypes.length === activityTypes.length;
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      <fieldset disabled={locked} className="space-y-1">
        <legend className="font-semibold">{t('calendar.status')}</legend>
        {calendarStatuses.map((status) => (
          <label key={status} className="flex min-h-9 items-center gap-2">
            <input
              type="checkbox"
              checked={filters.statuses.includes(status)}
              onChange={() =>
                onFiltersChange((current) => ({ ...current, statuses: toggle(current.statuses, status) }))
              }
            />
            {t(workStatusLabels[status])}
          </label>
        ))}
      </fieldset>
      <fieldset disabled={locked} className="grid grid-cols-2 gap-x-3">
        <legend className="font-semibold">{t('timeline.type')}</legend>
        <button
          type="button"
          className="col-span-2 min-h-9 w-fit cursor-pointer underline"
          onClick={() =>
            onFiltersChange((current) => ({
              ...current,
              activityTypes: current.activityTypes.length === activityTypes.length ? [] : [...activityTypes],
            }))
          }
        >
          {t(allTypes ? 'calendarSync.clearTypes' : 'calendarSync.selectTypes')}
        </button>
        {activityTypes.map((type) => (
          <label key={type} className="flex min-h-9 items-center gap-2 break-words">
            <input
              type="checkbox"
              checked={filters.activityTypes.includes(type)}
              onChange={() =>
                onFiltersChange((current) => ({ ...current, activityTypes: toggle(current.activityTypes, type) }))
              }
            />
            {t(activityTypeLabels[type])}
          </label>
        ))}
      </fieldset>
      <div data-phone-form-actions>
        <Button type="submit" disabled={locked || !filters.statuses.length || !filters.activityTypes.length}>
          {t(subscribed ? 'calendarSync.save' : 'calendarSync.enable')}
        </Button>
      </div>
    </form>
  );
}

function toggle<T>(values: readonly T[], item: T) {
  return values.includes(item) ? values.filter((value) => value !== item) : [...values, item];
}
