/*
 * Takes an activity of a plan draft off the calendar and back into the plan, with its date,
 * notes and work. A transplant of several crops comes back as one row per crop, and a green
 * manure sowing brings back the cut planned with it.
 */

import type { Activity } from '@/domain/activities/activities';
import { activityKey, matchesActivityScope, scopeAreas, scopedSeedbed } from '@/domain/activities/activityProposals';
import type { RelatedActivity, ActivityProposal } from '@/domain/activities/activityProposals';
import { draftRowKey, greenManureDraftFromCut, savedRow, sowingCrop } from '@/domain/activities/draftActivities';
import type { DraftActivity, SavedDraftActivity } from '@/domain/activities/draftActivities';
import { draftProposals } from '@/domain/activities/draftProposals';
import { greenManureArea } from '@/domain/activities/greenManurePlan';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { isSeedbedActivityType } from '@/domain/seedbed/recordedSeedbed';
import { loadOwnPlannedActivity } from '@/features/planning/api/plannedActivityRepository';
import type { DraftPlanState } from '@/features/planning/types/draftPlan';
import { unplanDraftActivity } from '@/features/records/api/activityRepository';

type Restoring = {
  activity: Activity;
  scheduled: RelatedActivity;
  proposal: ActivityProposal | undefined;
  scope: Pick<ActivityProposal, 'bedId' | 'areaId'>;
  savedGarden: SavedGarden;
  restoredCut: DraftActivity | undefined;
};

/** Brings scheduled activities back into the plan. */
export function useUnplan(plan: DraftPlanState): { unplan: (scheduled: RelatedActivity) => Promise<void> } {
  const { source, garden, editedRows: rows, edit } = plan;

  async function unplan(scheduled: RelatedActivity) {
    if (plan.unplanDisabled || !source.draftId) return;
    await plan.run(() => {
      edit({ type: 'noticesCleared' });
      return sendUnplan(scheduled);
    });
  }

  async function sendUnplan(scheduled: RelatedActivity) {
    const activity = await loadOwnPlannedActivity(scheduled.id, { gardenId: garden.id, draftId: source.draftId });
    const { next, restored, restoredCut, replaced, storedRows } = restoration(plan, activity, scheduled);
    const keep = (row: SavedDraftActivity) => row.id !== restored.id && !replaced.has(draftRowKey(row));
    // Keep the editable details before releasing the calendar slot. While the activity is still planned,
    // its cached row stays hidden, so a failed request or a reload cannot duplicate it.
    await plan.storeRows(source, [...storedRows.filter(keep), savedRow(restored)]);
    await unplanDraftActivity(source, activity);
    const restoredPlan = [...rows.filter((row) => row.id !== restoredCut?.id && keep(savedRow(row))), restored];
    edit({
      type: 'activityUnplanned',
      reviewed: next,
      restored: [restored],
      positions: plan.missingPositionRows(restoredPlan, next),
      dropped: { ids: new Set([restored.id, ...(restoredCut ? [restoredCut.id] : [])]), keys: replaced },
      title: scheduled.title,
    });
    plan.focusAfterUpdate(restored.id);
    plan.onUnplanned(activity.id);
  }

  return { unplan };
}

// The review without the activity, the row it comes back as, the green manure cut that comes back with
// it, and the stored rows it replaces: the earlier row of a sowing planned in the planner included.
function restoration(plan: DraftPlanState, activity: Activity, scheduled: RelatedActivity) {
  const { source, review, reviewed, garden, proposals, editedRows: rows } = plan;
  const nextReview = {
    ...review,
    related: review.related.filter((row) => row.id !== activity.id),
    transplantReservations: review.transplantReservations.filter((row) => row.id !== activity.id),
  };
  const savedGarden = source.garden;
  const next = { ...reviewed, review: nextReview, proposals: draftProposals(savedGarden, nextReview) };
  const proposal =
    activity.greenManureCut || activity.transplantBatch || activity.sowingBatchId
      ? undefined
      : next.proposals.find((proposal) =>
          matchesActivityScope(proposal, {
            type: activity.activityType,
            bedId: activity.bedId,
            areaId: activity.areaId,
            changes: activity.activityChanges,
            seedbedLines: activity.seedbedLines,
          }),
        );
  const bed = garden.beds.find((bed) => bed.id === activity.bedId);
  const scope =
    proposal ??
    (activity.greenManureCut
      ? activity
      : {
          bedId: bed?.id,
          areaId: bed && scopeAreas(bed).includes(activity.areaId ?? '') ? activity.areaId : undefined,
        });
  const storedRows = plan.stored.rows;
  const restoredCut =
    proposal && greenManureArea(garden, proposal)
      ? [...rows, ...storedRows].find((row) => row.greenManureCut?.sowingId === activity.id)
      : undefined;
  const restored = restoredRow({ activity, scheduled, proposal, scope, savedGarden, restoredCut });
  const replaced = new Set([draftRowKey(savedRow(restored))]);
  const crop = proposal && sowingCrop(proposal);
  if (crop && savedGarden.seedbed?.links.some((link) => link.cropKey === crop && link.sowingManagedInPlanner)) {
    for (const proposal of proposals.filter((proposal) => sowingCrop(proposal) === crop))
      replaced.add(`activity:${activityKey(proposal)}`);
    for (const row of rows.filter((row) => row.proposal && sowingCrop(row.proposal) === crop))
      replaced.add(draftRowKey(savedRow(row)));
  }
  return { next, restored, restoredCut, replaced, storedRows };
}

function restoredRow({ activity, scheduled, proposal, scope, savedGarden, restoredCut }: Restoring): DraftActivity {
  const madeUpBatch =
    !activity.sowingBatchId && activity.activityType === 'seedbed_sowing' && activity.seedbedLines?.length === 1;
  return {
    id: activity.id,
    proposal,
    // A composter the draft no longer changes leaves only its words, as work to describe by hand.
    activityType: activity.activityType === 'composter' && !proposal ? 'other' : activity.activityType,
    bedId: scope.bedId ?? '',
    areaId: scope.areaId,
    transplantCropKey: proposal?.transplantCropKey ?? activity.transplantBatch?.cropKey,
    transplantBatch: activity.transplantBatch,
    sowingBatchId: activity.sowingBatchId ?? (madeUpBatch ? activity.id : undefined),
    seedbedLines: isSeedbedActivityType(activity.activityType)
      ? (restoredSeedbedLines(madeUpBatch, activity, proposal) ??
        scopedSeedbed(savedGarden, activity.activityType, scope))
      : undefined,
    plannedDate: activity.plannedDate,
    title: scheduled.title,
    notes: activity.notes,
    workRecap: activity.workRecap,
    workItems: activity.workItems,
    greenManureCut: activity.greenManureCut && {
      profile: activity.greenManureCut.profile,
      sowingId: activity.greenManureCut.sowingId,
      nextCropDate: activity.greenManureCut.nextCropDate,
    },
    greenManureDraft: restoredCut?.greenManureCut
      ? greenManureDraftFromCut(restoredCut, restoredCut.greenManureCut.profile)
      : undefined,
  };
}

// A one-crop seedbed sowing gets a batch id made from its activity id, and the survival buffer
// skips any row with a batch id, so its saved plan (buffer and transplant target) is kept.
function restoredSeedbedLines(
  madeUpBatch: boolean,
  activity: Activity,
  proposal: ActivityProposal | undefined,
): DraftActivity['seedbedLines'] {
  return madeUpBatch ? activity.seedbedLines : (proposal?.seedbedLines ?? activity.seedbedLines);
}
