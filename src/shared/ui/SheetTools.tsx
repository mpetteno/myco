import type { ReactNode } from 'react';

import { HeaderPlaceContext } from './headerPlace';

/** A row of controls above the content of a sheet: place it first inside the `Sheet`. */
export function SheetTools({ children }: { children: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <HeaderPlaceContext value="tools">{children}</HeaderPlaceContext>
    </div>
  );
}
