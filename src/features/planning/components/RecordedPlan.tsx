import type { ActivityReview, RelatedActivity } from '@/domain/activities/activityProposals';
import { committedGroupStatus, companionCrop, sowingCrop } from '@/domain/activities/draftActivities';
import type { DraftSource } from '@/domain/activities/drafts';
import { planCalendarEntry } from '@/features/planning/utils/planCalendarEntry';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { formatDay } from '@/shared/units/days';

import { DraftActivityDisclosure } from './DraftActivityDisclosure';
import { DraftActivityGroups } from './DraftActivityGroups';
import type { GroupReaders } from './DraftActivityGroups';
import { DraftCalendar } from './DraftCalendar';

type RecordedKind = 'scheduled' | 'completed' | 'cancelled';

const kindLabels = {
  completed: 'activity.status.completed',
  scheduled: 'planning.scheduled',
  cancelled: 'activity.status.cancelled',
} as const satisfies Record<RecordedKind, TranslationKey>;

type RecordedItem = { id: string; activity: RelatedActivity; kind: RecordedKind };

type RecordedGroup = { id: string; activity: RelatedActivity; items: RecordedItem[] };

type Props = { source: DraftSource; review: ActivityReview; today: string; showHeading: boolean };

// A recorded group reads its first activity, and stands where its activities stand.
const recordedReaders: GroupReaders<RecordedGroup> = {
  activityFor: (item) => item.activity,
  cropFor: (item) => companionCrop(item.activity),
  statusFor: (item) => committedGroupStatus(item.items),
};

/** The plan of a draft that has been recorded: what was scheduled, done or cancelled from it, to read only. */
export function RecordedPlan({ source, review, today, showHeading }: Props) {
  const { t, locale } = useI18n();
  const items = review.related
    .filter(
      (row) =>
        row.status === 'planned' ||
        row.sourceVersion === source.version ||
        (row.type === 'seedbed_sowing' && row.status === 'completed'),
    )
    .map((activity) => ({ id: activity.id, activity, kind: recordedKind(activity) }));
  const groups = new Map<string, RecordedGroup>();
  for (const item of items) {
    const key = groupKey(item.activity);
    const group = groups.get(key) ?? { id: key, activity: item.activity, items: [] };
    group.items.push(item);
    groups.set(key, group);
  }
  const documents = { garden: source.garden, base: review.base };
  return (
    <section className="space-y-3">
      {showHeading && <h3 className="font-semibold">{t('planning.title')}</h3>}
      <p role="status">{t('planning.versionRecorded')}</p>
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,4fr)_minmax(0,5fr)]">
        <DraftCalendar today={today} entries={items.map((item) => planCalendarEntry(item, { ...documents, t }))} />
        <div className="space-y-3">
          <DraftActivityGroups
            items={[...groups.values()]}
            readers={recordedReaders}
            documents={documents}
            render={({ activity, items }) => (
              <DraftActivityDisclosure title={activity.title}>
                {items.map(({ id, activity, kind }) => (
                  <p key={id} id={id} tabIndex={-1} className="text-sm">
                    {formatDay(activity.completedDate ?? activity.date, locale)} · {t(kindLabels[kind])}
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
function recordedKind(activity: RelatedActivity): RecordedKind {
  if (activity.status === 'planned') return 'scheduled';
  return activity.status === 'completed' ? 'completed' : 'cancelled';
}

// Transplants of one batch, and sowings of one crop, share a group; anything else stands alone.
function groupKey(activity: RelatedActivity): string {
  const batch = activity.transplantBatch;
  if (batch) return JSON.stringify([activity.bedId, activity.areaId, batch.cropKey]);
  const sowing = sowingCrop(activity);
  return sowing ? `sowing:${sowing}` : activity.id;
}
