import type { ReactNode } from 'react';

/** A row of controls above the content of a sheet: place it first inside the `Sheet`. */
export function SheetTools({ children }: { children: ReactNode }) {
  return <div className="mb-4 flex flex-wrap items-center gap-2">{children}</div>;
}
