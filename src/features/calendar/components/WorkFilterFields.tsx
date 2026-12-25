import { activityTypeLabels, activityTypes } from '@/domain/activities/activities';
import { workStatusLabels, workStatuses } from '@/domain/calendar/calendarEntries';
import type { CalendarFilters } from '@/features/calendar/types/workCalendar';
import { calendarScopeLabels, calendarScopes } from '@/features/calendar/utils/workScope';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { SelectField } from '@/shared/ui/SelectField';

// Every status or activity first, as ''.
const statusChoices = ['', ...workStatuses] as const;
const activityChoices = ['', ...activityTypes] as const;

type Props = {
  values: CalendarFilters;
  beds: ReadonlyMap<string, { gardenId: string; name: string }>;
  gardenName: (id: string) => string;
  onChange: (change: Partial<CalendarFilters>) => void;
};

export function WorkFilterFields({ values, beds, gardenName, onChange }: Props) {
  const { t } = useI18n();
  const phoneLayout = usePhoneLayout();
  return (
    <div className={`grid gap-3 ${phoneLayout ? '' : 'sm:grid-cols-2 lg:grid-cols-4'}`}>
      <SelectField
        id="work-gardens"
        label={t('gardens.title')}
        value={values.scope}
        values={calendarScopes}
        onChoose={(scope) => onChange({ scope, bedKey: '' })}
      >
        {calendarScopes.map((scope) => (
          <option key={scope} value={scope}>
            {t(calendarScopeLabels[scope])}
          </option>
        ))}
      </SelectField>
      <SelectField
        id="work-bed"
        label={t('calendar.bed')}
        value={values.bedKey}
        onChange={(event) => onChange({ bedKey: event.target.value })}
      >
        <option value="">{t('calendar.allBeds')}</option>
        {values.bedKey && !beds.has(values.bedKey) && <option value={values.bedKey}>{t('editor.bed')}</option>}
        {[...beds].map(([key, location]) => (
          <option key={key} value={key}>
            {gardenName(location.gardenId)} · {location.name}
          </option>
        ))}
      </SelectField>
      <SelectField
        id="work-status"
        label={t('calendar.status')}
        value={values.status}
        values={statusChoices}
        onChoose={(status) => onChange({ status })}
      >
        <option value="">{t('calendar.activeStatuses')}</option>
        {workStatuses.map((value) => (
          <option key={value} value={value}>
            {t(workStatusLabels[value])}
          </option>
        ))}
      </SelectField>
      <SelectField
        id="work-type"
        label={t('activity.typeLabel')}
        value={values.activity}
        values={activityChoices}
        onChoose={(activity) => onChange({ activity })}
      >
        <option value="">{t('calendar.allActivities')}</option>
        {activityTypes.map((type) => (
          <option key={type} value={type}>
            {t(activityTypeLabels[type])}
          </option>
        ))}
      </SelectField>
    </div>
  );
}
