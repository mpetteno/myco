import type { CatalogueExport, CatalogueImportResult } from '@/domain/catalogue/catalogueTransfer';
import { GardenStorageError, storageError } from '@/shared/errors/gardenErrors';
import { getSupabaseClient } from '@/shared/supabase/client';

export function catalogueTransferError(problem: unknown): GardenStorageError {
  if (problem instanceof GardenStorageError) return problem;
  const code = problem && typeof problem === 'object' && 'code' in problem ? problem.code : null;
  if (code === '42501') return storageError('catalogueTransfer.errorAccess');
  if (code === '55000') return storageError('catalogueTransfer.errorDisabled');
  if (code === '22023') return storageError('catalogueTransfer.invalidFile');
  if (typeof code === 'string' && code.startsWith('23')) return storageError('catalogueTransfer.errorData');
  if (code === '57014') return storageError('catalogueTransfer.errorTimeout');
  return storageError('catalogueTransfer.errorConnection');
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
