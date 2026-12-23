import { useSave } from '@/shared/hooks/useSave';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Hint } from '@/shared/ui/Hint';

import { useAuthService } from './AuthServiceProvider';
import { CardScreen } from './CardScreen';
import { PasswordForm } from './PasswordForm';

/**
 * Shown instead of the workspace while the account still has a temporary password.
 * Saving clears the flag; the session update then opens the app.
 */
export function PasswordChangeScreen({ email }: { email: string | null }) {
  const { t } = useI18n();
  const auth = useAuthService();
  const change = useSave<string, unknown>({ name: 'password change', save: (next) => auth.changePassword(next) });
  const signOut = useSave<void, void>({ name: 'sign out', save: () => auth.signOut() });

  // Each forgets the failure of the other when it starts, so the last thing that failed shows.
  function startAgain() {
    change.clear();
    signOut.clear();
  }

  function leave() {
    startAgain();
    void signOut.run();
  }

  return (
    <CardScreen title={t('auth.changeHeading')}>
      <Hint size="sm" className="leading-relaxed">
        {t('auth.changeHelp')}
      </Hint>
      {email && <p className="text-sm font-medium break-all">{email}</p>}
      <PasswordForm
        pending={change.pending}
        disabled={signOut.pending}
        failure={change.failure ?? signOut.failure}
        onStart={startAgain}
        onSave={({ next }) => void change.run(next)}
      />
      <Button type="button" variant="secondary" disabled={change.pending || signOut.pending} onClick={leave}>
        {t('account.signOut')}
      </Button>
    </CardScreen>
  );
}
