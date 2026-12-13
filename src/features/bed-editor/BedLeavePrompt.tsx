import { useI18n } from '../../shared/i18n/I18nProvider';
import { Button } from '../../shared/ui/Button';

type BedLeavePromptProps = { onDiscard: () => void; onCancel: () => void };

export function BedLeavePrompt({ onDiscard, onCancel }: BedLeavePromptProps) {
  const { t } = useI18n();
  return (
    <section
      aria-label={t('editor.unappliedChanges')}
      className="shrink-0 space-y-2 border-b border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-900 dark:bg-amber-950"
    >
      <p>{t('editor.leaveHelp')}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <Button variant="secondary" onClick={onDiscard}>
          {t('editor.discardReturn')}
        </Button>
        <Button variant="secondary" onClick={onCancel}>
          {t('editor.keepEditing')}
        </Button>
      </div>
    </section>
  );
}
