/*
 * Gives the signed-in part of the app its store of loaded data. App.tsx mounts one for each
 * person (keyed by the account), so nothing one person loaded is there for the next. A store
 * that is dropped frees its data when its timers have run, five minutes at most.
 */

import { QueryClientProvider } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { ReactNode } from 'react';

export function SignedInQueries({ createClient, children }: { createClient: () => QueryClient; children: ReactNode }) {
  const [client] = useState(createClient);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
