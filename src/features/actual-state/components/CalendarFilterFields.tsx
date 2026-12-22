import { activityTypes, activityTypeLabels, workStatusLabels, workStatuses } from '@/domain/activities/workModel';
import type { CalendarFilterValues } from '@/features/actual-state/hooks/useCalendarFilters';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { oneOfOrAny } from '@/shared/types/isOneOf';
import { SelectField } from '@/shared/ui/SelectField';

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
        label={t('workspace.activityStatus')}
        value={values.status}
        onChange={(event) => onChange({ ...values, status: oneOfOrAny(workStatuses, event.target.value) })}
      >
        <option value="">{t('workspace.allStatuses')}</option>
        {workStatuses.map((value) => (
          <option key={value} value={value}>
            {t(workStatusLabels[value])}
          </option>
        ))}
      </SelectField>
      <SelectField
        id="timeline-activity"
        label={t('timeline.type')}
        value={values.activity}
        onChange={(event) => onChange({ ...values, activity: oneOfOrAny(activityTypes, event.target.value) })}
      >
        <option value="">{t('workspace.allActivities')}</option>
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
            <option value="">{t('workspace.allBeds')}</option>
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
