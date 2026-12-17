import { createContext, useContext, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { ScreenNavigationScope } from './ScreenNavigationScope';
import type { ScreenNavigation } from './ScreenNavigationScope';
import { WorkspacePanelsScope } from './WorkspacePanelsScope';

export type HelpControls = {
  open: boolean;
  openFrom: (trigger: HTMLButtonElement, screen?: ScreenNavigation | null) => void;
};

const Context = createContext<HelpControls | null>(null);
export const useWorkspaceHelp = (): HelpControls | null => useContext(Context);

export function WorkspaceHelp({ children }: { children: ReactNode }) {
  const HelpPage = useContext(WorkspacePanelsScope)?.Help;
  const [open, setOpen] = useState(false);
  const [sourceScreen, setSourceScreen] = useState<ScreenNavigation | null>(null);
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
    const heading = [...(workspace.current?.querySelectorAll('h1') ?? [])].find(
      (element) => !element.closest('[hidden], [inert]'),
    );
    heading?.focus({ preventScroll: true });
  }, [open]);

  function openFrom(menu: HTMLButtonElement, screen: ScreenNavigation | null = null) {
    setSourceScreen(screen);
    trigger.current = menu;
    setOpen(true);
  }

  if (!HelpPage) return children;
  const help: HelpControls = { open, openFrom };
  return (
    <Context value={help}>
      {/* Keep the mounted canvas sized and the editor's scroll containers in place. */}
      <div ref={workspace} inert={open} className={open ? 'invisible contents' : 'contents'}>
        {children}
      </div>
      {open && (
        <ScreenNavigationScope value={sourceScreen}>
          <HelpPage onBack={() => setOpen(false)} />
        </ScreenNavigationScope>
      )}
    </Context>
  );
}
