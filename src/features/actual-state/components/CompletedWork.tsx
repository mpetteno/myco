import type { GardenInspection } from '@/features/actual-state/utils/gardenInspection';
import { ActivityWorkPreview } from '@/features/calendar/components/ActivityWorkPreview';
import { useI18n } from '@/shared/i18n/I18nProvider';

export function CompletedWork({
  activity,
  date,
}: {
  activity: Extract<GardenInspection, { kind: 'work' }>['activity'];
  date: string;
}) {
  const { t } = useI18n();
  return (
    <section className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
      <h2 className="font-semibold">{activity.title}</h2>
      <p className="text-sm">
        {t('timeline.recorded', { date })} · {activity.bedName ?? t('timeline.whole')}
        {activity.areaNumber && ` · ${t('editor.areaNumber', { number: activity.areaNumber })}`}
      </p>
      {activity.completedNotes && <p className="text-sm break-words whitespace-pre-wrap">{activity.completedNotes}</p>}
      <ActivityWorkPreview work={activity} />
    </section>
  );
}
