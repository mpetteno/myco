/*
 * The focus in a list whose items move and go: the mulch layers of an area and the crops of a
 * mixture. Each item carries `data-list-item` with its id and its buttons `data-item-action`; the
 * button that adds one, right after the list, carries `data-add-item`. After a move the focus stays on
 * the button pressed, or on the item's first button that can be pressed when that one no longer
 * can; after a removal it goes to the item that took the place.
 */

import { flushSync } from 'react-dom';

import { isShown } from '@/shared/ui/focusIfShown';

const itemActions = ['earlier', 'later', 'remove'] as const;

/** What a button of an item does. */
export type ItemAction = (typeof itemActions)[number];

/** A move of an item within its list. */
export type ItemMove = Exclude<ItemAction, 'remove'>;

/** The item to go to once the list changed, or undefined when none is left, and the button wanted in it. */
export type ItemFocus = { readonly item: string | undefined; readonly action: ItemAction };

/** Runs `change`, asked with `pressed`, a button of an item, and gives the focus to `next` in the list it changed. */
export function changeListItem(pressed: HTMLElement, change: () => void, next: ItemFocus): void {
  const list = pressed.closest('ol');
  // Drawn at once, so the focus moves within the list as it is after the change.
  flushSync(change);
  const item = [...(list?.children ?? [])].find((child) => listItemId(child) === next.item);
  const button = item ? itemButton(item, next.action) : list?.parentElement?.querySelector('[data-add-item]');
  if (button instanceof HTMLElement) button.focus();
}

/** The item after the one at `index`, or the one before it when it is the last: what a removal leaves in its place. */
export const itemAfterRemoval = (items: readonly { readonly id: string }[], index: number): string | undefined =>
  (items[index + 1] ?? items[index - 1])?.id;

/** The button of a list item on the screen, or null while the list is not shown. */
export function shownItemButton(id: string, action: ItemAction): HTMLElement | null {
  const item = [...document.querySelectorAll('[data-list-item]')].find(
    (element) => listItemId(element) === id && isShown(element) && !element.closest('details:not([open])'),
  );
  return item ? itemButton(item, action) : null;
}

const listItemId = (element: Element) => element.getAttribute('data-list-item') ?? undefined;

// The item's button for the action, or its first button that can be pressed when that one cannot.
function itemButton(item: Element, action: ItemAction): HTMLElement | null {
  return (
    item.querySelector<HTMLElement>(`[data-item-action="${action}"]:enabled`) ??
    item.querySelector<HTMLElement>('[data-item-action]:enabled')
  );
}
