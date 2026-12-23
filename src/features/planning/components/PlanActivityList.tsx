import { companionCrop, itemDetails, itemProposal, rowProposal } from '@/domain/activities/draftActivities';
import type { PlanItem } from '@/domain/activities/draftActivities';
import { plantingActivity } from '@/domain/activities/draftActivityTiming';
import { groupStatus } from '@/domain/activities/planCards';
import type { PlanGroup } from '@/domain/activities/planCards';
import type { PlanListPart } from '@/features/planning/types/draftPlanScreen';
import type { I18n, TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { formatDay } from '@/shared/units/days';

import { PlanItemCard } from './cards/PlanItemCard';
import { SowingCard } from './cards/SowingCard';
import { TransplantCard } from './cards/TransplantCard';
import { DraftActivityDisclosure } from './DraftActivityDisclosure';
import { DraftActivityGroups } from './DraftActivityGroups';
import type { GroupReaders } from './DraftActivityGroups';

const statusLabels = {
  scheduled: 'planning.scheduled',
  completed: 'activity.status.completed',
  cancelled: 'activity.status.cancelled',
} as const satisfies Record<Exclude<PlanItem['kind'], 'draft'>, TranslationKey>;

/** The activities of a plan draft by bed, each as its card. */
export function PlanActivityList({ list }: { list: PlanListPart }) {
  const { t } = useI18n();
  const { positionPlans, reference } = list;
  const readers: GroupReaders<PlanGroup> = {
    activityFor: (item) =>
      item.kind === 'transplant-card' || item.kind === 'sowing-card' ? item.proposal : itemProposal(item),
    statusFor: (item) => groupStatus(item, positionPlans),
    cropFor: (item) =>
      item.kind === 'transplant-card' || item.kind === 'sowing-card'
        ? item.items.map((member) => companionCrop(itemProposal(member))).find(Boolean)
        : companionCrop(itemProposal(item)),
  };
  return (
    <>
      {!list.visibleRows.length && (
        <p className="text-sm">{t(list.staleFocus ? 'planning.staleActivity' : 'planning.noneSelected')}</p>
      )}
      {reference.loadFailed &&
        list.projectedRows.some(
          (row) => row.activityType === 'seedbed_sowing' || plantingActivity(rowProposal(row)),
        ) && (
          <div className="space-y-2">
            <p role="status" className="text-sm">
              {t('suggestions.referencesFailed')}
            </p>
            <Button type="button" variant="secondary" onClick={reference.retry}>
              {t('suggestions.retry')}
            </Button>
          </div>
        )}
      <DraftActivityGroups
        items={list.shownGroups}
        countItems={list.groups}
        readers={readers}
        documents={list.documents}
        initiallyOpenBed={list.initiallyOpenBed}
        render={(item) => <PlanGroupCard item={item} />}
      />
    </>
  );
}

// A transplant or sowing card, or the disclosure of a single activity.
function PlanGroupCard({ item }: { item: PlanGroup }) {
  const { t, locale } = useI18n();
  if (item.kind === 'transplant-card') return <TransplantCard card={item} />;
  if (item.kind === 'sowing-card') return <SowingCard card={item} />;
  return (
    <DraftActivityDisclosure title={itemDetails(item).title} summary={itemSummary(item, { t, locale })}>
      <PlanItemCard item={item} />
    </DraftActivityDisclosure>
  );
}

// A draft shows its planned day; a scheduled, done or cancelled activity its day and status.
function itemSummary(item: PlanItem, { t, locale }: I18n): string {
  if (item.kind === 'draft')
    return item.row.plannedDate ? formatDay(item.row.plannedDate, locale) : t('planning.undated');
  return `${formatDay(item.activity.completedDate ?? item.activity.date, locale)} · ${t(statusLabels[item.kind])}`;
}
