import { useRef, useState } from 'react';
import type { FormEvent } from 'react';

import { authErrorMessage } from '@/features/account/api/authErrors';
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
  // The React Compiler cannot compile this: a `try` with `finally`.
  'use no memo';
  const { t } = useI18n();
  const auth = useAuthService();
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const submitting = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    setError('');
    if (password !== confirmation) {
      setError(t('auth.passwordMismatch'));
      return;
    }
    submitting.current = true;
    setPending(true);
    try {
      await auth.changePassword(password);
    } catch (problem) {
      setError(authErrorMessage(problem, t));
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  async function signOut() {
    setError('');
    try {
      await auth.signOut();
    } catch (problem) {
      setError(authErrorMessage(problem, t));
    }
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
        <Button type="submit" disabled={pending}>
          {pending ? t('auth.wait') : t('auth.savePassword')}
        </Button>
      </form>
      <Button type="button" variant="secondary" disabled={pending} onClick={() => void signOut()}>
        {t('language.signOut')}
      </Button>
    </AuthShell>
  );
}
