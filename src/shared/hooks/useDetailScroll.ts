/*
 * Brings a list back as it was when a detail screen closes: the scroll position of its
 * [data-page-scroll] ancestor, and the focus on the entry that opened the detail, found again by
 * its data-detail-entry when the list was rebuilt. The caller calls remember() as the detail
 * opens, while the entry has the focus, and restore() as it closes.
 */

import { useLayoutEffect, useRef } from 'react';

import { isShown } from '@/shared/ui/focusIfShown';

/** The scroll and the focus of a list under its details; `ready` once the list shows its entries again. */
export function useDetailScroll(ready: boolean): { remember: () => void; restore: () => void } {
  const memory = useRef<
    { scroller: Element; top: number; trigger: HTMLElement | null; entryId?: string; restore: boolean } | undefined
  >(undefined);
  useLayoutEffect(() => {
    const saved = memory.current;
    if (ready && saved?.restore) {
      saved.restore = false;
      saved.scroller.scrollTop = saved.top;
      const trigger = restoredTrigger(saved);
      const fallback = !trigger
        ? [...saved.scroller.querySelectorAll<HTMLElement>('input[type="search"]')].find(isShown)
        : null;
      (trigger ?? fallback)?.focus({ preventScroll: true });
    }
  });
  return {
    remember() {
      const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const scroller = trigger?.closest('[data-page-scroll]');
      if (scroller)
        memory.current = {
          scroller,
          top: scroller.scrollTop,
          trigger,
          entryId: trigger?.dataset.detailEntry,
          restore: false,
        };
    },
    restore() {
      if (memory.current) memory.current.restore = true;
    },
  };
}

// The control that opened the detail, or the list entry it was about when that control is gone.
function restoredTrigger({
  trigger,
  entryId,
  scroller,
}: {
  trigger: HTMLElement | null;
  entryId?: string;
  scroller: Element;
}): HTMLElement | null | undefined {
  if (trigger?.isConnected) return trigger;
  if (!entryId) return null;
  return [...scroller.querySelectorAll<HTMLElement>('[data-detail-entry]')].find(
    (item) => item.dataset.detailEntry === entryId,
  );
}
