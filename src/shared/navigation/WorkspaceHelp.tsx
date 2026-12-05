import { createContext, useContext, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { GuidePage } from '../../features/guide/GuidePage';

const Context = createContext<{ open: boolean; openFrom: (trigger: HTMLButtonElement) => void } | null>(null);
export const useWorkspaceHelp = () => useContext(Context);

export function WorkspaceHelp({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const workspace = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (open || !trigger.current) return;
    const menu = trigger.current;
    trigger.current = null;
    if (menu.isConnected && !menu.disabled && !menu.closest('[hidden], [inert]')) {
      menu.focus({ preventScroll: true });
      return;
    }
    const heading = [...(workspace.current?.querySelectorAll('h1') ?? [])]
      .find((element) => !element.closest('[hidden], [inert]'));
    heading?.focus({ preventScroll: true });
  }, [open]);

  function openFrom(menu: HTMLButtonElement) {
    trigger.current = menu;
    setOpen(true);
  }

  return <Context value={{ open, openFrom }}>
    {/* Keep the mounted canvas sized and the editor's scroll containers in place. */}
    <div ref={workspace} inert={open} className={open ? 'contents invisible' : 'contents'}>{children}</div>
    {open && <GuidePage onBack={() => setOpen(false)} />}
  </Context>;
}
