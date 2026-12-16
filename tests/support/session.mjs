/*
 * A session for a UI test that mounts a screen without the account service: it stays signed
 * in as one user, in the shape of the app's session store (src/shared/account/sessionStore.ts).
 */

/** The account a test signs in as, from its id alone. */
export const account = (id) => ({ id, email: `${id}@example.test`, language: 'en', mustChangePassword: false });

/** A session store signed in as `user`. `show` signs in as another account, or changes this one. */
export function signedIn(user) {
  let session = { user };
  const listeners = new Set();
  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => session,
    retry() {},
    show(next) {
      session = { user: next };
      for (const listener of listeners) listener();
    },
  };
}
