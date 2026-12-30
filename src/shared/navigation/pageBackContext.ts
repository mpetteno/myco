/* The back action of the current page: a screen registers it, and the header or sheet that owns the back button shows it. */

import { createContext, useCallback, useContext, useLayoutEffect, useRef, useState } from 'react';

import { useLatest } from '@/shared/hooks/useLatest';

export type PageBackAction = { label: string; onClick: () => void; disabled?: boolean };

/**
 * Registers a Back action until the returned function is called. `place` keeps the action's first
 * registration order when it registers again (a new label), so equal priorities stay in that order.
 */
export type RegisterPageBack = (action: PageBackAction, priority?: number, place?: { order?: number }) => () => void;

export const PageBackContext = createContext<{ register: RegisterPageBack; defaultLabel?: string } | null>(null);

export function usePageBackLabel(): string | undefined {
  return useContext(PageBackContext)?.defaultLabel;
}

export function usePageBackRegistry(): { back: PageBackAction | undefined; register: RegisterPageBack } {
  const [actions, setActions] = useState<readonly { action: PageBackAction; priority: number; order: number }[]>([]);
  const registrations = useRef(0);
  // Kept by hand: the context hands it out, and each Back's layout effect lists it, so a new one would register every Back again.
  const register = useCallback<RegisterPageBack>((action, priority = 0, place = {}) => {
    if (place.order === undefined) place.order = ++registrations.current;
    const entry = { action, priority, order: place.order };
    setActions((current) => [...current, entry]);
    return () => setActions((current) => current.filter((item) => item !== entry));
  }, []);
  // The highest priority wins; among equal ones, the action first registered last (a nested detail).
  const selected = actions.reduce<(typeof actions)[number] | undefined>(
    (best, entry) =>
      !best || entry.priority > best.priority || (entry.priority === best.priority && entry.order >= best.order)
        ? entry
        : best,
    undefined,
  );
  return { back: selected?.action, register };
}

/** Nested details take over the page's Back action while they are visible. */
export function usePageBackAction({ label, onClick, disabled = false }: PageBackAction, priority = 0): boolean {
  const register = useContext(PageBackContext)?.register;
  const callback = useLatest(onClick);
  const [place] = useState<{ order?: number }>({});
  useLayoutEffect(
    () => register?.({ label, disabled, onClick: () => callback.current() }, priority, place),
    [register, callback, label, disabled, priority, place],
  );
  return !!register;
}
