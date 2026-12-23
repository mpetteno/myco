/* The focus on the title of a screen that has just been shown, or that lost what had the focus. */

import { isShown } from '@/shared/ui/focusIfShown';

/** Focuses the title of the workspace screen `screen` (`KeptScreen`), if one is on the page and shown. */
export function focusScreenHeading(screen: string): void {
  const titles = document.querySelectorAll<HTMLElement>(`[data-workspace-screen="${screen}"] h1`);
  const heading = [...titles].find(isShown);
  heading?.setAttribute('tabindex', '-1');
  heading?.focus({ preventScroll: true });
}
