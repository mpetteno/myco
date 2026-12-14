/*
 * Rebuilds the rows of a plan draft after the draft was saved. The review is asked again, and
 * each new suggestion keeps the row edited for it, or the details kept in this browser. A
 * row added by hand stays while its place exists and its seedbed still matches.
 */

import { useRef } from 'react';

import { activitySuggestions } from '@/domain/activities/activitySuggestions';
import { activityKey, matchesActivityScope, scopeAreas } from '@/domain/activities/draftActivityPlan';
import type { Suggestion } from '@/domain/activities/draftActivityPlan';
import type { DraftSource } from '@/domain/activities/gardenTimeline';
import {
  draftRowKey,
  editableSavedRows,
  manualDraftRows,
  rowActivity,
  scopedRowSeedbed,
  sowingCrop,
} from '@/domain/activities/plannerRows';
import type { PlannerRow, SavedPlanRow } from '@/domain/activities/plannerRows';
import { withDraftDetails } from '@/domain/activities/planRowFactory';
import type { ReferenceData } from '@/domain/catalogue/referenceModel';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import { bufferedSowingPlan, isSeedbedPlanType } from '@/domain/seedbed/recordedSeedbed';
import { seedbedLinkKey } from '@/domain/seedbed/seedbed';
import { reviewDraftActivities } from '@/features/actual-state/api/activityRepository';
import { timelineError } from '@/features/actual-state/api/timelineRepository';
import type { Plan, RefreshContext } from '@/features/planning/types/planDraftTypes';
import { readDraftPlan } from '@/features/planning/utils/draftPlanStorage';
import { storageErrorText } from '@/shared/errors/gardenErrors';
import { useI18n } from '@/shared/i18n/I18nProvider';

type ManualRows = {
  nextSource: DraftSource;
  cached: readonly SavedPlanRow[];
  editedRows: readonly PlannerRow[];
  mergedTransplants: ReadonlySet<string>;
  keepSowings: boolean;
  activityFocus: string | undefined;
  references: ReferenceData | null;
};

export type DraftRefresh = {
  /** Rebuilds the plan from a saved draft. A failure keeps the context to retry from. */
  refreshSavedPlan: (next: RefreshContext) => Promise<boolean>;
  /** Gives the focus to the planting row of this area once the plan is rebuilt. */
  focusEstablishment: (scope: Pick<PlannerRow, 'bedId' | 'areaId'>) => void;
};

/** Rebuilds the plan after a save. */
export function useDraftRefresh(plan: Plan): DraftRefresh {
  const { t } = useI18n();
  const { today, userId, initialRows, proposals, seedbedChanges, savedSeedbedLinks, newRow } = plan;
  const { setRows, setContext, setSeedbedChanges, setInitialRows, setSaved, setError } = plan;
  const establishmentFocus = useRef<Pick<PlannerRow, 'bedId' | 'areaId'> | undefined>(undefined);

  async function refreshPlan({ source: nextSource, keepSowings, removedKeys, editedRows }: RefreshContext) {
    const nextReview = await reviewDraftActivities(nextSource, today);
    const nextContext = {
      source: nextSource,
      review: nextReview,
      proposals: activitySuggestions(nextSource.garden, nextReview),
    };
    const reviewKey = (proposal: Suggestion) => {
      const crop = keepSowings && sowingCrop(proposal);
      return crop ? JSON.stringify(['seedbed_sowing', crop]) : activityKey(proposal);
    };
    const bySuggestion = (items: readonly PlannerRow[]) =>
      new Map(items.flatMap((row) => (row.suggestion ? [[reviewKey(row.suggestion), row] as const] : [])));
    const previousRows = bySuggestion(editedRows);
    const previousDefaults = bySuggestion(initialRows);
    const cached = editableSavedRows(readDraftPlan(userId, nextSource), nextReview).filter(
      (row) => !removedKeys.has(draftRowKey(row)),
    );
    const cachedByKey = new Map(cached.map((row) => [row.activityKey, row]));
    const cachedProposals = new Map(
      proposals.flatMap((proposal) => {
        const entry = cachedByKey.get(activityKey(proposal));
        return entry ? [[reviewKey(proposal), entry] as const] : [];
      }),
    );
    function updatedRow(row: PlannerRow, proposal: Suggestion): PlannerRow {
      return row.suggestion && activityKey(row.suggestion) === activityKey(proposal)
        ? row
        : { ...row, suggestion: proposal, seedbedPlan: proposal.seedbedPlan };
    }
    const newTransplantScopes = new Set(
      [...seedbedChanges].flatMap(([key, { link, countOnly, manualTransplantId }]) =>
        (countOnly || manualTransplantId) && !savedSeedbedLinks.has(key)
          ? [JSON.stringify([link.bedId, link.areaId])]
          : [],
      ),
    );
    const mergedTransplants = new Set<string>();
    const suggestions = nextContext.proposals.map((proposal) => {
      const previousDefault = previousDefaults.get(reviewKey(proposal));
      const manualTransplant =
        proposal.type === 'transplant' && newTransplantScopes.has(JSON.stringify([proposal.bedId, proposal.areaId]))
          ? editedRows.find(
              (row) =>
                !row.suggestion &&
                row.activityType === 'transplant' &&
                (matchesActivityScope(proposal, rowActivity(row)) ||
                  JSON.stringify(row.seedbedPlan) === JSON.stringify(proposal.seedbedPlan)),
            )
          : undefined;
      if (manualTransplant) mergedTransplants.add(manualTransplant.id);
      const previous = previousRows.get(reviewKey(proposal)) ?? manualTransplant;
      const stored = cachedProposals.get(reviewKey(proposal));
      const baseline = previousDefault
        ? updatedRow(previousDefault, proposal)
        : newRow(proposal, { automatic: true }, nextContext);
      // A row the draft already had is updated; a new one takes its cached details, if any.
      const cachedRow = !previous && stored ? withDraftDetails(baseline, stored) : baseline;
      return {
        baseline,
        previous,
        crop: sowingCrop(proposal),
        row: previous ? updatedRow(previous, proposal) : cachedRow,
      };
    });
    const manualRows = refreshedManualRows({
      nextSource,
      cached,
      editedRows,
      mergedTransplants,
      keepSowings,
      activityFocus: plan.activityFocus,
      references: plan.reference.references,
    });
    const manualSowingCrops = new Set(
      manualRows
        .filter((row) => row.activityType === 'seedbed_sowing')
        .flatMap((row) => (row.seedbedPlan ?? []).map((line) => plantSelectionKey(line.plant))),
    );

    const nextRows = [
      ...suggestions.flatMap((item) =>
        keepSowings && !item.previous && item.crop && manualSowingCrops.has(item.crop) ? [] : [item.row],
      ),
      ...manualRows,
    ];
    if (establishmentFocus.current) {
      const { bedId, areaId } = establishmentFocus.current;
      plan.focusAfterUpdate(
        nextRows.find(
          (row) =>
            row.bedId === bedId &&
            row.areaId === areaId &&
            (row.activityType === 'transplant' || row.activityType === 'planting'),
        )?.id,
      );
      establishmentFocus.current = undefined;
    }
    setRows(nextRows);
    setContext(nextContext);
    setSeedbedChanges(new Map());
    plan.setActivityFocus(undefined);
    plan.setInvalidRows(new Set());
    plan.setRefreshContext(undefined);
    try {
      plan.persistPlan(nextSource, nextRows);
      plan.setRemovedLocalBatches(new Set());
      setInitialRows(nextRows);
      setSaved(true);
      setError('');
      return true;
    } catch (problem) {
      setInitialRows(suggestions.map((item) => item.baseline));
      setError(storageErrorText(timelineError(problem), t));
      return false;
    }
  }

  async function refreshSavedPlan(next: RefreshContext) {
    try {
      return await refreshPlan(next);
    } catch {
      setError(t('timeline.sowingRemovalRefreshFailed'));
      return false;
    }
  }

  function focusEstablishment(scope: Pick<PlannerRow, 'bedId' | 'areaId'>) {
    establishmentFocus.current = scope;
  }

  return { refreshSavedPlan, focusEstablishment };
}

function refreshedManualRows({ nextSource, cached, editedRows, mergedTransplants, keepSowings, ...use }: ManualRows) {
  const manualInputs = new Map(
    (use.activityFocus ? manualDraftRows(cached, nextSource) : []).map((row) => [row.id, row]),
  );
  for (const row of editedRows) if (!row.suggestion) manualInputs.set(row.id, row);
  const nextLinks = new Map(nextSource.garden.seedbed?.links.map((link) => [seedbedLinkKey(link), link]));
  return [...manualInputs.values()].flatMap((row) => {
    if (
      row.suggestion ||
      mergedTransplants.has(row.id) ||
      (row.areaId &&
        !nextSource.garden.beds.some((bed) => bed.id === row.bedId && scopeAreas(bed).includes(row.areaId!)))
    )
      return [];
    if (!isSeedbedPlanType(row.activityType) || row.sowingBatchId) return [row];
    const seedbedPlan = scopedRowSeedbed(nextSource.garden, row.activityType, row);
    const currentPlan =
      row.activityType === 'seedbed_sowing' ? bufferedSowingPlan(seedbedPlan, nextLinks, use.references) : seedbedPlan;
    if (
      JSON.stringify(row.seedbedPlan) === JSON.stringify(seedbedPlan) ||
      JSON.stringify(row.seedbedPlan) === JSON.stringify(currentPlan)
    )
      return [row];
    if (keepSowings && row.activityType === 'seedbed_sowing') {
      const crops = new Set(row.seedbedPlan?.map((line) => plantSelectionKey(line.plant)));
      const lines = seedbedPlan.filter((line) => crops.has(plantSelectionKey(line.plant)));
      if (lines.length) return [{ ...row, seedbedPlan: lines }];
    }
    return [];
  });
}
