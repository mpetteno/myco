/*
 * How the workspace menu opens the calendar from the screen it is drawn in. A garden's page
 * provides it, so the calendar opens after the page's own steps: the open draft saved, the
 * dialog closed, a correction ended. Null elsewhere, where the menu goes to the calendar at once.
 */

import { createContext } from 'react';

export const CalendarOpenerScope = createContext<(() => void) | null>(null);
