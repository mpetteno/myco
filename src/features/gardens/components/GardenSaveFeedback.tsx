/*
 * The banner of a failed garden save, drawn only while the save is in error, so a failure it
 * showed goes with it: the failure, then Retry and Discard, or Reload when the garden changed
 * elsewhere. A failed Reload shows its own failure in place of the save's. See
 * docs/saved-gardens.md, "Autosave and access".
 */

import type { FailedGardenSave } from '@/features/gardens/utils/GardenSaveQueue';
import { conflicted } from '@/features/gardens/utils/GardenSaveQueue';
import { errorText } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

type GardenSaveFeedbackProps = {
  status: FailedGardenSave;
  onRetry: () => void;
  onReload: () => Promise<void>;
  onDiscardChanges: () => void;
};

export function GardenSaveFeedback({ status, onRetry, onReload, onDiscardChanges }: GardenSaveFeedbackProps) {
  const { t } = useI18n();
  const reload = useSave<void, void>({ name: 'garden reload', save: onReload });
  return (
    <aside
      role="alert"
      className="shrink-0 space-y-2 border-b border-red-200 bg-red-50 p-3 text-sm text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-100"
    >
      <p>
        {errorText(reload.failure ?? status.error, t)} {t('editor.unsavedChanges')}
      </p>
      <div className="flex flex-wrap gap-2">
        {conflicted(status) ? (
          <Button variant="secondary" disabled={reload.pending} onClick={() => void reload.run()}>
            {t('editor.discardSavedGarden')}
          </Button>
        ) : (
          <>
            <Button variant="secondary" onClick={onRetry}>
              {t('editor.retrySave')}
            </Button>
            <Button variant="secondary" onClick={onDiscardChanges}>
              {t('editor.discardGardens')}
            </Button>
          </>
        )}
      </div>
    </aside>
  );
}
