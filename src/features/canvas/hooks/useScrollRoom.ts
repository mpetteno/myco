/*
 * Follows whether a column that scrolls has more above and below what it shows: measured when
 * the column or one of its parts changes size, and whenever the screen says it was scrolled.
 */

import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';

import { scrollRoom } from '@/features/canvas/utils/scrollRoom';
import type { ScrollRoom } from '@/features/canvas/utils/scrollRoom';

/** The room of a scrolled column, the ref for it, and what its scroll listener calls. */
export type ScrollRoomWatch = {
  /** For the element that scrolls; its parts are the ones it has when it is first drawn. */
  readonly ref: RefObject<HTMLDivElement | null>;
  readonly room: ScrollRoom;
  readonly scrolled: () => void;
};

const NO_ROOM: ScrollRoom = { above: false, below: false };

export function useScrollRoom(): ScrollRoomWatch {
  const ref = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(NO_ROOM);

  useEffect(() => {
    const scroller = ref.current;
    if (!scroller) return;
    const observer = new ResizeObserver(() => setRoom(measured(scroller)));
    observer.observe(scroller);
    for (const part of Array.from(scroller.children)) observer.observe(part);
    return () => observer.disconnect();
  }, []);

  return {
    ref,
    room,
    scrolled: () => {
      if (ref.current) setRoom(measured(ref.current));
    },
  };
}

// The room as it is now; the same value while nothing changed, so that a scroll draws nothing again.
function measured(scroller: Element): (current: ScrollRoom) => ScrollRoom {
  const next = scrollRoom(scroller);
  return (current) => (current.above === next.above && current.below === next.below ? current : next);
}
