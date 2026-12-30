/*
 * Where an activity of the plan opens: the sowing card it belongs to turns to it, a transplant
 * card turns to its day, and the keyboard focus goes to the card, or to the activity when it
 * has no card. usePlannerFocus.ts sets the card in the same update as the change that moved
 * the activity, so no render shows the card on its old sowing or day.
 */

import type { SowingCardGroup, TransplantCardGroup } from '@/domain/activities/planCards';

export type CardOpening = {
  /** The id of the element that takes the keyboard focus. */
  readonly focus: string;
  readonly sowing?: { readonly card: string; readonly id: string };
  readonly day?: { readonly card: string; readonly day: string };
};

type Cards = {
  readonly sowingCardForItem: ReadonlyMap<string, SowingCardGroup>;
  readonly cardForItem: ReadonlyMap<string, TransplantCardGroup>;
};

const CARD = 'details[data-draft-activity-card]';

/** Opens the group and the card that hold the activity `id`, and gives the focus to it, or to its card's summary when it is the card. */
export function focusDraftActivity(id: string): void {
  const target = document.getElementById(id);
  const group = target?.closest<HTMLDetailsElement>('details[data-draft-activity-group]');
  if (group) group.open = true;
  const card = target?.closest<HTMLDetailsElement>(CARD);
  // A clearing stands in the card of its bed's preparation, which opens with it.
  for (let outer = card; outer; outer = outer.parentElement?.closest<HTMLDetailsElement>(CARD)) outer.open = true;
  (target === card ? card?.querySelector<HTMLElement>(':scope > summary') : target)?.focus();
}

/** How the cards show the activity `id`. */
export function cardOpening(id: string, { sowingCardForItem, cardForItem }: Cards): CardOpening {
  const sowing = sowingCardForItem.get(id);
  if (sowing) return { focus: sowing.id, sowing: { card: sowing.id, id } };
  const card = cardForItem.get(id);
  if (!card) return { focus: id };
  const item = card.items.find((member) => member.id === id);
  const day = item?.kind === 'draft' ? item.row.plannedDate : item?.activity.date;
  return day ? { focus: card.id, day: { card: card.id, day } } : { focus: card.id };
}
