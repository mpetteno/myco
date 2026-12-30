import { useState } from 'react';
import type { FormEvent } from 'react';

import { useCredentials } from '@/features/account/hooks/useCredentials';
import { errorText } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { appStart } from '@/shared/navigation/addressStore';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { SuccessText } from '@/shared/ui/SuccessText';
import { TextField } from '@/shared/ui/TextField';

import { useAuthService } from './AuthServiceProvider';
import { CardScreen } from './CardScreen';
import { NewPasswordFields } from './NewPasswordFields';

// The submit button's label in each mode, while nothing is pending.
const submitLabels = { signin: 'auth.signin', signup: 'auth.signup' } as const satisfies Record<
  AuthMode,
  TranslationKey
>;

const authModes = ['signin', 'signup'] as const;
type AuthMode = (typeof authModes)[number];

/** The sign-in form. `signUp` offers the form for a new account too. */
export function AuthScreen({ signUp }: { signUp: boolean }) {
  const { t } = useI18n();
  const auth = useAuthService();
  const credentials = useCredentials();
  const [mode, setMode] = useState<AuthMode>('signin');
  const [mismatch, setMismatch] = useState(false);
  // Whether a sign-up asked for the address to be confirmed, which the page then says.
  const [confirming, setConfirming] = useState(false);
  const { email, password, confirmation } = credentials;
  const signingUp = mode === 'signup';
  // Signs in, or signs up and answers whether the address must be confirmed first.
  const access = useSave<AuthMode, boolean>({
    name: 'sign in',
    save: async (asked) => {
      if (asked === 'signin') {
        await auth.signIn(email.trim(), password);
        return false;
      }
      return (await auth.signUp(email.trim(), password, appStart())).needsConfirmation;
    },
  });
  const { pending } = access;
  const error = mismatch ? t('auth.passwordMismatch') : access.failure && errorText(access.failure, t);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setConfirming(false);
    const differs = signingUp && password !== confirmation;
    setMismatch(differs);
    if (differs) return;
    const outcome = await access.run(mode);
    if (outcome.status === 'saved' && outcome.result) {
      setMode('signin');
      credentials.clearPasswords();
      setConfirming(true);
    }
  }

  function switchMode() {
    setMode(signingUp ? 'signin' : 'signup');
    credentials.clearPasswords();
    setMismatch(false);
    access.clear();
    setConfirming(false);
  }

  return (
    <CardScreen
      title={signingUp ? t('auth.signupHeading') : t('auth.signinHeading')}
      back={signingUp ? { label: t('auth.backToSignin'), onClick: switchMode, disabled: pending } : undefined}
    >
      <SuccessText role="status">{confirming && t('auth.confirmEmail')}</SuccessText>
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
          onChange={(event) => credentials.typeEmail(event.target.value)}
        />
        {signingUp ? (
          <NewPasswordFields
            id="auth-password"
            label={t('auth.password')}
            password={password}
            confirmation={confirmation}
            disabled={pending}
            onPassword={credentials.typePassword}
            onConfirmation={credentials.typeConfirmation}
          />
        ) : (
          <TextField
            id="auth-password"
            label={t('auth.password')}
            type="password"
            required
            disabled={pending}
            autoComplete="current-password"
            aria-describedby="auth-error"
            value={password}
            onChange={(event) => credentials.typePassword(event.target.value)}
          />
        )}
        <ErrorText id="auth-error" role="alert">
          {error}
        </ErrorText>
        <Button type="submit" busy={pending} busyLabel={t('auth.wait')}>
          {t(submitLabels[mode])}
        </Button>
      </form>
      {!signingUp && <Hint size="sm">{t('auth.forgotPassword')}</Hint>}
      {signUp && (
        <Button type="button" variant="secondary" disabled={pending} onClick={switchMode}>
          {signingUp ? t('auth.switchToSignin') : t('auth.switchToSignup')}
        </Button>
      )}
    </CardScreen>
  );
}
