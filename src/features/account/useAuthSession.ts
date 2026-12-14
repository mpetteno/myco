import { useEffect, useState } from 'react';

import type { AppSession } from './authPort';
import { useAuthService } from './AuthServiceContext';

type AuthState = { session: AppSession | null; loading: boolean; error: boolean };

export function useAuthSession(): { session: AppSession | null; loading: boolean; error: boolean; retry: () => void } {
  const auth = useAuthService();
  const [state, setState] = useState<AuthState>({ session: null, loading: true, error: false });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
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
