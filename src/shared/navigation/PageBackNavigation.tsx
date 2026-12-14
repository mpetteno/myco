import { createContext, useCallback, useContext, useLayoutEffect, useState } from 'react';
import type { ReactNode } from 'react';

import { useLatest } from '@/shared/hooks/useLatest';

export type PageBackAction = { label: string; onClick: () => void; disabled?: boolean };
type Register = (action: PageBackAction, priority?: number) => () => void;
const Context = createContext<{ register: Register; defaultLabel?: string } | null>(null);

export function PageBackScope({
  enabled = true,
  register,
  defaultLabel,
  children,
}: {
  enabled?: boolean;
  register: Register;
  defaultLabel?: string;
  children: ReactNode;
}) {
  return <Context value={enabled ? { register, defaultLabel } : null}>{children}</Context>;
}

export function usePageBackLabel(): string | undefined {
  return useContext(Context)?.defaultLabel;
}

export function PageBackLabel({ label, children }: { label: string; children: ReactNode }) {
  const context = useContext(Context);
  return <Context value={context ? { ...context, defaultLabel: label } : null}>{children}</Context>;
}

export function usePageBackRegistry(): { back: PageBackAction | undefined; register: Register } {
  const [actions, setActions] = useState<readonly { action: PageBackAction; priority: number }[]>([]);
  const register = useCallback<Register>((action, priority = 0) => {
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
  const register = useContext(Context)?.register;
  const callback = useLatest(onClick);
  useLayoutEffect(
    () => register?.({ label, disabled, onClick: () => callback.current() }, priority),
    [register, callback, label, disabled, priority],
  );
  return !!register;
}
