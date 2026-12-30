import type { FormEvent } from 'react';

import { MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { Button } from '@/shared/ui/Button';
import { TextField } from '@/shared/ui/TextField';

type Props = {
  /** The name typed, and how it changes. */
  name: string;
  onName: (name: string) => void;
  /** The garden's name now. */
  saved: string;
  pending: boolean;
  /** Saves the typed name and answers whether it was saved. */
  onSave: () => Promise<boolean>;
};

export function GardenNameForm({ name, onName, saved, pending, onSave }: Props) {
  const { t } = useI18n();
  const form = useFormLeave({
    dirty: name !== saved,
    pending,
    submit,
    discard: () => onName(saved),
  });

  function submit(event?: FormEvent<HTMLFormElement>): Promise<boolean> {
    event?.preventDefault();
    return onSave();
  }

  return (
    <form ref={form} className="space-y-3" onSubmit={submit}>
      <TextField
        id="garden-identity-name"
        label={t('workspace.identityName')}
        required
        maxLength={MAX_NAME_LENGTH}
        value={name}
        disabled={pending}
        onChange={(event) => onName(event.target.value)}
      />
      <div data-phone-form-actions>
        <Button busy={pending} busyLabel={t('common.saving')}>
          {t('workspace.saveName')}
        </Button>
      </div>
    </form>
  );
}
