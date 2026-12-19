/*
 * What the parts of the Actual state page share, in two values: what the page shows
 * (`InspectionShown`) and what it does (`InspectionCommands`). useInspectionPage.ts builds both
 * on every render; a part reads them with `useInspectionShown` and `useInspectionCommands`.
 */

import { createContext, useContext } from 'react';

import type { InspectionShown } from '@/features/actual-state/types/inspectionPage';
import type { InspectionCommands } from '@/features/actual-state/utils/inspectionCommands';

export const InspectionShownContext = createContext<InspectionShown | null>(null);

export const InspectionCommandsContext = createContext<InspectionCommands | null>(null);

/** What the Actual state page a part belongs to shows. A part is only ever drawn inside one, so a missing page is a bug. */
export function useInspectionShown(): InspectionShown {
  const shown = useContext(InspectionShownContext);
  if (!shown) throw new Error('useInspectionShown: no Actual state page above this component');
  return shown;
}

/** What the Actual state page a part belongs to does. */
export function useInspectionCommands(): InspectionCommands {
  const commands = useContext(InspectionCommandsContext);
  if (!commands) throw new Error('useInspectionCommands: no Actual state page above this component');
  return commands;
}
