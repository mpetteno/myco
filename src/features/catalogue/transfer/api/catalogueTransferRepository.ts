/*
 * Exports the whole catalogue as one JSON document and imports one, replacing the catalogue,
 * through export_catalogue and import_catalogue. The database allows the import only to an
 * administrator and only where the environment enables it.
 * See docs/catalogues.md, "Source of truth and transfer".
 */

import type { CatalogueExport, CatalogueImportResult } from '@/domain/catalogue/catalogueTransfer';
import { DataError, dataError, messageForCode, toDataError } from '@/shared/errors/dataError';
import type { ErrorTexts } from '@/shared/errors/dataError';
import { call } from '@/shared/supabase/database';
import { errorCodes, errorCodeOf, CONSTRAINT_CLASS } from '@/shared/supabase/errorCodes';

const transferTexts: ErrorTexts = {
  [errorCodes.notAllowed]: 'catalogueTransfer.errorAccess',
  [errorCodes.importDisabled]: 'catalogueTransfer.errorDisabled',
  [errorCodes.invalidInput]: 'catalogueTransfer.invalidFile',
  [errorCodes.timedOut]: 'catalogueTransfer.errorTimeout',
};

export const exportCatalogue = (): Promise<CatalogueExport> => run<CatalogueExport>(call('export_catalogue'));

export const catalogueImportEnabled = (): Promise<boolean> => run<boolean>(call('catalogue_import_enabled'));

export const importCatalogue = (data: CatalogueExport): Promise<CatalogueImportResult> =>
  run<CatalogueImportResult>(call('import_catalogue', { p_data: data }));

// Waits for a call and words its failure. The answer is the function's own JSON, not checked here.
async function run<T>(request: Promise<unknown>): Promise<T> {
  try {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- each function answers with JSON it builds itself, in the shape the type names (question 6zm-3)
    return (await request) as T;
  } catch (problem) {
    throw transferFailure(problem);
  }
}

// What the call helper threw carries the database's own answer as its cause. A refusal of a
// table constraint that the table above has no words for says the file's data is wrong.
function transferFailure(problem: unknown): DataError {
  const refusal = problem instanceof DataError && problem.cause ? problem.cause : problem;
  if (refusal instanceof DataError) return refusal;
  const constraint = !messageForCode(refusal, transferTexts) && errorCodeOf(refusal)?.startsWith(CONSTRAINT_CLASS);
  return constraint ? dataError('catalogueTransfer.errorData') : toDataError(refusal, transferTexts);
}
