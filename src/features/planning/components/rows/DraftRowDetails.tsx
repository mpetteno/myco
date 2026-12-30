import { writtenWork } from '@/domain/activities/activityWork';
import { shownTexts, typedTexts } from '@/domain/activities/areaMark';
import type { WorkTexts } from '@/domain/activities/areaMark';
import type { DraftActivity } from '@/domain/activities/draftActivities';
import { rowProposal } from '@/domain/activities/draftActivities';
import { greenManureCutWork } from '@/domain/activities/greenManurePlan';
import { rowAreaNumbers } from '@/domain/activities/planReview';
import { changedWork } from '@/domain/activities/workItems';
import { MAX_NOTES_LENGTH, MAX_TITLE_LENGTH } from '@/domain/fieldLimits';
import { isSeedbedActivityType } from '@/domain/seedbed/recordedSeedbed';
import { ActivityWorkFields } from '@/features/planning/components/work/ActivityWorkFields';
import { usePlannerActions, usePlannerView } from '@/features/planning/hooks/plannerContext';
import { SeedbedLinesPreview } from '@/features/seedbed/components/SeedbedLinesPreview';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Disclosure } from '@/shared/ui/Disclosure';
import { TextAreaField } from '@/shared/ui/TextAreaField';
import { TextField } from '@/shared/ui/TextField';

/** The folded details of a draft activity: title, notes and the work to do. */
export function DraftRowDetails({ row }: { row: DraftActivity }) {
  const { t } = useI18n();
  const { busy, garden, review, newRow, workFor, workItemsFor } = usePlannerView();
  const { changeRow } = usePlannerActions();
  const seedbed = isSeedbedActivityType(row.activityType) ? row.activityType : undefined;
  const activity = rowProposal(row);
  const work = { ...writtenWork(row), workItems: workItemsFor(row) };
  // A person reads and changes the texts with their numbers; what they leave as it is keeps its mark.
  const numbers = rowAreaNumbers(row, { garden, base: review.base });
  const shown = shownTexts({ title: row.title, ...work }, numbers);
  const typed = (texts: WorkTexts) =>
    typedTexts(texts, numbers, [{ title: row.title, ...work }, newRow(activity, { automatic: false })]);
  return (
    <Disclosure inline className="text-sm" title={t('planning.activityDetails')}>
      <div className="space-y-3">
        <TextField
          id={`activity-title-${row.id}`}
          label={t('activity.title')}
          required
          maxLength={MAX_TITLE_LENGTH}
          value={shown.title}
          onChange={(event) => changeRow(row.id, typed({ title: event.target.value }))}
        />
        <TextAreaField
          id={`activity-notes-${row.id}`}
          label={t('activity.notes')}
          maxLength={MAX_NOTES_LENGTH}
          value={row.notes}
          onChange={(event) => changeRow(row.id, { notes: event.target.value })}
        />
        {seedbed ? (
          <SeedbedLinesPreview type={seedbed} lines={row.seedbedLines ?? []} />
        ) : (
          <ActivityWorkFields
            work={shown}
            help={t('work.help')}
            busy={busy}
            recapId={`activity-recap-${row.id}`}
            onChange={(changed) => {
              const { workRecap, workItems = [] } = typed(changed);
              changeRow(row.id, { workRecap, ...changedWork({ ...row, ...work }, workItems) });
            }}
            onGenerate={() => {
              changeRow(row.id, {
                ...(row.greenManureCut ? greenManureCutWork(row.greenManureCut.profile, t) : workFor(activity)),
                removedWork: undefined,
              });
            }}
          />
        )}
      </div>
    </Disclosure>
  );
}
