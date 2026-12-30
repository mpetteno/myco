/*
 * Takes an activity of a plan draft off the calendar and back into the plan, with its date,
 * notes and work. A transplant of several crops comes back as one row per crop, a turn of an area
 * planted a part at a time as that turn, and a green manure sowing brings back the cut planned with it.
 * A mulch joins the rows of the areas that need the same one.
 */

import type { Activity } from '@/domain/activities/activities';
import { activityKey, matchesActivityScope, scopeAreas, scopedSeedbed } from '@/domain/activities/activityProposals';
import type { RelatedActivity, ActivityProposal } from '@/domain/activities/activityProposals';
import { amendmentsToSpread, feedsGround } from '@/domain/activities/amendments';
import { withAreaNumbers } from '@/domain/activities/areaMark';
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
      title: withAreaNumbers(scheduled.title, scheduled.areaNumbers),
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
  const proposal = answeredProposal(activity, { before: proposals, after: next.proposals });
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
  const own = restoredRow({ activity, scheduled, proposal, scope, savedGarden, restoredCut });
  const joined = proposal ? joinedMulch(proposal, rows, activity) : undefined;
  const restored = joined && proposal ? { ...own, ...writtenAnew(plan.newRow(proposal, { automatic: true })) } : own;
  const replaced = new Set([draftRowKey(savedRow(restored)), ...(joined ?? [])]);
  const crop = proposal && sowingCrop(proposal);
  if (crop && savedGarden.seedbed?.links.some((link) => link.cropKey === crop && link.sowingManagedInPlanner)) {
    for (const proposal of proposals.filter((proposal) => sowingCrop(proposal) === crop))
      replaced.add(`activity:${activityKey(proposal)}`);
    for (const row of rows.filter((row) => row.proposal && sowingCrop(row.proposal) === crop))
      replaced.add(draftRowKey(savedRow(row)));
  }
  return { next, restored, restoredCut, replaced, storedRows };
}

// The rows a mulch takes in when it comes back to areas that need the same one: they are one activity
// again. Nothing when it comes back as it was.
function joinedMulch(proposal: ActivityProposal, rows: readonly DraftActivity[], activity: Activity) {
  if (proposal.type !== 'mulch' || proposal.changes?.length === activity.activityChanges?.length) return undefined;
  return rows
    .filter((row) => row.proposal && matchesActivityScope(row.proposal, proposal))
    .map((row) => draftRowKey(savedRow(row)));
}

const writtenAnew = ({ title, workRecap, workItems }: DraftActivity) => ({ title, workRecap, workItems });

// The proposal the activity comes back for. A transplant with plants of its own answers one only as a turn of
// its area: the one it held, which is proposed again now.
function answeredProposal(
  activity: Activity,
  { before, after }: { before: readonly ActivityProposal[]; after: readonly ActivityProposal[] },
): ActivityProposal | undefined {
  if (activity.greenManureCut || activity.sowingBatchId) return undefined;
  const taken = new Set(before.map(activityKey));
  const scheduled = {
    type: activity.activityType,
    bedId: activity.bedId,
    areaId: activity.areaId,
    changes: activity.activityChanges,
    seedbedLines: activity.seedbedLines,
    transplantCropKey: activity.transplantBatch?.cropKey,
    amendments: activity.amendments,
  };
  return after.find(
    (proposal) =>
      matchesActivityScope(proposal, scheduled) &&
      (!activity.transplantBatch || (proposal.turn && !taken.has(activityKey(proposal)))),
  );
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
    amendments: feedsGround(activity) ? { lines: amendmentsToSpread(activity.amendments) } : undefined,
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
