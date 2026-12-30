/*
 * Shows the top of what scrolls around an element: the page, a sheet that fills a phone, or a sidebar.
 * A screen calls it when it puts new content where the old was, such as a form in place of a list.
 */

export function scrollPanelTop(element: Element | null | undefined): void {
  // From the parent: the element may be a page that scrolls itself on a wider screen.
  const scroller = element?.parentElement?.closest('[data-page-scroll], [data-panel-scroll]');
  if (scroller) scroller.scrollTop = 0;
}
