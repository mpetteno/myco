/*
 * Whether the screen is a phone's: at most 639 px wide, or a touch screen in landscape at most
 * 1023 px wide and 500 px high. Follows the media query as the window changes.
 * src/app/styles.css writes the same query for its phone rules: change the two together.
 */

import { useEffect, useState } from 'react';

const phoneQuery =
  '(max-width: 639px), (max-width: 1023px) and (max-height: 500px) and (orientation: landscape) and (pointer: coarse)';

export function usePhoneLayout(): boolean {
  const [phone, setPhone] = useState(() => window.matchMedia?.(phoneQuery).matches ?? false);
  useEffect(() => {
    const query = window.matchMedia?.(phoneQuery);
    if (!query) return;
    const update = () => setPhone(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return phone;
}
