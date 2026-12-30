import type { Activity, ActivityStatus } from '@/domain/activities/activities';
import { withAreaNumbers } from '@/domain/activities/areaMark';
import { ActivityWorkPreview } from '@/features/calendar/components/ActivityWorkPreview';
import { WorkAmendments } from '@/features/calendar/components/WorkAmendments';
import { activityPlaceLabel } from '@/features/calendar/utils/activityPlace';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { formatDay } from '@/shared/units/days';

const dayLabels = {
  planned: 'activity.plannedOn',
  completed: 'record.doneOn',
  cancelled: 'activity.cancelledOn',
} as const satisfies Record<ActivityStatus, TranslationKey>;

type Props = { activity: Activity; date: string };

/** Work with no garden to draw, planned or done: its title, day, place, notes and instructions. */
export function WorkInWords({ activity, date }: Props) {
  const { t, locale } = useI18n();
  const notes = activity.status === 'completed' ? activity.completedNotes : activity.notes;
  return (
    <section className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
      <h2 className="font-semibold">{withAreaNumbers(activity.title, activity.areaNumbers)}</h2>
      <p className="text-sm">
        {t(dayLabels[activity.status], { date: formatDay(date, locale) })} · {activityPlaceLabel(activity, t)}
      </p>
      {notes && <p className="text-sm break-words whitespace-pre-wrap">{notes}</p>}
      <ActivityWorkPreview work={activity} />
      <WorkAmendments activity={activity} />
    </section>
  );
}
