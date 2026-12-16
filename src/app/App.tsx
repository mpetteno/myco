import type { QueryClient } from '@tanstack/react-query';

import { AuthScreen } from '@/features/account/components/AuthScreen';
import { AuthShell } from '@/features/account/components/AuthShell';
import { PasswordChangeScreen } from '@/features/account/components/PasswordChangeScreen';
import { UserLanguageProvider } from '@/features/account/components/UserLanguageProvider';
import { useRetrySession, useSession } from '@/shared/account/SessionProvider';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';

import { AccountQueries } from './AccountQueries';
import { createQueryClient } from './queryClient';
import { GardensWorkspace } from './shell/GardensWorkspace';

/** `createClient` makes the store of loaded data of each signed-in person; a test passes its own. */
export function App({ createClient = createQueryClient }: { createClient?: () => QueryClient }) {
  const { t } = useI18n();
  const session = useSession();
  const retry = useRetrySession();
  if (session === 'loading')
    return (
      <AuthShell title={t('auth.welcome')}>
        <Hint size="sm" role="status">
          {t('auth.checkingSession')}
        </Hint>
      </AuthShell>
    );
  if (session === 'failed')
    return (
      <AuthShell title={t('auth.sessionFailed')}>
        <ErrorText role="alert">{t('auth.sessionUnavailable')}</ErrorText>
        <Button type="button" onClick={retry}>
          {t('translation.retry')}
        </Button>
      </AuthShell>
    );
  // Before the workspace nothing is loaded: the store is there for the saves of these two screens.
  if (session === 'signed-out' || session.user.mustChangePassword)
    return (
      <AccountQueries key="nobody" createClient={createClient}>
        {session === 'signed-out' ? <AuthScreen /> : <PasswordChangeScreen email={session.user.email} />}
      </AccountQueries>
    );
  const { user } = session;
  return (
    <AccountQueries key={user.id} createClient={createClient}>
      <UserLanguageProvider key={user.id}>
        <GardensWorkspace />
      </UserLanguageProvider>
    </AccountQueries>
  );
}
