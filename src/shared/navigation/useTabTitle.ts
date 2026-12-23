/*
 * The title of the browser's tab: the screen, its garden and the app's name, in the language
 * shown. Each screen says its own while it is shown; one kept mounted behind another says nothing.
 */

import { useContext, useEffect } from 'react';

import { ScreenShownScope } from './ScreenShownScope';

/** Names the tab after `screen`, and after `garden` for a screen of one; no `screen` leaves the title to another. */
export function useTabTitle(screen: string | undefined, garden?: string): void {
  const shown = useContext(ScreenShownScope);
  const title = screen === undefined ? undefined : tabTitle(screen, garden);
  useEffect(() => {
    if (shown && title !== undefined) document.title = title;
  }, [shown, title]);
}

// The app's name comes last, unless the screen's own title has it, as the welcome does.
function tabTitle(screen: string, garden: string | undefined): string {
  if (screen.includes('Myco')) return screen;
  return [screen, garden, 'Myco'].filter((part) => part !== undefined).join(' · ');
}
