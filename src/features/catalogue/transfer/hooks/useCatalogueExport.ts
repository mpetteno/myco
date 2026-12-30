/*
 * Exports the catalogue as a file the browser downloads, named by when it was exported: one
 * export at a time, and why the last one failed. See docs/catalogues.md, "Source of truth and
 * transfer".
 */

import { catalogueFileName } from '@/domain/catalogue/catalogueTransfer';
import type { CatalogueExport } from '@/domain/catalogue/catalogueTransfer';
import { exportCatalogue } from '@/features/catalogue/transfer/api/catalogueTransferRepository';
import type { DataError } from '@/shared/errors/dataError';
import { downloadJson } from '@/shared/files/downloadFile';
import { useSave } from '@/shared/hooks/useSave';
import { utcDay } from '@/shared/units/days';

export type CatalogueExportState = {
  /** Exports the catalogue and hands the browser the file; answers its name, or none when it failed. */
  readonly download: () => Promise<string | undefined>;
  /** An export runs. */
  readonly pending: boolean;
  /** Why the last export failed; gone when the next one starts or it is cleared. */
  readonly failure: DataError | undefined;
  /** Forgets why the last export failed, as something done since speaks for the panel. */
  readonly clear: () => void;
};

/** The catalogue's export: see the top of this file. */
export function useCatalogueExport(): CatalogueExportState {
  const exporting = useSave<void, CatalogueExport>({ name: 'catalogue export', save: () => exportCatalogue() });
  async function download() {
    const outcome = await exporting.run();
    if (outcome.status !== 'saved') return undefined;
    const data = outcome.result;
    const file = catalogueFileName(data.exportedAt, utcDay(new Date()));
    downloadJson(file, JSON.stringify(data, null, 2));
    return file;
  }
  return { download, pending: exporting.pending, failure: exporting.failure, clear: exporting.clear };
}
