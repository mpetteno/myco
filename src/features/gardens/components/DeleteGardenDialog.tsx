import { useRef, useState } from 'react';

import { gardenStorageError, storageErrorText } from '@/shared/errors/gardenErrors';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Sheet } from '@/shared/ui/Sheet';

export function DeleteGardenDialog({
  name,
  onDelete,
  onReload,
  onCancel,
  inline = false,
  onPending,
}: {
  name: string;
  onDelete: () => Promise<void>;
  onReload?: () => Promise<void>;
  onCancel: () => void;
  inline?: boolean;
  onPending?: (pending: boolean) => void;
}) {
  const { t } = useI18n();
  const busy = useRef(false);
  const [pending, setPending] = useState(false),
    [error, setError] = useState(''),
    [conflict, setConflict] = useState(false);
  async function run(reload = false) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    onPending?.(true);
    setError('');
    try {
      if (reload) await onReload?.();
      else await onDelete();
    } catch (problem) {
      const failure = gardenStorageError(problem);
      setError(storageErrorText(failure, t));
      // Only a Reload that succeeds (and replaces this dialog) clears a conflict.
      setConflict((current) => current || failure.conflict);
    } finally {
      busy.current = false;
      setPending(false);
      onPending?.(false);
    }
  }
  const title = t('editor.deleteNamed', { name });
  const confirmation = (
    <div className="space-y-4">
      {inline && <h3 className="font-semibold">{title}</h3>}
      <p className="text-sm">{t('editor.deleteHelp')}</p>
      {error && <ErrorText role="alert">{error}</ErrorText>}
      {conflict && onReload && (
        <Button variant="secondary" disabled={pending} onClick={() => void run(true)}>
          {t('editor.reloadGarden')}
        </Button>
      )}
      <Button variant="danger" disabled={pending || conflict} onClick={() => void run()}>
        {pending ? t('editor.deleting') : t('editor.deleteGarden')}
      </Button>
      <Button variant="secondary" disabled={pending} onClick={onCancel}>
        {t('editor.keepGarden')}
      </Button>
    </div>
  );
  return inline ? (
    confirmation
  ) : (
    <Sheet title={title} dismissible={!pending} onClose={onCancel}>
      {confirmation}
    </Sheet>
  );
}
