import { scopeLabel } from '@/domain/activities/activityProposals';
import type { ActivityChange } from '@/domain/activities/activityProposals';
import type { DraftActivity } from '@/domain/activities/draftActivities';
import { replacingAreas } from '@/domain/activities/undoDraftActivityChanges';
import { recordingWaitsFor } from '@/domain/activities/waitingWork';
import { usePlannerActions, usePlannerView } from '@/features/planning/hooks/plannerContext';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { formatList } from '@/shared/i18n/lists';
import { Button } from '@/shared/ui/Button';
import { Hint } from '@/shared/ui/Hint';

// A dressing left out stays in the plan with nothing to spread, so that the draft does not propose it again.
const noDressing: Partial<DraftActivity> = { amendments: { lines: [] }, plannedDate: '' };

/** Schedule, done and remove for one draft activity, with what a green manure cut, a mulch layer or a new area is still waiting for. */
export function DraftRowActions({ row }: { row: DraftActivity }) {
  const { t } = useI18n();
  const { needsDraftSave, relatedById, unneeded, review } = usePlannerView();
  const { changeRow, stageRemoval, schedule, openRecordDialog } = usePlannerActions();
  const cut = row.greenManureCut;
  const dressing = !!row.proposal?.dressedAreas;
  const skipped = unneeded.has(row.id);
  const waitingForSowing = cut && relatedById.get(cut.sowingId ?? '')?.status !== 'completed';
  const waitingFor = row.proposal && recordingWaitsFor(row.proposal, review.base);
  return (
    <>
      {row.cutParentId && <p className="text-sm">{t('greenManure.scheduleSowingFirst')}</p>}
      {!row.cutParentId && waitingForSowing && <p className="text-sm">{t('greenManure.waitForSowing')}</p>}
      {waitingFor && <p className="text-sm">{t(waitingFor)}</p>}
      {row.proposal && !dressing && <RemovalHint changes={row.proposal.changes ?? []} />}
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          width="auto"
          disabled={needsDraftSave || !!row.cutParentId || skipped}
          onClick={() => void schedule([row])}
        >
          {t('planning.scheduleOne')}
        </Button>
        <Button
          type="button"
          width="auto"
          variant="secondary"
          disabled={needsDraftSave || waitingForSowing || !!waitingFor || skipped}
          onClick={() => openRecordDialog(row)}
        >
          {t('activity.recordDone')}
        </Button>
        {dressing ? (
          !skipped && (
            <Button type="button" width="auto" variant="danger" onClick={() => changeRow(row.id, noDressing)}>
              {t('amendment.skip')}
            </Button>
          )
        ) : (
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
        )}
      </div>
    </>
  );
}

// What removing the row does to the draft; it names the areas that would give their place back to recorded ones.
function RemovalHint({ changes }: { changes: readonly ActivityChange[] }) {
  const { t, locale } = useI18n();
  const { garden, review } = usePlannerView();
  const areas = replacingAreas(garden, review.base, changes).map((scope) => scopeLabel(garden, review.base, scope, t));
  return (
    <Hint>
      {areas.length
        ? t('planning.removeReplacementHelp', { areas: formatList(areas, locale) })
        : t('planning.removeActivityHelp')}
    </Hint>
  );
}
