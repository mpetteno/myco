/*
 * What each entry of the workspace menu does: go to gardens, the catalogue or the calendar
 * through the leave guard, or open Help from the menu button.
 */

import { useContext } from 'react';
import type { RefObject } from 'react';

import { ScreenNavigationScope } from './ScreenNavigationScope';
import type { SheetPanel } from './SheetMenuScope';
import { useWorkspaceHelp } from './WorkspaceHelp';
import type { HelpControls } from './WorkspaceHelp';
import { useWorkspaceNavigation } from './workspaceNavigationContext';

/** The screen-specific parts of the menu, as the screen header passes them. */
export type WorkspaceMenuOptions = {
  readonly onChooseGardens?: () => void;
  readonly onOpenCalendar?: () => void;
  /** Asked before leaving the screen; `false` keeps the user where they are. */
  readonly beforeNavigate?: () => boolean;
  /** On a phone, choosing Gardens while on the gardens screen opens the garden picker. */
  readonly phoneMenu?: boolean;
  readonly currentPanel?: SheetPanel;
};

/** The menu's navigation and help, and one action per entry. */
export type WorkspaceMenuActions = {
  readonly navigation: ReturnType<typeof useWorkspaceNavigation>;
  readonly help: HelpControls | null;
  readonly goTo: (destination: 'gardens' | 'catalogue') => void;
  readonly chooseGardens: () => void;
  readonly openCalendar: () => void;
  readonly openHelp: () => void;
};

export function useWorkspaceMenuActions(
  { onChooseGardens, onOpenCalendar, beforeNavigate, phoneMenu, currentPanel }: WorkspaceMenuOptions,
  menu: RefObject<HTMLButtonElement | null>,
): WorkspaceMenuActions {
  const navigation = useWorkspaceNavigation();
  const help = useWorkspaceHelp();
  const screen = useContext(ScreenNavigationScope);
  function goTo(destination: 'gardens' | 'catalogue') {
    if (!navigation) return;
    if (navigation.destination !== destination) {
      if (beforeNavigate?.() !== false) navigation.navigate(destination, screen?.leave);
    } else if (phoneMenu && destination === 'gardens' && onChooseGardens && beforeNavigate?.() !== false) {
      navigation.request(() => {
        screen?.leave();
        onChooseGardens();
      });
    } else if (screen) navigation.request(screen.leave);
  }
  function chooseGardens() {
    if (beforeNavigate?.() !== false) onChooseGardens?.();
  }
  function openCalendar() {
    if (beforeNavigate?.() === false) return;
    if (navigation?.destination === 'calendar') {
      if (screen) navigation.request(screen.leave);
      return;
    }
    if (!onOpenCalendar) navigation?.navigate('calendar', screen?.leave);
    else if (navigation)
      navigation.request(() => {
        screen?.leave();
        onOpenCalendar();
      });
    else onOpenCalendar();
  }
  function openHelp() {
    if (menu.current && currentPanel !== 'help') help?.openFrom(menu.current, screen);
  }
  return { navigation, help, goTo, chooseGardens, openCalendar, openHelp };
}
