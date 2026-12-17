/*
 * Whether the workspace screen a component is drawn in is shown. A screen kept mounted behind
 * another (the gardens behind the catalogue, a catalogue section behind the shown one) provides
 * false: its reads wait until it is shown, and its sheets close. True outside any screen.
 */

import { createContext } from 'react';

export const ScreenShownScope = createContext(true);
