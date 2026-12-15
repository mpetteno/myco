import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';

import { supabaseAuth } from '@/features/account/api/authRepository';
import type { AuthPort } from '@/features/account/types/authPort';

// The app uses Supabase Auth unless a provider passes another AuthPort, as tests do.
const AuthServiceContext = createContext<AuthPort>(supabaseAuth);

export function AuthServiceProvider({ service, children }: { service: AuthPort; children: ReactNode }) {
  return <AuthServiceContext value={service}>{children}</AuthServiceContext>;
}

export const useAuthService = (): AuthPort => useContext(AuthServiceContext);
