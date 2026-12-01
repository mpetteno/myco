import { useI18n } from '../../shared/i18n/I18nProvider';
import { useRef, useState } from 'react';
import { Sheet } from '../../shared/ui/Sheet';
import { Button } from '../../shared/ui/Button';
import { gardenStorageError } from './gardenErrors';

export function DeleteGardenDialog({ name, onDelete, onReload, onCancel }: { name: string; onDelete: () => Promise<void>; onReload?: () => Promise<void>; onCancel: () => void }) {
  const { t } = useI18n();
  const busy = useRef(false);
  const [pending, setPending] = useState(false), [error, setError] = useState(''), [conflict, setConflict] = useState(false);
  async function run(reload = false) {
    if (busy.current) return;
    busy.current = true; setPending(true); setError('');
    try { if (reload) await onReload?.(); else await onDelete(); }
    catch (problem) { const failure = gardenStorageError(problem); setError(failure.translationKey ? t(failure.translationKey) : failure.message); setConflict(failure.conflict); }
    finally { busy.current = false; setPending(false); }
  }
  return <Sheet title={t('editor.deleteNamed', { name })} dismissible={!pending} onClose={onCancel}>
    <div className="space-y-4">
      <p className="text-sm">{t('editor.deleteHelp')}</p>
      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{error}</p>}
      {conflict && onReload && <Button variant="secondary" disabled={pending} onClick={() => void run(true)}>{t('editor.reloadGarden')}</Button>}
      <Button variant="danger" disabled={pending || conflict} onClick={() => void run()}>{pending ? t('editor.deleting') : t('editor.deleteGarden')}</Button>
      <Button variant="secondary" disabled={pending} onClick={onCancel}>{t('editor.keepGarden')}</Button>
    </div>
  </Sheet>;
}
