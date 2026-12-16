/*
 * Asks once whether this environment accepts a catalogue import, and remembers that a successful
 * import turned it off in the database. A failed question counts as no. See docs/catalogues.md,
 * "Source of truth and transfer".
 */

import { useEffect, useState } from 'react';

import { catalogueImportEnabled } from '@/features/catalogue/transfer/api/catalogueTransferRepository';

/** `asking` until the database answers; `used` once an import here has turned import off. */
export type CatalogueImportState = 'asking' | 'on' | 'off' | 'used';

/** Whether the catalogue may be imported here, and the call that records a successful import. */
export function useCatalogueImport(): readonly [CatalogueImportState, () => void] {
  const [state, setState] = useState<CatalogueImportState>('asking');
  useEffect(() => {
    let alive = true;
    catalogueImportEnabled().then(
      (enabled) => {
        if (alive) setState(enabled ? 'on' : 'off');
      },
      () => {
        if (alive) setState('off');
      },
    );
    return () => {
      alive = false;
    };
  }, []);
  return [state, () => setState('used')];
}
