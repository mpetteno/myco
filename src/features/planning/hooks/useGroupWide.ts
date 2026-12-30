/*
 * A month drawn inside a card, inside a row, inside the list of a bed has days too narrow for a
 * finger on a phone. What `useGroupWide` is put on reaches the two sides of the bed's group
 * instead, through the frames around it. How far that is depends on those frames (a box to tick,
 * the card of a preparation), so it is measured, and measured again when the group or the place
 * changes width. Off a phone, and outside the list of a bed, nothing is moved.
 */

import { createContext, useContext, useEffect, useRef } from 'react';
import type { RefObject } from 'react';

import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';

/** The list of a bed's work, which fills its group from side to side. */
export const GroupFrame = createContext<RefObject<HTMLElement | null> | null>(null);

type GroupWide = {
  /** For the element that keeps the place and the width the frames leave. */
  place: RefObject<HTMLDivElement | null>;
  /** For the element inside it that is made as wide as the group. */
  wide: RefObject<HTMLDivElement | null>;
  /** Whether it stands in the list of a bed. */
  framed: boolean;
};

export function useGroupWide(): GroupWide {
  const frame = useContext(GroupFrame);
  const phone = usePhoneLayout();
  const place = useRef<HTMLDivElement>(null);
  const wide = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const [kept, moved, group] = [place.current, wide.current, frame?.current];
    if (!phone || !kept || !moved || !group) return;
    const reach = () => {
      const from = kept.getBoundingClientRect();
      const to = group.getBoundingClientRect();
      // Inside a closed card nothing has a place yet: it is measured when the card opens.
      if (!from.width) return;
      moved.style.marginLeft = `${Math.min(0, to.left - from.left)}px`;
      moved.style.marginRight = `${Math.min(0, from.right - to.right)}px`;
    };
    const observer = new ResizeObserver(reach);
    observer.observe(kept);
    observer.observe(group);
    return () => {
      observer.disconnect();
      moved.style.marginLeft = '';
      moved.style.marginRight = '';
    };
  }, [frame, phone]);

  return { place, wide, framed: !!frame };
}
