/*
 * Where the catalogue page stands when an entry opens: at its top, so the sections, which say
 * what kind of entry is shown, and the entry's Back are in view above it.
 */

/** Scrolls the page `element` is on to its top. */
export function bringToTop(element: HTMLElement | null): void {
  const scroller = element?.closest('[data-page-scroll]');
  if (scroller) scroller.scrollTop = 0;
}
