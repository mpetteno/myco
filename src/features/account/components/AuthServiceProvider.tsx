/*
 * Gives the screens under it the account service and the session it reports. The app mounts it
 * once, around everything; a test passes its own AuthPort as `service`.
 */

import { createContext, useContext, useMemo } from 'react';
import type { ReactNode } from 'react';

import { supabaseAuth } from '@/features/account/api/authRepository';
import type { AuthPort } from '@/features/account/types/authPort';
import { SessionProvider } from '@/shared/account/SessionProvider';
import { createSessionStore } from '@/shared/account/sessionStore';

const AuthServiceContext = createContext<AuthPort | null>(null);

/** The app uses Supabase Auth unless `service` is another AuthPort, as in tests. */
export function AuthServiceProvider({ service = supabaseAuth, children }: { service?: AuthPort; children: ReactNode }) {
  // One session store for one account service: it observes the service while a screen reads the session.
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
