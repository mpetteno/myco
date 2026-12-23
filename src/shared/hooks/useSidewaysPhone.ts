/*
 * Whether the screen is a phone's held sideways: a touch screen in landscape at most 1023 px wide
 * and 500 px high, which usePhoneLayout counts as a phone's too. Follows the media query as the
 * window changes.
 */

import { useMediaQuery } from './useMediaQuery';

const sidewaysQuery = '(max-height: 500px) and (max-width: 1023px) and (orientation: landscape) and (pointer: coarse)';

export function useSidewaysPhone(): boolean {
  return useMediaQuery(sidewaysQuery);
}
