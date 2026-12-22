import type { PlanStatusPart } from '@/features/planning/types/draftPlanScreen';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';

import { PlantingRemovalReview } from './PlantingRemovalReview';

/** What the last change of a plan draft left to say: removals to save, the outcome, and a refresh to retry. */
export function DraftPlanStatus({ status }: { status: PlanStatusPart }) {
  const { t } = useI18n();
  const { stagedRemovals, hasRemovals, pendingRefresh, reviewRefreshNeeded, pending, error } = status;
  return (
    <>
      {hasRemovals && (
        <PlantingRemovalReview
          id={status.removalReviewId}
          removals={stagedRemovals.map(({ row, positionsOnly }) => ({
            ...row,
            seedbedLines: positionsOnly ? undefined : row.seedbedLines,
          }))}
          pending={pending}
          onUndo={status.undoRemoval}
          onSave={() => void status.savePlan()}
        />
      )}
      {error && (hasRemovals || pendingRefresh) && <ErrorText role="alert">{error}</ErrorText>}
      {status.saved && !pendingRefresh && !hasRemovals && (
        <p role="status" className="text-sm">
          {t('timeline.sowingRemovalSaved')}
        </p>
      )}
      {status.activityNotice && (
        <p role="status" className="text-sm">
          {status.activityNotice}
        </p>
      )}
      {status.unplannedTitle && (
        <p role="status" className="text-sm">
          {t('timeline.activityUnplanned', { activity: status.unplannedTitle })}
        </p>
      )}
      {pendingRefresh && (
        <div className="inline-block">
          <Button
            type="button"
            variant="secondary"
            disabled={pending}
            onClick={() => void status.run(() => status.refreshSavedPlan(pendingRefresh))}
          >
            {t('timeline.refresh')}
          </Button>
        </div>
      )}
      {status.reload && (
        <div className="inline-block">
          <Button type="button" variant="secondary" disabled={pending} onClick={status.reload}>
            {t('timeline.reloadPlan')}
          </Button>
        </div>
      )}
      {reviewRefreshNeeded && (
        <Button
          type="button"
          width="auto"
          variant="secondary"
          disabled={pending}
          onClick={() => {
            status.clearFailure();
            void status.refreshAfterRecording();
          }}
        >
          {t('timeline.refresh')}
        </Button>
      )}
    </>
  );
}
