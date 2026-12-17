/*
 * Gives a part of the app its store of loaded data. App.tsx mounts one for each signed-in
 * person (keyed by the account), so nothing one person loaded is there for the next, and one
 * for the screens before the workspace: they load nothing, but their saves run through
 * useSave, which needs a store. A store that is dropped frees its data when its timers have
 * run, five minutes at most.
 */

import { QueryClientProvider } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { ReactNode } from 'react';

export function AccountQueries({ createClient, children }: { createClient: () => QueryClient; children: ReactNode }) {
  const [client] = useState(createClient);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
