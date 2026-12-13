import type { InterfaceLanguage } from '@/shared/i18n/userLanguage';

// The signed-in account as every part of the app sees it, never an auth
// provider's own type. features/account/authPort.ts lists the operations behind it.
// `mustChangePassword` keeps the account on the password screen until it picks
// its own password, as for the seeded local administrator.
export type AppUser = { id: string; email: string | null; language: InterfaceLanguage; mustChangePassword: boolean };
