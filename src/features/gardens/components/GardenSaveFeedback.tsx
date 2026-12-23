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

/** The banner of a failed save, drawn only while the save is in error; a failed Reload shows its own failure. */
export function GardenSaveFeedback({ status, onRetry, onReload, onDiscardChanges }: GardenSaveFeedbackProps) {
  const { t } = useI18n();
  const reload = useSave<void, void>({ name: 'garden reload', save: onReload });
  return (
    <aside
      role="alert"
      className="shrink-0 space-y-2 border-b border-red-200 bg-red-50 p-3 text-sm text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-100"
    >
      <p>
        {errorText(reload.failure ?? status.error, t)}{' '}
        {t(conflicted(status) ? 'editor.reloadLosesChanges' : 'editor.unsavedChanges')}
      </p>
      <div className="flex flex-wrap gap-2">
        {conflicted(status) ? (
          <Button variant="secondary" disabled={reload.pending} onClick={() => void reload.run()}>
            {t('editor.reloadSavedGarden')}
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
