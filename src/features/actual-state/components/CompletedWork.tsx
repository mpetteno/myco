import type { ShownState } from '@/features/actual-state/utils/shownState';
import { ActivityWorkPreview } from '@/features/calendar/components/ActivityWorkPreview';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { formatDay } from '@/shared/units/days';

export function CompletedWork({
  activity,
  date,
}: {
  activity: Extract<ShownState, { kind: 'work' }>['activity'];
  date: string;
}) {
  const { t, locale } = useI18n();
  return (
    <section className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
      <h2 className="font-semibold">{activity.title}</h2>
      <p className="text-sm">
        {t('record.doneOn', { date: formatDay(date, locale) })} · {activity.bedName ?? t('activity.wholeGarden')}
        {activity.areaNumber && ` · ${t('editor.areaNumber', { number: activity.areaNumber })}`}
      </p>
      {activity.completedNotes && <p className="text-sm break-words whitespace-pre-wrap">{activity.completedNotes}</p>}
      <ActivityWorkPreview work={activity} />
    </section>
  );
}
