import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

export function HistoryLoad({
  error,
  waiting,
  disabled,
  retry,
}: {
  error?: string;
  waiting: boolean;
  disabled?: boolean;
  retry: () => void;
}) {
  const { t } = useI18n();
  if (error)
    return (
      <div className="space-y-2">
        <p role="alert">{error}</p>
        <Button variant="secondary" disabled={disabled} onClick={retry}>
          {t('translation.retry')}
        </Button>
      </div>
    );
  return waiting ? <p role="status">{t('workspace.readingVersion')}</p> : null;
}
