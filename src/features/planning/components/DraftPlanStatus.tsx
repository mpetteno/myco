import { withAreaNumbers } from '@/domain/activities/areaMark';
import { rowAreaNumbers } from '@/domain/activities/planReview';
import { usePlannerView } from '@/features/planning/hooks/plannerContext';
import type { PlanStatusPart } from '@/features/planning/types/draftPlanScreen';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { StatusText } from '@/shared/ui/StatusText';

import { PlanError } from './PlanError';
import { PlantingRemovalReview } from './PlantingRemovalReview';

/** What the last change of a plan draft left to say: removals to save, the outcome, and a refresh to retry. */
export function DraftPlanStatus({ status }: { status: PlanStatusPart }) {
  const { t } = useI18n();
  const { garden, review } = usePlannerView();
  const { stagedRemovals, hasRemovals, pendingRefresh, reviewRefreshNeeded, busy, error, reload } = status;
  return (
    <>
      {hasRemovals && (
        <PlantingRemovalReview
          id={status.removalReviewId}
          removals={stagedRemovals.map(({ row, positionsOnly }) => ({
            ...row,
            title: withAreaNumbers(row.title, rowAreaNumbers(row, { garden, base: review.base })),
            seedbedLines: positionsOnly ? undefined : row.seedbedLines,
          }))}
          busy={busy}
          onUndo={status.undoRemoval}
          onSave={() => void status.savePlan()}
        />
      )}
      {error && (hasRemovals || pendingRefresh) && <PlanError error={error} busy={busy} reload={reload} />}
      <StatusText>{status.saved && !pendingRefresh && !hasRemovals && t('planning.removalSaved')}</StatusText>
      <StatusText>{status.activityNotice}</StatusText>
      <StatusText>
        {status.unplannedTitle && t('planning.activityUnplanned', { activity: status.unplannedTitle })}
      </StatusText>
      {pendingRefresh && !reload && (
        <div className="inline-block">
          <Button
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={() => void status.run(() => status.refreshSavedPlan(pendingRefresh))}
          >
            {t('planning.refresh')}
          </Button>
        </div>
      )}
      {reviewRefreshNeeded && !reload && (
        <Button
          type="button"
          width="auto"
          variant="secondary"
          disabled={busy}
          onClick={() => {
            status.clearFailure();
            void status.refreshAfterRecording();
          }}
        >
          {t('planning.refresh')}
        </Button>
      )}
    </>
  );
}
