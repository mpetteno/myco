import { createContext, useContext, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { focusIfShown, isShown } from '@/shared/ui/focusIfShown';

import type { HelpTopic } from './helpTopics';
import { ScreenNavigationScope } from './ScreenNavigationScope';
import type { ScreenNavigation } from './ScreenNavigationScope';
import { WorkspacePanelsScope } from './WorkspacePanelsScope';

type HelpSource = { readonly screen: ScreenNavigation | null; readonly topic?: HelpTopic };

export type HelpControls = {
  open: boolean;
  /** `screen` closes the sheet or the notes the menu is in; `topic` is what Help shows first. */
  openFrom: (trigger: HTMLButtonElement, source?: HelpSource) => void;
};

const HelpContext = createContext<HelpControls | null>(null);
export const useWorkspaceHelp = (): HelpControls | null => useContext(HelpContext);

export function WorkspaceHelp({ children }: { children: ReactNode }) {
  const HelpPage = useContext(WorkspacePanelsScope)?.Help;
  const [open, setOpen] = useState(false);
  const [source, setSource] = useState<HelpSource>({ screen: null });
  const trigger = useRef<HTMLButtonElement | null>(null);
  const workspace = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (open || !trigger.current) return;
    const menu = trigger.current;
    trigger.current = null;
    if (!menu.disabled && focusIfShown(menu)) return;
    focusIfShown([...(workspace.current?.querySelectorAll('h1') ?? [])].find(isShown));
  }, [open]);

  function openFrom(menu: HTMLButtonElement, from: HelpSource = { screen: null }) {
    setSource(from);
    trigger.current = menu;
    setOpen(true);
  }

  if (!HelpPage) return children;
  const help: HelpControls = { open, openFrom };
  return (
    <HelpContext value={help}>
      {/* Keep the mounted canvas sized and the editor's scroll containers in place. */}
      <div ref={workspace} inert={open} className={open ? 'invisible contents' : 'contents'}>
        {children}
      </div>
      {open && (
        <ScreenNavigationScope value={source.screen}>
          <HelpPage topic={source.topic} onBack={() => setOpen(false)} />
        </ScreenNavigationScope>
      )}
    </HelpContext>
  );
}
