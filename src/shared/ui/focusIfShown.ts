/*
 * Moving the focus only to what the person can see: a screen kept mounted behind another sits
 * inside a hidden or inert element, and an element taken off the page is no target.
 */

/** Whether `element` is on the page and shown: inside nothing hidden or inert. */
export const isShown = (element: Element): boolean => element.isConnected && !element.closest('[hidden], [inert]');

/** Focuses `element` without scrolling when it is shown, and answers whether it did. */
export function focusIfShown(element: HTMLElement | null | undefined): boolean {
  if (!element || !isShown(element)) return false;
  element.focus({ preventScroll: true });
  return true;
}
