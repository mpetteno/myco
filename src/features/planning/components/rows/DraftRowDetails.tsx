import { greenManureCutWork } from '@/domain/activities/greenManurePlan';
import type { PlannerRow } from '@/domain/activities/plannerRows';
import { rowActivity } from '@/domain/activities/plannerRows';
import { retainAmendmentTodos } from '@/domain/activities/preparationAmendments';
import { MAX_NOTES_LENGTH, MAX_TITLE_LENGTH } from '@/domain/fieldLimits';
import { isSeedbedPlanType } from '@/domain/seedbed/recordedSeedbed';
import { TaskWorkFields } from '@/features/planning/components/work/TaskWorkFields';
import { usePlanner } from '@/features/planning/hooks/plannerContext';
import { SeedbedPlanPreview } from '@/features/seedbed/components/SeedbedActivityFields';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { plainInput } from '@/shared/ui/classNames';

/** The folded details of a draft activity: title, notes, the work to do, and removing a sowing's crops from the draft. */
export function DraftRowDetails({ row }: { row: PlannerRow }) {
  const { t } = useI18n();
  const { source, pending, workFor, changeRow, stageRemoval } = usePlanner();
  const seedbed = isSeedbedPlanType(row.activityType) ? row.activityType : undefined;
  const canRemoveCrops =
    seedbed === 'seedbed_sowing' && !row.sowingBatchId && !!source.draftId && !!row.seedbedPlan?.length;
  const activity = rowActivity(row);
  return (
    <details className="text-sm">
      <summary className="min-h-11 cursor-pointer content-center">{t('timeline.activityDetails')}</summary>
      <div className="space-y-3">
        <label className="block">
          {t('timeline.title')}
          <input
            required
            maxLength={MAX_TITLE_LENGTH}
            className={plainInput}
            value={row.title}
            onChange={(event) => changeRow(row.id, { title: event.target.value })}
          />
        </label>
        <label className="block">
          {t('timeline.notes')}
          <textarea
            rows={2}
            maxLength={MAX_NOTES_LENGTH}
            className={plainInput}
            value={row.notes}
            onChange={(event) => changeRow(row.id, { notes: event.target.value })}
          />
        </label>
        {seedbed ? (
          <SeedbedPlanPreview type={seedbed} lines={row.seedbedPlan ?? []} />
        ) : (
          <TaskWorkFields
            work={{ workRecap: row.workRecap ?? '', workItems: row.workItems ?? [] }}
            pending={pending}
            recapId={`activity-recap-${row.id}`}
            onChange={(work) => changeRow(row.id, work)}
            onGenerate={() => {
              const work = row.greenManureCut ? greenManureCutWork(row.greenManureCut.profile, t) : workFor(activity);
              changeRow(row.id, retainAmendmentTodos(work, row.workItems ?? []));
            }}
          />
        )}
        {canRemoveCrops && (
          <div className="inline-block">
            <Button type="button" variant="danger" onClick={() => stageRemoval(row, { removeCrops: true })}>
              {t('timeline.removeSowingCropsFromDraft')}
            </Button>
          </div>
        )}
      </div>
    </details>
  );
}
