/*
 * Saves what the plan of a draft changes in the draft itself: the plantings it removes and
 * the seedbed it changes. When the document stays the same only the rows are kept, in this
 * browser; otherwise the draft is saved and the rows are rebuilt from the new version.
 */

import type { Suggestion } from '@/domain/activities/draftActivityPlan';
import { documentOf, sameDocument } from '@/domain/activities/gardenTimeline';
import { draftRowKey, savedRow } from '@/domain/activities/plannerRows';
import { removeDraftPlanting } from '@/domain/activities/removeDraftPlanting';
import { undoDraftActivityChanges } from '@/domain/activities/undoDraftActivityChanges';
import { validateGarden } from '@/domain/gardens/gardenDocument';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import { isSeedbedPlanType } from '@/domain/seedbed/recordedSeedbed';
import { emptySeedbed, setEstablishment } from '@/domain/seedbed/seedbed';
import type { DraftSeedbed } from '@/domain/seedbed/seedbed';
import { saveDraft } from '@/features/actual-state/api/draftRepository';
import { timelineError } from '@/features/actual-state/api/timelineErrors';
import type { Plan, RefreshContext } from '@/features/planning/types/planDraftTypes';
import { storageErrorText, validationError } from '@/shared/errors/gardenErrors';
import { useI18n } from '@/shared/i18n/I18nProvider';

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
  const { t } = useI18n();
  const { source, review, garden, context, stagedRemovals, editableRows, seedbedEdited, isSaving, setSaving } = plan;
  const { setPending, setError, setRows, setInitialRows, setStagedRemovals, setSaved } = plan;

  async function savePlan(seedbedOverride?: DraftSeedbed, focus?: RefreshContext['focus']) {
    if (!plan.reference.loaded && stagedRemovals.some(({ row }) => row.activityType === 'transplant')) {
      setError(t('seedbed.loadingSurvival'));
      return false;
    }
    if (isSaving() || plan.refreshContext || plan.reviewRefreshNeeded || !source.draftId) return false;
    setSaving(true);
    setPending(true);
    setError('');
    try {
      const removals = stagedRemovals.flatMap(({ row, removeCrops, positionsOnly }) =>
        !positionsOnly && isSeedbedPlanType(row.activityType) && row.seedbedPlan?.length
          ? [{ activityType: row.activityType, seedbedPlan: row.seedbedPlan, removeCrops }]
          : [],
      );
      const keepSowings =
        !!seedbedOverride || seedbedEdited || removals.some((row) => row.activityType === 'transplant');
      const savedSowings = keepSowings
        ? review.related.flatMap((row) =>
            row.type === 'seedbed_sowing' &&
            (row.status === 'planned' || (row.status === 'completed' && row.sourceVersion === source.version))
              ? (row.seedbedPlan ?? [])
              : [],
          )
        : [];
      const current = documentOf(source.garden);
      // The removals are checked against the seedbed being saved, the edited one, or the recorded garden.
      const edited = seedbedOverride ? { ...garden, seedbed: seedbedOverride } : garden;
      const preview = seedbedOverride || seedbedEdited ? documentOf(edited) : current;
      const planting = removals.length
        ? removeDraftPlanting(preview, removals, { savedSowings, references: plan.reference.references })
        : preview;
      const edits = stagedRemovals.flatMap(({ row }) =>
        isSeedbedPlanType(row.activityType) ? [] : (row.suggestion?.changes ?? []),
      );
      const document = undoDraftActivityChanges(planting, review.base, edits);
      const removedKeys = new Set([
        ...plan.removedLocalBatches,
        ...stagedRemovals.map(({ row }) => draftRowKey(savedRow(row))),
      ]);
      if (sameDocument(document, current)) {
        const nextRows = stagedRemovals.some((removal) => removal.positionsOnly)
          ? [...editableRows, ...plan.missingPositionRows(editableRows, context)]
          : editableRows;
        plan.persistPlan(source, nextRows, plan.activityFocus, removedKeys);
        setRows(nextRows);
        setInitialRows(nextRows);
        plan.setSeedbedChanges(new Map());
        plan.setRemovedLocalBatches(new Set());
        setStagedRemovals([]);
        setSaved(true);
        return true;
      }
      const problem = validationError((check) => validateGarden(document, check));
      if (problem) throw problem;
      const key = JSON.stringify(['save-draft-plan', source.version, document]);
      const draft = { id: source.draftId, currentVersion: source.version, title: source.title, document };
      const saved = await plan.request(key, (id) => saveDraft(garden.id, draft, id));
      const nextSource = {
        draftId: saved.id,
        title: saved.title,
        version: saved.version,
        garden: { ...garden, ...saved.document, version: saved.version },
      };
      plan.onDraftChanged(saved);
      setStagedRemovals([]);
      const next = {
        source: nextSource,
        keepSowings,
        removedKeys,
        editedRows: seedbedEdited ? plan.baseRows : editableRows,
        focus,
      };
      plan.setRefreshContext(next);
      return await refreshSavedPlan(next);
    } catch (problem) {
      const failure = timelineError(problem);
      setError(storageErrorText(failure, t));
      return false;
    } finally {
      setSaving(false);
      setPending(false);
    }
  }

  function chooseEstablishment(scope: Suggestion, method: 'direct' | 'transplant') {
    if (!scope.bedId || !scope.areaId) return;
    const cropKeys = plan.scopedTransplantOptions(scope).map((line) => plantSelectionKey(line.plant));
    if (!cropKeys.length) return;
    void savePlan(
      setEstablishment(garden.seedbed ?? emptySeedbed, {
        bedId: scope.bedId,
        areaId: scope.areaId,
        cropKeys,
        method,
      }),
      { bedId: scope.bedId, areaId: scope.areaId },
    );
  }

  return { savePlan, chooseEstablishment };
}
