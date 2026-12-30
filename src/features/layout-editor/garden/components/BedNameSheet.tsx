import { useState } from 'react';

import { MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import type { Bed } from '@/domain/layout/bed';
import { useBedRename } from '@/features/layout-editor/garden/hooks/useBedRename';
import type { SaveBedName } from '@/features/layout-editor/garden/types/bedNames';
import { renameTo } from '@/features/layout-editor/garden/utils/bedNaming';
import { errorText } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { focusFirstInvalid } from '@/shared/ui/focusFirstInvalid';
import { Hint } from '@/shared/ui/Hint';
import { Sheet } from '@/shared/ui/Sheet';
import { TextField } from '@/shared/ui/TextField';

type Props = {
  bed: Pick<Bed, 'id' | 'name'>;
  /** Where the new name goes. */
  help: string;
  onSave: SaveBedName;
  /** Reads the garden again, once someone else has changed it. */
  onReload: () => void;
  onClose: () => void;
};

/** The dialog with a bed's name, which closes once the new one is saved. */
export function BedNameSheet({ bed, help, onSave, onReload, onClose }: Props) {
  const { t } = useI18n();
  const [name, setName] = useState(bed.name);
  // The last save was refused before it was sent: the name is empty.
  const [refused, setRefused] = useState(false);
  const rename = useBedRename(onSave);
  const { pending, failure } = rename;
  const form = useFormLeave({ dirty: name !== bed.name, pending, submit: save, discard: () => setName(bed.name) });

  async function save() {
    const next = name.trim();
    setRefused(!next);
    if (!next) {
      focusFirstInvalid(form.current);
      return false;
    }
    const saved = await rename.save(renameTo(bed, next));
    if (saved) onClose();
    return saved;
  }

  return (
    <Sheet title={t('editor.renameBed')} dismissible={!pending} onClose={onClose}>
      <form
        ref={form}
        noValidate
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <TextField
          id="recorded-bed-name"
          label={t('editor.name')}
          required
          maxLength={MAX_NAME_LENGTH}
          value={name}
          disabled={pending}
          error={refused ? t('editor.bedNameInvalid') : undefined}
          onChange={(event) => setName(event.target.value)}
        />
        <Hint size="sm">{help}</Hint>
        {failure && <ErrorText role="alert">{errorText(failure, t)}</ErrorText>}
        {rename.conflict ? (
          <Button
            type="button"
            onClick={() => {
              onClose();
              onReload();
            }}
          >
            {t('common.reload')}
          </Button>
        ) : (
          <Button busy={pending} busyLabel={t('common.saving')}>
            {t('workspace.saveName')}
          </Button>
        )}
      </form>
    </Sheet>
  );
}
