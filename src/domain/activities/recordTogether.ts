/*
 * Which activities of a plan can be recorded together on one day. A transplant goes in with all the
 * plants it has in the plan, the next of its card when it has several. Seedbed sowings are left out, as
 * they ask what was really sown. A green manure cut waits for its sowing.
 * See docs/activities.md, "Record several activities together".
 */

import type { RelatedActivity } from './activityProposals';
import { itemDetails, itemProposal } from './draftActivities';
import type { PlanItem } from './draftActivities';
import type { PlanGroup, TransplantCardGroup } from './planCards';
import type { PositionPlan } from './planPositions';

// Enough digits for any number of turns, so that they sort as text.
const TURN_DIGITS = 4;

/** An activity that asks for nothing but the day it was done; `id` is that of its group in the list. */
export type RecordableWork = { readonly id: string; readonly item: PlanItem };

/** The activities of the list, drafted or scheduled, that can be recorded together. */
export function recordableTogether(
  groups: readonly PlanGroup[],
  relatedById: ReadonlyMap<string, RelatedActivity>,
  positionPlans: ReadonlyMap<string, PositionPlan>,
): RecordableWork[] {
  return groups.flatMap((group) => {
    if (group.kind === 'sowing-card') return [];
    const item = group.kind === 'transplant-card' ? nextTransplant(group, positionPlans) : group;
    if (!item || (item.kind !== 'draft' && item.kind !== 'scheduled')) return [];
    const { type } = itemProposal(item);
    if (type === 'seedbed_sowing' || (type === 'transplant' && group.kind !== 'transplant-card')) return [];
    const cut = itemDetails(item).greenManureCut;
    const waits = cut && relatedById.get(cut.sowingId ?? '')?.status !== 'completed';
    return waits ? [] : [{ id: group.id, item }];
  });
}

// The next transplant of a card: the first on the calendar, else the first turn or day of the plan with plants.
function nextTransplant(
  { items }: TransplantCardGroup,
  positionPlans: ReadonlyMap<string, PositionPlan>,
): PlanItem | undefined {
  const waiting = items.filter(
    (item) =>
      item.kind === 'scheduled' || (item.kind === 'draft' && !!positionPlans.get(item.id)?.batch.positions.length),
  );
  return [...waiting].sort((a, b) => order(a).localeCompare(order(b)))[0];
}

// Text that sorts as the work does: the calendar first, then the turns by number, then the days, the undated last.
function order(item: PlanItem): string {
  if (item.kind !== 'draft') return `0 ${item.activity.date}`;
  const { plannedDate, proposal } = item.row;
  return `1 ${String(proposal?.turn?.number ?? 0).padStart(TURN_DIGITS, '0')} ${plannedDate || 'undated'}`;
}
