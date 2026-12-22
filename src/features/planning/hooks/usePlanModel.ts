/*
 * The plan of a draft as one model (types/planModel.ts) held in a reducer
 * (utils/planReducer.ts), with what it is planned from: the reviewed draft, the seedbed changes
 * made in the planner, and the rows as last saved. A plan opens with one row per proposal of
 * the review, the details saved with the draft for it and the rows added by hand; a save of the
 * rows sends the whole list at the version it was read at.
 */

import { useReducer } from 'react';

import { activityKey } from '@/domain/activities/activityProposals';
import type { ActivityProposal } from '@/domain/activities/activityProposals';
import {
  draftRowKey,
  editableSavedRows,
  manualDraftActivities,
  manualSowingCrops,
  savedRow,
  sowingCrop,
  storedProposal,
  isPositionProposal,
} from '@/domain/activities/draftActivities';
import type { DraftActivity, SavedDraftActivity } from '@/domain/activities/draftActivities';
import { draftProposals } from '@/domain/activities/draftProposals';
import type { DraftSource } from '@/domain/activities/drafts';
import { draftActivityFromProposal, rowWork, withDraftDetails } from '@/domain/activities/newDraftActivities';
import type { PlanInput, PlanLanguage } from '@/domain/activities/newDraftActivities';
import { gardenWithSeedbedChanges } from '@/domain/activities/planSeedbed';
import { MAX_TITLE_LENGTH } from '@/domain/fieldLimits';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { seedbedLinksByKey } from '@/domain/seedbed/seedbed';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { PlanRunner } from '@/features/planning/hooks/usePlanRunner';
import type { PlanModelState, ReviewedDraftPlan, OpeningProps } from '@/features/planning/types/draftPlan';
import type { PlanOpening } from '@/features/planning/types/planModel';
import { openedPlan, planReducer } from '@/features/planning/utils/planReducer';
import { loadDraftActivities, saveDraftActivities } from '@/features/records/api/draftRepository';
import { dataError, toDataError } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';

type RowsToOpen = {
  cached: readonly SavedDraftActivity[];
  source: DraftSource;
  garden: SavedGarden;
  focusedProposals: readonly ActivityProposal[];
  activityFocus: string | undefined;
  newRow: (proposal: ActivityProposal, options: { automatic: boolean }) => DraftActivity;
} & Pick<OpeningProps, 'bedId' | 'manualTitle' | 'manualDate'>;

type PlanToOpen = Pick<OpeningProps, 'source' | 'review' | 'stored' | 'bedId' | 'manualTitle' | 'manualDate'> &
  Pick<PlanRunner, 'request'> & {
    initialFocus?: string;
  };

/** The plan and the draft it belongs to. */
export function usePlanModel({ initialFocus, request, ...opened }: PlanToOpen): PlanModelState {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const language = { t, locale, display };
  const [model, edit] = useReducer(planReducer, undefined, () =>
    openedPlan(openingPlan({ ...opened, initialFocus }, language)),
  );
  const { reviewed, seedbedChanges, activityFocus } = model;
  const { source, review, proposals } = reviewed;
  const focusedProposals = activityFocus
    ? proposals.filter((proposal) => activityKey(proposal) === activityFocus)
    : proposals;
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
      .filter(
        (proposal) =>
          isPositionProposal(proposal) &&
          !active.has(activityKey(proposal)) &&
          (!activityFocus || activityFocus === activityKey(proposal)),
      )
      .map((proposal) => newRow(proposal, { automatic: true }, next));
  }

  // The list and the draft refuse with the same conflict. Only a list another tab or member saved
  // since it was read says so, to reload the plan; a draft saved elsewhere reads as any conflict.
  async function storeRows(nextSource: DraftSource, rows: readonly SavedDraftActivity[]) {
    const { draftId } = nextSource;
    if (!draftId) return;
    const draft = { gardenId: nextSource.garden.id, id: draftId, version: nextSource.version };
    const key = JSON.stringify(['save-plan-rows', draftId, nextSource.version, model.stored.version, rows]);
    try {
      const stored = await request(key, (id) => saveDraftActivities(draft, model.stored.version, rows, id));
      edit({ type: 'rowsStored', stored });
    } catch (problem) {
      if (toDataError(problem).kind === 'conflict' && (await listChanged(draftId)))
        throw dataError('timeline.planRowsChanged', { kind: 'conflict' });
      throw problem;
    }
  }

  async function listChanged(draftId: string) {
    const current = await loadDraftActivities(draftId).catch(() => undefined);
    return current !== undefined && current.version !== model.stored.version;
  }

  async function persistPlan(
    nextSource: DraftSource,
    nextRows: readonly DraftActivity[],
    focus?: string,
    removedKeys?: ReadonlySet<string>,
  ) {
    const entries = nextRows.map(savedRow);
    const replaced = new Set(entries.map(draftRowKey));
    const otherRows = focus
      ? model.stored.rows.filter(
          (row) => row.activityKey !== focus && !replaced.has(draftRowKey(row)) && !removedKeys?.has(draftRowKey(row)),
        )
      : [];
    await storeRows(nextSource, [...otherRows, ...entries]);
  }

  return {
    ...model,
    source,
    review,
    proposals,
    savedSeedbedLinks,
    garden,
    seedbedEdited: garden !== source.garden,
    focusedProposals,
    edit,
    workFor,
    newRow,
    missingPositionRows,
    persistPlan,
    storeRows,
  };
}

// The plan as it opens: the review's proposals, the rows kept for them, and with a focus the
// generated row of every activity, which the hidden rows start from.
function openingPlan(
  { source, review, stored, initialFocus, ...added }: Omit<PlanToOpen, 'request'>,
  language: PlanLanguage,
): PlanOpening {
  const reviewed = { source, review, proposals: draftProposals(source.garden, review) };
  const newRow = (proposal: ActivityProposal, options: { automatic: boolean }) =>
    draftActivityFromProposal(proposal, options, reviewed, language);
  const focusedProposals = initialFocus
    ? reviewed.proposals.filter((proposal) => activityKey(proposal) === initialFocus)
    : reviewed.proposals;
  const savedRows = openingRows({
    cached: editableSavedRows(stored.rows, review),
    source,
    // No seedbed change exists yet, so the garden is the saved one.
    garden: source.garden,
    focusedProposals,
    activityFocus: initialFocus,
    newRow,
    ...added,
  });
  const hiddenDefaultRows = new Map(
    initialFocus
      ? reviewed.proposals.map((proposal) => [activityKey(proposal), newRow(proposal, { automatic: true })] as const)
      : [],
  );
  return { reviewed, activityFocus: initialFocus, savedRows, hiddenDefaultRows, stored };
}

function openingRows({ cached, source, garden, focusedProposals, activityFocus, newRow, ...added }: RowsToOpen) {
  const { bedId, manualTitle, manualDate } = added;
  const manual = activityFocus ? [] : manualDraftActivities(cached, source);
  const manualCrops = manualSowingCrops(manual);
  const plannedCrops = new Set(
    garden.seedbed?.links.filter((link) => link.sowingManagedInPlanner).map((link) => link.cropKey),
  );
  const generated = focusedProposals.flatMap((proposal) => {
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
  generated.push(...manual);
  if (!manualTitle && !manualDate) return generated;
  const activity = newRow({ type: 'other', bedId }, { automatic: false });
  return [
    ...generated,
    { ...activity, title: manualTitle?.slice(0, MAX_TITLE_LENGTH) ?? activity.title, plannedDate: manualDate ?? '' },
  ];
}
