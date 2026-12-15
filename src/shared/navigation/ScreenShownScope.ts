/*
 * Whether the workspace screen a component is drawn in is shown. A screen kept mounted behind
 * another (the gardens behind the catalogue, a catalogue section behind the shown one) provides
 * false, so its window-focus reloads wait and it can load again when shown. True outside any screen.
 */

import { createContext } from 'react';

export const ScreenShownScope = createContext(true);
