/*
 * The Refresh of a catalogue section: it reads the whole catalogue again, says so while it
 * reads and says why when a read failed. What the section shows stays meanwhile.
 * See docs/architecture.md, "Loaded data".
 */

import type { CatalogueRefreshState } from '@/features/catalogue/hooks/useCatalogueSection';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { StatusText } from '@/shared/ui/StatusText';

export function CatalogueRefresh({ refresh }: { readonly refresh: CatalogueRefreshState }) {
  const { t } = useI18n();
  return (
    <div className="space-y-2">
      <StatusText alert>{refresh.error}</StatusText>
      <Button variant="secondary" onClick={refresh.run} busy={refresh.running} busyLabel={t('catalogue.refreshing')}>
        {t('catalogue.refresh')}
      </Button>
    </div>
  );
}
