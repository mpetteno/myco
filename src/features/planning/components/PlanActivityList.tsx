import { plantingActivity } from '@/domain/activities/draftActivityTiming';
import { groupedPlanItems, groupStatus, visibleGroups } from '@/domain/activities/planCards';
import type { PlanGroup } from '@/domain/activities/planCards';
import { companionCrop, itemActivity, rowActivity } from '@/domain/activities/plannerRows';
import type { PlanItem } from '@/domain/activities/plannerRows';
import type { PlanDraftScreen } from '@/features/planning/hooks/usePlanDraftController';
import type { TranslationKey, Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

import { PlanItemCard } from './cards/PlanItemCard';
import { SowingCard } from './cards/SowingCard';
import { TransplantCard } from './cards/TransplantCard';
import { DraftActivityDisclosure } from './DraftActivityDisclosure';
import { DraftActivityGroups } from './DraftActivityGroups';

const statusLabels = {
  scheduled: 'timeline.activityScheduled',
  completed: 'timeline.completed',
  cancelled: 'timeline.cancelled',
} as const satisfies Record<Exclude<PlanItem['kind'], 'draft'>, TranslationKey>;

/** The activities of a plan draft by bed, each as its card. */
export function PlanActivityList({ screen }: { screen: PlanDraftScreen }) {
  const { t } = useI18n();
  const { planItems, cardForItem, sowingCardForItem, positionPlans, reference } = screen;
  const groupedItems = groupedPlanItems(planItems, { transplants: cardForItem, sowings: sowingCardForItem });
  const visibleItems = visibleGroups(groupedItems, screen.visibleIds);
  return (
    <>
      {!screen.visibleRows.length && (
        <p className="text-sm">{t(screen.staleFocus ? 'planning.staleActivity' : 'timeline.activityNoneSelected')}</p>
      )}
      {reference.error &&
        screen.editableRows.some(
          (row) => row.activityType === 'seedbed_sowing' || plantingActivity(rowActivity(row)),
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
        items={visibleItems}
        countItems={groupedItems}
        activityFor={(item) =>
          item.kind === 'transplant-card' || item.kind === 'sowing-card' ? item.row : itemActivity(item)
        }
        statusFor={(item) => groupStatus(item, positionPlans)}
        cropFor={(item) =>
          item.kind === 'transplant-card' || item.kind === 'sowing-card'
            ? item.items.map((member) => companionCrop(itemActivity(member))).find(Boolean)
            : companionCrop(itemActivity(item))
        }
        documents={{ garden: screen.garden, base: screen.review.base }}
        initiallyOpenBed={screen.initiallyOpenBed}
        render={(item) => <PlanGroupCard item={item} />}
      />
    </>
  );
}

// A transplant or sowing card, or the disclosure of a single activity.
function PlanGroupCard({ item }: { item: PlanGroup }) {
  const { t } = useI18n();
  if (item.kind === 'transplant-card') return <TransplantCard card={item} />;
  if (item.kind === 'sowing-card') return <SowingCard card={item} />;
  return (
    <DraftActivityDisclosure title={item.row.title} summary={itemSummary(item, t)}>
      <PlanItemCard item={item} />
    </DraftActivityDisclosure>
  );
}

// A draft shows its planned day; a scheduled, done or cancelled activity its day and status.
function itemSummary(item: PlanItem, t: Translator): string {
  if (item.kind === 'draft') return item.row.plannedDate || t('timeline.calendarUndated');
  return `${item.row.completedDate ?? item.row.date} · ${t(statusLabels[item.kind])}`;
}
