import type { ActivityReview, RelatedActivity } from '@/domain/activities/draftActivityPlan';
import type { DraftSource } from '@/domain/activities/gardenTimeline';
import { committedGroupStatus, companionCrop, sowingCrop } from '@/domain/activities/plannerRows';
import { planCalendarEntry } from '@/features/planning/utils/planCalendarEntry';
import { planColumns } from '@/features/planning/utils/planColumns';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { DraftActivityDisclosure } from './DraftActivityDisclosure';
import { DraftActivityGroups } from './DraftActivityGroups';
import type { GroupReaders } from './DraftActivityGroups';
import { DraftCalendar } from './DraftCalendar';

type RecordedKind = 'scheduled' | 'completed' | 'cancelled';

const kindLabels = {
  completed: 'timeline.completed',
  scheduled: 'timeline.activityScheduled',
  cancelled: 'timeline.cancelled',
} as const satisfies Record<RecordedKind, TranslationKey>;

type RecordedItem = { id: string; row: RelatedActivity; kind: RecordedKind };

type RecordedGroup = { id: string; row: RelatedActivity; items: RecordedItem[] };

type Props = { source: DraftSource; review: ActivityReview; today: string; showHeading: boolean };

// A recorded group reads its first activity, and stands where its activities stand.
const recordedReaders: GroupReaders<RecordedGroup> = {
  activityFor: (item) => item.row,
  cropFor: (item) => companionCrop(item.row),
  statusFor: (item) => committedGroupStatus(item.items),
};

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
    .map((row) => ({ id: row.id, row, kind: recordedKind(row) }));
  const groups = new Map<string, RecordedGroup>();
  for (const item of items) {
    const key = groupKey(item.row);
    const group = groups.get(key) ?? { id: key, row: item.row, items: [] };
    group.items.push(item);
    groups.set(key, group);
  }
  const documents = { garden: source.garden, base: review.base };
  return (
    <section className="space-y-3">
      {showHeading && <h3 className="font-semibold">{t('timeline.plan')}</h3>}
      <p role="status">{t('timeline.draftVersionRecorded')}</p>
      <div className={planColumns}>
        <DraftCalendar today={today} entries={items.map((item) => planCalendarEntry(item, { ...documents, t }))} />
        <div className="space-y-3">
          <DraftActivityGroups
            items={[...groups.values()]}
            readers={recordedReaders}
            documents={documents}
            render={({ row, items }) => (
              <DraftActivityDisclosure title={row.title}>
                {items.map(({ row, kind }) => (
                  <p key={row.id} id={row.id} tabIndex={-1} className="text-sm">
                    {row.completedDate ?? row.date} · {t(kindLabels[kind])}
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

// A planned activity is scheduled; one that is neither planned nor completed was cancelled.
function recordedKind(row: RelatedActivity): RecordedKind {
  if (row.status === 'planned') return 'scheduled';
  return row.status === 'completed' ? 'completed' : 'cancelled';
}

// Transplants of one batch, and sowings of one crop, share a group; anything else stands alone.
function groupKey(row: RelatedActivity): string {
  const batch = row.transplantBatch;
  if (batch) return JSON.stringify([row.bedId, row.areaId, batch.cropKey]);
  const sowing = sowingCrop(row);
  return sowing ? `sowing:${sowing}` : row.id;
}
