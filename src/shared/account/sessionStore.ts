/*
 * The one session of the app: who is signed in, or why nobody is yet. The store observes the
 * account service while somebody reads it, and every reader gets the same value, so no screen
 * needs the user handed down to it. SessionProvider.tsx gives it to the screens; the app builds
 * it from its account service in features/account/components/AuthServiceProvider.tsx.
 */

import type { AppUser } from './appUser';

/**
 * The session as every screen sees it: still checked, the check failed, nobody signed in, or
 * the signed-in user. The value stays the same object for as long as the user does not change.
 */
export type Session = 'loading' | 'failed' | 'signed-out' | { readonly user: AppUser };

/**
 * How the store watches the account service: `observeSession` of AuthPort. It may answer or
 * throw before it returns; it returns the function that stops it.
 */
export type ObserveSession = (
  onSession: (session: { user: AppUser } | null) => void,
  onError: () => void,
) => () => void;

/** The session in the shape `useSyncExternalStore` reads. */
export type SessionStore = {
  /** Calls `listener` when the session changes. The first reader starts the observing, the last one to leave stops it. */
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => Session;
  /** Observes again after a failure. The session is `loading` meanwhile, unless the check fails at once. */
  retry: () => void;
};

export function createSessionStore(observe: ObserveSession): SessionStore {
  let session: Session = 'loading';
  let stop: (() => void) | undefined;
  const listeners = new Set<() => void>();

  function set(next: Session) {
    if (sameSession(session, next)) return;
    session = next;
    listeners.forEach((listener) => listener());
  }
  function end() {
    stop?.();
    stop = undefined;
  }

  return {
    subscribe(listener) {
      listeners.add(listener);
      if (listeners.size === 1) stop = watch(observe, set);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) end();
      };
    },
    getSnapshot: () => session,
    retry() {
      end();
      if (listeners.size > 0) stop = watch(observe, set);
    },
  };
}

// Starts one observation and returns the function that stops it. The session is set once at
// the start: to the answer given at once, to `failed` when the check cannot start, else to
// `loading`. A retry that fails at once therefore never shows `loading`. An answer that
// arrives after the stop is ignored.
function watch(observe: ObserveSession, set: (next: Session) => void): () => void {
  let live = true,
    answered = false;
  const report = (next: Session) => {
    if (!live) return;
    answered = true;
    set(next);
  };
  try {
    const stopObserving = observe(
      (reported) => report(reported ? { user: reported.user } : 'signed-out'),
      () => report('failed'),
    );
    if (!answered) set('loading');
    return () => {
      live = false;
      stopObserving();
    };
  } catch {
    live = false;
    set('failed');
    return () => {};
  }
}

function sameSession(held: Session, next: Session): boolean {
  if (typeof held === 'string' || typeof next === 'string') return held === next;
  const a = held.user,
    b = next.user;
  return (
    a.id === b.id && a.email === b.email && a.language === b.language && a.mustChangePassword === b.mustChangePassword
  );
}
