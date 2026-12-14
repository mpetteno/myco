import type { ActivityReview, RelatedActivity } from '@/domain/activities/draftActivityPlan';
import type { DraftSource } from '@/domain/activities/gardenTimeline';
import { committedGroupStatus, companionCrop, sowingCrop } from '@/domain/activities/plannerRows';
import { planCalendarEntry } from '@/features/planning/utils/planCalendarEntry';
import { planColumns } from '@/features/planning/utils/planColumns';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { DraftActivityDisclosure } from './DraftActivityDisclosure';
import { DraftActivityGroups } from './DraftActivityGroups';
import { DraftCalendar } from './DraftCalendar';

type Props = { source: DraftSource; review: ActivityReview; today: string; showHeading: boolean };

/** The plan of a draft that has been recorded: what was scheduled, done or cancelled from it, to read only. */
export function RecordedPlan({ source, review, today, showHeading }: Props) {
  const { t } = useI18n();
  const items = review.related
    .filter(
      (row) =>
        row.status === 'planned' ||
        row.sourceVersion === source.version ||
        (row.type === 'seedbed_sowing' && row.status === 'completed'),
    )
    .map((row) => ({
      id: row.id,
      row,
      kind:
        row.status === 'planned'
          ? ('scheduled' as const)
          : row.status === 'completed'
            ? ('completed' as const)
            : ('cancelled' as const),
    }));
  const groups = new Map<string, { id: string; row: RelatedActivity; items: typeof items }>();
  for (const item of items) {
    const batch = item.row.transplantBatch;
    const sowing = sowingCrop(item.row);
    const key = batch
      ? JSON.stringify([item.row.bedId, item.row.areaId, batch.cropKey])
      : sowing
        ? `sowing:${sowing}`
        : item.id;
    const group = groups.get(key) ?? { id: key, row: item.row, items: [] };
    group.items.push(item);
    groups.set(key, group);
  }
  return (
    <section className="space-y-3">
      {showHeading && <h3 className="font-semibold">{t('timeline.plan')}</h3>}
      <p role="status">{t('timeline.draftVersionRecorded')}</p>
      <div className={planColumns}>
        <DraftCalendar
          today={today}
          entries={items.map((item) => planCalendarEntry(item, source.garden, review.base, t))}
        />
        <div className="space-y-3">
          <DraftActivityGroups
            items={[...groups.values()]}
            activityFor={(item) => item.row}
            cropFor={(item) => companionCrop(item.row)}
            statusFor={(item) => committedGroupStatus(item.items)}
            garden={source.garden}
            base={review.base}
            render={({ row, items }) => (
              <DraftActivityDisclosure title={row.title}>
                {items.map(({ row, kind }) => (
                  <p key={row.id} id={row.id} tabIndex={-1} className="text-sm">
                    {row.completedDate ?? row.date} ·{' '}
                    {t(
                      kind === 'completed'
                        ? 'timeline.completed'
                        : kind === 'scheduled'
                          ? 'timeline.activityScheduled'
                          : 'timeline.cancelled',
                    )}
                  </p>
                ))}
              </DraftActivityDisclosure>
            )}
          />
        </div>
      </div>
    </section>
  );
}
