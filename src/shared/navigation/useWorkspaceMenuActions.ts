/*
 * What each entry of the workspace menu does: go to gardens, the catalogue or the calendar
 * through the leave guard, or open Help from the menu button. Inside a garden the calendar
 * opens the way the garden's page says (CalendarOpenerScope.ts).
 */

import { useContext } from 'react';
import type { RefObject } from 'react';

import { CalendarOpenerScope } from './CalendarOpenerScope';
import type { HelpTopic } from './helpTopics';
import { ScreenNavigationScope } from './ScreenNavigationScope';
import { SheetPanelScope } from './SheetMenuScope';
import type { SheetPanel } from './SheetMenuScope';
import { useWorkspaceHelp } from './WorkspaceHelp';
import type { HelpControls } from './WorkspaceHelp';
import { useWorkspaceNavigation } from './workspaceNavigationContext';
import type { MenuDestination, Navigation } from './workspaceNavigationContext';

/** The screen-specific parts of the menu, as the screen header passes them. */
export type WorkspaceMenuOptions = {
  readonly onChooseGardens?: () => void;
  /** Asked before leaving the screen; `false` keeps the user where they are. */
  readonly beforeNavigate?: () => boolean;
  /** On a phone, choosing Gardens while on the gardens screen opens the garden picker. */
  readonly phoneMenu?: boolean;
  /** What the screen is about, where Help opens from its menu. */
  readonly helpTopic?: HelpTopic;
};

/** The menu's navigation and help, and one action per entry. */
export type WorkspaceMenuActions = {
  readonly navigation: Navigation;
  readonly help: HelpControls | null;
  /** The entry the sheet around the menu is, if it is one of the menu's own. */
  readonly currentPanel: SheetPanel | undefined;
  /** Whether the menu offers the calendar: inside a garden, or wherever a garden is open. */
  readonly calendarOffered: boolean;
  readonly goTo: (destination: MenuDestination) => void;
  readonly openCalendar: () => void;
  readonly openHelp: () => void;
};

export function useWorkspaceMenuActions(
  { onChooseGardens, beforeNavigate, phoneMenu, helpTopic }: WorkspaceMenuOptions,
  menu: RefObject<HTMLButtonElement | null>,
): WorkspaceMenuActions {
  const navigation = useWorkspaceNavigation();
  const help = useWorkspaceHelp();
  const screen = useContext(ScreenNavigationScope);
  const currentPanel = useContext(SheetPanelScope);
  const onOpenCalendar = useContext(CalendarOpenerScope);
  // Every entry asks the screen, then leaves it after the leave prompt and makes its move. With no
  // move, the person is where the entry goes already, and only the screen that gives the menu its
  // way out closes (a sheet that fills the phone, or the phone's notes).
  function choose(move?: () => void) {
    if ((!move && !screen) || beforeNavigate?.() === false) return;
    navigation.requestLeave(() => {
      screen?.leave();
      move?.();
    });
  }
  function goTo(destination: MenuDestination) {
    if (navigation.destination !== destination) choose(() => navigation.navigate(destination));
    // On a phone, Gardens on the gardens screen opens the garden picker.
    else choose(phoneMenu && destination === 'gardens' ? onChooseGardens : undefined);
  }
  function openCalendar() {
    if (navigation.destination === 'calendar') choose();
    else choose(onOpenCalendar ?? (() => navigation.navigate('calendar')));
  }
  function openHelp() {
    if (menu.current && currentPanel !== 'help')
      help?.openFrom(menu.current, { screen, topic: helpTopic, panel: currentPanel });
  }
  return {
    navigation,
    help,
    currentPanel,
    calendarOffered: !!onOpenCalendar || navigation.calendarAvailable,
    goTo,
    openCalendar,
    openHelp,
  };
}
