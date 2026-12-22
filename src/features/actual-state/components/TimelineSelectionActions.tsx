import type { TimelineAction } from '@/features/actual-state/types/timelineAction';
import { inspectionDocument } from '@/features/actual-state/utils/gardenInspection';
import type { GardenInspection } from '@/features/actual-state/utils/gardenInspection';
import { GreenManureCutAdvice } from '@/features/planning/components/work/GreenManureCutAdvice';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

export type SelectionAction = TimelineAction | 'startCorrection';

/**
 * Where the actions are drawn: the full calendar (with what the record or activity is), Actual
 * state's calendar panel (which shows that already), the phone's selection (short: no Done and
 * no advice) or Actual state's More sheet (with the activity it is about).
 */
export type SelectionActionsVariant = 'calendar' | 'panel' | 'phone' | 'sheet';

type Props = {
  inspection: GardenInspection;
  variant: SelectionActionsVariant;
  busy: boolean;
  /** The selection is of the garden open: its layout can be copied and corrected. */
  canEditLayout: boolean;
  onAction: (action: SelectionAction, inspection: GardenInspection) => void;
};

/** What can be done with the record or planned activity selected. */
export function TimelineSelectionActions({ inspection, variant, busy, canEditLayout, onAction }: Props) {
  const { t } = useI18n();
  const activity = inspection.kind === 'planned' ? inspection.activity : undefined;
  const compact = variant === 'phone';
  return (
    <div className="space-y-2">
      {variant === 'calendar' && inspection.kind === 'recorded' && (
        <p className="text-sm break-words">
          {t('workspace.effective', { date: inspection.record.date })} · {inspection.record.title}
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
            <Button disabled={busy} onClick={() => onAction('done', inspection)}>
              {t('timeline.done')}
            </Button>
          )}
          <Button variant="secondary" disabled={busy} onClick={() => onAction('revise', inspection)}>
            {t('timeline.reschedule')}
          </Button>
        </>
      )}
      {canEditLayout && inspectionDocument(inspection) && (
        <Button variant="secondary" disabled={busy} onClick={() => onAction('copy', inspection)}>
          {t(activity ? 'workspace.copyPlan' : 'workspace.fromVersion')}
        </Button>
      )}
      {inspection.kind === 'recorded' && (
        <>
          {canEditLayout && (
            <Button variant="secondary" disabled={busy} onClick={() => onAction('startCorrection', inspection)}>
              {t('workspace.correct')}
            </Button>
          )}
          <Button variant="danger" disabled={busy} onClick={() => onAction('deleteRecord', inspection)}>
            {t('timeline.deleteRecord')}
          </Button>
        </>
      )}
      {activity?.status === 'planned' && (
        <Button variant="danger" disabled={busy} onClick={() => onAction('cancel', inspection)}>
          {t('timeline.cancelPlan')}
        </Button>
      )}
    </div>
  );
}
