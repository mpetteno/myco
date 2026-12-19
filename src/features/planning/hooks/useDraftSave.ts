/*
 * Saves what the plan of a draft changes in the draft itself: the plantings it removes and
 * the seedbed it changes. When the document stays the same only the rows are saved, with the
 * draft; otherwise the draft is saved and the rows are rebuilt from the new version.
 */

import type { Suggestion } from '@/domain/activities/draftActivityPlan';
import { documentOf, sameDocument } from '@/domain/activities/gardenTimeline';
import { draftRowKey, savedRow } from '@/domain/activities/plannerRows';
import { plannedEstablishment } from '@/domain/activities/plannerSeedbed';
import { removeDraftPlanting } from '@/domain/activities/removeDraftPlanting';
import { undoDraftActivityChanges } from '@/domain/activities/undoDraftActivityChanges';
import { validateGarden } from '@/domain/gardens/gardenDocument';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import { isSeedbedPlanType } from '@/domain/seedbed/recordedSeedbed';
import { emptySeedbed } from '@/domain/seedbed/seedbed';
import type { DraftSeedbed } from '@/domain/seedbed/seedbed';
import type { Plan, RefreshContext } from '@/features/planning/types/planDraftTypes';
import { saveDraft } from '@/features/records/api/draftRepository';
import { validationError } from '@/shared/errors/dataError';

import type { DraftRefresh } from './useDraftRefresh';

export type DraftSave = {
  /**
   * Saves the draft, with `seedbedOverride` as its seedbed when given, and focuses the planting row
   * of `focus` once the plan is rebuilt. Resolves to whether it was saved.
   */
  savePlan: (seedbedOverride?: DraftSeedbed, focus?: RefreshContext['focus']) => Promise<boolean>;
  chooseEstablishment: (scope: Suggestion, method: 'direct' | 'transplant') => void;
};

/** Saves the draft behind the plan, then rebuilds the plan from it. */
export function useDraftSave(plan: Plan, { refreshSavedPlan }: DraftRefresh): DraftSave {
  const { source, garden, context, stagedRemovals, editableRows, seedbedEdited, edit } = plan;

  function savePlan(seedbedOverride?: DraftSeedbed, focus?: RefreshContext['focus']) {
    const { draftId } = source;
    if (plan.refreshContext || plan.reviewRefreshNeeded || !draftId) return Promise.resolve(false);
    return plan.run(() => sendPlan(draftId, seedbedOverride, focus));
  }

  async function sendPlan(draftId: string, seedbedOverride: DraftSeedbed | undefined, focus: RefreshContext['focus']) {
    const { document, current, keepSowings } = plannedDocument(plan, seedbedOverride);
    const removedKeys = new Set([
      ...plan.removedLocalBatches,
      ...stagedRemovals.map(({ row }) => draftRowKey(savedRow(row))),
    ]);
    if (sameDocument(document, current)) {
      const positionsOnly = stagedRemovals.some((removal) => removal.positionsOnly);
      const nextRows = [...editableRows, ...(positionsOnly ? plan.missingPositionRows(editableRows, context) : [])];
      await plan.persistPlan(source, nextRows, plan.activityFocus, removedKeys);
      edit({ type: 'draftKept', rows: nextRows });
      return true;
    }
    const problem = validationError((check) => validateGarden(document, check));
    if (problem) throw problem;
    const key = JSON.stringify(['save-draft-plan', source.version, document]);
    const draft = { id: draftId, currentVersion: source.version, title: source.title, document };
    const saved = await plan.request(key, (id) => saveDraft(garden.id, draft, id));
    const nextSource = {
      draftId: saved.id,
      title: saved.title,
      version: saved.version,
      garden: { ...garden, ...saved.document, version: saved.version },
    };
    plan.onDraftChanged(saved);
    const next = {
      source: nextSource,
      keepSowings,
      removedKeys,
      editedRows: seedbedEdited ? plan.baseRows : editableRows,
      focus,
    };
    edit({ type: 'refreshStarted', refresh: next });
    return await refreshSavedPlan(next);
  }

  function chooseEstablishment(scope: Suggestion, method: 'direct' | 'transplant') {
    if (!scope.bedId || !scope.areaId) return;
    const cropKeys = plan.scopedTransplantOptions(scope).map((line) => plantSelectionKey(line.crop));
    if (!cropKeys.length) return;
    void savePlan(
      plannedEstablishment(
        garden.seedbed ?? emptySeedbed,
        { bedId: scope.bedId, areaId: scope.areaId, cropKeys, method },
        plan.baseRows,
      ),
      { bedId: scope.bedId, areaId: scope.areaId },
    );
  }

  return { savePlan, chooseEstablishment };
}

// The document the plan saves: the draft without the plantings and changes of the staged
// removals, with the seedbed being saved. The sowings are kept when the seedbed or a transplant changes.
function plannedDocument(plan: Plan, seedbedOverride: DraftSeedbed | undefined) {
  const { source, review, garden, stagedRemovals, seedbedEdited } = plan;
  const removals = stagedRemovals.flatMap(({ row, positionsOnly }) =>
    !positionsOnly && isSeedbedPlanType(row.activityType) && row.seedbedPlan?.length
      ? [{ activityType: row.activityType, seedbedPlan: row.seedbedPlan }]
      : [],
  );
  const current = documentOf(source.garden);
  // The removals are checked against the seedbed being saved, the edited one, or the recorded garden.
  const edited = seedbedOverride ? { ...garden, seedbed: seedbedOverride } : garden;
  const preview = seedbedOverride || seedbedEdited ? documentOf(edited) : current;
  const planting = removals.length ? removeDraftPlanting(preview, removals) : preview;
  const edits = stagedRemovals.flatMap(({ row }) =>
    isSeedbedPlanType(row.activityType) ? [] : (row.suggestion?.changes ?? []),
  );
  return {
    document: undoDraftActivityChanges(planting, review.base, edits),
    current,
    keepSowings: !!seedbedOverride || seedbedEdited || removals.some((row) => row.activityType === 'transplant'),
  };
}
