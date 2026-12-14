import type { PlanDraftScreen } from '@/features/planning/hooks/usePlanDraftController';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';

import { PlantingRemovalReview } from './PlantingRemovalReview';

/** What the last change of a plan draft left to say: removals to save, the outcome, and a refresh to retry. */
export function PlanDraftStatus({ screen }: { screen: PlanDraftScreen }) {
  const { t } = useI18n();
  const { stagedRemovals, hasRemovals, refreshContext, reviewRefreshNeeded, pending, error } = screen;
  return (
    <>
      {hasRemovals && (
        <PlantingRemovalReview
          id={screen.removalReviewId}
          removals={stagedRemovals.map(({ row, removeCrops, positionsOnly }) => ({
            ...row,
            removeCrops,
            seedbedPlan: positionsOnly ? undefined : row.seedbedPlan,
          }))}
          pending={pending}
          onUndo={screen.undoRemoval}
          onSave={() => void screen.savePlan()}
        />
      )}
      {error && (hasRemovals || refreshContext) && <ErrorText role="alert">{error}</ErrorText>}
      {screen.saved && !refreshContext && !hasRemovals && (
        <p role="status" className="text-sm">
          {t('timeline.sowingRemovalSaved')}
        </p>
      )}
      {screen.activityStatus && (
        <p role="status" className="text-sm">
          {screen.activityStatus}
        </p>
      )}
      {screen.unplannedTitle && (
        <p role="status" className="text-sm">
          {t('timeline.activityUnplanned', { activity: screen.unplannedTitle })}
        </p>
      )}
      {refreshContext && (
        <div className="inline-block">
          <Button
            type="button"
            variant="secondary"
            disabled={pending}
            onClick={() => {
              screen.setPending(true);
              void screen.refreshSavedPlan(refreshContext).finally(() => screen.setPending(false));
            }}
          >
            {t('timeline.refresh')}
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
            screen.setError('');
            screen.setPending(true);
            void screen.refreshAfterRecording().finally(() => screen.setPending(false));
          }}
        >
          {t('timeline.refresh')}
        </Button>
      )}
    </>
  );
}
