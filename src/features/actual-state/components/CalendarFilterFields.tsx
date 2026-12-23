import { activityTypes, activityTypeLabels } from '@/domain/activities/activities';
import { workStatusLabels, workStatuses } from '@/domain/calendar/calendarEntries';
import type { CalendarFilterValues } from '@/features/actual-state/hooks/useCalendarFilters';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { SelectField } from '@/shared/ui/SelectField';

// Every status or activity first, as ''.
const statusChoices = ['', ...workStatuses] as const;
const activityChoices = ['', ...activityTypes] as const;

type Props = {
  values: CalendarFilterValues;
  /** The beds with work, by id; offered unless the calendar is limited to one bed. */
  bedChoices: ReadonlyMap<string, string>;
  bedId?: string;
  onChange: (values: CalendarFilterValues) => void;
};

/** The status, activity and bed the agenda is filtered by. */
export function CalendarFilterFields({ values, bedChoices, bedId, onChange }: Props) {
  const { t } = useI18n();
  return (
    <>
      <SelectField
        id="timeline-status"
        label={t('activity.statusLabel')}
        value={values.status}
        values={statusChoices}
        onChoose={(status) => onChange({ ...values, status })}
      >
        <option value="">{t('calendar.allStatuses')}</option>
        {workStatuses.map((value) => (
          <option key={value} value={value}>
            {t(workStatusLabels[value])}
          </option>
        ))}
      </SelectField>
      <SelectField
        id="timeline-activity"
        label={t('activity.typeLabel')}
        value={values.activity}
        values={activityChoices}
        onChoose={(activity) => onChange({ ...values, activity })}
      >
        <option value="">{t('calendar.allActivityTypes')}</option>
        {activityTypes.map((value) => (
          <option value={value} key={value}>
            {t(activityTypeLabels[value])}
          </option>
        ))}
      </SelectField>
      {!bedId && (bedChoices.size > 0 || values.bed) && (
        <div className="col-span-2">
          <SelectField
            id="timeline-bed"
            label={t('editor.bed')}
            value={values.bed}
            onChange={(event) => onChange({ ...values, bed: event.target.value })}
          >
            <option value="">{t('calendar.allBedsAndGarden')}</option>
            {values.bed && !bedChoices.has(values.bed) && <option value={values.bed}>{t('editor.bed')}</option>}
            {[...bedChoices].map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </SelectField>
        </div>
      )}
    </>
  );
}
