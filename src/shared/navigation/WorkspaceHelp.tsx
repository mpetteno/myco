import { createContext, useContext, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { focusIfShown, isShown } from '@/shared/ui/focusIfShown';

import type { HelpTopic } from './helpTopics';
import { ScreenNavigationScope } from './ScreenNavigationScope';
import type { ScreenNavigation } from './ScreenNavigationScope';
import type { SheetPanel } from './SheetMenuScope';
import { WorkspacePanelsScope } from './WorkspacePanelsScope';

type HelpSource = {
  readonly screen: ScreenNavigation | null;
  readonly topic?: HelpTopic;
  /** The menu's own screen that Help was opened from, if it was one. */
  readonly panel?: SheetPanel;
};

export type HelpControls = {
  open: boolean;
  /** `screen` closes the sheet or the notes the menu is in; `topic` is what Help shows first. */
  openFrom: (trigger: HTMLButtonElement, source?: HelpSource) => void;
};

type Props = {
  /** Names the page Help is opened over, for its Back. */
  back?: TranslationKey;
  children: ReactNode;
};

// A screen that has a topic of its own is the one Back returns to.
const topicBackKeys = {
  activities: 'guide.backToPlan',
  calendar: 'calendar.back',
  catalogue: 'catalogue.cancel',
  observations: 'notes.backToNotes',
} as const satisfies Record<HelpTopic, TranslationKey>;

const HelpContext = createContext<HelpControls | null>(null);
export const useWorkspaceHelp = (): HelpControls | null => useContext(HelpContext);

/** The workspace with Help over it: Help's Back names the screen it was opened from. */
export function WorkspaceHelp({ back = 'guide.back', children }: Props) {
  const { t } = useI18n();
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
          <HelpPage topic={source.topic} backLabel={t(backKey(source, back))} onBack={() => setOpen(false)} />
        </ScreenNavigationScope>
      )}
    </HelpContext>
  );
}

// Account is over the page and a topic is the screen's own; any other screen goes by its page.
function backKey({ panel, topic }: HelpSource, page: TranslationKey): TranslationKey {
  if (panel === 'account') return 'guide.backToAccount';
  return topic ? topicBackKeys[topic] : page;
}
