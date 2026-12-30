/*
 * Whether the window is at least 1024 px wide, the width of Tailwind's `lg`: from there a side
 * panel is open beside the canvas unless the person closed it. Follows the media query as the
 * window changes.
 */

import { useMediaQuery } from './useMediaQuery';

const wideQuery = '(min-width: 1024px)';

export function useWideLayout(): boolean {
  return useMediaQuery(wideQuery);
}
