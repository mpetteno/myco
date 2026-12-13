import { useState } from 'react';

import { gardenStorageError } from '@/shared/errors/gardenErrors';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

import type { GardenSaveStatus } from './GardenSaveQueue';

type GardenSaveFeedbackProps = {
  status: GardenSaveStatus;
  onRetry: () => Promise<string | null>;
  onReload: () => Promise<void>;
  onDiscardChanges: () => void;
};

export function GardenSaveFeedback({ status, onRetry, onReload, onDiscardChanges }: GardenSaveFeedbackProps) {
  const { t } = useI18n();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  if (status.state !== 'error') return null;

  async function act(reload: boolean) {
    setPending(true);
    setError('');
    try {
      if (reload) await onReload();
      else setError((await onRetry()) ?? '');
    } catch (problem) {
      const error = gardenStorageError(problem);
      setError(error.translationKey ? t(error.translationKey) : error.message);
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
        {error || (status.translationKey ? t(status.translationKey) : status.message)} {t('editor.unsavedChanges')}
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
        <Button variant="secondary" disabled={pending} onClick={onDiscardChanges}>
          {t('editor.discardGardens')}
        </Button>
      </div>
    </aside>
  );
}
