/*
 * Whether a part that scrolls up and down has more above and below what it shows, so that the
 * screen can say so.
 */

/** The ways a scrolled part goes on. */
export type ScrollRoom = { readonly above: boolean; readonly below: boolean };

/** How `scroller` stands. A part scrolled to within a pixel of an end has no more that way: browsers round. */
export function scrollRoom({
  scrollTop,
  clientHeight,
  scrollHeight,
}: Pick<Element, 'scrollTop' | 'clientHeight' | 'scrollHeight'>): ScrollRoom {
  return { above: scrollTop >= 1, below: scrollHeight - clientHeight - scrollTop >= 1 };
}
