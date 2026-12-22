import { useCatalogueAdmin } from '@/features/catalogue/hooks/useCatalogueAdmin';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { StatusText } from '@/shared/ui/StatusText';

/** Once the administrator check failed: why the administrator sections are hidden, and Try again. */
export function AdminCheckAlert() {
  const { t } = useI18n();
  const admin = useCatalogueAdmin();
  if (!admin.failed) return null;
  return (
    <div className="space-y-2">
      <StatusText alert>{t('catalogue.adminCheckFailed')}</StatusText>
      <Button variant="secondary" width="auto" onClick={admin.retry}>
        {t('translation.retry')}
      </Button>
    </div>
  );
}
