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
import { draftRowKey, savedRow, sowingCrop } from '@/domain/activities/plannerRows';
import type { PlannerRow, SavedPlanRow } from '@/domain/activities/plannerRows';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { isSeedbedPlanType } from '@/domain/seedbed/recordedSeedbed';
import { loadOwnPlannedTask } from '@/features/planning/api/plannedTaskRepository';
import type { Plan } from '@/features/planning/types/planDraftTypes';
import { readDraftPlan, writeDraftPlan } from '@/features/planning/utils/draftPlanStorage';
import { unplanDraftActivity } from '@/features/records/api/activityRepository';
import { dataError } from '@/shared/errors/dataError';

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
  const { userId, source, garden, rows, edit } = plan;

  async function unplan(scheduled: RelatedActivity) {
    if (plan.unplanDisabled || !source.draftId) return;
    await plan.run(() => {
      edit({ type: 'noticesCleared' });
      return sendUnplan(scheduled);
    });
  }

  async function sendUnplan(scheduled: RelatedActivity) {
    const task = await loadOwnPlannedTask(scheduled.id, { gardenId: garden.id, draftId: source.draftId });
    const { next, restored, restoredCut, replaced, savedRows } = restoration(plan, task, scheduled);
    const keep = (row: SavedPlanRow) => row.id !== restored.id && !replaced.has(draftRowKey(row));
    // Keep the editable details before releasing the calendar slot. While the task is still planned,
    // its cached row stays hidden, so a failed request or a reload cannot duplicate it.
    try {
      writeDraftPlan(userId, source, [...savedRows.filter(keep), savedRow(restored)]);
    } catch {
      throw dataError('timeline.draftPlanStorageFailed');
    }
    await unplanDraftActivity(source, task);
    const restoredPlan = [...rows.filter((row) => row.id !== restoredCut?.id && keep(savedRow(row))), restored];
    edit({
      type: 'activityUnplanned',
      context: next,
      restored: [restored],
      positions: plan.missingPositionRows(restoredPlan, next),
      dropped: { ids: new Set([restored.id, ...(restoredCut ? [restoredCut.id] : [])]), keys: replaced },
      title: scheduled.title,
    });
    plan.focusAfterUpdate(restored.id);
    plan.onUnplanned(task.id);
  }

  return { unplan };
}

// The review without the task, the row it comes back as, the green manure cut that comes back with
// it, and the stored rows it replaces: the earlier row of a sowing planned in the planner included.
function restoration(plan: Plan, task: PlannedTask, scheduled: RelatedActivity) {
  const { userId, source, review, context, garden, proposals, rows } = plan;
  const nextReview = {
    ...review,
    related: review.related.filter((row) => row.id !== task.id),
    transplantReservations: review.transplantReservations.filter((row) => row.id !== task.id),
  };
  const savedGarden = source.garden;
  const next = { ...context, review: nextReview, proposals: activitySuggestions(savedGarden, nextReview) };
  const suggestion =
    task.greenManureCut || task.transplantBatch || task.sowingBatchId
      ? undefined
      : next.proposals.find((proposal) =>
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
  const restoredCut =
    suggestion && greenManureArea(garden, suggestion)
      ? [...rows, ...savedRows].find((row) => row.greenManureCut?.sowingId === task.id)
      : undefined;
  const restored = restoredRow({ task, scheduled, suggestion, scope, savedGarden, restoredCut });
  const replaced = new Set([draftRowKey(savedRow(restored))]);
  const crop = suggestion && sowingCrop(suggestion);
  if (crop && savedGarden.seedbed?.links.some((link) => link.cropKey === crop && link.sowingManagedInPlanner)) {
    for (const proposal of proposals.filter((proposal) => sowingCrop(proposal) === crop))
      replaced.add(`activity:${activityKey(proposal)}`);
    for (const row of rows.filter((row) => row.suggestion && sowingCrop(row.suggestion) === crop))
      replaced.add(draftRowKey(savedRow(row)));
  }
  return { next, restored, restoredCut, replaced, savedRows };
}

function restoredRow({ task, scheduled, suggestion, scope, savedGarden, restoredCut }: Restoring): PlannerRow {
  const madeUpBatch = !task.sowingBatchId && task.activityType === 'seedbed_sowing' && task.seedbedPlan?.length === 1;
  return {
    id: task.id,
    suggestion,
    activityType: task.activityType,
    bedId: scope.bedId ?? '',
    areaId: scope.areaId,
    transplantCropKey: suggestion?.transplantCropKey ?? task.transplantBatch?.cropKey,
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
