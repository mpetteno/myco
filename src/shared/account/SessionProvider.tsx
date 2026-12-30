/*
 * Gives the screens under it the app's one session (sessionStore.ts). A screen reads it with
 * useSession(), or with useSignedInUser() when the app shows it only to a signed-in user.
 */

import { createContext, useContext, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';

import type { AppUser } from './appUser';
import type { Session, SessionStore } from './sessionStore';

const SessionContext = createContext<SessionStore | null>(null);

export function SessionProvider({ store, children }: { store: SessionStore; children: ReactNode }) {
  return <SessionContext value={store}>{children}</SessionContext>;
}

/** The session now: still checked, failed, signed out, or the signed-in user. */
export function useSession(): Session {
  const store = useSessionStore();
  return useSyncExternalStore(store.subscribe, store.getSnapshot);
}

/** Checks the session again, after the check failed. */
export const useRetrySession = (): (() => void) => useSessionStore().retry;

/** The signed-in user, for a screen the app shows only behind the sign-in. */
export function useSignedInUser(): AppUser {
  const session = useSession();
  if (typeof session === 'string') throw new Error('This screen is shown only to a signed-in user');
  return session.user;
}

function useSessionStore(): SessionStore {
  const store = useContext(SessionContext);
  if (!store) throw new Error('The session is read under a SessionProvider');
  return store;
}
