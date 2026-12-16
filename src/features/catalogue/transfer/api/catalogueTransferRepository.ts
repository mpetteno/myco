/*
 * Exports the whole catalogue as one JSON document and imports one, replacing the catalogue,
 * through export_catalogue and import_catalogue. The database allows the import only to an
 * administrator and only where the environment enables it.
 * See docs/catalogues.md, "Source of truth and transfer".
 */

import type { CatalogueExport, CatalogueImportResult } from '@/domain/catalogue/catalogueTransfer';
import { DataError, dataError, messageForCode, toDataError } from '@/shared/errors/dataError';
import type { ErrorTexts } from '@/shared/errors/dataError';
import { getSupabaseClient } from '@/shared/supabase/client';
import { errorCodes, errorCodeOf, CONSTRAINT_CLASS } from '@/shared/supabase/errorCodes';

const transferMessages: ErrorTexts = {
  [errorCodes.notAllowed]: 'catalogueTransfer.errorAccess',
  [errorCodes.importDisabled]: 'catalogueTransfer.errorDisabled',
  [errorCodes.invalidInput]: 'catalogueTransfer.invalidFile',
  [errorCodes.timedOut]: 'catalogueTransfer.errorTimeout',
  offline: 'catalogueTransfer.errorConnection',
};

export function catalogueTransferError(problem: unknown): DataError {
  // Any other refusal of a table constraint says the file's data is wrong.
  const constraint = !(problem instanceof DataError) && !messageForCode(problem, transferMessages);
  if (constraint && errorCodeOf(problem)?.startsWith(CONSTRAINT_CLASS)) return dataError('catalogueTransfer.errorData');
  return toDataError(problem, transferMessages);
}

export const exportCatalogue = (): Promise<CatalogueExport> => call<CatalogueExport>('export_catalogue');

export const catalogueImportEnabled = (): Promise<boolean> => call<boolean>('catalogue_import_enabled');

export const importCatalogue = (data: CatalogueExport): Promise<CatalogueImportResult> =>
  call<CatalogueImportResult>('import_catalogue', { p_data: data });

async function call<T>(name: string, args?: object): Promise<T> {
  const { data, error } = await getSupabaseClient().rpc(name, args);
  if (error) throw catalogueTransferError(error);
  return data as T;
}
