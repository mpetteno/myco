import type { ReactNode } from 'react';

import { orderPlanActivities } from '@/domain/activities/activityOrder';
import type { ActivityReview, RelatedActivity } from '@/domain/activities/activityProposals';
import { withAreaNumbers } from '@/domain/activities/areaMark';
import { committedGroupStatus, companionCrop, sowingCrop } from '@/domain/activities/draftActivities';
import type { CommittedStatus } from '@/domain/activities/draftActivities';
import type { DraftSource } from '@/domain/activities/drafts';
import { reviewInPlace } from '@/domain/activities/planReview';
import { plantedCropKey } from '@/domain/activities/plantedCrops';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { planCalendarEntry } from '@/features/planning/utils/planCalendarEntry';
import { statusLabels } from '@/features/planning/utils/statusLabels';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { StatusText } from '@/shared/ui/StatusText';
import { formatDay } from '@/shared/units/days';

import { CloseDraft } from './CloseDraft';
import { DraftActivityDisclosure } from './DraftActivityDisclosure';
import { DraftActivityGroups } from './DraftActivityGroups';
import type { GroupReaders } from './DraftActivityGroups';
import { DraftCalendar } from './DraftCalendar';

type RecordedItem = { id: string; activity: RelatedActivity; kind: CommittedStatus };

type RecordedGroup = { id: string; activity: RelatedActivity; items: RecordedItem[] };

type Props = {
  source: DraftSource;
  review: ActivityReview;
  today: string;
  showHeading: boolean;
  onCloseDraft?: () => void;
  /** Draws what the workspace adds to the day chosen in the calendar. */
  renderDay?: (day: string) => ReactNode;
};

// A recorded group reads its first activity, and stands where its activities stand.
const recordedReaders: GroupReaders<RecordedGroup> = {
  activityFor: (item) => item.activity,
  cropFor: (item) => companionCrop(item.activity),
  statusFor: (item) => committedGroupStatus(item.items),
};

/** The plan of a draft that has been recorded: what was scheduled, done or cancelled from it, to read only. */
export function RecordedPlan({ source, review, today, showHeading, onCloseDraft, renderDay }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const items = reviewInPlace(review, source.garden)
    .related.filter(
      (row) => row.status === 'planned' || row.status === 'completed' || row.sourceVersion === source.version,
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
  const entries = orderPlanActivities(items, (item) => item.activity, documents).map((item) =>
    planCalendarEntry(item, { ...documents, t, display }),
  );
  return (
    <section className="space-y-3">
      {showHeading && <h2 className="font-semibold">{t('planning.title')}</h2>}
      <StatusText>{t('planning.versionRecorded')}</StatusText>
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,4fr)_minmax(0,5fr)]">
        <DraftCalendar today={today} entries={entries} renderDay={renderDay} />
        <div className="space-y-3">
          <DraftActivityGroups
            items={[...groups.values()]}
            readers={recordedReaders}
            documents={documents}
            render={({ activity, items }, name) => (
              <DraftActivityDisclosure
                title={name ?? withAreaNumbers(activity.title, activity.areaNumbers)}
                summary={t(statusLabels[committedGroupStatus(items)])}
                done={committedGroupStatus(items) === 'completed'}
              >
                {items.map(({ id, activity, kind }) => (
                  <p key={id} id={id} tabIndex={-1} className="text-sm">
                    {formatDay(activity.completedDate ?? activity.date, locale)} · {t(statusLabels[kind])}
                  </p>
                ))}
              </DraftActivityDisclosure>
            )}
          />
          <CloseDraft ready={!!onCloseDraft} onClose={onCloseDraft} />
        </div>
      </div>
    </section>
  );
}

// A planned activity is scheduled; one that is neither planned nor completed was cancelled.
function recordedKind(activity: RelatedActivity): CommittedStatus {
  if (activity.status === 'planned') return 'scheduled';
  return activity.status === 'completed' ? 'completed' : 'cancelled';
}

// Transplants of one batch, and sowings of one crop, share a group; anything else stands alone.
function groupKey(activity: RelatedActivity): string {
  const { bedId, areaId, transplantBatch: batch } = activity;
  if (batch && bedId && areaId) return plantedCropKey({ bedId, areaId, cropKey: batch.cropKey });
  const sowing = sowingCrop(activity);
  return sowing ? `sowing:${sowing}` : activity.id;
}
