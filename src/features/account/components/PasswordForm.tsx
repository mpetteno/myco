import { useState } from 'react';
import type { FormEvent } from 'react';

import type { NewPassword } from '@/features/account/types/newPassword';
import { errorText } from '@/shared/errors/dataError';
import type { DataError } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { TextField } from '@/shared/ui/TextField';

import { NewPasswordFields } from './NewPasswordFields';

type Props = {
  /** Whether the current password is asked for too. */
  asksCurrent?: boolean;
  /** The new password is being saved. */
  pending: boolean;
  /** Something else runs beside the form, which waits for it. */
  disabled?: boolean;
  /** Why the last thing that ran failed. */
  failure: DataError | undefined;
  /** The form is sent: what failed before is forgotten. */
  onStart: () => void;
  onSave: (password: NewPassword) => void;
};

/** The choice of a new password, typed twice, sent only when the two are the same. */
export function PasswordForm({ asksCurrent = false, pending, disabled = false, failure, onStart, onSave }: Props) {
  const { t } = useI18n();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [mismatch, setMismatch] = useState(false);
  const waiting = pending || disabled;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (waiting) return;
    onStart();
    const differs = next !== confirmation;
    setMismatch(differs);
    if (!differs) onSave({ current, next });
  }

  return (
    <form onSubmit={submit} aria-busy={pending} className="space-y-4">
      {asksCurrent && (
        <TextField
          id="auth-current-password"
          label={t('account.currentPassword')}
          type="password"
          autoComplete="current-password"
          required
          disabled={waiting}
          aria-describedby="auth-error"
          value={current}
          onChange={(event) => setCurrent(event.target.value)}
        />
      )}
      <NewPasswordFields
        id="auth-new-password"
        label={t('auth.newPassword')}
        password={next}
        confirmation={confirmation}
        disabled={waiting}
        onPassword={setNext}
        onConfirmation={setConfirmation}
      />
      <ErrorText id="auth-error" role="alert">
        {failure ? errorText(failure, t) : mismatch && t('auth.passwordMismatch')}
      </ErrorText>
      <Button type="submit" busy={pending} busyLabel={t('auth.wait')} disabled={waiting}>
        {t('auth.savePassword')}
      </Button>
    </form>
  );
}
