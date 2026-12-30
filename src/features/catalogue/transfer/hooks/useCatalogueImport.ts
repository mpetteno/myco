/*
 * Asks once whether this environment accepts a catalogue import, and remembers that a successful
 * import turned it off in the database. A failed question counts as no. A successful import
 * replaced every catalogue table, so all of the catalogue is read again. See docs/catalogues.md,
 * "Source of truth and transfer".
 */

import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { catalogueSaved } from '@/features/catalogue/api/queries';
import { catalogueImportEnabled } from '@/features/catalogue/transfer/api/catalogueTransferRepository';

const catalogueImportStates = ['asking', 'on', 'off', 'used'] as const;

/** `asking` until the database answers; `used` once an import here has turned import off. */
export type CatalogueImportState = (typeof catalogueImportStates)[number];

/**
 * Whether the catalogue may be imported here, and the call that records a successful import: it
 * resolves once the catalogue was read again, and rejects when a read failed.
 */
export function useCatalogueImport(): readonly [CatalogueImportState, () => Promise<void>] {
  const client = useQueryClient();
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
  function imported(): Promise<void> {
    setState('used');
    return catalogueSaved(client);
  }
  return [state, imported];
}
