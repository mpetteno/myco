import type { PlanItem } from '@/domain/activities/plannerRows';
import { DraftRow } from '@/features/planning/components/rows/DraftRow';
import { GreenManureCutAdvice } from '@/features/planning/components/work/GreenManureCutAdvice';
import { usePlanner } from '@/features/planning/hooks/plannerContext';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

import { TransplantSowing } from './TransplantSowing';

// The badge of an activity that is no longer a draft.
const statusKeys = {
  scheduled: 'timeline.activityScheduled',
  completed: 'timeline.completed',
  cancelled: 'timeline.cancelled',
} satisfies Record<Exclude<PlanItem['kind'], 'draft'>, TranslationKey>;

/** One activity of the plan: its form while it is a draft, a summary once it is scheduled, done or cancelled. */
export function PlanItemCard({ item }: { item: PlanItem }) {
  const { t } = useI18n();
  const {
    disabled,
    hasRemovals,
    unplanDisabled,
    needsDraftSave,
    relatedById,
    cancelledCuts,
    sowingDateForCut,
    planCutAgain,
    recordScheduled,
    unplan,
  } = usePlanner();
  if (item.kind === 'draft') return <DraftRow row={item.row} />;
  const { row, kind } = item;
  const cut = row.greenManureCut;
  const waitingForSowing = cut && relatedById.get(cut.sowingId)?.status !== 'completed';
  return (
    <div
      id={row.id}
      tabIndex={-1}
      className="space-y-2 rounded-lg border border-stone-200 bg-white p-3 text-sm dark:border-stone-700 dark:bg-stone-950"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h4 className="font-medium break-words">{row.title}</h4>
            <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs text-stone-700 dark:bg-stone-800 dark:text-stone-200">
              {t(statusKeys[kind])}
            </span>
          </div>
          {kind !== 'cancelled' && (
            <time dateTime={row.completedDate ?? row.date}>{row.completedDate ?? row.date}</time>
          )}
        </div>
        {kind === 'scheduled' && (
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              width="auto"
              disabled={disabled || needsDraftSave || waitingForSowing}
              onClick={() => void recordScheduled(row)}
            >
              {t('timeline.done')}
            </Button>
            <Button
              type="button"
              width="auto"
              variant="secondary"
              disabled={unplanDisabled}
              aria-label={t('timeline.unplanActivityFor', { activity: row.title })}
              onClick={() => void unplan(row)}
            >
              {t('timeline.unplanActivity')}
            </Button>
          </div>
        )}
        {kind === 'cancelled' && cut && cancelledCuts.has(row) && (
          <div className="inline-block">
            <Button
              type="button"
              variant="secondary"
              disabled={disabled || hasRemovals}
              onClick={() => planCutAgain(row, cut)}
            >
              {t('greenManure.planAgain')}
            </Button>
          </div>
        )}
      </div>
      {kind === 'scheduled' && cut && (
        <GreenManureCutAdvice
          profile={cut.profile}
          cutDate={row.date}
          sowingDate={sowingDateForCut(cut.sowingId)}
          nextCropDate={cut.nextCropDate}
        />
      )}
      {row.transplantBatch && (
        <p>
          {kind === 'completed' && row.completedTransplantPositions
            ? t('timeline.actualPositionCount', { count: row.completedTransplantPositions.length })
            : t('timeline.selectedPositionCount', { count: row.transplantBatch.positions.length })}
        </p>
      )}
      {kind === 'scheduled' && waitingForSowing && <p>{t('greenManure.waitForSowing')}</p>}
      {kind === 'scheduled' && <TransplantSowing id={row.id} scheduled />}
    </div>
  );
}
