/*
 * Saves what the plan of a draft changes in the draft itself: the plantings it removes, the
 * seedbed it changes and the mulch it lays a layer at a time. When the document stays the same only the rows are saved, with the
 * draft; otherwise the draft is saved and the rows are rebuilt from the new version.
 */

import type { ActivityProposal } from '@/domain/activities/activityProposals';
import { plantedCrop } from '@/domain/activities/cropSowing';
import { draftRowKey, savedRow } from '@/domain/activities/draftActivities';
import { savedDraftSource } from '@/domain/activities/drafts';
import { mulchedPlaces, withMulchStaging } from '@/domain/activities/mulchLayers';
import type { MulchStaging } from '@/domain/activities/mulchLayers';
import { plannedEstablishment } from '@/domain/activities/planSeedbed';
import { removeDraftPlanting, removeSownCrops } from '@/domain/activities/removeDraftPlanting';
import { undoDraftActivityChanges } from '@/domain/activities/undoDraftActivityChanges';
import { documentOf, sameDocument, validateGarden } from '@/domain/gardens/gardenDocument';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import type { CropMethod } from '@/domain/seedbed/cropMethods';
import { isSeedbedActivityType } from '@/domain/seedbed/recordedSeedbed';
import { emptySeedbed, withLinkedSuccession } from '@/domain/seedbed/seedbed';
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
  /** Saves the draft with `seedbed`. Resolves to whether the draft has it, also when the plan's rows could not follow. */
  saveSeedbed: (seedbed: DraftSeedbed) => Promise<boolean>;
  /** Switches the crop of an activity, or every crop of its area when it plants them together, to a method. */
  chooseEstablishment: (scope: ActivityProposal, method: CropMethod) => void;
  /** Lays a mulch the given way in all its areas, and focuses its first row once the plan is rebuilt. */
  stageMulch: (mulch: ActivityProposal, staging: MulchStaging) => void;
};

// What one save sends besides the edits, and who hears that the draft was saved before the rows follow.
type PlanSave = {
  readonly seedbedOverride?: DraftSeedbed;
  readonly restaged?: { readonly mulch: ActivityProposal; readonly staging: MulchStaging };
  readonly focus?: PendingRefresh['focus'];
  readonly onDraftSaved?: () => void;
};

/** Saves the draft behind the plan, then rebuilds the plan from it. */
export function useDraftSave(plan: DraftPlanState, { refreshSavedPlan }: DraftRefresh): DraftSave {
  const { source, garden, reviewed, stagedRemovals, projectedRows, edit } = plan;

  function save(change: PlanSave) {
    const { draftId } = source;
    if (plan.pendingRefresh || plan.reviewRefreshNeeded || !draftId) return Promise.resolve(false);
    return plan.run(() => sendPlan(draftId, change));
  }

  async function saveSeedbed(seedbed: DraftSeedbed) {
    let kept = false;
    const saved = await save({
      seedbedOverride: seedbed,
      onDraftSaved: () => {
        kept = true;
      },
    });
    return saved || kept;
  }

  async function sendPlan(draftId: string, change: PlanSave) {
    const { focus, onDraftSaved } = change;
    const { document, current, keepSowings } = plannedDocument(plan, change);
    const removedKeys = new Set([
      ...plan.removedStoredRowKeys,
      ...stagedRemovals.map(({ row }) => draftRowKey(savedRow(row))),
    ]);
    if (sameDocument(document, current)) {
      const positionsOnly = stagedRemovals.some((removal) => removal.positionsOnly);
      const nextRows = [...projectedRows, ...(positionsOnly ? plan.missingPositionRows(projectedRows, reviewed) : [])];
      await plan.persistPlan(source, nextRows);
      edit({ type: 'draftKept', rows: nextRows });
      return true;
    }
    const problem = invalidError(validateGarden(document));
    if (problem) throw problem;
    const key = JSON.stringify(['save-draft-plan', source.version, document]);
    const draft = { id: draftId, currentVersion: source.version, title: source.title, document };
    const saved = await plan.request(key, (id) => saveDraft(garden.id, draft, id));
    onDraftSaved?.();
    plan.onDraftChanged(saved);
    const next = {
      source: savedDraftSource(saved, garden),
      keepSowings,
      removedKeys,
      editedRows: projectedRows,
      focus,
    };
    edit({ type: 'refreshStarted', refresh: next });
    return await refreshSavedPlan(next);
  }

  function chooseEstablishment(scope: ActivityProposal, method: CropMethod) {
    if (!scope.bedId || !scope.areaId) return;
    const cropKey = plantedCrop(scope);
    const cropKeys = cropKey
      ? [cropKey]
      : plan.scopedTransplantOptions(scope).map((line) => cropSelectionKey(line.crop));
    if (!cropKeys.length) return;
    const place = { bedId: scope.bedId, areaId: scope.areaId };
    const seedbed = garden.seedbed ?? emptySeedbed;
    void save({
      seedbedOverride: plannedEstablishment(seedbed, { ...place, cropKeys, method }, projectedRows),
      focus: { ...place, cropKey, types: ['transplant', 'planting'] },
    });
  }

  function stageMulch(mulch: ActivityProposal, staging: MulchStaging) {
    const focus = { bedId: mulch.bedId ?? '', areaId: mulch.areaId, types: ['mulch' as const] };
    void save({ restaged: { mulch, staging }, focus });
  }

  return {
    savePlan: (seedbedOverride, focus) => save({ seedbedOverride, focus }),
    saveSeedbed,
    chooseEstablishment,
    stageMulch,
  };
}

// The document the plan saves: the draft without the plantings and changes of the staged
// removals, with the seedbed being saved and the mulch laid the way chosen. The sowings are kept when the seedbed or a transplant changes.
function plannedDocument(plan: DraftPlanState, { seedbedOverride, restaged }: PlanSave) {
  const { source, review, garden, stagedRemovals, seedbedEdited } = plan;
  const removals = stagedRemovals.flatMap(({ row, positionsOnly }) =>
    !positionsOnly && isSeedbedActivityType(row.activityType) && row.seedbedLines?.length
      ? [{ activityType: row.activityType, seedbedLines: row.seedbedLines }]
      : [],
  );
  const current = documentOf(source.garden);
  // The removals are checked against the seedbed being saved, the edited one, or the recorded garden.
  // An area the new seedbed no longer feeds is sown in place, which is never done in turns.
  const edited = seedbedOverride ? withLinkedSuccession({ ...garden, seedbed: seedbedOverride }) : garden;
  const preview = seedbedOverride || seedbedEdited ? documentOf(edited) : current;
  const planting = removals.length ? removeDraftPlanting(preview, removals) : preview;
  const edits = stagedRemovals.flatMap(({ row }) =>
    isSeedbedActivityType(row.activityType) ? [] : (row.proposal?.changes ?? []),
  );
  const undone = undoDraftActivityChanges(removeSownCrops(planting, edits), review.base, edits);
  return {
    document: restaged ? withMulchStaging(undone, mulchedPlaces(restaged.mulch), restaged.staging) : undone,
    current,
    keepSowings: !!seedbedOverride || seedbedEdited || removals.some((row) => row.activityType === 'transplant'),
  };
}
