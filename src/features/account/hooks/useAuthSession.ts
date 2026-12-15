/*
 * The session as the app shell sees it: still loading, signed in, signed out, or the account
 * service failed. It observes the AuthPort for as long as it is mounted; retry observes again.
 */

import { useEffect, useState } from 'react';

import { useAuthService } from '@/features/account/components/AuthServiceProvider';
import type { AppSession } from '@/features/account/types/authPort';

type AuthState = { session: AppSession | null; loading: boolean; error: boolean };

export function useAuthSession(): { session: AppSession | null; loading: boolean; error: boolean; retry: () => void } {
  const auth = useAuthService();
  const [state, setState] = useState<AuthState>({ session: null, loading: true, error: false });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- batched with a synchronous failure below, so Retry keeps the error screen and its focus instead of flashing the loading screen
    setState({ session: null, loading: true, error: false });
    const fail = () => setState({ session: null, loading: false, error: true });
    try {
      return auth.observeSession((session) => setState({ session, loading: false, error: false }), fail);
    } catch {
      fail();
    }
  }, [auth, attempt]);

  return { ...state, retry: () => setAttempt((value) => value + 1) };
}
