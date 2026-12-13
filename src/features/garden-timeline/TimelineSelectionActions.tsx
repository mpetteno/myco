import { useI18n } from '../../shared/i18n/I18nProvider';
import { Button } from '../../shared/ui/Button';
import { useCatalogueText } from '../catalogue-localization/CatalogueTranslationsProvider';
import { calendarActivityTitle } from '../work-calendar/activityTitle';
import { inspectionDocument } from './gardenTimeline';
import type { GardenInspection } from './gardenTimeline';
import { GreenManureCutAdvice } from './GreenManureAdvice';
import type { TimelineAction } from './TimelineDialog';

export type SelectionAction = TimelineAction | 'startCorrection';

export function TimelineSelectionActions({
  inspection,
  busy,
  onAction,
  summary = 'full',
  manageLayout = true,
  compact = false,
}: {
  inspection: GardenInspection;
  busy: boolean;
  onAction: (action: SelectionAction, inspection: GardenInspection) => void;
  summary?: 'full' | 'activity' | 'none';
  manageLayout?: boolean;
  compact?: boolean;
}) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const task = inspection.kind === 'planned' ? inspection.task : undefined;
  return (
    <div className="space-y-2">
      {summary === 'full' && inspection.kind === 'recorded' && (
        <p className="text-sm break-words">
          {t('workspace.effective', { date: inspection.event.date })} ·{' '}
          {calendarActivityTitle(inspection.task, inspection.event.title, t, display.plant)}
        </p>
      )}
      {summary !== 'none' && !compact && task && (
        <p className="text-sm break-words">
          {calendarActivityTitle(task, task.title, t, display.plant)} ·{' '}
          {t('workspace.versionScope', { name: task.bedName ?? t('timeline.whole') })}
          {task.areaNumber && ` · ${t('editor.areaNumber', { number: task.areaNumber })}`}
        </p>
      )}
      {!compact && task?.status === 'planned' && task.greenManureCut && (
        <GreenManureCutAdvice
          profile={task.greenManureCut.profile}
          sowingDate={task.greenManureSownOn ?? ''}
          cutDate={task.plannedDate}
          nextCropDate={task.greenManureCut.nextCropDate}
        />
      )}
      {task?.status === 'planned' && (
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
      {manageLayout && inspectionDocument(inspection) && (
        <Button variant="secondary" disabled={busy} onClick={() => onAction('copy', inspection)}>
          {t(task ? 'workspace.copyPlan' : 'workspace.fromVersion')}
        </Button>
      )}
      {inspection.kind === 'recorded' && (
        <>
          {manageLayout && (
            <Button variant="secondary" disabled={busy} onClick={() => onAction('startCorrection', inspection)}>
              {t('workspace.correct')}
            </Button>
          )}
          <Button variant="danger" disabled={busy} onClick={() => onAction('deleteRecord', inspection)}>
            {t('timeline.deleteRecord')}
          </Button>
        </>
      )}
      {task?.status === 'planned' && (
        <Button variant="danger" disabled={busy} onClick={() => onAction('cancel', inspection)}>
          {t('timeline.cancelPlan')}
        </Button>
      )}
    </div>
  );
}
