import { activityTypes, activityTypeLabels } from '@/domain/activities/activities';
import type { ActivityType } from '@/domain/activities/activities';
import { workStatusLabels, calendarStatuses } from '@/domain/calendar/calendarEntries';
import type { CalendarStatus } from '@/domain/calendar/calendarEntries';
import type { FeedFilters } from '@/features/calendar/types/calendarFeed';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { CheckboxField } from '@/shared/ui/CheckboxField';

type Props = {
  filters: FeedFilters;
  onToggleStatus: (status: CalendarStatus) => void;
  onToggleType: (type: ActivityType) => void;
  /** Ticks every type, or none when every one is ticked. */
  onToggleAllTypes: () => void;
  /** Set while a request runs or a reset or disable waits for confirmation. */
  locked: boolean;
  /** The choices are being saved. */
  saving: boolean;
  subscribed: boolean;
  onSave: () => void;
};

export function CalendarSyncFilters({
  filters,
  onToggleStatus,
  onToggleType,
  onToggleAllTypes,
  locked,
  saving,
  subscribed,
  onSave,
}: Props) {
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
          <CheckboxField
            key={status}
            label={t(workStatusLabels[status])}
            checked={filters.statuses.includes(status)}
            onChange={() => onToggleStatus(status)}
          />
        ))}
      </fieldset>
      <fieldset disabled={locked} className="grid grid-cols-2 gap-x-3">
        <legend className="font-semibold">{t('activity.typeLabel')}</legend>
        <Button variant="link" type="button" className="col-span-2 justify-self-start" onClick={onToggleAllTypes}>
          {t(allTypes ? 'calendarSync.clearTypes' : 'calendarSync.selectTypes')}
        </Button>
        {activityTypes.map((type) => (
          <CheckboxField
            key={type}
            label={t(activityTypeLabels[type])}
            checked={filters.activityTypes.includes(type)}
            onChange={() => onToggleType(type)}
          />
        ))}
      </fieldset>
      <div data-phone-form-actions>
        <Button
          type="submit"
          disabled={locked || !filters.statuses.length || !filters.activityTypes.length}
          busy={saving}
          busyLabel={t('common.saving')}
        >
          {t(subscribed ? 'calendarSync.save' : 'calendarSync.enable')}
        </Button>
      </div>
    </form>
  );
}
