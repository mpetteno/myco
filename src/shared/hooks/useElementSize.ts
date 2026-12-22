/*
 * The size of an element on the screen, in pixels, kept current by a ResizeObserver. The caller
 * puts `ref` on an element that is there from the first render: it is looked for once, at mount.
 * The size is 0 by 0 until the first measurement.
 */

import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';

/** Only the rendering boundary uses screen pixels; garden geometry stays in cm. */
export function useElementSize(): {
  ref: RefObject<HTMLDivElement | null>;
  sizePx: { widthPx: number; heightPx: number };
} {
  const ref = useRef<HTMLDivElement>(null);
  const [sizePx, setSizePx] = useState({ widthPx: 0, heightPx: 0 });

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      setSizePx({ widthPx: entry.contentRect.width, heightPx: entry.contentRect.height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return { ref, sizePx };
}
