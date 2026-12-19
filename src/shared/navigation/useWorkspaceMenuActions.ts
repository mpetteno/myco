/*
 * What each entry of the workspace menu does: go to gardens, the catalogue or the calendar
 * through the leave guard, or open Help from the menu button. Inside a garden the calendar
 * opens the way the garden's page says (CalendarOpenerScope.ts).
 */

import { useContext } from 'react';
import type { RefObject } from 'react';

import { CalendarOpenerScope } from './CalendarOpenerScope';
import { ScreenNavigationScope } from './ScreenNavigationScope';
import { SheetPanelScope } from './SheetMenuScope';
import type { SheetPanel } from './SheetMenuScope';
import { useWorkspaceHelp } from './WorkspaceHelp';
import type { HelpControls } from './WorkspaceHelp';
import { useWorkspaceNavigation } from './workspaceNavigationContext';
import type { Navigation } from './workspaceNavigationContext';

/** The screen-specific parts of the menu, as the screen header passes them. */
export type WorkspaceMenuOptions = {
  readonly onChooseGardens?: () => void;
  /** Asked before leaving the screen; `false` keeps the user where they are. */
  readonly beforeNavigate?: () => boolean;
  /** On a phone, choosing Gardens while on the gardens screen opens the garden picker. */
  readonly phoneMenu?: boolean;
};

/** The menu's navigation and help, and one action per entry. */
export type WorkspaceMenuActions = {
  readonly navigation: Navigation | null;
  readonly help: HelpControls | null;
  /** The entry the sheet around the menu is, if it is one of the menu's own. */
  readonly currentPanel: SheetPanel | undefined;
  /** Whether the menu offers the calendar: inside a garden, or wherever a garden is open. */
  readonly calendarOffered: boolean;
  readonly goTo: (destination: 'gardens' | 'catalogue') => void;
  readonly openCalendar: () => void;
  readonly openHelp: () => void;
};

export function useWorkspaceMenuActions(
  { onChooseGardens, beforeNavigate, phoneMenu }: WorkspaceMenuOptions,
  menu: RefObject<HTMLButtonElement | null>,
): WorkspaceMenuActions {
  const navigation = useWorkspaceNavigation();
  const help = useWorkspaceHelp();
  const screen = useContext(ScreenNavigationScope);
  const currentPanel = useContext(SheetPanelScope);
  const onOpenCalendar = useContext(CalendarOpenerScope);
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
  return {
    navigation,
    help,
    currentPanel,
    calendarOffered: !!onOpenCalendar || !!navigation?.calendarAvailable,
    goTo,
    openCalendar,
    openHelp,
  };
}
