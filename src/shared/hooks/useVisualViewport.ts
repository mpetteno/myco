/*
 * The visual viewport: the part of the window that the on-screen keyboard leaves visible, as its
 * height and its offset from the top in pixels. A screen that fills a phone sizes itself with
 * it, so it ends above the keyboard. Without window.visualViewport it is the whole window.
 */

import { useEffect, useState } from 'react';

function readViewport() {
  return {
    heightPx: window.visualViewport?.height ?? window.innerHeight,
    topPx: window.visualViewport?.offsetTop ?? 0,
  };
}

export function useVisualViewport(): { heightPx: number; topPx: number } {
  const [viewport, setViewport] = useState(readViewport);
  useEffect(() => {
    const update = () => setViewport(readViewport());
    window.visualViewport?.addEventListener('resize', update);
    window.visualViewport?.addEventListener('scroll', update);
    window.addEventListener('resize', update);
    return () => {
      window.visualViewport?.removeEventListener('resize', update);
      window.visualViewport?.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);
  return viewport;
}
