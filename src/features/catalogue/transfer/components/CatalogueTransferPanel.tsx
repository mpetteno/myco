import { useId, useState } from 'react';

import { useCatalogueExport } from '@/features/catalogue/transfer/hooks/useCatalogueExport';
import { useCatalogueFileImport } from '@/features/catalogue/transfer/hooks/useCatalogueFileImport';
import { errorText } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { StatusText } from '@/shared/ui/StatusText';

import { CatalogueImportControls } from './CatalogueImportControls';

/** Administrator tools to copy the catalogue from production into local or dev. */
export function CatalogueTransferPanel({ onImported }: { onImported: () => void }) {
  const { t } = useI18n();
  const exporting = useCatalogueExport();
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  // The line says what happened last: what a chosen or imported file says replaces an export's failure.
  function importSaid(text: string) {
    exporting.clear();
    setError(text);
  }
  const fileImport = useCatalogueFileImport({ onStatus: setStatus, onError: importSaid, onImported });
  const exportHeading = useId();
  const importHeading = useId();
  async function download() {
    setError('');
    setStatus('');
    const file = await exporting.download();
    if (file) setStatus(t('catalogueTransfer.exported', { file }));
  }

  return (
    <div className="space-y-6">
      <section aria-labelledby={exportHeading} className="space-y-3">
        <h3 id={exportHeading} className="font-semibold">
          {t('catalogueTransfer.exportTitle')}
        </h3>
        <Hint size="sm">{t('catalogueTransfer.exportHelp')}</Hint>
        <Button
          type="button"
          width="auto"
          busy={exporting.pending}
          busyLabel={t('catalogueTransfer.exporting')}
          onClick={() => void download()}
        >
          {t('catalogueTransfer.export')}
        </Button>
      </section>
      <section aria-labelledby={importHeading} className="space-y-3">
        <h3 id={importHeading} className="font-semibold">
          {t('catalogueTransfer.importTitle')}
        </h3>
        <CatalogueImportControls fileImport={fileImport} help={t('catalogueTransfer.importHelp')} />
      </section>
      <StatusText>{status}</StatusText>
      <ErrorText role="alert">{exporting.failure ? errorText(exporting.failure, t) : error}</ErrorText>
    </div>
  );
}
