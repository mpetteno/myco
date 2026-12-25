import { useState } from 'react';

import type { Bed } from '@/domain/layout/bed';
import type { SaveBedName } from '@/features/actual-state/types/actualStatePage';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

import { BedNameSheet } from './BedNameSheet';

type Props = {
  bed: Pick<Bed, 'id' | 'name'>;
  /** Absent while the bed cannot be renamed: the button waits. */
  onSave: SaveBedName | undefined;
  /** Reads the garden again, once someone else has changed it. */
  onReload: () => void;
  disabled?: boolean;
};

/** The button that renames a recorded bed, and its dialog. */
export function RenameBed({ bed, onSave, onReload, disabled }: Props) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="secondary" disabled={disabled || !onSave} onClick={() => setOpen(true)}>
        {t('editor.renameBed')}
      </Button>
      {open && onSave && <BedNameSheet bed={bed} onSave={onSave} onReload={onReload} onClose={() => setOpen(false)} />}
    </>
  );
}
