import type { DraftActivity } from '@/domain/activities/draftActivities';
import { usePlannerActions, usePlannerView } from '@/features/planning/hooks/plannerContext';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Hint } from '@/shared/ui/Hint';

/** Schedule, done and remove for one draft activity, with what a green manure cut is still waiting for. */
export function DraftRowActions({ row }: { row: DraftActivity }) {
  const { t } = useI18n();
  const { needsDraftSave, relatedById } = usePlannerView();
  const { changeRow, stageRemoval, schedule, openRecordDialog } = usePlannerActions();
  const cut = row.greenManureCut;
  const waitingForSowing = cut && relatedById.get(cut.sowingId ?? '')?.status !== 'completed';
  return (
    <>
      {row.cutParentId && <p className="text-sm">{t('greenManure.scheduleSowingFirst')}</p>}
      {!row.cutParentId && waitingForSowing && <p className="text-sm">{t('greenManure.waitForSowing')}</p>}
      {row.proposal && <Hint>{t('planning.removeActivityHelp')}</Hint>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          width="auto"
          disabled={needsDraftSave || !!row.cutParentId}
          onClick={() => void schedule([row])}
        >
          {t('planning.scheduleOne')}
        </Button>
        <Button
          type="button"
          width="auto"
          variant="secondary"
          disabled={needsDraftSave || waitingForSowing}
          onClick={() => openRecordDialog(row)}
        >
          {t('activity.recordDone')}
        </Button>
        <Button
          type="button"
          width="auto"
          variant="danger"
          onClick={() => {
            if (row.cutParentId) changeRow(row.cutParentId, { greenManureDraft: undefined });
            else stageRemoval(row, { positionsOnly: !!row.sowingBatchId });
          }}
        >
          {t('planning.removeActivity')}
        </Button>
      </div>
    </>
  );
}
