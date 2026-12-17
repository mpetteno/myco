import { useId, useState } from 'react';

import { catalogueFileName } from '@/domain/catalogue/catalogueTransfer';
import { exportCatalogue } from '@/features/catalogue/transfer/api/catalogueTransferRepository';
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
  // The React Compiler cannot compile this: a `try` with `finally`.
  'use no memo';
  const { t } = useI18n();
  const [exporting, setExporting] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const fileImport = useCatalogueFileImport({ onStatus: setStatus, onError: setError, onImported });
  const exportHeading = useId();
  const importHeading = useId();
  const message = (problem: unknown) => errorText(problem, t);
  async function download() {
    setExporting(true);
    setError('');
    setStatus('');
    try {
      const data = await exportCatalogue();
      const file = catalogueFileName(data.exportedAt);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      link.download = file;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 0);
      setStatus(t('catalogueTransfer.exported', { file }));
    } catch (problem) {
      setError(message(problem));
    } finally {
      setExporting(false);
    }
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
          busy={exporting}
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
      <ErrorText role="alert">{error}</ErrorText>
    </div>
  );
}
