import type { DraftActivity } from '@/domain/activities/draftActivities';
import { rowProposal } from '@/domain/activities/draftActivities';
import { greenManureCutWork } from '@/domain/activities/greenManurePlan';
import { retainAmendmentTodos } from '@/domain/activities/preparationAmendments';
import { MAX_NOTES_LENGTH, MAX_TITLE_LENGTH } from '@/domain/fieldLimits';
import { isSeedbedActivityType } from '@/domain/seedbed/recordedSeedbed';
import { ActivityWorkFields } from '@/features/planning/components/work/ActivityWorkFields';
import { usePlannerActions, usePlannerView } from '@/features/planning/hooks/plannerContext';
import { SeedbedLinesPreview } from '@/features/seedbed/components/SeedbedLinesPreview';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { plainInput } from '@/shared/ui/classNames';

/** The folded details of a draft activity: title, notes and the work to do. */
export function DraftRowDetails({ row }: { row: DraftActivity }) {
  const { t } = useI18n();
  const { pending, workFor } = usePlannerView();
  const { changeRow } = usePlannerActions();
  const seedbed = isSeedbedActivityType(row.activityType) ? row.activityType : undefined;
  const activity = rowProposal(row);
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
          <SeedbedLinesPreview type={seedbed} lines={row.seedbedLines ?? []} />
        ) : (
          <ActivityWorkFields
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
      </div>
    </details>
  );
}
