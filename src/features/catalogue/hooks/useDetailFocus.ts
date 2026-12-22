/*
 * Brings a catalogue detail into view and puts the focus on its heading each time another entry
 * opens in it. The detail's container takes the returned ref; its heading is its first h3.
 */

import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';

/**
 * The ref for the detail's container; `formKey` is the key of the form open in it, if any: an
 * entry's id, or 'new' for one being added, which it keeps once saved, so a save moves nothing.
 */
export function useDetailFocus(formKey: string | undefined): RefObject<HTMLDivElement | null> {
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = container.current;
    const scroller = element?.closest('[data-page-scroll]');
    if (element && scroller)
      scroller.scrollTop += element.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
    element?.querySelector<HTMLElement>('h3')?.focus({ preventScroll: true });
  }, [formKey]);
  return container;
}
