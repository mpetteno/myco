import type { PlanStatusPart } from '@/features/planning/types/draftPlanScreen';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';

import { PlantingRemovalReview } from './PlantingRemovalReview';

/** What the last change of a plan draft left to say: removals to save, the outcome, and a refresh to retry. */
export function DraftPlanStatus({ status }: { status: PlanStatusPart }) {
  const { t } = useI18n();
  const { stagedRemovals, hasRemovals, pendingRefresh, reviewRefreshNeeded, busy, error } = status;
  return (
    <>
      {hasRemovals && (
        <PlantingRemovalReview
          id={status.removalReviewId}
          removals={stagedRemovals.map(({ row, positionsOnly }) => ({
            ...row,
            seedbedLines: positionsOnly ? undefined : row.seedbedLines,
          }))}
          busy={busy}
          onUndo={status.undoRemoval}
          onSave={() => void status.savePlan()}
        />
      )}
      {error && (hasRemovals || pendingRefresh) && <ErrorText role="alert">{error}</ErrorText>}
      {status.saved && !pendingRefresh && !hasRemovals && (
        <p role="status" className="text-sm">
          {t('planning.removalSaved')}
        </p>
      )}
      {status.activityNotice && (
        <p role="status" className="text-sm">
          {status.activityNotice}
        </p>
      )}
      {status.unplannedTitle && (
        <p role="status" className="text-sm">
          {t('planning.activityUnplanned', { activity: status.unplannedTitle })}
        </p>
      )}
      {pendingRefresh && (
        <div className="inline-block">
          <Button
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={() => void status.run(() => status.refreshSavedPlan(pendingRefresh))}
          >
            {t('calendar.refresh')}
          </Button>
        </div>
      )}
      {status.reload && (
        <div className="inline-block">
          <Button type="button" variant="secondary" disabled={busy} onClick={status.reload}>
            {t('planning.reloadPlan')}
          </Button>
        </div>
      )}
      {reviewRefreshNeeded && (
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
          {t('calendar.refresh')}
        </Button>
      )}
    </>
  );
}
