/*
 * How lines of the plan are shown together. Seedbed sowings of one crop share a sowing
 * card, whatever their destinations. Transplants of one crop into one area share a
 * transplant card; a draft transplant joins by the batch its position plan gives it.
 */

import type { Suggestion } from './draftActivityPlan';
import { committedGroupStatus, itemActivity, itemStatus, sowingCrop } from './plannerRows';
import type { PlanItem, PlanItemStatus } from './plannerRows';
import type { PositionPlan } from './planPositions';

export type TransplantCardGroup = {
  readonly id: string;
  readonly kind: 'transplant-card';
  readonly row: Suggestion;
  readonly items: readonly PlanItem[];
};

export type SowingCardGroup = {
  readonly id: string;
  readonly kind: 'sowing-card';
  readonly row: Suggestion;
  readonly items: readonly PlanItem[];
};

/** The sowing card each sowing belongs to, by the id of the plan item. */
export function sowingCardsByItem(items: readonly PlanItem[]): Map<string, SowingCardGroup> {
  const cards = new Map<string, SowingCardGroup & { readonly items: PlanItem[] }>();
  const cardForItem = new Map<string, SowingCardGroup>();
  for (const item of items) {
    const activity = itemActivity(item);
    const cropKey = sowingCrop(activity);
    if (!cropKey) continue;
    const card = cards.get(cropKey) ?? {
      id: `sowings-${encodeURIComponent(cropKey)}`,
      kind: 'sowing-card',
      row: { ...activity, bedId: undefined, areaId: undefined, seedbedPlan: undefined },
      items: [],
    };
    card.items.push(item);
    cards.set(cropKey, card);
    cardForItem.set(item.id, card);
  }
  return cardForItem;
}

/** The transplant card each transplant with a batch belongs to, by the id of the plan item. */
export function transplantCardsByItem(
  items: readonly PlanItem[],
  positionPlans: ReadonlyMap<string, PositionPlan>,
): Map<string, TransplantCardGroup> {
  const cards = new Map<string, TransplantCardGroup & { readonly items: PlanItem[] }>();
  const cardForItem = new Map<string, TransplantCardGroup>();
  for (const item of items) {
    const activity = itemActivity(item);
    const batch = item.kind === 'draft' ? positionPlans.get(item.id)?.batch : activity.transplantBatch;
    if (!batch || !activity.areaId || !activity.bedId) continue;
    const key = JSON.stringify([activity.bedId, activity.areaId, batch.cropKey]);
    const card = cards.get(key) ?? {
      id: `transplants-${encodeURIComponent(key)}`,
      kind: 'transplant-card',
      row: activity,
      items: [],
    };
    card.items.push(item);
    cards.set(key, card);
    cardForItem.set(item.id, card);
  }
  return cardForItem;
}

/** One line of the plan's list: a card, or an item that belongs to no card. */
export type PlanGroup = PlanItem | TransplantCardGroup | SowingCardGroup;

type Cards = {
  readonly transplants: ReadonlyMap<string, TransplantCardGroup>;
  readonly sowings: ReadonlyMap<string, SowingCardGroup>;
};

/** The plan as its list shows it: each card once, where its first item stands, and every other item on its own. */
export function groupedPlanItems(items: readonly PlanItem[], { transplants, sowings }: Cards): PlanGroup[] {
  return [
    ...new Map(
      items.map((item) => {
        const card = transplants.get(item.id) ?? sowings.get(item.id);
        return [card?.id ?? item.id, card ?? item] as const;
      }),
    ).values(),
  ];
}

/** The groups with something to show: reviewed work always, a draft row only when its id is in `visibleIds`. */
export function visibleGroups(groups: readonly PlanGroup[], visibleIds: ReadonlySet<string>): PlanGroup[] {
  return groups.filter((item) =>
    item.kind === 'transplant-card' || item.kind === 'sowing-card'
      ? item.items.some((member) => member.kind !== 'draft' || visibleIds.has(member.id))
      : item.kind !== 'draft' || visibleIds.has(item.id),
  );
}

/** Where a group stands: work remains while a sowing is a draft, or a transplant draft has or can take positions. */
export function groupStatus(item: PlanGroup, positionPlans: ReadonlyMap<string, PositionPlan>): PlanItemStatus {
  if (item.kind === 'sowing-card')
    return item.items.some((row) => row.kind === 'draft') ? 'remaining' : committedGroupStatus(item.items);
  if (item.kind !== 'transplant-card') return itemStatus(item);
  if (
    item.items.some(
      (member) =>
        member.kind === 'draft' &&
        (member.row.transplantBatch?.positions.length || positionPlans.get(member.id)?.available.length),
    )
  )
    return 'remaining';
  return committedGroupStatus(item.items);
}

/**
 * The items the calendar shows. Of a transplant card's drafts it leaves out a dated one that got no positions,
 * and shows undated ones without a batch only once, and only while positions are free.
 */
export function calendarItems(
  items: readonly PlanItem[],
  cards: ReadonlyMap<string, TransplantCardGroup>,
  positionPlans: ReadonlyMap<string, PositionPlan>,
): PlanItem[] {
  return items.filter((item) => {
    const card = cards.get(item.id);
    if (card && item.kind === 'draft' && item.row.plannedDate && !positionPlans.get(item.id)?.batch.positions.length)
      return false;
    if (!card || item.kind !== 'draft' || item.row.plannedDate || item.row.transplantBatch?.positions.length)
      return true;
    return (
      !!positionPlans.get(item.id)?.available.length &&
      card.items.find((member) => member.kind === 'draft' && !member.row.plannedDate && !member.row.transplantBatch) ===
        item
    );
  });
}
