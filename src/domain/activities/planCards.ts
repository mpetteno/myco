// How lines of the plan are shown together. Seedbed sowings of one crop share a sowing
// card, whatever their destinations. Transplants of one crop into one area share a
// transplant card; a draft transplant joins by the batch its position plan gives it.

import type { Suggestion } from './draftActivityPlan';
import { itemActivity, sowingCrop } from './plannerRows';
import type { PlanItem } from './plannerRows';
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
