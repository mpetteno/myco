import type { Bed } from '@/domain/layout/bed';
import { useActualStateShown } from '@/features/actual-state/hooks/actualStateContext';

import { RenameBed } from './RenameBed';

/** Renames a bed of the garden as it is now; on any other day, or beside the calendar, nothing. */
export function RenameShownBed({ bed }: { bed: Bed }) {
  const { renameBed, props } = useActualStateShown();
  if (!renameBed) return null;
  return (
    <RenameBed
      bed={bed}
      onSave={renameBed}
      onReload={() => props.records.onReloadPlants?.()}
      disabled={props.screen.busy}
    />
  );
}
