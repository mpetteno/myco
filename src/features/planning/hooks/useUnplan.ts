/*
 * Takes an activity of a plan draft off the calendar and back into the plan, with its date,
 * notes and work. A transplant of several crops comes back as one row per crop, and a green
 * manure sowing brings back the cut planned with it.
 */

import { activitySuggestions } from '@/domain/activities/activitySuggestions';
import { activityKey, matchesActivityScope, scopeAreas, scopedSeedbed } from '@/domain/activities/draftActivityPlan';
import type { RelatedActivity, Suggestion } from '@/domain/activities/draftActivityPlan';
import type { PlannedTask } from '@/domain/activities/gardenTimeline';
import { greenManureArea } from '@/domain/activities/greenManurePlan';
import { draftRowKey, savedRow, sowingCrop, sowingDestinations } from '@/domain/activities/plannerRows';
import type { PlannerRow, SavedPlanRow } from '@/domain/activities/plannerRows';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import { isSeedbedPlanType } from '@/domain/seedbed/recordedSeedbed';
import { loadPlannedTask, unplanDraftActivity } from '@/features/actual-state/api/activityRepository';
import { timelineError } from '@/features/actual-state/api/timelineErrors';
import type { Plan } from '@/features/planning/types/planDraftTypes';
import { readDraftPlan, writeDraftPlan } from '@/features/planning/utils/draftPlanStorage';
import { storageErrorText } from '@/shared/errors/gardenErrors';
import { useI18n } from '@/shared/i18n/I18nProvider';

type Restoring = {
  task: PlannedTask;
  scheduled: RelatedActivity;
  suggestion: Suggestion | undefined;
  scope: Pick<Suggestion, 'bedId' | 'areaId'>;
  savedGarden: SavedGarden;
  restoredCut: PlannerRow | undefined;
};

/** Brings scheduled activities back into the plan. */
export function useUnplan(plan: Plan): { unplan: (scheduled: RelatedActivity) => Promise<void> } {
  const { t } = useI18n();
  const {
    userId,
    source,
    review,
    context,
    garden,
    proposals,
    rows,
    newRow,
    isSaving,
    setSaving,
    setPending,
    setError,
  } = plan;

  async function unplan(scheduled: RelatedActivity) {
    if (isSaving() || plan.disabled || plan.hasRemovals || !source.draftId) return;
    setPending(true);
    setError('');
    plan.setUnplannedTitle('');
    plan.setActivityStatus('');
    setSaving(true);
    try {
      const task = await loadPlannedTask(scheduled.id);
      if (task?.status !== 'planned' || task.gardenId !== garden.id || task.sourceDraftId !== source.draftId) {
        throw new Error(t('timeline.plannedActivityChanged'));
      }
      const nextReview = {
        ...review,
        related: review.related.filter((row) => row.id !== task.id),
        transplantReservations: review.transplantReservations.filter((row) => row.id !== task.id),
      };
      const savedGarden = source.garden;
      const nextContext = { ...context, review: nextReview, proposals: activitySuggestions(savedGarden, nextReview) };
      const suggestion =
        task.greenManureCut || task.transplantBatch || task.sowingBatchId
          ? undefined
          : nextContext.proposals.find((proposal) =>
              matchesActivityScope(proposal, {
                type: task.activityType,
                bedId: task.bedId,
                areaId: task.areaId,
                seedbedPlan: task.seedbedPlan,
              }),
            );
      const bed = garden.beds.find((bed) => bed.id === task.bedId);
      const scope =
        suggestion ??
        (task.greenManureCut
          ? task
          : { bedId: bed?.id, areaId: bed && scopeAreas(bed).includes(task.areaId ?? '') ? task.areaId : undefined });
      const savedRows = readDraftPlan(userId, source);
      const split =
        task.activityType === 'transplant' && (task.seedbedPlan?.length ?? 0) > 1
          ? sowingDestinations(task.seedbedPlan ?? []).flatMap(({ plant, source: destination }) => {
              const cropKey = plantSelectionKey(plant);
              const activity = {
                type: 'transplant' as const,
                bedId: destination.bedId,
                areaId: destination.areaId,
                transplantCropKey: cropKey,
              };
              const proposal = nextContext.proposals.find((candidate) => matchesActivityScope(candidate, activity));
              if (proposal)
                return [newRow({ ...proposal, transplantCropKey: cropKey }, { automatic: true }, nextContext)];
              const seedbedPlan = scopedSeedbed(savedGarden, 'transplant', activity).filter(
                (line) => plantSelectionKey(line.plant) === cropKey,
              );
              return seedbedPlan.length
                ? [newRow({ ...activity, seedbedPlan }, { automatic: false }, nextContext)]
                : [];
            })
          : [];
      const restoredCut =
        suggestion && greenManureArea(garden, suggestion)
          ? [...rows, ...savedRows].find((row) => row.greenManureCut?.sowingId === task.id)
          : undefined;
      const restored = restoredRow({ task, scheduled, suggestion, scope, savedGarden, restoredCut });
      const restoredRows = split.length
        ? split.map((row, index) => ({
            ...restored,
            ...row,
            id: index === 0 ? task.id : row.id,
            plannedDate: restored.plannedDate,
            notes: restored.notes,
            workRecap: restored.workRecap,
            workItems: restored.workItems,
          }))
        : [restored];
      const entries = restoredRows.map(savedRow);
      const crop = suggestion && sowingCrop(suggestion);
      const replaced = new Set(entries.map(draftRowKey));
      if (crop && savedGarden.seedbed?.links.some((link) => link.cropKey === crop && link.sowingManagedInPlanner)) {
        for (const proposal of proposals.filter((proposal) => sowingCrop(proposal) === crop))
          replaced.add(`activity:${activityKey(proposal)}`);
        for (const row of rows.filter((row) => row.suggestion && sowingCrop(row.suggestion) === crop))
          replaced.add(draftRowKey(savedRow(row)));
      }
      const keep = (row: SavedPlanRow) => row.id !== restored.id && !replaced.has(draftRowKey(row));
      const cached = savedRows.filter(keep);
      // Keep the editable details before releasing the calendar slot. While the task is still planned,
      // its cached row stays hidden, so a failed request or a reload cannot duplicate it.
      try {
        writeDraftPlan(userId, source, [...cached, ...entries]);
      } catch {
        throw new Error(t('timeline.draftPlanStorageFailed'));
      }
      await unplanDraftActivity(source, task);
      plan.setContext(nextContext);
      const restoredPlan = [
        ...rows.filter((row) => row.id !== restoredCut?.id && keep(savedRow(row))),
        ...restoredRows,
      ];
      const newPositions = plan.missingPositionRows(restoredPlan, nextContext);
      plan.setRows([...restoredPlan, ...newPositions]);
      plan.setInitialRows((current) => [
        ...current.filter((row) => row.id !== restoredCut?.id && keep(savedRow(row))),
        ...restoredRows,
        ...newPositions,
      ]);
      plan.setUnplannedTitle(scheduled.title);
      plan.setSaved(false);
      plan.focusAfterUpdate(restored.id);
      plan.onUnplanned(task.id);
    } catch (problem) {
      const failure = timelineError(problem);
      setError(storageErrorText(failure, t));
    } finally {
      setSaving(false);
      setPending(false);
    }
  }

  return { unplan };
}

function restoredRow({ task, scheduled, suggestion, scope, savedGarden, restoredCut }: Restoring): PlannerRow {
  const madeUpBatch = !task.sowingBatchId && task.activityType === 'seedbed_sowing' && task.seedbedPlan?.length === 1;
  return {
    id: task.id,
    suggestion,
    activityType: task.activityType,
    bedId: scope.bedId ?? '',
    areaId: scope.areaId,
    transplantCropKey:
      suggestion?.transplantCropKey ??
      scheduled.transplantCropKey ??
      (task.activityType === 'transplant' && task.seedbedPlan?.length === 1 && task.areaId
        ? plantSelectionKey(task.seedbedPlan[0].plant)
        : undefined),
    transplantBatch: task.transplantBatch,
    sowingBatchId: task.sowingBatchId ?? (madeUpBatch ? task.id : undefined),
    seedbedPlan: isSeedbedPlanType(task.activityType)
      ? (restoredSeedbedPlan(madeUpBatch, task, suggestion) ?? scopedSeedbed(savedGarden, task.activityType, scope))
      : undefined,
    plannedDate: task.plannedDate,
    title: scheduled.title,
    notes: task.notes,
    workRecap: task.workRecap,
    workItems: task.workItems,
    greenManureCut: task.greenManureCut && {
      profile: task.greenManureCut.profile,
      sowingId: task.greenManureCut.sowingId,
      nextCropDate: task.greenManureCut.nextCropDate,
    },
    greenManureDraft: restoredCut?.greenManureCut
      ? {
          profile: restoredCut.greenManureCut.profile,
          cutDate: restoredCut.plannedDate,
          nextCropDate: restoredCut.greenManureCut.nextCropDate,
          cutDetails: {
            title: restoredCut.title,
            notes: restoredCut.notes,
            workRecap: restoredCut.workRecap,
            workItems: restoredCut.workItems,
          },
        }
      : undefined,
  };
}

// A one-crop seedbed sowing gets a batch id made from its activity id, and the survival buffer
// skips any row with a batch id, so its saved plan (buffer and transplant target) is kept.
function restoredSeedbedPlan(
  madeUpBatch: boolean,
  task: PlannedTask,
  suggestion: Suggestion | undefined,
): PlannerRow['seedbedPlan'] {
  return madeUpBatch ? task.seedbedPlan : (suggestion?.seedbedPlan ?? task.seedbedPlan);
}
