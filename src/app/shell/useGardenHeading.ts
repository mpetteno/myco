/*
 * The focus once the open garden has changed: opened from the list, loaded again, deleted or
 * left. What had the focus is gone with the old page or the list, so the title of the new page
 * gets it, when the list over it has closed and nothing else has taken it. The garden that opens
 * with the app is a page of its own, whose focus stays at its top.
 */

import { useLayoutEffect, useRef } from 'react';

import { focusScreenHeading } from '@/shared/navigation/screenHeading';
import { nothingFocused } from '@/shared/ui/focusIfShown';

/**
 * `page` names the garden page shown, a new name each time it opens; none while no garden is
 * open. `loading` while one is read: the title says so meanwhile, and goes when the garden comes.
 */
export function useGardenHeading(page: string | undefined, listOpen: boolean, loading: boolean): void {
  const last = useRef({ page, listOpen });
  const changed = useRef(false);
  useLayoutEffect(() => {
    const before = last.current;
    last.current = { page, listOpen };
    // Without a page before it, a garden the person asked for comes from the list.
    if (before.page !== page && (before.page !== undefined || before.listOpen || listOpen)) changed.current = true;
    if (!changed.current || listOpen) return;
    changed.current = loading;
    if (nothingFocused()) focusScreenHeading('gardens');
  }, [page, listOpen, loading]);
}
