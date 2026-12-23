import type { PlanItem } from '@/domain/activities/draftActivities';
import { DraftRow } from '@/features/planning/components/rows/DraftRow';
import { GreenManureCutAdvice } from '@/features/planning/components/work/GreenManureCutAdvice';
import { usePlannerActions, usePlannerView } from '@/features/planning/hooks/plannerContext';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Hint } from '@/shared/ui/Hint';
import { formatDay } from '@/shared/units/days';

// The badge of an activity that is no longer a draft.
const statusKeys = {
  scheduled: 'planning.scheduled',
  completed: 'activity.status.completed',
  cancelled: 'activity.status.cancelled',
} satisfies Record<Exclude<PlanItem['kind'], 'draft'>, TranslationKey>;

/** One activity of the plan: its form while it is a draft, a summary once it is scheduled, done or cancelled. */
export function PlanItemCard({ item }: { item: PlanItem }) {
  const { t, locale } = useI18n();
  const { disabled, hasRemovals, unplanDisabled, needsDraftSave, relatedById, cancelledCuts, sowingDateForCut } =
    usePlannerView();
  const { planCutAgain, openRecordDialogForActivity, unplan } = usePlannerActions();
  if (item.kind === 'draft') return <DraftRow row={item.row} />;
  const { activity, kind } = item;
  const day = activity.completedDate ?? activity.date;
  const cut = activity.greenManureCut;
  const waitingForSowing = cut && relatedById.get(cut.sowingId)?.status !== 'completed';
  return (
    <div
      id={activity.id}
      tabIndex={-1}
      className="space-y-2 rounded-lg border border-stone-200 bg-white p-3 text-sm dark:border-stone-700 dark:bg-stone-950"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="font-medium break-words">{activity.title}</h3>
            <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs text-stone-700 dark:bg-stone-800 dark:text-stone-200">
              {t(statusKeys[kind])}
            </span>
          </div>
          {kind !== 'cancelled' && <time dateTime={day}>{formatDay(day, locale)}</time>}
          {kind === 'scheduled' && <Hint>{t('planning.scheduledHelp')}</Hint>}
        </div>
        {kind === 'scheduled' && (
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              width="auto"
              disabled={disabled || needsDraftSave || waitingForSowing}
              onClick={() => void openRecordDialogForActivity(activity)}
            >
              {t('activity.recordDone')}
            </Button>
            <Button
              type="button"
              width="auto"
              variant="secondary"
              disabled={unplanDisabled}
              aria-label={t('planning.unplanFor', { activity: activity.title })}
              onClick={() => void unplan(activity)}
            >
              {t('planning.unplan')}
            </Button>
          </div>
        )}
        {kind === 'cancelled' && cut && cancelledCuts.has(activity) && (
          <div className="inline-block">
            <Button
              type="button"
              variant="secondary"
              disabled={disabled || hasRemovals}
              onClick={() => planCutAgain(activity, cut)}
            >
              {t('greenManure.planAgain')}
            </Button>
          </div>
        )}
      </div>
      {kind === 'scheduled' && cut && (
        <GreenManureCutAdvice
          profile={cut.profile}
          cutDate={activity.date}
          sowingDate={sowingDateForCut(cut.sowingId)}
          nextCropDate={cut.nextCropDate}
        />
      )}
      {activity.transplantBatch && (
        <p>
          {kind === 'completed' && activity.completedTransplantPositions
            ? t('planning.actualPositionCount', { count: activity.completedTransplantPositions.length })
            : t('planning.selectedPositionCount', { count: activity.transplantBatch.positions.length })}
        </p>
      )}
      {kind === 'scheduled' && waitingForSowing && <p>{t('greenManure.waitForSowing')}</p>}
    </div>
  );
}
