/*
 * Shows a catalogue detail from the top of the page and puts the focus on its heading each time
 * another entry opens in it: the sections, which say what kind of entry is shown, and the entry's
 * Back are then in view above it. The detail's container takes the returned ref; its heading is
 * its first h3.
 */

import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';

import { scrollPanelTop } from '@/shared/ui/scrollPanelTop';

/**
 * The ref for the detail's container; `formKey` is the key of the form open in it, if any: an
 * entry's id, or 'new' for one being added, which it keeps once saved, so a save moves nothing.
 */
export function useDetailFocus(formKey: string | undefined): RefObject<HTMLDivElement | null> {
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scrollPanelTop(container.current);
    container.current?.querySelector<HTMLElement>('h3')?.focus({ preventScroll: true });
  }, [formKey]);
  return container;
}
