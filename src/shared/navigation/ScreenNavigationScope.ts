/*
 * How the workspace menu leaves the screen it is drawn in. A sheet that fills a phone provides
 * it, and so does the phone's notes screen (not embedded): `leave` closes that sheet and the
 * sheets under it, or the notes, and `canLeave` is false while it may not be closed, which
 * disables the menu. Null outside such a screen.
 */

import { createContext } from 'react';

export type ScreenNavigation = { canLeave: boolean; leave: () => void };
export const ScreenNavigationScope = createContext<ScreenNavigation | null>(null);
