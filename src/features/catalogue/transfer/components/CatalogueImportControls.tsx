import { useRef } from 'react';

import type { CatalogueFileImport } from '@/features/catalogue/transfer/hooks/useCatalogueFileImport';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Hint } from '@/shared/ui/Hint';

import { CatalogueImportDialog } from './CatalogueImportDialog';

type Props = {
  fileImport: CatalogueFileImport;
  /** What the import is for, shown above the button where the environment accepts one. */
  help: string;
};

/** The button that chooses a catalogue export, and the confirmation before it replaces the catalogue. */
export function CatalogueImportControls({ fileImport, help }: Props) {
  const { t } = useI18n();
  const fileInput = useRef<HTMLInputElement>(null);
  const { state, summary } = fileImport;
  return (
    <>
      {state === 'off' && <Hint size="sm">{t('catalogueTransfer.importOff')}</Hint>}
      {state === 'used' && <Hint size="sm">{t('catalogueTransfer.importUsed')}</Hint>}
      {state === 'on' && (
        <>
          <Hint size="sm">{help}</Hint>
          <input
            ref={fileInput}
            hidden
            type="file"
            accept="application/json,.json"
            aria-label={t('catalogueTransfer.choose')}
            onChange={(event) => {
              const file = event.target.files?.[0];
              // The same file chosen again is read again.
              event.target.value = '';
              void fileImport.choose(file);
            }}
          />
          <Button type="button" variant="secondary" width="auto" onClick={() => fileInput.current?.click()}>
            {t('catalogueTransfer.choose')}
          </Button>
        </>
      )}
      {summary && (
        <CatalogueImportDialog summary={summary} onConfirm={fileImport.confirm} onCancel={fileImport.cancel} />
      )}
    </>
  );
}
