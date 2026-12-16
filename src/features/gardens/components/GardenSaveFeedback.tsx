import { useState } from 'react';

import type { GardenSaveStatus } from '@/features/gardens/utils/GardenSaveQueue';
import { gardenStorageError, storageErrorText } from '@/shared/errors/gardenErrors';
import { useChanged } from '@/shared/hooks/useChanged';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

type GardenSaveFeedbackProps = {
  status: GardenSaveStatus;
  onRetry: () => Promise<string | null>;
  onReload: () => Promise<void>;
  onDiscardChanges: () => void;
};

export function GardenSaveFeedback({ status, onRetry, onReload, onDiscardChanges }: GardenSaveFeedbackProps) {
  // The React Compiler cannot compile this: a `try` with `finally`.
  'use no memo';
  const { t } = useI18n();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  // A failed Retry's text belongs to that failure: drop it once the queue leaves the error.
  if (useChanged([status.state]) && status.state !== 'error' && error) setError('');
  if (status.state !== 'error') return null;

  async function act(reload: boolean) {
    setPending(true);
    setError('');
    try {
      if (reload) await onReload();
      else setError((await onRetry()) ?? '');
    } catch (problem) {
      const error = gardenStorageError(problem);
      setError(storageErrorText(error, t));
    } finally {
      setPending(false);
    }
  }
  return (
    <aside
      role="alert"
      className="shrink-0 space-y-2 border-b border-red-200 bg-red-50 p-3 text-sm text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-100"
    >
      <p>
        {error || storageErrorText(status, t)} {t('editor.unsavedChanges')}
      </p>
      <div className="flex flex-wrap gap-2">
        {!status.conflict && (
          <Button variant="secondary" disabled={pending} onClick={() => void act(false)}>
            {t('editor.retrySave')}
          </Button>
        )}
        {status.conflict && (
          <Button variant="secondary" disabled={pending} onClick={() => void act(true)}>
            {t('editor.discardSavedGarden')}
          </Button>
        )}
        {!status.conflict && (
          <Button variant="secondary" disabled={pending} onClick={onDiscardChanges}>
            {t('editor.discardGardens')}
          </Button>
        )}
      </div>
    </aside>
  );
}
