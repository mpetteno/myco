/*
 * Whether the steps of the screens inside count for the phone's Back (`useBackStep`). A screen kept
 * mounted behind another (`KeptScreen`) says no: Back must not close what is not seen. True
 * outside any such screen.
 */

import { createContext } from 'react';

export const BackStepsScope = createContext(true);
