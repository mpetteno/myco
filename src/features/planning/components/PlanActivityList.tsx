import { plantingActivity } from '@/domain/activities/draftActivityTiming';
import { groupedPlanItems, groupStatus, visibleGroups } from '@/domain/activities/planCards';
import { companionCrop, itemActivity, rowActivity } from '@/domain/activities/plannerRows';
import type { PlanDraftScreen } from '@/features/planning/hooks/usePlanDraftController';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

import { PlanItemCard } from './cards/PlanItemCard';
import { SowingCard } from './cards/SowingCard';
import { TransplantCard } from './cards/TransplantCard';
import { DraftActivityDisclosure } from './DraftActivityDisclosure';
import { DraftActivityGroups } from './DraftActivityGroups';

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
        garden={screen.garden}
        base={screen.review.base}
        initiallyOpenBed={screen.initiallyOpenBed}
        render={(item) =>
          item.kind === 'transplant-card' ? (
            <TransplantCard card={item} />
          ) : item.kind === 'sowing-card' ? (
            <SowingCard card={item} />
          ) : (
            <DraftActivityDisclosure
              title={item.row.title}
              summary={
                item.kind === 'draft'
                  ? item.row.plannedDate || t('timeline.calendarUndated')
                  : `${item.row.completedDate ?? item.row.date} · ${t(item.kind === 'scheduled' ? 'timeline.activityScheduled' : item.kind === 'completed' ? 'timeline.completed' : 'timeline.cancelled')}`
              }
            >
              <PlanItemCard item={item} />
            </DraftActivityDisclosure>
          )
        }
      />
    </>
  );
}
