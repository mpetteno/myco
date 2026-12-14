import { GardenStorageError, storageError } from '@/shared/errors/gardenErrors';

export function mulchCatalogueError(problem: unknown): GardenStorageError {
  if (problem instanceof GardenStorageError) return problem;
  const code = problem && typeof problem === 'object' && 'code' in problem ? problem.code : null;
  if (code === '42501') return storageError('translation.errorAdmin');
  if (code === '23505') return storageError('mulch.duplicateMaterial');
  if (code === '23514' || code === '22001') return storageError('mulch.invalidMaterial');
  return storageError('mulch.catalogueConnection');
}
