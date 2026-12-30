/*
 * The store of loaded data (a TanStack query client), and the one policy for reading data
 * again. The policy is set here by the first word of a query's key, so no feature has its own:
 * `garden` data is trusted for a minute and read again when the person comes back to the
 * window; `catalogue` data is trusted for an hour, kept for the session and never read again
 * on focus; a `photo` never changes under its path, so it is read once and kept for the session.
 * A failed read is tried once more only when no answer came; a save never is.
 * Nothing waits for the network to come back: a read or a save made offline fails at once.
 * See docs/architecture.md, "Loaded data".
 */

import { focusManager, notifyManager, QueryClient } from '@tanstack/react-query';

import { toDataError } from '@/shared/errors/dataError';

const MINUTE_MS = 60_000;

/**
 * A store of loaded data with the app's policy. The app makes one for each signed-in person.
 * A test makes its own with `retries` off, so a failed read shows its message at once.
 */
export function createQueryClient({ retries = true }: { retries?: boolean } = {}): QueryClient {
  // Both are settings of the library itself, safe to repeat for a second store.
  followWindowFocus();
  // Loaded data reaches the screen in the same task as its answer, not a timer later.
  notifyManager.setScheduler(queueMicrotask);
  const client = new QueryClient({
    defaultOptions: {
      queries: { networkMode: 'always', retry: retries ? afterLostConnection : false, retryDelay: 1000 },
      mutations: { networkMode: 'always', retry: false },
    },
  });
  client.setQueryDefaults(['garden'], {
    staleTime: MINUTE_MS,
    gcTime: 5 * MINUTE_MS,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });
  client.setQueryDefaults(['catalogue'], {
    staleTime: 60 * MINUTE_MS,
    gcTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  client.setQueryDefaults(['photo'], {
    staleTime: Infinity,
    gcTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  return client;
}

// One more try, and only when no answer came: a refusal would be refused again.
const afterLostConnection = (failures: number, problem: unknown): boolean =>
  failures < 1 && toDataError(problem).kind === 'offline';

// The library listens only for the page becoming visible again. A person who comes back from
// another window gives this one its focus, so both count. This is the one place the app
// listens for focus to read data again.
function followWindowFocus(): void {
  focusManager.setEventListener((onFocus) => {
    const listener = () => onFocus();
    window.addEventListener('focus', listener);
    window.addEventListener('visibilitychange', listener);
    return () => {
      window.removeEventListener('focus', listener);
      window.removeEventListener('visibilitychange', listener);
    };
  });
}
