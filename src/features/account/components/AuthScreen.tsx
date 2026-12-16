import { useRef, useState } from 'react';
import type { FormEvent } from 'react';

import { authErrorMessage } from '@/features/account/api/authErrors';
import { useCredentials } from '@/features/account/hooks/useCredentials';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { TextField } from '@/shared/ui/TextField';

import { useAuthService } from './AuthServiceProvider';
import { AuthShell } from './AuthShell';

// The submit button's label in each mode, while nothing is pending.
const submitLabels = { signin: 'auth.signin', signup: 'auth.signup' } as const satisfies Record<
  AuthMode,
  TranslationKey
>;

type AuthMode = 'signin' | 'signup';

export function AuthScreen() {
  // The React Compiler cannot compile this: a `try` with `finally`.
  'use no memo';
  const { t } = useI18n();
  const auth = useAuthService();
  const credentials = useCredentials();
  const [mode, setMode] = useState<AuthMode>('signin');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const submitting = useRef(false);
  const { email, password, confirmation } = credentials;
  const signingUp = mode === 'signup';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    setError('');
    setNotice('');
    if (signingUp && password !== confirmation) {
      setError(t('auth.passwordMismatch'));
      return;
    }
    submitting.current = true;
    setPending(true);
    try {
      if (signingUp) {
        const result = await auth.signUp(
          email.trim(),
          password,
          new URL(window.location.pathname, window.location.origin).href,
        );
        if (result.needsConfirmation) {
          setMode('signin');
          credentials.clearPasswords();
          setNotice(t('auth.confirmEmail'));
        }
      } else {
        await auth.signIn(email.trim(), password);
      }
    } catch (problem) {
      setError(authErrorMessage(problem, t));
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  function switchMode() {
    setMode(signingUp ? 'signin' : 'signup');
    credentials.clearPasswords();
    setError('');
    setNotice('');
  }

  return (
    <AuthShell
      title={signingUp ? t('auth.signupHeading') : t('auth.signinHeading')}
      back={signingUp ? { label: t('auth.backToSignin'), onClick: switchMode, disabled: pending } : undefined}
    >
      <p role="status" className="text-sm leading-relaxed text-green-800 empty:hidden dark:text-green-300">
        {notice}
      </p>
      <form onSubmit={submit} aria-busy={pending} className="space-y-4">
        <TextField
          id="auth-email"
          label={t('auth.email')}
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          disabled={pending}
          aria-describedby="auth-error"
          value={email}
          onChange={(event) => credentials.setEmail(event.target.value)}
        />
        <TextField
          id="auth-password"
          label={t('auth.password')}
          type="password"
          required
          disabled={pending}
          autoComplete={signingUp ? 'new-password' : 'current-password'}
          minLength={signingUp ? 8 : undefined}
          aria-describedby={signingUp ? 'password-help auth-error' : 'auth-error'}
          value={password}
          onChange={(event) => credentials.setPassword(event.target.value)}
        />
        {signingUp && (
          <>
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
              onChange={(event) => credentials.setConfirmation(event.target.value)}
            />
          </>
        )}
        <ErrorText id="auth-error" role="alert">
          {error}
        </ErrorText>
        <Button type="submit" disabled={pending}>
          {pending ? t('auth.wait') : t(submitLabels[mode])}
        </Button>
      </form>
      <Button type="button" variant="secondary" disabled={pending} onClick={switchMode}>
        {signingUp ? t('auth.switchToSignin') : t('auth.switchToSignup')}
      </Button>
    </AuthShell>
  );
}
