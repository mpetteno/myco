import type { ReactNode } from 'react';

/**
 * What is selected on a drawing, read aloud when it changes, as with the arrow keys: the drawing
 * itself says nothing to a screen reader. It stays in the page while empty, and has no status
 * role, so that a page's status lines stay the only statuses in it.
 */
export function SelectionStatus({ children }: { children: ReactNode }) {
  return (
    <p aria-live="polite" data-selection-status className="sr-only">
      {children}
    </p>
  );
}
