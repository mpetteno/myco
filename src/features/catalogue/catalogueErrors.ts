import { GardenStorageError, storageError, storageErrorText } from '@/shared/errors/gardenErrors';
import type { Translator } from '@/shared/i18n/i18n';
import { english } from '@/shared/i18n/i18n';

export function catalogueError(problem: unknown): GardenStorageError {
  if (problem instanceof GardenStorageError) return problem;
  const code = problem && typeof problem === 'object' && 'code' in problem ? problem.code : null;
  if (code === '42501') return storageError('translation.errorAdmin');
  if (code === '40001') return storageError('translation.errorStale', { conflict: true });
  if (code === '23505') return storageError('translation.errorDuplicate');
  if (code === '23503') return storageError('translation.errorReference');
  if (code === '23514' || code === '22003') return storageError('translation.errorFields');
  return storageError('translation.errorConnection');
}

export function catalogueErrorMessage(problem: unknown, t: Translator = english): string {
  const error = catalogueError(problem);
  return storageErrorText(error, t);
}
