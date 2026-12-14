import { useState } from 'react';
import type { FormEvent } from 'react';

import { MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { TextField } from '@/shared/ui/TextField';

export function GardenNameForm({ name: initial, onSave }: { name: string; onSave: (name: string) => string | null }) {
  const { t } = useI18n();
  const [name, setName] = useState(initial);
  const [error, setError] = useState('');
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(onSave(name) ?? '');
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <TextField
        id="garden-name"
        label={t('editor.gardenName')}
        value={name}
        maxLength={MAX_NAME_LENGTH}
        required
        onChange={(event) => setName(event.target.value)}
      />
      <ErrorText role="alert">{error}</ErrorText>
      <Button type="submit">{t('editor.saveName')}</Button>
    </form>
  );
}
