import type { InterfaceLanguage } from '../../shared/i18n/userLanguage';

// Myco's view of an account and the auth operations the app needs. The rest of
// the app depends on these, never on an auth provider's own types. The Supabase
// implementation is `supabaseAuth` in authRepository.ts.
// `mustChangePassword` keeps the account on the password screen until it picks
// its own password, as for the seeded local administrator.
export type AppUser = { id: string; email: string | null; language: InterfaceLanguage; mustChangePassword: boolean };
export type AppSession = { user: AppUser };

export type AuthPort = {
  signIn: (email: string, password: string) => Promise<void>;
  // `redirectTo` is where an email confirmation link returns.
  signUp: (email: string, password: string, redirectTo: string) => Promise<{ needsConfirmation: boolean }>;
  // Ends the session on this device.
  signOut: () => Promise<void>;
  // Reports the restored session, then every change. A newer change always wins
  // over a slower restore. Returns a function that stops observing.
  observeSession: (onSession: (session: AppSession | null) => void, onError: () => void) => () => void;
  // Saves the interface language for the signed-in account, which must be `userId`.
  updateLanguage: (userId: string, language: InterfaceLanguage) => Promise<AppUser>;
  // Sets the signed-in account's password and clears `mustChangePassword`.
  changePassword: (password: string) => Promise<AppUser>;
};
