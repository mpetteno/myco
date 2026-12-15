/*
 * Asks once whether this environment accepts a catalogue import. Undefined until the answer
 * comes; a failed question counts as no. See docs/catalogues.md, "Source of truth and transfer".
 */

import { useEffect, useState } from 'react';

import { catalogueImportEnabled } from '@/features/catalogue/transfer/api/catalogueTransferRepository';

/** Whether the catalogue may be imported here, or undefined while the database is asked. */
export function useCatalogueImportEnabled(): boolean | undefined {
  const [importEnabled, setImportEnabled] = useState<boolean>();
  useEffect(() => {
    let alive = true;
    catalogueImportEnabled().then(
      (enabled) => {
        if (alive) setImportEnabled(enabled);
      },
      () => {
        if (alive) setImportEnabled(false);
      },
    );
    return () => {
      alive = false;
    };
  }, []);
  return importEnabled;
}
