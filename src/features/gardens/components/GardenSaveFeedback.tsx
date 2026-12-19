import { useState } from 'react';

import type { GardenSaveStatus } from '@/features/gardens/utils/GardenSaveQueue';
import { errorText } from '@/shared/errors/dataError';
import { useChanged } from '@/shared/hooks/useChanged';
import { useSave } from '@/shared/hooks/useSave';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

type GardenSaveFeedbackProps = {
  status: GardenSaveStatus;
  onRetry: () => Promise<string | null>;
  onReload: () => Promise<void>;
  onDiscardChanges: () => void;
};

export function GardenSaveFeedback({ status, onRetry, onReload, onDiscardChanges }: GardenSaveFeedbackProps) {
  const { t } = useI18n();
  const [error, setError] = useState('');
  // Reloads the saved garden, or sends the changes again. The answer is what a retry could not save.
  const action = useSave<boolean, string>({
    name: 'garden save retry',
    save: async (reload) => {
      if (!reload) return (await onRetry()) ?? '';
      await onReload();
      return '';
    },
  });
  const pending = action.pending;
  // A failed Retry's text belongs to that failure: drop it once the queue leaves the error.
  if (useChanged([status.state]) && status.state !== 'error' && error) setError('');
  if (status.state !== 'error') return null;

  async function act(reload: boolean) {
    if (!pending) setError('');
    const outcome = await action.run(reload);
    if (outcome.status === 'saved') setError(outcome.result);
    if (outcome.status === 'failed') setError(errorText(outcome.failure, t));
  }
  return (
    <aside
      role="alert"
      className="shrink-0 space-y-2 border-b border-red-200 bg-red-50 p-3 text-sm text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-100"
    >
      <p>
        {error || errorText(status.error, t)} {t('editor.unsavedChanges')}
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
