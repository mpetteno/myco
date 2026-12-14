/*
 * How the workspace menu leaves the screen it is drawn in. A sheet that fills a phone provides
 * it: `leave` closes that sheet and the sheets under it, and `canLeave` is false while the
 * sheet may not be closed, which disables the menu. Null outside such a sheet.
 */

import { createContext } from 'react';

export type ScreenNavigation = { canLeave: boolean; leave: () => void };
export const ScreenNavigationScope = createContext<ScreenNavigation | null>(null);
