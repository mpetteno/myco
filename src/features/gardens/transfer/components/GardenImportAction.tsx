import { useRef } from 'react';

import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { useGardenImport } from '@/features/gardens/transfer/hooks/useGardenImport';
import { errorText } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';

import { GardenImportDialog } from './GardenImportDialog';

type Props = {
  disabled?: boolean;
  /** Opens the garden the import made. */
  onImported: (garden: SavedGarden) => void;
};

/** The button that chooses a garden's file, why a file was refused, and the confirmation before it makes a garden. */
export function GardenImportAction({ disabled, onImported }: Props) {
  const { t } = useI18n();
  const fileInput = useRef<HTMLInputElement>(null);
  const { reading, checked, failure, choose, confirm, cancel } = useGardenImport(onImported);
  return (
    <>
      <input
        ref={fileInput}
        hidden
        type="file"
        accept="application/json,.json"
        aria-label={t('gardenTransfer.import')}
        onChange={(event) => {
          const file = event.target.files?.[0];
          // The same file chosen again is read again.
          event.target.value = '';
          void choose(file);
        }}
      />
      <Button
        variant="secondary"
        disabled={disabled}
        busy={reading}
        busyLabel={t('gardenTransfer.reading')}
        onClick={() => fileInput.current?.click()}
      >
        {t('gardenTransfer.import')}
      </Button>
      {failure && <ErrorText role="alert">{errorText(failure, t)}</ErrorText>}
      {checked && <GardenImportDialog checked={checked} onConfirm={confirm} onCancel={cancel} />}
    </>
  );
}
