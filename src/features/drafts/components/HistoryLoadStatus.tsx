import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { StatusText } from '@/shared/ui/StatusText';

export function HistoryLoadStatus({
  error,
  loading,
  disabled,
  retry,
}: {
  error?: string;
  /** What the list says while it is read; nothing once it was. */
  loading?: string;
  disabled?: boolean;
  retry: () => void;
}) {
  const { t } = useI18n();
  if (error)
    return (
      <div className="space-y-2">
        <StatusText alert>{error}</StatusText>
        <Button variant="secondary" disabled={disabled} onClick={retry}>
          {t('common.retry')}
        </Button>
      </div>
    );
  return loading ? <StatusText>{loading}</StatusText> : null;
}
