import { useState } from 'react';
import type { FormEvent } from 'react';

import { errorText } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { TextField } from '@/shared/ui/TextField';

import { useAuthService } from './AuthServiceProvider';
import { AuthShell } from './AuthShell';

/**
 * Shown instead of the workspace while the account still has a default password.
 * Saving clears the flag; the session update then opens the app.
 */
export function PasswordChangeScreen({ email }: { email: string | null }) {
  const { t } = useI18n();
  const auth = useAuthService();
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [mismatch, setMismatch] = useState(false);
  const change = useSave<string, unknown>({ name: 'password change', save: (next) => auth.changePassword(next) });
  const signOut = useSave<void, void>({ name: 'sign out', save: () => auth.signOut() });
  const pending = change.pending || signOut.pending;
  // The last thing that failed: a save clears the failure of the other when it starts.
  const failure = change.failure ?? signOut.failure;
  const error = mismatch ? t('auth.passwordMismatch') : failure && errorText(failure, t);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    signOut.clear();
    const differs = password !== confirmation;
    setMismatch(differs);
    if (!differs) void change.run(password);
  }

  function leave() {
    setMismatch(false);
    change.clear();
    void signOut.run();
  }

  return (
    <AuthShell title={t('auth.changeHeading')}>
      <Hint size="sm" className="leading-relaxed">
        {t('auth.changeHelp')}
      </Hint>
      {email && <p className="text-sm font-medium break-all">{email}</p>}
      <form onSubmit={submit} aria-busy={pending} className="space-y-4">
        <TextField
          id="auth-new-password"
          label={t('auth.newPassword')}
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
          disabled={pending}
          aria-describedby="password-help auth-error"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <Hint id="password-help">{t('auth.passwordHint')}</Hint>
        <TextField
          id="auth-confirmation"
          label={t('auth.confirmPassword')}
          type="password"
          autoComplete="new-password"
          required
          disabled={pending}
          aria-describedby="auth-error"
          value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
        />
        <ErrorText id="auth-error" role="alert">
          {error}
        </ErrorText>
        <Button type="submit" busy={change.pending} busyLabel={t('auth.wait')} disabled={pending}>
          {t('auth.savePassword')}
        </Button>
      </form>
      <Button type="button" variant="secondary" disabled={pending} onClick={leave}>
        {t('language.signOut')}
      </Button>
    </AuthShell>
  );
}
