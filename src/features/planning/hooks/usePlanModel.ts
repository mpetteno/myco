/*
 * The plan of a draft as one model (types/planModel.ts) held in a reducer
 * (utils/planReducer.ts), with what it is planned from: the reviewed draft, the seedbed changes
 * made in the planner, and the rows as last saved. A plan opens with one row per proposal of
 * the review, the details saved with the draft for it and the rows added by hand; a save of the
 * rows sends the whole list at the version it was read at. After a reload it opens with what was
 * typed in it before (utils/keptEdits.ts).
 */

import { useReducer } from 'react';

import { activityKey } from '@/domain/activities/activityProposals';
import type { ActivityProposal } from '@/domain/activities/activityProposals';
import {
  editableSavedRows,
  manualDraftActivities,
  manualSowingCrops,
  savedRow,
  sowingCrop,
  rowProposal,
  storedProposal,
  isPositionProposal,
} from '@/domain/activities/draftActivities';
import type { DraftActivity, SavedDraftActivity } from '@/domain/activities/draftActivities';
import { draftProposals } from '@/domain/activities/draftProposals';
import type { DraftSource } from '@/domain/activities/drafts';
import {
  draftActivityFromProposal,
  rowWork,
  withCurrentWork,
  withDraftDetails,
} from '@/domain/activities/newDraftActivities';
import type { PlanInput, PlanLanguage } from '@/domain/activities/newDraftActivities';
import { gardenWithSeedbedChanges } from '@/domain/activities/planSeedbed';
import { MAX_TITLE_LENGTH } from '@/domain/fieldLimits';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { seedbedLinksByKey } from '@/domain/seedbed/seedbed';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { PlanRunner } from '@/features/planning/hooks/usePlanRunner';
import type { PlanModelState, ReviewedDraftPlan, OpeningProps } from '@/features/planning/types/draftPlan';
import type { PlanOpening } from '@/features/planning/types/planModel';
import { withTypedEdits } from '@/features/planning/utils/keptEdits';
import { openedPlan, planReducer } from '@/features/planning/utils/planReducer';
import { saveDraftActivities } from '@/features/records/api/draftRepository';
import { useI18n } from '@/shared/i18n/I18nProvider';

type RowsToOpen = {
  cached: readonly SavedDraftActivity[];
  source: DraftSource;
  garden: SavedGarden;
  proposals: readonly ActivityProposal[];
  newRow: (proposal: ActivityProposal, options: { automatic: boolean }) => DraftActivity;
} & Pick<OpeningProps, 'bedId' | 'manualTitle' | 'manualDate'>;

type PlanToOpen = Pick<
  OpeningProps,
  'source' | 'review' | 'stored' | 'typed' | 'bedId' | 'manualTitle' | 'manualDate'
> &
  Pick<PlanRunner, 'request'>;

/** The plan and the draft it belongs to. */
export function usePlanModel({ request, ...opened }: PlanToOpen): PlanModelState {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const language = { t, locale, display };
  const [model, edit] = useReducer(planReducer, undefined, () => openedPlan(openingPlan(opened, language)));
  const { reviewed, seedbedChanges } = model;
  const { source, review, proposals } = reviewed;
  const savedSeedbedLinks = seedbedLinksByKey(source.garden.seedbed?.links);
  const garden = gardenWithSeedbedChanges(source.garden, savedSeedbedLinks, seedbedChanges);

  function workFor(proposal: ActivityProposal, current: PlanInput = reviewed) {
    return rowWork(proposal, current, language);
  }

  function newRow(proposal: ActivityProposal, options: { automatic: boolean }, current: PlanInput = reviewed) {
    return draftActivityFromProposal(proposal, options, current, language);
  }

  function missingPositionRows(current: readonly DraftActivity[], next: ReviewedDraftPlan) {
    const active = new Set(current.flatMap((row) => (row.proposal ? [activityKey(row.proposal)] : [])));
    return next.proposals
      .filter((proposal) => isPositionProposal(proposal) && !active.has(activityKey(proposal)))
      .map((proposal) => newRow(proposal, { automatic: true }, next));
  }

  async function storeRows(nextSource: DraftSource, rows: readonly SavedDraftActivity[]) {
    const { draftId } = nextSource;
    if (!draftId) return;
    const draft = { gardenId: nextSource.garden.id, id: draftId, version: nextSource.version };
    const key = JSON.stringify(['save-plan-rows', draftId, nextSource.version, model.stored.version, rows]);
    const stored = await request(key, (id) => saveDraftActivities(draft, model.stored.version, rows, id));
    edit({ type: 'rowsStored', stored });
  }

  async function persistPlan(nextSource: DraftSource, nextRows: readonly DraftActivity[]) {
    await storeRows(nextSource, nextRows.map(savedRow));
  }

  return {
    ...model,
    source,
    review,
    proposals,
    savedSeedbedLinks,
    garden,
    seedbedEdited: garden !== source.garden,
    edit,
    workFor,
    newRow,
    missingPositionRows,
    persistPlan,
    storeRows,
  };
}

// The plan as it opens: the review's proposals and the rows kept for them.
function openingPlan(
  { source, review, stored, typed, ...added }: Omit<PlanToOpen, 'request'>,
  language: PlanLanguage,
): PlanOpening {
  const reviewed = { source, review, proposals: draftProposals(source.garden, review) };
  const newRow = (proposal: ActivityProposal, options: { automatic: boolean }) =>
    draftActivityFromProposal(proposal, options, reviewed, language);
  const savedRows = openingRows({
    cached: editableSavedRows(stored.rows, review),
    source,
    // No seedbed change exists yet, so the garden is the saved one.
    garden: source.garden,
    proposals: reviewed.proposals,
    newRow,
    ...added,
  });
  const current = (row: DraftActivity) => withCurrentWork(row, newRow(rowProposal(row), { automatic: false }));
  const editedRows = typed ? withTypedEdits(savedRows, typed, source).map(current) : savedRows;
  return { reviewed, savedRows, editedRows, stored };
}

function openingRows({ cached, source, garden, proposals, newRow, ...added }: RowsToOpen) {
  const { bedId, manualTitle, manualDate } = added;
  const manual = manualDraftActivities(cached, source);
  const manualCrops = manualSowingCrops(manual);
  const plannedCrops = new Set(
    garden.seedbed?.links.filter((link) => link.sowingManagedInPlanner).map((link) => link.cropKey),
  );
  const generated = proposals.flatMap((proposal) => {
    const crop = sowingCrop(proposal);
    if (crop && manualCrops.has(crop) && plannedCrops.has(crop)) return [];
    const row = newRow(proposal, { automatic: true });
    const previous = storedProposal(cached, proposal);
    return [
      previous
        ? withDraftDetails(
            row,
            previous.activityKey === activityKey(proposal) ? previous : { ...previous, title: row.title },
          )
        : row,
    ];
  });
  generated.push(...manual.map((row) => withCurrentWork(row, newRow(rowProposal(row), { automatic: false }))));
  if (!manualTitle && !manualDate) return generated;
  const activity = newRow({ type: 'other', bedId }, { automatic: false });
  return [
    ...generated,
    { ...activity, title: manualTitle?.slice(0, MAX_TITLE_LENGTH) ?? activity.title, plannedDate: manualDate ?? '' },
  ];
}
