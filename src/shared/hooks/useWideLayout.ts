/*
 * Whether the window is at least 1024 px wide, the width of Tailwind's `lg`: from there a side
 * panel is open beside the canvas unless the person closed it. Follows the media query as the
 * window changes.
 */

import { useEffect, useState } from 'react';

export function useWideLayout(): boolean {
  const [wide, setWide] = useState(() => window.matchMedia?.('(min-width: 1024px)').matches ?? false);
  useEffect(() => {
    const query = window.matchMedia?.('(min-width: 1024px)');
    if (!query) return;
    const update = () => setWide(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return wide;
}
