import { useI18n } from '../../shared/i18n/I18nProvider';
import { Button } from '../../shared/ui/Button';
import { Sheet } from '../../shared/ui/Sheet';
import type { useGardenHistory } from './useGardenHistory';

export function DeleteHistoryPrompt({ history }: { history: ReturnType<typeof useGardenHistory> }) {
  const { t } = useI18n();
  if (!history.deleting) return null;
  return <Sheet title={t('history.deleteQuestion')} dismissible={!history.saving} onClose={() => history.setDeleting(null)}>
    <div className="space-y-4">
      <p>{t('history.deleteNamed', { title: history.deleting.event.title, date: history.deleting.event.date })}</p>
      <p className="text-sm text-stone-600 dark:text-stone-400">{t('history.deleteHelp')}</p>
      {history.error && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{history.error}</p>}
      <Button variant="danger" disabled={history.saving} onClick={() => void history.removeHistoryEntry()}>{history.saving ? t('editor.deleting') : t('history.delete')}</Button>
      <Button variant="secondary" disabled={history.saving} onClick={() => history.setDeleting(null)}>{t('editor.cancel')}</Button>
    </div>
  </Sheet>;
}
