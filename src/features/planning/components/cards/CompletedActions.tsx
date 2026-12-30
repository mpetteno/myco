import type { RelatedActivity } from '@/domain/activities/activityProposals';
import { feedsGround } from '@/domain/activities/amendments';
import { withAreaNumbers } from '@/domain/activities/areaMark';
import { wholePlanting } from '@/domain/activities/splitPlanting';
import { usePlannerActions, usePlannerView } from '@/features/planning/hooks/plannerContext';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

/** What can still be done with a completed activity of the plan: divide a planting into turns, correct what was spread, and undo it. */
export function CompletedActions({ activity }: { activity: RelatedActivity }) {
  const { t } = useI18n();
  const { garden, review, unplanDisabled, needsDraftSave } = usePlannerView();
  const { askSplit, askUndo, correctSpread } = usePlannerActions();
  const disabled = unplanDisabled || needsDraftSave;
  const spread = !!activity.completedAmendments?.length;
  const title = withAreaNumbers(activity.title, activity.areaNumbers);
  return (
    <div className="flex flex-wrap gap-2">
      {wholePlanting(activity, garden, review.base) && (
        <Button
          type="button"
          width="auto"
          variant="secondary"
          disabled={disabled}
          aria-label={t('planning.divideFor', { activity: title })}
          onClick={() => void askSplit(activity)}
        >
          {t('planning.divide')}
        </Button>
      )}
      {feedsGround({ activityType: activity.type, bedId: activity.bedId ?? '' }) && (
        <Button
          type="button"
          width="auto"
          variant="secondary"
          disabled={disabled}
          aria-label={t(spread ? 'amendment.correctOf' : 'amendment.enterOf', { name: title })}
          onClick={() => void correctSpread(activity)}
        >
          {t(spread ? 'amendment.correct' : 'amendment.enter')}
        </Button>
      )}
      <Button
        type="button"
        width="auto"
        variant="secondary"
        disabled={disabled}
        aria-label={t('activity.undoFor', { activity: title })}
        onClick={() => void askUndo(activity)}
      >
        {t('activity.undo')}
      </Button>
    </div>
  );
}
