import type { FormEvent } from 'react';

import { MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { Button } from '@/shared/ui/Button';
import { TextField } from '@/shared/ui/TextField';

/** The name typed in the rename form, and how it changes. */
export type TypedGardenName = { readonly value: string; readonly onChange: (name: string) => void };

type Props = {
  name: TypedGardenName;
  /** The garden's name now. */
  saved: string;
  pending: boolean;
  /** Whether leaving with a changed name asks first: in a sheet it does, in the side panel it does not. */
  guarded: boolean;
  /** Saves the typed name and answers whether it was saved. */
  onSave: () => Promise<boolean>;
};

export function GardenNameForm({ name, saved, pending, guarded, onSave }: Props) {
  const { t } = useI18n();
  const form = useFormLeave({
    dirty: guarded && name.value !== saved,
    pending,
    submit,
    discard: () => name.onChange(saved),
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
        value={name.value}
        disabled={pending}
        onChange={(event) => name.onChange(event.target.value)}
      />
      <div data-phone-form-actions>
        <Button disabled={pending}>{t('catalogue.save')}</Button>
      </div>
    </form>
  );
}
