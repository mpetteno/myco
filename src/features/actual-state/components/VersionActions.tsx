import type { ChangeAction } from '@/features/actual-state/types/gardenChange';
import { shownScene } from '@/features/actual-state/utils/shownState';
import type { ShownState } from '@/features/actual-state/utils/shownState';
import { GreenManureCutAdvice } from '@/features/planning/components/work/GreenManureCutAdvice';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

export type SelectionAction = ChangeAction | 'startCorrection';

/**
 * Where the actions are drawn: the full calendar (with what the record or activity is), Actual
 * state's calendar panel (which shows that already), the phone's selection (short: no Done and
 * no advice) or Actual state's More sheet (with the activity it is about).
 */
export type SelectionActionsVariant = 'calendar' | 'panel' | 'phone' | 'sheet';

type Props = {
  shownState: ShownState;
  variant: SelectionActionsVariant;
  busy: boolean;
  /** The selection is of the garden open: its layout can be copied and corrected. */
  canEditLayout: boolean;
  onAction: (action: SelectionAction, shownState: ShownState) => void;
};

/** What can be done with the record or planned activity selected. */
export function VersionActions({ shownState, variant, busy, canEditLayout, onAction }: Props) {
  const { t } = useI18n();
  const activity = shownState.kind === 'planned' ? shownState.activity : undefined;
  const compact = variant === 'phone';
  return (
    <div className="space-y-2">
      {variant === 'calendar' && shownState.kind === 'recorded' && (
        <p className="text-sm break-words">
          {t('workspace.effective', { date: shownState.record.date })} · {shownState.record.title}
        </p>
      )}
      {(variant === 'calendar' || variant === 'sheet') && activity && (
        <p className="text-sm break-words">
          {activity.title} · {t('workspace.versionScope', { name: activity.bedName ?? t('timeline.whole') })}
          {activity.areaNumber && ` · ${t('editor.areaNumber', { number: activity.areaNumber })}`}
        </p>
      )}
      {!compact && activity?.status === 'planned' && activity.greenManureCut && (
        <GreenManureCutAdvice
          profile={activity.greenManureCut.profile}
          sowingDate={activity.greenManureSownOn ?? ''}
          cutDate={activity.plannedDate}
          nextCropDate={activity.greenManureCut.nextCropDate}
        />
      )}
      {activity?.status === 'planned' && (
        <>
          {!compact && (
            <Button disabled={busy} onClick={() => onAction('done', shownState)}>
              {t('timeline.done')}
            </Button>
          )}
          <Button variant="secondary" disabled={busy} onClick={() => onAction('revise', shownState)}>
            {t('timeline.reschedule')}
          </Button>
        </>
      )}
      {canEditLayout && shownScene(shownState) && (
        <Button variant="secondary" disabled={busy} onClick={() => onAction('copy', shownState)}>
          {t(activity ? 'workspace.copyPlan' : 'workspace.fromVersion')}
        </Button>
      )}
      {shownState.kind === 'recorded' && (
        <>
          {canEditLayout && (
            <Button variant="secondary" disabled={busy} onClick={() => onAction('startCorrection', shownState)}>
              {t('workspace.correct')}
            </Button>
          )}
          <Button variant="danger" disabled={busy} onClick={() => onAction('deleteRecord', shownState)}>
            {t('timeline.deleteRecord')}
          </Button>
        </>
      )}
      {activity?.status === 'planned' && (
        <Button variant="danger" disabled={busy} onClick={() => onAction('cancel', shownState)}>
          {t('timeline.cancelPlan')}
        </Button>
      )}
    </div>
  );
}
