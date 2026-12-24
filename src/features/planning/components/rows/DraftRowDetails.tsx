import { writtenWork } from '@/domain/activities/activityWork';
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
import { Disclosure } from '@/shared/ui/Disclosure';

/** The folded details of a draft activity: title, notes and the work to do. */
export function DraftRowDetails({ row }: { row: DraftActivity }) {
  const { t } = useI18n();
  const { busy, workFor } = usePlannerView();
  const { changeRow } = usePlannerActions();
  const seedbed = isSeedbedActivityType(row.activityType) ? row.activityType : undefined;
  const activity = rowProposal(row);
  return (
    <Disclosure inline className="text-sm" title={t('planning.activityDetails')}>
      <div className="space-y-3">
        <label className="block">
          {t('activity.title')}
          <input
            required
            maxLength={MAX_TITLE_LENGTH}
            className={plainInput}
            value={row.title}
            onChange={(event) => changeRow(row.id, { title: event.target.value })}
          />
        </label>
        <label className="block">
          {t('activity.notes')}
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
            work={writtenWork(row)}
            busy={busy}
            recapId={`activity-recap-${row.id}`}
            onChange={(work) => changeRow(row.id, work)}
            onGenerate={() => {
              const work = row.greenManureCut ? greenManureCutWork(row.greenManureCut.profile, t) : workFor(activity);
              changeRow(row.id, retainAmendmentTodos(work, row.workItems ?? []));
            }}
          />
        )}
      </div>
    </Disclosure>
  );
}
