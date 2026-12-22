import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { StatusText } from '@/shared/ui/StatusText';

export function HistoryLoadStatus({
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
        <StatusText alert>{error}</StatusText>
        <Button variant="secondary" disabled={disabled} onClick={retry}>
          {t('translation.retry')}
        </Button>
      </div>
    );
  return waiting ? <StatusText>{t('workspace.readingVersion')}</StatusText> : null;
}
