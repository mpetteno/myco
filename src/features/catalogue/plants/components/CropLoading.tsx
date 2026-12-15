import { CatalogueBack } from '@/features/catalogue/components/CatalogueBack';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

type Props = {
  error: string;
  onBack: () => void;
  /** Left out when trying again cannot help, as for an entry that was removed. */
  onRetry?: () => void;
};

/** The crop editor while it loads, or why it could not. */
export function CropLoading({ error, onBack, onRetry }: Props) {
  const { t } = useI18n();
  return (
    <div className="space-y-3">
      <p role={error ? 'alert' : 'status'}>{error || t('catalogue.loadingReference')}</p>
      <CatalogueBack onBack={onBack} />
      {error && onRetry && <Button onClick={onRetry}>{t('catalogue.refresh')}</Button>}
    </div>
  );
}
