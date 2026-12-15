/*
 * What a plan draft derives on every render from its rows and the review: the rows with the
 * seedbed changes projected on them, the cards they group into, and the transplants and
 * sowings they plan with their timings. Nothing is stored here.
 */

import { useMemo } from 'react';

import { activitySuggestions } from '@/domain/activities/activitySuggestions';
import { activityKey } from '@/domain/activities/draftActivityPlan';
import type { Suggestion } from '@/domain/activities/draftActivityPlan';
import { sowingCardsByItem, transplantCardsByItem } from '@/domain/activities/planCards';
import {
  draftRowKey,
  editableSavedRows,
  manualDraftRows,
  rowActivity,
  savedRow,
  storedProposal,
} from '@/domain/activities/plannerRows';
import type { PlannerRow } from '@/domain/activities/plannerRows';
import { bufferedSowing, seedbedProjection } from '@/domain/activities/plannerSeedbed';
import { rowsReadyToSchedule, transplantPositionPlans } from '@/domain/activities/planPositions';
import { listedPlan, reviewedWork, sowingDate } from '@/domain/activities/planReview';
import { pairedCut, withDraftDetails } from '@/domain/activities/planRowFactory';
import { planTimings } from '@/domain/activities/planTiming';
import {
  outdoorPlantings,
  seedbedSowings,
  sowingWindowsOf,
  timedTransplant,
  transplantOptionsIn,
  transplantSupplyPlans,
} from '@/domain/activities/planTransplants';
import { preparationAmendmentScope } from '@/domain/activities/preparationAmendments';
import type { TransplantSupply } from '@/domain/activities/transplantReadiness';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import { transplantCandidates } from '@/domain/seedbed/recordedSeedbed';
import { seedbedLinkKey } from '@/domain/seedbed/seedbed';
import { usePlanningReferences } from '@/features/advice/hooks/usePlanningReferences';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { useGroundCatalogue } from '@/features/catalogue/products/api/groundRepository';
import type {
  PlanCards,
  PlanInputs,
  PlanProgress,
  PlanRows,
  PlanRowsView,
  PlanStatus,
  PlanTransplantView,
} from '@/features/planning/types/planDraftTypes';
import { readDraftPlan } from '@/features/planning/utils/draftPlanStorage';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { useAmendmentHistory } from './useAmendmentHistory';

type PlanState = PlanInputs & PlanRows & PlanStatus & PlanProgress & PlanCards;

/** The rows as the planner shows them. With a focus, the rows of the other activities are hidden but still count. */
export function usePlanRowsView(plan: PlanState): PlanRowsView {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const { userId, context, source, review, proposals, garden, seedbedChanges, rows, overviewDefaults } = plan;
  const { activityFocus, stagedRemovals, removedLocalBatches } = plan;
  const reference = usePlanningReferences(userId);
  const hasRemovals = stagedRemovals.length > 0;
  const work = reviewedWork(review, source.version);
  const { relatedById, related, completed } = work;

  const editedKeys = new Set(
    [...rows, ...stagedRemovals.map(({ row }) => row)].flatMap((row) =>
      row.suggestion ? [activityKey(row.suggestion)] : [],
    ),
  );
  const editedIds = new Set([...rows.map((row) => row.id), ...stagedRemovals.map(({ row }) => row.id)]);
  const cached = activityFocus ? editableSavedRows(readDraftPlan(userId, source), review) : [];
  const overviewRows = activityFocus
    ? [
        ...proposals.flatMap((proposal) => {
          const key = activityKey(proposal);
          if (editedKeys.has(key)) return [];
          const previous = storedProposal(cached, proposal);
          const row = overviewDefaults.get(key);
          if (!row) return [];
          const candidate = previous ? withDraftDetails(row, previous) : row;
          return editedIds.has(candidate.id) ? [] : [candidate];
        }),
        // A saved manual day cleared here stays off its card until the plan is saved without it.
        ...manualDraftRows(cached, source).filter(
          (row) => !editedIds.has(row.id) && !removedLocalBatches.has(draftRowKey(savedRow(row))),
        ),
      ]
    : [];
  const sowingProposals = useMemo(
    () =>
      (seedbedChanges.size ? activitySuggestions(garden, review) : proposals).filter(
        (proposal) => proposal.type === 'seedbed_sowing',
      ),
    [garden, review, proposals, seedbedChanges.size],
  );
  const projectSeedbed = seedbedProjection(garden, seedbedChanges, sowingProposals, [...rows, ...overviewRows]);
  const seedbedLinks = new Map(garden.seedbed?.links.map((link) => [seedbedLinkKey(link), link]));
  const applySowingBuffer = (row: PlannerRow) => bufferedSowing(row, seedbedLinks, reference.references);
  const editableRows = rows.flatMap(projectSeedbed).map(applySowingBuffer);
  const hiddenRows = overviewRows.flatMap(projectSeedbed).map(applySowingBuffer);
  const baseRows = [...editableRows, ...hiddenRows];
  const positionPlans = transplantPositionPlans(baseRows, garden, review);
  const withCut = (row: PlannerRow) => [row, ...pairedCut(row, context, { t, locale, display })];
  const visibleRows = editableRows.flatMap(withCut);
  const allRows = [...visibleRows, ...hiddenRows.flatMap(withCut)];
  const amendmentScopes = new Map(
    allRows.flatMap((row) => {
      const scope = preparationAmendmentScope(garden, rowActivity(row));
      return scope ? [[row.id, scope] as const] : [];
    }),
  );
  const amendmentCatalogue = useGroundCatalogue(userId, { enabled: amendmentScopes.size > 0 });
  const amendmentHistory = useAmendmentHistory(
    garden.id,
    `${review.baseId}:${review.baseVersion}`,
    amendmentScopes.size > 0,
  );
  const { cancelledCuts, planItems } = listedPlan(review, source.version, work, allRows);
  const disabled = plan.pending || !!plan.refreshContext || plan.reviewRefreshNeeded;

  return {
    reference,
    hasRemovals,
    needsDraftSave: hasRemovals || plan.seedbedEdited,
    disabled,
    // Seedbed changes do not stop an unplan; a staged removal does.
    unplanDisabled: disabled || hasRemovals,
    staleFocus: !!activityFocus && !plan.focusedProposals.length,
    related,
    relatedById,
    completed,
    seedbedLinks,
    editableRows,
    hiddenRows,
    baseRows,
    positionPlans,
    visibleRows,
    allRows,
    amendmentScopes,
    amendmentCatalogue,
    amendmentHistory,
    visibleIds: new Set(visibleRows.map((row) => row.id)),
    cancelledCuts,
    planItems,
    sowingCardForItem: sowingCardsByItem(planItems),
    cardForItem: transplantCardsByItem(planItems, positionPlans),
    scheduleRows: rowsReadyToSchedule(visibleRows, positionPlans),
  };
}

/** The transplants and sowings the rows plan, where their seedlings come from, and when each activity is due. */
export function usePlanTransplantView(plan: PlanState & PlanRowsView): PlanTransplantView {
  const { garden, today, baseRows, hiddenRows, related, completed, relatedById, positionPlans, reference } = plan;
  const transplantOptions = useMemo(() => transplantCandidates(garden.beds), [garden.beds]);
  const transplantOptionsByLink = new Map(
    transplantOptions.map((line) => [
      seedbedLinkKey({ ...line.sources[0], cropKey: plantSelectionKey(line.plant) }),
      line,
    ]),
  );
  const scopedTransplantOptions = (scope: Suggestion) => transplantOptionsIn(transplantOptions, scope);
  const manualTransplants = new Set(
    baseRows.filter((row) => row.activityType === 'transplant' && !row.suggestion).map((row) => row.id),
  );
  const transplantTimingActivity = (row: PlannerRow) =>
    timedTransplant(row, positionPlans.get(row.id)?.batch, manualTransplants.has(row.id), transplantOptions);
  const outdoor = outdoorPlantings(baseRows, [...related, ...completed], transplantTimingActivity);
  const amendmentTransplants = outdoor.flatMap(({ activity }) =>
    activity.type === 'transplant' && !('status' in activity && activity.status === 'completed') ? [activity] : [],
  );

  const sowings = seedbedSowings(baseRows, [...related, ...completed]);
  const editableSowings = new Map(
    baseRows.filter((row) => row.activityType === 'seedbed_sowing').map((row) => [row.id, row]),
  );
  const hiddenSowingIds = new Set(
    hiddenRows.filter((row) => row.activityType === 'seedbed_sowing').map((row) => row.id),
  );
  const visibleSowings = sowings.filter((sowing) => !hiddenSowingIds.has(sowing.id));
  const hiddenSowings = sowings.filter((sowing) => hiddenSowingIds.has(sowing.id));
  function usesDraftSeedbed(batch: TransplantSupply) {
    const { destination, plant } = batch;
    const link =
      destination && plan.seedbedLinks.get(seedbedLinkKey({ ...destination, cropKey: plantSelectionKey(plant) }));
    return !!link && !link.transplantOnly;
  }

  const transplantPlans = transplantSupplyPlans(outdoor, {
    options: transplantOptions,
    selections: plan.sowingSelections,
    visibleSowings,
    hiddenSowings,
    references: reference.references,
    loaded: reference.loaded,
  });
  const sowingWindows = sowingWindowsOf(transplantPlans);

  function sowingDateForCut(id?: string) {
    return sowingDate(id, relatedById, baseRows);
  }
  const timingFor = planTimings({
    garden,
    today,
    references: reference.references,
    loaded: reference.loaded,
    rows: baseRows,
    outdoor,
    windows: sowingWindows,
    timedActivity: transplantTimingActivity,
    sowingDate: sowingDateForCut,
  });

  return {
    transplantOptionsByLink,
    scopedTransplantOptions,
    manualTransplants,
    transplantTimingActivity,
    amendmentTransplants,
    sowings,
    editableSowings,
    usesDraftSeedbed,
    transplantPlans,
    windowsBySowing: sowingWindows.windowsBySowing,
    sowingDateForCut,
    timingFor,
  };
}
