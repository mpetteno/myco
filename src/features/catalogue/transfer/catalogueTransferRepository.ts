import { transferError } from '@/domain/catalogue/catalogueTransfer';
import type { CatalogueExport, CatalogueImportResult } from '@/domain/catalogue/catalogueTransfer';
import { GardenStorageError } from '@/shared/errors/gardenErrors';
import { getSupabaseClient } from '@/shared/supabase/client';

export function catalogueTransferError(problem: unknown): GardenStorageError {
  if (problem instanceof GardenStorageError) return problem;
  const code = problem && typeof problem === 'object' && 'code' in problem ? problem.code : null;
  if (code === '42501')
    return transferError(
      'catalogueTransfer.errorAccess',
      'Only catalogue administrators can export or import the catalogue.',
    );
  if (code === '55000')
    return transferError('catalogueTransfer.errorDisabled', 'Import is turned off in this environment.');
  if (code === '22023')
    return transferError('catalogueTransfer.invalidFile', 'This file is not a Myco catalogue export.');
  if (typeof code === 'string' && code.startsWith('23'))
    return transferError('catalogueTransfer.errorData', 'The file does not fit this database.');
  if (code === '57014')
    return transferError('catalogueTransfer.errorTimeout', 'The import took too long and was cancelled.');
  return transferError(
    'catalogueTransfer.errorConnection',
    'Could not reach the catalogue. Check your connection and try again.',
  );
}

async function call<T>(name: string, args?: object): Promise<T> {
  const { data, error } = await getSupabaseClient().rpc(name, args);
  if (error) throw catalogueTransferError(error);
  return data as T;
}

export const exportCatalogue = () => call<CatalogueExport>('export_catalogue');
export const catalogueImportEnabled = () => call<boolean>('catalogue_import_enabled');
export const importCatalogue = (data: CatalogueExport) =>
  call<CatalogueImportResult>('import_catalogue', { p_data: data });
