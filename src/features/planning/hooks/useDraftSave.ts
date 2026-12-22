/*
 * Saves what the plan of a draft changes in the draft itself: the plantings it removes and
 * the seedbed it changes. When the document stays the same only the rows are saved, with the
 * draft; otherwise the draft is saved and the rows are rebuilt from the new version.
 */

import type { ActivityProposal } from '@/domain/activities/activityProposals';
import { draftRowKey, savedRow } from '@/domain/activities/draftActivities';
import { plannedEstablishment } from '@/domain/activities/planSeedbed';
import { removeDraftPlanting } from '@/domain/activities/removeDraftPlanting';
import { undoDraftActivityChanges } from '@/domain/activities/undoDraftActivityChanges';
import { documentOf, sameDocument, validateGarden } from '@/domain/gardens/gardenDocument';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import { isSeedbedActivityType } from '@/domain/seedbed/recordedSeedbed';
import { emptySeedbed } from '@/domain/seedbed/seedbed';
import type { DraftSeedbed } from '@/domain/seedbed/seedbed';
import type { DraftPlanState, PendingRefresh } from '@/features/planning/types/draftPlan';
import { saveDraft } from '@/features/records/api/draftRepository';
import { invalidError } from '@/shared/errors/dataError';

import type { DraftRefresh } from './useDraftRefresh';

export type DraftSave = {
  /**
   * Saves the draft, with `seedbedOverride` as its seedbed when given, and focuses the planting row
   * of `focus` once the plan is rebuilt. Resolves to whether it was saved.
   */
  savePlan: (seedbedOverride?: DraftSeedbed, focus?: PendingRefresh['focus']) => Promise<boolean>;
  chooseEstablishment: (scope: ActivityProposal, method: 'direct' | 'transplant') => void;
};

/** Saves the draft behind the plan, then rebuilds the plan from it. */
export function useDraftSave(plan: DraftPlanState, { refreshSavedPlan }: DraftRefresh): DraftSave {
  const { source, garden, reviewed, stagedRemovals, projectedRows, seedbedEdited, edit } = plan;

  function savePlan(seedbedOverride?: DraftSeedbed, focus?: PendingRefresh['focus']) {
    const { draftId } = source;
    if (plan.pendingRefresh || plan.reviewRefreshNeeded || !draftId) return Promise.resolve(false);
    return plan.run(() => sendPlan(draftId, seedbedOverride, focus));
  }

  async function sendPlan(draftId: string, seedbedOverride: DraftSeedbed | undefined, focus: PendingRefresh['focus']) {
    const { document, current, keepSowings } = plannedDocument(plan, seedbedOverride);
    const removedKeys = new Set([
      ...plan.removedStoredRowKeys,
      ...stagedRemovals.map(({ row }) => draftRowKey(savedRow(row))),
    ]);
    if (sameDocument(document, current)) {
      const positionsOnly = stagedRemovals.some((removal) => removal.positionsOnly);
      const nextRows = [...projectedRows, ...(positionsOnly ? plan.missingPositionRows(projectedRows, reviewed) : [])];
      await plan.persistPlan(source, nextRows, plan.activityFocus, removedKeys);
      edit({ type: 'draftKept', rows: nextRows });
      return true;
    }
    const problem = invalidError(validateGarden(document));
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
      editedRows: seedbedEdited ? plan.plannedRows : projectedRows,
      focus,
    };
    edit({ type: 'refreshStarted', refresh: next });
    return await refreshSavedPlan(next);
  }

  function chooseEstablishment(scope: ActivityProposal, method: 'direct' | 'transplant') {
    if (!scope.bedId || !scope.areaId) return;
    const cropKeys = plan.scopedTransplantOptions(scope).map((line) => cropSelectionKey(line.crop));
    if (!cropKeys.length) return;
    void savePlan(
      plannedEstablishment(
        garden.seedbed ?? emptySeedbed,
        { bedId: scope.bedId, areaId: scope.areaId, cropKeys, method },
        plan.plannedRows,
      ),
      { bedId: scope.bedId, areaId: scope.areaId },
    );
  }

  return { savePlan, chooseEstablishment };
}

// The document the plan saves: the draft without the plantings and changes of the staged
// removals, with the seedbed being saved. The sowings are kept when the seedbed or a transplant changes.
function plannedDocument(plan: DraftPlanState, seedbedOverride: DraftSeedbed | undefined) {
  const { source, review, garden, stagedRemovals, seedbedEdited } = plan;
  const removals = stagedRemovals.flatMap(({ row, positionsOnly }) =>
    !positionsOnly && isSeedbedActivityType(row.activityType) && row.seedbedLines?.length
      ? [{ activityType: row.activityType, seedbedLines: row.seedbedLines }]
      : [],
  );
  const current = documentOf(source.garden);
  // The removals are checked against the seedbed being saved, the edited one, or the recorded garden.
  const edited = seedbedOverride ? { ...garden, seedbed: seedbedOverride } : garden;
  const preview = seedbedOverride || seedbedEdited ? documentOf(edited) : current;
  const planting = removals.length ? removeDraftPlanting(preview, removals) : preview;
  const edits = stagedRemovals.flatMap(({ row }) =>
    isSeedbedActivityType(row.activityType) ? [] : (row.proposal?.changes ?? []),
  );
  return {
    document: undoDraftActivityChanges(planting, review.base, edits),
    current,
    keepSowings: !!seedbedOverride || seedbedEdited || removals.some((row) => row.activityType === 'transplant'),
  };
}
