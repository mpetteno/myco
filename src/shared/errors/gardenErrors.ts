import { english } from '@/shared/i18n/i18n';
import type { TranslationKey, Translator } from '@/shared/i18n/i18n';

type StorageErrorDetails = { conflict?: boolean; translationKey?: TranslationKey };

export class GardenStorageError extends Error {
  readonly conflict: boolean;
  readonly translationKey?: TranslationKey;

  constructor(message: string, { conflict = false, translationKey }: StorageErrorDetails = {}) {
    super(message);
    this.conflict = conflict;
    this.translationKey = translationKey;
  }
}

/** The error a person reads in their own language. Its message is the English text, for logs. */
export function storageError(translationKey: TranslationKey, { conflict = false }: { conflict?: boolean } = {}) {
  return new GardenStorageError(english(translationKey), { conflict, translationKey });
}

/** What to show for a failure: its message in the reader's language when it has one. */
export function storageErrorText(error: Pick<GardenStorageError, 'translationKey' | 'message'>, t: Translator) {
  return error.translationKey ? t(error.translationKey) : error.message;
}

export function gardenStorageError(error: unknown): GardenStorageError {
  if (error instanceof GardenStorageError) return error;
  const code = error && typeof error === 'object' && 'code' in error ? error.code : null;
  if (code === '42501') return storageError('editor.permission');
  if (code === '23514') return storageError('editor.invalidStorage');
  return storageError('editor.connection');
}
