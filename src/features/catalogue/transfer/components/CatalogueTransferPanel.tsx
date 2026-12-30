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

/** Administrator tools to copy the catalogue from one database to another: export anywhere, import where it is turned on. */
export function CatalogueTransferPanel({ onImported }: { onImported: () => void }) {
  const { t } = useI18n();
  const exporting = useCatalogueExport();
  // The name of the file the last export wrote, until a file is chosen or exported again.
  const [exported, setExported] = useState<string>();
  // The lines say what happened last: choosing a file takes away what an export said, and an export what a file said.
  const fileImport = useCatalogueFileImport({
    onChoose: () => {
      exporting.clear();
      setExported(undefined);
    },
    onImported,
  });
  const exportHeading = useId();
  const importHeading = useId();
  async function download() {
    fileImport.clear();
    setExported(undefined);
    setExported(await exporting.download());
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
      <StatusText>{exported ? t('catalogueTransfer.exported', { file: exported }) : fileImport.status}</StatusText>
      <ErrorText role="alert">{exporting.failure ? errorText(exporting.failure, t) : fileImport.error}</ErrorText>
    </div>
  );
}
