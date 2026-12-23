import type { QueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';

import { AuthScreen } from '@/features/account/components/AuthScreen';
import { CardScreen } from '@/features/account/components/CardScreen';
import { PasswordChangeScreen } from '@/features/account/components/PasswordChangeScreen';
import { UserLanguageProvider } from '@/features/account/components/UserLanguageProvider';
import { writeActiveGarden } from '@/features/gardens/utils/workspaceSession';
import { useRetrySession, useSession } from '@/shared/account/SessionProvider';
import type { Session } from '@/shared/account/sessionStore';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useAddress } from '@/shared/navigation/AddressProvider';
import { WorkspaceNavigationProvider } from '@/shared/navigation/WorkspaceNavigationProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';

import { AccountQueries } from './AccountQueries';
import { createQueryClient } from './queryClient';
import { AppShell } from './shell/AppShell';

// People get their account from the owner; only a build that says so lets them make one.
const signUpOpen = import.meta.env.VITE_SIGN_UP === 'open';

/** `createClient` makes the store of loaded data of each signed-in person; a test passes its own. */
export function App({ createClient = createQueryClient }: { createClient?: () => QueryClient }) {
  const { t } = useI18n();
  const session = useSession();
  const retry = useRetrySession();
  useStartAfterSignOut(session);
  if (session === 'loading')
    return beforeWorkspace(
      createClient,
      <CardScreen title={t('auth.welcome')}>
        <Hint size="sm" role="status">
          {t('auth.checkingSession')}
        </Hint>
      </CardScreen>,
    );
  if (session === 'failed')
    return beforeWorkspace(
      createClient,
      <CardScreen title={t('auth.sessionFailed')}>
        <ErrorText role="alert">{t('auth.sessionUnavailable')}</ErrorText>
        <Button type="button" onClick={retry}>
          {t('common.retry')}
        </Button>
      </CardScreen>,
    );
  if (session === 'signed-out' || session.user.mustChangePassword)
    return beforeWorkspace(
      createClient,
      session === 'signed-out' ? (
        <AuthScreen signUp={signUpOpen} />
      ) : (
        <PasswordChangeScreen email={session.user.email} />
      ),
      session === 'signed-out' ? 'auth.backToSignin' : undefined,
    );
  const { user } = session;
  return (
    <AccountQueries key={user.id} createClient={createClient}>
      <UserLanguageProvider key={user.id}>
        <AppShell />
      </UserLanguageProvider>
    </AccountQueries>
  );
}

// The pages before the workspace go nowhere; their sheets and Help work as the workspace's.
// Nothing is loaded there: the store is for the saves, the leave prompt's included, and one
// store stays from the session check to the sign-in.
function beforeWorkspace(createClient: () => QueryClient, page: ReactNode, helpBack?: TranslationKey) {
  return (
    <AccountQueries key="nobody" createClient={createClient}>
      <WorkspaceNavigationProvider destination={null} helpBack={helpBack}>
        {page}
      </WorkspaceNavigationProvider>
    </AccountQueries>
  );
}

// Signing out puts the address back to the start and forgets the garden the tab had open, so
// the next person to sign in on this tab does not land where this one was. A person who opens
// a link while signed out keeps it: only a sign-out moves the address.
function useStartAfterSignOut(session: Session) {
  const { navigate } = useAddress();
  const signedIn = useRef<string>(undefined);
  useEffect(() => {
    if (typeof session === 'object') signedIn.current = session.user.id;
    else if (session === 'signed-out' && signedIn.current !== undefined) {
      writeActiveGarden(signedIn.current, null);
      signedIn.current = undefined;
      navigate({ screen: 'start' }, 'replace');
    }
  }, [session, navigate]);
}
