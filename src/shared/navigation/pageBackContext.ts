/* The back action of the current page: a screen registers it, and the header or sheet that owns the back button shows it. */

import { createContext, useCallback, useContext, useLayoutEffect, useState } from 'react';

import { useLatest } from '@/shared/hooks/useLatest';

export type PageBackAction = { label: string; onClick: () => void; disabled?: boolean };

export type RegisterPageBack = (action: PageBackAction, priority?: number) => () => void;

export const PageBackContext = createContext<{ register: RegisterPageBack; defaultLabel?: string } | null>(null);

export function usePageBackLabel(): string | undefined {
  return useContext(PageBackContext)?.defaultLabel;
}

export function usePageBackRegistry(): { back: PageBackAction | undefined; register: RegisterPageBack } {
  const [actions, setActions] = useState<readonly { action: PageBackAction; priority: number }[]>([]);
  const register = useCallback<RegisterPageBack>((action, priority = 0) => {
    const entry = { action, priority };
    setActions((current) => [...current, entry]);
    return () => setActions((current) => current.filter((item) => item !== entry));
  }, []);
  const selected = actions.reduce<(typeof actions)[number] | undefined>(
    (best, entry) => (!best || entry.priority >= best.priority ? entry : best),
    undefined,
  );
  return { back: selected?.action, register };
}

/** Nested details take over the page's Back action while they are visible. */
export function usePageBackAction({ label, onClick, disabled = false }: PageBackAction, priority = 0): boolean {
  const register = useContext(PageBackContext)?.register;
  const callback = useLatest(onClick);
  useLayoutEffect(
    () => register?.({ label, disabled, onClick: () => callback.current() }, priority),
    [register, callback, label, disabled, priority],
  );
  return !!register;
}
