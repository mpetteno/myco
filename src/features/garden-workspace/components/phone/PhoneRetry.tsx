import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { StatusText } from '@/shared/ui/StatusText';

type Props = {
  message: TranslationKey;
  disabled?: boolean;
  onRetry: () => void;
};

/** What failed to load on a phone screen, with Try again. */
export function PhoneRetry({ message, disabled = false, onRetry }: Props) {
  const { t } = useI18n();
  return (
    <div className="space-y-2">
      <StatusText alert>{t(message)}</StatusText>
      <Button variant="secondary" disabled={disabled} onClick={onRetry}>
        {t('common.retry')}
      </Button>
    </div>
  );
}
