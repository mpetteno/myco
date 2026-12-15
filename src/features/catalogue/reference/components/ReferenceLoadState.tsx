import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

type Props = {
  /** Why the load failed; empty while it runs. */
  error: string;
  retryLabel: string;
  onRetry: () => void;
};

export function ReferenceLoadState({ error, retryLabel, onRetry }: Props) {
  const { t } = useI18n();
  return (
    <div className="space-y-3">
      <p role={error ? 'alert' : 'status'}>{error || t('catalogue.loadingReference')}</p>
      {error && <Button onClick={onRetry}>{retryLabel}</Button>}
    </div>
  );
}
