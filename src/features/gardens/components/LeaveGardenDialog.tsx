import { useRef, useState } from 'react';

import { gardenStorageError, storageErrorText } from '@/shared/errors/gardenErrors';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';

/** Asks an editor to confirm leaving a garden shared with them. A failed leave says so and can be tried again. */
export function LeaveGardenDialog({
  name,
  onLeave,
  onCancel,
  onPending,
}: {
  name: string;
  onLeave: () => Promise<void>;
  onCancel: () => void;
  onPending?: (pending: boolean) => void;
}) {
  // The React Compiler cannot compile this: a `try` with `finally`.
  'use no memo';
  const { t } = useI18n();
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  async function leave() {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    onPending?.(true);
    setError('');
    try {
      await onLeave();
    } catch (problem) {
      setError(storageErrorText(gardenStorageError(problem), t));
    } finally {
      busy.current = false;
      setPending(false);
      onPending?.(false);
    }
  }
  return (
    <div className="space-y-4">
      <h3 className="font-semibold">{t('editor.leaveNamed', { name })}</h3>
      <p className="text-sm">{t('editor.leaveGardenHelp')}</p>
      {error && <ErrorText role="alert">{error}</ErrorText>}
      <Button variant="danger" disabled={pending} onClick={() => void leave()}>
        {pending ? t('editor.leaving') : t('editor.leaveGarden')}
      </Button>
      <Button variant="secondary" disabled={pending} onClick={onCancel}>
        {t('editor.keepGarden')}
      </Button>
    </div>
  );
}
