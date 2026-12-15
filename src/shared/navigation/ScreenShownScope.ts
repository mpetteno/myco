/*
 * Whether the workspace screen a component is drawn in is shown. A screen kept mounted behind
 * another (the gardens behind the catalogue) provides false, so its window-focus reloads wait.
 * True outside any screen.
 */

import { createContext } from 'react';

export const ScreenShownScope = createContext(true);
