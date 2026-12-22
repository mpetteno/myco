/*
 * What the parts of the Actual state page share, in two values: what the page shows
 * (`ActualStateShown`) and what it does (`ActualStateCommands`). useActualStatePage.ts builds both
 * on every render; a part reads them with `useActualStateShown` and `useActualStateCommands`.
 */

import { createContext, useContext } from 'react';

import type { ActualStateShown } from '@/features/actual-state/types/actualStatePage';
import type { ActualStateCommands } from '@/features/actual-state/utils/actualStateCommands';

export const ActualStateShownContext = createContext<ActualStateShown | null>(null);

export const ActualStateCommandsContext = createContext<ActualStateCommands | null>(null);

/** What the Actual state page a part belongs to shows. A part is only ever drawn inside one, so a missing page is a bug. */
export function useActualStateShown(): ActualStateShown {
  const shown = useContext(ActualStateShownContext);
  if (!shown) throw new Error('useActualStateShown: no Actual state page above this component');
  return shown;
}

/** What the Actual state page a part belongs to does. */
export function useActualStateCommands(): ActualStateCommands {
  const commands = useContext(ActualStateCommandsContext);
  if (!commands) throw new Error('useActualStateCommands: no Actual state page above this component');
  return commands;
}
