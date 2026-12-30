/*
 * Gives the screens under it the account service and the session it reports. The app mounts it
 * once, around everything, with the Supabase service src/main.tsx picks; a test passes its own.
 */

import { createContext, useContext, useMemo } from 'react';
import type { ReactNode } from 'react';

import type { AuthPort } from '@/features/account/types/authPort';
import { SessionProvider } from '@/shared/account/SessionProvider';
import { createSessionStore } from '@/shared/account/sessionStore';

const AuthServiceContext = createContext<AuthPort | null>(null);

/** The screens under it sign in, out and change the account through `service`. */
export function AuthServiceProvider({ service, children }: { service: AuthPort; children: ReactNode }) {
  // Kept by hand: one session store for the account service, which it observes while a screen reads
  // the session; a new store would start observing it again.
  const session = useMemo(
    () => createSessionStore((onSession, onError) => service.observeSession(onSession, onError)),
    [service],
  );
  return (
    <AuthServiceContext value={service}>
      <SessionProvider store={session}>{children}</SessionProvider>
    </AuthServiceContext>
  );
}

export function useAuthService(): AuthPort {
  const service = useContext(AuthServiceContext);
  if (!service) throw new Error('The account service is read under an AuthServiceProvider');
  return service;
}
