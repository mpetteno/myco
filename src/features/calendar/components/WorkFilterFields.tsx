import { activityTypeLabels, activityTypes, workStatusLabels, workStatuses } from '@/domain/activities/workModel';
import type { CalendarFilters } from '@/features/calendar/types/workCalendar';
import { calendarScopeLabels, calendarScopes } from '@/features/calendar/utils/workScope';
import type { CalendarScope } from '@/features/calendar/utils/workScope';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { isOneOf, oneOfOrAny } from '@/shared/types/isOneOf';
import { SelectField } from '@/shared/ui/SelectField';

type Props = {
  values: CalendarFilters;
  beds: ReadonlyMap<string, { gardenId: string; name: string }>;
  gardenName: (id: string) => string;
  phone: boolean;
  onChange: (change: Partial<CalendarFilters>) => void;
};

export function WorkFilterFields({ values, beds, gardenName, phone, onChange }: Props) {
  const { t } = useI18n();
  return (
    <div className={`grid gap-3 ${phone ? '' : 'sm:grid-cols-2 lg:grid-cols-4'}`}>
      <SelectField
        id="work-gardens"
        label={t('workspace.gardens')}
        value={values.scope}
        onChange={(event) => onChange({ scope: chosenScope(event.target.value), bed: '' })}
      >
        {calendarScopes.map((scope) => (
          <option key={scope} value={scope}>
            {t(calendarScopeLabels[scope])}
          </option>
        ))}
      </SelectField>
      <SelectField
        id="work-bed"
        label={t('record.bedLabel')}
        value={values.bed}
        onChange={(event) => onChange({ bed: event.target.value })}
      >
        <option value="">{t('calendar.allBeds')}</option>
        {values.bed && !beds.has(values.bed) && <option value={values.bed}>{t('editor.bed')}</option>}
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
        onChange={(event) => onChange({ status: oneOfOrAny(workStatuses, event.target.value) })}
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
        label={t('timeline.type')}
        value={values.activity}
        onChange={(event) => onChange({ activity: oneOfOrAny(activityTypes, event.target.value) })}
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

// The scope the field chose; it offers no other.
const chosenScope = (value: string): CalendarScope => (isOneOf(calendarScopes, value) ? value : 'current');
